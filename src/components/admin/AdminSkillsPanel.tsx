import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { SkillDomain, SkillGroup } from '../../data/profile';
import {
  parseCommaList,
  SKILL_DOMAIN_LABELS,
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

interface AdminSkillsPanelProps {
  onNotify: (message: string) => void;
}

const EMPTY_GROUP: SkillGroup = {
  id: '',
  title: '',
  domain: 'ios',
  skills: [],
};

export function AdminSkillsPanel({ onNotify }: AdminSkillsPanelProps) {
  const { content, updateContent } = usePortfolio();
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<SkillGroup>(EMPTY_GROUP);
  const [skillsText, setSkillsText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setDraft(EMPTY_GROUP);
    setSkillsText('');
    setError(null);
    setEditingIndex('new');
  };

  const openEdit = (index: number) => {
    const group = content.skillGroups[index];
    setDraft({ ...group });
    setSkillsText(group.skills.join(', '));
    setError(null);
    setEditingIndex(index);
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedSkills = parseCommaList(skillsText);
    if (!draft.title.trim() || parsedSkills.length === 0) {
      setError('Group title and at least one skill are required.');
      return;
    }

    const nextGroup: SkillGroup = {
      id: draft.id.trim() || slugifyId(draft.title, 'skills'),
      title: draft.title.trim(),
      domain: draft.domain,
      skills: parsedSkills,
    };

    updateContent((prev) => {
      const next = [...prev.skillGroups];
      if (editingIndex === 'new') {
        next.push(nextGroup);
      } else if (typeof editingIndex === 'number') {
        next[editingIndex] = nextGroup;
      }
      return { ...prev, skillGroups: next };
    });

    onNotify(`Saved skill group "${nextGroup.title}".`);
    setEditingIndex(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
            Technical Skill Groups ({content.skillGroups.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Add or update skill categories displayed in the searchable Technical Capabilities matrix.
          </p>
        </div>

        {editingIndex === null && (
          <button type="button" onClick={openNew} className={ADMIN_PRIMARY_BTN_CLASS}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Skill Group</span>
          </button>
        )}
      </div>

      {editingIndex !== null && (
        <form onSubmit={handleSave} className={ADMIN_CARD_CLASS} noValidate>
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              {editingIndex === 'new' ? 'New Skill Group' : `Edit ${draft.title}`}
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
              <label htmlFor="skill-group-title" className={ADMIN_LABEL_CLASS}>
                Category Title
              </label>
              <input
                id="skill-group-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="IoT, Sensors & Visualization"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="skill-group-domain" className={ADMIN_LABEL_CLASS}>
                Filter Domain Tab
              </label>
              <select
                id="skill-group-domain"
                value={draft.domain}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    domain: e.target.value as Exclude<SkillDomain, 'all'>,
                  }))
                }
                className={ADMIN_INPUT_CLASS}
              >
                <option value="ios">iOS &amp; Swift</option>
                <option value="flutter">Flutter</option>
                <option value="architecture">Architecture &amp; Data</option>
                <option value="frameworks">Frameworks &amp; SDKs</option>
                <option value="quality">Testing &amp; Release</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="skill-group-list" className={ADMIN_LABEL_CLASS}>
                Skills (comma-separated)
              </label>
              <textarea
                id="skill-group-list"
                rows={3}
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Swift, SwiftUI, UIKit, Core Bluetooth (BLE), Combine"
                className={ADMIN_INPUT_CLASS}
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
              <span>Save Skill Group</span>
            </button>
          </div>
        </form>
      )}

      <div className={ADMIN_LIST_CARD_CLASS}>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {content.skillGroups.map((group, index) => (
            <div
              key={group.id}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                  {group.title}{' '}
                  <span className="font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                    ({group.skills.length})
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {SKILL_DOMAIN_LABELS[group.domain]} · {group.skills.join(' · ')}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(index)}
                  aria-label={`Edit ${group.title}`}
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
                      skillGroups: prev.skillGroups.filter((g) => g.id !== group.id),
                    }));
                    onNotify(`Deleted "${group.title}".`);
                  }}
                  aria-label={`Delete ${group.title}`}
                  className={`${ADMIN_DANGER_BTN_CLASS} px-2.5`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
