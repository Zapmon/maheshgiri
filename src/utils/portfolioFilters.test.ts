import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_DOMAINS,
  CASE_STUDIES,
  LIVE_APP_STORE_APPS,
  PROFILE,
  SKILL_GROUPS,
} from '../data/profile';
import {
  buildMailtoHref,
  countMatchedSkills,
  filterAppDomains,
  filterCaseStudies,
  filterSkillGroups,
  hasValidationErrors,
  resolvePublicAssetUrl,
  validateContactForm,
} from './portfolioFilters';
import { parseThemePreference, resolveEffectiveTheme } from './theme';

test('filterCaseStudies returns all items for "all" and narrows accurately by category', () => {
  assert.equal(filterCaseStudies(CASE_STUDIES, 'all').length, CASE_STUDIES.length);

  const iosItems = filterCaseStudies(CASE_STUDIES, 'ios');
  assert.ok(iosItems.length >= 2);
  assert.ok(iosItems.every((item) => item.category === 'ios'));

  const flutterItems = filterCaseStudies(CASE_STUDIES, 'flutter');
  assert.equal(flutterItems.length, 1);
  assert.equal(flutterItems[0].id, 'flutter-getx-release-pipeline');
});

test('LIVE_APP_STORE_APPS exposes all 7 shipped Apple App Store listings with valid URLs', () => {
  assert.equal(LIVE_APP_STORE_APPS.length, 7);
  for (const app of LIVE_APP_STORE_APPS) {
    assert.ok(app.appStoreUrl.startsWith('https://apps.apple.com/'));
    assert.ok(app.appStoreId.length >= 9);
    assert.ok(app.iconRelativePath.startsWith('assets/apps/'));
  }
  assert.deepEqual(
    LIVE_APP_STORE_APPS.map((a) => a.name),
    [
      'ZenCabs',
      'Tryfineline',
      'Homeland Group',
      'Amartex',
      'jiSECURE SmartHome',
      'jiSECURE SmartOffice',
      'jiPBX - SIP VOIP Softphone',
    ]
  );
});

test('theme helpers default to system appearance and honor explicit light/dark overrides', () => {
  assert.equal(parseThemePreference(null), 'system');
  assert.equal(parseThemePreference(undefined), 'system');
  assert.equal(parseThemePreference('invalid'), 'system');
  assert.equal(parseThemePreference('system'), 'system');
  assert.equal(parseThemePreference('dark'), 'dark');
  assert.equal(parseThemePreference('light'), 'light');

  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');

  assert.equal(PROFILE.githubUrl, 'https://github.com/zapmon');
});

test('filterAppDomains exposes all 16 user domains and filters cleanly by industry cluster', () => {
  assert.equal(filterAppDomains(APP_DOMAINS, 'all').length, 16);

  const commerce = filterAppDomains(APP_DOMAINS, 'commerce');
  const onDemand = filterAppDomains(APP_DOMAINS, 'on-demand');
  const social = filterAppDomains(APP_DOMAINS, 'social');
  const enterprise = filterAppDomains(APP_DOMAINS, 'enterprise');

  assert.equal(commerce.length, 4);
  assert.equal(onDemand.length, 4);
  assert.equal(social.length, 4);
  assert.equal(enterprise.length, 4);
  assert.equal(commerce.length + onDemand.length + social.length + enterprise.length, 16);
  assert.ok(onDemand.some((item) => item.title === 'Automotive'));
});

test('filterSkillGroups filters by domain tab and case-insensitive keyword query', () => {
  assert.equal(filterSkillGroups(SKILL_GROUPS, 'all', '').length, 11);
  assert.equal(
    PROFILE.resumeRelativePath,
    'assets/aistudio/Mahesh_Giri_Senior_iOS_Developer_Resume_Updated_b7f8d1ca.pdf'
  );

  const fastlaneMatches = filterSkillGroups(SKILL_GROUPS, 'all', 'fastlane');
  assert.equal(fastlaneMatches.length, 1);
  assert.equal(fastlaneMatches[0].id, 'testing-release');
  assert.deepEqual(fastlaneMatches[0].skills, ['Fastlane']);

  const bleMatches = filterSkillGroups(SKILL_GROUPS, 'frameworks', 'bluetooth');
  assert.equal(bleMatches.length, 1);
  assert.equal(bleMatches[0].id, 'iot-voice');

  const alexaMatches = filterSkillGroups(SKILL_GROUPS, 'frameworks', 'alexa');
  assert.equal(alexaMatches.length, 1);
  assert.equal(alexaMatches[0].id, 'iot-voice');

  const swiftuiInIos = filterSkillGroups(SKILL_GROUPS, 'ios', 'SwiftUI');
  assert.equal(swiftuiInIos.length, 1);
  assert.equal(countMatchedSkills(swiftuiInIos), 1);

  const unmatched = filterSkillGroups(SKILL_GROUPS, 'all', 'nonexistent_framework_xyz');
  assert.equal(unmatched.length, 0);
});

test('validateContactForm rejects empty/invalid input and accepts valid inquiries', () => {
  const emptyErrors = validateContactForm({
    name: '',
    email: 'invalid-email',
    company: '',
    message: 'too short',
  });
  assert.equal(hasValidationErrors(emptyErrors), true);
  assert.ok(emptyErrors.name);
  assert.ok(emptyErrors.email);
  assert.ok(emptyErrors.message);

  const validErrors = validateContactForm({
    name: 'Aarav Sharma',
    email: 'aarav@studio.io',
    company: 'Northstar Apps',
    message: 'We are hiring a Senior iOS Developer to lead our SwiftUI migration.',
  });
  assert.equal(hasValidationErrors(validErrors), false);
});

test('buildMailtoHref encodes recipient, subject, and body cleanly for static GitHub Pages', () => {
  const href = buildMailtoHref('maheshgiri700@gmail.com', {
    name: 'Priya Verma',
    email: 'priya@acme.in',
    company: 'Acme Mobile',
    message: 'Interested in discussing a Senior iOS role in Chandigarh.',
  });
  assert.ok(href.startsWith('mailto:maheshgiri700@gmail.com?'));
  assert.ok(href.includes('subject=Inquiry%20from%20Priya%20Verma%20%28Acme%20Mobile%29'));
  assert.ok(href.includes('Reply%20Email%3A%20priya%40acme.in'));
});

test('resolvePublicAssetUrl handles root and relative GitHub Pages base paths', () => {
  assert.equal(
    resolvePublicAssetUrl('/', '/assets/aistudio/resume.pdf'),
    '/assets/aistudio/resume.pdf'
  );
  assert.equal(
    resolvePublicAssetUrl('./', 'assets/aistudio/resume.pdf'),
    './assets/aistudio/resume.pdf'
  );
  assert.equal(
    resolvePublicAssetUrl('/mahesh-portfolio', 'assets/aistudio/resume.pdf'),
    '/mahesh-portfolio/assets/aistudio/resume.pdf'
  );
});
