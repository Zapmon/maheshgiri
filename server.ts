import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import {
  extractJsonFromModelText,
  isValidEmailAddress,
  sanitizeEmailHeader,
  sanitizeHttpUrl,
  type JobSourceCitation,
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

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/jobs/capabilities', (_req, res) => {
    const smtp = getSmtpConfig();
    res.json({
      aiDiscoveryAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      smtpConfigured: smtp.configured,
      smtpHost: smtp.configured ? smtp.host : null,
      smtpFrom: smtp.configured ? smtp.from : null,
      hourlyLimit: MAX_SENDS_PER_HOUR,
    });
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

  app.post('/api/jobs/discover', requireAdminAuth, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in server secrets. Add it in Settings -> Secrets to enable live AI job discovery.',
      });
      return;
    }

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
      };

      const targetRoles = String(body.targetRoles || 'Senior iOS Developer, iOS & Flutter Developer').slice(0, 300);
      const locations = String(body.locations || 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India').slice(0, 300);
      const workMode = String(body.workMode || 'all').slice(0, 40);
      const keywords = String(body.keywords || 'Swift, SwiftUI, UIKit, Flutter, BLE, IoT').slice(0, 400);
      const maxResults = Math.min(Math.max(Number(body.maxResults) || 6, 3), 10);
      const topSkills = Array.isArray(body.topSkills) ? body.topSkills.slice(0, 25).join(', ') : keywords;
      const shippedApps = Array.isArray(body.shippedApps) ? body.shippedApps.slice(0, 8).join(', ') : '';

      const prompt = [
        `Search the live web for ${maxResults} real, current hiring opportunities for a Senior iOS & Flutter Developer matching this candidate profile:`,
        `- Candidate: ${body.candidateName || 'Mahesh Giri'} (${body.candidateRole || 'Senior iOS & Flutter Developer'})`,
        `- Experience: ${body.experienceSummary || '6+ years native iOS (Swift, SwiftUI, UIKit) + Flutter/GetX, Core Bluetooth (BLE), IoT/Alexa, CallKit VoIP, 25% cold-start improvement'}`,
        `- Core Skills: ${topSkills}`,
        shippedApps ? `- Live App Store Apps: ${shippedApps}` : '',
        `- Target Roles: ${targetRoles}`,
        `- Preferred Locations: ${locations}`,
        workMode !== 'all' ? `- Work Mode Preference: ${workMode}` : '',
        '',
        'Requirements:',
        '1. Use Google Search to find real companies actively hiring for iOS / Swift / Flutter / Mobile Engineer roles in those regions or remote.',
        '2. For each opening, include the real official careers/job posting URL (`applyUrl`).',
        '3. If the company publicly lists a real recruiting/careers/HR email address (e.g., careers@..., hr@..., talent@..., jobs@...) on their website or job listing, include it in `hrEmail`. NEVER fabricate or guess an email if none is publicly verifiable—leave `hrEmail` as an empty string "" when not publicly listed.',
        '4. Return ONLY valid JSON matching this exact shape (no prose before or after):',
        '{"jobs":[{"company":"","roleTitle":"","location":"","workMode":"Remote|Hybrid|Onsite","summary":"2 concise sentences describing the role and team","matchedSkills":["Swift","SwiftUI"],"whyGoodFit":"1 concise sentence explaining why Mahesh fits this specific company","hrEmail":"","hrContactName":"","applyUrl":"https://...","sourceName":"LinkedIn|Wellfound|Company Careers|Indeed|Naukri","salaryRange":""}]}',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are a precise technical job search assistant. Always use Google Search to find real current openings and return strictly valid JSON with no markdown or commentary.',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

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
        // Fallback: structure grounded prose into strict JSON without fabricating data
        const structuredPass = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction:
            'Extract only the real job opportunities already mentioned in the provided search notes into JSON. Never invent emails or URLs not present in the notes.',
          input: `Search Notes:\n${rawText.slice(0, 12_000)}\n\nVerified URLs:\n${sources
            .map((s) => `${s.title || 'Source'}: ${s.url}`)
            .join('\n')}`,
          generation_config: { thinking_level: 'low' },
          store: false,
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
      }

      const rawJobs = Array.isArray(parsed?.jobs) ? parsed.jobs : [];
      const jobs = rawJobs.slice(0, maxResults).map((item, idx) => {
        const candidateEmail = typeof item.hrEmail === 'string' ? item.hrEmail.trim() : '';
        const applyUrl = typeof item.applyUrl === 'string' ? sanitizeHttpUrl(item.applyUrl) : '';
        const sourceFallback = sources[idx]?.url || sources[0]?.url || '';
        return {
          company: String(item.company || '').trim().slice(0, 120),
          roleTitle: String(item.roleTitle || 'Senior iOS Developer').trim().slice(0, 140),
          location: String(item.location || locations).trim().slice(0, 120),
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
            isValidEmailAddress(candidateEmail) &&
            !ADMIN_EMAILS.has(candidateEmail.toLowerCase())
              ? candidateEmail
              : '',
          hrContactName: String(item.hrContactName || '').trim().slice(0, 100),
          applyUrl: applyUrl || sourceFallback,
          sourceUrl: sourceFallback || applyUrl,
          sourceName: String(item.sourceName || 'Web Search').trim().slice(0, 60),
          salaryRange: String(item.salaryRange || '').trim().slice(0, 80),
        };
      }).filter((job) => Boolean(job.company));

      res.json({ jobs, sources });
    } catch (error) {
      console.error('Job discovery error:', error);
      const message =
        error instanceof Error ? error.message : 'Unable to discover jobs right now.';
      res.status(502).json({ error: message });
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

      const job = body.job ?? {};
      const candidate = body.candidate ?? {};
      const tone = body.tone || 'concise-executive';

      const systemInstruction = [
        'You are an executive technical recruiter and career strategist writing on behalf of a Senior iOS & Flutter Developer.',
        'Write crisp, deeply authentic, human-sounding job application emails to HRs and Engineering Managers.',
        'Rules:',
        '- Zero clichés ("I am writing to express my utmost enthusiasm", "synergy", "passionate rockstar").',
        '- Keep the email under 180–220 words so busy HRs read every word in 20 seconds.',
        '- Lead immediately with role fit, years of experience, and concrete shipped proof (live App Store apps + 25% cold-start optimization).',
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
        body.customNote ? `Extra Candidate Note to include: ${body.customNote}` : '',
        `Resume PDF Attached: ${body.attachResumePdf !== false ? 'Yes (mention resume is attached)' : 'No (mention resume link on portfolio)'}`,
        '',
        'Candidate Profile:',
        `- Name: ${candidate.name || 'Mahesh Giri'}`,
        `- Headline Role: ${candidate.role || 'Senior iOS & Flutter Developer'}`,
        `- Location: ${candidate.location || 'Mohali, Punjab, India'}`,
        `- Availability / Notice Period: ${candidate.noticePeriod || 'Negotiable'}`,
        `- Email: ${candidate.email || 'maheshgiri700@gmail.com'}`,
        `- Portfolio URL: ${candidate.portfolioUrl || ''}`,
        `- LinkedIn: ${candidate.linkedinUrl || ''}`,
        `- Shipped Live App Store Apps: ${(candidate.shippedApps || []).join(', ')}`,
        `- Experience Highlights: ${(candidate.experienceHighlights || []).join(' | ')}`,
        `- Key Skills: ${(candidate.skills || []).slice(0, 25).join(', ')}`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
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
        res.status(502).json({
          error: 'AI returned an incomplete email draft. Please click "Tailor with AI" to retry.',
        });
        return;
      }

      res.json({
        subject: sanitizeEmailHeader(
          parsed.subject || `Application for ${job.roleTitle} — ${candidate.name || 'Mahesh Giri'}`,
          180
        ),
        body: draftBody,
      });
    } catch (error) {
      console.error('Draft email error:', error);
      const message = error instanceof Error ? error.message : 'Unable to draft outreach email.';
      res.status(502).json({ error: message });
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

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Portfolio server running at http://0.0.0.0:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
