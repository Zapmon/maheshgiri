import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import {
  DEFAULT_EXCLUDED_EMPLOYERS,
  DEFAULT_IOS_KEYWORDS,
  DEFAULT_IOS_TARGET_ROLES,
  GEMINI_QUOTA_FALLBACK_NOTICE,
  PUBLIC_PORTFOLIO_URL,
  buildScheduledHumanEmailFallback,
  checkCompanyExclusion,
  evaluateTrustedJobSource,
  extractExcludedEmployerList,
  extractJsonFromModelText,
  getIstDateAndMinute,
  isFlutterOnlyRole,
  isGeminiQuotaError,
  isNativeIosRoleMatch,
  isValidEmailAddress,
  normalizeOfficialCompanyJobItems,
  resolveSafePublicPortfolioUrl,
  sanitizeEmailHeader,
  sanitizeHttpUrl,
  shouldTriggerServerIstSchedule,
  type GithubWorkflowRunInfo,
  type JobSourceCitation,
  type OfficialAtsRawItem,
  type SchedulerHistorySnapshot,
  type SchedulerRunSummary,
  type TrustedSourceMode,
} from './src/utils/jobAutomation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ADMIN_EMAILS = new Set(['jasonbarody99@gmail.com', 'maheshgiri700@gmail.com']);
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CachedCerts {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CachedCerts | null = null;

function resolveServerFirebaseProjectId(): string {
  const envProject =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProject) {
    return envProject;
  }
  const localConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(localConfigPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(localConfigPath, 'utf8')) as {
        projectId?: string;
      };
      if (parsed.projectId?.trim()) {
        return parsed.projectId.trim();
      }
    } catch {
      // Fallback below
    }
  }
  return 'inductive-axiom-j6t0w';
}

function resolveServerFirebaseDatabaseId(): string {
  const envDb = (
    process.env.FIREBASE_DATABASE_ID ||
    process.env.VITE_FIREBASE_DATABASE_ID ||
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    ''
  ).trim();
  if (envDb) {
    return envDb;
  }
  const localConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(localConfigPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(localConfigPath, 'utf8')) as {
        firestoreDatabaseId?: string;
      };
      if (parsed.firestoreDatabaseId?.trim()) {
        return parsed.firestoreDatabaseId.trim();
      }
    } catch {
      // Fallback below
    }
  }
  return '';
}

async function fetchPublishedEmployerCompaniesFromFirestore(): Promise<string[]> {
  const projectId = resolveServerFirebaseProjectId();
  const databaseId = resolveServerFirebaseDatabaseId();
  if (!projectId || !databaseId) {
    return [];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/portfolioExperience?pageSize=50`;
    const response = await fetch(endpoint, { signal: controller.signal });
    if (!response.ok) {
      return [];
    }
    const payload = (await response.json()) as {
      documents?: Array<{
        fields?: {
          company?: { stringValue?: string };
        };
      }>;
    };
    const companies: string[] = [];
    for (const doc of payload.documents ?? []) {
      const company = doc.fields?.company?.stringValue?.trim();
      if (company) {
        companies.push(company);
      }
    }
    return companies;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAllExcludedEmployers(extraCompanies: string[] = []): Promise<string[]> {
  const firestoreCompanies = await fetchPublishedEmployerCompaniesFromFirestore();
  const envExcluded = process.env.JOB_EXCLUDED_COMPANIES || '';
  const sanitizedExtras = extraCompanies
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 50);

  return extractExcludedEmployerList(
    [...firestoreCompanies, ...sanitizedExtras],
    envExcluded,
    DEFAULT_EXCLUDED_EMPLOYERS
  );
}

async function fetchGoogleFirebaseCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase verification certificates (${response.status}).`);
  }
  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  certCache = {
    certs,
    expiresAt: now + Math.max(60_000, ttlMs),
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
  } catch {
    return null;
  }
}

const MAX_AUTH_TOKEN_LENGTH = 4096;

interface RateLimitBucket {
  timestamps: number[];
}

function createSlidingWindowLimiter(options: {
  windowMs: number;
  maxAttempts: number;
  maxEntries?: number;
}) {
  const buckets = new Map<string, RateLimitBucket>();
  const maxEntries = options.maxEntries ?? 5000;

  const prune = (now: number) => {
    const cutoff = now - options.windowMs;
    for (const [key, bucket] of buckets) {
      while (bucket.timestamps.length > 0 && bucket.timestamps[0] <= cutoff) {
        bucket.timestamps.shift();
      }
      if (bucket.timestamps.length === 0) {
        buckets.delete(key);
      }
    }
    while (buckets.size > maxEntries) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  };

  return {
    isLimited(key: string): { limited: boolean; retryAfterSec: number } {
      const now = Date.now();
      const cutoff = now - options.windowMs;
      const bucket = buckets.get(key);
      if (!bucket) return { limited: false, retryAfterSec: 0 };
      while (bucket.timestamps.length > 0 && bucket.timestamps[0] <= cutoff) {
        bucket.timestamps.shift();
      }
      if (bucket.timestamps.length === 0) {
        buckets.delete(key);
        return { limited: false, retryAfterSec: 0 };
      }
      if (bucket.timestamps.length >= options.maxAttempts) {
        const retryAfterMs = Math.max(1000, bucket.timestamps[0] + options.windowMs - now);
        return { limited: true, retryAfterSec: Math.ceil(retryAfterMs / 1000) };
      }
      return { limited: false, retryAfterSec: 0 };
    },
    consume(key: string): { limited: boolean; retryAfterSec: number } {
      const status = this.isLimited(key);
      if (status.limited) {
        return status;
      }
      const now = Date.now();
      if (buckets.size > maxEntries) {
        prune(now);
      }
      const existing = buckets.get(key);
      if (existing) {
        existing.timestamps.push(now);
      } else {
        buckets.set(key, { timestamps: [now] });
      }
      return { limited: false, retryAfterSec: 0 };
    },
    reset(key: string): void {
      buckets.delete(key);
    },
  };
}

const authFailureLimiter = createSlidingWindowLimiter({
  windowMs: 15 * 60_000,
  maxAttempts: 15,
});

const apiBurstLimiter = createSlidingWindowLimiter({
  windowMs: 60_000,
  maxAttempts: 40,
});

const scheduledRunLimiter = createSlidingWindowLimiter({
  windowMs: 5 * 60_000,
  maxAttempts: 8,
});

function getClientIpKey(req: Request): string {
  const forwarded = req.ip || req.socket.remoteAddress || 'unknown';
  return forwarded.slice(0, 128);
}

async function verifyAdminFirebaseIdToken(
  token: string
): Promise<{ uid: string; email: string } | null> {
  if (!token || token.length > MAX_AUTH_TOKEN_LENGTH) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadSeg);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return null;
  }

  const projectId = resolveServerFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    (typeof payload.iat === 'number' && payload.iat > nowSec + 300)
  ) {
    return null;
  }

  let certs = await fetchGoogleFirebaseCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    // Handle Google key rotation gracefully with a single forced refresh
    certs = await fetchGoogleFirebaseCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    return null;
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();

  const signature = Buffer.from(sigSeg.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const isValidSig = verifier.verify(certPem, signature);
  if (!isValidSig) {
    return null;
  }

  const email = (payload.email || '').trim().toLowerCase();
  if (!payload.email_verified || !ADMIN_EMAILS.has(email)) {
    return null;
  }

  return { uid: payload.sub, email };
}

async function requireAdminAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const clientIp = getClientIpKey(req);
  const lockStatus = authFailureLimiter.isLimited(clientIp);
  if (lockStatus.limited) {
    res.setHeader('Retry-After', String(lockStatus.retryAfterSec));
    res.status(429).json({
      error: 'Too many failed authentication attempts. Please retry later.',
    });
    return;
  }

  try {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      authFailureLimiter.consume(clientIp);
      res.status(401).json({
        error: 'Admin authentication required. Please sign in with your authorized Google account.',
      });
      return;
    }

    const token = match[1].trim();
    const verified = await verifyAdminFirebaseIdToken(token);
    if (!verified) {
      authFailureLimiter.consume(clientIp);
      res.status(403).json({
        error: 'Unauthorized admin session. Please sign in with an authorized portfolio admin account.',
      });
      return;
    }

    authFailureLimiter.reset(clientIp);
    res.locals.adminUser = verified;
    next();
  } catch (error) {
    authFailureLimiter.consume(clientIp);
    console.error('Admin token verification failed:', error);
    res.status(401).json({ error: 'Unable to verify admin session token.' });
  }
}

function isSchedulerSecretConfigured(): boolean {
  const configured = (process.env.JOB_SCHEDULER_SECRET || '').trim();
  return configured.length >= 16;
}

function verifySchedulerSecret(candidateToken: string): boolean {
  const expected = (process.env.JOB_SCHEDULER_SECRET || '').trim();
  if (expected.length < 16 || !candidateToken || candidateToken.length > MAX_AUTH_TOKEN_LENGTH) {
    return false;
  }
  const a = crypto.createHash('sha256').update(candidateToken).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

async function requireAdminOrSchedulerAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const clientIp = getClientIpKey(req);
  const lockStatus = authFailureLimiter.isLimited(clientIp);
  if (lockStatus.limited) {
    res.setHeader('Retry-After', String(lockStatus.retryAfterSec));
    res.status(429).json({
      error: 'Too many failed authentication attempts. Please retry later.',
    });
    return;
  }

  try {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      authFailureLimiter.consume(clientIp);
      res.status(401).json({
        error: 'Authentication required. Provide a valid Admin Firebase ID token or JOB_SCHEDULER_SECRET.',
      });
      return;
    }

    const token = match[1].trim();
    if (verifySchedulerSecret(token)) {
      authFailureLimiter.reset(clientIp);
      res.locals.authMode = 'scheduler-secret';
      next();
      return;
    }

    const verified = await verifyAdminFirebaseIdToken(token);
    if (verified) {
      authFailureLimiter.reset(clientIp);
      res.locals.authMode = 'firebase-admin';
      res.locals.adminUser = verified;
      next();
      return;
    }

    authFailureLimiter.consume(clientIp);
    res.status(403).json({
      error: 'Invalid credentials for job scheduler.',
    });
  } catch (error) {
    authFailureLimiter.consume(clientIp);
    console.error('Scheduler auth check failed:', error);
    res.status(401).json({ error: 'Unable to verify scheduler credentials.' });
  }
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() || '';
  const parsedPort = Number(process.env.SMTP_PORT || 587);
  const port =
    Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 587;
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const from = process.env.SMTP_FROM?.trim() || user;
  const configured = Boolean(host && user && pass);
  return { host, port, user, pass, from, configured };
}

