import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import {
  isFirebaseConfigComplete,
  resolveFirebaseConfig,
  type FirebaseAppletConfig,
} from './utils/firebaseConfig';

const localConfigModules = import.meta.glob<Partial<FirebaseAppletConfig>>(
  '../firebase-applet-config.json',
  { eager: true, import: 'default' }
);
const localFirebaseConfig = Object.values(localConfigModules)[0] ?? null;

let firebaseConfig = resolveFirebaseConfig(
  {
    VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
    VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_STORAGE_BUCKET: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    VITE_FIREBASE_MESSAGING_SENDER_ID: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
    VITE_FIREBASE_DATABASE_ID: import.meta.env.VITE_FIREBASE_DATABASE_ID,
    VITE_FIREBASE_MEASUREMENT_ID: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
  },
  localFirebaseConfig
);

export let isFirebaseConfigured = isFirebaseConfigComplete(firebaseConfig);

let app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;

export let db: Firestore = app
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : (null as unknown as Firestore);
export let auth: Auth = app ? getAuth(app) : (null as unknown as Auth);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export let FIREBASE_PROJECT_ID = firebaseConfig.projectId || 'not-configured';
export let FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '';

/**
 * On full-stack deployments (AI Studio Publish / Cloud Run), secrets are injected into
 * server `process.env` at runtime rather than `vite build` time. When build-time config
 * is absent, fetch the public Firebase web config once before mounting React.
 */
export async function hydrateFirebaseFromServer(): Promise<boolean> {
  if (isFirebaseConfigured) {
    return true;
  }
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return false;
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const response = await fetch('/api/public-config', {
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!response.ok) {
      return false;
    }
    const payload = (await response.json()) as {
      firebaseConfig?: Partial<FirebaseAppletConfig>;
    };
    const runtimeConfig = resolveFirebaseConfig({}, payload.firebaseConfig ?? null);
    if (!isFirebaseConfigComplete(runtimeConfig)) {
      return false;
    }
    firebaseConfig = runtimeConfig;
    isFirebaseConfigured = true;
    app = initializeApp(firebaseConfig);
    db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    auth = getAuth(app);
    FIREBASE_PROJECT_ID = firebaseConfig.projectId || 'not-configured';
    FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '';
    void testConnection();
    return true;
  } catch {
    return false;
  }
}

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'jasonbarody99@gmail.com',
  'maheshgiri700@gmail.com',
] as const;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined' && isFirebaseConfigured) {
  void testConnection();
}
