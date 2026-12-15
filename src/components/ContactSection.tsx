import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownToLine, Check, Copy, ExternalLink, Mail, Send } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import {
  buildMailtoHref,
  hasValidationErrors,
  validateContactForm,
  type ContactFormErrors,
  type ContactFormInput,
} from '../utils/portfolioFilters';

interface ContactSectionProps {
  resumeHref: string;
}

const INITIAL_FORM: ContactFormInput = {
  name: '',
  email: '',
  company: '',
  message: '',
};

export function ContactSection({ resumeHref }: ContactSectionProps) {
  const {
    content: { profile },
    resolvedProfilePhotoUrl,
    resolvedResumeFileName,
  } = usePortfolio();
  const [form, setForm] = useState<ContactFormInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<ContactFormErrors>({});
  const [submittedHref, setSubmittedHref] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const profilePhotoHref = resolvedProfilePhotoUrl;

  useEffect(() => {
    setAvatarFailed(false);
  }, [profilePhotoHref]);

  const initials = profile.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validateContactForm(form);
    setErrors(validationErrors);

    if (hasValidationErrors(validationErrors)) {
      return;
    }

    const mailtoHref = buildMailtoHref(profile.email, form);
    setSubmittedHref(mailtoHref);
  };

  const handleResetForm = () => {
    setForm(INITIAL_FORM);
    setErrors({});
    setSubmittedHref(null);
  };

  return (
    <section
      id="contact"
      className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14">
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-[#0066CC] dark:text-sky-400">06. Contact</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance">
                Let&rsquo;s build your next iOS or Flutter release.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                Open to Senior iOS Developer, Mobile Architect, and iOS/Flutter engineering roles.
                Reach out directly via email or prepare a pre-filled inquiry note.
              </p>

              <div className="mt-7 rounded-2xl bg-white dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 p-4 flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 ring-1 ring-slate-900/10 dark:ring-white/15 shrink-0 flex items-center justify-center">
                  {avatarFailed || !profilePhotoHref ? (
                    <span className="font-display text-lg font-bold text-[#0066CC] dark:text-sky-400">
                      {initials}
                    </span>
                  ) : (
                    <img
                      src={profilePhotoHref}
                      alt={`${profile.name}, ${profile.role}`}
                      width={64}
                      height={64}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-slate-950 dark:text-slate-50 leading-snug">
                    {profile.name}
                  </p>
                  <p className="text-xs font-semibold text-[#0066CC] dark:text-sky-400 mt-0.5">
                    {profile.role}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Open to Senior iOS &amp; Flutter Roles
                  </p>
                </div>
              </div>

              <dl className="mt-6 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800 text-sm">
                <div className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Email</dt>
                    <dd className="mt-0.5 font-medium text-slate-950 dark:text-slate-100">
                      {profile.email}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#121823] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                  >
                    {copiedEmail ? (
                      <>
                        <Check
                          className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400"
                          aria-hidden="true"
                        />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Location</dt>
                    <dd className="mt-0.5 font-medium text-slate-950 dark:text-slate-100">
                      {profile.location}
                    </dd>
                  </div>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Profiles</dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-4">
                      <a
                        href={profile.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors"
                      >
                        <span>GitHub</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <a
                        href={profile.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors"
                      >
                        <span>LinkedIn</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="mt-8">
              <a
                href={resumeHref}
                download={resolvedResumeFileName}
                className="inline-flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors"
              >
                <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
                <span>Download {profile.name} Resume (PDF)</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl bg-white dark:bg-[#121823] border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
              {submittedHref ? (
                <div className="py-6 space-y-5" data-testid="contact-confirmation">
                  <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400">
                    <Mail className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-bold text-slate-950 dark:text-slate-50">
                      Message ready to send
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      Thank you,{' '}
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {form.name}
                      </span>
                      . Because this portfolio runs statically on GitHub Pages without tracking
                      servers, click below to launch your email client with your message pre-filled.
                    </p>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <a
                      href={submittedHref}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0066CC] dark:bg-[#0071E3] hover:bg-[#0052A3] dark:hover:bg-[#1E88F5] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>Open in Email App</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#182131] transition-colors whitespace-nowrap shrink-0"
                    >
                      Write Another Message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Your Name
                      </label>
                      <input
                        id="contact-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        value={form.name}
                        onChange={(event) => {
                          setForm((prev) => ({ ...prev, name: event.target.value }));
                          if (errors.name) {
                            setErrors((prev) => ({ ...prev, name: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(errors.name)}
                        aria-describedby={errors.name ? 'contact-name-error' : undefined}
                        placeholder="Rohan Mehta"
                        className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0D1119] border border-slate-200 dark:border-slate-700/90 rounded-lg text-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                      />
                      {errors.name && (
                        <p
                          id="contact-name-error"
                          role="alert"
                          className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400"
                        >
                          {errors.name}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Work Email
                      </label>
                      <input
                        id="contact-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => {
                          setForm((prev) => ({ ...prev, email: event.target.value }));
                          if (errors.email) {
                            setErrors((prev) => ({ ...prev, email: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? 'contact-email-error' : undefined}
                        placeholder="rohan@company.com"
                        className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0D1119] border border-slate-200 dark:border-slate-700/90 rounded-lg text-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                      />
                      {errors.email && (
                        <p
                          id="contact-email-error"
                          role="alert"
                          className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400"
                        >
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-company"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Company or Team{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        (Optional)
                      </span>
                    </label>
                    <input
                      id="contact-company"
                      name="company"
                      type="text"
                      autoComplete="organization"
                      value={form.company}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, company: event.target.value }))
                      }
                      placeholder="Product Engineering Team"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0D1119] border border-slate-200 dark:border-slate-700/90 rounded-lg text-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Project or Role Details
                    </label>
                    <textarea
                      id="contact-message"
                      name="message"
                      rows={4}
                      value={form.message}
                      onChange={(event) => {
                        setForm((prev) => ({ ...prev, message: event.target.value }));
                        if (errors.message) {
                          setErrors((prev) => ({ ...prev, message: undefined }));
                        }
                      }}
                      aria-invalid={Boolean(errors.message)}
                      aria-describedby={errors.message ? 'contact-message-error' : undefined}
                      placeholder="Share details about your iOS or Flutter role, timeline, or technical goals..."
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0D1119] border border-slate-200 dark:border-slate-700/90 rounded-lg text-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                    />
                    {errors.message && (
                      <p
                        id="contact-message-error"
                        role="alert"
                        className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400"
                      >
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-4">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Prepares a direct email to {profile.email}
                    </p>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-950 dark:bg-[#0071E3] hover:bg-[#0066CC] dark:hover:bg-[#1E88F5] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>Prepare Message</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
