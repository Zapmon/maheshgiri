import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAILS,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  AppDomain,
  CaseStudy,
  EducationItem,
  ExperienceItem,
  LiveAppItem,
  ProfileInfo,
  ProofMetric,
  SkillGroup,
} from '../data/profile';
import {
  normalizePortfolioContent,
  type PortfolioContent,
} from './portfolioStore';
import {
  clampString,
  sanitizeAppPayload,
  sanitizeCaseStudyPayload,
  sanitizeDomainPayload,
  sanitizeEducationPayload,
  sanitizeExperiencePayload,
  sanitizeFirestoreId,
  sanitizeProfilePayload,
  sanitizeSkillGroupPayload,
} from './portfolioSanitizers';

export interface FirestorePortfolioSnapshot {
  initialized: boolean;
  content: PortfolioContent | null;
  existingIds: {
    profile: boolean;
    liveApps: Set<string>;
    caseStudies: Set<string>;
    domains: Set<string>;
    experience: Set<string>;
    education: Set<string>;
    skillGroups: Set<string>;
  };
}

export interface AdminRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin';
  addedBy: string;
}

export type PortfolioAssetId = 'profilePhoto' | 'resumePdf';

export interface PortfolioCloudAsset {
  id: PortfolioAssetId;
  kind: 'image' | 'resume';
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  updatedAt?: string;
}

export interface PortfolioCloudAssets {
  profilePhoto: PortfolioCloudAsset | null;
  resumePdf: PortfolioCloudAsset | null;
}

const COLLECTIONS = {
  profileDoc: ['portfolio', 'profile'] as const,
  apps: 'portfolioApps',
  caseStudies: 'portfolioCaseStudies',
  domains: 'portfolioDomains',
  experience: 'portfolioExperience',
  education: 'portfolioEducation',
  skillGroups: 'portfolioSkillGroups',
  admins: 'admins',
  assets: 'portfolioAssets',
} as const;

