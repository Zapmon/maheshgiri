import {
  APP_DOMAINS,
  CASE_STUDIES,
  CORE_COMPETENCIES,
  EDUCATION,
  EXPERIENCE,
  LIVE_APP_STORE_APPS,
  PROFILE,
  PROOF_METRICS,
  SKILL_GROUPS,
  type AppDomain,
  type AppDomainCluster,
  type CaseStudy,
  type EducationItem,
  type ExperienceItem,
  type LiveAppItem,
  type ProfileInfo,
  type ProjectCategory,
  type ProofMetric,
  type SkillDomain,
  type SkillGroup,
} from '../data/profile';

export const PORTFOLIO_DRAFT_STORAGE_KEY = 'mg-portfolio-cms-draft-v1';
export const ADMIN_PASSCODE_STORAGE_KEY = 'mg-portfolio-admin-passcode-v1';
export const ADMIN_SESSION_STORAGE_KEY = 'mg-portfolio-admin-unlocked-v1';
export const DEFAULT_ADMIN_PASSCODE = '2026';

export interface PortfolioContent {
  profile: ProfileInfo;
  proofMetrics: ProofMetric[];
  liveApps: LiveAppItem[];
  caseStudies: CaseStudy[];
  domains: AppDomain[];
  experience: ExperienceItem[];
  education: EducationItem[];
  coreCompetencies: string[];
  skillGroups: SkillGroup[];
  updatedAt?: string;
}

export interface PortfolioStats {
  liveApps: number;
  caseStudies: number;
  domains: number;
  experience: number;
  education: number;
  skillGroups: number;
  totalSkills: number;
}

export const DOMAIN_CLUSTER_LABELS: Record<Exclude<AppDomainCluster, 'all'>, string> = {
  commerce: 'Commerce & Finance',
  'on-demand': 'On-Demand & Mobility',
  social: 'Social & Lifestyle',
  enterprise: 'Enterprise & IoT',
};

export const PROJECT_CATEGORY_LABELS: Record<Exclude<ProjectCategory, 'all'>, string> = {
  ios: 'Native iOS',
  sdks: 'Payments & SDKs',
  flutter: 'Flutter & CI/CD',
};

export const SKILL_DOMAIN_LABELS: Record<Exclude<SkillDomain, 'all'>, string> = {
  ios: 'iOS & Swift',
  flutter: 'Flutter',
  architecture: 'Architecture & Data',
  frameworks: 'Frameworks & SDKs',
  quality: 'Testing & Release',
};

export function clonePortfolioContent(content: PortfolioContent): PortfolioContent {
  return JSON.parse(JSON.stringify(content)) as PortfolioContent;
}

