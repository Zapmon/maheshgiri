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
export type TrustedSourceMode = 'all-trusted' | 'official-only' | 'trusted-portals';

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
  trustedSourcesMode: TrustedSourceMode;
  keywords: string;
  emailTone: EmailTone;
  portfolioUrl: string;
  resumePublicUrl: string;
  noticePeriod: string;
  maxResults: number;
  excludedCompanies: string;
  autoSendEnabled: boolean;
  maxAutoSendsPerRun: number;
  sendDailySummaryEmail: boolean;
}

export interface SchedulerRunSummary {
  runAt: string;
  dryRun: boolean;
  discoveredCount: number;
  excludedCount: number;
  excludedCompaniesBlocked: string[];
  autoSentCount: number;
  skippedNoEmailCount: number;
  skippedDuplicateCount: number;
  failedSendCount: number;
  summaryEmailSent: boolean;
  discoverySource?: 'gemini-search' | 'official-career-portals' | 'live-job-feeds';
  notice?: string;
}

export interface GithubWorkflowRunInfo {
  id: number;
  event: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
}

export interface SchedulerHistorySnapshot {
  runs: SchedulerRunSummary[];
  jobs: Partial<JobOpportunity>[];
  sources: JobSourceCitation[];
  latestGithubRun?: GithubWorkflowRunInfo | null;
}

export interface JobAutomationStore {
  preferences: JobSearchPreferences;
  jobs: JobOpportunity[];
  lastSearchAt: string | null;
  lastSources: JobSourceCitation[];
  lastSchedulerRun?: SchedulerRunSummary | null;
}

export const DEFAULT_EXCLUDED_EMPLOYERS = [
  'ToXSL Technologies',
  'Zapbuild Technologies',
] as const;

const COMPANY_NOISE_WORDS = new Set([
  'pvt',
  'private',
  'ltd',
  'limited',
  'inc',
  'incorporated',
  'llc',
  'llp',
  'corp',
  'corporation',
  'co',
  'company',
  'technologies',
  'technology',
  'tech',
  'solutions',
  'solution',
  'software',
  'systems',
  'services',
  'infotech',
  'info',
  'labs',
  'lab',
  'india',
  'group',
  'global',
  'digital',
  'international',
  'enterprises',
  'enterprise',
  'consulting',
  'consultancy',
  'studio',
  'studios',
  'networks',
  'network',
  'ventures',
  'holdings',
]);

