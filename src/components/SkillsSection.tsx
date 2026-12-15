import { useState } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import type { SkillDomain } from '../data/profile';
import { countMatchedSkills, filterSkillGroups } from '../utils/portfolioFilters';

const DOMAIN_TABS: { id: SkillDomain; label: string }[] = [
  { id: 'all', label: 'All Domains' },
  { id: 'ios', label: 'iOS & Swift' },
  { id: 'flutter', label: 'Flutter' },
  { id: 'architecture', label: 'Architecture & Data' },
  { id: 'frameworks', label: 'Frameworks & SDKs' },
  { id: 'quality', label: 'Testing & Release' },
];

export function SkillsSection() {
  const {
    content: { skillGroups },
  } = usePortfolio();
  const [domain, setDomain] = useState<SkillDomain>('all');
  const [query, setQuery] = useState('');

  const filteredGroups = filterSkillGroups(skillGroups, domain, query);
  const matchedSkillCount = countMatchedSkills(filteredGroups);
  const hasActiveFilter = domain !== 'all' || query.trim().length > 0;

  const handleReset = () => {
    setDomain('all');
    setQuery('');
  };

  return (
    <section
      id="skills"
      className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0E131B] transition-colors duration-200"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#0066CC] dark:text-sky-400">
              05. Technical Capabilities
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance">
              Full-stack mobile depth from Swift Concurrency to App Store CI/CD.
            </h2>
          </div>

          <div className="w-full lg:w-80">
            <label htmlFor="skills-search-input" className="sr-only">
              Filter technical skills by keyword
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="skills-search-input"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search SwiftUI, CallKit, Fastlane..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-[#121823] border border-slate-200 dark:border-slate-700/90 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
              />
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Filter skills by engineering domain"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/85"
          >
            {DOMAIN_TABS.map((tab) => {
              const active = domain === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDomain(tab.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
                    active
                      ? 'bg-white dark:bg-[#1C2433] text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <p
            className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums"
            data-testid="skills-match-count"
          >
            Showing {filteredGroups.length} {filteredGroups.length === 1 ? 'group' : 'groups'} ·{' '}
            {matchedSkillCount} {matchedSkillCount === 1 ? 'skill' : 'skills'}
          </p>
        </div>

        {filteredGroups.length === 0 ? (
          <div
            className="mt-8 rounded-2xl bg-[#F8F9FB] dark:bg-[#121823] border border-slate-200 dark:border-slate-800 p-10 text-center"
            data-testid="skills-empty-state"
          >
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              No matching skills found for &ldquo;{query.trim()}&rdquo;
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Try searching for Swift, SwiftUI, Flutter, GetX, Core Data, CallKit, or Fastlane.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleReset}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-950 dark:bg-[#0071E3] hover:bg-[#0066CC] dark:hover:bg-[#1E88F5] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Skill Filters</span>
              </button>
            )}
          </div>
        ) : (
          <div
            className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-x-10 border-t border-slate-200 dark:border-slate-800"
            data-testid="skills-matrix"
          >
            {filteredGroups.map((group) => (
              <div
                key={group.id}
                className="py-6 border-b border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
                    {group.title}
                  </h3>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {String(group.skills.length).padStart(2, '0')}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {group.skills.join(' · ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
