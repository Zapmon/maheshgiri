import type {
  AppDomain,
  AppDomainCluster,
  CaseStudy,
  ProjectCategory,
  SkillDomain,
  SkillGroup,
} from '../data/profile';

export interface ContactFormInput {
  name: string;
  email: string;
  company: string;
  message: string;
}

export interface ContactFormErrors {
  name?: string;
  email?: string;
  message?: string;
}

export function filterCaseStudies(
  studies: CaseStudy[],
  category: ProjectCategory
): CaseStudy[] {
  if (category === 'all') {
    return studies;
  }
  return studies.filter((study) => study.category === category);
}

export function filterAppDomains(
  domains: AppDomain[],
  cluster: AppDomainCluster
): AppDomain[] {
  if (cluster === 'all') {
    return domains;
  }
  return domains.filter((domain) => domain.cluster === cluster);
}

export function filterSkillGroups(
  groups: SkillGroup[],
  domain: SkillDomain,
  query: string
): SkillGroup[] {
  const normalizedQuery = query.trim().toLowerCase();

  return groups
    .filter((group) => domain === 'all' || group.domain === domain)
    .map((group) => {
      if (!normalizedQuery) {
        return group;
      }

      const titleMatches = group.title.toLowerCase().includes(normalizedQuery);
      if (titleMatches) {
        return group;
      }

      const matchingSkills = group.skills.filter((skill) =>
        skill.toLowerCase().includes(normalizedQuery)
      );

      if (matchingSkills.length === 0) {
        return null;
      }

      return {
        ...group,
        skills: matchingSkills,
      };
    })
    .filter((group): group is SkillGroup => group !== null);
}

export function countMatchedSkills(groups: SkillGroup[]): number {
  return groups.reduce((total, group) => total + group.skills.length, 0);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateContactForm(input: ContactFormInput): ContactFormErrors {
  const errors: ContactFormErrors = {};

  const trimmedName = input.name.trim();
  const trimmedEmail = input.email.trim();
  const trimmedMessage = input.message.trim();

  if (trimmedName.length < 2) {
    errors.name = 'Please enter your name (at least 2 characters).';
  }

  if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (trimmedMessage.length < 15) {
    errors.message = 'Please include a short note about your role or project (at least 15 characters).';
  }

  return errors;
}

export function hasValidationErrors(errors: ContactFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function buildMailtoHref(recipientEmail: string, input: ContactFormInput): string {
  const sender = input.name.trim();
  const company = input.company.trim();
  const subjectPrefix = company ? `Inquiry from ${sender} (${company})` : `Inquiry from ${sender}`;
  const bodyLines = [
    `Hi Mahesh,`,
    '',
    input.message.trim(),
    '',
    '---',
    `From: ${sender}`,
    company ? `Organization: ${company}` : null,
    `Reply Email: ${input.email.trim()}`,
  ].filter((line): line is string => line !== null);

  const params = new URLSearchParams({
    subject: subjectPrefix,
    body: bodyLines.join('\n'),
  });

  return `mailto:${recipientEmail}?${params.toString().replace(/\+/g, '%20')}`;
}

export function resolvePublicAssetUrl(baseUrl: string, relativePath: string): string {
  const trimmed = relativePath.trim();
  if (!trimmed) {
    return '';
  }
  if (/^(https?:\/\/|data:)/i.test(trimmed)) {
    return trimmed;
  }
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanRelative = trimmed.replace(/^\/+/, '');
  return `${cleanBase}${cleanRelative}`;
}
