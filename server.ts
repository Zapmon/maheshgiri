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
  checkCompanyExclusion,
  extractExcludedEmployerList,
  extractJsonFromModelText,
  isFlutterOnlyRole,
  isGeminiQuotaError,
  isValidEmailAddress,
  normalizeHimalayasJobItems,
  resolveSafePublicPortfolioUrl,
  sanitizeEmailHeader,
  sanitizeHttpUrl,
  type GithubWorkflowRunInfo,
  type JobSourceCitation,
  type RawHimalayasJobItem,
  type SchedulerHistorySnapshot,
  type SchedulerRunSummary,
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

async function verifyAdminFirebaseIdToken(
  token: string
): Promise<{ uid: string; email: string } | null> {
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
  try {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({
        error: 'Admin authentication required. Please sign in with your authorized Google account.',
      });
      return;
    }

    const verified = await verifyAdminFirebaseIdToken(match[1].trim());
    if (!verified) {
      res.status(403).json({
        error: 'Unauthorized admin session. Please sign in with an authorized portfolio admin account.',
      });
      return;
    }

    res.locals.adminUser = verified;
    next();
  } catch (error) {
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
  if (expected.length < 16 || !candidateToken) {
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
  try {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({
        error: 'Authentication required. Provide a valid Admin Firebase ID token or JOB_SCHEDULER_SECRET.',
      });
      return;
    }

    const token = match[1].trim();
    if (verifySchedulerSecret(token)) {
      res.locals.authMode = 'scheduler-secret';
      next();
      return;
    }

    const verified = await verifyAdminFirebaseIdToken(token);
    if (verified) {
      res.locals.authMode = 'firebase-admin';
      res.locals.adminUser = verified;
      next();
      return;
    }

    res.status(403).json({
      error: 'Invalid credentials for job scheduler.',
    });
  } catch (error) {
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
      };
      return schedulerHistoryMemory;
    }
  } catch {
    // Ignore malformed cache file and start clean
  }
  schedulerHistoryMemory = { runs: [], jobs: [], sources: [] };
  return schedulerHistoryMemory;
}

