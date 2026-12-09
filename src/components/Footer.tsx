import { PROFILE } from '../data/profile';
import type { ThemePreference } from '../utils/theme';
import { ThemeToggle } from './ThemeToggle';

interface FooterProps {
  resumeHref: string;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
}

export function Footer({ resumeHref, theme, onChangeTheme }: FooterProps) {
  return (
    <footer className="border-t border-slate-200/90 dark:border-slate-800/90 bg-[#F8F9FB] dark:bg-[#090C11] py-10 transition-colors duration-200">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
            {PROFILE.name}
          </span>
          <span aria-hidden="true">·</span>
          <span>Senior iOS &amp; Flutter Developer</span>
          <span aria-hidden="true">·</span>
          <span>{PROFILE.location}</span>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <a
            href={PROFILE.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            GitHub
          </a>
          <a
            href={PROFILE.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            LinkedIn
          </a>
          <a
            href={resumeHref}
            download={PROFILE.resumeFileName}
            className="hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            Resume PDF
          </a>
          <ThemeToggle theme={theme} onChange={onChangeTheme} compact />
          <span className="text-slate-400 dark:text-slate-500">© 2026 {PROFILE.name}</span>
        </div>
      </div>
    </footer>
  );
}