export function getDefaultPortfolioContent(): PortfolioContent {
  return clonePortfolioContent({
    profile: PROFILE,
    proofMetrics: PROOF_METRICS,
    liveApps: LIVE_APP_STORE_APPS,
    caseStudies: CASE_STUDIES,
    domains: APP_DOMAINS,
    experience: EXPERIENCE,
    education: EDUCATION,
    coreCompetencies: CORE_COMPETENCIES,
    skillGroups: SKILL_GROUPS,
  });
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) {
    return [...fallback];
  }
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export function normalizePortfolioContent(
  input: unknown,
  fallback: PortfolioContent = getDefaultPortfolioContent()
): PortfolioContent {
  if (!isObjectRecord(input)) {
    return clonePortfolioContent(fallback);
  }

  const rawProfile = isObjectRecord(input.profile) ? input.profile : {};
  const profile: ProfileInfo = {
    name: asString(rawProfile.name, fallback.profile.name),
    role: asString(rawProfile.role, fallback.profile.role),
    headline: asString(rawProfile.headline, fallback.profile.headline),
    subheadline: asString(rawProfile.subheadline, fallback.profile.subheadline),
    summary: asString(rawProfile.summary, fallback.profile.summary),
    location: asString(rawProfile.location, fallback.profile.location),
    email: asString(rawProfile.email, fallback.profile.email),
    linkedinUrl: asString(rawProfile.linkedinUrl, fallback.profile.linkedinUrl),
    linkedinLabel: asString(rawProfile.linkedinLabel, fallback.profile.linkedinLabel),
    githubUrl: asString(rawProfile.githubUrl, fallback.profile.githubUrl),
    githubLabel: asString(rawProfile.githubLabel, fallback.profile.githubLabel),
    profilePhotoUrl: asString(rawProfile.profilePhotoUrl, fallback.profile.profilePhotoUrl),
    ogImageRelativePath: asString(
      rawProfile.ogImageRelativePath,
      fallback.profile.ogImageRelativePath
    ),
    resumeRelativePath: asString(rawProfile.resumeRelativePath, fallback.profile.resumeRelativePath),
    resumeFileName: asString(rawProfile.resumeFileName, fallback.profile.resumeFileName),
  };

  const proofMetrics: ProofMetric[] = Array.isArray(input.proofMetrics)
    ? input.proofMetrics
        .filter(isObjectRecord)
        .map((item) => ({
          value: asString(item.value, ''),
          label: asString(item.label, ''),
          detail: asString(item.detail, ''),
        }))
        .filter((item) => item.value.trim().length > 0 || item.label.trim().length > 0)
    : clonePortfolioContent(fallback).proofMetrics;

  const liveApps: LiveAppItem[] = Array.isArray(input.liveApps)
    ? input.liveApps
        .filter(isObjectRecord)
        .map((item, idx) => ({
          id: asString(item.id, `app-${idx + 1}`),
          appStoreId: asString(item.appStoreId, ''),
          name: asString(item.name, 'Untitled App'),
          tagline: asString(item.tagline, ''),
          category: asString(item.category, 'iOS App'),
          platform: asString(item.platform, 'iOS · Live'),
          version: asString(item.version, 'v1.0'),
          metricLabel: asString(item.metricLabel, 'Release Storefront'),
          metricValue: asString(item.metricValue, 'iOS App Store'),
          description: asString(item.description, ''),
          highlights: asStringArray(item.highlights, []),
          appStoreUrl: asString(item.appStoreUrl, ''),
          iconRelativePath: asString(item.iconRelativePath, ''),
          accentBg: asString(item.accentBg, 'from-sky-500/15 to-blue-600/10'),
        }))
    : clonePortfolioContent(fallback).liveApps;

  const validCategories = new Set(['ios', 'sdks', 'flutter']);
  const validVisuals = new Set(['performance', 'payments', 'voip', 'flutter']);
  const caseStudies: CaseStudy[] = Array.isArray(input.caseStudies)
    ? input.caseStudies
        .filter(isObjectRecord)
        .map((item, idx) => {
          const catRaw = asString(item.category, 'ios');
          const category = (
            validCategories.has(catRaw) ? catRaw : 'ios'
          ) as Exclude<ProjectCategory, 'all'>;
          const visualRaw = asString(item.visualType, 'performance');
          const visualType = (
            validVisuals.has(visualRaw) ? visualRaw : 'performance'
          ) as CaseStudy['visualType'];

          return {
            id: asString(item.id, `study-${idx + 1}`),
            title: asString(item.title, 'Untitled Case Study'),
            subtitle: asString(item.subtitle, ''),
            category,
            categoryLabel: asString(item.categoryLabel, PROJECT_CATEGORY_LABELS[category]),
            timeframe: asString(item.timeframe, ''),
            impactMetric: asString(item.impactMetric, ''),
            summary: asString(item.summary, ''),
            challenge: asString(item.challenge, ''),
            architecture: asStringArray(item.architecture, []),
            outcomes: asStringArray(item.outcomes, []),
            stack: asStringArray(item.stack, []),
            codeTitle: asString(item.codeTitle, 'Example.swift'),
            codeLanguage: asString(item.codeLanguage, 'Swift'),
            codeSnippet: asString(item.codeSnippet, ''),
            visualType,
            featured: Boolean(item.featured),
          };
        })
    : clonePortfolioContent(fallback).caseStudies;

  const validClusters = new Set(['commerce', 'on-demand', 'social', 'enterprise']);
  const domains: AppDomain[] = Array.isArray(input.domains)
    ? input.domains
        .filter(isObjectRecord)
        .map((item, idx) => {
          const clusterRaw = asString(item.cluster, 'enterprise');
          const cluster = (
            validClusters.has(clusterRaw) ? clusterRaw : 'enterprise'
          ) as Exclude<AppDomainCluster, 'all'>;
          return {
            id: asString(item.id, `domain-${idx + 1}`),
            title: asString(item.title, 'New Domain'),
            examples: asString(item.examples, ''),
            cluster,
            clusterLabel: asString(item.clusterLabel, DOMAIN_CLUSTER_LABELS[cluster]),
          };
        })
    : clonePortfolioContent(fallback).domains;

  const experience: ExperienceItem[] = Array.isArray(input.experience)
    ? input.experience
        .filter(isObjectRecord)
        .map((item, idx) => ({
          id: asString(item.id, `exp-${idx + 1}`),
          role: asString(item.role, 'Software Engineer'),
          company: asString(item.company, 'Company'),
          period: asString(item.period, ''),
          location: asString(item.location, ''),
          highlight: asString(item.highlight, ''),
          responsibilities: asStringArray(item.responsibilities, []),
          technologies: asStringArray(item.technologies, []),
        }))
    : clonePortfolioContent(fallback).experience;

  const education: EducationItem[] = Array.isArray(input.education)
    ? input.education
        .filter(isObjectRecord)
        .map((item, idx) => ({
          id: asString(item.id, `edu-${idx + 1}`),
          degree: asString(item.degree, 'Degree'),
          institution: asString(item.institution, 'Institution'),
          period: asString(item.period, ''),
        }))
    : clonePortfolioContent(fallback).education;

  const coreCompetencies = Array.isArray(input.coreCompetencies)
    ? asStringArray(input.coreCompetencies, [])
    : [...fallback.coreCompetencies];

  const validSkillDomains = new Set(['ios', 'flutter', 'architecture', 'frameworks', 'quality']);
  const skillGroups: SkillGroup[] = Array.isArray(input.skillGroups)
    ? input.skillGroups
        .filter(isObjectRecord)
        .map((item, idx) => {
          const domainRaw = asString(item.domain, 'ios');
          const domain = (
            validSkillDomains.has(domainRaw) ? domainRaw : 'ios'
          ) as Exclude<SkillDomain, 'all'>;
          return {
            id: asString(item.id, `skill-group-${idx + 1}`),
            title: asString(item.title, 'Skill Group'),
            domain,
            skills: asStringArray(item.skills, []),
          };
        })
    : clonePortfolioContent(fallback).skillGroups;

  return {
    profile,
    proofMetrics,
    liveApps,
    caseStudies,
    domains,
    experience,
    education,
    coreCompetencies,
    skillGroups,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : fallback.updatedAt,
  };
}

