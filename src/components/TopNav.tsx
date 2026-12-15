import { useState } from 'react';
import { ArrowDownToLine, Menu, X } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import type { ThemePreference } from '../utils/theme';
import { ThemeToggle } from './ThemeToggle';

interface TopNavProps {
  resumeHref: string;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
}

const NAV_LINKS = [
  { label: 'Apps', href: '#apps' },
  { label: 'Work', href: '#work' },
  { label: 'Domains', href: '#domains' },
  { label: 'Experience', href: '#experience' },
  { label: 'Contact', href: '#contact' },
];

export function TopNav({ resumeHref, theme, onChangeTheme }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    content: { profile },
    resolvedResumeFileName,
  } = usePortfolio();

  return (
    <header className="sticky top-0 z-40 bg-[#F8F9FB]/92 dark:bg-[#090C11]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-slate-950 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 rounded-sm"
        >
          {profile.name}
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="py-1 whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white transition-colors duration-150 relative after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-px after:bg-slate-950 dark:after:bg-sky-400 after:scale-x-0 hover:after:scale-x-100 after:origin-left after:transition-transform after:duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 rounded-sm"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <a
            href={resumeHref}
            download={resolvedResumeFileName}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-950 dark:bg-[#0071E3] hover:bg-[#0066CC] dark:hover:bg-[#1E88F5] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Resume</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121823] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131B] px-5 py-4"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="py-3 px-2 text-base font-medium text-slate-800 dark:text-slate-200 hover:text-[#0066CC] dark:hover:text-sky-400 rounded-md transition-colors"
              >
                {link.label}
              </a>
            ))}
            <div className="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Appearance
              </span>
              <ThemeToggle theme={theme} onChange={onChangeTheme} compact />
            </div>
            <a
              href={resumeHref}
              download={resolvedResumeFileName}
              onClick={() => setMobileOpen(false)}
              className="mt-3 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-slate-950 dark:bg-[#0071E3] hover:bg-[#0066CC] dark:hover:bg-[#1E88F5] rounded-lg transition-colors"
            >
              <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
              <span>Download Resume PDF</span>
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
