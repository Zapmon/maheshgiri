import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { PROFILE, type CaseStudy } from './data/profile';
import { resolvePublicAssetUrl } from './utils/portfolioFilters';
import { resolveInitialTheme, THEME_STORAGE_KEY, type ThemeMode } from './utils/theme';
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

function getInitialBrowserTheme(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'light';
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return resolveInitialTheme(stored, prefersDark);
  } catch {
    return 'light';
  }
}

export default function App() {
  const [selectedStudy, setSelectedStudy] = useState<CaseStudy | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(getInitialBrowserTheme);
  const resumeHref = resolvePublicAssetUrl(import.meta.env.BASE_URL, PROFILE.resumeRelativePath);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const ogImageUrl = new URL(
      resolvePublicAssetUrl(import.meta.env.BASE_URL, PROFILE.ogImageRelativePath),
      window.location.href
    ).toString();

    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    const setMeta = (selector: string, attr: 'property' | 'name', key: string, content: string) => {
      let tag = document.querySelector<HTMLMetaElement>(selector);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:image"]', 'property', 'og:image', ogImageUrl);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', ogImageUrl);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-[#090C11] text-[#0F172A] dark:text-slate-100 transition-colors duration-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-slate-950 focus:text-white dark:focus:bg-sky-500 dark:focus:text-slate-950 focus:rounded-lg text-sm font-medium"
        >
          Skip to main content
        </a>

        <TopNav resumeHref={resumeHref} theme={theme} onChangeTheme={setTheme} />

        <main id="main-content" className="flex-1">
          <HeroSection resumeHref={resumeHref} theme={theme} onChangeTheme={setTheme} />
          <AppStoreShowcaseSection />
          <WorkSection onSelectStudy={setSelectedStudy} />
          <DomainsSection />
          <ExperienceSection />
          <SkillsSection />
          <ContactSection resumeHref={resumeHref} />
        </main>

        <Footer resumeHref={resumeHref} theme={theme} onChangeTheme={setTheme} />

        <CaseStudyModal study={selectedStudy} onClose={() => setSelectedStudy(null)} />
      </div>
    </MotionConfig>
  );
}