function normalizeTextTokens(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function extractCompanyCoreKey(raw: string): { full: string; core: string; coreTokens: string[] } {
  const cleaned = raw.trim().toLowerCase().replace(/^@/, '');
  const tokens = normalizeTextTokens(cleaned);
  const coreTokens = tokens.filter((token) => !COMPANY_NOISE_WORDS.has(token));
  const full = tokens.join('');
  const core = (coreTokens.length > 0 ? coreTokens : tokens).join('');
  return { full, core, coreTokens };
}

function extractDomainFromRule(rule: string): string | null {
  const trimmed = rule.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.startsWith('@')) {
    const domain = trimmed.slice(1).trim();
    return domain.includes('.') ? domain : null;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function extractExcludedEmployerList(
  experienceCompanies: string[] = [],
  customExcludedText = '',
  baseline: readonly string[] = DEFAULT_EXCLUDED_EMPLOYERS
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushEntry = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  for (const company of baseline) {
    pushEntry(company);
  }
  for (const company of experienceCompanies) {
    pushEntry(company);
  }
  for (const piece of customExcludedText.split(/[\n,;]+/)) {
    pushEntry(piece);
  }

  return result;
}

export function checkCompanyExclusion(
  candidate: {
    company?: string;
    hrEmail?: string;
    applyUrl?: string;
    sourceUrl?: string;
  },
  excludedCompanies: string[]
): { excluded: boolean; matchedRule: string | null; reason: string | null } {
  const rules = excludedCompanies.map((r) => r.trim()).filter(Boolean);
  if (rules.length === 0) {
    return { excluded: false, matchedRule: null, reason: null };
  }

  const companyName = (candidate.company || '').trim();
  const candidateCompanyKeys = companyName ? extractCompanyCoreKey(companyName) : null;

  const emailLower = (candidate.hrEmail || '').trim().toLowerCase();
  const emailDomain = emailLower.includes('@') ? emailLower.split('@')[1] || '' : '';
  const emailDomainCompact = emailDomain.replace(/[^a-z0-9]/g, '');
  const emailDomainRoot = emailDomain.split('.')[0] || '';

  const urlsToInspect = [candidate.applyUrl || '', candidate.sourceUrl || '']
    .map((u) => sanitizeHttpUrl(u))
    .filter(Boolean);

  for (const rule of rules) {
    const explicitDomain = extractDomainFromRule(rule);
    if (explicitDomain) {
      if (
        emailDomain &&
        (emailDomain === explicitDomain || emailDomain.endsWith(`.${explicitDomain}`))
      ) {
        return {
          excluded: true,
          matchedRule: rule,
          reason: `HR email domain matches excluded employer domain (${rule})`,
        };
      }
      for (const urlStr of urlsToInspect) {
        try {
          const hostname = new URL(urlStr).hostname.toLowerCase();
          if (hostname === explicitDomain || hostname.endsWith(`.${explicitDomain}`)) {
            return {
              excluded: true,
              matchedRule: rule,
              reason: `Job URL host matches excluded employer domain (${rule})`,
            };
          }
        } catch {
          // ignore invalid URL
        }
      }
      continue;
    }

    const ruleKeys = extractCompanyCoreKey(rule);
    if (!ruleKeys.full) continue;

    // 1. Check company name match
    if (candidateCompanyKeys && candidateCompanyKeys.full) {
      const exactFullMatch = candidateCompanyKeys.full === ruleKeys.full;
      const exactCoreMatch =
        ruleKeys.core.length >= 3 &&
        candidateCompanyKeys.core.length >= 3 &&
        (candidateCompanyKeys.core === ruleKeys.core ||
          candidateCompanyKeys.core.includes(ruleKeys.core) ||
          (ruleKeys.core.length >= 5 && ruleKeys.core.includes(candidateCompanyKeys.core)));
      const fullContainsCore =
        ruleKeys.core.length >= 4 && candidateCompanyKeys.full.includes(ruleKeys.core);

      if (exactFullMatch || exactCoreMatch || fullContainsCore) {
        return {
          excluded: true,
          matchedRule: rule,
          reason: `Company "${companyName}" matches excluded employer "${rule}"`,
        };
      }
    }

    // 2. Check HR email domain match (e.g. hr@toxsl.com, careers@zapbuild.co.in)
    if (emailDomain && ruleKeys.core.length >= 4) {
      if (
        emailDomainRoot === ruleKeys.core ||
        emailDomainRoot.includes(ruleKeys.core) ||
        emailDomainCompact.includes(ruleKeys.core)
      ) {
        return {
          excluded: true,
          matchedRule: rule,
          reason: `HR email "${emailLower}" belongs to excluded employer "${rule}"`,
        };
      }
    }

    // 3. Check apply/source URL host and company-slug path match
    if (ruleKeys.core.length >= 4) {
      for (const urlStr of urlsToInspect) {
        try {
          const parsed = new URL(urlStr);
          const hostCompact = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9]/g, '');
          const pathLower = parsed.pathname.toLowerCase();
          const pathCompact = pathLower.replace(/[^a-z0-9]/g, '');
          if (
            hostCompact.includes(ruleKeys.core) ||
            (pathLower.includes('/company/') && pathCompact.includes(ruleKeys.core)) ||
            (pathLower.includes('/jobs/') && pathCompact.includes(ruleKeys.core))
          ) {
            return {
              excluded: true,
              matchedRule: rule,
              reason: `Job link (${parsed.hostname}) references excluded employer "${rule}"`,
            };
          }
        } catch {
          // ignore invalid URL
        }
      }
    }
  }

  return { excluded: false, matchedRule: null, reason: null };
}

