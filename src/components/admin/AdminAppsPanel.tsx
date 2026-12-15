import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Save,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { LiveAppItem } from '../../data/profile';
import { resolvePublicAssetUrl } from '../../utils/portfolioFilters';
import {
  extractAppStoreId,
  parseCommaList,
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

interface AdminAppsPanelProps {
  onNotify: (message: string) => void;
}

const EMPTY_APP: LiveAppItem = {
  id: '',
  appStoreId: '',
  name: '',
  tagline: '',
  category: 'iOS App',
  platform: 'iOS · Live',
  version: 'v1.0',
  metricLabel: 'Release Storefront',
  metricValue: 'iOS App Store',
  description: '',
  highlights: [],
  appStoreUrl: '',
  iconRelativePath: '',
  accentBg: 'from-sky-500/15 to-blue-600/10',
};

export function AdminAppsPanel({ onNotify }: AdminAppsPanelProps) {
  const { content, updateContent } = usePortfolio();
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<LiveAppItem>(EMPTY_APP);
  const [highlightsText, setHighlightsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openNewEditor = () => {
    setDraft(EMPTY_APP);
    setHighlightsText('');
    setError(null);
    setEditingIndex('new');
  };

  const openEditEditor = (index: number) => {
    const item = content.liveApps[index];
    setDraft({ ...item });
    setHighlightsText(item.highlights.join(', '));
    setError(null);
    setEditingIndex(index);
  };

  const handleUrlChange = (url: string) => {
    const detectedId = extractAppStoreId(url);
    setDraft((prev) => ({
      ...prev,
      appStoreUrl: url,
      appStoreId: detectedId || prev.appStoreId,
    }));
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setError('App name is required.');
      return;
    }
    if (!draft.appStoreUrl.trim()) {
      setError('Apple App Store URL is required.');
      return;
    }

    const nextApp: LiveAppItem = {
      ...draft,
      id: draft.id.trim() || slugifyId(draft.name, 'app'),
      name: draft.name.trim(),
      tagline: draft.tagline.trim(),
      category: draft.category.trim() || 'iOS App',
      version: draft.version.trim() || 'v1.0',
      appStoreUrl: draft.appStoreUrl.trim(),
      appStoreId: draft.appStoreId.trim() || extractAppStoreId(draft.appStoreUrl) || 'N/A',
      metricLabel: draft.metricLabel.trim() || 'Release Storefront',
      metricValue: draft.metricValue.trim() || 'iOS App Store',
      description: draft.description.trim(),
      iconRelativePath: draft.iconRelativePath.trim(),
      highlights: parseCommaList(highlightsText),
    };

    updateContent((prev) => {
      const nextApps = [...prev.liveApps];
      if (editingIndex === 'new') {
        nextApps.push(nextApp);
      } else if (typeof editingIndex === 'number') {
        nextApps[editingIndex] = nextApp;
      }
      return { ...prev, liveApps: nextApps };
    });

    onNotify(editingIndex === 'new' ? `Added "${nextApp.name}" to App Store showcase.` : `Updated "${nextApp.name}".`);
    setEditingIndex(null);
    setError(null);
  };

  const handleReorder = (index: number, direction: 'up' | 'down') => {
    updateContent((prev) => ({
      ...prev,
      liveApps: reorderItem(prev.liveApps, index, direction),
    }));
  };

  const handleDelete = (id: string, name: string) => {
    updateContent((prev) => ({
      ...prev,
      liveApps: prev.liveApps.filter((item) => item.id !== id),
    }));
    setConfirmDeleteId(null);
    onNotify(`Removed "${name}" from App Store showcase.`);
  };

  const iconPreview = resolvePublicAssetUrl(import.meta.env.BASE_URL, draft.iconRelativePath);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
            Live App Store Apps ({content.liveApps.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Add, edit, or reorder your published Apple App Store apps. Pasting an App Store URL automatically detects the App ID.
          </p>
        </div>

        {editingIndex === null && (
          <button type="button" onClick={openNewEditor} className={ADMIN_PRIMARY_BTN_CLASS}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add New App</span>
          </button>
        )}
      </div>

      {editingIndex !== null && (
        <form onSubmit={handleSave} className={ADMIN_CARD_CLASS} noValidate>
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              {editingIndex === 'new' ? 'Add App Store Listing' : `Edit ${draft.name}`}
            </h3>
            <button
              type="button"
              onClick={() => setEditingIndex(null)}
              aria-label="Close app editor"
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
              <label htmlFor="app-name" className={ADMIN_LABEL_CLASS}>
                App Name
              </label>
              <input
                id="app-name"
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                placeholder="jiPBX - SIP VOIP Softphone"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="app-tagline" className={ADMIN_LABEL_CLASS}>
                Short Tagline
              </label>
              <input
                id="app-tagline"
                type="text"
                value={draft.tagline}
                onChange={(e) => setDraft((p) => ({ ...p, tagline: e.target.value }))}
                placeholder="Enterprise SIP client & VoIP telephony"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="app-store-url" className={ADMIN_LABEL_CLASS}>
                Apple App Store URL
              </label>
              <input
                id="app-store-url"
                type="url"
                value={draft.appStoreUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                placeholder="https://apps.apple.com/in/app/..."
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="app-store-id" className={ADMIN_LABEL_CLASS}>
                App Store ID
              </label>
              <input
                id="app-store-id"
                type="text"
                value={draft.appStoreId}
                onChange={(e) => setDraft((p) => ({ ...p, appStoreId: e.target.value }))}
                placeholder="6748383030"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="app-category" className={ADMIN_LABEL_CLASS}>
                Category
              </label>
              <input
                id="app-category"
                type="text"
                value={draft.category}
                onChange={(e) => setDraft((p) => ({ ...p, category: e.target.value }))}
                placeholder="IoT & Smart Home"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="app-version" className={ADMIN_LABEL_CLASS}>
                Version
              </label>
              <input
                id="app-version"
                type="text"
                value={draft.version}
                onChange={(e) => setDraft((p) => ({ ...p, version: e.target.value }))}
                placeholder="v1.0.4"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="app-metric-label" className={ADMIN_LABEL_CLASS}>
                  Metric Label
                </label>
                <input
                  id="app-metric-label"
                  type="text"
                  value={draft.metricLabel}
                  onChange={(e) => setDraft((p) => ({ ...p, metricLabel: e.target.value }))}
                  placeholder="App Store Rating"
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="app-metric-value" className={ADMIN_LABEL_CLASS}>
                  Metric Value
                </label>
                <input
                  id="app-metric-value"
                  type="text"
                  value={draft.metricValue}
                  onChange={(e) => setDraft((p) => ({ ...p, metricValue: e.target.value }))}
                  placeholder="5.0 ★"
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="app-description" className={ADMIN_LABEL_CLASS}>
                Description
              </label>
              <textarea
                id="app-description"
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe what the app delivers and your engineering role..."
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="app-highlights" className={ADMIN_LABEL_CLASS}>
                Key Highlights (comma-separated)
              </label>
              <input
                id="app-highlights"
                type="text"
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                placeholder="SIP VoIP Telephony, CallKit & PushKit, Wi-Fi / 4G Calling"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-end gap-4">
              <div className="w-14 h-14 rounded-[22%] overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                {iconPreview ? (
                  <img
                    src={iconPreview}
                    alt="App icon preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Smartphone className="w-5 h-5 text-slate-400" aria-hidden="true" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <label htmlFor="app-icon-path" className={ADMIN_LABEL_CLASS}>
                  App Icon Path or HTTPS Image URL (optional)
                </label>
                <input
                  id="app-icon-path"
                  type="text"
                  maxLength={400}
                  value={draft.iconRelativePath}
                  onChange={(e) => setDraft((p) => ({ ...p, iconRelativePath: e.target.value }))}
                  placeholder="assets/apps/my-app.jpg or https://is1-ssl.mzstatic.com/..."
                  className={ADMIN_INPUT_CLASS}
                />
              </div>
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
              <span>{editingIndex === 'new' ? 'Add App to Portfolio' : 'Save App Changes'}</span>
            </button>
          </div>
        </form>
      )}

      {content.liveApps.length === 0 ? (
        <div className={`${ADMIN_CARD_CLASS} text-center py-10`}>
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No App Store apps listed yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add your first live Apple App Store app to display it on the portfolio.
          </p>
          <button
            type="button"
            onClick={openNewEditor}
            className={`${ADMIN_PRIMARY_BTN_CLASS} mt-4`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add First App</span>
          </button>
        </div>
      ) : (
        <div className={ADMIN_LIST_CARD_CLASS}>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {content.liveApps.map((app, index) => {
              const rowIcon = resolvePublicAssetUrl(import.meta.env.BASE_URL, app.iconRelativePath);
              const isConfirming = confirmDeleteId === app.id;

              return (
                <div
                  key={app.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-[22%] overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                      {rowIcon ? (
                        <img
                          src={rowIcon}
                          alt={app.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Smartphone className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50 truncate">
                        {app.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {app.category} · <span className="font-mono">{app.version}</span> ·{' '}
                        <span className="font-mono tabular-nums">ID {app.appStoreId}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleReorder(index, 'up')}
                      aria-label={`Move ${app.name} up`}
                      className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5 disabled:opacity-40`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={index === content.liveApps.length - 1}
                      onClick={() => handleReorder(index, 'down')}
                      aria-label={`Move ${app.name} down`}
                      className={`${ADMIN_SECONDARY_BTN_CLASS} px-2.5 disabled:opacity-40`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditEditor(index)}
                      aria-label={`Edit ${app.name}`}
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDelete(app.id, app.name)}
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
                        onClick={() => setConfirmDeleteId(app.id)}
                        aria-label={`Delete ${app.name}`}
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
      )}
    </div>
  );
}
