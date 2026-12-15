import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import type { CaseStudy, ProjectCategory } from '../data/profile';
import { filterCaseStudies } from '../utils/portfolioFilters';
import { CaseStudyVisual } from './CaseStudyVisual';

interface WorkSectionProps {
  onSelectStudy: (study: CaseStudy) => void;
}

const FILTER_OPTIONS: { id: ProjectCategory; label: string }[] = [
  { id: 'all', label: 'All Work' },
  { id: 'ios', label: 'Native iOS' },
  { id: 'sdks', label: 'Payments & SDKs' },
  { id: 'flutter', label: 'Flutter & CI/CD' },
];

export function WorkSection({ onSelectStudy }: WorkSectionProps) {
  const {
    content: { caseStudies },
  } = usePortfolio();
  const [category, setCategory] = useState<ProjectCategory>('all');
  const visibleStudies = filterCaseStudies(caseStudies, category);

  return (
    <section
      id="work"
      className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-[#0066CC] dark:text-sky-400">
              02. Selected Engineering Work
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance">
              Production architecture across native iOS and Flutter.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              Select any engineering track below to inspect architectural decisions, Swift or Dart
              patterns, and measurable production impact.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter engineering work by category"
            className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/85 self-start lg:self-auto shrink-0"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = category === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(option.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
                    active
                      ? 'bg-white dark:bg-[#1C2433] text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6"
          data-testid="case-studies-grid"
        >
          {visibleStudies.map((study, index) => {
            const isWide = visibleStudies.length > 1 && (index === 0 || index === 3);
            const spanClass =
              visibleStudies.length === 1
                ? 'lg:col-span-12'
                : isWide
                  ? 'lg:col-span-7'
                  : 'lg:col-span-5';

            return (
              <article
                key={study.id}
                className={`${spanClass} rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-7 flex flex-col justify-between transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-700`}
              >
                <div>
                  <CaseStudyVisual type={study.visualType} />

                  <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {study.categoryLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{study.timeframe}</span>
                  </div>

                  <h3 className="mt-2 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
                    {study.title}
                  </h3>

                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {study.summary}
                  </p>

                  <p className="mt-4 text-xs font-medium text-[#0066CC] dark:text-sky-400">
                    {study.impactMetric}
                  </p>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed truncate">
                    {study.stack.slice(0, 4).join(' · ')}
                  </p>

                  <button
                    type="button"
                    aria-label={`Inspect ${study.title}`}
                    onClick={() => onSelectStudy(study)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-slate-100 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors duration-150 whitespace-nowrap shrink-0 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 rounded-sm"
                  >
                    <span>Inspect Architecture</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