export function isFlutterOnlyRole(candidate: {
  roleTitle?: string;
  summary?: string;
}): boolean {
  const title = (candidate.roleTitle || '').trim().toLowerCase();
  if (!title) return false;
  const mentionsFlutter = /\b(flutter|dart)\b/i.test(title);
  const mentionsIos = /\b(ios|swift|swiftui|uikit|apple)\b/i.test(title);
  if (mentionsFlutter && !mentionsIos) {
    return true;
  }
  const summary = (candidate.summary || '').toLowerCase();
  if (
    /\b(react native|android developer|kotlin developer)\b/i.test(title) &&
    !mentionsIos
  ) {
    return true;
  }
  if (
    mentionsFlutter &&
    mentionsIos &&
    /\b(3\+|4\+|5\+)\s*years?\s*(of\s*)?(experience\s*(in|with)\s*)?flutter\b/i.test(summary)
  ) {
    return true;
  }
  return false;
}

export function isNativeIosRoleMatch(candidate: {
  roleTitle?: string;
  summary?: string;
}): boolean {
  const title = (candidate.roleTitle || '').trim();
  if (!title) return false;
  if (isFlutterOnlyRole(candidate)) {
    return false;
  }
  const hasExplicitIosTitle = /\b(ios|swift|swiftui|uikit|iphone|ipad|apple\s+mobile|objective-c)\b/i.test(
    title
  );
  if (hasExplicitIosTitle) {
    return true;
  }
  const isMobileEngineerTitle = /\bmobile\s+(software\s+)?(engineer|developer|architect|lead)\b/i.test(
    title
  );
  if (isMobileEngineerTitle) {
    const summary = (candidate.summary || '').toLowerCase();
    return /\b(ios|swift|swiftui|uikit)\b/i.test(summary);
  }
  return false;
}

export function isGeminiQuotaError(error: unknown): boolean {
  if (!error) return false;
  const record = error as { status?: number; code?: number | string; message?: string };
  if (record.status === 429 || record.code === 429 || record.code === 'RESOURCE_EXHAUSTED') {
    return true;
  }
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof record.message === 'string'
          ? record.message
          : String(error);
  return /\b429\b|resource_exhausted|exceeded your current quota|quota exceeded|rate[- ]limit|too many requests/i.test(
    message
  );
}

export const GEMINI_QUOTA_FALLBACK_NOTICE =
  'Gemini Google Search quota reached (429) on the current API key — automatically queried verified Official Company Career Portals (Greenhouse, Lever, Ashby & SmartRecruiters) instead. To search LinkedIn, Indeed, and Naukri live too, enable billing on your GEMINI_API_KEY in Settings -> Secrets (aistudio.google.com/rate-limit).';

export const TRUSTED_JOB_PORTAL_LABELS: ReadonlyArray<{ domain: string; label: string }> = [
  { domain: 'linkedin.com', label: 'LinkedIn' },
  { domain: 'indeed.com', label: 'Indeed' },
  { domain: 'naukri.com', label: 'Naukri' },
  { domain: 'wellfound.com', label: 'Wellfound' },
  { domain: 'glassdoor.com', label: 'Glassdoor' },
  { domain: 'glassdoor.co.in', label: 'Glassdoor' },
  { domain: 'instahyre.com', label: 'Instahyre' },
  { domain: 'hirist.tech', label: 'Hirist' },
  { domain: 'cutshort.io', label: 'Cutshort' },
  { domain: 'foundit.in', label: 'Foundit' },
  { domain: 'iimjobs.com', label: 'IIMJobs' },
  { domain: 'builtin.com', label: 'BuiltIn' },
  { domain: 'dice.com', label: 'Dice' },
];

