import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '../utils/theme';

interface ThemeToggleProps {
  theme: ThemePreference;
  onChange: (theme: ThemePreference) => void;
  compact?: boolean;
}

const OPTIONS: {
  id: ThemePreference;
  label: string;
  ariaLabel: string;
  Icon: typeof Monitor;
}[] = [
  {
    id: 'system',
    label: 'Auto',
    ariaLabel: 'Match system appearance automatically',
    Icon: Monitor,
  },
  {
    id: 'light',
    label: 'Light',
    ariaLabel: 'Switch to Cupertino Light mode',
    Icon: Sun,
  },
  {
    id: 'dark',
    label: 'Dark',
    ariaLabel: 'Switch to Cupertino Dark mode',
    Icon: Moon,
  },
];

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Appearance theme"
      className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/85 border border-slate-300/60 dark:border-slate-700/80 shrink-0"
    >
      {OPTIONS.map(({ id, label, ariaLabel, Icon }) => {
        const isActive = theme === id;
        const activeClass =
          id === 'dark'
            ? 'bg-[#1C2433] text-white shadow-xs ring-1 ring-white/10'
            : 'bg-white dark:bg-[#1C2433] text-slate-950 dark:text-white shadow-xs dark:ring-1 dark:ring-white/10';

        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={isActive}
            aria-label={ariaLabel}
            className={`inline-flex items-center gap-1.5 ${
              compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
            } font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
              isActive
                ? activeClass
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
