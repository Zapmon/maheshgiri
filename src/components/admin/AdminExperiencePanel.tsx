import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { EducationItem, ExperienceItem } from '../../data/profile';
import {
  parseCommaList,
  parseLineList,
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

interface AdminExperiencePanelProps {
  onNotify: (message: string) => void;
}

const EMPTY_ROLE: ExperienceItem = {
  id: '',
  role: '',
  company: '',
  period: '',
  location: '',
  highlight: '',
  responsibilities: [],
  technologies: [],
};

const EMPTY_EDU: EducationItem = {
  id: '',
  degree: '',
  institution: '',
  period: '',
};

export function AdminExperiencePanel({ onNotify }: AdminExperiencePanelProps) {
  const { content, updateContent } = usePortfolio();
  const [editingRoleIndex, setEditingRoleIndex] = useState<number | 'new' | null>(null);
  const [roleDraft, setRoleDraft] = useState<ExperienceItem>(EMPTY_ROLE);
  const [respText, setRespText] = useState('');
  const [techText, setTechText] = useState('');
  const [roleError, setRoleError] = useState<string | null>(null);

  const [editingEduIndex, setEditingEduIndex] = useState<number | 'new' | null>(null);
  const [eduDraft, setEduDraft] = useState<EducationItem>(EMPTY_EDU);
  const [eduError, setEduError] = useState<string | null>(null);

  const [newCompetency, setNewCompetency] = useState('');

  const openNewRole = () => {
    setRoleDraft(EMPTY_ROLE);
    setRespText('');
    setTechText('');
    setRoleError(null);
    setEditingRoleIndex('new');
  };

  const openEditRole = (index: number) => {
    const role = content.experience[index];
    setRoleDraft({ ...role });
    setRespText(role.responsibilities.join('\n'));
    setTechText(role.technologies.join(', '));
    setRoleError(null);
    setEditingRoleIndex(index);
  };

  const handleSaveRole = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roleDraft.role.trim() || !roleDraft.company.trim()) {
      setRoleError('Role title and company are required.');
      return;
    }

    const nextRole: ExperienceItem = {
      id: roleDraft.id.trim() || slugifyId(`${roleDraft.company}-${roleDraft.role}`, 'role'),
      role: roleDraft.role.trim(),
      company: roleDraft.company.trim(),
      period: roleDraft.period.trim(),
      location: roleDraft.location.trim(),
      highlight: roleDraft.highlight.trim(),
      responsibilities: parseLineList(respText),
      technologies: parseCommaList(techText),
    };

    updateContent((prev) => {
      const next = [...prev.experience];
      if (editingRoleIndex === 'new') {
        next.unshift(nextRole);
      } else if (typeof editingRoleIndex === 'number') {
        next[editingRoleIndex] = nextRole;
      }
      return { ...prev, experience: next };
    });

    onNotify(`Saved experience at ${nextRole.company}.`);
    setEditingRoleIndex(null);
    setRoleError(null);
  };

  const handleSaveEdu = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!eduDraft.degree.trim() || !eduDraft.institution.trim()) {
      setEduError('Degree and institution are required.');
      return;
    }

    const nextEdu: EducationItem = {
      id: eduDraft.id.trim() || slugifyId(eduDraft.degree, 'edu'),
      degree: eduDraft.degree.trim(),
      institution: eduDraft.institution.trim(),
      period: eduDraft.period.trim(),
    };

    updateContent((prev) => {
      const next = [...prev.education];
      if (editingEduIndex === 'new') {
        next.push(nextEdu);
      } else if (typeof editingEduIndex === 'number') {
        next[editingEduIndex] = nextEdu;
      }
      return { ...prev, education: next };
    });

    onNotify(`Saved "${nextEdu.degree}".`);
    setEditingEduIndex(null);
    setEduError(null);
  };

  const handleAddCompetency = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = newCompetency.trim();
    if (!cleaned) {
      return;
    }
    updateContent((prev) => ({
      ...prev,
      coreCompetencies: [...prev.coreCompetencies, cleaned],
    }));
    setNewCompetency('');
    onNotify(`Added competency "${cleaned}".`);
  };

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
              Work Experience ({content.experience.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Add new career roles or update achievements, responsibilities, and focus stack.
            </p>
          </div>
          {editingRoleIndex === null && (
            <button type="button" onClick={openNewRole} className={ADMIN_PRIMARY_BTN_CLASS}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Role</span>
            </button>
          )}
        </div>

        {editingRoleIndex !== null && (
          <form onSubmit={handleSaveRole} className={ADMIN_CARD_CLASS} noValidate>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
                {editingRoleIndex === 'new' ? 'New Experience Role' : `Edit ${roleDraft.company}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRoleIndex(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>

            {roleError && (
              <p role="alert" className="mt-4 text-xs font-medium text-rose-700 dark:text-rose-400">
                {roleError}
              </p>
            )}

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="exp-role" className={ADMIN_LABEL_CLASS}>
                  Role Title
                </label>
                <input
                  id="exp-role"
                  type="text"
                  value={roleDraft.role}
                  onChange={(e) => setRoleDraft((p) => ({ ...p, role: e.target.value }))}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="exp-company" className={ADMIN_LABEL_CLASS}>
                  Company
                </label>
                <input
                  id="exp-company"
                  type="text"
                  value={roleDraft.company}
                  onChange={(e) => setRoleDraft((p) => ({ ...p, company: e.target.value }))}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="exp-period" className={ADMIN_LABEL_CLASS}>
                  Period
                </label>
                <input
                  id="exp-period"
                  type="text"
                  value={roleDraft.period}
                  onChange={(e) => setRoleDraft((p) => ({ ...p, period: e.target.value }))}
                  placeholder="Dec 2023 – Present"
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="exp-location" className={ADMIN_LABEL_CLASS}>
                  Location
                </label>
                <input
                  id="exp-location"
                  type="text"
                  value={roleDraft.location}
                  onChange={(e) => setRoleDraft((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Mohali, Punjab"
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="exp-highlight" className={ADMIN_LABEL_CLASS}>
                  Key Impact Highlight
                </label>
                <input
                  id="exp-highlight"
                  type="text"
                  value={roleDraft.highlight}
                  onChange={(e) => setRoleDraft((p) => ({ ...p, highlight: e.target.value }))}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="exp-responsibilities" className={ADMIN_LABEL_CLASS}>
                  Responsibilities (one bullet per line)
                </label>
                <textarea
                  id="exp-responsibilities"
                  rows={5}
                  value={respText}
                  onChange={(e) => setRespText(e.target.value)}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="exp-tech" className={ADMIN_LABEL_CLASS}>
                  Focus Stack (comma-separated)
                </label>
                <input
                  id="exp-tech"
                  type="text"
                  value={techText}
                  onChange={(e) => setTechText(e.target.value)}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingRoleIndex(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                Cancel
              </button>
              <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save Role</span>
              </button>
            </div>
          </form>
        )}

        <div className={ADMIN_LIST_CARD_CLASS}>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {content.experience.map((item, index) => (
              <div
                key={item.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                    {item.role} · {item.company}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.period} · {item.location} · {item.responsibilities.length} bullets
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() =>
                      updateContent((prev) => ({
                        ...prev,
                        experience: reorderItem(prev.experience, index, 'up'),
                      }))
                    }
                    aria-label={`Move ${item.company} up`}
                    className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5 disabled:opacity-40`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === content.experience.length - 1}
                    onClick={() =>
                      updateContent((prev) => ({
                        ...prev,
                        experience: reorderItem(prev.experience, index, 'down'),
                      }))
                    }
                    aria-label={`Move ${item.company} down`}
                    className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5 disabled:opacity-40`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditRole(index)}
                    className={ADMIN_SECONDARY_BTN_CLASS}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateContent((prev) => ({
                        ...prev,
                        experience: prev.experience.filter((r) => r.id !== item.id),
                      }));
                      onNotify(`Removed ${item.company}.`);
                    }}
                    aria-label={`Delete ${item.company}`}
                    className={`${ADMIN_DANGER_BTN_CLASS} px-2.5`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className={ADMIN_CARD_CLASS}>
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              Education ({content.education.length})
            </h2>
            {editingEduIndex === null && (
              <button
                type="button"
                onClick={() => {
                  setEduDraft(EMPTY_EDU);
                  setEduError(null);
                  setEditingEduIndex('new');
                }}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Degree</span>
              </button>
            )}
          </div>

          {editingEduIndex !== null && (
            <form onSubmit={handleSaveEdu} className="mt-4 pb-4 border-b border-slate-200 dark:border-slate-800 space-y-3" noValidate>
              {eduError && (
                <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {eduError}
                </p>
              )}
              <div>
                <label htmlFor="edu-degree" className={ADMIN_LABEL_CLASS}>
                  Degree
                </label>
                <input
                  id="edu-degree"
                  type="text"
                  value={eduDraft.degree}
                  onChange={(e) => setEduDraft((p) => ({ ...p, degree: e.target.value }))}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="edu-inst" className={ADMIN_LABEL_CLASS}>
                  Institution
                </label>
                <input
                  id="edu-inst"
                  type="text"
                  value={eduDraft.institution}
                  onChange={(e) => setEduDraft((p) => ({ ...p, institution: e.target.value }))}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="edu-period" className={ADMIN_LABEL_CLASS}>
                  Period
                </label>
                <input
                  id="edu-period"
                  type="text"
                  value={eduDraft.period}
                  onChange={(e) => setEduDraft((p) => ({ ...p, period: e.target.value }))}
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingEduIndex(null)}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  Cancel
                </button>
                <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
              </div>
            </form>
          )}

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {content.education.map((edu, idx) => (
              <div key={edu.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-950 dark:text-slate-100 truncate">
                    {edu.degree}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {edu.institution} · {edu.period}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEduDraft({ ...edu });
                      setEduError(null);
                      setEditingEduIndex(idx);
                    }}
                    aria-label={`Edit ${edu.degree}`}
                    className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5`}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateContent((prev) => ({
                        ...prev,
                        education: prev.education.filter((e) => e.id !== edu.id),
                      }));
                      onNotify(`Removed "${edu.degree}".`);
                    }}
                    aria-label={`Delete ${edu.degree}`}
                    className={`${ADMIN_DANGER_BTN_CLASS} px-2.5`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={ADMIN_CARD_CLASS}>
          <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-50 pb-4 border-b border-slate-200 dark:border-slate-800">
            Core Competencies ({content.coreCompetencies.length})
          </h2>

          <form onSubmit={handleAddCompetency} className="mt-4 flex gap-2">
            <label htmlFor="new-competency" className="sr-only">
              Add core competency
            </label>
            <input
              id="new-competency"
              type="text"
              value={newCompetency}
              onChange={(e) => setNewCompetency(e.target.value)}
              placeholder="Add new pillar (e.g. BLE Hardware Architecture)"
              className={`${ADMIN_INPUT_CLASS} mt-0 flex-1`}
            />
            <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {content.coreCompetencies.map((comp, idx) => (
              <div key={`${comp}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-sm text-slate-800 dark:text-slate-200">{comp}</span>
                <button
                  type="button"
                  onClick={() => {
                    updateContent((prev) => ({
                      ...prev,
                      coreCompetencies: prev.coreCompetencies.filter((_, i) => i !== idx),
                    }));
                    onNotify(`Removed "${comp}".`);
                  }}
                  aria-label={`Remove ${comp}`}
                  className={`${ADMIN_DANGER_BTN_CLASS} px-2.5 py-1.5`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