export const OFFICIAL_ATS_LABELS: ReadonlyArray<{ domain: string; label: string }> = [
  { domain: 'greenhouse.io', label: 'Official Careers (Greenhouse)' },
  { domain: 'lever.co', label: 'Official Careers (Lever)' },
  { domain: 'ashbyhq.com', label: 'Official Careers (Ashby)' },
  { domain: 'smartrecruiters.com', label: 'Official Careers (SmartRecruiters)' },
  { domain: 'myworkdayjobs.com', label: 'Official Careers (Workday)' },
  { domain: 'workable.com', label: 'Official Careers (Workable)' },
  { domain: 'darwinbox.in', label: 'Official Careers (Darwinbox)' },
  { domain: 'bamboohr.com', label: 'Official Careers (BambooHR)' },
  { domain: 'icims.com', label: 'Official Careers (iCIMS)' },
  { domain: 'jobvite.com', label: 'Official Careers (Jobvite)' },
  { domain: 'keka.com', label: 'Official Careers (Keka)' },
  { domain: 'zohorecruit.com', label: 'Official Careers (Zoho Recruit)' },
  { domain: 'rippling.com', label: 'Official Careers (Rippling)' },
  { domain: 'careerpuck.com', label: 'Official Careers' },
];

const UNTRUSTED_OR_NON_JOB_DOMAINS = [
  'himalayas.app',
  'jooble.org',
  'jobrapido.com',
  'talent.com',
  'neuvoo.com',
  'simplyhired.com',
  'simplyhired.co.in',
  'trovit.com',
  'trovit.co.in',
  'bebee.com',
  'expertini.com',
  'lensa.com',
  'jobisjob.com',
  'careerjet.com',
  'careerjet.co.in',
  'adzuna.com',
  'adzuna.in',
  'zippia.com',
  'jora.com',
  'whatjobs.com',
  'remotive.com',
  'remoteok.com',
  'workingnomads.com',
  'remotewoman.com',
  'flexjobs.com',
  'medium.com',
  'quora.com',
  'youtube.com',
  'reddit.com',
  'wikipedia.org',
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'pinterest.com',
] as const;

function hostMatchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function evaluateTrustedJobSource(input: {
  company?: string;
  applyUrl?: string;
  sourceUrl?: string;
  sourceName?: string;
  mode?: TrustedSourceMode;
}): {
  trusted: boolean;
  tier: 'official-website' | 'trusted-portal' | 'rejected';
  canonicalSource: string;
  verifiedUrl: string;
  reason: string;
} {
  const mode: TrustedSourceMode = input.mode || 'all-trusted';
  const candidateUrls = [input.applyUrl || '', input.sourceUrl || '']
    .map((u) => sanitizeHttpUrl(u))
    .filter(Boolean);

  if (candidateUrls.length === 0) {
    return {
      trusted: false,
      tier: 'rejected',
      canonicalSource: '',
      verifiedUrl: '',
      reason: 'Missing valid HTTP(S) job or official careers URL.',
    };
  }

  let firstRejectionReason = 'URL is not from an official company website or a trusted job portal.';

  for (const urlStr of candidateUrls) {
    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      continue;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.toLowerCase();

    if (UNTRUSTED_OR_NON_JOB_DOMAINS.some((blocked) => hostMatchesDomain(hostname, blocked))) {
      firstRejectionReason = `Rejected untrusted aggregator/non-job source (${hostname}).`;
      continue;
    }

    const atsMatch = OFFICIAL_ATS_LABELS.find((entry) => hostMatchesDomain(hostname, entry.domain));
    if (atsMatch) {
      if (mode === 'trusted-portals') {
        firstRejectionReason = `Official ATS URL (${hostname}) skipped while "Trusted Job Portals Only" filter is active.`;
        continue;
      }
      return {
        trusted: true,
        tier: 'official-website',
        canonicalSource: atsMatch.label,
        verifiedUrl: urlStr,
        reason: `Verified official company ATS (${atsMatch.label}).`,
      };
    }

    const portalMatch = TRUSTED_JOB_PORTAL_LABELS.find((entry) =>
      hostMatchesDomain(hostname, entry.domain)
    );
    if (portalMatch) {
      if (mode === 'official-only') {
        firstRejectionReason = `Job portal URL (${portalMatch.label}) skipped while "Official Websites & ATS Only" filter is active.`;
        continue;
      }
      return {
        trusted: true,
        tier: 'trusted-portal',
        canonicalSource: portalMatch.label,
        verifiedUrl: urlStr,
        reason: `Verified trusted job portal (${portalMatch.label}).`,
      };
    }

    const isOfficialCareerHost =
      /^(careers|jobs|talent|recruiting|work)\./i.test(hostname) ||
      /\.(careers|jobs)$/i.test(hostname);
    const hasCareerPath =
      /\/(career|careers|jobs|job|positions|position|openings|opening|hiring|join-us|join)\b/i.test(
        pathname
      ) || parsed.search.toLowerCase().includes('gh_jid=');

    const companyKeys = input.company ? extractCompanyCoreKey(input.company) : null;
    const hostCompact = hostname.replace(/[^a-z0-9]/g, '');
    const matchesCompanyDomain = Boolean(
      companyKeys?.core && companyKeys.core.length >= 3 && hostCompact.includes(companyKeys.core)
    );

    if (isOfficialCareerHost || hasCareerPath || matchesCompanyDomain) {
      if (mode === 'trusted-portals') {
        firstRejectionReason = `Official website URL (${hostname}) skipped while "Trusted Job Portals Only" filter is active.`;
        continue;
      }
      return {
        trusted: true,
        tier: 'official-website',
        canonicalSource: 'Official Website',
        verifiedUrl: urlStr,
        reason: `Verified official company careers site (${hostname}).`,
      };
    }

    firstRejectionReason = `Unverified external domain (${hostname}) is neither an official career site nor an approved job portal.`;
  }

  return {
    trusted: false,
    tier: 'rejected',
    canonicalSource: '',
    verifiedUrl: '',
    reason: firstRejectionReason,
  };
}

