import { useState, type ComponentType } from 'react';
import { motion } from 'motion/react';
import {
  Briefcase,
  Building2,
  CarFront,
  Cpu,
  Gauge,
  GraduationCap,
  HeartPulse,
  Landmark,
  PackageCheck,
  Plane,
  PlayCircle,
  QrCode,
  ShoppingBag,
  Users,
  UtensilsCrossed,
  Video,
} from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import type { AppDomain, AppDomainCluster } from '../data/profile';
import { filterAppDomains } from '../utils/portfolioFilters';

const CLUSTER_TABS: { id: AppDomainCluster; label: string }[] = [
  { id: 'all', label: 'All Domains' },
  { id: 'commerce', label: 'Commerce & Finance' },
  { id: 'on-demand', label: 'On-Demand & Mobility' },
  { id: 'social', label: 'Social & Lifestyle' },
  { id: 'enterprise', label: 'Enterprise & IoT' },
];

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const DOMAIN_ICONS: Record<string, IconComponent> = {
  'ecommerce-shopping': ShoppingBag,
  'social-networking': Users,
  'fintech-banking': Landmark,
  'healthcare-fitness': HeartPulse,
  'education-elearning': GraduationCap,
  'travel-hospitality': Plane,
  'food-grocery-delivery': UtensilsCrossed,
  'transportation-mobility': CarFront,
  'logistics-delivery': PackageCheck,
  'entertainment-media': PlayCircle,
  'real-estate': Building2,
  'business-productivity': Briefcase,
  communication: Video,
  'utility-tools': QrCode,
  'iot-smart-devices': Cpu,
  automotive: Gauge,
};

const CLUSTER_ICON_STYLES: Record<AppDomain['cluster'], string> = {
  commerce:
    'bg-[#0066CC]/10 dark:bg-sky-500/15 text-[#0066CC] dark:text-sky-400 ring-1 ring-[#0066CC]/15 dark:ring-sky-400/20',
  'on-demand':
    'bg-sky-600/10 dark:bg-cyan-500/15 text-sky-700 dark:text-cyan-300 ring-1 ring-sky-600/15 dark:ring-cyan-400/20',
  social:
    'bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-600/15 dark:ring-indigo-400/20',
  enterprise:
    'bg-teal-700/10 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 ring-1 ring-teal-700/15 dark:ring-teal-400/20',
};

export function DomainsSection() {
  const {
    content: { domains },
  } = usePortfolio();
  const [cluster, setCluster] = useState<AppDomainCluster>('all');
  const visibleDomains = filterAppDomains(domains, cluster);

  return (
    <section
      id="domains"
      className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0E131B] transition-colors duration-200"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#0066CC] dark:text-sky-400">
            03. Industry &amp; App Domains
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance">
            {domains.length} mobile application categories shipped across consumer and enterprise.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
            Hands-on iOS and Flutter delivery across high-volume commerce, real-time communication,
            on-demand mobility, and connected IoT products.
          </p>
        </div>

        <div className="mt-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Filter application domains by industry cluster"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/85 border border-slate-200/70 dark:border-slate-700/70 self-start"
          >
            {CLUSTER_TABS.map((tab) => {
              const active = cluster === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCluster(tab.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400 ${
                    active
                      ? 'bg-white dark:bg-[#1C2433] text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <p
            className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0"
            data-testid="domains-count"
          >
            Showing {visibleDomains.length} of {domains.length} domains
          </p>
        </div>

        <div
          className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          data-testid="domains-grid"
        >
          {visibleDomains.map((domain) => {
            const Icon = DOMAIN_ICONS[domain.id] ?? Briefcase;
            const iconStyle = CLUSTER_ICON_STYLES[domain.cluster];

            return (
              <motion.article
                key={domain.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="group rounded-2xl bg-[#F8F9FB] dark:bg-[#121823] hover:bg-white dark:hover:bg-[#172030] border border-slate-200/85 dark:border-slate-800/90 hover:border-[#0066CC]/35 dark:hover:border-sky-400/35 p-5 flex flex-col justify-between transition-all duration-150 hover:shadow-[0_12px_28px_-16px_rgba(15,23,42,0.18)] dark:hover:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.65)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.04] ${iconStyle}`}
                    >
                      <Icon className="w-[18px] h-[18px]" aria-hidden={true} />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-right leading-tight pt-1">
                      {domain.clusterLabel}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-[15px] font-bold tracking-tight text-slate-950 dark:text-slate-50 leading-snug">
                    {domain.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {domain.examples}
                  </p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
