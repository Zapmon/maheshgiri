import type { PortfolioContent } from './portfolioStore';

export type JobOutreachStatus =
  | 'discovered'
  | 'drafted'
  | 'sent'
  | 'replied'
  | 'interview'
  | 'archived';

export type WorkModeFilter = 'all' | 'remote' | 'hybrid' | 'onsite';
export type EmailTone = 'concise-executive' | 'technical-depth' | 'startup-direct';

export interface JobSourceCitation {
  url: string;
  title?: string;
}

export interface JobOpportunity {
  id: string;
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
  status: JobOutreachStatus;
  emailSubject: string;
  emailBody: string;
  attachResumePdf: boolean;
  discoveredAt: string;
  sentAt: string | null;
  deliveryChannel: 'smtp' | 'gmail-web' | 'mailto' | 'manual' | null;
  notes: string;
  isManual: boolean;
}

export interface JobSearchPreferences {
  targetRoles: string;
  locations: string;
  workMode: WorkModeFilter;
  keywords: string;
  emailTone: EmailTone;
  portfolioUrl: string;
  resumePublicUrl: string;
  noticePeriod: string;
  maxResults: number;
}

export interface JobAutomationStore {
  preferences: JobSearchPreferences;
  jobs: JobOpportunity[];
  lastSearchAt: string | null;
  lastSources: JobSourceCitation[];
}

export const JOB_AUTOMATION_STORAGE_KEY = 'mahesh_portfolio_job_automation_v1';

const SIMPLE_EMAIL_REGEX = /^[^\s@<>,"'\\;:]{1,64}@[^\s@<>,"'\\;:]{1,253}\.[^\s@<>,"'\\;:]{2,63}$/;

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) {
    return false;
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return false;
  }
  return SIMPLE_EMAIL_REGEX.test(trimmed);
}

export function sanitizeEmailHeader(value: string, maxLength = 220): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeHttpUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export const PUBLIC_PORTFOLIO_URL = 'https://zapmon.github.io/maheshgiri/';

export function resolveSafePublicPortfolioUrl(rawUrl?: string): string {
  const candidate = (rawUrl || '').trim().replace(/#.*$/, '');
  const clean = sanitizeHttpUrl(candidate);
  if (!clean) {
    return PUBLIC_PORTFOLIO_URL;
  }
  try {
    const { hostname } = new URL(clean);
    const lower = hostname.toLowerCase();
    if (
      lower === 'localhost' ||
      lower === '127.0.0.1' ||
      lower === '0.0.0.0' ||
      lower.startsWith('ais-dev-') ||
      lower.startsWith('ais-pre-')
    ) {
      return PUBLIC_PORTFOLIO_URL;
    }
    return clean;
  } catch {
    return PUBLIC_PORTFOLIO_URL;
  }
}

export function getDefaultJobSearchPreferences(): JobSearchPreferences {
  const browserUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : PUBLIC_PORTFOLIO_URL;
  return {
    targetRoles: 'Senior iOS Developer, Lead iOS Engineer, iOS & Flutter Developer',
    locations: 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India',
    workMode: 'all',
    keywords: 'Swift, SwiftUI, UIKit, Flutter, Core Bluetooth, IoT, CallKit, Mobile Architecture',
    emailTone: 'concise-executive',
    portfolioUrl: resolveSafePublicPortfolioUrl(browserUrl),
    resumePublicUrl: '',
    noticePeriod: 'Immediate / Negotiable',
    maxResults: 6,
  };
}

export function extractPortfolioSkillList(content: PortfolioContent): string[] {
  const unique = new Set<string>();
  for (const group of content.skillGroups) {
    for (const item of group.skills) {
      const cleaned = item.trim();
      if (cleaned) unique.add(cleaned);
    }
  }
  return Array.from(unique);
}

export function computeSkillOverlap(
  jobSkills: string[],
  portfolioSkills: string[]
): { matched: string[]; scoreLabel: string } {
  const normalizedPortfolio = portfolioSkills.map((s) => ({
    raw: s,
    lower: s.toLowerCase(),
  }));

  const matched = new Set<string>();
  for (const skill of jobSkills) {
    const lower = skill.trim().toLowerCase();
    if (!lower) continue;
    const hit = normalizedPortfolio.find(
      (p) => p.lower === lower || p.lower.includes(lower) || lower.includes(p.lower)
    );
    if (hit) {
      matched.add(skill.trim());
    }
  }

  const matchedArr = Array.from(matched);
  if (jobSkills.length === 0) {
    return { matched: [], scoreLabel: 'Core stack fit' };
  }
  return {
    matched: matchedArr,
    scoreLabel: `${matchedArr.length}/${jobSkills.length} key skills matched`,
  };
}

export function extractJsonFromModelText(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Model returned an empty response.');
  }

  // Strip optional ```json ... ``` markdown fences
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    // Attempt to isolate first outer JSON object or array
    const objStart = candidate.indexOf('{');
    const objEnd = candidate.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(candidate.slice(objStart, objEnd + 1));
    }
    const arrStart = candidate.indexOf('[');
    const arrEnd = candidate.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      return JSON.parse(candidate.slice(arrStart, arrEnd + 1));
    }
    throw new Error('Could not parse structured job JSON from model output.');
  }
}