export function stripHtmlToText(raw: string, maxLength = 500): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function extractPublicRecruitingEmailFromText(text: string): string {
  if (!text) return '';
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  const preferred: string[] = [];
  const secondary: string[] = [];

  for (const rawEmail of matches) {
    const email = rawEmail.trim().replace(/[.,;:]+$/, '');
    const lower = email.toLowerCase();
    if (!isValidEmailAddress(email)) continue;
    if (
      /^(no-?reply|donotreply|support|privacy|legal|security|abuse|admin|sales|info|hello|press|media)@/i.test(
        lower
      ) ||
      /(example\.com|test\.com|sentry\.io|greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com)$/i.test(
        lower
      )
    ) {
      continue;
    }
    if (/^(careers|jobs|hr|talent|recruiting|recruitment|hiring|people)@/i.test(lower)) {
      preferred.push(email);
    } else {
      secondary.push(email);
    }
  }
  return preferred[0] || secondary[0] || '';
}

export interface OfficialAtsRawItem {
  provider: 'Greenhouse' | 'Lever' | 'Ashby' | 'SmartRecruiters';
  companyName: string;
  roleTitle: string;
  location: string;
  applyUrl: string;
  sourceUrl?: string;
  descriptionHtmlOrText?: string;
  workModeHint?: string;
}

export interface NormalizedFeedJob {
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

const IOS_SKILL_MATCHERS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Swift', regex: /\bswift\b/i },
  { label: 'SwiftUI', regex: /\bswiftui\b/i },
  { label: 'UIKit', regex: /\buikit\b/i },
  { label: 'iOS', regex: /\bios\b/i },
  { label: 'Combine', regex: /\bcombine\b/i },
  { label: 'Swift Concurrency', regex: /\b(async\/await|concurrency)\b/i },
  { label: 'Core Data', regex: /\bcore\s*data\b/i },
  { label: 'Core Bluetooth (BLE)', regex: /\b(ble|bluetooth)\b/i },
  { label: 'MVVM', regex: /\bmvvm\b/i },
  { label: 'REST APIs', regex: /\b(rest|graphql|api)\b/i },
  { label: 'CI/CD', regex: /\b(fastlane|ci\/cd|xcode\s*cloud)\b/i },
];

