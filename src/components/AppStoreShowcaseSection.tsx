import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Smartphone } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import type { LiveAppItem } from '../data/profile';
import { resolvePublicAssetUrl } from '../utils/portfolioFilters';

function AppStoreIcon({ app }: { app: LiveAppItem }) {
  const [failed, setFailed] = useState(false);
  const iconSrc = resolvePublicAssetUrl(import.meta.env.BASE_URL, app.iconRelativePath);

  useEffect(() => {
    setFailed(false);
  }, [iconSrc]);

  const initials = app.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (failed || !iconSrc) {
    return (
      <div
        className={`w-[68px] h-[68px] rounded-[22%] bg-gradient-to-br ${app.accentBg} border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <Smartphone className="w-4 h-4 text-[#0066CC] dark:text-sky-400" />
        <span className="mt-0.5 font-display text-xs font-bold text-slate-900 dark:text-slate-100">
          {initials}
        </span>
      </div>
    );
  }

  return (
    <div className="w-[68px] h-[68px] rounded-[22%] overflow-hidden bg-slate-100 dark:bg-slate-800 ring-1 ring-slate-900/10 dark:ring-white/15 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.28)] shrink-0">
      <img
        src={iconSrc}
        alt={`${app.name} iOS App Store icon`}
        width={68}
        height={68}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function AppStoreShowcaseSection() {
  const {
    content: { liveApps },
  } = usePortfolio();

  return (
    <section
      id="apps"
      className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0E131B] transition-colors duration-200"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#0066CC] dark:text-sky-400">
              01. Live on the App Store
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance">
              Production iOS apps shipped and available on Apple App Store.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              Real-world consumer and enterprise products spanning IoT smart home &amp; office,
              SIP VoIP telephony, mobility, lifestyle, real estate CRM, and e-commerce—open any
              listing directly on the App Store.
            </p>
          </div>

          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            {liveApps.length} Verified App Store {liveApps.length === 1 ? 'Listing' : 'Listings'}
          </p>
        </div>

        <div
          className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6"
          data-testid="live-apps-grid"
        >
          {liveApps.map((app, index) => {
            const isOddTrailing =
              liveApps.length % 2 === 1 && index === liveApps.length - 1;

            return (
              <motion.article
                key={app.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.32,
                  delay: index * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`group rounded-2xl bg-[#F8F9FB] dark:bg-[#121823] border border-slate-200/90 dark:border-slate-800/90 hover:border-[#0066CC]/40 dark:hover:border-sky-400/40 p-6 sm:p-7 flex flex-col justify-between transition-all duration-150 hover:shadow-[0_16px_36px_-22px_rgba(15,23,42,0.22)] dark:hover:shadow-[0_16px_36px_-20px_rgba(0,0,0,0.6)] ${
                  isOddTrailing ? 'md:col-span-2' : ''
                }`}
              >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <AppStoreIcon app={app} />

                    <div className="min-w-0 pt-0.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span className="text-[#0066CC] dark:text-sky-400">{app.category}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">{app.version}</span>
                      </p>
                      <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50 leading-tight">
                        {app.name}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                        {app.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 hidden sm:block">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {app.metricLabel}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-950 dark:text-slate-100 tabular-nums">
                      {app.metricValue}
                    </p>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-3xl">
                  {app.description}
                </p>

                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {app.highlights.join(' · ')}
                </p>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="sm:hidden">{app.metricValue} · </span>
                  App ID {app.appStoreId}
                </span>

                <a
                  href={app.appStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${app.name} on the Apple App Store`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-950 dark:bg-[#0071E3] hover:bg-[#0066CC] dark:hover:bg-[#1E88F5] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
                >
                  <span>View on App Store</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