export function validateImportedPortfolioJson(
  rawJson: string
): { ok: true; data: PortfolioContent } | { ok: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: 'JSON file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid portfolio-content.json file.' };
  }

  if (!isObjectRecord(parsed) || !isObjectRecord(parsed.profile)) {
    return {
      ok: false,
      error: 'Missing required "profile" object. Make sure you are importing a portfolio-content.json backup.',
    };
  }

  return {
    ok: true,
    data: normalizePortfolioContent(parsed),
  };
}

export function serializePortfolioContent(content: PortfolioContent): string {
  const withTimestamp: PortfolioContent = {
    ...content,
    updatedAt: new Date().toISOString(),
  };
  return `${JSON.stringify(withTimestamp, null, 2)}\n`;
}

export function reorderItem<T>(items: T[], index: number, direction: 'up' | 'down'): T[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export function slugifyId(input: string, fallbackPrefix = 'item'): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length > 0) {
    return slug;
  }
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function extractAppStoreId(urlOrId: string): string {
  const trimmed = urlOrId.trim();
  const idMatch = trimmed.match(/\/id(\d+)/i);
  if (idMatch) {
    return idMatch[1];
  }
  const digitsOnly = trimmed.match(/^(\d{6,})$/);
  return digitsOnly ? digitsOnly[1] : '';
}

export function parseCommaList(input: string): string[] {
  return input
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function parseLineList(input: string): string[] {
  return input
    .split('\n')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function computePortfolioStats(content: PortfolioContent): PortfolioStats {
  const totalSkills = content.skillGroups.reduce((sum, group) => sum + group.skills.length, 0);
  return {
    liveApps: content.liveApps.length,
    caseStudies: content.caseStudies.length,
    domains: content.domains.length,
    experience: content.experience.length,
    education: content.education.length,
    skillGroups: content.skillGroups.length,
    totalSkills,
  };
}

export function verifyPasscode(input: string, expectedPasscode: string): boolean {
  return input.trim() === expectedPasscode.trim();
}

export function validateNewPasscode(passcode: string, confirmPasscode: string): string | null {
  const trimmed = passcode.trim();
  if (trimmed.length < 4) {
    return 'Passcode must be at least 4 characters.';
  }
  if (trimmed.length > 32) {
    return 'Passcode must be 32 characters or fewer.';
  }
  if (trimmed !== confirmPasscode.trim()) {
    return 'Passcodes do not match.';
  }
  return null;
}
