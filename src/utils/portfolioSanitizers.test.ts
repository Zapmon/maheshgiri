import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAssetPath,
  FIRESTORE_ID_PATTERN,
  sanitizeAppPayload,
  sanitizeFirestoreId,
  sanitizeProfilePayload,
  sanitizeSkillGroupPayload,
} from './portfolioSanitizers';
import { getDefaultPortfolioContent } from './portfolioStore';

test('sanitizeFirestoreId enforces alphanumeric/dash/underscore regex and max 128 chars', () => {
  assert.equal(sanitizeFirestoreId('zencabs'), 'zencabs');
  assert.match(sanitizeFirestoreId('bad id / with $ chars!'), FIRESTORE_ID_PATTERN);
  assert.ok(sanitizeFirestoreId('a'.repeat(300)).length <= 128);
});

test('clampAssetPath rejects oversized base64 data URIs while preserving normal URLs', () => {
  const hugeDataUri = `data:image/png;base64,${'A'.repeat(2000)}`;
  assert.equal(clampAssetPath(hugeDataUri, 400, ''), '');
  assert.equal(
    clampAssetPath('https://example.com/avatar.jpg', 400, ''),
    'https://example.com/avatar.jpg'
  );
});

test('sanitizeProfilePayload conforms to firebase-blueprint.json bounds', () => {
  const defaults = getDefaultPortfolioContent();
  const payload = sanitizeProfilePayload(
    {
      ...defaults.profile,
      name: 'M'.repeat(200),
      summary: 'S'.repeat(2000),
    },
    Array.from({ length: 12 }, (_, idx) => ({
      value: `${idx}`,
      label: `Metric ${idx}`,
      detail: 'Detail',
    })),
    Array.from({ length: 25 }, (_, idx) => `Comp ${idx}`)
  );

  assert.equal(payload.name.length, 100);
  assert.equal(payload.summary.length, 1500);
  assert.equal(payload.proofMetrics.length, 8);
  assert.equal(payload.coreCompetencies.length, 20);
  assert.equal(payload.contactEmail, defaults.profile.email);
  assert.equal(payload.published, true);
});

test('sanitizeAppPayload and sanitizeSkillGroupPayload bound arrays and order', () => {
  const defaults = getDefaultPortfolioContent();
  const app = sanitizeAppPayload(
    {
      ...defaults.liveApps[0],
      highlights: Array.from({ length: 20 }, (_, i) => `Feature ${i}`),
    },
    150
  );
  assert.equal(app.order, 100);
  assert.equal(app.highlights.length, 12);
  assert.match(app.id, FIRESTORE_ID_PATTERN);

  const skillGroup = sanitizeSkillGroupPayload(
    {
      ...defaults.skillGroups[0],
      skills: Array.from({ length: 40 }, (_, i) => `Skill ${i}`),
    },
    75
  );
  assert.equal(skillGroup.order, 50);
  assert.equal(skillGroup.skills.length, 30);
});