function createSmtpTransporter(smtp: ReturnType<typeof getSmtpConfig>) {
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });
}

function resolveDefaultResumePdfAttachment(): { filename: string; content: Buffer } | null {
  const resumeFile = 'Mahesh_Giri_Senior_iOS_Developer_Resume_Updated_b7f8d1ca.pdf';
  const candidateDirs = [
    path.resolve(__dirname, 'public', 'assets', 'aistudio'),
    path.resolve(__dirname, 'dist', 'assets', 'aistudio'),
  ];
  for (const baseDir of candidateDirs) {
    const resolvedPath = path.resolve(baseDir, resumeFile);
    if (resolvedPath.startsWith(baseDir + path.sep) && fs.existsSync(resolvedPath)) {
      return {
        filename: 'Mahesh_Giri_Senior_iOS_Developer_Resume.pdf',
        content: fs.readFileSync(resolvedPath),
      };
    }
  }
  return null;
}

function parseResumePdfDataUrl(dataUrl: string, fileName?: string): { filename: string; content: Buffer } | null {
  const prefix = 'data:application/pdf;base64,';
  if (!dataUrl.startsWith(prefix)) {
    return null;
  }
  const base64Body = dataUrl.slice(prefix.length);
  if (base64Body.length > 1_200_000) {
    return null;
  }
  const buffer = Buffer.from(base64Body, 'base64');
  // Verify %PDF header signature
  if (buffer.length < 4 || buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
    return null;
  }
  const cleanName = sanitizeEmailHeader(fileName || 'Mahesh_Giri_Resume.pdf', 120).replace(
    /[^a-zA-Z0-9._-]/g,
    '_'
  );
  return {
    filename: cleanName.toLowerCase().endsWith('.pdf') ? cleanName : `${cleanName}.pdf`,
    content: buffer,
  };
}

// Concurrency-safe in-memory rate limiter for outbound SMTP sends (max 25 emails / hour)
const recentSendTimestamps: number[] = [];
let inFlightSends = 0;
const MAX_SENDS_PER_HOUR = 25;

function reserveSendQuota(): boolean {
  const oneHourAgo = Date.now() - 3600_000;
  while (recentSendTimestamps.length > 0 && recentSendTimestamps[0] < oneHourAgo) {
    recentSendTimestamps.shift();
  }
  if (recentSendTimestamps.length + inFlightSends >= MAX_SENDS_PER_HOUR) {
    return false;
  }
  inFlightSends += 1;
  return true;
}

function releaseSendQuota(succeeded: boolean): void {
  inFlightSends = Math.max(0, inFlightSends - 1);
  if (succeeded) {
    recentSendTimestamps.push(Date.now());
  }
}

let schedulerRunInProgress = false;

const SCHEDULER_HISTORY_FILE = '/tmp/mahesh-job-scheduler-history.json';
const GITHUB_SCHEDULER_WORKFLOW_RUNS_URL =
  'https://api.github.com/repos/Zapmon/maheshgiri/actions/workflows/job-scheduler.yml/runs?per_page=1';

interface StoredScheduledJob extends DiscoveredJobPayload {
  id: string;
  emailSubject: string;
  emailBody: string;
  status: 'drafted' | 'sent';
  discoveredAt: string;
  sentAt: string | null;
  deliveryChannel: 'smtp' | null;
  notes: string;
}

interface InternalSchedulerHistory {
  runs: SchedulerRunSummary[];
  jobs: StoredScheduledJob[];
  sources: JobSourceCitation[];
  lastLiveRunIstDate?: string | null;
  sentEmails?: string[];
  appliedKeys?: string[];
}

let schedulerHistoryMemory: InternalSchedulerHistory | null = null;

function loadSchedulerHistory(): InternalSchedulerHistory {
  if (schedulerHistoryMemory) {
    return schedulerHistoryMemory;
  }
  try {
    if (fs.existsSync(SCHEDULER_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SCHEDULER_HISTORY_FILE, 'utf8')) as Partial<InternalSchedulerHistory>;
      schedulerHistoryMemory = {
        runs: Array.isArray(parsed.runs) ? parsed.runs.slice(0, 15) : [],
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs.slice(0, 60) : [],
        sources: Array.isArray(parsed.sources) ? parsed.sources.slice(0, 20) : [],
        lastLiveRunIstDate: typeof parsed.lastLiveRunIstDate === 'string' ? parsed.lastLiveRunIstDate : null,
        sentEmails: Array.isArray(parsed.sentEmails) ? parsed.sentEmails.slice(-500) : [],
        appliedKeys: Array.isArray(parsed.appliedKeys) ? parsed.appliedKeys.slice(-500) : [],
      };
      return schedulerHistoryMemory;
    }
  } catch {
    // Ignore malformed cache file and start clean
  }
  schedulerHistoryMemory = {
    runs: [],
    jobs: [],
    sources: [],
    lastLiveRunIstDate: null,
    sentEmails: [],
    appliedKeys: [],
  };
  return schedulerHistoryMemory;
}

function recordScheduledRunResult(entry: {
  runSummary: SchedulerRunSummary;
  jobs: StoredScheduledJob[];
  sources: JobSourceCitation[];
  liveRunIstDate?: string | null;
  newlySentEmails?: string[];
  newlyAppliedKeys?: string[];
}): void {
  const current = loadSchedulerHistory();
  const byKey = new Map<string, StoredScheduledJob>();
  for (const job of entry.jobs) {
    byKey.set(`${job.company.toLowerCase()}::${job.roleTitle.toLowerCase()}`, job);
  }
  for (const prevJob of current.jobs) {
    const key = `${prevJob.company.toLowerCase()}::${prevJob.roleTitle.toLowerCase()}`;
    if (!byKey.has(key)) {
      byKey.set(key, prevJob);
    }
  }

  const seenSourceUrls = new Set<string>();
  const mergedSources: JobSourceCitation[] = [];
  for (const src of [...entry.sources, ...current.sources]) {
    if (src?.url && !seenSourceUrls.has(src.url)) {
      seenSourceUrls.add(src.url);
      mergedSources.push(src);
    }
  }

  const sentEmailSet = new Set([
    ...(current.sentEmails ?? []).map((e) => e.toLowerCase()),
    ...(entry.newlySentEmails ?? []).map((e) => e.toLowerCase()),
  ]);
  const appliedKeySet = new Set([
    ...(current.appliedKeys ?? []).map((k) => k.toLowerCase()),
    ...(entry.newlyAppliedKeys ?? []).map((k) => k.toLowerCase()),
  ]);

  const next: InternalSchedulerHistory = {
    runs: [entry.runSummary, ...current.runs].slice(0, 15),
    jobs: Array.from(byKey.values()).slice(0, 60),
    sources: mergedSources.slice(0, 20),
    lastLiveRunIstDate: entry.liveRunIstDate || current.lastLiveRunIstDate || null,
    sentEmails: Array.from(sentEmailSet).slice(-500),
    appliedKeys: Array.from(appliedKeySet).slice(-500),
  };
  schedulerHistoryMemory = next;
  try {
    fs.writeFileSync(SCHEDULER_HISTORY_FILE, JSON.stringify(next), 'utf8');
  } catch {
    // Ignore read-only tmpfs edge cases
  }
}

async function fetchLatestGithubCronRun(): Promise<GithubWorkflowRunInfo | null> {
  try {
    const response = await fetch(GITHUB_SCHEDULER_WORKFLOW_RUNS_URL, {
      signal: AbortSignal.timeout(3500),
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'PortfolioJobScheduler/1.0',
      },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      workflow_runs?: Array<{
        id?: number;
        event?: string;
        status?: string;
        conclusion?: string | null;
        created_at?: string;
        updated_at?: string;
        html_url?: string;
      }>;
    };
    const latest = data.workflow_runs?.[0];
    if (!latest || typeof latest.id !== 'number') return null;
    return {
      id: latest.id,
      event: String(latest.event || 'schedule'),
      status: String(latest.status || 'completed'),
      conclusion: latest.conclusion ?? null,
      createdAt: String(latest.created_at || ''),
      updatedAt: String(latest.updated_at || ''),
      htmlUrl: sanitizeHttpUrl(String(latest.html_url || '')),
    };
  } catch {
    return null;
  }
}

interface DiscoveredJobPayload {
  company: string;
  roleTitle: string;
  location: string;
  workMode: string;
  summary: string;
  matchedSkills: string[];
  whyGoodFit: string;
  hrEmail: string;
  hrContactName: string;
  applyUrl: string;
  sourceUrl: string;
  sourceName: string;
  salaryRange: string;
}

const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
const GEMINI_LITE_MODEL = 'gemini-3.5-flash-lite';

const OFFICIAL_GREENHOUSE_BOARDS: ReadonlyArray<{ slug: string; company: string }> = [
  { slug: 'stripe', company: 'Stripe' },
  { slug: 'coinbase', company: 'Coinbase' },
  { slug: 'cloudflare', company: 'Cloudflare' },
  { slug: 'airbnb', company: 'Airbnb' },
  { slug: 'lyft', company: 'Lyft' },
  { slug: 'instacart', company: 'Instacart' },
  { slug: 'reddit', company: 'Reddit' },
  { slug: 'robinhood', company: 'Robinhood' },
  { slug: 'block', company: 'Block' },
  { slug: 'duolingo', company: 'Duolingo' },
  { slug: 'mozilla', company: 'Mozilla' },
  { slug: 'razorpaysoftwareprivatelimited', company: 'Razorpay' },
  { slug: 'discord', company: 'Discord' },
];

const OFFICIAL_LEVER_BOARDS: ReadonlyArray<{ slug: string; company: string }> = [
  { slug: 'cred', company: 'CRED' },
  { slug: 'meesho', company: 'Meesho' },
  { slug: 'paytm', company: 'Paytm' },
  { slug: 'fampay', company: 'FamPay' },
  { slug: 'fi', company: 'Fi Money' },
];

const OFFICIAL_ASHBY_BOARDS: ReadonlyArray<{ slug: string; company: string }> = [
  { slug: 'perplexity', company: 'Perplexity' },
  { slug: 'openai', company: 'OpenAI' },
  { slug: 'linear', company: 'Linear' },
  { slug: 'notion', company: 'Notion' },
  { slug: 'ramp', company: 'Ramp' },
];

const OFFICIAL_SMARTRECRUITERS_BOARDS: ReadonlyArray<{ slug: string; company: string }> = [
  { slug: 'BoschGroup', company: 'Bosch Global Software Technologies' },
  { slug: 'Swiggy', company: 'Swiggy' },
];

