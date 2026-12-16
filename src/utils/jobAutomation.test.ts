import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultPortfolioContent } from './portfolioStore';
import {
  DEFAULT_EXCLUDED_EMPLOYERS,
  PUBLIC_PORTFOLIO_URL,
  buildDeterministicProfessionalEmail,
  buildGmailComposeUrl,
  buildOutreachMailtoUrl,
  checkCompanyExclusion,
  computeSkillOverlap,
  extractExcludedEmployerList,
  extractJsonFromModelText,
  extractPublicRecruitingEmailFromText,
  isFlutterOnlyRole,
  isGeminiQuotaError,
  isNativeIosRoleMatch,
  isValidEmailAddress,
  mergeScheduledJobsIntoQueue,
  normalizeHimalayasJobItems,
  parseImportedJobAutomationStore,
  resolveSafePublicPortfolioUrl,
  sanitizeEmailHeader,
  sanitizeHttpUrl,
  stripHtmlToText,
} from './jobAutomation';

test('isValidEmailAddress validates standard HR addresses and rejects CRLF header injection', () => {
  assert.equal(isValidEmailAddress('careers@acme.io'), true);
  assert.equal(isValidEmailAddress('hr.team+ios@company.co.in'), true);
  assert.equal(isValidEmailAddress('bad\r\nBcc:evil@example.com'), false);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress(''), false);
});

test('sanitizeEmailHeader strips CR/LF/NUL characters cleanly', () => {
  assert.equal(
    sanitizeEmailHeader('Application\r\nBcc: attacker@evil.com'),
    'Application Bcc: attacker@evil.com'
  );
});

test('sanitizeHttpUrl accepts https/http and blocks javascript: schemes', () => {
  assert.equal(sanitizeHttpUrl('https://careers.company.com/ios'), 'https://careers.company.com/ios');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpUrl('data:text/html,<h1>x</h1>'), '');
});

test('extractJsonFromModelText parses raw JSON and markdown-fenced JSON cleanly', () => {
  const fenced = 'Here are matches:\n```json\n{"jobs":[{"company":"Acme"}]}\n```';
  const parsed = extractJsonFromModelText(fenced) as { jobs: Array<{ company: string }> };
  assert.equal(parsed.jobs[0].company, 'Acme');

  const raw = '{"subject":"Hello","body":"World"}';
  const parsedRaw = extractJsonFromModelText(raw) as { subject: string; body: string };
  assert.equal(parsedRaw.subject, 'Hello');
});

test('computeSkillOverlap calculates deterministic skill matches against portfolio stack', () => {
  const res = computeSkillOverlap(
    ['Swift', 'SwiftUI', 'Core Bluetooth', 'Rust'],
    ['Swift', 'SwiftUI', 'UIKit', 'Core Bluetooth (BLE)', 'Flutter']
  );
  assert.deepEqual(res.matched, ['Swift', 'SwiftUI', 'Core Bluetooth']);
  assert.equal(res.scoreLabel, '3/4 key skills matched');
});

