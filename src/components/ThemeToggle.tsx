import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../utils/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Appearance theme"
      className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/85 border border-slate-300/60 dark:border-slate-700/80 shrink-0"
    >
      <button
        type="button"
        onClick={() => onChange('light')}
        aria-pressed={theme === 'light'}
        aria-label="Switch to Cupertino Light mode"
        className={`inline-flex items-center gap-1.5 ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
        } font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
          theme === 'light'
            ? 'bg-white text-slate-950 shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
        }`}
      >
        <Sun className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Light</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('dark')}
        aria-pressed={theme === 'dark'}
        aria-label="Switch to Cupertino Dark mode"
        className={`inline-flex items-center gap-1.5 ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
        } font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
          theme === 'dark'
            ? 'bg-[#1C2433] text-white shadow-xs ring-1 ring-white/10'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
        }`}
      >
        <Moon className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Dark</span>
      </button>
    </div>
  );
}
