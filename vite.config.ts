import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const ALLOWED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_DATABASE_ID',
  'VITE_FIREBASE_MEASUREMENT_ID',
];

const JS_IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export default defineConfig(() => {
  // Prevent Vite/Rolldown [INVALID_DEFINE_CONFIG] crash if a secret name like "VITE_FIREBASE_*" exists
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('VITE_') && !JS_IDENTIFIER_RE.test(key)) {
      delete process.env[key];
    }
  }

  return {
    base: './',
    // Allowlist exact Firebase client env keys so wildcard/typo keys in .env files (e.g. VITE_FIREBASE_*)
    // are ignored by Vite's loadEnv and cannot trigger Rolldown [INVALID_DEFINE_CONFIG] during build.
    envPrefix: ALLOWED_FIREBASE_ENV_KEYS,
    plugins: [
      {
        name: 'sanitize-vite-env-identifiers',
        configResolved(config) {
          if (config.env && typeof config.env === 'object') {
            for (const key of Object.keys(config.env)) {
              if (!JS_IDENTIFIER_RE.test(key)) {
                delete config.env[key];
              }
            }
          }
        },
      },
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