test('buildDeterministicProfessionalEmail crafts personalized HR outreach grounded in Mahesh profile', () => {
  const content = getDefaultPortfolioContent();
  const draft = buildDeterministicProfessionalEmail(
    {
      company: 'Swiggy',
      roleTitle: 'Senior iOS Engineer',
      hrContactName: 'Ananya',
      matchedSkills: ['Swift', 'SwiftUI', 'UIKit'],
      whyGoodFit: 'Strong experience optimizing cold-start times and high-traffic checkout flows.',
      attachResumePdf: true,
    },
    content,
    {
      emailTone: 'concise-executive',
      portfolioUrl: 'https://zapmon.github.io/maheshgiri/',
      noticePeriod: '30 Days',
    },
    'Available for immediate technical rounds this week.'
  );

  assert.match(draft.subject, /Senior iOS Engineer/);
  assert.match(draft.subject, /Mahesh Giri/);
  assert.match(draft.body, /Dear Ananya,/);
  assert.match(draft.body, /ToXSL Technologies \(iOS & Flutter Developer\): 25% faster app loading times/i);
  assert.match(draft.body, /Available for immediate technical rounds this week\./);
  assert.match(draft.body, /attached my latest resume \(PDF\)/i);
  assert.match(draft.body, /https:\/\/zapmon\.github\.io\/maheshgiri\//);

  const withoutAttachment = buildDeterministicProfessionalEmail(
    {
      company: 'Razorpay',
      roleTitle: 'Lead iOS Developer',
      hrContactName: '',
      matchedSkills: ['Swift', 'SwiftUI'],
      whyGoodFit: '',
      attachResumePdf: false,
    },
    content,
    {
      emailTone: 'startup-direct',
      portfolioUrl: 'https://zapmon.github.io/maheshgiri/',
      noticePeriod: 'Immediate',
    }
  );
  assert.match(withoutAttachment.body, /Dear Razorpay Hiring Team,/);
  assert.doesNotMatch(withoutAttachment.body, /attached my latest resume/i);
});

test('buildGmailComposeUrl and buildOutreachMailtoUrl encode HR parameters safely', () => {
  const gmailUrl = buildGmailComposeUrl({
    to: 'hr@example.com',
    subject: 'Senior iOS Engineer — Mahesh Giri',
    body: 'Hello team,\nResume attached.',
  });
  assert.ok(gmailUrl.startsWith('https://mail.google.com/mail/?'));
  assert.ok(gmailUrl.includes('to=hr%40example.com'));

  const mailto = buildOutreachMailtoUrl({
    to: 'hr@example.com',
    subject: 'Senior iOS Engineer',
    body: 'Line 1\nLine 2',
  });
  assert.ok(mailto.startsWith('mailto:hr%40example.com?'));
  assert.ok(!mailto.includes('+'));
});

test('resolveSafePublicPortfolioUrl replaces localhost and private preview URLs with public portfolio URL', () => {
  assert.equal(
    resolveSafePublicPortfolioUrl('http://localhost:3000/#admin'),
    PUBLIC_PORTFOLIO_URL
  );
  assert.equal(
    resolveSafePublicPortfolioUrl('https://ais-dev-abc123.asia-southeast1.run.app/'),
    PUBLIC_PORTFOLIO_URL
  );
  assert.equal(
    resolveSafePublicPortfolioUrl('https://maheshgiri.dev/'),
    'https://maheshgiri.dev/'
  );
});

test('parseImportedJobAutomationStore validates backups and rejects malformed JSON', () => {
  const valid = parseImportedJobAutomationStore(
    JSON.stringify({
      preferences: { portfolioUrl: 'http://localhost:3000/' },
      jobs: [{ company: 'CRED', roleTitle: 'Senior iOS Engineer', hrEmail: 'careers@cred.club' }],
    })
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.jobs.length, 1);
    assert.equal(valid.data.jobs[0].company, 'CRED');
    assert.equal(valid.data.preferences.portfolioUrl, PUBLIC_PORTFOLIO_URL);
  }

  const invalid = parseImportedJobAutomationStore('{"notJobs":true}');
  assert.equal(invalid.ok, false);
});

