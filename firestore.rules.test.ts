import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, { required?: string[]; properties: Record<string, { maxLength?: number }> }>;
  firestore: Record<string, { schema: { $ref: string } }>;
};

test('firestore.rules enforces rules_version 2 and default-deny catch-all first', () => {
  assert.match(rulesText, /^rules_version = '2';/);
  const catchAllIndex = rulesText.indexOf('match /{document=**}');
  const firstCollectionIndex = rulesText.indexOf('match /portfolio/{sectionId}');
  assert.ok(catchAllIndex > 0, 'Default-deny catch-all must exist');
  assert.ok(catchAllIndex < firstCollectionIndex, 'Default-deny catch-all must precede all collection rules');
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    assert.ok(
      rulesText.includes(`match ${collectionPath}`),
      `Missing match block in firestore.rules for ${collectionPath}`
    );
  }
});

test('email spoofing defense requires email_verified == true before checking admin email', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isBootstrappedAdmin\(\)\s*\{\s*return isVerifiedUser\(\)/);
});

test('all 8 entity validators enforce hasAll, hasOnly, and identity binding', () => {
  const validators = [
    'isValidPortfolioProfile',
    'isValidPortfolioApp',
    'isValidPortfolioCaseStudy',
    'isValidPortfolioDomain',
    'isValidPortfolioExperience',
    'isValidPortfolioEducation',
    'isValidPortfolioSkillGroup',
    'isValidAdminUser',
    'isValidPortfolioAsset',
  ];

  for (const fnName of validators) {
    const start = rulesText.indexOf(`function ${fnName}`);
    assert.ok(start > -1, `Missing validator ${fnName}`);
    const snippet = rulesText.slice(start, start + 2000);
    assert.ok(snippet.includes('data.keys().hasAll('), `${fnName} must enforce hasAll`);
    assert.ok(snippet.includes('data.keys().hasOnly('), `${fnName} must enforce hasOnly`);
    assert.ok(
      snippet.includes('== request.auth.uid'),
      `${fnName} must enforce authenticated UID binding`
    );
  }
});

test('admins collection isolates PII and blocks self-deletion', () => {
  const adminsBlock = rulesText.slice(rulesText.indexOf('match /admins/{adminId}'));
  assert.ok(adminsBlock.includes('request.auth.uid == adminId || isAdmin()'));
  assert.ok(adminsBlock.includes("allow list: if isAdmin() && existing().role == 'admin';"));
  assert.ok(adminsBlock.includes('adminId != request.auth.uid'));
});

test('Dirty Dozen: temporal integrity & immutability enforced on create and update', () => {
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rulesText.includes('incoming().diff(existing()).affectedKeys().hasOnly('));
});

test('Dirty Dozen: no blanket public allow list without published guard', () => {
  assert.doesNotMatch(rulesText, /allow list:\s*if true;/);
  assert.doesNotMatch(rulesText, /allow read:\s*if true;/);
  assert.doesNotMatch(rulesText, /allow list:\s*if isSignedIn\(\);/);
  assert.match(rulesText, /allow list: if existing\(\)\.published == true \|\| isAdmin\(\);/);
});

test('array helpers validate multiple indices rather than only index 0', () => {
  const boundedFn = rulesText.slice(
    rulesText.indexOf('function isBoundedStringList'),
    rulesText.indexOf('function isValidMetricItem')
  );
  assert.ok(boundedFn.includes('listVal[4]'), 'isBoundedStringList must validate through index 4');

  const metricsFn = rulesText.slice(
    rulesText.indexOf('function isValidProofMetricsList'),
    rulesText.indexOf('function isValidPortfolioProfile')
  );
  assert.ok(metricsFn.includes('isValidMetricItem(metrics[7])'), 'isValidProofMetricsList must validate through index 7');
});

