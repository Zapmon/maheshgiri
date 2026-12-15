export interface FirebaseAppletConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
  measurementId?: string;
}

export interface FirebaseEnvInput {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
  VITE_FIREBASE_MEASUREMENT_ID?: string;
}

function pickNonEmpty(primary: unknown, fallback: unknown): string {
  if (typeof primary === 'string' && primary.trim().length > 0) {
    return primary.trim();
  }
  if (typeof fallback === 'string' && fallback.trim().length > 0) {
    return fallback.trim();
  }
  return '';
}

export function resolveFirebaseConfig(
  env: FirebaseEnvInput,
  localFileConfig?: Partial<FirebaseAppletConfig> | null
): FirebaseAppletConfig {
  const local = localFileConfig ?? {};
  return {
    apiKey: pickNonEmpty(env.VITE_FIREBASE_API_KEY, local.apiKey),
    authDomain: pickNonEmpty(env.VITE_FIREBASE_AUTH_DOMAIN, local.authDomain),
    projectId: pickNonEmpty(env.VITE_FIREBASE_PROJECT_ID, local.projectId),
    storageBucket: pickNonEmpty(env.VITE_FIREBASE_STORAGE_BUCKET, local.storageBucket),
    messagingSenderId: pickNonEmpty(
      env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      local.messagingSenderId
    ),
    appId: pickNonEmpty(env.VITE_FIREBASE_APP_ID, local.appId),
    firestoreDatabaseId: pickNonEmpty(env.VITE_FIREBASE_DATABASE_ID, local.firestoreDatabaseId),
    measurementId: pickNonEmpty(env.VITE_FIREBASE_MEASUREMENT_ID, local.measurementId),
  };
}

export function isFirebaseConfigComplete(config: FirebaseAppletConfig): boolean {
  return Boolean(
    config.apiKey &&
      config.projectId &&
      config.appId &&
      config.firestoreDatabaseId
  );
}
