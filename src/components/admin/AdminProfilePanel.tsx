import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import type { ProfileInfo, ProofMetric } from '../../data/profile';
import { formatFileSize } from '../../utils/assetUpload';
import { resolvePublicAssetUrl } from '../../utils/portfolioFilters';
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

interface AdminProfilePanelProps {
  onNotify: (message: string) => void;
}

export function AdminProfilePanel({ onNotify }: AdminProfilePanelProps) {
  const {
    content,
    cloudAssets,
    resolvedProfilePhotoUrl,
    resolvedResumeHref,
    resolvedResumeFileName,
    uploadingAsset,
    updateContent,
    uploadProfilePhoto,
    removeUploadedProfilePhoto,
    uploadResumePdf,
    removeUploadedResumePdf,
  } = usePortfolio();

  const [profileForm, setProfileForm] = useState<ProfileInfo>(content.profile);
  const [metricsForm, setMetricsForm] = useState<ProofMetric[]>(content.proofMetrics);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const resumeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfileForm(content.profile);
    setMetricsForm(content.proofMetrics);
  }, [content.profile, content.proofMetrics]);

  const trimmedPhotoInput = profileForm.profilePhotoUrl.trim();
  const photoPreview =
    cloudAssets.profilePhoto?.dataUrl ||
    (!trimmedPhotoInput ||
    trimmedPhotoInput === '/src/assets/images/developer_profile_portrait_1796841110423.jpg'
      ? resolvedProfilePhotoUrl
      : resolvePublicAssetUrl(import.meta.env.BASE_URL, trimmedPhotoInput));

  const handlePhotoSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError(null);
    const result = await uploadProfilePhoto(file);
    if (!result.ok) {
      setUploadError(result.error);
      return;
    }
    onNotify(
      `Uploaded profile photo "${result.fileName}" (${formatFileSize(result.sizeBytes)}) to Firebase.`
    );
  };

  const handleRemovePhoto = async () => {
    setUploadError(null);
    const ok = await removeUploadedProfilePhoto();
    if (ok) {
      onNotify('Removed uploaded cloud photo; reverted to Profile Photo Path / URL.');
    }
  };

  const handleResumeSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError(null);
    const result = await uploadResumePdf(file);
    if (!result.ok) {
      setUploadError(result.error);
      return;
    }
    onNotify(
      `Uploaded resume "${result.fileName}" (${formatFileSize(result.sizeBytes)}) to Firebase.`
    );
  };

  const handleRemoveResume = async () => {
    setUploadError(null);
    const ok = await removeUploadedResumePdf();
    if (ok) {
      onNotify('Removed uploaded cloud resume; reverted to bundled Resume PDF path.');
    }
  };

  const handleSaveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profileForm.name.trim() || !profileForm.role.trim() || !profileForm.email.trim()) {
      setError('Name, role, and email are required.');
      return;
    }

    const cleanedMetrics = metricsForm
      .map((item) => ({
        value: item.value.trim(),
        label: item.label.trim(),
        detail: item.detail.trim(),
      }))
      .filter((item) => item.value.length > 0 && item.label.length > 0);

    updateContent((prev) => ({
      ...prev,
      profile: {
        ...profileForm,
        name: profileForm.name.trim(),
        role: profileForm.role.trim(),
        headline: profileForm.headline.trim(),
        subheadline: profileForm.subheadline.trim(),
        summary: profileForm.summary.trim(),
        location: profileForm.location.trim(),
        email: profileForm.email.trim(),
        linkedinUrl: profileForm.linkedinUrl.trim(),
        linkedinLabel: profileForm.linkedinLabel.trim(),
        githubUrl: profileForm.githubUrl.trim(),
        githubLabel: profileForm.githubLabel.trim(),
        profilePhotoUrl: profileForm.profilePhotoUrl.trim(),
        resumeRelativePath: profileForm.resumeRelativePath.trim(),
        resumeFileName: profileForm.resumeFileName.trim(),
      },
      proofMetrics: cleanedMetrics,
    }));

    setError(null);
    onNotify('Profile, hero copy, and proof metrics saved to Firebase.');
  };

  const handleMetricChange = (index: number, field: keyof ProofMetric, value: string) => {
    setMetricsForm((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddMetric = () => {
    setMetricsForm((prev) => [...prev, { value: '', label: '', detail: '' }]);
  };

  const handleRemoveMetric = (index: number) => {
    setMetricsForm((prev) => prev.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-6">
      {/* Direct Cloud Upload Section for Profile Image & Resume PDF */}
      <section className={ADMIN_CARD_CLASS} aria-labelledby="media-uploads-heading">
        <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="media-uploads-heading"
            className="font-display text-lg font-bold text-slate-950 dark:text-slate-50"
          >
            Profile Photo &amp; Resume PDF Uploads
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Upload a new portrait photo or PDF resume directly to Firebase Cloud Firestore—updates go
            live immediately across all devices.
          </p>
        </div>

        {uploadError && (
          <p role="alert" className="mt-4 text-xs font-medium text-rose-700 dark:text-rose-400">
            {uploadError}
          </p>
        )}

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-slate-800/80">
          {/* Profile Image Upload */}
          <div className="flex flex-col justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Profile portrait preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-slate-400" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                  Profile Photo
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {cloudAssets.profilePhoto
                    ? `Cloud upload active · ${cloudAssets.profilePhoto.fileName} (${formatFileSize(cloudAssets.profilePhoto.sizeBytes)})`
                    : 'Using default portrait path. JPG, PNG, or WebP auto-optimized to 512px.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={uploadingAsset !== null}
                onClick={() => photoInputRef.current?.click()}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                {uploadingAsset === 'photo' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {uploadingAsset === 'photo'
                    ? 'Uploading Photo…'
                    : cloudAssets.profilePhoto
                      ? 'Replace Profile Photo'
                      : 'Upload Profile Photo'}
                </span>
              </button>

              {cloudAssets.profilePhoto && (
                <button
                  type="button"
                  disabled={uploadingAsset !== null}
                  onClick={handleRemovePhoto}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Revert to Default</span>
                </button>
              )}

              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelect}
                className="sr-only"
                aria-label="Upload profile photo"
              />
            </div>
          </div>

          {/* Resume PDF Upload */}
          <div className="pt-5 lg:pt-0 lg:pl-6 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400 border border-[#0066CC]/15 dark:border-sky-400/20 shrink-0 flex items-center justify-center">
                <FileText className="w-6 h-6" aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                  Resume (PDF)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 break-words">
                  {cloudAssets.resumePdf
                    ? `Cloud PDF active · ${cloudAssets.resumePdf.fileName} (${formatFileSize(cloudAssets.resumePdf.sizeBytes)})`
                    : `Using bundled PDF (${resolvedResumeFileName}). Upload a PDF up to 650 KB.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={uploadingAsset !== null}
                onClick={() => resumeInputRef.current?.click()}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                {uploadingAsset === 'resume' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {uploadingAsset === 'resume'
                    ? 'Uploading PDF…'
                    : cloudAssets.resumePdf
                      ? 'Replace Resume PDF'
                      : 'Upload Resume PDF'}
                </span>
              </button>

              {resolvedResumeHref && (
                <a
                  href={resolvedResumeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Preview PDF</span>
                </a>
              )}

              {cloudAssets.resumePdf && (
                <button
                  type="button"
                  disabled={uploadingAsset !== null}
                  onClick={handleRemoveResume}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Revert</span>
                </button>
              )}

              <input
                ref={resumeInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleResumeSelect}
                className="sr-only"
                aria-label="Upload resume PDF"
              />
            </div>
          </div>
        </div>
      </section>

      <form onSubmit={handleSaveProfile} className="space-y-6" noValidate>
        <section className={ADMIN_CARD_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
                Identity &amp; Hero Copy
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Controls the top navigation wordmark, hero headline, contact details, and fallback
                asset URLs.
              </p>
            </div>
            <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Profile</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="mt-4 text-xs font-medium text-rose-700 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="admin-profile-name" className={ADMIN_LABEL_CLASS}>
                Full Name
              </label>
              <input
                id="admin-profile-name"
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-role" className={ADMIN_LABEL_CLASS}>
                Professional Title / Role
              </label>
              <input
                id="admin-profile-role"
                type="text"
                value={profileForm.role}
                onChange={(e) => setProfileForm((p) => ({ ...p, role: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-location" className={ADMIN_LABEL_CLASS}>
                Location
              </label>
              <input
                id="admin-profile-location"
                type="text"
                value={profileForm.location}
                onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-email" className={ADMIN_LABEL_CLASS}>
                Contact Email
              </label>
              <input
                id="admin-profile-email"
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="admin-profile-headline" className={ADMIN_LABEL_CLASS}>
                Hero Headline
              </label>
              <input
                id="admin-profile-headline"
                type="text"
                value={profileForm.headline}
                onChange={(e) => setProfileForm((p) => ({ ...p, headline: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="admin-profile-subheadline" className={ADMIN_LABEL_CLASS}>
                Hero Subheadline
              </label>
              <textarea
                id="admin-profile-subheadline"
                rows={3}
                value={profileForm.subheadline}
                onChange={(e) => setProfileForm((p) => ({ ...p, subheadline: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-github" className={ADMIN_LABEL_CLASS}>
                GitHub URL
              </label>
              <input
                id="admin-profile-github"
                type="url"
                value={profileForm.githubUrl}
                onChange={(e) => setProfileForm((p) => ({ ...p, githubUrl: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-linkedin" className={ADMIN_LABEL_CLASS}>
                LinkedIn URL
              </label>
              <input
                id="admin-profile-linkedin"
                type="url"
                value={profileForm.linkedinUrl}
                onChange={(e) => setProfileForm((p) => ({ ...p, linkedinUrl: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-resume-path" className={ADMIN_LABEL_CLASS}>
                Fallback Resume Path or External URL
              </label>
              <input
                id="admin-profile-resume-path"
                type="text"
                maxLength={400}
                value={profileForm.resumeRelativePath}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, resumeRelativePath: e.target.value }))
                }
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-profile-resume-name" className={ADMIN_LABEL_CLASS}>
                Resume Download Filename
              </label>
              <input
                id="admin-profile-resume-name"
                type="text"
                maxLength={160}
                value={profileForm.resumeFileName}
                onChange={(e) => setProfileForm((p) => ({ ...p, resumeFileName: e.target.value }))}
                className={ADMIN_INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="admin-profile-photo" className={ADMIN_LABEL_CLASS}>
                Fallback Profile Photo Path or HTTPS Image URL
              </label>
              <input
                id="admin-profile-photo"
                type="text"
                maxLength={400}
                value={profileForm.profilePhotoUrl}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, profilePhotoUrl: e.target.value }))
                }
                placeholder="https://... or /src/assets/images/..."
                className={ADMIN_INPUT_CLASS}
              />
            </div>
          </div>
        </section>

        <section className={ADMIN_CARD_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-slate-50">
                Hero Proof Metrics
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Key proof points shown directly below the hero fold.
              </p>
            </div>
            <button type="button" onClick={handleAddMetric} className={ADMIN_SECONDARY_BTN_CLASS}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Metric</span>
            </button>
          </div>

          <div className="mt-5 divide-y divide-slate-200 dark:divide-slate-800">
            {metricsForm.map((metric, idx) => (
              <div
                key={idx}
                className="py-4 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
              >
                <div className="md:col-span-2">
                  <label htmlFor={`metric-value-${idx}`} className={ADMIN_LABEL_CLASS}>
                    Value
                  </label>
                  <input
                    id={`metric-value-${idx}`}
                    type="text"
                    value={metric.value}
                    onChange={(e) => handleMetricChange(idx, 'value', e.target.value)}
                    placeholder="6+ yrs"
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>

                <div className="md:col-span-4">
                  <label htmlFor={`metric-label-${idx}`} className={ADMIN_LABEL_CLASS}>
                    Label
                  </label>
                  <input
                    id={`metric-label-${idx}`}
                    type="text"
                    value={metric.label}
                    onChange={(e) => handleMetricChange(idx, 'label', e.target.value)}
                    placeholder="Native iOS Engineering"
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>

                <div className="md:col-span-5">
                  <label htmlFor={`metric-detail-${idx}`} className={ADMIN_LABEL_CLASS}>
                    Supporting Detail
                  </label>
                  <input
                    id={`metric-detail-${idx}`}
                    type="text"
                    value={metric.detail}
                    onChange={(e) => handleMetricChange(idx, 'detail', e.target.value)}
                    placeholder="Swift, SwiftUI, UIKit & Xcode"
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>

                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleRemoveMetric(idx)}
                    aria-label={`Remove metric ${metric.label || idx + 1}`}
                    className={`${ADMIN_DANGER_BTN_CLASS} h-[42px] px-3`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save All Profile Changes</span>
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
