import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { CaseStudy } from '../data/profile';
import { CaseStudyVisual } from './CaseStudyVisual';

interface CaseStudyModalProps {
  study: CaseStudy | null;
  onClose: () => void;
}

export function CaseStudyModal({ study, onClose }: CaseStudyModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!study) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [study, onClose]);

  if (!study) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-study-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#121823] border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-6 py-5 bg-white/95 dark:bg-[#121823]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {study.categoryLabel}
              <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-600">
                ·
              </span>
              {study.timeframe}
            </p>
            <h3
              id="case-study-modal-title"
              className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50"
            >
              {study.title}
            </h3>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close case study details"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-8">
          <CaseStudyVisual type={study.visualType} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                Engineering Challenge
              </h4>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {study.challenge}
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                Measured Outcome
              </h4>
              <p className="mt-2.5 text-sm font-medium text-[#0066CC] dark:text-sky-400">
                {study.impactMetric}
              </p>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                {study.outcomes.map((outcome) => (
                  <li key={outcome} className="leading-relaxed">
                    — {outcome}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Architecture &amp; Implementation
            </h4>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {study.architecture.map((point) => (
                <li key={point} className="leading-relaxed">
                  — {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[#0B0F17] border border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs font-mono text-slate-400">
              <span>{study.codeTitle}</span>
              <span>{study.codeLanguage}</span>
            </div>
            <pre className="p-4 text-xs sm:text-[13px] leading-relaxed font-mono text-slate-200 overflow-x-auto">
              <code>{study.codeSnippet}</code>
            </pre>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <span className="font-semibold text-slate-900 dark:text-slate-200 mr-2">
                Technologies:
              </span>
              {study.stack.join(' · ')}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-950 dark:bg-[#0071E3] hover:bg-[#0066CC] dark:hover:bg-[#1E88F5] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
            >
              Close Preview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