async function fetchOfficialCompanyCareerIosJobs(params: {
  excludedEmployers: string[];
  maxResults: number;
  preferredLocations?: string;
  workMode?: string;
}): Promise<{
  jobs: DiscoveredJobPayload[];
  sources: JobSourceCitation[];
  excludedMatches: Array<{ company: string; matchedRule: string; reason: string }>;
}> {
  const fetchGreenhouse = async (entry: { slug: string; company: string }): Promise<OfficialAtsRawItem[]> => {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${entry.slug}/jobs?content=true`, {
      signal: AbortSignal.timeout(5500),
      headers: { Accept: 'application/json', 'User-Agent': 'PortfolioOfficialCareers/1.0' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      jobs?: Array<{
        title?: string;
        absolute_url?: string;
        location?: { name?: string };
        content?: string;
      }>;
    };
    return (data.jobs ?? [])
      .filter((j) => /\b(ios|swift|swiftui|uikit)\b/i.test(String(j.title || '')))
      .map((j) => ({
        provider: 'Greenhouse' as const,
        companyName: entry.company,
        roleTitle: String(j.title || ''),
        location: String(j.location?.name || 'Remote / Global'),
        applyUrl: String(j.absolute_url || ''),
        sourceUrl: String(j.absolute_url || ''),
        descriptionHtmlOrText: String(j.content || ''),
      }));
  };

  const fetchLever = async (entry: { slug: string; company: string }): Promise<OfficialAtsRawItem[]> => {
    const res = await fetch(`https://api.lever.co/v0/postings/${entry.slug}?mode=json`, {
      signal: AbortSignal.timeout(5500),
      headers: { Accept: 'application/json', 'User-Agent': 'PortfolioOfficialCareers/1.0' },
    });
    if (!res.ok) return [];
    const list = (await res.json()) as Array<{
      text?: string;
      hostedUrl?: string;
      applyUrl?: string;
      workplaceType?: string;
      descriptionPlain?: string;
      categories?: { location?: string };
    }>;
    if (!Array.isArray(list)) return [];
    return list
      .filter((j) => /\b(ios|swift|swiftui|uikit)\b/i.test(String(j.text || '')))
      .map((j) => ({
        provider: 'Lever' as const,
        companyName: entry.company,
        roleTitle: String(j.text || ''),
        location: String(j.categories?.location || 'India'),
        applyUrl: String(j.hostedUrl || j.applyUrl || ''),
        sourceUrl: String(j.hostedUrl || j.applyUrl || ''),
        descriptionHtmlOrText: String(j.descriptionPlain || ''),
        workModeHint:
          j.workplaceType === 'remote'
            ? 'Remote'
            : j.workplaceType === 'hybrid'
              ? 'Hybrid'
              : undefined,
      }));
  };

  const fetchAshby = async (entry: { slug: string; company: string }): Promise<OfficialAtsRawItem[]> => {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${entry.slug}`, {
      signal: AbortSignal.timeout(5500),
      headers: { Accept: 'application/json', 'User-Agent': 'PortfolioOfficialCareers/1.0' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      jobs?: Array<{
        title?: string;
        location?: string;
        isRemote?: boolean;
        jobUrl?: string;
        applyUrl?: string;
        descriptionPlain?: string;
      }>;
    };
    return (data.jobs ?? [])
      .filter((j) => /\b(ios|swift|swiftui|uikit)\b/i.test(String(j.title || '')))
      .map((j) => ({
        provider: 'Ashby' as const,
        companyName: entry.company,
        roleTitle: String(j.title || ''),
        location: String(j.location || (j.isRemote ? 'Remote' : 'Global')),
        applyUrl: String(j.jobUrl || j.applyUrl || ''),
        sourceUrl: String(j.jobUrl || j.applyUrl || ''),
        descriptionHtmlOrText: String(j.descriptionPlain || ''),
        workModeHint: j.isRemote ? 'Remote' : undefined,
      }));
  };

  const fetchSmartRecruiters = async (entry: {
    slug: string;
    company: string;
  }): Promise<OfficialAtsRawItem[]> => {
    const res = await fetch(
      `https://api.smartrecruiters.com/v1/companies/${entry.slug}/postings?q=iOS&limit=50`,
      {
        signal: AbortSignal.timeout(5500),
        headers: { Accept: 'application/json', 'User-Agent': 'PortfolioOfficialCareers/1.0' },
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      content?: Array<{
        id?: string;
        name?: string;
        company?: { name?: string };
        location?: { fullLocation?: string; city?: string; country?: string; remote?: boolean; hybrid?: boolean };
      }>;
    };
    return (data.content ?? [])
      .filter((j) => /\b(ios|swift|swiftui|uikit)\b/i.test(String(j.name || '')))
      .map((j) => {
        const postingUrl = `https://jobs.smartrecruiters.com/${entry.slug}/${j.id}`;
        const locStr =
          j.location?.fullLocation ||
          [j.location?.city, j.location?.country?.toUpperCase()].filter(Boolean).join(', ') ||
          'India / Global';
        return {
          provider: 'SmartRecruiters' as const,
          companyName: j.company?.name || entry.company,
          roleTitle: String(j.name || ''),
          location: locStr,
          applyUrl: postingUrl,
          sourceUrl: postingUrl,
          descriptionHtmlOrText: `${j.name || ''} at ${j.company?.name || entry.company} (${locStr}).`,
          workModeHint: j.location?.remote ? 'Remote' : j.location?.hybrid ? 'Hybrid' : 'Onsite',
        };
      });
  };

  const batches = await Promise.allSettled([
    ...OFFICIAL_GREENHOUSE_BOARDS.map(fetchGreenhouse),
    ...OFFICIAL_LEVER_BOARDS.map(fetchLever),
    ...OFFICIAL_ASHBY_BOARDS.map(fetchAshby),
    ...OFFICIAL_SMARTRECRUITERS_BOARDS.map(fetchSmartRecruiters),
  ]);

  const rawItems: OfficialAtsRawItem[] = [];
  for (const batch of batches) {
    if (batch.status === 'fulfilled') {
      rawItems.push(...batch.value);
    }
  }

  const { jobs, excludedMatches } = normalizeOfficialCompanyJobItems(rawItems, params.excludedEmployers, {
    maxResults: params.maxResults,
    preferredLocations: params.preferredLocations,
    workMode: params.workMode,
  });

  const sources: JobSourceCitation[] = jobs
    .filter((job) => Boolean(job.sourceUrl))
    .slice(0, 8)
    .map((job) => ({
      url: job.sourceUrl,
      title: `${job.company} — ${job.roleTitle} (${job.sourceName})`,
    }));

  return { jobs, sources, excludedMatches };
}

async function createInteractionWithQuotaFallback(
  ai: GoogleGenAI,
  request: {
    system_instruction?: string;
    input: string;
    tools?: Array<{ type: 'google_search' }>;
    response_format?: {
      type: 'text';
      mime_type: 'application/json';
      schema?: Record<string, unknown>;
    };
    preferLite?: boolean;
  }
) {
  const modelsToTry = request.preferLite
    ? [GEMINI_LITE_MODEL, GEMINI_PRIMARY_MODEL]
    : [GEMINI_PRIMARY_MODEL, GEMINI_LITE_MODEL];

  let lastError: unknown = null;
  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: request.system_instruction,
        input: request.input,
        tools: request.tools,
        response_format: request.response_format,
        generation_config: model === GEMINI_PRIMARY_MODEL ? { thinking_level: 'low' } : undefined,
        store: false,
      });
      return { interaction, modelUsed: model };
    } catch (error) {
      lastError = error;
      const shouldFallback =
        i < modelsToTry.length - 1 &&
        (isGeminiQuotaError(error) ||
          (error instanceof Error && /\b(404|503)\b|overloaded|unavailable/i.test(error.message)));
      if (!shouldFallback) {
        throw error;
      }
      console.warn(`Gemini model ${model} hit quota/availability limit; retrying with ${modelsToTry[i + 1]}...`);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini request failed.');
}

