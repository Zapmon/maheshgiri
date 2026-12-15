import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { AppDomain, AppDomainCluster } from '../../data/profile';
import { DOMAIN_CLUSTER_LABELS, slugifyId } from '../../utils/portfolioStore';
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_LIST_CARD_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

interface AdminDomainsPanelProps {
  onNotify: (message: string) => void;
}

const EMPTY_DOMAIN: AppDomain = {
  id: '',
  title: '',
  examples: '',
  cluster: 'enterprise',
  clusterLabel: DOMAIN_CLUSTER_LABELS.enterprise,
};

export function AdminDomainsPanel({ onNotify }: AdminDomainsPanelProps) {
  const { content, updateContent } = usePortfolio();
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<AppDomain>(EMPTY_DOMAIN);
  const [error, setError] = useState<string | null>(null);

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.examples.trim()) {
      setError('Domain title and examples are required.');
      return;
    }

    const nextDomain: AppDomain = {
      id: draft.id.trim() || slugifyId(draft.title, 'domain'),
      title: draft.title.trim(),
      examples: draft.examples.trim(),
      cluster: draft.cluster,
      clusterLabel: DOMAIN_CLUSTER_LABELS[draft.cluster],
    };

    updateContent((prev) => {
      const next = [...prev.domains];
      if (editingIndex === 'new') {
        next.push(nextDomain);
      } else if (typeof editingIndex === 'number') {
        next[editingIndex] = nextDomain;
      }
      return { ...prev, domains: next };
    });

    onNotify(`Saved domain "${nextDomain.title}".`);
    setEditingIndex(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
            Industry &amp; App Domains ({content.domains.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Manage the mobile app categories displayed in the filterable Industry Domains grid.
          </p>
        </div>

        {editingIndex === null && (
          <button
            type="button"
            onClick={() => {
              setDraft(EMPTY_DOMAIN);
              setError(null);
              setEditingIndex('new');
            }}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Domain</span>
          </button>
        )}
      </div>

      {editingIndex !== null && (
        <form onSubmit={handleSave} className={ADMIN_CARD_CLASS} noValidate>
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              {editingIndex === 'new' ? 'New Industry Domain' : `Edit ${draft.title}`}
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
              <label htmlFor="domain-title" className={ADMIN_LABEL_CLASS}>
                Domain Title
              </label>
              <input
                id="domain-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="IoT & Smart Devices"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="domain-cluster" className={ADMIN_LABEL_CLASS}>
                Industry Cluster
              </label>
              <select
                id="domain-cluster"
                value={draft.cluster}
                onChange={(e) => {
                  const cluster = e.target.value as Exclude<AppDomainCluster, 'all'>;
                  setDraft((p) => ({
                    ...p,
                    cluster,
                    clusterLabel: DOMAIN_CLUSTER_LABELS[cluster],
                  }));
                }}
                className={ADMIN_INPUT_CLASS}
              >
                <option value="commerce">Commerce &amp; Finance</option>
                <option value="on-demand">On-Demand &amp; Mobility</option>
                <option value="social">Social &amp; Lifestyle</option>
                <option value="enterprise">Enterprise &amp; IoT</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="domain-examples" className={ADMIN_LABEL_CLASS}>
                Example Use Cases
              </label>
              <input
                id="domain-examples"
                type="text"
                value={draft.examples}
                onChange={(e) => setDraft((p) => ({ ...p, examples: e.target.value }))}
                placeholder="Smart home, BLE sensors, voice-controlled devices"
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
              <span>Save Domain</span>
            </button>
          </div>
        </form>
      )}

      <div className={ADMIN_LIST_CARD_CLASS}>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {content.domains.map((domain, index) => (
            <div
              key={domain.id}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                  {domain.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {domain.clusterLabel} · {domain.examples}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDraft({ ...domain });
                    setError(null);
                    setEditingIndex(index);
                  }}
                  aria-label={`Edit ${domain.title}`}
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
                      domains: prev.domains.filter((d) => d.id !== domain.id),
                    }));
                    onNotify(`Removed "${domain.title}".`);
                  }}
                  aria-label={`Delete ${domain.title}`}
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