function scorePreferredLocationFit(
  jobLocation: string,
  preferredLocations: string,
  workMode: string
): { score: number; matchesRegion: boolean; detectedWorkMode: string } {
  const locLower = jobLocation.toLowerCase();
  const isRemote = /\b(remote|worldwide|anywhere|work from home|distributed)\b/i.test(locLower);
  const isHybrid = /\bhybrid\b/i.test(locLower);
  const detectedWorkMode = isRemote ? 'Remote' : isHybrid ? 'Hybrid' : 'Onsite';

  if (workMode === 'remote' && !isRemote) {
    return { score: -10, matchesRegion: false, detectedWorkMode };
  }
  if (workMode === 'hybrid' && !isHybrid) {
    return { score: -5, matchesRegion: false, detectedWorkMode };
  }

  const indiaKeywords =
    /\b(india|mohali|chandigarh|bengaluru|bangalore|gurugram|gurgaon|noida|delhi|ncr|pune|hyderabad|mumbai|chennai|coimbatore|apac)\b/i;
  const isIndia = indiaKeywords.test(locLower);
  const isGlobalRemote =
    isRemote && !/\b(usa|united states|us only|canada|uk|germany|eu only|europe)\b/i.test(locLower);

  const prefTokens = preferredLocations
    .split(/[,;/]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 3);
  const tokenHits = prefTokens.filter((token) => locLower.includes(token)).length;

  let score = 0;
  if (isIndia) score += 15;
  if (isGlobalRemote) score += 10;
  score += tokenHits * 6;
  if (isRemote && score === 0) score += 2;

  const matchesRegion = isIndia || isGlobalRemote || tokenHits > 0 || !locLower;
  return { score, matchesRegion, detectedWorkMode };
}

