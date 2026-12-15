import { useRef, useState, type ChangeEvent, type ComponentType } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Grid2x2,
  Layers,
  Loader2,
  RefreshCw,
  Send,
  Smartphone,
  Upload,
  User,
} from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import { FIREBASE_PROJECT_ID } from '../../firebase';
import { resolvePublicAssetUrl } from '../../utils/portfolioFilters';
import {
  computePortfolioStats,
  serializePortfolioContent,
  validateImportedPortfolioJson,
} from '../../utils/portfolioStore';
import {
  ADMIN_LIST_CARD_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

export type AdminSectionId =
  | 'overview'
  | 'jobs'
  | 'profile'
  | 'apps'
  | 'work'
  | 'experience'
  | 'skills'
  | 'domains'
  | 'settings';

interface AdminOverviewPanelProps {
  onNavigate: (section: AdminSectionId) => void;
  onExportJson: () => void;
  onOpenPortfolio: () => void;
  onNotify: (message: string) => void;
}

type IconType = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

export function AdminOverviewPanel({
  onNavigate,
  onExportJson,
  onOpenPortfolio,
  onNotify,
}: AdminOverviewPanelProps) {
  const {
    content,
    cloudAssets,
    resolvedProfilePhotoUrl,
    resolvedResumeFileName,
    uploadingAsset,
    cloudStatus,
    isSaving,
    lastSavedAt,
    replaceContent,
    uploadProfilePhoto,
    uploadResumePdf,
    initializeCloudDatabase,
    refreshFromCloud,
  } = usePortfolio();
  const [copiedJson, setCopiedJson] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const resumeInputRef = useRef<HTMLInputElement | null>(null);

  const stats = computePortfolioStats(content);
  const profilePhoto = resolvedProfilePhotoUrl;
  const featuredStudiesCount = content.caseStudies.filter((s) => s.featured).length;
  const currentRole = content.experience[0];
  const latestApp = content.liveApps[content.liveApps.length - 1];

  const handleQuickPhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setAssetError(null);
    const result = await uploadProfilePhoto(file);
    if (!result.ok) {
      setAssetError(result.error);
      return;
    }
    onNotify(`Updated live profile photo (${result.fileName}) on Firebase.`);
  };

  const handleQuickResumeUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setAssetError(null);
    const result = await uploadResumePdf(file);
    if (!result.ok) {
      setAssetError(result.error);
      return;
    }
    onNotify(`Updated live resume PDF (${result.fileName}) on Firebase.`);
  };

  const handleInitializeCloud = async () => {
    const ok = await initializeCloudDatabase();
    if (ok) {
      onNotify('Portfolio published to Firebase Cloud Firestore.');
    }
  };

  const handleRefreshCloud = async () => {
    setRefreshing(true);
    try {
      const ok = await refreshFromCloud();
      if (ok) {
        onNotify('Refreshed latest live portfolio data from Firebase.');
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializePortfolioContent(content));
      setCopiedJson(true);
      onNotify('Copied portfolio-content.json backup to clipboard.');
      window.setTimeout(() => setCopiedJson(false), 2500);
    } catch {
      onNotify('Could not copy automatically. Use Download JSON instead.');
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const result = validateImportedPortfolioJson(text);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      replaceContent(result.data);
      onNotify(`Imported "${file.name}" and synced changes to Firebase.`);
    } catch {
      setImportError('Could not read the selected file.');
    }
  };

  const formattedLastSaved = lastSavedAt
    ? new Date(lastSavedAt).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  const kpiItems: {
    label: string;
    value: number;
    caption: string;
    target: AdminSectionId;
  }[] = [
    {
      label: 'Live Apps',
      value: stats.liveApps,
      caption: 'Apple App Store',
      target: 'apps',
    },
    {
      label: 'Case Studies',
      value: stats.caseStudies,
      caption: `${featuredStudiesCount} featured`,
      target: 'work',
    },
    {
      label: 'App Domains',
      value: stats.domains,
      caption: 'Industry verticals',
      target: 'domains',
    },
    {
      label: 'Career Roles',
      value: stats.experience,
      caption: `${stats.education} degrees`,
      target: 'experience',
    },
    {
      label: 'Technical Skills',
      value: stats.totalSkills,
      caption: `${stats.skillGroups} groups`,
      target: 'skills',
    },
  ];

  const workspaceSections: {
    id: AdminSectionId;
    icon: IconType;
    title: string;
    count: string;
    preview: string;
    detail: string;
  }[] = [
    {
      id: 'jobs',
      icon: Send,
      title: 'Job Automation & HR Outreach',
      count: 'Live AI Search + Mailer',
      preview: 'Auto-match iOS & Flutter roles and draft executive HR emails',
      detail: 'Discover openings matched to your skills, customize outreach, and send with Resume PDF.',
    },
    {
      id: 'profile',
      icon: User,
      title: 'Profile, Hero & Resume',
      count: `${content.proofMetrics.length} metrics`,
      preview: `${content.profile.role} · ${content.profile.location}`,
      detail: 'Identity copy, social links, portrait URL, resume PDF path, and hero metrics.',
    },
    {
      id: 'apps',
      icon: Smartphone,
      title: 'App Store Listings',
      count: `${stats.liveApps} apps`,
      preview: latestApp ? `Latest: ${latestApp.name} (${latestApp.version})` : 'No apps listed yet',
      detail: 'Add App Store releases, edit versions or ratings, and control showcase order.',
    },
    {
      id: 'work',
      icon: Layers,
      title: 'Engineering Case Studies',
      count: `${stats.caseStudies} studies`,
      preview:
        content.caseStudies[0]?.title || 'Add architecture case studies and code highlights',
      detail: 'Architecture breakdowns, measurable impact, and Swift or Dart snippets.',
    },
    {
      id: 'experience',
      icon: Briefcase,
      title: 'Experience & Education',
      count: `${stats.experience} roles · ${stats.education} degrees`,
      preview: currentRole ? `${currentRole.role} · ${currentRole.company}` : 'No roles listed yet',
      detail: 'Career timeline, engineering highlights, degrees, and competency pillars.',
    },
    {
      id: 'skills',
      icon: Code2,
      title: 'Technical Skills Matrix',
      count: `${stats.skillGroups} groups · ${stats.totalSkills} skills`,
      preview: content.skillGroups
        .slice(0, 3)
        .map((g) => g.title)
        .join(', '),
      detail: 'Categorized iOS, Flutter, architecture, BLE/IoT, and release tooling matrix.',
    },
    {
      id: 'domains',
      icon: Grid2x2,
      title: 'Industry Domains',
      count: `${stats.domains} domains`,
      preview: 'Commerce, On-Demand, Social & Enterprise IoT clusters',
      detail: 'Curate mobile application categories and example product verticals.',
    },
  ];

  const isCloudLive = cloudStatus === 'synced';
  const isUninitialized = cloudStatus === 'uninitialized';

  return (
    <div className="space-y-8">
      {/* 1. Primary Focal Anchor: Portfolio Identity + Firebase Cloud Sync Command Card */}
      <section
        className={`${ADMIN_LIST_CARD_CLASS}`}
        aria-labelledby="cloud-sync-heading"
      >
        <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0 max-w-2xl">
            <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
              {profilePhoto ? (
                <img
                  src={profilePhoto}
                  alt={content.profile.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6 text-slate-400" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    isCloudLive
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : isUninitialized
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-[#0066CC] dark:text-sky-400'
                  }`}
                >
                  {isCloudLive ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isSaving
                      ? 'Syncing changes…'
                      : isCloudLive
                        ? 'Cloud Firestore Active'
                        : isUninitialized
                          ? 'Initial Cloud Publish Required'
                          : 'Connecting to Firebase'}
                  </span>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {FIREBASE_PROJECT_ID}
                </span>
                {formattedLastSaved && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      Updated {formattedLastSaved}
                    </span>
                  </>
                )}
              </div>

              <h2
                id="cloud-sync-heading"
                className="mt-1.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance"
              >
                {isUninitialized
                  ? 'Publish your portfolio to Firebase Firestore'
                  : `${content.profile.name} — Live Portfolio Workspace`}
              </h2>

              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {isUninitialized
                  ? 'Your Firebase database is provisioned and secured. Run a one-time publish to move all profile data, App Store apps, case studies, skills, and experience into Firestore so every edit goes live instantly.'
                  : 'All edits saved across any section write directly to Cloud Firestore and appear live for visitors across devices without touching code or redeploying.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isUninitialized ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleInitializeCloud}
                className={`${ADMIN_PRIMARY_BTN_CLASS} py-2.5`}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{isSaving ? 'Publishing…' : 'Publish Portfolio to Firebase'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={refreshing || isSaving}
                onClick={handleRefreshCloud}
                className={`${ADMIN_PRIMARY_BTN_CLASS} py-2.5`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshing ? 'Refreshing…' : 'Refresh from Cloud'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className={`${ADMIN_SECONDARY_BTN_CLASS} py-2.5 border-[#0066CC]/35 dark:border-sky-400/35 text-[#0066CC] dark:text-sky-400`}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Job Automation</span>
            </button>

            <button
              type="button"
              onClick={onOpenPortfolio}
              className={`${ADMIN_SECONDARY_BTN_CLASS} py-2.5`}
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Live Site</span>
            </button>
          </div>
        </div>

        {/* Unified Single-Elevation KPI Strip (No Floating Card Clutter) */}
        <div
          className="border-t border-slate-200/90 dark:border-slate-800/90 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800/80 bg-slate-50/55 dark:bg-[#0D121B]"
          data-testid="admin-stats-grid"
        >
          {kpiItems.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.target)}
              className={`group text-left px-5 py-4 hover:bg-white dark:hover:bg-[#141B28] transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
                idx === 4 ? 'col-span-2 sm:col-span-1' : ''
              } ${idx % 2 === 1 ? 'border-l border-slate-200/80 dark:border-slate-800/80 sm:border-l-0' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200 transition-colors">
                  {item.label}
                </span>
                <ArrowUpRight
                  className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-[#0066CC] dark:group-hover:text-sky-400 transition-colors shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 tabular-nums">
                {item.value}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {item.caption}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 2. Live App Store Visual Strip + Resume & Publishing Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section
          className={`${ADMIN_LIST_CARD_CLASS} lg:col-span-8 flex flex-col`}
          aria-labelledby="live-apps-strip-heading"
        >
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2
                id="live-apps-strip-heading"
                className="font-display text-base font-bold tracking-tight text-slate-950 dark:text-slate-50"
              >
                Live App Store Showcase
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {content.liveApps.length} published iOS releases currently visible on your portfolio
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0066CC] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Manage Apps</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {content.liveApps.length === 0 ? (
            <div className="p-6 flex-1 flex flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No App Store listings published yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('apps')}
                className={`${ADMIN_PRIMARY_BTN_CLASS} mt-3`}
              >
                Add First App
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/75 dark:divide-slate-800/75 flex-1">
              {content.liveApps.slice(0, 5).map((app) => {
                const iconUrl = resolvePublicAssetUrl(
                  import.meta.env.BASE_URL,
                  app.iconRelativePath
                );
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onNavigate('apps')}
                    className="w-full px-6 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors duration-150"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-[22%] overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700/80 shrink-0 flex items-center justify-center">
                        {iconUrl ? (
                          <img
                            src={iconUrl}
                            alt={app.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Smartphone className="w-4 h-4 text-slate-400" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950 dark:text-slate-50 truncate">
                          {app.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {app.category} · <span className="font-mono">{app.version}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {app.metricValue}
                      </span>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 dark:text-slate-500"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}

              {content.liveApps.length > 5 && (
                <button
                  type="button"
                  onClick={() => onNavigate('apps')}
                  className="w-full px-6 py-3 text-left text-xs font-medium text-[#0066CC] dark:text-sky-400 hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                >
                  View all {content.liveApps.length} App Store apps →
                </button>
              )}
            </div>
          )}
        </section>

        <section
          className={`${ADMIN_LIST_CARD_CLASS} lg:col-span-4 flex flex-col`}
          aria-labelledby="cloud-assets-heading"
        >
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800/80">
            <h2
              id="cloud-assets-heading"
              className="font-display text-base font-bold tracking-tight text-slate-950 dark:text-slate-50"
            >
              Published Assets &amp; Sync
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live links and database status
            </p>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            <dl className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Cloud Store</span>
                </dt>
                <dd className="font-medium text-slate-950 dark:text-slate-100 text-right">
                  {isCloudLive ? 'Firestore Synced' : isUninitialized ? 'Pending First Publish' : 'Loading'}
                </dd>
              </div>

              <div className="pt-3.5 border-t border-slate-200/75 dark:border-slate-800/75 flex items-start justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Resume PDF</span>
                </dt>
                <dd className="font-mono text-[11px] text-slate-900 dark:text-slate-100 text-right truncate max-w-[175px]">
                  {resolvedResumeFileName || 'Not linked'}
                </dd>
              </div>

              <div className="pt-3.5 border-t border-slate-200/75 dark:border-slate-800/75 flex items-start justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Profile Photo</span>
                </dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100 text-right truncate max-w-[175px]">
                  {cloudAssets.profilePhoto ? 'Cloud Upload' : 'Default Portrait'}
                </dd>
              </div>

              <div className="pt-3.5 border-t border-slate-200/75 dark:border-slate-800/75 flex items-start justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Competencies</span>
                </dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100 tabular-nums text-right">
                  {content.coreCompetencies.length} pillars
                </dd>
              </div>
            </dl>

            {assetError && (
              <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                {assetError}
              </p>
            )}

            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={uploadingAsset !== null}
                  onClick={() => photoInputRef.current?.click()}
                  className={`${ADMIN_SECONDARY_BTN_CLASS} w-full px-2.5`}
                >
                  {uploadingAsset === 'photo' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Upload Photo</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingAsset !== null}
                  onClick={() => resumeInputRef.current?.click()}
                  className={`${ADMIN_SECONDARY_BTN_CLASS} w-full px-2.5`}
                >
                  {uploadingAsset === 'resume' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Upload Resume</span>
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleQuickPhotoUpload}
                  className="sr-only"
                  aria-label="Quick upload profile photo"
                />
                <input
                  ref={resumeInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleQuickResumeUpload}
                  className="sr-only"
                  aria-label="Quick upload resume PDF"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="text-xs font-semibold text-[#0066CC] dark:text-sky-400 hover:underline"
                >
                  Edit Profile &amp; Resume
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Admin Access
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 3. Structured Portfolio Workspace Directory */}
      <section aria-labelledby="manage-sections-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
          <h2
            id="manage-sections-heading"
            className="font-display text-lg font-bold tracking-tight text-slate-950 dark:text-slate-50"
          >
            Content Modules
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select any module to edit and sync live
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaceSections.map((section) => {
            const Icon = section.icon;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onNavigate(section.id)}
                className="group text-left rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 hover:border-[#0066CC]/50 dark:hover:border-sky-400/50 p-5 flex flex-col justify-between gap-4 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 group-hover:bg-[#0066CC]/10 dark:group-hover:bg-sky-500/15 group-hover:text-[#0066CC] dark:group-hover:text-sky-400 flex items-center justify-center transition-colors">
                      <Icon className="w-4 h-4" aria-hidden={true} />
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {section.count}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-base font-bold text-slate-950 dark:text-slate-50">
                    {section.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {section.preview}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {section.detail}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-[#0066CC] dark:text-sky-400">
                  <span>Open editor</span>
                  <ChevronRight
                    className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Quiet Data Portability & JSON Backup Strip */}
      <section
        className="rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 px-6 py-5"
        aria-labelledby="backup-portability-heading"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-xl">
            <h2
              id="backup-portability-heading"
              className="font-display text-sm font-bold text-slate-950 dark:text-slate-50"
            >
              JSON Backup &amp; Portability
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Export a snapshot of your entire portfolio for offline backups or GitHub fallback
              archives, or restore from a saved{' '}
              <code className="font-mono text-slate-700 dark:text-slate-300">
                portfolio-content.json
              </code>{' '}
              file.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" onClick={onExportJson} className={ADMIN_SECONDARY_BTN_CLASS}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download JSON</span>
            </button>

            <button type="button" onClick={handleCopyJson} className={ADMIN_SECONDARY_BTN_CLASS}>
              {copiedJson ? (
                <>
                  <Check
                    className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400"
                    aria-hidden="true"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import JSON</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
              aria-label="Import portfolio-content.json file"
            />
          </div>
        </div>

        {importError && (
          <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
            {importError}
          </p>
        )}
      </section>
    </div>
  );
}