async function runGeminiJobDiscovery(
  ai: GoogleGenAI | null,
  params: {
    targetRoles: string;
    locations: string;
    workMode: string;
    trustedSourcesMode?: TrustedSourceMode;
    keywords: string;
    maxResults: number;
    candidateName: string;
    candidateRole: string;
    experienceSummary: string;
    topSkills: string;
    shippedApps: string;
    excludedEmployers: string[];
  }
): Promise<{
  jobs: DiscoveredJobPayload[];
  sources: JobSourceCitation[];
  excludedMatches: Array<{ company: string; matchedRule: string; reason: string }>;
  discoverySource: 'gemini-search' | 'official-career-portals';
  notice?: string;
}> {
  const trustedSourcesMode: TrustedSourceMode = params.trustedSourcesMode || 'all-trusted';

  const runOfficialFallback = async (reasonNotice: string) => {
    if (trustedSourcesMode === 'trusted-portals') {
      return {
        jobs: [],
        sources: [],
        excludedMatches: [],
        discoverySource: 'official-career-portals' as const,
        notice:
          'Google Search quota (429) is required to query LinkedIn/Indeed/Naukri directly. Switch "Trusted Sources" to "All Trusted" or "Official Sites & ATS", or enable billing on your GEMINI_API_KEY.',
      };
    }
    const fallback = await fetchOfficialCompanyCareerIosJobs({
      excludedEmployers: params.excludedEmployers,
      maxResults: params.maxResults,
      preferredLocations: params.locations,
      workMode: params.workMode,
    });
    return {
      ...fallback,
      discoverySource: 'official-career-portals' as const,
      notice: reasonNotice,
    };
  };

  if (!ai) {
    return runOfficialFallback(
      'GEMINI_API_KEY is not configured — fetched Native iOS openings directly from Official Company Career Portals (Greenhouse, Lever, Ashby & SmartRecruiters).'
    );
  }

  const excludedLine =
    params.excludedEmployers.length > 0
      ? `- STRICTLY EXCLUDE Current & Previous Employers (NEVER include these companies or their subsidiaries): ${params.excludedEmployers.join(', ')}`
      : '';

  const trustedSourceDirective =
    trustedSourcesMode === 'official-only'
      ? 'ONLY return direct postings hosted on Official Company Career Websites (e.g., company.com/careers, careers.company.com) or Official Company ATS portals (greenhouse.io, lever.co, ashbyhq.com, smartrecruiters.com, myworkdayjobs.com, workable.com, darwinbox.in). Do NOT return third-party job boards.'
      : trustedSourcesMode === 'trusted-portals'
        ? 'ONLY return live job listings from major trusted portals: LinkedIn (linkedin.com/jobs), Indeed (in.indeed.com / indeed.com), Naukri (naukri.com), Wellfound (wellfound.com), Glassdoor (glassdoor.co.in), Instahyre (instahyre.com), or Hirist (hirist.tech).'
        : 'ONLY return live job listings from (A) Official Company Career Websites & Official ATS portals (company.com/careers, careers.*, greenhouse.io, lever.co, ashbyhq.com, smartrecruiters.com, myworkdayjobs.com, workable.com, darwinbox.in) OR (B) Major Trusted Job Portals (linkedin.com/jobs, in.indeed.com / indeed.com, naukri.com, wellfound.com, glassdoor.co.in, instahyre.com, hirist.tech).';

  const prompt = [
    `Search the live web for ${Math.min(params.maxResults + 4, 12)} real, current hiring opportunities for a Senior Native iOS Developer matching this candidate profile:`,
    `- Candidate: ${params.candidateName} (${params.candidateRole})`,
    `- Experience: ${params.experienceSummary}`,
    `- Core Native iOS Skills: ${params.topSkills}`,
    `- Live Apple App Store Track Record: 7 shipped Native iOS applications across consumer mobility, SIP VoIP calling, BLE smart-home IoT, and commerce`,
    `- Target Roles: ${params.targetRoles}`,
    `- Preferred Locations: ${params.locations}`,
    params.workMode !== 'all' ? `- Work Mode Preference: ${params.workMode}` : '',
    excludedLine,
    '',
    'Strict Source & Verification Requirements:',
    `1. TRUSTED SOURCES ONLY: ${trustedSourceDirective}`,
    '2. NEVER return URLs from third-party job aggregators or scrapers such as himalayas.app, jooble.org, talent.com, neuvoo.com, jobrapido.com, simplyhired.com, trovit.com, adzuna.com, bebee.com, lensa.com, or careerjet.com.',
    '3. STRICT ROLE FOCUS: Do NOT return Flutter-only, Dart-only, React Native, or Android-only job openings. Focus strictly on Native iOS engineering roles (Swift, SwiftUI, UIKit).',
    '4. NEVER return any job from the excluded current/previous employers listed above.',
    '5. Every job MUST include its real, verified direct `applyUrl` on the official company career site, ATS, LinkedIn, Indeed, Naukri, or Wellfound.',
    '6. If the company publicly lists a real recruiting/careers/HR email address (e.g., careers@..., hr@..., talent@..., jobs@...) on their website or job listing, include it in `hrEmail`. NEVER fabricate or guess an email if none is publicly verifiable—leave `hrEmail` as an empty string "" when not publicly listed.',
    '7. Return ONLY valid JSON matching this exact shape (no prose before or after):',
    '{"jobs":[{"company":"","roleTitle":"","location":"","workMode":"Remote|Hybrid|Onsite","summary":"2 concise sentences describing the role and team","matchedSkills":["Swift","SwiftUI"],"whyGoodFit":"1 concise sentence explaining why Mahesh fits this specific company","hrEmail":"","hrContactName":"","applyUrl":"https://...","sourceName":"LinkedIn|Indeed|Naukri|Wellfound|Official Website","salaryRange":""}]}',
  ]
    .filter(Boolean)
    .join('\n');

  let interaction;
  try {
    const result = await createInteractionWithQuotaFallback(ai, {
      system_instruction:
        'You are a precise Native iOS technical job search assistant. Always use Google Search to find real current Native iOS (Swift/SwiftUI/UIKit) openings exclusively from LinkedIn, Indeed, Naukri, Wellfound, Instahyre, Official Company Career Websites, or Official ATS portals (Greenhouse, Lever, Ashby, SmartRecruiters, Workday). Strictly reject aggregators (like himalayas.app or jooble), Flutter-only roles, and excluded employers, and return strictly valid JSON.',
      input: prompt,
      tools: [{ type: 'google_search' }],
    });
    interaction = result.interaction;
  } catch (error) {
    if (isGeminiQuotaError(error)) {
      console.warn('Gemini Search hit 429 quota limit; switching to Official Company Career Portals.');
      return runOfficialFallback(GEMINI_QUOTA_FALLBACK_NOTICE);
    }
    throw error;
  }

  const rawText = interaction.output_text || '';
  const allSearchCitations: JobSourceCitation[] = [];
  const seenUrls = new Set<string>();
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              const cleanUrl = sanitizeHttpUrl(ann.url);
              if (cleanUrl && !seenUrls.has(cleanUrl)) {
                seenUrls.add(cleanUrl);
                allSearchCitations.push({ url: cleanUrl, title: ann.title });
              }
            }
          }
        }
      }
    }
  }

  const trustedSources = allSearchCitations.filter((src) =>
    evaluateTrustedJobSource({ sourceUrl: src.url, mode: trustedSourcesMode }).trusted
  );

  let parsed: { jobs?: Array<Record<string, unknown>> };
  try {
    parsed = extractJsonFromModelText(rawText) as {
      jobs?: Array<Record<string, unknown>>;
    };
  } catch {
    try {
      const { interaction: structuredPass } = await createInteractionWithQuotaFallback(ai, {
        preferLite: true,
        system_instruction:
          'Extract only the real job opportunities already mentioned in the provided search notes into JSON. Never invent emails or URLs not present in the notes.',
        input: `Search Notes:\n${rawText.slice(0, 12_000)}\n\nVerified URLs:\n${trustedSources
          .map((s) => `${s.title || 'Source'}: ${s.url}`)
          .join('\n')}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              jobs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    company: { type: 'string' },
                    roleTitle: { type: 'string' },
                    location: { type: 'string' },
                    workMode: { type: 'string' },
                    summary: { type: 'string' },
                    matchedSkills: { type: 'array', items: { type: 'string' } },
                    whyGoodFit: { type: 'string' },
                    hrEmail: { type: 'string' },
                    hrContactName: { type: 'string' },
                    applyUrl: { type: 'string' },
                    sourceName: { type: 'string' },
                    salaryRange: { type: 'string' },
                  },
                  required: ['company', 'roleTitle'],
                },
              },
            },
            required: ['jobs'],
          },
        },
      });
      parsed = extractJsonFromModelText(structuredPass.output_text || '{"jobs":[]}') as {
        jobs?: Array<Record<string, unknown>>;
      };
    } catch (structErr) {
      if (isGeminiQuotaError(structErr)) {
        return runOfficialFallback(GEMINI_QUOTA_FALLBACK_NOTICE);
      }
      throw structErr;
    }
  }

  const rawJobs = Array.isArray(parsed?.jobs) ? parsed.jobs : [];
  const normalizedJobs: DiscoveredJobPayload[] = rawJobs
    .slice(0, 16)
    .map((item) => {
      const candidateEmail = typeof item.hrEmail === 'string' ? item.hrEmail.trim() : '';
      const applyUrl = typeof item.applyUrl === 'string' ? sanitizeHttpUrl(item.applyUrl) : '';
      const matchingCitation = trustedSources.find((src) => {
        const companyToken = String(item.company || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return (
          companyToken.length >= 3 &&
          (src.url.toLowerCase().includes(companyToken) ||
            (src.title || '').toLowerCase().includes(companyToken))
        );
      });
      const resolvedSourceUrl = matchingCitation?.url || applyUrl;

      return {
        company: String(item.company || '').trim().slice(0, 120),
        roleTitle: String(item.roleTitle || 'Senior iOS Developer').trim().slice(0, 140),
        location: String(item.location || params.locations).trim().slice(0, 120),
        workMode: String(item.workMode || 'Hybrid / Remote').trim().slice(0, 40),
        summary: String(item.summary || '').trim().slice(0, 600),
        matchedSkills: Array.isArray(item.matchedSkills)
          ? item.matchedSkills
              .filter((s): s is string => typeof s === 'string')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 10)
          : [],
        whyGoodFit: String(item.whyGoodFit || '').trim().slice(0, 400),
        hrEmail:
          isValidEmailAddress(candidateEmail) && !ADMIN_EMAILS.has(candidateEmail.toLowerCase())
            ? candidateEmail
            : '',
        hrContactName: String(item.hrContactName || '').trim().slice(0, 100),
        applyUrl: applyUrl || resolvedSourceUrl,
        sourceUrl: resolvedSourceUrl || applyUrl,
        sourceName: String(item.sourceName || 'Verified Web Search').trim().slice(0, 60),
        salaryRange: String(item.salaryRange || '').trim().slice(0, 80),
      };
    })
    .filter((job) => Boolean(job.company));

  const safeJobs: DiscoveredJobPayload[] = [];
  const excludedMatches: Array<{ company: string; matchedRule: string; reason: string }> = [];
  let rejectedUntrustedCount = 0;

  for (const job of normalizedJobs) {
    if (isFlutterOnlyRole(job) || !isNativeIosRoleMatch(job)) {
      continue;
    }

    const sourceCheck = evaluateTrustedJobSource({
      company: job.company,
      applyUrl: job.applyUrl,
      sourceUrl: job.sourceUrl,
      sourceName: job.sourceName,
      mode: trustedSourcesMode,
    });
    if (!sourceCheck.trusted) {
      rejectedUntrustedCount += 1;
      continue;
    }

    const verifiedJob: DiscoveredJobPayload = {
      ...job,
      applyUrl: sourceCheck.verifiedUrl,
      sourceUrl: sanitizeHttpUrl(job.sourceUrl) || sourceCheck.verifiedUrl,
      sourceName: sourceCheck.canonicalSource,
    };

    const exclusion = checkCompanyExclusion(verifiedJob, params.excludedEmployers);
    if (exclusion.excluded) {
      excludedMatches.push({
        company: verifiedJob.company,
        matchedRule: exclusion.matchedRule || verifiedJob.company,
        reason: exclusion.reason || 'Matched excluded employer',
      });
      continue;
    }

    safeJobs.push(verifiedJob);
    if (safeJobs.length >= params.maxResults) {
      break;
    }
  }

  const notice =
    safeJobs.length === 0 && rejectedUntrustedCount > 0
      ? `Filtered out ${rejectedUntrustedCount} listing(s) from unverified aggregators. Try broadening Locations or Trusted Sources.`
      : rejectedUntrustedCount > 0
        ? `Verified ${safeJobs.length} trusted source listing(s) and filtered out ${rejectedUntrustedCount} unverified aggregator link(s).`
        : undefined;

  return {
    jobs: safeJobs,
    sources: trustedSources,
    excludedMatches,
    discoverySource: 'gemini-search',
    notice,
  };
}

async function generateTailoredEmailDraft(
  ai: GoogleGenAI,
  params: {
    job: {
      company?: string;
      roleTitle?: string;
      location?: string;
      summary?: string;
      matchedSkills?: string[];
      whyGoodFit?: string;
      hrContactName?: string;
    };
    candidate: {
      name?: string;
      role?: string;
      location?: string;
      email?: string;
      linkedinUrl?: string;
      portfolioUrl?: string;
      noticePeriod?: string;
      experienceHighlights?: string[];
      shippedApps?: string[];
      skills?: string[];
    };
    tone?: string;
    customNote?: string;
    attachResumePdf?: boolean;
    preferLite?: boolean;
  }
): Promise<{ subject: string; body: string }> {
  const { job, candidate } = params;
  const tone = params.tone || 'concise-executive';

  const systemInstruction = [
    'You are Mahesh Giri, a Senior Native iOS Developer (6+ years Swift, SwiftUI, UIKit) writing a personal job application email directly from your inbox.',
    'Write like a real senior engineer messaging an HR lead or engineering manager: warm, direct, plain-spoken, and completely free of AI/bot formatting.',
    'Strict Style Rules:',
    '- Format as 3 short, natural conversational paragraphs (total 110-155 words). DO NOT use bullet points (• or -), section headers ("Key highlights:", "Why this role stands out:"), or piped signatures ("Portfolio: ... | LinkedIn: ...").',
    '- NEVER use em-dashes (—). Use normal commas, periods, or parentheses instead.',
    '- NEVER use robotic phrases ("I hope you are doing well", "I am writing to express strong interest", "Dear Hiring Team", "passionate", "leverage", "spearhead", "accelerate your roadmap").',
    '- Greeting: Use "Hi <First Name>," if a contact name is known, otherwise "Hi <Company> team,".',
    '- Keep focus strictly on Native iOS (Swift, SwiftUI, UIKit, Swift Concurrency, BLE/IoT, CallKit/PushKit) and real shipped proof (7 live App Store apps across consumer mobility, SIP VoIP CallKit/PushKit, and BLE smart-home IoT; 25% faster cold-start load times). Never mention Flutter unless the role explicitly asks for it.',
    '- NEVER mention specific app or project names (do NOT include names like ZenCabs, jiPBX, jiSECURE, Homeland, Amartex, or Tryfineline) in the email subject or body. Describe the engineering domains and outcomes instead.',
    '- Mention the resume PDF attachment, portfolio link, notice period, and end with a simple human sign-off ("Thanks," or "Best,", Mahesh Giri, location, LinkedIn URL, email).',
    '- Never invent facts or metrics outside the candidate profile.',
  ].join('\n');

  const prompt = [
    `Target Company: ${job.company || 'Company'}`,
    `Target Role: ${job.roleTitle || 'Senior iOS Developer'}`,
    `Location: ${job.location || ''}`,
    `HR / Recruiter Name: ${job.hrContactName || 'Hiring Team'}`,
    `Role Summary: ${job.summary || ''}`,
    `Matched Skills: ${(job.matchedSkills || []).join(', ')}`,
    `Why Good Fit: ${job.whyGoodFit || ''}`,
    `Tone: ${tone}`,
    params.customNote ? `Extra Candidate Note to weave in naturally: ${params.customNote}` : '',
    `Resume PDF Attached: ${params.attachResumePdf !== false ? 'Yes (mention resume is attached)' : 'No (mention resume link on portfolio)'}`,
    '',
    'Candidate Profile:',
    `- Name: ${candidate.name || 'Mahesh Giri'}`,
    `- Headline Role: Senior iOS Developer`,
    `- Location: ${candidate.location || 'Mohali, Punjab, India'}`,
    `- Availability / Notice Period: ${candidate.noticePeriod || 'Immediate / Negotiable'}`,
    `- Email: ${candidate.email || 'maheshgiri700@gmail.com'}`,
    `- Portfolio URL: ${candidate.portfolioUrl || PUBLIC_PORTFOLIO_URL}`,
    `- LinkedIn: ${candidate.linkedinUrl || 'https://www.linkedin.com/in/mahesh-g-181a802a0'}`,
    `- Shipped Production Track Record: ${Math.max((candidate.shippedApps || []).length, 7)} live iOS apps on the App Store across consumer mobility, SIP VoIP calling (CallKit/PushKit), BLE smart-home IoT, and e-commerce (do NOT mention specific project/app names in the email).`,
    `- Experience Highlights: ${(candidate.experienceHighlights || []).join(' | ')}`,
    `- Key Native iOS Skills: ${(candidate.skills || []).filter((s) => !/flutter|dart|getx/i.test(s)).slice(0, 25).join(', ')}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { interaction } = await createInteractionWithQuotaFallback(ai, {
    preferLite: params.preferLite,
    system_instruction: systemInstruction,
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          subject: {
            type: 'string',
            description: 'Simple, human email subject line without em-dashes (e.g. "Senior iOS Engineer - Mahesh Giri").',
          },
          body: {
            type: 'string',
            description: 'Plain-text conversational application email body in 3 short paragraphs (no bullet lists or em-dashes).',
          },
        },
        required: ['subject', 'body'],
      },
    },
  });

  const parsed = extractJsonFromModelText(interaction.output_text || '{}') as {
    subject?: string;
    body?: string;
  };
  const draftBody = String(parsed.body || '').trim();
  if (draftBody.length < 20) {
    throw new Error('AI returned an incomplete email draft.');
  }

  return {
    subject: sanitizeEmailHeader(
      parsed.subject || `${job.roleTitle || 'Senior iOS Developer'} - ${candidate.name || 'Mahesh Giri'}`,
      180
    ),
    body: draftBody,
  };
}

