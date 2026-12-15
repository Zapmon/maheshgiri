import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePortfolioStats,
  DEFAULT_ADMIN_PASSCODE,
  extractAppStoreId,
  getDefaultPortfolioContent,
  normalizePortfolioContent,
  parseCommaList,
  parseLineList,
  reorderItem,
  serializePortfolioContent,
  slugifyId,
  validateImportedPortfolioJson,
  validateNewPasscode,
  verifyPasscode,
} from './portfolioStore';

test('getDefaultPortfolioContent returns an isolated clone of full portfolio data', () => {
  const first = getDefaultPortfolioContent();
  const second = getDefaultPortfolioContent();

  assert.equal(first.liveApps.length, 7);
  assert.equal(first.domains.length, 16);
  assert.equal(first.caseStudies.length, 4);

  first.profile.name = 'Changed Name';
  assert.equal(second.profile.name, 'Mahesh Giri');
});

test('normalizePortfolioContent preserves valid edits and falls back safely on missing fields', () => {
  const normalized = normalizePortfolioContent({
    profile: { name: 'Mahesh G.', role: 'Staff iOS Engineer' },
    liveApps: [
      {
        id: 'demo',
        name: 'Demo iOS App',
        appStoreId: '1234567890',
        highlights: ['SwiftUI', 'BLE'],
      },
    ],
  });

  assert.equal(normalized.profile.name, 'Mahesh G.');
  assert.equal(normalized.profile.role, 'Staff iOS Engineer');
  assert.equal(normalized.profile.email, 'maheshgiri700@gmail.com');
  assert.equal(normalized.liveApps.length, 1);
  assert.equal(normalized.liveApps[0].name, 'Demo iOS App');
  assert.equal(normalized.domains.length, 16);
});

test('validateImportedPortfolioJson accepts serialized output and rejects invalid JSON', () => {
  const defaults = getDefaultPortfolioContent();
  const serialized = serializePortfolioContent(defaults);
  const valid = validateImportedPortfolioJson(serialized);

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.profile.name, defaults.profile.name);
    assert.equal(valid.data.liveApps.length, defaults.liveApps.length);
  }

  const badSyntax = validateImportedPortfolioJson('{not-json');
  assert.equal(badSyntax.ok, false);

  const missingProfile = validateImportedPortfolioJson(JSON.stringify({ liveApps: [] }));
  assert.equal(missingProfile.ok, false);
});

test('extractAppStoreId extracts numeric IDs from Apple App Store URLs', () => {
  assert.equal(
    extractAppStoreId('https://apps.apple.com/in/app/jipbx-sip-voip-softphone/id6748383030'),
    '6748383030'
  );
  assert.equal(extractAppStoreId('https://apps.apple.com/us/app/zencabs/id6756565855?uo=4'), '6756565855');
  assert.equal(extractAppStoreId('6743215437'), '6743215437');
  assert.equal(extractAppStoreId('https://example.com/no-id'), '');
});

test('reorderItem moves items up and down without mutating bounds', () => {
  const list = ['A', 'B', 'C'];
  assert.deepEqual(reorderItem(list, 1, 'up'), ['B', 'A', 'C']);
  assert.deepEqual(reorderItem(list, 1, 'down'), ['A', 'C', 'B']);
  assert.deepEqual(reorderItem(list, 0, 'up'), ['A', 'B', 'C']);
  assert.deepEqual(reorderItem(list, 2, 'down'), ['A', 'B', 'C']);
});

test('slugifyId, list parsers, stats, and passcode validation work deterministically', () => {
  assert.equal(slugifyId('jiPBX - SIP VOIP Softphone'), 'jipbx-sip-voip-softphone');
  assert.deepEqual(parseCommaList('Swift, SwiftUI , , Core Data'), [
    'Swift',
    'SwiftUI',
    'Core Data',
  ]);
  assert.deepEqual(parseLineList('Line 1\n\n  Line 2  \n'), ['Line 1', 'Line 2']);

  const stats = computePortfolioStats(getDefaultPortfolioContent());
  assert.equal(stats.liveApps, 7);
  assert.equal(stats.domains, 16);
  assert.ok(stats.totalSkills > 40);

  assert.equal(verifyPasscode('2026', DEFAULT_ADMIN_PASSCODE), true);
  assert.equal(verifyPasscode('0000', DEFAULT_ADMIN_PASSCODE), false);
  assert.ok(validateNewPasscode('123', '123'));
  assert.ok(validateNewPasscode('1234', '5678'));
  assert.equal(validateNewPasscode('9876', '9876'), null);
});
