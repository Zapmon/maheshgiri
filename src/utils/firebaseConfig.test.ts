import test from 'node:test';
import assert from 'node:assert/strict';
import { isFirebaseConfigComplete, resolveFirebaseConfig } from './firebaseConfig';

test('resolveFirebaseConfig prefers VITE_FIREBASE_* environment variables over local config', () => {
  const resolved = resolveFirebaseConfig(
    {
      VITE_FIREBASE_API_KEY: 'env-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'env.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'env-project',
      VITE_FIREBASE_STORAGE_BUCKET: 'env.firebasestorage.app',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '12345',
      VITE_FIREBASE_APP_ID: '1:12345:web:abc',
      VITE_FIREBASE_DATABASE_ID: 'env-db',
    },
    {
      apiKey: 'local-key',
      projectId: 'local-project',
      appId: '1:999:web:xyz',
      firestoreDatabaseId: 'local-db',
    }
  );

  assert.equal(resolved.apiKey, 'env-key');
  assert.equal(resolved.projectId, 'env-project');
  assert.equal(resolved.firestoreDatabaseId, 'env-db');
  assert.equal(isFirebaseConfigComplete(resolved), true);
});

test('resolveFirebaseConfig falls back to local firebase-applet-config.json when env vars are unset', () => {
  const resolved = resolveFirebaseConfig(
    {},
    {
      apiKey: 'local-key',
      authDomain: 'local.firebaseapp.com',
      projectId: 'local-project',
      storageBucket: 'local.firebasestorage.app',
      messagingSenderId: '98765',
      appId: '1:98765:web:def',
      firestoreDatabaseId: 'local-db',
    }
  );

  assert.equal(resolved.apiKey, 'local-key');
  assert.equal(resolved.authDomain, 'local.firebaseapp.com');
  assert.equal(resolved.firestoreDatabaseId, 'local-db');
  assert.equal(isFirebaseConfigComplete(resolved), true);
});

test('isFirebaseConfigComplete returns false cleanly when neither env nor local config exists', () => {
  const resolved = resolveFirebaseConfig({}, null);
  assert.equal(isFirebaseConfigComplete(resolved), false);
});