function buildFallbackScheduledEmail(
  job: DiscoveredJobPayload,
  portfolioUrl: string,
  noticePeriod: string,
  options: {
    emailTone?: string;
    candidateName?: string;
    candidateLocation?: string;
    candidateEmail?: string;
    linkedinUrl?: string;
  } = {}
): { subject: string; body: string } {
  return buildScheduledHumanEmailFallback({
    company: job.company,
    roleTitle: job.roleTitle,
    hrContactName: job.hrContactName,
    matchedSkills: job.matchedSkills,
    emailTone: options.emailTone,
    portfolioUrl,
    noticePeriod,
    candidateName: options.candidateName,
    candidateLocation: options.candidateLocation,
    candidateEmail: options.candidateEmail,
    linkedinUrl: options.linkedinUrl,
  });
}

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.path.startsWith('/jobs/')) {
      const burst = apiBurstLimiter.consume(getClientIpKey(req));
      if (burst.limited) {
        res.setHeader('Retry-After', String(burst.retryAfterSec));
        res.status(429).json({
          error: 'Too many API requests in a short window. Please retry shortly.',
        });
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  let lastCatchupCheckMs = 0;

  function triggerOpportunisticMorningCatchup(): void {
    const smtp = getSmtpConfig();
    if (!IS_PROD || !isSchedulerSecretConfigured() || !smtp.configured || schedulerRunInProgress) {
      return;
    }
    const nowMs = Date.now();
    if (nowMs - lastCatchupCheckMs < 60_000) {
      return;
    }
    lastCatchupCheckMs = nowMs;

    const history = loadSchedulerHistory();
    const decision = shouldTriggerServerIstSchedule({
      lastRunIstDate: history.lastLiveRunIstDate,
    });
    if (!decision.shouldRun) {
      return;
    }

    console.log(
      `[IST-Scheduler] Triggering daily job automation for ${decision.istDate} (${decision.reason})`
    );
    void executeScheduledJobAutomation({
      triggerSource: 'server-cron',
      istDate: decision.istDate,
      autoSend: true,
      dryRun: false,
      maxAutoSends: 5,
      sendSummaryEmail: true,
    });
  }

  app.get('/api/health', (_req, res) => {
    triggerOpportunisticMorningCatchup();
    res.json({ ok: true });
  });

  app.get('/api/public-config', (_req, res) => {
    triggerOpportunisticMorningCatchup();
    const firebaseConfig = {
      apiKey: (process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '').trim(),
      authDomain: (
        process.env.VITE_FIREBASE_AUTH_DOMAIN ||
        process.env.FIREBASE_AUTH_DOMAIN ||
        ''
      ).trim(),
      projectId: (
        process.env.VITE_FIREBASE_PROJECT_ID ||
        process.env.FIREBASE_PROJECT_ID ||
        ''
      ).trim(),
      storageBucket: (
        process.env.VITE_FIREBASE_STORAGE_BUCKET ||
        process.env.FIREBASE_STORAGE_BUCKET ||
        ''
      ).trim(),
      messagingSenderId: (
        process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
        process.env.FIREBASE_MESSAGING_SENDER_ID ||
        ''
      ).trim(),
      appId: (process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '').trim(),
      firestoreDatabaseId: (
        process.env.VITE_FIREBASE_DATABASE_ID ||
        process.env.FIREBASE_DATABASE_ID ||
        process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
        process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
        ''
      ).trim(),
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json({ firebaseConfig });
  });

  app.get('/api/jobs/capabilities', requireAdminAuth, (_req, res) => {
    const smtp = getSmtpConfig();
    const history = loadSchedulerHistory();
    res.json({
      aiDiscoveryAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      smtpConfigured: smtp.configured,
      smtpHost: smtp.configured ? smtp.host : null,
      smtpFrom: smtp.configured ? smtp.from : null,
      schedulerSecretConfigured: isSchedulerSecretConfigured(),
      serverSchedulerActive: IS_PROD && isSchedulerSecretConfigured() && smtp.configured,
      lastLiveRunIstDate: history.lastLiveRunIstDate ?? null,
      defaultExcludedEmployers: Array.from(DEFAULT_EXCLUDED_EMPLOYERS),
      hourlyLimit: MAX_SENDS_PER_HOUR,
    });
  });

  app.get('/api/jobs/scheduler-history', requireAdminAuth, async (_req, res) => {
    const smtp = getSmtpConfig();
    const history = loadSchedulerHistory();
    const latestGithubRun = await fetchLatestGithubCronRun();
    const snapshot: SchedulerHistorySnapshot & { ok: true } = {
      ok: true,
      runs: history.runs,
      jobs: history.jobs,
      sources: history.sources,
      latestGithubRun,
      lastLiveRunIstDate: history.lastLiveRunIstDate ?? null,
      serverSchedulerActive: IS_PROD && isSchedulerSecretConfigured() && smtp.configured,
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(snapshot);
  });

  app.post('/api/jobs/verify-smtp', requireAdminAuth, async (_req, res) => {
    const smtp = getSmtpConfig();
    if (!smtp.configured) {
      res.status(503).json({
        error: 'SMTP credentials are not configured in Settings -> Secrets yet.',
      });
      return;
    }
    try {
      const transporter = createSmtpTransporter(smtp);
      await transporter.verify();
      res.json({ ok: true, host: smtp.host, port: smtp.port, from: smtp.from });
    } catch (error) {
      console.error('SMTP verification failed:', error);
      const message =
        error instanceof Error ? error.message : 'SMTP handshake failed. Check host, port, and App Password.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/jobs/verify-ai', requireAdminAuth, async (_req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured in Settings -> Secrets yet.',
      });
      return;
    }

    let textOk = false;
    let textModel: string | null = null;
    let textError: string | null = null;
    try {
      const { modelUsed } = await createInteractionWithQuotaFallback(ai, {
        preferLite: true,
        input: 'Reply with OK',
      });
      textOk = true;
      textModel = modelUsed;
    } catch (error) {
      textError = error instanceof Error ? error.message : 'Gemini text test failed.';
    }

    let searchOk = false;
    let searchModel: string | null = null;
    let searchError: string | null = null;
    try {
      const { modelUsed } = await createInteractionWithQuotaFallback(ai, {
        input: 'What is SwiftUI? Reply in 5 words.',
        tools: [{ type: 'google_search' }],
      });
      searchOk = true;
      searchModel = modelUsed;
    } catch (error) {
      searchError = isGeminiQuotaError(error)
        ? '429 Quota Exceeded on Google Search Grounding (requires a billing-enabled GEMINI_API_KEY in Settings -> Secrets; if you just updated Secrets, click Republish).'
        : error instanceof Error
          ? error.message
          : 'Google Search grounding test failed.';
    }

    if (!textOk && !searchOk) {
      res.status(isGeminiQuotaError(searchError || textError) ? 429 : 502).json({
        ok: false,
        textOk,
        searchOk,
        error: searchError || textError || 'Gemini API verification failed.',
      });
      return;
    }

    res.json({
      ok: true,
      textOk,
      textModel,
      textError,
      searchOk,
      searchModel,
      searchError,
    });
  });

  app.post('/api/jobs/discover', requireAdminAuth, async (req, res) => {
    const ai = createGeminiClient();

    try {
      const body = (req.body ?? {}) as {
        targetRoles?: string;
        locations?: string;
        workMode?: string;
        trustedSourcesMode?: TrustedSourceMode;
        keywords?: string;
        maxResults?: number;
        candidateName?: string;
        candidateRole?: string;
        experienceSummary?: string;
        topSkills?: string[];
        shippedApps?: string[];
        excludedCompanies?: string[];
      };

      const targetRoles = String(body.targetRoles || DEFAULT_IOS_TARGET_ROLES).slice(0, 300);
      const locations = String(body.locations || 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India').slice(0, 300);
      const workMode = String(body.workMode || 'all').slice(0, 40);
      const trustedSourcesMode: TrustedSourceMode =
        body.trustedSourcesMode === 'official-only' || body.trustedSourcesMode === 'trusted-portals'
          ? body.trustedSourcesMode
          : 'all-trusted';
      const keywords = String(body.keywords || DEFAULT_IOS_KEYWORDS).slice(0, 400);
      const maxResults = Math.min(Math.max(Number(body.maxResults) || 6, 3), 10);
      const topSkills = Array.isArray(body.topSkills)
        ? body.topSkills
            .filter((s) => !/flutter|dart|getx/i.test(String(s)))
            .slice(0, 25)
            .join(', ')
        : keywords;
      const shippedApps = Array.isArray(body.shippedApps) ? body.shippedApps.slice(0, 8).join(', ') : '';
      const excludedEmployers = await resolveAllExcludedEmployers(
        Array.isArray(body.excludedCompanies) ? body.excludedCompanies : []
      );

      const { jobs, sources, excludedMatches, discoverySource, notice } = await runGeminiJobDiscovery(ai, {
        targetRoles,
        locations,
        workMode,
        trustedSourcesMode,
        keywords,
        maxResults,
        candidateName: body.candidateName || 'Mahesh Giri',
        candidateRole: 'Senior iOS Developer',
        experienceSummary:
          body.experienceSummary ||
          '6+ years native iOS (Swift, SwiftUI, UIKit, Swift Concurrency, Combine, Core Data), Core Bluetooth (BLE), IoT/Alexa, CallKit/PushKit VoIP, 25% cold-start improvement',
        topSkills,
        shippedApps,
        excludedEmployers,
      });

      res.json({
        jobs,
        sources,
        excludedCount: excludedMatches.length,
        excludedCompaniesBlocked: excludedMatches.map((m) => m.company),
        discoverySource,
        notice: notice || null,
      });
    } catch (error) {
      console.error('Job discovery error:', error);
      const status = isGeminiQuotaError(error) ? 429 : 502;
      const message = isGeminiQuotaError(error)
        ? 'Gemini API quota exceeded (429) and official career portals returned no matching roles right now. Check quota or select a billing-enabled GEMINI_API_KEY in Settings -> Secrets (aistudio.google.com/rate-limit).'
        : error instanceof Error
          ? error.message
          : 'Unable to discover jobs right now.';
      res.status(status).json({ error: message, quotaExceeded: status === 429 });
    }
  });

  app.post('/api/jobs/draft-email', requireAdminAuth, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as {
        job?: {
          company?: string;
          roleTitle?: string;
          location?: string;
          summary?: string;
          matchedSkills?: string[];
          whyGoodFit?: string;
          hrContactName?: string;
        };
        candidate?: {
          name?: string;
          role?: string;
          location?: string;
          email?: string;
          linkedinUrl?: string;
          portfolioUrl?: string;
          noticePeriod?: string;
          experienceHighlights?: string[];
          shippedApps?: string[];
          skills?: string[];
        };
        tone?: string;
        customNote?: string;
        attachResumePdf?: boolean;
      };

      const draft = await generateTailoredEmailDraft(ai, {
        job: body.job ?? {},
        candidate: body.candidate ?? {},
        tone: body.tone,
        customNote: body.customNote,
        attachResumePdf: body.attachResumePdf,
      });

      res.json(draft);
    } catch (error) {
      console.error('Draft email error:', error);
      const isQuota = isGeminiQuotaError(error);
      const message = isQuota
        ? 'Gemini API quota reached (429). Check usage or select a billing-enabled GEMINI_API_KEY in Settings -> Secrets (aistudio.google.com/rate-limit).'
        : error instanceof Error
          ? error.message
          : 'Unable to draft outreach email.';
      res.status(isQuota ? 429 : 502).json({ error: message, quotaExceeded: isQuota });
    }
  });

  app.post('/api/jobs/send-email', requireAdminAuth, async (req, res) => {
    const smtp = getSmtpConfig();
    if (!smtp.configured) {
      res.status(503).json({
        error:
          'Direct SMTP sending is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in Settings -> Secrets, or use the "Open in Gmail" / "Open in Mail App" buttons.',
      });
      return;
    }

    if (!reserveSendQuota()) {
      res.status(429).json({
        error: `Hourly outreach limit (${MAX_SENDS_PER_HOUR} emails/hour) reached to protect your sender reputation. Please retry shortly.`,
      });
      return;
    }

    let sendSucceeded = false;
    try {
      const body = (req.body ?? {}) as {
        toEmail?: string;
        subject?: string;
        body?: string;
        replyTo?: string;
        senderName?: string;
        attachResumePdf?: boolean;
        resumeDataUrl?: string;
        resumeFileName?: string;
        company?: string;
        applyUrl?: string;
        sourceUrl?: string;
        excludedCompanies?: string[];
      };

      const toEmail = String(body.toEmail || '').trim();
      const subject = sanitizeEmailHeader(String(body.subject || ''), 200);
      const textBody = String(body.body || '').trim();
      const replyTo = String(body.replyTo || '').trim();
      const senderName = sanitizeEmailHeader(String(body.senderName || 'Mahesh Giri'), 80);

      if (!isValidEmailAddress(toEmail)) {
        res.status(400).json({ error: 'Please enter a valid HR recipient email address.' });
        return;
      }
      if (ADMIN_EMAILS.has(toEmail.toLowerCase())) {
        res.status(400).json({ error: 'Recipient cannot be a portfolio admin email address.' });
        return;
      }

      // Hard server-side employer protection: never allow outbound outreach to current/previous employers
      const excludedEmployers = await resolveAllExcludedEmployers(
        Array.isArray(body.excludedCompanies) ? body.excludedCompanies : []
      );
      const exclusion = checkCompanyExclusion(
        {
          company: typeof body.company === 'string' ? body.company : '',
          hrEmail: toEmail,
          applyUrl: typeof body.applyUrl === 'string' ? sanitizeHttpUrl(body.applyUrl) : '',
          sourceUrl: typeof body.sourceUrl === 'string' ? sanitizeHttpUrl(body.sourceUrl) : '',
        },
        excludedEmployers
      );
      if (exclusion.excluded) {
        res.status(403).json({
          error: `Blocked by Employer Protection: ${exclusion.reason || 'Recipient belongs to an excluded current/previous employer.'}`,
        });
        return;
      }

      if (!subject || subject.length < 3) {
        res.status(400).json({ error: 'Email subject cannot be empty.' });
        return;
      }
      if (!textBody || textBody.length < 20 || textBody.length > 10_000) {
        res.status(400).json({ error: 'Email body must be between 20 and 10,000 characters.' });
        return;
      }
      if (replyTo && !isValidEmailAddress(replyTo)) {
        res.status(400).json({ error: 'Reply-To address is invalid.' });
        return;
      }

      const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
      if (body.attachResumePdf !== false) {
        const uploadedAttachment =
          typeof body.resumeDataUrl === 'string' && body.resumeDataUrl
            ? parseResumePdfDataUrl(body.resumeDataUrl, body.resumeFileName)
            : null;
        const resolvedAttachment = uploadedAttachment ?? resolveDefaultResumePdfAttachment();
        if (!resolvedAttachment) {
          res.status(400).json({
            error:
              'Resume PDF could not be attached. Please re-upload your Resume PDF in Profile or uncheck "Attach Resume PDF" before sending.',
          });
          return;
        }
        attachments.push({
          filename: resolvedAttachment.filename,
          content: resolvedAttachment.content,
          contentType: 'application/pdf',
        });
      }

      const transporter = createSmtpTransporter(smtp);
      const fromField = smtp.from.includes('<')
        ? smtp.from
        : { name: senderName, address: smtp.from };

      const info = await transporter.sendMail({
        from: fromField,
        to: toEmail,
        replyTo: replyTo || undefined,
        subject,
        text: textBody,
        attachments,
      });

      sendSucceeded = true;
      res.json({
        ok: true,
        messageId: info.messageId,
        attachedResume: attachments[0]?.filename ?? null,
        sentAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('SMTP email send failed:', error);
      const message =
        error instanceof Error ? error.message : 'SMTP delivery failed. Check SMTP credentials.';
      res.status(502).json({ error: message });
    } finally {
      releaseSendQuota(sendSucceeded);
    }
  });

  interface ScheduledRunRequestBody {
    targetRoles?: string;
    locations?: string;
    workMode?: string;
    trustedSourcesMode?: TrustedSourceMode;
    keywords?: string;
    emailTone?: string;
    noticePeriod?: string;
    portfolioUrl?: string;
    maxResults?: number;
    autoSend?: boolean;
    dryRun?: boolean;
    maxAutoSends?: number;
    sendSummaryEmail?: boolean;
    triggerSource?:
      | 'github-schedule'
      | 'github-manual'
      | 'server-cron'
      | 'external-cron'
      | 'admin-manual';
    istDate?: string;
    forceRun?: boolean;
    excludedCompanies?: string[];
    previouslySentEmails?: string[];
    previouslyAppliedKeys?: string[];
    candidateName?: string;
    candidateRole?: string;
    candidateLocation?: string;
    candidateEmail?: string;
    linkedinUrl?: string;
    experienceSummary?: string;
    experienceHighlights?: string[];
    shippedApps?: string[];
    topSkills?: string[];
    resumeDataUrl?: string;
    resumeFileName?: string;
  }

  async function executeScheduledJobAutomation(body: ScheduledRunRequestBody) {
    const ai = createGeminiClient();
    if (schedulerRunInProgress) {
      return {
        statusCode: 409,
        payload: {
          error: 'A scheduled job automation run is already in progress. Please wait for it to finish.',
        },
      };
    }

    const dryRun = Boolean(body.dryRun);
    const { istDate: currentIstDate } = getIstDateAndMinute();
    const triggerSource = body.triggerSource || 'admin-manual';
    const isAutomatedCronTrigger =
      triggerSource === 'github-schedule' ||
      triggerSource === 'server-cron' ||
      triggerSource === 'external-cron';
    const existingHistory = loadSchedulerHistory();

    if (
      isAutomatedCronTrigger &&
      !dryRun &&
      !body.forceRun &&
      existingHistory.lastLiveRunIstDate === currentIstDate
    ) {
      return {
        statusCode: 200,
        payload: {
          ok: true,
          skippedAlreadyRanToday: true,
          istDate: currentIstDate,
          message: `Daily job automation already ran today (${currentIstDate} IST).`,
        },
      };
    }

    schedulerRunInProgress = true;
    try {
      const targetRoles = String(body.targetRoles || DEFAULT_IOS_TARGET_ROLES).slice(0, 300);
      const locations = String(
        body.locations || 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India'
      ).slice(0, 300);
      const workMode = String(body.workMode || 'all').slice(0, 40);
      const trustedSourcesMode: TrustedSourceMode =
        body.trustedSourcesMode === 'official-only' || body.trustedSourcesMode === 'trusted-portals'
          ? body.trustedSourcesMode
          : 'all-trusted';
      const keywords = String(body.keywords || DEFAULT_IOS_KEYWORDS).slice(0, 400);
      const emailTone = String(body.emailTone || 'concise-executive').slice(0, 40);
      const noticePeriod = String(body.noticePeriod || 'Immediate / Negotiable').slice(0, 80);
      const portfolioUrl = resolveSafePublicPortfolioUrl(body.portfolioUrl || PUBLIC_PORTFOLIO_URL);
      const maxResults = Math.min(Math.max(Number(body.maxResults) || 6, 3), 10);
      const autoSend = body.autoSend !== false && !dryRun;
      const maxAutoSends = Math.min(Math.max(Number(body.maxAutoSends) || 5, 1), 10);
      const sendSummaryEmail = body.sendSummaryEmail !== false && !dryRun;

      const smtp = getSmtpConfig();
      const candidateName = sanitizeEmailHeader(String(body.candidateName || 'Mahesh Giri'), 100);
      const candidateRole = 'Senior iOS Developer';
      const candidateLocation = sanitizeEmailHeader(
        String(body.candidateLocation || 'Mohali, Punjab, India'),
        120
      );
      const requestedCandidateEmail = String(body.candidateEmail || '').trim();
      const candidateEmail =
        isValidEmailAddress(requestedCandidateEmail) &&
        (ADMIN_EMAILS.has(requestedCandidateEmail.toLowerCase()) ||
          requestedCandidateEmail.toLowerCase() === smtp.user.toLowerCase())
          ? requestedCandidateEmail
          : isValidEmailAddress(smtp.user)
            ? smtp.user
            : 'maheshgiri700@gmail.com';
      const linkedinUrl =
        sanitizeHttpUrl(String(body.linkedinUrl || '')) ||
        'https://www.linkedin.com/in/mahesh-g-181a802a0';
      const shippedApps: string[] = [];
      const topSkills =
        Array.isArray(body.topSkills) && body.topSkills.length > 0
          ? body.topSkills.filter((s) => !/flutter|dart|getx/i.test(String(s))).slice(0, 25)
          : keywords.split(',').map((k) => k.trim()).filter(Boolean);

      // Merge baseline current/previous employers + live Firestore Experience + env + request list
      const excludedEmployers = await resolveAllExcludedEmployers(
        Array.isArray(body.excludedCompanies) ? body.excludedCompanies : []
      );

      const sentEmailSet = new Set([
        ...(existingHistory.sentEmails ?? []).map((e) => e.trim().toLowerCase()),
        ...(Array.isArray(body.previouslySentEmails) ? body.previouslySentEmails : [])
          .filter((e): e is string => typeof e === 'string')
          .slice(0, 500)
          .map((e) => e.trim().toLowerCase()),
      ]);
      const appliedKeySet = new Set([
        ...(existingHistory.appliedKeys ?? []).map((k) => k.trim().toLowerCase()),
        ...(Array.isArray(body.previouslyAppliedKeys) ? body.previouslyAppliedKeys : [])
          .filter((k): k is string => typeof k === 'string')
          .slice(0, 500)
          .map((k) => k.trim().toLowerCase()),
      ]);

      const {
        jobs: discoveredJobs,
        sources,
        excludedMatches,
        discoverySource,
        notice: discoveryNotice,
      } = await runGeminiJobDiscovery(ai, {
        targetRoles,
        locations,
        workMode,
        trustedSourcesMode,
        keywords,
        maxResults,
        candidateName,
        candidateRole,
        experienceSummary:
          body.experienceSummary ||
          '6+ years native iOS (Swift, SwiftUI, UIKit, Swift Concurrency, Combine, Core Data), Core Bluetooth (BLE), IoT/Alexa, CallKit/PushKit VoIP, 25% cold-start improvement',
        topSkills: topSkills.join(', '),
        shippedApps: shippedApps.join(', '),
        excludedEmployers,
      });

      const uploadedAttachment =
        typeof body.resumeDataUrl === 'string' && body.resumeDataUrl
          ? parseResumePdfDataUrl(body.resumeDataUrl, body.resumeFileName)
          : null;
      const resumeAttachment = uploadedAttachment ?? resolveDefaultResumePdfAttachment();
      const transporter = autoSend && smtp.configured ? createSmtpTransporter(smtp) : null;
      const fromField = smtp.from.includes('<')
        ? smtp.from
        : { name: candidateName, address: smtp.from };

      let autoSentCount = 0;
      let skippedNoEmailCount = 0;
      let skippedDuplicateCount = 0;
      let failedSendCount = 0;
      let aiDraftingQuotaHit = false;
      const newlySentEmails: string[] = [];
      const newlyAppliedKeys: string[] = [];
      const sentRecords: Array<{ company: string; roleTitle: string; hrEmail: string; subject: string; sourceName: string }> = [];
      const manualFollowUps: Array<{ company: string; roleTitle: string; applyUrl: string; sourceName: string }> = [];

      const processedJobs: StoredScheduledJob[] = [];

      for (const job of discoveredJobs) {
        const appliedKey = `${job.company.toLowerCase()}::${job.roleTitle.toLowerCase()}`;
        const normalizedEmail = job.hrEmail.trim().toLowerCase();
        const stableId = `cron-${crypto
          .createHash('sha1')
          .update(appliedKey)
          .digest('hex')
          .slice(0, 14)}`;
        const nowTimestamp = new Date().toISOString();

        // Conserve Gemini RPM/RPD quota: use Lite model for AI drafts on verified-email jobs,
        // and circuit-break immediately to executive template if Gemini hits 429 or on dry-run portal-only leads.
        let draft: { subject: string; body: string };
        const shouldUseAiForDraft =
          Boolean(ai) &&
          !aiDraftingQuotaHit &&
          (isValidEmailAddress(job.hrEmail) || !dryRun);
        if (shouldUseAiForDraft && ai) {
          try {
            draft = await generateTailoredEmailDraft(ai, {
              preferLite: true,
              job,
              candidate: {
                name: candidateName,
                role: candidateRole,
                location: candidateLocation,
                email: candidateEmail,
                linkedinUrl,
                portfolioUrl,
                noticePeriod,
                experienceHighlights: body.experienceHighlights || [
                  'Senior iOS Developer: 25% faster app loading times, Swift/SwiftUI/UIKit architecture, Core Bluetooth (BLE), CallKit VoIP, and IoT Smart Home/Office delivery.',
                ],
                shippedApps,
                skills: topSkills,
              },
              tone: emailTone,
              attachResumePdf: true,
            });
          } catch (draftError) {
            if (isGeminiQuotaError(draftError)) {
              aiDraftingQuotaHit = true;
            }
            draft = buildFallbackScheduledEmail(job, portfolioUrl, noticePeriod, {
              emailTone,
              candidateName,
              candidateLocation,
              candidateEmail,
              linkedinUrl,
            });
          }
        } else {
          draft = buildFallbackScheduledEmail(job, portfolioUrl, noticePeriod, {
            emailTone,
            candidateName,
            candidateLocation,
            candidateEmail,
            linkedinUrl,
          });
        }

        // Defense-in-depth re-check right before considering auto-send
        const sendTimeExclusion = checkCompanyExclusion(job, excludedEmployers);
        if (sendTimeExclusion.excluded) {
          excludedMatches.push({
            company: job.company,
            matchedRule: sendTimeExclusion.matchedRule || job.company,
            reason: sendTimeExclusion.reason || 'Matched excluded employer',
          });
          continue;
        }

        if (!isValidEmailAddress(job.hrEmail)) {
          skippedNoEmailCount += 1;
          manualFollowUps.push({
            company: job.company,
            roleTitle: job.roleTitle,
            applyUrl: job.applyUrl || job.sourceUrl,
            sourceName: job.sourceName || 'Official Site',
          });
          processedJobs.push({
            ...job,
            id: stableId,
            emailSubject: draft.subject,
            emailBody: draft.body,
            status: 'drafted',
            discoveredAt: nowTimestamp,
            sentAt: null,
            deliveryChannel: null,
            notes: 'Discovered by Auto-Scheduler (no public HR email found—apply via portal link).',
          });
          continue;
        }

        if (sentEmailSet.has(normalizedEmail) || appliedKeySet.has(appliedKey)) {
          skippedDuplicateCount += 1;
          processedJobs.push({
            ...job,
            id: stableId,
            emailSubject: draft.subject,
            emailBody: draft.body,
            status: 'drafted',
            discoveredAt: nowTimestamp,
            sentAt: null,
            deliveryChannel: null,
            notes: 'Skipped auto-send: already contacted in a previous run.',
          });
          continue;
        }

        if (!autoSend || !transporter || !resumeAttachment || autoSentCount >= maxAutoSends) {
          processedJobs.push({
            ...job,
            id: stableId,
            emailSubject: draft.subject,
            emailBody: draft.body,
            status: 'drafted',
            discoveredAt: nowTimestamp,
            sentAt: null,
            deliveryChannel: null,
            notes: dryRun
              ? 'Dry run: draft ready (not sent).'
              : autoSentCount >= maxAutoSends
                ? `Queued as draft: reached max auto-sends per run (${maxAutoSends}).`
                : 'Queued as draft: SMTP or resume PDF not ready.',
          });
          continue;
        }

        if (!reserveSendQuota()) {
          processedJobs.push({
            ...job,
            id: stableId,
            emailSubject: draft.subject,
            emailBody: draft.body,
            status: 'drafted',
            discoveredAt: nowTimestamp,
            sentAt: null,
            deliveryChannel: null,
            notes: `Queued as draft: hourly SMTP rate limit (${MAX_SENDS_PER_HOUR}/hr) reached.`,
          });
          continue;
        }

        let sendSucceeded = false;
        try {
          await transporter.sendMail({
            from: fromField,
            to: job.hrEmail.trim(),
            replyTo: candidateEmail,
            subject: draft.subject,
            text: draft.body,
            attachments: [
              {
                filename: resumeAttachment.filename,
                content: resumeAttachment.content,
                contentType: 'application/pdf',
              },
            ],
          });
          sendSucceeded = true;
          autoSentCount += 1;
          const sentAt = new Date().toISOString();
          sentEmailSet.add(normalizedEmail);
          appliedKeySet.add(appliedKey);
          newlySentEmails.push(normalizedEmail);
          newlyAppliedKeys.push(appliedKey);
          sentRecords.push({
            company: job.company,
            roleTitle: job.roleTitle,
            hrEmail: job.hrEmail.trim(),
            subject: draft.subject,
            sourceName: job.sourceName || 'Official Site',
          });
          processedJobs.push({
            ...job,
            id: stableId,
            emailSubject: draft.subject,
            emailBody: draft.body,
            status: 'sent',
            discoveredAt: nowTimestamp,
            sentAt,
            deliveryChannel: 'smtp',
            notes: `Auto-sent via daily scheduler with ${resumeAttachment.filename}.`,
          });

          // Gentle 1.5s spacing between outbound HR emails
          if (autoSentCount < maxAutoSends) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
        } catch (sendErr) {
          failedSendCount += 1;
          const errMsg = sendErr instanceof Error ? sendErr.message : 'SMTP send failed';
          processedJobs.push({
            ...job,
            id: stableId,
            emailSubject: draft.subject,
            emailBody: draft.body,
            status: 'drafted',
            discoveredAt: nowTimestamp,
            sentAt: null,
            deliveryChannel: null,
            notes: `Auto-send failed (${errMsg}). Saved as draft for manual retry.`,
          });
        } finally {
          releaseSendQuota(sendSucceeded);
        }
      }

      // Send concise daily digest email strictly to the configured owner summary address
      let summaryEmailSent = false;
      const envDigestEmail = (process.env.JOB_SUMMARY_EMAIL || '').trim();
      const summaryRecipient = isValidEmailAddress(envDigestEmail)
        ? envDigestEmail
        : isValidEmailAddress(smtp.user)
          ? smtp.user
          : 'maheshgiri700@gmail.com';
      if (sendSummaryEmail && smtp.configured && isValidEmailAddress(summaryRecipient)) {
        try {
          const digestTransporter = transporter ?? createSmtpTransporter(smtp);
          const digestLines = [
            `Hi ${sanitizeEmailHeader(candidateName, 80)},`,
            '',
            `Here is your Daily AI Job Automation summary (${new Date().toUTCString()}):`,
            '',
            `• Safe matching openings discovered: ${processedJobs.length}`,
            `• Applications auto-sent via SMTP: ${autoSentCount}`,
            `• Current/previous employer posts blocked: ${excludedMatches.length}`,
            `• Skipped (no public HR email — direct portal apply): ${skippedNoEmailCount}`,
            `• Skipped (already applied earlier): ${skippedDuplicateCount}`,
            failedSendCount > 0 ? `• Failed sends (saved as drafts): ${failedSendCount}` : '',
            '',
            `Protected / Excluded Employers Enforced: ${excludedEmployers
              .map((emp) => sanitizeEmailHeader(emp, 80))
              .join(', ')}`,
            '',
            ...(sentRecords.length > 0
              ? [
                  'AUTO-SENT APPLICATIONS:',
                  ...sentRecords.map(
                    (r, i) =>
                      `${i + 1}. ${sanitizeEmailHeader(r.company, 80)} — ${sanitizeEmailHeader(r.roleTitle, 100)} (${sanitizeEmailHeader(r.sourceName, 50)})\n   To: ${sanitizeEmailHeader(r.hrEmail, 120)}\n   Subject: ${sanitizeEmailHeader(r.subject, 160)}`
                  ),
                  '',
                ]
              : []),
            ...(manualFollowUps.length > 0
              ? [
                  'DIRECT APPLY LINKS (No Public HR Email Listed):',
                  ...manualFollowUps.map(
                    (m, i) =>
                      `${i + 1}. ${sanitizeEmailHeader(m.company, 80)} — ${sanitizeEmailHeader(m.roleTitle, 100)} (${sanitizeEmailHeader(m.sourceName, 50)})\n   Apply: ${sanitizeHttpUrl(m.applyUrl) || 'Search on careers page'}`
                  ),
                  '',
                ]
              : []),
            ...(excludedMatches.length > 0
              ? [
                  'BLOCKED BY EMPLOYER PROTECTION:',
                  ...excludedMatches.map(
                    (b) =>
                      `• ${sanitizeEmailHeader(b.company, 80)} (${sanitizeEmailHeader(b.reason, 140)})`
                  ),
                  '',
                ]
              : []),
            'Manage your pipeline or adjust excluded companies anytime in Portfolio Admin → Job Automation.',
          ].filter((line) => line !== '');

          await digestTransporter.sendMail({
            from: fromField,
            to: summaryRecipient,
            subject: sanitizeEmailHeader(
              `Daily Job Automation Digest: ${autoSentCount} Auto-Sent, ${processedJobs.length} Found`,
              180
            ),
            text: digestLines.join('\n'),
          });
          summaryEmailSent = true;
        } catch (digestError) {
          console.error('Failed to send daily job digest email:', digestError);
        }
      }

      const runNotice =
        discoveryNotice ||
        (aiDraftingQuotaHit
          ? 'Gemini API quota reached (429) while drafting some emails — executive Native iOS templates were used automatically.'
          : undefined);

      const runSummary: SchedulerRunSummary = {
        runAt: new Date().toISOString(),
        dryRun,
        triggerSource,
        discoveredCount: processedJobs.length,
        excludedCount: excludedMatches.length,
        excludedCompaniesBlocked: excludedMatches.map((m) => m.company),
        autoSentCount,
        skippedNoEmailCount,
        skippedDuplicateCount,
        failedSendCount,
        summaryEmailSent,
        discoverySource,
        notice: runNotice,
      };

      recordScheduledRunResult({
        runSummary,
        jobs: processedJobs,
        sources,
        liveRunIstDate: !dryRun ? currentIstDate : null,
        newlySentEmails,
        newlyAppliedKeys,
      });
      const updatedHistory = loadSchedulerHistory();

      return {
        statusCode: 200,
        payload: {
          ok: true,
          istDate: currentIstDate,
          runSummary,
          runHistory: updatedHistory.runs,
          jobs: processedJobs,
          sources,
          excludedEmployersUsed: excludedEmployers,
          newlySentEmails,
          newlyAppliedKeys,
          discoverySource,
          notice: runNotice || null,
        },
      };
    } catch (error) {
      console.error('Scheduled job run failed:', error);
      const isQuota = isGeminiQuotaError(error);
      const message = isQuota
        ? 'Gemini API quota exceeded (429) and official career portals returned no matching roles right now. Check quota or select a billing-enabled GEMINI_API_KEY in Settings -> Secrets (aistudio.google.com/rate-limit).'
        : error instanceof Error
          ? error.message
          : 'Scheduled job automation run failed.';
      return {
        statusCode: isQuota ? 429 : 502,
        payload: { error: message, quotaExceeded: isQuota },
      };
    } finally {
      schedulerRunInProgress = false;
    }
  }

  app.post('/api/jobs/scheduled-run', requireAdminOrSchedulerAuth, async (req, res) => {
    const runLimit = scheduledRunLimiter.consume(getClientIpKey(req));
    if (runLimit.limited) {
      res.setHeader('Retry-After', String(runLimit.retryAfterSec));
      res.status(429).json({
        error: 'Scheduled automation rate limit reached. Please wait a few minutes before retrying.',
      });
      return;
    }
    const result = await executeScheduledJobAutomation((req.body ?? {}) as ScheduledRunRequestBody);
    res.status(result.statusCode).json(result.payload);
  });

  function startBuiltInDailyIstScheduler(): void {
    const smtp = getSmtpConfig();
    if (!IS_PROD || !isSchedulerSecretConfigured() || !smtp.configured) {
      return;
    }

    const bootTimer = setTimeout(() => {
      triggerOpportunisticMorningCatchup();
    }, 25_000);
    bootTimer.unref?.();

    const intervalTimer = setInterval(() => {
      triggerOpportunisticMorningCatchup();
    }, 120_000);
    intervalTimer.unref?.();
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error('Unhandled API error:', err);
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    next(err);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-vite-client-ws-when-hmr-off',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR WebSocket disabled when DISABLE_HMR=true */'
                  );
                }
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { httpServer, startBuiltInDailyIstScheduler };
}

createApp()
  .then(({ httpServer, startBuiltInDailyIstScheduler }) => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Portfolio server running at http://0.0.0.0:${PORT}`);
      startBuiltInDailyIstScheduler();
    });
  })
  .catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
