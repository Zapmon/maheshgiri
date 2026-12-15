import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { CaseStudy, ProjectCategory } from '../../data/profile';
import {
  parseCommaList,
  parseLineList,
  PROJECT_CATEGORY_LABELS,
  reorderItem,
  slugifyId,
} from '../../utils/portfolioStore';
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_LIST_CARD_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

interface AdminWorkPanelProps {
  onNotify: (message: string) => void;
}

const EMPTY_STUDY: CaseStudy = {
  id: '',
  title: '',
  subtitle: '',
  category: 'ios',
  categoryLabel: 'Native iOS',
  timeframe: 'Production · iOS',
  impactMetric: '',
  summary: '',
  challenge: '',
  architecture: [],
  outcomes: [],
  stack: [],
  codeTitle: 'Module.swift',
  codeLanguage: 'Swift',
  codeSnippet: '',
  visualType: 'performance',
};

export function AdminWorkPanel({ onNotify }: AdminWorkPanelProps) {
  const { content, updateContent } = usePortfolio();
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<CaseStudy>(EMPTY_STUDY);
  const [architectureText, setArchitectureText] = useState('');
  const [outcomesText, setOutcomesText] = useState('');
  const [stackText, setStackText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openNew = () => {
    setDraft(EMPTY_STUDY);
    setArchitectureText('');
    setOutcomesText('');
    setStackText('');
    setError(null);
    setEditingIndex('new');
  };

  const openEdit = (index: number) => {
    const study = content.caseStudies[index];
    setDraft({ ...study });
    setArchitectureText(study.architecture.join('\n'));
    setOutcomesText(study.outcomes.join('\n'));
    setStackText(study.stack.join(', '));
    setError(null);
    setEditingIndex(index);
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.summary.trim()) {
      setError('Title and summary are required.');
      return;
    }

    const category = draft.category;
    const nextStudy: CaseStudy = {
      ...draft,
      id: draft.id.trim() || slugifyId(draft.title, 'study'),
      title: draft.title.trim(),
      subtitle: draft.subtitle.trim(),
      category,
      categoryLabel: draft.categoryLabel.trim() || PROJECT_CATEGORY_LABELS[category],
      timeframe: draft.timeframe.trim(),
      impactMetric: draft.impactMetric.trim(),
      summary: draft.summary.trim(),
      challenge: draft.challenge.trim(),
      architecture: parseLineList(architectureText),
      outcomes: parseLineList(outcomesText),
      stack: parseCommaList(stackText),
      codeTitle: draft.codeTitle.trim() || 'Example.swift',
      codeLanguage: draft.codeLanguage.trim() || 'Swift',
      codeSnippet: draft.codeSnippet,
    };

    updateContent((prev) => {
      const nextList = [...prev.caseStudies];
      if (editingIndex === 'new') {
        nextList.push(nextStudy);
      } else if (typeof editingIndex === 'number') {
        nextList[editingIndex] = nextStudy;
      }
      return { ...prev, caseStudies: nextList };
    });

    onNotify(editingIndex === 'new' ? `Added "${nextStudy.title}".` : `Updated "${nextStudy.title}".`);
    setEditingIndex(null);
    setError(null);
  };

  const handleDelete = (id: string, title: string) => {
    updateContent((prev) => ({
      ...prev,
      caseStudies: prev.caseStudies.filter((item) => item.id !== id),
    }));
    setConfirmDeleteId(null);
    onNotify(`Deleted "${title}".`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
            Engineering Case Studies ({content.caseStudies.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Manage selected architecture tracks, outcomes, and code samples shown in the Work section.
          </p>
        </div>

        {editingIndex === null && (
          <button type="button" onClick={openNew} className={ADMIN_PRIMARY_BTN_CLASS}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Case Study</span>
          </button>
        )}
      </div>

      {editingIndex !== null && (
        <form onSubmit={handleSave} className={ADMIN_CARD_CLASS} noValidate>
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              {editingIndex === 'new' ? 'New Case Study' : `Edit ${draft.title}`}
            </h3>
            <button
              type="button"
              onClick={() => setEditingIndex(null)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="mt-4 text-xs font-medium text-rose-700 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="study-title" className={ADMIN_LABEL_CLASS}>
                Title
              </label>
              <input
                id="study-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="study-timeframe" className={ADMIN_LABEL_CLASS}>
                Timeframe / Context
              </label>
              <input
                id="study-timeframe"
                type="text"
                value={draft.timeframe}
                onChange={(e) => setDraft((p) => ({ ...p, timeframe: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="study-subtitle" className={ADMIN_LABEL_CLASS}>
                Subtitle
              </label>
              <input
                id="study-subtitle"
                type="text"
                value={draft.subtitle}
                onChange={(e) => setDraft((p) => ({ ...p, subtitle: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="study-category" className={ADMIN_LABEL_CLASS}>
                Filter Category
              </label>
              <select
                id="study-category"
                value={draft.category}
                onChange={(e) => {
                  const nextCat = e.target.value as Exclude<ProjectCategory, 'all'>;
                  setDraft((p) => ({
                    ...p,
                    category: nextCat,
                    categoryLabel: PROJECT_CATEGORY_LABELS[nextCat],
                  }));
                }}
                className={ADMIN_INPUT_CLASS}
              >
                <option value="ios">Native iOS</option>
                <option value="sdks">Payments &amp; SDKs</option>
                <option value="flutter">Flutter &amp; CI/CD</option>
              </select>
            </div>

            <div>
              <label htmlFor="study-visual" className={ADMIN_LABEL_CLASS}>
                Card Visual Style
              </label>
              <select
                id="study-visual"
                value={draft.visualType}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    visualType: e.target.value as CaseStudy['visualType'],
                  }))
                }
                className={ADMIN_INPUT_CLASS}
              >
                <option value="performance">Performance / Profiler Diagram</option>
                <option value="payments">Payments &amp; SDK Layers</option>
                <option value="voip">CallKit / PushKit Pipeline</option>
                <option value="flutter">Flutter &amp; Release CI/CD</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="study-impact" className={ADMIN_LABEL_CLASS}>
                Impact Highlight
              </label>
              <input
                id="study-impact"
                type="text"
                value={draft.impactMetric}
                onChange={(e) => setDraft((p) => ({ ...p, impactMetric: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="study-summary" className={ADMIN_LABEL_CLASS}>
                Summary
              </label>
              <textarea
                id="study-summary"
                rows={2}
                value={draft.summary}
                onChange={(e) => setDraft((p) => ({ ...p, summary: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="study-challenge" className={ADMIN_LABEL_CLASS}>
                Engineering Challenge
              </label>
              <textarea
                id="study-challenge"
                rows={2}
                value={draft.challenge}
                onChange={(e) => setDraft((p) => ({ ...p, challenge: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="study-architecture" className={ADMIN_LABEL_CLASS}>
                Architecture Decisions (one per line)
              </label>
              <textarea
                id="study-architecture"
                rows={4}
                value={architectureText}
                onChange={(e) => setArchitectureText(e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="study-outcomes" className={ADMIN_LABEL_CLASS}>
                Production Outcomes (one per line)
              </label>
              <textarea
                id="study-outcomes"
                rows={4}
                value={outcomesText}
                onChange={(e) => setOutcomesText(e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="study-stack" className={ADMIN_LABEL_CLASS}>
                Tech Stack (comma-separated)
              </label>
              <input
                id="study-stack"
                type="text"
                value={stackText}
                onChange={(e) => setStackText(e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="study-code-title" className={ADMIN_LABEL_CLASS}>
                Code Sample Filename
              </label>
              <input
                id="study-code-title"
                type="text"
                value={draft.codeTitle}
                onChange={(e) => setDraft((p) => ({ ...p, codeTitle: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="study-code-lang" className={ADMIN_LABEL_CLASS}>
                Code Language
              </label>
              <input
                id="study-code-lang"
                type="text"
                value={draft.codeLanguage}
                onChange={(e) => setDraft((p) => ({ ...p, codeLanguage: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="study-code-snippet" className={ADMIN_LABEL_CLASS}>
                Code Snippet
              </label>
              <textarea
                id="study-code-snippet"
                rows={5}
                value={draft.codeSnippet}
                onChange={(e) => setDraft((p) => ({ ...p, codeSnippet: e.target.value }))}
                className={`${ADMIN_INPUT_CLASS} font-mono text-xs`}
              />
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditingIndex(null)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              Cancel
            </button>
            <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Case Study</span>
            </button>
          </div>
        </form>
      )}

      <div className={ADMIN_LIST_CARD_CLASS}>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {content.caseStudies.map((study, index) => {
            const isConfirming = confirmDeleteId === study.id;
            return (
              <div
                key={study.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50 truncate">
                    {study.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {study.categoryLabel} · {study.timeframe}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() =>
                      updateContent((prev) => ({
                        ...prev,
                        caseStudies: reorderItem(prev.caseStudies, index, 'up'),
                      }))
                    }
                    aria-label={`Move ${study.title} up`}
                    className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5 disabled:opacity-40`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === content.caseStudies.length - 1}
                    onClick={() =>
                      updateContent((prev) => ({
                        ...prev,
                        caseStudies: reorderItem(prev.caseStudies, index, 'down'),
                      }))
                    }
                    aria-label={`Move ${study.title} down`}
                    className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5 disabled:opacity-40`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(index)}
                    aria-label={`Edit ${study.title}`}
                    className={ADMIN_SECONDARY_BTN_CLASS}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDelete(study.id, study.title)}
                        className={ADMIN_DANGER_BTN_CLASS}
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className={ADMIN_SECONDARY_BTN_CLASS}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(study.id)}
                      aria-label={`Delete ${study.title}`}
                      className={`${ADMIN_DANGER_BTN_CLASS} px-2.5`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
