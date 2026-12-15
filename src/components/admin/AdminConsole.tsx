import { useEffect, useState, type ComponentType } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Check,
  Cloud,
  CloudUpload,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Grid2x2,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { ThemePreference } from '../../utils/theme';
import { serializePortfolioContent } from '../../utils/portfolioStore';
import { AdminOverviewPanel, type AdminSectionId } from './AdminOverviewPanel';
import { AdminJobsPanel } from './AdminJobsPanel';
import { AdminProfilePanel } from './AdminProfilePanel';
import { AdminAppsPanel } from './AdminAppsPanel';
import { AdminWorkPanel } from './AdminWorkPanel';
import { AdminExperiencePanel } from './AdminExperiencePanel';
import { AdminSkillsPanel } from './AdminSkillsPanel';
import { AdminDomainsPanel } from './AdminDomainsPanel';
import { AdminSettingsPanel } from './AdminSettingsPanel';
import {
  ADMIN_CARD_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

interface AdminConsoleProps {
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  onExitAdmin: () => void;
}

type IconType = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const NAV_ITEMS: { id: AdminSectionId; label: string; shortLabel: string; icon: IconType }[] = [
  { id: 'overview', label: 'Overview & Cloud Sync', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'jobs', label: 'Job Automation', shortLabel: 'Jobs', icon: Send },
  { id: 'profile', label: 'Profile & Hero', shortLabel: 'Profile', icon: User },
  { id: 'apps', label: 'App Store Apps', shortLabel: 'Apps', icon: Smartphone },
  { id: 'work', label: 'Case Studies', shortLabel: 'Work', icon: Layers },
  { id: 'experience', label: 'Experience & Edu', shortLabel: 'Experience', icon: Briefcase },
  { id: 'skills', label: 'Technical Skills', shortLabel: 'Skills', icon: Code2 },
  { id: 'domains', label: 'App Domains', shortLabel: 'Domains', icon: Grid2x2 },
  { id: 'settings', label: 'Account & Access', shortLabel: 'Settings', icon: Settings },
];

export function AdminConsole({ theme, onChangeTheme, onExitAdmin }: AdminConsoleProps) {
  const {
    content,
    cloudStatus,
    isSaving,
    syncError,
    clearSyncError,
    authReady,
    user,
    isAdmin,
    checkingAdmin,
    signInWithGoogle,
    signOutUser,
    initializeCloudDatabase,
  } = usePortfolio();

  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveSection('overview');
  };

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExportJson = () => {
    const serialized = serializePortfolioContent(content);
    const blob = new Blob([serialized], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'portfolio-content.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNotice('Downloaded portfolio-content.json backup.');
  };

  const handleQuickInit = async () => {
    const ok = await initializeCloudDatabase();
    if (ok) {
      setNotice('Portfolio published to Firebase Cloud Firestore. All changes now sync live.');
    }
  };

  // Loading auth state
  if (!authReady || checkingAdmin) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-[#090C11] text-slate-950 dark:text-slate-100">
        <header className="h-16 border-b border-slate-200/80 dark:border-slate-800/80 px-5 sm:px-8 flex items-center justify-between gap-3">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
            {content.profile.name} · Portfolio Admin
          </span>
          <button type="button" onClick={onExitAdmin} className={ADMIN_SECONDARY_BTN_CLASS}>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Back to Portfolio</span>
            <span className="sm:hidden">Portfolio</span>
          </button>
        </header>
        <main className="flex-1 flex items-center justify-center p-5">
          <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-[#0066CC] dark:text-sky-400" aria-hidden="true" />
            <span>Verifying Firebase session…</span>
          </div>
        </main>
      </div>
    );
  }

  // Signed out: Firebase Google Sign-In Gate
  if (!user) {
    return (
      <div
        className="min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-[#090C11] text-slate-950 dark:text-slate-100"
        data-testid="admin-signin-gate"
      >
        <header className="h-16 border-b border-slate-200/80 dark:border-slate-800/80 px-5 sm:px-8 flex items-center justify-between gap-3">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
            {content.profile.name} · Portfolio Admin
          </span>
          <button type="button" onClick={onExitAdmin} className={ADMIN_SECONDARY_BTN_CLASS}>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Back to Portfolio</span>
            <span className="sm:hidden">Portfolio</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-5">
          <div className={`${ADMIN_CARD_CLASS} w-full max-w-md`}>
            <div className="w-11 h-11 rounded-xl bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>

            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              Sign in to Portfolio Admin
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Authenticate with your authorized Google account to manage apps, case studies,
              experience, and skills—changes publish live to Firebase Cloud Firestore immediately.
            </p>

            {syncError && (
              <div
                role="alert"
                className="mt-5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 p-3.5 text-xs leading-relaxed text-rose-800 dark:text-rose-300"
              >
                {syncError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className={`${ADMIN_PRIMARY_BTN_CLASS} mt-6 w-full py-2.5 text-sm disabled:opacity-60`}
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Signing in with Google…</span>
                </>
              ) : (
                <>
                  <Cloud className="w-4 h-4" aria-hidden="true" />
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            <p className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Protected by Firebase Authentication and Cloud Firestore security rules. Only
              verified admin accounts can modify live portfolio records.
            </p>
          </div>
        </main>
      </div>
    );
  }

  // Signed in, but NOT an authorized admin
  if (!isAdmin) {
    return (
      <div
        className="min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-[#090C11] text-slate-950 dark:text-slate-100"
        data-testid="admin-unauthorized"
      >
        <header className="h-16 border-b border-slate-200/80 dark:border-slate-800/80 px-5 sm:px-8 flex items-center justify-between gap-3">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
            {content.profile.name} · Portfolio Admin
          </span>
          <button type="button" onClick={onExitAdmin} className={ADMIN_SECONDARY_BTN_CLASS}>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Back to Portfolio</span>
            <span className="sm:hidden">Portfolio</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-5">
          <div className={`${ADMIN_CARD_CLASS} w-full max-w-md`}>
            <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-400 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>

            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              Admin Access Required
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Signed in as{' '}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {user.email || 'Unknown account'}
              </span>
              . This Google account is not on the portfolio admin allowlist.
            </p>

            <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Your Firebase User ID
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                  {user.uid}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  {copiedUid ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy UID</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={handleSignOut} className={ADMIN_PRIMARY_BTN_CLASS}>
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out &amp; Switch Account</span>
              </button>
              <button type="button" onClick={onExitAdmin} className={ADMIN_SECONDARY_BTN_CLASS}>
                <span>Return to Portfolio</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50 truncate">
            {content.profile.name}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Firebase Portfolio CMS
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close admin sidebar"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Admin sections" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                setMobileNavOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
        <div className="px-2 py-1 min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {user.displayName || 'Admin'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {user.email}
          </p>
        </div>

        <button
          type="button"
          onClick={onExitAdmin}
          className={`${ADMIN_SECONDARY_BTN_CLASS} w-full justify-start`}
        >
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          <span>View Live Portfolio</span>
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex bg-[#F8F9FB] dark:bg-[#090C11] text-slate-950 dark:text-slate-100"
      data-testid="admin-workspace"
    >
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E131B] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-white dark:bg-[#0E131B] border-r border-slate-200 dark:border-slate-800 h-full">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/92 dark:bg-[#0E131B]/92 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                Portfolio Admin
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                /
              </span>
              <h1 className="font-display font-bold text-slate-950 dark:text-slate-50 truncate">
                <span className="sm:hidden">{currentNav.shortLabel}</span>
                <span className="hidden sm:inline">{currentNav.label}</span>
              </h1>
              {isSaving ? (
                <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-sky-400 whitespace-nowrap">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>Saving to Firebase…</span>
                </span>
              ) : cloudStatus === 'synced' ? (
                <span className="hidden md:inline text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  · Live on Firebase
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button type="button" onClick={onExitAdmin} className={ADMIN_SECONDARY_BTN_CLASS}>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">View Portfolio</span>
              <span className="sm:hidden">Live</span>
            </button>
            {cloudStatus === 'uninitialized' ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleQuickInit}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Publish to Firebase</span>
                <span className="sm:hidden">Publish</span>
              </button>
            ) : (
              <button type="button" onClick={handleExportJson} className={ADMIN_SECONDARY_BTN_CLASS}>
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Backup JSON</span>
                <span className="sm:hidden">Backup</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 max-w-[1080px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {syncError && (
            <div
              role="alert"
              className="mb-6 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium text-rose-800 dark:text-rose-200"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
                <span>{syncError}</span>
              </span>
              <button
                type="button"
                onClick={clearSyncError}
                aria-label="Dismiss error"
                className="text-rose-500 hover:text-rose-800 dark:hover:text-rose-200"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="mb-6 rounded-xl bg-white dark:bg-[#121823] border border-[#0066CC]/35 dark:border-sky-400/35 px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              <span className="inline-flex items-center gap-2">
                <Check className="w-4 h-4 text-[#0066CC] dark:text-sky-400 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <AdminOverviewPanel
              onNavigate={setActiveSection}
              onExportJson={handleExportJson}
              onOpenPortfolio={onExitAdmin}
              onNotify={setNotice}
            />
          )}
          {activeSection === 'jobs' && <AdminJobsPanel onNotify={setNotice} />}
          {activeSection === 'profile' && <AdminProfilePanel onNotify={setNotice} />}
          {activeSection === 'apps' && <AdminAppsPanel onNotify={setNotice} />}
          {activeSection === 'work' && <AdminWorkPanel onNotify={setNotice} />}
          {activeSection === 'experience' && <AdminExperiencePanel onNotify={setNotice} />}
          {activeSection === 'skills' && <AdminSkillsPanel onNotify={setNotice} />}
          {activeSection === 'domains' && <AdminDomainsPanel onNotify={setNotice} />}
          {activeSection === 'settings' && (
            <AdminSettingsPanel
              theme={theme}
              onChangeTheme={onChangeTheme}
              onNotify={setNotice}
            />
          )}
        </main>
      </div>
    </div>
  );
}
