import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { CaseStudy } from './data/profile';
import { PortfolioProvider, usePortfolio } from './context/PortfolioContext';
import {
  parseThemePreference,
  resolveEffectiveTheme,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from './utils/theme';
import { TopNav } from './components/TopNav';
import { HeroSection } from './components/HeroSection';
import { AppStoreShowcaseSection } from './components/AppStoreShowcaseSection';
import { WorkSection } from './components/WorkSection';
import { DomainsSection } from './components/DomainsSection';
import { ExperienceSection } from './components/ExperienceSection';
import { SkillsSection } from './components/SkillsSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { CaseStudyModal } from './components/CaseStudyModal';
import { AdminConsole } from './components/admin/AdminConsole';
import { ErrorBoundary } from './components/ErrorBoundary';

function getInitialThemePreference(): ThemePreference {
  if (typeof window === 'undefined') {
    return 'system';
  }
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function isAdminRouteActive(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  if (window.location.hash.toLowerCase() === '#admin') {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('admin') === '1';
}

function PortfolioAppShell() {
  const { resolvedResumeHref } = usePortfolio();
  const [selectedStudy, setSelectedStudy] = useState<CaseStudy | null>(null);
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(isAdminRouteActive);
  const [themePreference, setThemePreference] = useState<ThemePreference>(
    getInitialThemePreference
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const resumeHref = resolvedResumeHref;

  const effectiveTheme = resolveEffectiveTheme(themePreference, systemPrefersDark);

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminOpen(isAdminRouteActive());
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setIsAdminOpen((prev) => {
          const next = !prev;
          window.history.replaceState(null, '', next ? '#admin' : window.location.pathname);
          return next;
        });
      }
    };

    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };

    setSystemPrefersDark(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', effectiveTheme === 'dark');
  }, [effectiveTheme]);

  const handleChangeTheme = (nextPreference: ThemePreference) => {
    setThemePreference(nextPreference);
    try {
      if (nextPreference === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextPreference);
      }
    } catch {
      // Ignore storage quota or private browsing errors
    }
  };

  const exitAdmin = () => {
    setIsAdminOpen(false);
    const cleanPath = window.location.pathname;
    window.history.replaceState(null, '', cleanPath);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (isAdminOpen) {
    return (
      <AdminConsole
        theme={themePreference}
        onChangeTheme={handleChangeTheme}
        onExitAdmin={exitAdmin}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-[#090C11] text-[#0F172A] dark:text-slate-100 transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-slate-950 focus:text-white dark:focus:bg-sky-500 dark:focus:text-slate-950 focus:rounded-lg text-sm font-medium"
      >
        Skip to main content
      </a>

      <TopNav
        resumeHref={resumeHref}
        theme={themePreference}
        onChangeTheme={handleChangeTheme}
      />

      <main id="main-content" className="flex-1">
        <HeroSection
          resumeHref={resumeHref}
          theme={themePreference}
          onChangeTheme={handleChangeTheme}
        />
        <AppStoreShowcaseSection />
        <WorkSection onSelectStudy={setSelectedStudy} />
        <DomainsSection />
        <ExperienceSection />
        <SkillsSection />
        <ContactSection resumeHref={resumeHref} />
      </main>

      <Footer
        resumeHref={resumeHref}
        theme={themePreference}
        onChangeTheme={handleChangeTheme}
      />

      <CaseStudyModal study={selectedStudy} onClose={() => setSelectedStudy(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <PortfolioProvider>
          <PortfolioAppShell />
        </PortfolioProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