export function buildDeterministicProfessionalEmail(
  job: Pick<
    JobOpportunity,
    'company' | 'roleTitle' | 'hrContactName' | 'matchedSkills' | 'whyGoodFit'
  > & { attachResumePdf?: boolean },
  content: PortfolioContent,
  prefs: Pick<JobSearchPreferences, 'emailTone' | 'portfolioUrl' | 'noticePeriod'>,
  customNote?: string
): { subject: string; body: string } {
  const { profile, liveApps, experience } = content;
  const greetingName = job.hrContactName.trim()
    ? `Dear ${job.hrContactName.trim()},`
    : `Dear ${job.company} Hiring Team,`;

  const topSkills =
    job.matchedSkills.length > 0
      ? job.matchedSkills.slice(0, 5).join(', ')
      : 'Swift, SwiftUI, UIKit, Flutter, and Core Bluetooth (BLE)';

  const featuredApps = liveApps
    .slice(0, 3)
    .map((app) => app.name)
    .join(', ');

  const currentExp = experience[0];
  const experienceHighlight = currentExp
    ? `At ${currentExp.company} (${currentExp.role}): ${currentExp.highlight}`
    : 'I bring 6+ years of production native iOS (Swift, SwiftUI, UIKit) and cross-platform Flutter engineering experience.';

  const subject =
    prefs.emailTone === 'startup-direct'
      ? `${job.roleTitle} Application — ${profile.name} (6+ Yrs iOS & Flutter)`
      : `Application for ${job.roleTitle} — ${profile.name} (${profile.role})`;

  const opener =
    prefs.emailTone === 'technical-depth'
      ? `I am writing to express strong interest in the ${job.roleTitle} role at ${job.company}. Over the past 6+ years, I have architected and shipped ${liveApps.length} live Apple App Store applications across native Swift/SwiftUI/UIKit, Flutter, Core Bluetooth (BLE), CallKit/PushKit VoIP, and IoT ecosystems.`
      : prefs.emailTone === 'startup-direct'
        ? `I came across the ${job.roleTitle} opening at ${job.company} and would love to contribute to your mobile engineering roadmap. I specialize in shipping high-reliability iOS and Flutter apps end-to-end—from architecture and SDK integrations to App Store releases.`
        : `I hope you are doing well. I am writing to apply for the ${job.roleTitle} position at ${job.company}. With 6+ years of hands-on experience building production iOS and Flutter applications, my background aligns closely with your team's technical stack.`;

  const fitLine = job.whyGoodFit.trim()
    ? `Why this role stands out: ${job.whyGoodFit.trim()}`
    : `Key alignment: Hands-on production depth across ${topSkills}.`;

  const cleanCustomNote = (customNote || '').trim();
  const portfolioLine = prefs.portfolioUrl.trim()
    ? `Portfolio: ${prefs.portfolioUrl.trim()}`
    : '';
  const linkedinLine = profile.linkedinUrl.trim()
    ? `LinkedIn: ${profile.linkedinUrl.trim()}`
    : '';

  const closingLine =
    job.attachResumePdf !== false
      ? 'I have attached my latest resume (PDF) for your review and would welcome the opportunity to discuss how I can help accelerate your upcoming mobile releases.'
      : 'My full portfolio, shipped App Store links, and resume are available at the links below—I would welcome the opportunity to discuss how I can help accelerate your upcoming mobile releases.';

  const bodyLines = [
    greetingName,
    '',
    opener,
    '',
    'Highlights of my recent work:',
    `• ${experienceHighlight}`,
    `• Shipped ${liveApps.length} live production apps on the Apple App Store${featuredApps ? ` including ${featuredApps}` : ''}.`,
    `• ${fitLine}`,
    ...(cleanCustomNote ? [`• Additional note: ${cleanCustomNote}`] : []),
    `• Availability: ${prefs.noticePeriod.trim() || 'Negotiable'} · Location: ${profile.location}.`,
    '',
    closingLine,
    '',
    'Best regards,',
    profile.name,
    profile.role,
    [portfolioLine, linkedinLine].filter(Boolean).join(' | '),
    profile.email,
  ];

  return {
    subject: sanitizeEmailHeader(subject, 180),
    body: bodyLines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
  };
}

export function buildGmailComposeUrl(input: {
  to: string;
  subject: string;
  body: string;
}): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: input.to.trim(),
    su: sanitizeEmailHeader(input.subject, 200),
    body: input.body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function buildOutreachMailtoUrl(input: {
  to: string;
  subject: string;
  body: string;
}): string {
  const params = new URLSearchParams({
    subject: sanitizeEmailHeader(input.subject, 200),
    body: input.body,
  });
  const encodedQuery = params.toString().replace(/\+/g, '%20');
  return `mailto:${encodeURIComponent(input.to.trim())}?${encodedQuery}`;
}