export function normalizeOfficialCompanyJobItems(
  rawItems: OfficialAtsRawItem[],
  excludedEmployers: string[],
  options: {
    maxResults?: number;
    preferredLocations?: string;
    workMode?: string;
  } = {}
): {
  jobs: NormalizedFeedJob[];
  excludedMatches: Array<{ company: string; matchedRule: string; reason: string }>;
} {
  const maxResults = options.maxResults ?? 6;
  const preferredLocations = options.preferredLocations || 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India';
  const workMode = options.workMode || 'all';
  const seenKeys = new Set<string>();
  const candidates: Array<{ job: NormalizedFeedJob; priority: number }> = [];
  const excludedMatches: Array<{ company: string; matchedRule: string; reason: string }> = [];

  for (const item of rawItems) {
    const company = String(item.companyName || '').trim().slice(0, 120);
    const roleTitle = String(item.roleTitle || '').trim().slice(0, 140);
    if (!company || !roleTitle) continue;
    if (/\bintern\b|\binternship\b|\btrainee\b/i.test(roleTitle)) {
      continue;
    }

    const cleanSummary = stripHtmlToText(item.descriptionHtmlOrText || '', 550);
    if (!isNativeIosRoleMatch({ roleTitle, summary: cleanSummary })) {
      continue;
    }

    const dedupeKey = `${company.toLowerCase()}::${roleTitle.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const applyUrl = sanitizeHttpUrl(String(item.applyUrl || ''));
    const sourceUrl = sanitizeHttpUrl(String(item.sourceUrl || item.applyUrl || ''));
    const sourceCheck = evaluateTrustedJobSource({
      company,
      applyUrl,
      sourceUrl,
      sourceName: `Official Careers (${item.provider})`,
      mode: 'official-only',
    });
    if (!sourceCheck.trusted) {
      continue;
    }

    const fullTextForScan = `${roleTitle} ${stripHtmlToText(item.descriptionHtmlOrText || '', 2500)}`;
    const hrEmail = extractPublicRecruitingEmailFromText(fullTextForScan);

    const exclusion = checkCompanyExclusion(
      { company, hrEmail, applyUrl: sourceCheck.verifiedUrl, sourceUrl },
      excludedEmployers
    );
    if (exclusion.excluded) {
      excludedMatches.push({
        company,
        matchedRule: exclusion.matchedRule || company,
        reason: exclusion.reason || 'Matched excluded employer',
      });
      continue;
    }

    const locationLabel = String(item.location || 'India / Remote').trim().slice(0, 120);
    const regionFit = scorePreferredLocationFit(locationLabel, preferredLocations, workMode);
    if (!regionFit.matchesRegion && workMode === 'remote') {
      continue;
    }

    const matchedSkills = IOS_SKILL_MATCHERS.filter((m) => m.regex.test(fullTextForScan))
      .map((m) => m.label)
      .slice(0, 6);
    if (matchedSkills.length === 0) {
      matchedSkills.push('Swift', 'SwiftUI', 'UIKit', 'iOS');
    }

    const priority =
      regionFit.score +
      (/\b(senior|lead|staff|principal)\b/i.test(roleTitle) ? 5 : 0) +
      (hrEmail ? 6 : 0) +
      (/\bios\b/i.test(roleTitle) && !/\bandroid\b/i.test(roleTitle) ? 4 : 0);

    candidates.push({
      priority,
      job: {
        company,
        roleTitle,
        location: locationLabel,
        workMode: item.workModeHint || regionFit.detectedWorkMode,
        summary:
          cleanSummary ||
          `Official ${item.provider} career opening for ${roleTitle} at ${company} (${locationLabel}).`,
        matchedSkills,
        whyGoodFit: `Matches Mahesh's 6+ years of production native iOS (${matchedSkills.slice(0, 3).join(', ')}) and 7 live Apple App Store releases.`,
        hrEmail,
        hrContactName: '',
        applyUrl: sourceCheck.verifiedUrl,
        sourceUrl: sourceUrl || sourceCheck.verifiedUrl,
        sourceName: sourceCheck.canonicalSource,
        salaryRange: '',
      },
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return {
    jobs: candidates.slice(0, maxResults).map((c) => c.job),
    excludedMatches,
  };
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

const LEGACY_DEFAULT_TARGET_ROLES =
  'Senior iOS Developer, Lead iOS Engineer, iOS & Flutter Developer';
const LEGACY_DEFAULT_KEYWORDS =
  'Swift, SwiftUI, UIKit, Flutter, Core Bluetooth, IoT, CallKit, Mobile Architecture';

export const DEFAULT_IOS_TARGET_ROLES =
  'Senior iOS Developer, Lead iOS Engineer, Staff iOS Developer, Swift / SwiftUI Engineer';
export const DEFAULT_IOS_KEYWORDS =
  'Swift, SwiftUI, UIKit, Swift Concurrency, Combine, Core Bluetooth (BLE), IoT, CallKit, PushKit, Core Data, MVVM, Fastlane';

export function getDefaultJobSearchPreferences(): JobSearchPreferences {
  const browserUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : PUBLIC_PORTFOLIO_URL;
  return {
    targetRoles: DEFAULT_IOS_TARGET_ROLES,
    locations: 'Mohali, Chandigarh, Bengaluru, Gurugram, Remote India',
    workMode: 'all',
    trustedSourcesMode: 'all-trusted',
    keywords: DEFAULT_IOS_KEYWORDS,
    emailTone: 'concise-executive',
    portfolioUrl: resolveSafePublicPortfolioUrl(browserUrl),
    resumePublicUrl: '',
    noticePeriod: 'Immediate / Negotiable',
    maxResults: 6,
    excludedCompanies: '',
    autoSendEnabled: true,
    maxAutoSendsPerRun: 5,
    sendDailySummaryEmail: true,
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
      : 'Swift, SwiftUI, UIKit, Swift Concurrency, and Core Bluetooth (BLE)';

  const featuredApps = liveApps
    .slice(0, 3)
    .map((app) => app.name)
    .join(', ');

  const currentExp = experience[0];
  const experienceHighlight = currentExp
    ? `At ${currentExp.company} (${currentExp.role}): ${currentExp.highlight}`
    : 'I bring 6+ years of production native iOS (Swift, SwiftUI, UIKit) engineering experience.';

  const subject =
    prefs.emailTone === 'startup-direct'
      ? `${job.roleTitle} Application — ${profile.name} (6+ Yrs Native iOS)`
      : `Application for ${job.roleTitle} — ${profile.name} (Senior iOS Developer)`;

  const opener =
    prefs.emailTone === 'technical-depth'
      ? `I am writing to express strong interest in the ${job.roleTitle} role at ${job.company}. Over the past 6+ years, I have architected and shipped ${liveApps.length} live Apple App Store applications across native Swift, SwiftUI, UIKit, Swift Concurrency, Core Bluetooth (BLE), CallKit/PushKit VoIP, and IoT ecosystems.`
      : prefs.emailTone === 'startup-direct'
        ? `I came across the ${job.roleTitle} opening at ${job.company} and would love to contribute to your iOS engineering roadmap. I specialize in shipping high-reliability native iOS apps end-to-end—from Swift/SwiftUI architecture and SDK integrations to App Store releases.`
        : `I hope you are doing well. I am writing to apply for the ${job.roleTitle} position at ${job.company}. With 6+ years of hands-on experience building production native iOS applications in Swift, SwiftUI, and UIKit, my background aligns closely with your team's engineering stack.`;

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
    if (mergedPrefs.targetRoles.trim() === LEGACY_DEFAULT_TARGET_ROLES) {
      mergedPrefs.targetRoles = DEFAULT_IOS_TARGET_ROLES;
    }
    if (mergedPrefs.keywords.trim() === LEGACY_DEFAULT_KEYWORDS) {
      mergedPrefs.keywords = DEFAULT_IOS_KEYWORDS;
    }
    mergedPrefs.portfolioUrl = resolveSafePublicPortfolioUrl(mergedPrefs.portfolioUrl);
    mergedPrefs.trustedSourcesMode =
      mergedPrefs.trustedSourcesMode === 'official-only' ||
      mergedPrefs.trustedSourcesMode === 'trusted-portals'
        ? mergedPrefs.trustedSourcesMode
        : 'all-trusted';
    mergedPrefs.maxAutoSendsPerRun = Math.min(
      Math.max(Number(mergedPrefs.maxAutoSendsPerRun) || 5, 1),
      10
    );
    mergedPrefs.autoSendEnabled = mergedPrefs.autoSendEnabled !== false;
    mergedPrefs.sendDailySummaryEmail = mergedPrefs.sendDailySummaryEmail !== false;
    mergedPrefs.excludedCompanies =
      typeof mergedPrefs.excludedCompanies === 'string' ? mergedPrefs.excludedCompanies : '';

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
        lastSchedulerRun:
          parsed.lastSchedulerRun && typeof parsed.lastSchedulerRun === 'object'
            ? parsed.lastSchedulerRun
            : null,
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

export function mergeScheduledJobsIntoQueue(
  existingJobs: JobOpportunity[],
  incomingRawJobs: Array<Partial<JobOpportunity>>
): {
  jobs: JobOpportunity[];
  addedCount: number;
  updatedCount: number;
  newestAddedId: string | null;
} {
  const existingByKey = new Map(
    existingJobs.map((j) => [`${j.company.toLowerCase()}::${j.roleTitle.toLowerCase()}`, j])
  );

  const mergedNewJobs: JobOpportunity[] = [];
  const updatedExisting = new Map<string, JobOpportunity>();

  incomingRawJobs.forEach((raw, idx) => {
    const normalized = normalizeJobOpportunity(raw, idx);
    const key = `${normalized.company.toLowerCase()}::${normalized.roleTitle.toLowerCase()}`;
    const existing = existingByKey.get(key);
    if (existing) {
      if (normalized.status === 'sent' && existing.status !== 'sent') {
        updatedExisting.set(existing.id, {
          ...existing,
          status: 'sent',
          sentAt: normalized.sentAt || new Date().toISOString(),
          deliveryChannel: 'smtp',
          emailSubject: normalized.emailSubject || existing.emailSubject,
          emailBody: normalized.emailBody || existing.emailBody,
          notes: normalized.notes || existing.notes,
        });
      }
      return;
    }
    existingByKey.set(key, normalized);
    mergedNewJobs.push(normalized);
  });

  return {
    jobs: [
      ...mergedNewJobs,
      ...existingJobs.map((j) => updatedExisting.get(j.id) ?? j),
    ],
    addedCount: mergedNewJobs.length,
    updatedCount: updatedExisting.size,
    newestAddedId: mergedNewJobs[0]?.id ?? null,
  };
}

export function saveJobAutomationStore(store: JobAutomationStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(JOB_AUTOMATION_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota / private mode failures
  }
}
