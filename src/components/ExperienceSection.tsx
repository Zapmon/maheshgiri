import type { ComponentType } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Code2,
  Compass,
  Gauge,
  GitPullRequest,
  GraduationCap,
  Layers,
  Plug,
  Rocket,
  Smartphone,
  TrendingUp,
  Users,
} from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const COMPETENCY_ICONS: IconComponent[] = [
  Smartphone,
  Compass,
  Plug,
  GitPullRequest,
  Gauge,
  CheckCircle2,
  Rocket,
  Users,
];

const EXPERIENCE_TENURE_LABELS: Record<string, string> = {
  'toxsl-technologies': 'Current Role',
  'zapbuild-technologies': '4 Years',
};

export function ExperienceSection() {
  const {
    content: { experience, education, coreCompetencies },
  } = usePortfolio();

  return (
    <section
      id="experience"
      className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#0066CC] dark:text-sky-400">
              04. Experience &amp; Education
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance">
              Six years of shipping and mentoring native iOS teams.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              End-to-end ownership across product architecture, performance profiling, SDK
              integrations, and App Store release management.
            </p>
          </div>

          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            Jan 2020 – Present · 6+ Years
          </p>
        </div>

        <div className="mt-12 relative">
          <div
            className="hidden lg:block absolute left-6 top-8 bottom-8 w-px bg-slate-200 dark:bg-slate-800"
            aria-hidden="true"
          />

          <div className="space-y-6">
            {experience.map((item, index) => {
              const isCurrent = index === 0;
              const RoleIcon = isCurrent ? Layers : Code2;
              const tenureNote = EXPERIENCE_TENURE_LABELS[item.id] ?? '';

              return (
                <motion.article
                  key={item.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="relative lg:pl-16"
                >
                  <div
                    className={`hidden lg:flex absolute left-0 top-7 w-12 h-12 rounded-2xl items-center justify-center border transition-colors ${
                      isCurrent
                        ? 'bg-[#0066CC] dark:bg-[#0071E3] text-white border-[#0066CC] dark:border-sky-500/50 shadow-[0_8px_20px_-8px_rgba(0,102,204,0.55)]'
                        : 'bg-white dark:bg-[#121823] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                    aria-hidden="true"
                  >
                    <RoleIcon className="w-5 h-5" />
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-8 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_28px_-18px_rgba(0,0,0,0.6)]">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-start gap-4">
                        <div
                          className={`lg:hidden w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                            isCurrent
                              ? 'bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400 ring-1 ring-[#0066CC]/15 dark:ring-sky-400/20'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-700'
                          }`}
                          aria-hidden="true"
                        >
                          <Briefcase className="w-5 h-5" />
                        </div>

                        <div>
                          <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
                            {item.role}
                          </h3>
                          <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                            <span>{item.company}</span>
                            <span
                              aria-hidden="true"
                              className="hidden sm:inline text-slate-300 dark:text-slate-600"
                            >
                              ·
                            </span>
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              {item.location}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p className="text-xs font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                          {item.period}
                        </p>
                        {tenureNote && (
                          <p className="mt-1 text-xs font-medium text-[#0066CC] dark:text-sky-400">
                            {tenureNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-6 rounded-xl bg-[#0066CC]/[0.05] dark:bg-sky-500/[0.09] border border-[#0066CC]/15 dark:border-sky-400/20 px-4 py-3.5 flex items-start gap-3">
                      <TrendingUp
                        className="w-4 h-4 text-[#0066CC] dark:text-sky-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                        {item.highlight}
                      </p>
                    </div>

                    <ul className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.responsibilities.map((point) => (
                        <li
                          key={point}
                          className="pl-4 relative before:content-[''] before:w-1.5 before:h-1.5 before:rounded-full before:bg-[#0066CC]/55 dark:before:bg-sky-400/70 before:absolute before:left-0 before:top-[0.55em]"
                        >
                          {point}
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-baseline gap-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      <span className="font-semibold text-slate-900 dark:text-slate-200 shrink-0">
                        Focus Stack:
                      </span>
                      <span>{item.technologies.join(' · ')}</span>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
                Education
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {education.length} {education.length === 1 ? 'Degree' : 'Degrees'}
              </span>
            </div>

            <div className="flex-1 flex flex-col gap-4">
              {education.map((edu, idx) => (
                <div
                  key={edu.id}
                  className="flex-1 rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 p-5 sm:p-6 flex items-start gap-4"
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400 ring-1 ring-[#0066CC]/15 dark:ring-sky-400/20'
                        : 'bg-teal-700/10 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 ring-1 ring-teal-700/15 dark:ring-teal-400/20'
                    }`}
                    aria-hidden="true"
                  >
                    {idx === 0 ? (
                      <GraduationCap className="w-5 h-5" />
                    ) : (
                      <Award className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {edu.period}
                    </p>
                    <h4 className="mt-1 font-display text-base font-bold text-slate-950 dark:text-slate-50 leading-snug">
                      {edu.degree}
                    </h4>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {edu.institution}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
                Core Competencies
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {coreCompetencies.length} Pillars
              </span>
            </div>

            <div className="flex-1 rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-7">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                {coreCompetencies.map((competency, index) => {
                  const Icon = COMPETENCY_ICONS[index % COMPETENCY_ICONS.length];
                  return (
                    <div
                      key={competency}
                      className="flex items-center gap-3.5 py-2 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0 sm:nth-last-2:border-b-0"
                    >
                      <div
                        className="w-9 h-9 rounded-lg bg-[#F8F9FB] dark:bg-[#182131] border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <Icon className="w-4 h-4 text-[#0066CC] dark:text-sky-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                          {String(index + 1).padStart(2, '0')}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {competency}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