test('checkCompanyExclusion blocks current and previous employers across names, email domains, and URLs', () => {
  const excluded = extractExcludedEmployerList(
    ['ToXSL Technologies', 'Zapbuild Technologies'],
    'Acme Corp, @secretlabs.io'
  );
  assert.ok(excluded.includes(DEFAULT_EXCLUDED_EMPLOYERS[0]));
  assert.ok(excluded.includes(DEFAULT_EXCLUDED_EMPLOYERS[1]));

  // Direct and legal-suffix variations of current employer
  assert.equal(
    checkCompanyExclusion({ company: 'ToXSL Technologies Pvt Ltd' }, excluded).excluded,
    true
  );
  assert.equal(checkCompanyExclusion({ company: 'ToXSL' }, excluded).excluded, true);
  assert.equal(
    checkCompanyExclusion({ company: 'Stealth Hiring', hrEmail: 'hr@toxsl.com' }, excluded).excluded,
    true
  );
  assert.equal(
    checkCompanyExclusion(
      { company: 'Mobile Agency', applyUrl: 'https://www.linkedin.com/company/toxsl-technologies/jobs' },
      excluded
    ).excluded,
    true
  );

  // Previous employer variations
  assert.equal(
    checkCompanyExclusion({ company: 'Zapbuild Technologies Private Limited' }, excluded).excluded,
    true
  );
  assert.equal(
    checkCompanyExclusion({ company: 'Mohali Studio', hrEmail: 'careers@zapbuild.co.in' }, excluded)
      .excluded,
    true
  );
  assert.equal(
    checkCompanyExclusion({ company: 'Hiring Co', sourceUrl: 'https://zapbuild.com/careers' }, excluded)
      .excluded,
    true
  );

  // Explicit custom domain rule
  assert.equal(
    checkCompanyExclusion({ company: 'Secret Inc', hrEmail: 'talent@mail.secretlabs.io' }, excluded)
      .excluded,
    true
  );

  // Legitimate third-party companies MUST NOT be blocked
  assert.equal(
    checkCompanyExclusion(
      {
        company: 'Razorpay Technologies',
        hrEmail: 'careers@razorpay.com',
        applyUrl: 'https://razorpay.com/jobs/',
      },
      excluded
    ).excluded,
    false
  );
  assert.equal(
    checkCompanyExclusion(
      {
        company: 'Zomato',
        hrEmail: 'hiring@zomato.com',
        applyUrl: 'https://www.zomato.com/careers',
      },
      excluded
    ).excluded,
    false
  );
});

test('isFlutterOnlyRole filters Flutter-only and Flutter-heavy roles while keeping Native iOS roles', () => {
  assert.equal(isFlutterOnlyRole({ roleTitle: 'Senior Flutter Developer' }), true);
  assert.equal(isFlutterOnlyRole({ roleTitle: 'Flutter & Dart Mobile Engineer' }), true);
  assert.equal(isFlutterOnlyRole({ roleTitle: 'React Native Developer' }), true);
  assert.equal(
    isFlutterOnlyRole({
      roleTitle: 'iOS & Flutter Developer',
      summary: 'Requires 4+ years experience in Flutter and Dart production apps.',
    }),
    true
  );
  assert.equal(isFlutterOnlyRole({ roleTitle: 'Senior iOS Developer' }), false);
  assert.equal(isFlutterOnlyRole({ roleTitle: 'Lead Swift / SwiftUI Engineer' }), false);
  assert.equal(
    isFlutterOnlyRole({
      roleTitle: 'Senior iOS Engineer (SwiftUI, UIKit, Core Bluetooth)',
      summary: '6+ years building native iOS apps with Swift Concurrency.',
    }),
    false
  );
});

