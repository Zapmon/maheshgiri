import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import defaultPortraitUrl from '../assets/images/developer_profile_portrait_1796841110423.jpg';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import {
  compressProfileImage,
  dataUrlToBlobUrl,
  prepareResumePdfUpload,
} from '../utils/assetUpload';
import { resolvePublicAssetUrl } from '../utils/portfolioFilters';
import {
  clonePortfolioContent,
  getDefaultPortfolioContent,
  normalizePortfolioContent,
  type PortfolioContent,
} from '../utils/portfolioStore';
import {
  checkIsAdminUser,
  deletePortfolioAssetFromFirestore,
  fetchPortfolioAssetsFromFirestore,
  fetchPortfolioFromFirestore,
  savePortfolioAssetToFirestore,
  savePortfolioChangesToFirestore,
  type FirestorePortfolioSnapshot,
  type PortfolioCloudAssets,
} from '../utils/portfolioFirestore';

export type CloudSyncStatus = 'loading' | 'synced' | 'uninitialized' | 'error';

interface PortfolioContextValue {
  content: PortfolioContent;
  cloudAssets: PortfolioCloudAssets;
  resolvedProfilePhotoUrl: string;
  resolvedResumeHref: string;
  resolvedResumeFileName: string;
  uploadingAsset: 'photo' | 'resume' | null;
  cloudStatus: CloudSyncStatus;
  isSaving: boolean;
  lastSavedAt: string | null;
  syncError: string | null;
  clearSyncError: () => void;
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  checkingAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateContent: (updater: (prev: PortfolioContent) => PortfolioContent) => void;
  replaceContent: (next: PortfolioContent) => void;
  uploadProfilePhoto: (file: File) => Promise<{ ok: true; fileName: string; sizeBytes: number } | { ok: false; error: string }>;
  removeUploadedProfilePhoto: () => Promise<boolean>;
  uploadResumePdf: (file: File) => Promise<{ ok: true; fileName: string; sizeBytes: number } | { ok: false; error: string }>;
  removeUploadedResumePdf: () => Promise<boolean>;
  initializeCloudDatabase: () => Promise<boolean>;
  refreshFromCloud: () => Promise<boolean>;
  resetToFactoryDefaults: () => Promise<boolean>;
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

function emptyExistingIds(): FirestorePortfolioSnapshot['existingIds'] {
  return {
    profile: false,
    liveApps: new Set(),
    caseStudies: new Set(),
    domains: new Set(),
    experience: new Set(),
    education: new Set(),
    skillGroups: new Set(),
  };
}

function formatFriendlySyncError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    const msg = parsed.error || raw;
    if (msg.toLowerCase().includes('quota')) {
      return 'Firestore daily free-tier quota exceeded. Quota resets daily at midnight Pacific.';
    }
    if (msg.toLowerCase().includes('permission')) {
      return 'Permission denied by Firestore rules. Ensure you are signed in with an authorized admin Google account.';
    }
    return msg;
  } catch {
    if (raw.toLowerCase().includes('popup-closed-by-user')) {
      return 'Google sign-in popup was closed before completing.';
    }
    if (raw.toLowerCase().includes('unauthorized-domain')) {
      return 'This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
    }
    return raw;
  }
}

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const factoryDefaults = useMemo(() => getDefaultPortfolioContent(), []);
  const [content, setContent] = useState<PortfolioContent>(factoryDefaults);
  const [cloudAssets, setCloudAssets] = useState<PortfolioCloudAssets>({
    profilePhoto: null,
    resumePdf: null,
  });
  const [resumeBlobUrl, setResumeBlobUrl] = useState<string | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState<'photo' | 'resume' | null>(null);

  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('loading');
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);

  const contentRef = useRef<PortfolioContent>(factoryDefaults);
  const cloudContentRef = useRef<PortfolioContent | null>(null);
  const existingIdsRef = useRef<FirestorePortfolioSnapshot['existingIds']>(emptyExistingIds());
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  // Manage Blob URL lifecycle for uploaded Resume PDF so view/download links work reliably
  useEffect(() => {
    const dataUrl = cloudAssets.resumePdf?.dataUrl;
    if (!dataUrl) {
      setResumeBlobUrl(null);
      return;
    }
    const blobUrl = dataUrlToBlobUrl(dataUrl);
    setResumeBlobUrl(blobUrl);
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [cloudAssets.resumePdf?.dataUrl]);

  // 1. Track Firebase Authentication state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setUser(null);
      setIsAdmin(false);
      setCheckingAdmin(false);
      setAuthReady(true);
      return;
    }

    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdmin(false);
        setCheckingAdmin(false);
        return;
      }

      setCheckingAdmin(true);
      try {
        const adminResult = await checkIsAdminUser(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified
        );
        if (active) {
          setIsAdmin(adminResult);
        }
      } catch {
        if (active) {
          setIsAdmin(false);
        }
      } finally {
        if (active) {
          setCheckingAdmin(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // 2. Load portfolio + uploaded cloud assets from Firestore
  const loadPortfolio = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured) {
      cloudContentRef.current = null;
      const contentUrl = resolvePublicAssetUrl(import.meta.env.BASE_URL, 'portfolio-content.json');
      try {
        const response = await fetch(contentUrl, { cache: 'no-cache' });
        if (response.ok) {
          const json: unknown = await response.json();
          const normalized = normalizePortfolioContent(json, factoryDefaults);
          contentRef.current = normalized;
          setContent(normalized);
        }
      } catch {
        // Keep bundled factoryDefaults
      }
      setCloudStatus('uninitialized');
      return true;
    }

    setCloudStatus('loading');
    try {
      const [snapshot, assets] = await Promise.all([
        fetchPortfolioFromFirestore(factoryDefaults),
        fetchPortfolioAssetsFromFirestore().catch(() => ({
          profilePhoto: null,
          resumePdf: null,
        })),
      ]);

      setCloudAssets(assets);
      existingIdsRef.current = snapshot.existingIds;

      if (snapshot.initialized && snapshot.content) {
        cloudContentRef.current = snapshot.content;
        contentRef.current = snapshot.content;
        setContent(snapshot.content);
        setLastSavedAt(snapshot.content.updatedAt ?? null);
        setCloudStatus('synced');
        setSyncError(null);
        return true;
      }

      // Firestore not initialized yet: load static fallback JSON (never auto-write on mount!)
      cloudContentRef.current = null;
      const contentUrl = resolvePublicAssetUrl(import.meta.env.BASE_URL, 'portfolio-content.json');
      try {
        const response = await fetch(contentUrl, { cache: 'no-cache' });
        if (response.ok) {
          const json: unknown = await response.json();
          const normalized = normalizePortfolioContent(json, factoryDefaults);
          contentRef.current = normalized;
          setContent(normalized);
        }
      } catch {
        // Keep bundled factoryDefaults
      }
      setCloudStatus('uninitialized');
      return true;
    } catch (error) {
      setCloudStatus('error');
      setSyncError(formatFriendlySyncError(error));
      return false;
    }
  }, [factoryDefaults]);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio]);

  const queueCloudSave = useCallback((nextContent: PortfolioContent): Promise<boolean> => {
    const activeUid = isFirebaseConfigured ? auth?.currentUser?.uid : undefined;
    if (!activeUid) {
      setSyncError(
        isFirebaseConfigured
          ? 'Sign in with an authorized Google admin account to save changes to Firebase.'
          : 'Firebase environment secrets (VITE_FIREBASE_*) are not configured for this build.'
      );
      return Promise.resolve(false);
    }

    const nextSnapshot = clonePortfolioContent(nextContent);
    let succeeded = false;

    const task = saveQueueRef.current.then(async () => {
      setIsSaving(true);
      setSyncError(null);
      try {
        const updatedIds = await savePortfolioChangesToFirestore(
          cloudContentRef.current,
          nextSnapshot,
          existingIdsRef.current,
          activeUid
        );
        existingIdsRef.current = updatedIds;
        const timestamp = new Date().toISOString();
        const savedCopy: PortfolioContent = { ...nextSnapshot, updatedAt: timestamp };
        cloudContentRef.current = savedCopy;
        setLastSavedAt(timestamp);
        setCloudStatus('synced');
        succeeded = true;
      } catch (error) {
        setSyncError(formatFriendlySyncError(error));
        succeeded = false;
      } finally {
        setIsSaving(false);
      }
    });

    saveQueueRef.current = task.catch(() => {
      // Error already surfaced to syncError state
    });

    return task.then(() => succeeded);
  }, []);

  const updateContent = useCallback(
    (updater: (prev: PortfolioContent) => PortfolioContent) => {
      const base = clonePortfolioContent(contentRef.current);
      const next = updater(base);
      const withMeta: PortfolioContent = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      contentRef.current = withMeta;
      setContent(withMeta);

      if (isAdmin && auth.currentUser) {
        void queueCloudSave(withMeta);
      }
    },
    [isAdmin, queueCloudSave]
  );

  const replaceContent = useCallback(
    (next: PortfolioContent) => {
      const normalized = normalizePortfolioContent(next, contentRef.current);
      const withMeta: PortfolioContent = {
        ...normalized,
        updatedAt: new Date().toISOString(),
      };
      contentRef.current = withMeta;
      setContent(withMeta);

      if (isAdmin && auth.currentUser) {
        void queueCloudSave(withMeta);
      }
    },
    [isAdmin, queueCloudSave]
  );

  const uploadProfilePhoto = useCallback(
    async (
      file: File
    ): Promise<
      { ok: true; fileName: string; sizeBytes: number } | { ok: false; error: string }
    > => {
      const activeUid = auth.currentUser?.uid;
      if (!isAdmin || !activeUid) {
        return { ok: false, error: 'Sign in with an authorized admin account to upload a photo.' };
      }
      setUploadingAsset('photo');
      setSyncError(null);
      try {
        const prepared = await compressProfileImage(file);
        const saved = await savePortfolioAssetToFirestore('profilePhoto', prepared, activeUid);
        setCloudAssets((prev) => ({ ...prev, profilePhoto: saved }));
        setLastSavedAt(saved.updatedAt ?? new Date().toISOString());
        return { ok: true, fileName: saved.fileName, sizeBytes: saved.sizeBytes };
      } catch (error) {
        const msg = formatFriendlySyncError(error);
        setSyncError(msg);
        return { ok: false, error: msg };
      } finally {
        setUploadingAsset(null);
      }
    },
    [isAdmin]
  );

  const removeUploadedProfilePhoto = useCallback(async (): Promise<boolean> => {
    if (!isAdmin || !auth.currentUser) {
      return false;
    }
    setUploadingAsset('photo');
    setSyncError(null);
    try {
      await deletePortfolioAssetFromFirestore('profilePhoto');
      setCloudAssets((prev) => ({ ...prev, profilePhoto: null }));
      return true;
    } catch (error) {
      setSyncError(formatFriendlySyncError(error));
      return false;
    } finally {
      setUploadingAsset(null);
    }
  }, [isAdmin]);

  const uploadResumePdf = useCallback(
    async (
      file: File
    ): Promise<
      { ok: true; fileName: string; sizeBytes: number } | { ok: false; error: string }
    > => {
      const activeUid = auth.currentUser?.uid;
      if (!isAdmin || !activeUid) {
        return { ok: false, error: 'Sign in with an authorized admin account to upload a resume.' };
      }
      setUploadingAsset('resume');
      setSyncError(null);
      try {
        const prepared = await prepareResumePdfUpload(file);
        const saved = await savePortfolioAssetToFirestore('resumePdf', prepared, activeUid);
        setCloudAssets((prev) => ({ ...prev, resumePdf: saved }));
        setLastSavedAt(saved.updatedAt ?? new Date().toISOString());
        // Sync download filename in profile metadata if cloud portfolio is initialized
        updateContent((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            resumeFileName: saved.fileName,
          },
        }));
        return { ok: true, fileName: saved.fileName, sizeBytes: saved.sizeBytes };
      } catch (error) {
        const msg = formatFriendlySyncError(error);
        setSyncError(msg);
        return { ok: false, error: msg };
      } finally {
        setUploadingAsset(null);
      }
    },
    [isAdmin, updateContent]
  );

  const removeUploadedResumePdf = useCallback(async (): Promise<boolean> => {
    if (!isAdmin || !auth.currentUser) {
      return false;
    }
    setUploadingAsset('resume');
    setSyncError(null);
    try {
      await deletePortfolioAssetFromFirestore('resumePdf');
      setCloudAssets((prev) => ({ ...prev, resumePdf: null }));
      return true;
    } catch (error) {
      setSyncError(formatFriendlySyncError(error));
      return false;
    } finally {
      setUploadingAsset(null);
    }
  }, [isAdmin]);

  const initializeCloudDatabase = useCallback(async (): Promise<boolean> => {
    if (!isAdmin || !auth.currentUser) {
      setSyncError('Admin Google sign-in is required to initialize Firebase.');
      return false;
    }
    return queueCloudSave(contentRef.current);
  }, [isAdmin, queueCloudSave]);

  const resetToFactoryDefaults = useCallback(async (): Promise<boolean> => {
    const defaults = getDefaultPortfolioContent();
    contentRef.current = defaults;
    setContent(defaults);
    if (isAdmin && auth.currentUser) {
      return queueCloudSave(defaults);
    }
    return true;
  }, [isAdmin, queueCloudSave]);

  const signInWithGoogle = useCallback(async () => {
    setSyncError(null);
    if (!isFirebaseConfigured || !auth) {
      setSyncError(
        'Firebase is not configured in this environment. Add your VITE_FIREBASE_* keys in Settings → Secrets (AI Studio) or GitHub Actions Secrets.'
      );
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setSyncError(formatFriendlySyncError(error));
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setSyncError(null);
    if (!isFirebaseConfigured || !auth) {
      return;
    }
    await signOut(auth);
  }, []);

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  const resolvedProfilePhotoUrl = useMemo(() => {
    if (cloudAssets.profilePhoto?.dataUrl) {
      return cloudAssets.profilePhoto.dataUrl;
    }
    const configured = content.profile.profilePhotoUrl.trim();
    if (
      !configured ||
      configured === '/src/assets/images/developer_profile_portrait_1796841110423.jpg'
    ) {
      return defaultPortraitUrl;
    }
    return resolvePublicAssetUrl(import.meta.env.BASE_URL, configured);
  }, [cloudAssets.profilePhoto?.dataUrl, content.profile.profilePhotoUrl]);

  const resolvedResumeHref = useMemo(() => {
    if (resumeBlobUrl) {
      return resumeBlobUrl;
    }
    if (cloudAssets.resumePdf?.dataUrl) {
      return cloudAssets.resumePdf.dataUrl;
    }
    return resolvePublicAssetUrl(import.meta.env.BASE_URL, content.profile.resumeRelativePath);
  }, [resumeBlobUrl, cloudAssets.resumePdf?.dataUrl, content.profile.resumeRelativePath]);

  const resolvedResumeFileName =
    cloudAssets.resumePdf?.fileName || content.profile.resumeFileName;

  const value = useMemo<PortfolioContextValue>(
    () => ({
      content,
      cloudAssets,
      resolvedProfilePhotoUrl,
      resolvedResumeHref,
      resolvedResumeFileName,
      uploadingAsset,
      cloudStatus,
      isSaving,
      lastSavedAt,
      syncError,
      clearSyncError,
      authReady,
      user,
      isAdmin,
      checkingAdmin,
      signInWithGoogle,
      signOutUser,
      updateContent,
      replaceContent,
      uploadProfilePhoto,
      removeUploadedProfilePhoto,
      uploadResumePdf,
      removeUploadedResumePdf,
      initializeCloudDatabase,
      refreshFromCloud: loadPortfolio,
      resetToFactoryDefaults,
    }),
    [
      content,
      cloudAssets,
      resolvedProfilePhotoUrl,
      resolvedResumeHref,
      resolvedResumeFileName,
      uploadingAsset,
      cloudStatus,
      isSaving,
      lastSavedAt,
      syncError,
      clearSyncError,
      authReady,
      user,
      isAdmin,
      checkingAdmin,
      signInWithGoogle,
      signOutUser,
      updateContent,
      replaceContent,
      uploadProfilePhoto,
      removeUploadedProfilePhoto,
      uploadResumePdf,
      removeUploadedResumePdf,
      initializeCloudDatabase,
      loadPortfolio,
      resetToFactoryDefaults,
    ]
  );

  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error('usePortfolio must be used inside a PortfolioProvider');
  }
  return ctx;
}
