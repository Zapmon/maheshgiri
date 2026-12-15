import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import { BOOTSTRAPPED_ADMIN_EMAILS, FIREBASE_PROJECT_ID } from '../../firebase';
import {
  addAdminUser,
  listAdminUsers,
  removeAdminUser,
  type AdminRecord,
} from '../../utils/portfolioFirestore';
import { FIRESTORE_ID_PATTERN } from '../../utils/portfolioSanitizers';
import type { ThemePreference } from '../../utils/theme';
import { ThemeToggle } from '../ThemeToggle';
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

interface AdminSettingsPanelProps {
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  onNotify: (message: string) => void;
}

export function AdminSettingsPanel({
  theme,
  onChangeTheme,
  onNotify,
}: AdminSettingsPanelProps) {
  const { user, signOutUser, refreshFromCloud, resetToFactoryDefaults } = usePortfolio();
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);
  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [submittingAdmin, setSubmittingAdmin] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    try {
      const records = await listAdminUsers();
      setAdmins(records);
    } catch {
      setAdminError('Unable to load admin allowlist from Firestore.');
    } finally {
      setLoadingAdmins(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      onNotify('Copied your Firebase UID.');
      window.setTimeout(() => setCopiedUid(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleAddAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAdminError(null);

    const trimmedUid = newUid.trim();
    const trimmedEmail = newEmail.trim();
    const trimmedName = newName.trim();

    if (!FIRESTORE_ID_PATTERN.test(trimmedUid)) {
      setAdminError('Enter a valid Firebase UID (letters, numbers, hyphens, or underscores).');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAdminError('Enter a valid Google account email address.');
      return;
    }
    if (!user?.uid) {
      return;
    }

    setSubmittingAdmin(true);
    try {
      await addAdminUser(trimmedUid, trimmedEmail, trimmedName || trimmedEmail, user.uid);
      setNewUid('');
      setNewEmail('');
      setNewName('');
      await loadAdmins();
      onNotify(`Granted admin access to ${trimmedEmail}.`);
    } catch {
      setAdminError('Could not save admin record to Firestore.');
    } finally {
      setSubmittingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (target: AdminRecord) => {
    if (target.uid === user?.uid) {
      setAdminError('You cannot remove your own active admin record.');
      return;
    }
    try {
      await removeAdminUser(target.uid);
      await loadAdmins();
      onNotify(`Revoked admin access for ${target.email}.`);
    } catch {
      setAdminError('Could not remove admin record from Firestore.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <section className={ADMIN_CARD_CLASS}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
              Connected Firebase Account
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Signed in via Google Authentication on project{' '}
              <code className="font-mono text-slate-800 dark:text-slate-200">
                {FIREBASE_PROJECT_ID}
              </code>
              .
            </p>
          </div>

          <button type="button" onClick={signOutUser} className={ADMIN_SECONDARY_BTN_CLASS}>
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Google Account
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-950 dark:text-slate-50 truncate">
              {user?.displayName || 'Admin User'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{user?.email}</p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Firebase UID
            </p>
            <div className="mt-1 flex items-center gap-2">
              <code className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                {user?.uid}
              </code>
              <button
                type="button"
                onClick={handleCopyUid}
                aria-label="Copy Firebase UID"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white shrink-0"
              >
                {copiedUid ? (
                  <Check className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className={ADMIN_CARD_CLASS}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              Authorized Portfolio Admins
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Primary owner emails ({BOOTSTRAPPED_ADMIN_EMAILS.join(', ')}) have built-in verified
              admin access. You can also authorize additional Firebase UIDs below.
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
          {loadingAdmins ? (
            <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
              Loading additional admin records…
            </p>
          ) : admins.length === 0 ? (
            <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
              No additional admin UIDs added yet.
            </p>
          ) : (
            admins.map((record) => (
              <div
                key={record.uid}
                className="p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-950 dark:text-slate-50 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{record.displayName || record.email}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {record.email} · {record.uid}
                  </p>
                </div>
                {record.uid !== user?.uid && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAdmin(record)}
                    aria-label={`Revoke admin access for ${record.email}`}
                    className={`${ADMIN_DANGER_BTN_CLASS} px-2.5`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddAdmin} className="mt-5 space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="admin-add-uid" className={ADMIN_LABEL_CLASS}>
                Firebase UID
              </label>
              <input
                id="admin-add-uid"
                type="text"
                maxLength={128}
                value={newUid}
                onChange={(e) => {
                  setNewUid(e.target.value);
                  if (adminError) setAdminError(null);
                }}
                placeholder="Paste user's UID"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-add-email" className={ADMIN_LABEL_CLASS}>
                Google Email
              </label>
              <input
                id="admin-add-email"
                type="email"
                maxLength={160}
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  if (adminError) setAdminError(null);
                }}
                placeholder="name@gmail.com"
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-add-name" className={ADMIN_LABEL_CLASS}>
                Display Name
              </label>
              <input
                id="admin-add-name"
                type="text"
                maxLength={120}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Co-Admin"
                className={ADMIN_INPUT_CLASS}
              />
            </div>
          </div>

          {adminError && (
            <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
              {adminError}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingAdmin}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submittingAdmin ? 'Adding Admin…' : 'Authorize Admin UID'}</span>
          </button>
        </form>
      </section>

      <section className={ADMIN_CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
              Appearance Preference
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Defaults to your operating system appearance (Auto).
            </p>
          </div>
          <ThemeToggle theme={theme} onChange={onChangeTheme} />
        </div>
      </section>

      <section className={ADMIN_CARD_CLASS}>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-50">
          Cloud Sync &amp; Recovery
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Pull the latest live documents from Firebase Cloud Firestore, or overwrite cloud records
          with the bundled portfolio defaults.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              const ok = await refreshFromCloud();
              if (ok) {
                onNotify('Refreshed latest portfolio records from Firebase.');
              }
            }}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reload from Firebase</span>
          </button>

          {confirmFactoryReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await resetToFactoryDefaults();
                  setConfirmFactoryReset(false);
                  if (ok) {
                    onNotify('Restored bundled portfolio defaults to Firebase.');
                  }
                }}
                className={ADMIN_DANGER_BTN_CLASS}
              >
                Confirm Cloud Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmFactoryReset(false)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmFactoryReset(true)}
              className={ADMIN_DANGER_BTN_CLASS}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Factory Defaults</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