function sortByOrder<T extends { order?: number }>(docs: T[]): T[] {
  return [...docs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function mapDocsWithOrder(docs: DocumentData[]): Record<string, unknown>[] {
  return sortByOrder(docs as Array<Record<string, unknown> & { order?: number }>);
}

export async function checkIsAdminUser(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (!uid || !emailVerified) {
    return false;
  }
  const normalizedEmail = (email ?? '').trim().toLowerCase();
  if ((BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(normalizedEmail)) {
    return true;
  }
  const path = `${COLLECTIONS.admins}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.admins, uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPortfolioFromFirestore(
  fallback: PortfolioContent
): Promise<FirestorePortfolioSnapshot> {
  const profilePath = `${COLLECTIONS.profileDoc[0]}/${COLLECTIONS.profileDoc[1]}`;

  try {
    const profileSnap = await getDoc(doc(db, COLLECTIONS.profileDoc[0], COLLECTIONS.profileDoc[1]));
    if (!profileSnap.exists()) {
      return {
        initialized: false,
        content: null,
        existingIds: {
          profile: false,
          liveApps: new Set(),
          caseStudies: new Set(),
          domains: new Set(),
          experience: new Set(),
          education: new Set(),
          skillGroups: new Set(),
        },
      };
    }

    const [appsSnap, studiesSnap, domainsSnap, expSnap, eduSnap, skillsSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.apps), where('published', '==', true), limit(50))),
      getDocs(query(collection(db, COLLECTIONS.caseStudies), where('published', '==', true), limit(50))),
      getDocs(query(collection(db, COLLECTIONS.domains), where('published', '==', true), limit(50))),
      getDocs(query(collection(db, COLLECTIONS.experience), where('published', '==', true), limit(50))),
      getDocs(query(collection(db, COLLECTIONS.education), where('published', '==', true), limit(50))),
      getDocs(query(collection(db, COLLECTIONS.skillGroups), where('published', '==', true), limit(50))),
    ]);

    const profileData = profileSnap.data();
    const profile: ProfileInfo = {
      name: String(profileData.name ?? fallback.profile.name),
      role: String(profileData.role ?? fallback.profile.role),
      headline: String(profileData.headline ?? fallback.profile.headline),
      subheadline: String(profileData.subheadline ?? fallback.profile.subheadline),
      summary: String(profileData.summary ?? fallback.profile.summary),
      location: String(profileData.location ?? fallback.profile.location),
      email: String(profileData.contactEmail ?? fallback.profile.email),
      linkedinUrl: String(profileData.linkedinUrl ?? fallback.profile.linkedinUrl),
      linkedinLabel: String(profileData.linkedinLabel ?? fallback.profile.linkedinLabel),
      githubUrl: String(profileData.githubUrl ?? fallback.profile.githubUrl),
      githubLabel: String(profileData.githubLabel ?? fallback.profile.githubLabel),
      profilePhotoUrl: String(profileData.profilePhotoUrl ?? fallback.profile.profilePhotoUrl),
      ogImageRelativePath: String(
        profileData.ogImageRelativePath ?? fallback.profile.ogImageRelativePath
      ),
      resumeRelativePath: String(
        profileData.resumeRelativePath ?? fallback.profile.resumeRelativePath
      ),
      resumeFileName: String(profileData.resumeFileName ?? fallback.profile.resumeFileName),
    };

    const updatedAtRaw = profileData.updatedAt;
    const updatedAt =
      updatedAtRaw && typeof updatedAtRaw.toDate === 'function'
        ? updatedAtRaw.toDate().toISOString()
        : undefined;

    const assembled = normalizePortfolioContent(
      {
        profile,
        proofMetrics: Array.isArray(profileData.proofMetrics)
          ? (profileData.proofMetrics as ProofMetric[])
          : fallback.proofMetrics,
        coreCompetencies: Array.isArray(profileData.coreCompetencies)
          ? (profileData.coreCompetencies as string[])
          : fallback.coreCompetencies,
        liveApps: mapDocsWithOrder(appsSnap.docs.map((d) => d.data())) as unknown as LiveAppItem[],
        caseStudies: mapDocsWithOrder(
          studiesSnap.docs.map((d) => d.data())
        ) as unknown as CaseStudy[],
        domains: mapDocsWithOrder(domainsSnap.docs.map((d) => d.data())) as unknown as AppDomain[],
        experience: mapDocsWithOrder(
          expSnap.docs.map((d) => d.data())
        ) as unknown as ExperienceItem[],
        education: mapDocsWithOrder(
          eduSnap.docs.map((d) => d.data())
        ) as unknown as EducationItem[],
        skillGroups: mapDocsWithOrder(
          skillsSnap.docs.map((d) => d.data())
        ) as unknown as SkillGroup[],
        updatedAt,
      },
      fallback
    );

    return {
      initialized: true,
      content: assembled,
      existingIds: {
        profile: true,
        liveApps: new Set(appsSnap.docs.map((d) => d.id)),
        caseStudies: new Set(studiesSnap.docs.map((d) => d.id)),
        domains: new Set(domainsSnap.docs.map((d) => d.id)),
        experience: new Set(expSnap.docs.map((d) => d.id)),
        education: new Set(eduSnap.docs.map((d) => d.id)),
        skillGroups: new Set(skillsSnap.docs.map((d) => d.id)),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

async function syncCollectionDiff<T extends { id: string }>(
  collectionName: string,
  prevItems: T[],
  nextItems: T[],
  existingIds: Set<string>,
  uid: string,
  buildPayload: (item: T, order: number) => Record<string, unknown> & { id: string }
): Promise<Set<string>> {
  const prevById = new Map<string, { json: string }>();
  prevItems.forEach((item, idx) => {
    const sanitized = buildPayload(item, idx);
    prevById.set(sanitized.id, { json: JSON.stringify(sanitized) });
  });

  const nextPayloads = nextItems.map((item, idx) => buildPayload(item, idx));
  const nextIds = new Set(nextPayloads.map((item) => item.id));

  const batch = writeBatch(db);
  let opCount = 0;

  // Delete removed items
  for (const oldId of existingIds) {
    if (!nextIds.has(oldId)) {
      batch.delete(doc(db, collectionName, oldId));
      opCount += 1;
    }
  }

  // Create or update changed items
  for (const payload of nextPayloads) {
    const serialized = JSON.stringify(payload);
    const prevEntry = prevById.get(payload.id);
    const existsInCloud = existingIds.has(payload.id);

    if (!existsInCloud) {
      batch.set(doc(db, collectionName, payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      opCount += 1;
    } else if (!prevEntry || prevEntry.json !== serialized) {
      const { id: _immutableId, ...mutableFields } = payload;
      void _immutableId;
      batch.update(doc(db, collectionName, payload.id), {
        ...mutableFields,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      opCount += 1;
    }
  }

  if (opCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, collectionName);
    }
  }

  return nextIds;
}

export async function savePortfolioChangesToFirestore(
  prev: PortfolioContent | null,
  next: PortfolioContent,
  existingIds: FirestorePortfolioSnapshot['existingIds'],
  uid: string
): Promise<FirestorePortfolioSnapshot['existingIds']> {
  const nextIds: FirestorePortfolioSnapshot['existingIds'] = {
    profile: existingIds.profile,
    liveApps: new Set(existingIds.liveApps),
    caseStudies: new Set(existingIds.caseStudies),
    domains: new Set(existingIds.domains),
    experience: new Set(existingIds.experience),
    education: new Set(existingIds.education),
    skillGroups: new Set(existingIds.skillGroups),
  };

  // 1. Profile + Metrics + Core Competencies singleton
  const prevProfilePayload = prev
    ? sanitizeProfilePayload(prev.profile, prev.proofMetrics, prev.coreCompetencies)
    : null;
  const nextProfilePayload = sanitizeProfilePayload(
    next.profile,
    next.proofMetrics,
    next.coreCompetencies
  );

  const profileChanged =
    !existingIds.profile ||
    !prevProfilePayload ||
    JSON.stringify(prevProfilePayload) !== JSON.stringify(nextProfilePayload);

  if (profileChanged) {
    const profileRef = doc(db, COLLECTIONS.profileDoc[0], COLLECTIONS.profileDoc[1]);
    const profilePath = `${COLLECTIONS.profileDoc[0]}/${COLLECTIONS.profileDoc[1]}`;
    try {
      if (!existingIds.profile) {
        await setDoc(profileRef, {
          ...nextProfilePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
        nextIds.profile = true;
      } else {
        await updateDoc(profileRef, {
          ...nextProfilePayload,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        existingIds.profile ? OperationType.UPDATE : OperationType.CREATE,
        profilePath
      );
    }
  }

  // 2. Diff-sync each collection (only writes docs that actually changed)
  nextIds.liveApps = await syncCollectionDiff(
    COLLECTIONS.apps,
    prev?.liveApps ?? [],
    next.liveApps,
    existingIds.liveApps,
    uid,
    sanitizeAppPayload
  );

  nextIds.caseStudies = await syncCollectionDiff(
    COLLECTIONS.caseStudies,
    prev?.caseStudies ?? [],
    next.caseStudies,
    existingIds.caseStudies,
    uid,
    sanitizeCaseStudyPayload
  );

  nextIds.domains = await syncCollectionDiff(
    COLLECTIONS.domains,
    prev?.domains ?? [],
    next.domains,
    existingIds.domains,
    uid,
    sanitizeDomainPayload
  );

  nextIds.experience = await syncCollectionDiff(
    COLLECTIONS.experience,
    prev?.experience ?? [],
    next.experience,
    existingIds.experience,
    uid,
    sanitizeExperiencePayload
  );

  nextIds.education = await syncCollectionDiff(
    COLLECTIONS.education,
    prev?.education ?? [],
    next.education,
    existingIds.education,
    uid,
    sanitizeEducationPayload
  );

  nextIds.skillGroups = await syncCollectionDiff(
    COLLECTIONS.skillGroups,
    prev?.skillGroups ?? [],
    next.skillGroups,
    existingIds.skillGroups,
    uid,
    sanitizeSkillGroupPayload
  );

  return nextIds;
}

export async function listAdminUsers(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.admins), where('role', '==', 'admin'), limit(50))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        email: String(data.email ?? ''),
        displayName: String(data.displayName ?? ''),
        role: 'admin',
        addedBy: String(data.addedBy ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.admins);
  }
}

export async function addAdminUser(
  targetUid: string,
  email: string,
  displayName: string,
  addedByUid: string
): Promise<void> {
  const safeUid = sanitizeFirestoreId(targetUid, 'admin');
  const ref = doc(db, COLLECTIONS.admins, safeUid);
  const path = `${COLLECTIONS.admins}/${safeUid}`;
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        email: clampString(email, 160),
        displayName: clampString(displayName, 120),
        role: 'admin',
        updatedAt: serverTimestamp(),
        addedBy: addedByUid,
      });
    } else {
      await setDoc(ref, {
        uid: safeUid,
        email: clampString(email, 160),
        displayName: clampString(displayName, 120),
        role: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        addedBy: addedByUid,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAdminUser(targetUid: string): Promise<void> {
  const safeUid = sanitizeFirestoreId(targetUid, 'admin');
  const path = `${COLLECTIONS.admins}/${safeUid}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.admins, safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function parseAssetSnapshot(
  id: PortfolioAssetId,
  data: DocumentData | undefined
): PortfolioCloudAsset | null {
  if (!data || typeof data.dataUrl !== 'string' || !data.dataUrl.startsWith('data:')) {
    return null;
  }
  const updatedAtRaw = data.updatedAt;
  const updatedAt =
    updatedAtRaw && typeof updatedAtRaw.toDate === 'function'
      ? updatedAtRaw.toDate().toISOString()
      : undefined;

  return {
    id,
    kind: id === 'profilePhoto' ? 'image' : 'resume',
    fileName: String(data.fileName ?? (id === 'profilePhoto' ? 'profile.jpg' : 'resume.pdf')),
    mimeType: String(data.mimeType ?? (id === 'profilePhoto' ? 'image/jpeg' : 'application/pdf')),
    dataUrl: data.dataUrl,
    sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
    updatedAt,
  };
}

export async function fetchPortfolioAssetsFromFirestore(): Promise<PortfolioCloudAssets> {
  const path = COLLECTIONS.assets;
  try {
    const [photoSnap, resumeSnap] = await Promise.all([
      getDoc(doc(db, COLLECTIONS.assets, 'profilePhoto')),
      getDoc(doc(db, COLLECTIONS.assets, 'resumePdf')),
    ]);

    return {
      profilePhoto: photoSnap.exists()
        ? parseAssetSnapshot('profilePhoto', photoSnap.data())
        : null,
      resumePdf: resumeSnap.exists()
        ? parseAssetSnapshot('resumePdf', resumeSnap.data())
        : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePortfolioAssetToFirestore(
  assetId: PortfolioAssetId,
  asset: {
    fileName: string;
    mimeType: string;
    dataUrl: string;
    sizeBytes: number;
  },
  uid: string
): Promise<PortfolioCloudAsset> {
  const kind = assetId === 'profilePhoto' ? 'image' : 'resume';
  const ref = doc(db, COLLECTIONS.assets, assetId);
  const path = `${COLLECTIONS.assets}/${assetId}`;
  const cleanFileName = clampString(asset.fileName, 160) || (kind === 'image' ? 'profile.jpg' : 'resume.pdf');
  const clampedSize = Math.max(1, Math.min(700_000, Math.round(asset.sizeBytes)));

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        kind,
        published: true,
        fileName: cleanFileName,
        mimeType: asset.mimeType,
        dataUrl: asset.dataUrl,
        sizeBytes: clampedSize,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    } else {
      await setDoc(ref, {
        id: assetId,
        kind,
        published: true,
        fileName: cleanFileName,
        mimeType: asset.mimeType,
        dataUrl: asset.dataUrl,
        sizeBytes: clampedSize,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    return {
      id: assetId,
      kind,
      fileName: cleanFileName,
      mimeType: asset.mimeType,
      dataUrl: asset.dataUrl,
      sizeBytes: clampedSize,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePortfolioAssetFromFirestore(
  assetId: PortfolioAssetId
): Promise<void> {
  const path = `${COLLECTIONS.assets}/${assetId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.assets, assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