function recordScheduledRunResult(entry: {
  runSummary: SchedulerRunSummary;
  jobs: StoredScheduledJob[];
  sources: JobSourceCitation[];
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

  const next: InternalSchedulerHistory = {
    runs: [entry.runSummary, ...current.runs].slice(0, 15),
    jobs: Array.from(byKey.values()).slice(0, 60),
    sources: mergedSources.slice(0, 20),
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

const LIVE_HIMALAYAS_IOS_FEED_URLS = [
  'https://himalayas.app/jobs/api/search?q=iOS+India&limit=25',
  'https://himalayas.app/jobs/api/search?q=iOS&worldwide=true&limit=25',
  'https://himalayas.app/jobs/api/search?q=Swift&worldwide=true&limit=25',
  'https://himalayas.app/jobs/api/search?q=SwiftUI&worldwide=true&limit=25',
] as const;

async function fetchLiveHimalayasIosJobs(params: {
  excludedEmployers: string[];
  maxResults: number;
}): Promise<{
  jobs: DiscoveredJobPayload[];
  sources: JobSourceCitation[];
  excludedMatches: Array<{ company: string; matchedRule: string; reason: string }>;
}> {
  const responses = await Promise.allSettled(
    LIVE_HIMALAYAS_IOS_FEED_URLS.map(async (feedUrl) => {
      const response = await fetch(feedUrl, {
        signal: AbortSignal.timeout(6500),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'PortfolioJobDiscovery/1.0',
        },
      });
      if (!response.ok) {
        throw new Error(`Feed returned HTTP ${response.status}`);
      }
      const data = (await response.json()) as { jobs?: RawHimalayasJobItem[] };
      return Array.isArray(data.jobs) ? data.jobs : [];
    })
  );

  const combinedRaw: RawHimalayasJobItem[] = [];
  for (const settled of responses) {
    if (settled.status === 'fulfilled') {
      combinedRaw.push(...settled.value);
    }
  }

  const { jobs, excludedMatches } = normalizeHimalayasJobItems(
    combinedRaw,
    params.excludedEmployers,
    params.maxResults
  );

  const sources: JobSourceCitation[] = jobs
    .filter((job) => Boolean(job.sourceUrl))
    .slice(0, 8)
    .map((job) => ({
      url: job.sourceUrl,
      title: `${job.company} — ${job.roleTitle}`,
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
  discoverySource: 'gemini-search' | 'live-job-feeds';
  notice?: string;
}> {
  if (!ai) {
    const fallback = await fetchLiveHimalayasIosJobs({
      excludedEmployers: params.excludedEmployers,
      maxResults: params.maxResults,
    });
    return {
      ...fallback,
      discoverySource: 'live-job-feeds',
      notice:
        'GEMINI_API_KEY is not configured — fetched live Native iOS openings from public Himalayas job feeds instead.',
    };
  }

  const excludedLine =
    params.excludedEmployers.length > 0
      ? `- STRICTLY EXCLUDE Current & Previous Employers (NEVER include these companies or their subsidiaries): ${params.excludedEmployers.join(', ')}`
      : '';

  const prompt = [
    `Search the live web for ${params.maxResults} real, current hiring opportunities for a Senior Native iOS Developer matching this candidate profile:`,
    `- Candidate: ${params.candidateName} (${params.candidateRole})`,
    `- Experience: ${params.experienceSummary}`,
    `- Core Native iOS Skills: ${params.topSkills}`,
    params.shippedApps ? `- Live Apple App Store Apps: ${params.shippedApps}` : '',
    `- Target Roles: ${params.targetRoles}`,
    `- Preferred Locations: ${params.locations}`,
    params.workMode !== 'all' ? `- Work Mode Preference: ${params.workMode}` : '',
    excludedLine,
    '',
    'Requirements:',
    '1. Use Google Search to find real companies actively hiring for Native iOS / Swift / SwiftUI / UIKit / Lead iOS Engineer roles in those regions or remote.',
    '2. STRICT ROLE FOCUS: Do NOT return Flutter-only, Dart-only, React Native, or Android-only job openings. Focus strictly on Native iOS engineering roles (Swift, SwiftUI, UIKit).',
    '3. NEVER return any job from the excluded current/previous employers listed above.',
    '4. For each opening, include the real official careers/job posting URL (`applyUrl`).',
    '5. If the company publicly lists a real recruiting/careers/HR email address (e.g., careers@..., hr@..., talent@..., jobs@...) on their website or job listing, include it in `hrEmail`. NEVER fabricate or guess an email if none is publicly verifiable—leave `hrEmail` as an empty string "" when not publicly listed.',
    '6. Return ONLY valid JSON matching this exact shape (no prose before or after):',
    '{"jobs":[{"company":"","roleTitle":"","location":"","workMode":"Remote|Hybrid|Onsite","summary":"2 concise sentences describing the role and team","matchedSkills":["Swift","SwiftUI"],"whyGoodFit":"1 concise sentence explaining why Mahesh fits this specific company","hrEmail":"","hrContactName":"","applyUrl":"https://...","sourceName":"LinkedIn|Wellfound|Company Careers|Indeed|Naukri","salaryRange":""}]}',
  ]
    .filter(Boolean)
    .join('\n');

  let interaction;
  try {
    const result = await createInteractionWithQuotaFallback(ai, {
      system_instruction:
        'You are a precise Native iOS technical job search assistant. Always use Google Search to find real current Native iOS (Swift/SwiftUI/UIKit) openings, strictly omit Flutter-only roles and excluded employers, and return strictly valid JSON with no markdown or commentary.',
      input: prompt,
      tools: [{ type: 'google_search' }],
    });
    interaction = result.interaction;
  } catch (error) {
    if (isGeminiQuotaError(error)) {
      console.warn('Gemini Search hit 429 quota limit; switching to live Himalayas public iOS job feeds.');
      const fallback = await fetchLiveHimalayasIosJobs({
        excludedEmployers: params.excludedEmployers,
        maxResults: params.maxResults,
      });
      if (fallback.jobs.length > 0) {
        return {
          ...fallback,
          discoverySource: 'live-job-feeds',
          notice: GEMINI_QUOTA_FALLBACK_NOTICE,
        };
      }
    }
    throw error;
  }

  const rawText = interaction.output_text || '';
  const sources: JobSourceCitation[] = [];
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
                sources.push({ url: cleanUrl, title: ann.title });
              }
            }
          }
        }
      }
    }
  }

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
        input: `Search Notes:\n${rawText.slice(0, 12_000)}\n\nVerified URLs:\n${sources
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
        const fallback = await fetchLiveHimalayasIosJobs({
          excludedEmployers: params.excludedEmployers,
          maxResults: params.maxResults,
        });
        if (fallback.jobs.length > 0) {
          return {
            ...fallback,
            discoverySource: 'live-job-feeds',
            notice: GEMINI_QUOTA_FALLBACK_NOTICE,
          };
        }
      }
      throw structErr;
    }
  }

  const rawJobs = Array.isArray(parsed?.jobs) ? parsed.jobs : [];
  const normalizedJobs: DiscoveredJobPayload[] = rawJobs
    .slice(0, params.maxResults)
    .map((item, idx) => {
      const candidateEmail = typeof item.hrEmail === 'string' ? item.hrEmail.trim() : '';
      const applyUrl = typeof item.applyUrl === 'string' ? sanitizeHttpUrl(item.applyUrl) : '';
      const sourceFallback = sources[idx]?.url || sources[0]?.url || '';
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
        applyUrl: applyUrl || sourceFallback,
        sourceUrl: sourceFallback || applyUrl,
        sourceName: String(item.sourceName || 'Web Search').trim().slice(0, 60),
        salaryRange: String(item.salaryRange || '').trim().slice(0, 80),
      };
    })
    .filter((job) => Boolean(job.company));

  const safeJobs: DiscoveredJobPayload[] = [];
  const excludedMatches: Array<{ company: string; matchedRule: string; reason: string }> = [];

  for (const job of normalizedJobs) {
    if (isFlutterOnlyRole(job)) {
      continue;
    }
    const exclusion = checkCompanyExclusion(job, params.excludedEmployers);
    if (exclusion.excluded) {
      excludedMatches.push({
        company: job.company,
        matchedRule: exclusion.matchedRule || job.company,
        reason: exclusion.reason || 'Matched excluded employer',
      });
      continue;
    }
    safeJobs.push(job);
  }

  return { jobs: safeJobs, sources, excludedMatches, discoverySource: 'gemini-search' };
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
    'You are an executive technical recruiter and career strategist writing on behalf of a Senior Native iOS Developer (6+ years Swift, SwiftUI, UIKit).',
    'Write crisp, deeply authentic, human-sounding job application emails to HRs and Engineering Managers.',
    'Rules:',
    '- Zero clichés ("I am writing to express my utmost enthusiasm", "synergy", "passionate rockstar").',
    '- Keep the email under 180–220 words so busy HRs read every word in 20 seconds.',
    '- Lead immediately with Native iOS role fit, 6+ years of Swift/SwiftUI/UIKit depth, and concrete shipped proof (7 live App Store apps + 25% cold-start optimization). Do NOT position Flutter as a primary skill unless the job explicitly requires it.',
    '- Include 3 sharp, scannable bullet points tailored specifically to the target company and role.',
    '- End with a polite, confident call-to-action, notice period/availability, portfolio link, LinkedIn, and email signature.',
    '- Do not invent experience or metrics that are not in the candidate profile.',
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
    params.customNote ? `Extra Candidate Note to include: ${params.customNote}` : '',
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
    `- Shipped Live App Store Apps: ${(candidate.shippedApps || []).join(', ')}`,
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
            description: 'Clear, professional email subject line under 110 characters.',
          },
          body: {
            type: 'string',
            description: 'Plain-text professional application email body with clean line breaks.',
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
      parsed.subject || `Application for ${job.roleTitle} — ${candidate.name || 'Mahesh Giri'}`,
      180
    ),
    body: draftBody,
  };
}

function buildFallbackScheduledEmail(
  job: DiscoveredJobPayload,
  portfolioUrl: string,
  noticePeriod: string
): { subject: string; body: string } {
  const greeting = job.hrContactName
    ? `Dear ${job.hrContactName},`
    : `Dear ${job.company} Hiring Team,`;
  const skillsLine =
    job.matchedSkills.length > 0
      ? job.matchedSkills.slice(0, 5).join(', ')
      : 'Swift, SwiftUI, UIKit, Swift Concurrency, Core Bluetooth (BLE), and IoT';
  return {
    subject: sanitizeEmailHeader(
      `Application for ${job.roleTitle} — Mahesh Giri (Senior iOS Developer)`,
      180
    ),
    body: [
      greeting,
      '',
      `I am writing to apply for the ${job.roleTitle} role at ${job.company}. I bring 6+ years of production native iOS engineering experience (Swift, SwiftUI, UIKit) with 7 live applications shipped on the Apple App Store.`,
      '',
      'Key highlights:',
      '• Delivered 25% faster cold-start load times via Swift Concurrency, Instruments profiling, and ARC memory optimization.',
      '• Shipped 7 live App Store apps including ZenCabs, jiPBX SIP VoIP (CallKit/PushKit), and jiSECURE SmartHome/SmartOffice (BLE & Alexa Skills).',
      `• Core stack alignment: ${skillsLine}.`,
      `• Availability: ${noticePeriod} · Location: Mohali, Punjab, India.`,
      '',
      'I have attached my updated resume (PDF) for your review and would welcome the chance to discuss how I can contribute to your iOS engineering team.',
      '',
      'Best regards,',
      'Mahesh Giri',
      'Senior iOS Developer',
      `Portfolio: ${portfolioUrl} | LinkedIn: https://www.linkedin.com/in/mahesh-g-181a802a0`,
      'maheshgiri700@gmail.com',
    ].join('\n'),
  };
}

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/public-config', (_req, res) => {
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

  app.get('/api/jobs/capabilities', (_req, res) => {
    const smtp = getSmtpConfig();
    res.json({
      aiDiscoveryAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      smtpConfigured: smtp.configured,
      smtpHost: smtp.configured ? smtp.host : null,
      smtpFrom: smtp.configured ? smtp.from : null,
      schedulerSecretConfigured: isSchedulerSecretConfigured(),
      defaultExcludedEmployers: Array.from(DEFAULT_EXCLUDED_EMPLOYERS),
      hourlyLimit: MAX_SENDS_PER_HOUR,
    });
  });

  app.get('/api/jobs/scheduler-history', requireAdminAuth, async (_req, res) => {
    const history = loadSchedulerHistory();
    const latestGithubRun = await fetchLatestGithubCronRun();
    const snapshot: SchedulerHistorySnapshot & { ok: true } = {
      ok: true,
      runs: history.runs,
      jobs: history.jobs,
      sources: history.sources,
      latestGithubRun,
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
        ? 'Gemini API quota exceeded (429) and live fallback feeds returned no results right now. Check quota or select a billing-enabled GEMINI_API_KEY in Settings -> Secrets (aistudio.google.com/rate-limit).'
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

      // Hard server-side employer protection: never allow outbound outreach to current/previous employers
      const excludedEmployers = await resolveAllExcludedEmployers(
        Array.isArray(body.excludedCompanies) ? body.excludedCompanies : []
      );
      const exclusion = checkCompanyExclusion(
        {
          company: typeof body.company === 'string' ? body.company : '',
          hrEmail: toEmail,
          applyUrl: typeof body.applyUrl === 'string' ? body.applyUrl : '',
          sourceUrl: typeof body.sourceUrl === 'string' ? body.sourceUrl : '',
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

  app.post('/api/jobs/scheduled-run', requireAdminOrSchedulerAuth, async (req, res) => {
    const ai = createGeminiClient();

    if (schedulerRunInProgress) {
      res.status(409).json({
        error: 'A scheduled job automation run is already in progress. Please wait for it to finish.',
      });
      return;
    }

    schedulerRunInProgress = true;
    try {
      const body = (req.body ?? {}) as {
        targetRoles?: string;
        locations?: string;
        workMode?: string;
        keywords?: string;
        emailTone?: string;
        noticePeriod?: string;
        portfolioUrl?: string;
        maxResults?: number;
        autoSend?: boolean;
        dryRun?: boolean;
        maxAutoSends?: number;
        sendSummaryEmail?: boolean;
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
      };

      const targetRoles = String(body.targetRoles || DEFAULT_IOS_TARGET_ROLES).slice(0, 300);
      const locations = String(
        body.locations || 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India'
      ).slice(0, 300);
      const workMode = String(body.workMode || 'all').slice(0, 40);
      const keywords = String(body.keywords || DEFAULT_IOS_KEYWORDS).slice(0, 400);
      const emailTone = String(body.emailTone || 'concise-executive').slice(0, 40);
      const noticePeriod = String(body.noticePeriod || 'Immediate / Negotiable').slice(0, 80);
      const portfolioUrl = resolveSafePublicPortfolioUrl(body.portfolioUrl || PUBLIC_PORTFOLIO_URL);
      const maxResults = Math.min(Math.max(Number(body.maxResults) || 6, 3), 10);
      const dryRun = Boolean(body.dryRun);
      const autoSend = body.autoSend !== false && !dryRun;
      const maxAutoSends = Math.min(Math.max(Number(body.maxAutoSends) || 5, 1), 10);
      const sendSummaryEmail = body.sendSummaryEmail !== false && !dryRun;

      const candidateName = String(body.candidateName || 'Mahesh Giri').slice(0, 100);
      const candidateRole = 'Senior iOS Developer';
      const candidateLocation = String(body.candidateLocation || 'Mohali, Punjab, India').slice(0, 120);
      const candidateEmail = isValidEmailAddress(String(body.candidateEmail || ''))
        ? String(body.candidateEmail).trim()
        : 'maheshgiri700@gmail.com';
      const linkedinUrl =
        sanitizeHttpUrl(String(body.linkedinUrl || '')) ||
        'https://www.linkedin.com/in/mahesh-g-181a802a0';
      const shippedApps = Array.isArray(body.shippedApps) && body.shippedApps.length > 0
        ? body.shippedApps.slice(0, 8)
        : [
            'ZenCabs (5.0★)',
            'jiPBX SIP VoIP (5.0★)',
            'jiSECURE SmartHome (4.5★)',
            'jiSECURE SmartOffice',
            'Homeland Group',
            'Amartex',
            'Tryfineline',
          ];
      const topSkills =
        Array.isArray(body.topSkills) && body.topSkills.length > 0
          ? body.topSkills.filter((s) => !/flutter|dart|getx/i.test(String(s))).slice(0, 25)
          : keywords.split(',').map((k) => k.trim()).filter(Boolean);

      // Merge baseline current/previous employers + live Firestore Experience + env + request list
      const excludedEmployers = await resolveAllExcludedEmployers(
        Array.isArray(body.excludedCompanies) ? body.excludedCompanies : []
      );

      const sentEmailSet = new Set(
        (Array.isArray(body.previouslySentEmails) ? body.previouslySentEmails : [])
          .filter((e): e is string => typeof e === 'string')
          .slice(0, 500)
          .map((e) => e.trim().toLowerCase())
      );
      const appliedKeySet = new Set(
        (Array.isArray(body.previouslyAppliedKeys) ? body.previouslyAppliedKeys : [])
          .filter((k): k is string => typeof k === 'string')
          .slice(0, 500)
          .map((k) => k.trim().toLowerCase())
      );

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

      const smtp = getSmtpConfig();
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
      const sentRecords: Array<{ company: string; roleTitle: string; hrEmail: string; subject: string }> = [];
      const manualFollowUps: Array<{ company: string; roleTitle: string; applyUrl: string }> = [];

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
            draft = buildFallbackScheduledEmail(job, portfolioUrl, noticePeriod);
          }
        } else {
          draft = buildFallbackScheduledEmail(job, portfolioUrl, noticePeriod);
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

      // Send concise daily digest email to Mahesh so he has full visibility into automated outreach
      let summaryEmailSent = false;
      const summaryRecipient = (process.env.JOB_SUMMARY_EMAIL || candidateEmail).trim();
      if (sendSummaryEmail && smtp.configured && isValidEmailAddress(summaryRecipient)) {
        try {
          const digestTransporter = transporter ?? createSmtpTransporter(smtp);
          const digestLines = [
            `Hi ${candidateName},`,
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
            `Protected / Excluded Employers Enforced: ${excludedEmployers.join(', ')}`,
            '',
            ...(sentRecords.length > 0
              ? [
                  'AUTO-SENT APPLICATIONS:',
                  ...sentRecords.map(
                    (r, i) => `${i + 1}. ${r.company} — ${r.roleTitle}\n   To: ${r.hrEmail}\n   Subject: ${r.subject}`
                  ),
                  '',
                ]
              : []),
            ...(manualFollowUps.length > 0
              ? [
                  'DIRECT APPLY LINKS (No Public HR Email Listed):',
                  ...manualFollowUps.map(
                    (m, i) => `${i + 1}. ${m.company} — ${m.roleTitle}\n   Apply: ${m.applyUrl || 'Search on careers page'}`
                  ),
                  '',
                ]
              : []),
            ...(excludedMatches.length > 0
              ? [
                  'BLOCKED BY EMPLOYER PROTECTION:',
                  ...excludedMatches.map((b) => `• ${b.company} (${b.reason})`),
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
      });

      res.json({
        ok: true,
        runSummary,
        jobs: processedJobs,
        sources,
        excludedEmployersUsed: excludedEmployers,
        newlySentEmails,
        newlyAppliedKeys,
        discoverySource,
        notice: runNotice || null,
      });
    } catch (error) {
      console.error('Scheduled job run failed:', error);
      const isQuota = isGeminiQuotaError(error);
      const message = isQuota
        ? 'Gemini API quota exceeded (429) and fallback job feeds returned no results right now. Check quota or select a billing-enabled GEMINI_API_KEY in Settings -> Secrets (aistudio.google.com/rate-limit).'
        : error instanceof Error
          ? error.message
          : 'Scheduled job automation run failed.';
      res.status(isQuota ? 429 : 502).json({ error: message, quotaExceeded: isQuota });
    } finally {
      schedulerRunInProgress = false;
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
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

  return httpServer;
}

createApp()
  .then((httpServer) => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Portfolio server running at http://0.0.0.0:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