export function normalizeJobOpportunity(raw: Partial<JobOpportunity>, index = 0): JobOpportunity {
  const now = new Date().toISOString();
  const validStatuses: JobOutreachStatus[] = [
    'discovered',
    'drafted',
    'sent',
    'replied',
    'interview',
    'archived',
  ];
  const status = validStatuses.includes(raw.status as JobOutreachStatus)
    ? (raw.status as JobOutreachStatus)
    : raw.emailSubject && raw.emailBody
      ? 'drafted'
      : 'discovered';

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `job-${Date.now()}-${index}`,
    company: typeof raw.company === 'string' ? raw.company.trim().slice(0, 120) : 'Hiring Company',
    roleTitle:
      typeof raw.roleTitle === 'string' && raw.roleTitle.trim()
        ? raw.roleTitle.trim().slice(0, 140)
        : 'Senior iOS Developer',
    location: typeof raw.location === 'string' ? raw.location.trim().slice(0, 120) : 'India / Remote',
    workMode: typeof raw.workMode === 'string' ? raw.workMode.trim().slice(0, 40) : 'Hybrid / Remote',
    summary: typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 600) : '',
    matchedSkills: Array.isArray(raw.matchedSkills)
      ? raw.matchedSkills
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 60))
          .slice(0, 12)
      : [],
    whyGoodFit: typeof raw.whyGoodFit === 'string' ? raw.whyGoodFit.trim().slice(0, 400) : '',
    hrEmail: typeof raw.hrEmail === 'string' ? raw.hrEmail.trim().slice(0, 160) : '',
    hrContactName:
      typeof raw.hrContactName === 'string' ? raw.hrContactName.trim().slice(0, 100) : '',
    applyUrl: typeof raw.applyUrl === 'string' ? sanitizeHttpUrl(raw.applyUrl) : '',
    sourceUrl: typeof raw.sourceUrl === 'string' ? sanitizeHttpUrl(raw.sourceUrl) : '',
    sourceName: typeof raw.sourceName === 'string' ? raw.sourceName.trim().slice(0, 80) : '',
    salaryRange: typeof raw.salaryRange === 'string' ? raw.salaryRange.trim().slice(0, 80) : '',
    status,
    emailSubject: typeof raw.emailSubject === 'string' ? raw.emailSubject.slice(0, 220) : '',
    emailBody: typeof raw.emailBody === 'string' ? raw.emailBody.slice(0, 8000) : '',
    attachResumePdf: raw.attachResumePdf !== false,
    discoveredAt: typeof raw.discoveredAt === 'string' ? raw.discoveredAt : now,
    sentAt: typeof raw.sentAt === 'string' ? raw.sentAt : null,
    deliveryChannel:
      raw.deliveryChannel === 'smtp' ||
      raw.deliveryChannel === 'gmail-web' ||
      raw.deliveryChannel === 'mailto' ||
      raw.deliveryChannel === 'manual'
        ? raw.deliveryChannel
        : null,
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 1000) : '',
    isManual: Boolean(raw.isManual),
  };
}

export function parseImportedJobAutomationStore(
  rawJson: string
): { ok: true; data: JobAutomationStore } | { ok: false; error: string } {
  const defaults: JobAutomationStore = {
    preferences: getDefaultJobSearchPreferences(),
    jobs: [],
    lastSearchAt: null,
    lastSources: [],
  };

  try {
    const parsed = JSON.parse(rawJson) as Partial<JobAutomationStore>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.jobs)) {
      return {
        ok: false,
        error: 'Invalid backup file. Expected a Job Automation pipeline JSON containing a "jobs" list.',
      };
    }

    const mergedPrefs: JobSearchPreferences = {
      ...defaults.preferences,
      ...(parsed.preferences ?? {}),
    };
    mergedPrefs.portfolioUrl = resolveSafePublicPortfolioUrl(mergedPrefs.portfolioUrl);

    return {
      ok: true,
      data: {
        preferences: mergedPrefs,
        jobs: parsed.jobs.slice(0, 200).map((item, idx) => normalizeJobOpportunity(item, idx)),
        lastSearchAt: typeof parsed.lastSearchAt === 'string' ? parsed.lastSearchAt : null,
        lastSources: Array.isArray(parsed.lastSources)
          ? parsed.lastSources
              .filter(
                (s): s is JobSourceCitation =>
                  Boolean(s) && typeof s.url === 'string' && Boolean(sanitizeHttpUrl(s.url))
              )
              .slice(0, 20)
          : [],
      },
    };
  } catch {
    return { ok: false, error: 'Could not parse JSON. Please select a valid exported pipeline file.' };
  }
}

export function loadJobAutomationStore(): JobAutomationStore {
  const defaults: JobAutomationStore = {
    preferences: getDefaultJobSearchPreferences(),
    jobs: [],
    lastSearchAt: null,
    lastSources: [],
  };

  if (typeof window === 'undefined') {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(JOB_AUTOMATION_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = parseImportedJobAutomationStore(raw);
    return parsed.ok ? parsed.data : defaults;
  } catch {
    return defaults;
  }
}

export function saveJobAutomationStore(store: JobAutomationStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(JOB_AUTOMATION_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota / private mode failures
  }
}
