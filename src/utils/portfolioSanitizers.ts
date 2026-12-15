import type {
  AppDomain,
  CaseStudy,
  EducationItem,
  ExperienceItem,
  LiveAppItem,
  ProfileInfo,
  ProofMetric,
  SkillGroup,
} from '../data/profile';
import {
  DOMAIN_CLUSTER_LABELS,
  PROJECT_CATEGORY_LABELS,
  slugifyId,
} from './portfolioStore';

export const FIRESTORE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeFirestoreId(rawId: string, fallbackPrefix = 'item'): string {
  const trimmed = rawId.trim();
  if (FIRESTORE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }
  const slug = slugifyId(trimmed, fallbackPrefix).replace(/[^a-zA-Z0-9_-]/g, '-');
  const bounded = slug.slice(0, 128);
  return FIRESTORE_ID_PATTERN.test(bounded) ? bounded : `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function clampString(value: string, maxLen: number): string {
  const safe = typeof value === 'string' ? value.trim() : '';
  return safe.length <= maxLen ? safe : safe.slice(0, maxLen);
}

export function clampRequiredString(value: string, maxLen: number, fallback: string): string {
  const clamped = clampString(value, maxLen);
  return clamped.length > 0 ? clamped : fallback.slice(0, maxLen);
}

export function clampAssetPath(value: string, maxLen: number, fallback = ''): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (trimmed.startsWith('data:') && trimmed.length > maxLen) {
    return fallback.slice(0, maxLen);
  }
  return trimmed.slice(0, maxLen);
}

export function clampStringList(items: string[], maxItems: number, maxItemLen = 400): string[] {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((item) => clampString(item, maxItemLen))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

export function clampProofMetrics(metrics: ProofMetric[]): ProofMetric[] {
  if (!Array.isArray(metrics)) {
    return [];
  }
  return metrics
    .map((item) => ({
      value: clampString(item.value, 40),
      label: clampString(item.label, 80),
      detail: clampString(item.detail, 200),
    }))
    .filter((item) => item.value.length > 0 || item.label.length > 0)
    .slice(0, 8);
}

export function clampOrder(index: number, maxOrder = 100): number {
  const n = Math.floor(Number.isFinite(index) ? index : 0);
  return Math.max(0, Math.min(maxOrder, n));
}

export interface SanitizedProfileFields {
  published: boolean;
  name: string;
  role: string;
  headline: string;
  subheadline: string;
  summary: string;
  location: string;
  contactEmail: string;
  linkedinUrl: string;
  linkedinLabel: string;
  githubUrl: string;
  githubLabel: string;
  profilePhotoUrl: string;
  ogImageRelativePath: string;
  resumeRelativePath: string;
  resumeFileName: string;
  proofMetrics: ProofMetric[];
  coreCompetencies: string[];
}

export function sanitizeProfilePayload(
  profile: ProfileInfo,
  proofMetrics: ProofMetric[],
  coreCompetencies: string[]
): SanitizedProfileFields {
  return {
    published: true,
    name: clampRequiredString(profile.name, 100, 'Mahesh Giri'),
    role: clampRequiredString(profile.role, 140, 'Senior iOS & Flutter Developer'),
    headline: clampRequiredString(profile.headline, 240, 'Senior iOS & Flutter Developer'),
    subheadline: clampString(profile.subheadline, 700),
    summary: clampString(profile.summary, 1500),
    location: clampString(profile.location, 120),
    contactEmail: clampString(profile.email, 160),
    linkedinUrl: clampString(profile.linkedinUrl, 300),
    linkedinLabel: clampString(profile.linkedinLabel, 160),
    githubUrl: clampString(profile.githubUrl, 300),
    githubLabel: clampString(profile.githubLabel, 160),
    profilePhotoUrl: clampAssetPath(profile.profilePhotoUrl, 400),
    ogImageRelativePath: clampAssetPath(profile.ogImageRelativePath, 300),
    resumeRelativePath: clampAssetPath(profile.resumeRelativePath, 400),
    resumeFileName: clampString(profile.resumeFileName, 160),
    proofMetrics: clampProofMetrics(proofMetrics),
    coreCompetencies: clampStringList(coreCompetencies, 20),
  };
}

export function sanitizeAppPayload(app: LiveAppItem, order: number) {
  const id = sanitizeFirestoreId(app.id || app.name, 'app');
  return {
    id,
    order: clampOrder(order, 100),
    published: true,
    appStoreId: clampString(app.appStoreId, 32),
    name: clampRequiredString(app.name, 120, 'Untitled App'),
    tagline: clampString(app.tagline, 200),
    category: clampString(app.category, 80),
    platform: clampString(app.platform, 60),
    version: clampString(app.version, 40),
    metricLabel: clampString(app.metricLabel, 80),
    metricValue: clampString(app.metricValue, 80),
    description: clampString(app.description, 1000),
    highlights: clampStringList(app.highlights, 12),
    appStoreUrl: clampString(app.appStoreUrl, 400),
    iconRelativePath: clampAssetPath(app.iconRelativePath, 400),
    accentBg: clampString(app.accentBg || 'from-sky-500/15 to-blue-600/10', 120),
  };
}

export function sanitizeCaseStudyPayload(study: CaseStudy, order: number) {
  const id = sanitizeFirestoreId(study.id || study.title, 'study');
  const category =
    study.category === 'ios' || study.category === 'sdks' || study.category === 'flutter'
      ? study.category
      : 'ios';
  const visualType =
    study.visualType === 'performance' ||
    study.visualType === 'payments' ||
    study.visualType === 'voip' ||
    study.visualType === 'flutter'
      ? study.visualType
      : 'performance';

  return {
    id,
    order: clampOrder(order, 100),
    published: true,
    title: clampRequiredString(study.title, 160, 'Untitled Case Study'),
    subtitle: clampString(study.subtitle, 280),
    category,
    categoryLabel: clampString(study.categoryLabel || PROJECT_CATEGORY_LABELS[category], 60),
    timeframe: clampString(study.timeframe, 100),
    impactMetric: clampString(study.impactMetric, 200),
    summary: clampString(study.summary, 800),
    challenge: clampString(study.challenge, 1000),
    architecture: clampStringList(study.architecture, 15),
    outcomes: clampStringList(study.outcomes, 15),
    stack: clampStringList(study.stack, 20),
    codeTitle: clampString(study.codeTitle, 100),
    codeLanguage: clampString(study.codeLanguage, 40),
    codeSnippet: clampString(study.codeSnippet, 3000),
    visualType,
    featured: Boolean(study.featured),
  };
}

export function sanitizeDomainPayload(domain: AppDomain, order: number) {
  const id = sanitizeFirestoreId(domain.id || domain.title, 'domain');
  const cluster =
    domain.cluster === 'commerce' ||
    domain.cluster === 'on-demand' ||
    domain.cluster === 'social' ||
    domain.cluster === 'enterprise'
      ? domain.cluster
      : 'enterprise';

  return {
    id,
    order: clampOrder(order, 100),
    published: true,
    title: clampRequiredString(domain.title, 120, 'New Domain'),
    examples: clampString(domain.examples, 240),
    cluster,
    clusterLabel: clampString(domain.clusterLabel || DOMAIN_CLUSTER_LABELS[cluster], 60),
  };
}

export function sanitizeExperiencePayload(exp: ExperienceItem, order: number) {
  const id = sanitizeFirestoreId(exp.id || exp.company, 'exp');
  return {
    id,
    order: clampOrder(order, 100),
    published: true,
    role: clampRequiredString(exp.role, 120, 'Software Engineer'),
    company: clampRequiredString(exp.company, 120, 'Company'),
    period: clampString(exp.period, 80),
    location: clampString(exp.location, 100),
    highlight: clampString(exp.highlight, 400),
    responsibilities: clampStringList(exp.responsibilities, 20),
    technologies: clampStringList(exp.technologies, 25),
  };
}

export function sanitizeEducationPayload(edu: EducationItem, order: number) {
  const id = sanitizeFirestoreId(edu.id || edu.degree, 'edu');
  return {
    id,
    order: clampOrder(order, 50),
    published: true,
    degree: clampRequiredString(edu.degree, 160, 'Degree'),
    institution: clampRequiredString(edu.institution, 160, 'Institution'),
    period: clampString(edu.period, 80),
  };
}

export function sanitizeSkillGroupPayload(group: SkillGroup, order: number) {
  const id = sanitizeFirestoreId(group.id || group.title, 'skill-group');
  const domain =
    group.domain === 'ios' ||
    group.domain === 'flutter' ||
    group.domain === 'architecture' ||
    group.domain === 'frameworks' ||
    group.domain === 'quality'
      ? group.domain
      : 'ios';

  return {
    id,
    order: clampOrder(order, 50),
    published: true,
    title: clampRequiredString(group.title, 120, 'Skill Group'),
    domain,
    skills: clampStringList(group.skills, 30),
  };
}