test('isGeminiQuotaError detects HTTP 429 and quota/rate-limit errors reliably', () => {
  assert.equal(
    isGeminiQuotaError(new Error('429 You exceeded your current quota, please check your plan.')),
    true
  );
  assert.equal(isGeminiQuotaError({ status: 429, message: 'Too Many Requests' }), true);
  assert.equal(isGeminiQuotaError({ code: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isGeminiQuotaError(new Error('Network timeout')), false);
  assert.equal(isGeminiQuotaError(new Error('API key invalid')), false);
});

test('isNativeIosRoleMatch accepts Native iOS roles and rejects Flutter/React Native/non-iOS roles', () => {
  assert.equal(isNativeIosRoleMatch({ roleTitle: 'Senior iOS Developer (SwiftUI)' }), true);
  assert.equal(isNativeIosRoleMatch({ roleTitle: 'Lead Swift Engineer' }), true);
  assert.equal(
    isNativeIosRoleMatch({
      roleTitle: 'Senior Mobile Software Engineer',
      summary: 'Build native iOS features using Swift and UIKit.',
    }),
    true
  );
  assert.equal(isNativeIosRoleMatch({ roleTitle: 'Flutter Developer' }), false);
  assert.equal(isNativeIosRoleMatch({ roleTitle: 'Senior React Native Engineer' }), false);
  assert.equal(isNativeIosRoleMatch({ roleTitle: 'Product Designer Junior+' }), false);
  assert.equal(isNativeIosRoleMatch({ roleTitle: 'Senior Back-end Developer' }), false);
});

test('stripHtmlToText and extractPublicRecruitingEmailFromText sanitize feed content safely', () => {
  assert.equal(stripHtmlToText('<p>Swift &amp; SwiftUI&nbsp;Role</p>'), 'Swift & SwiftUI Role');
  assert.equal(
    extractPublicRecruitingEmailFromText(
      'Questions? Ignore noreply@acme.com and send your resume to careers@acme.io today.'
    ),
    'careers@acme.io'
  );
  assert.equal(
    extractPublicRecruitingEmailFromText('Contact support@acme.io or admin@himalayas.app'),
    ''
  );
});

test('normalizeHimalayasJobItems filters Native iOS roles, blocks excluded employers, and prioritizes India/Senior roles', () => {
  const { jobs, excludedMatches } = normalizeHimalayasJobItems(
    [
      {
        companyName: 'ToXSL Technologies Pvt Ltd',
        title: 'Senior iOS Developer',
        excerpt: 'Native SwiftUI role in Mohali',
        locationRestrictions: ['India'],
        applicationLink: 'https://toxsl.com/careers/ios',
      },
      {
        companyName: 'Hivex',
        title: 'Flutter Developer',
        excerpt: 'Build Dart & Flutter apps',
        locationRestrictions: [],
        applicationLink: 'https://himalayas.app/jobs/flutter',
      },
      {
        companyName: 'JumpCloud',
        title: 'Senior Mobile Software Engineer (iOS / Android) - India',
        excerpt: '<p>Build native iOS apps in Swift &amp; SwiftUI. Apply or email careers@jumpcloud.com.</p>',
        locationRestrictions: ['India'],
        applicationLink: 'https://himalayas.app/companies/jumpcloud/jobs/ios-india',
        minSalary: 2500000,
        maxSalary: 3500000,
        currency: 'INR',
      },
      {
        companyName: 'TensorPass',
        title: 'iOS Engineer',
        excerpt: 'Swift, UIKit, Combine & Core Bluetooth integrations',
        locationRestrictions: [],
        applicationLink: 'https://himalayas.app/companies/tensorpass/jobs/ios',
      },
    ],
    ['ToXSL Technologies', 'Zapbuild Technologies'],
    6
  );

  assert.equal(excludedMatches.length, 1);
  assert.equal(excludedMatches[0].company, 'ToXSL Technologies Pvt Ltd');
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].company, 'JumpCloud');
  assert.equal(jobs[0].hrEmail, 'careers@jumpcloud.com');
  assert.equal(jobs[1].company, 'TensorPass');
  assert.ok(jobs[1].matchedSkills.includes('Core Bluetooth (BLE)'));
});

test('mergeScheduledJobsIntoQueue adds unseen cron jobs once and promotes sent status without overwriting replies', () => {
  const base = mergeScheduledJobsIntoQueue([], [
    {
      id: 'cron-1',
      company: 'JumpCloud',
      roleTitle: 'Senior Mobile Software Engineer',
      status: 'drafted',
      emailSubject: 'App',
      emailBody: 'Body',
    },
  ]);
  assert.equal(base.addedCount, 1);
  assert.equal(base.jobs.length, 1);

  const promoted = mergeScheduledJobsIntoQueue(base.jobs, [
    {
      company: 'JumpCloud',
      roleTitle: 'Senior Mobile Software Engineer',
      status: 'sent',
      sentAt: '2026-12-16T08:25:00.000Z',
    },
    {
      id: 'cron-2',
      company: 'TensorPass',
      roleTitle: 'iOS Engineer',
      status: 'drafted',
    },
  ]);
  assert.equal(promoted.addedCount, 1);
  assert.equal(promoted.updatedCount, 1);
  assert.equal(promoted.jobs.length, 2);
  const jc = promoted.jobs.find((j) => j.company === 'JumpCloud');
  assert.equal(jc?.status, 'sent');
  assert.equal(jc?.deliveryChannel, 'smtp');
});





