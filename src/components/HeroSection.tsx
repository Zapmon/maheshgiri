import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Check,
  ExternalLink,
  Gauge,
  Mic,
  MicOff,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  Volume2,
  Wifi,
} from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import type { ThemePreference } from '../utils/theme';
import { ThemeToggle } from './ThemeToggle';

interface HeroSectionProps {
  resumeHref: string;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
}

type PreviewMode = 'profiler' | 'checkout' | 'callkit';
type GatewayOption = 'Apple Pay' | 'Stripe' | 'Razorpay';

const PREVIEW_TABS: { id: PreviewMode; label: string }[] = [
  { id: 'profiler', label: 'Launch Profiler' },
  { id: 'checkout', label: 'Checkout SDK' },
  { id: 'callkit', label: 'CallKit VoIP' },
];

const GATEWAY_DETAILS: Record<
  GatewayOption,
  { framework: string; region: string; latency: string }
> = {
  'Apple Pay': { framework: 'StoreKit 2 + PassKit', region: 'Native iOS Sheet', latency: '180ms' },
  Stripe: { framework: 'Stripe iOS SDK', region: 'Global Cards & Wallets', latency: '240ms' },
  Razorpay: { framework: 'Razorpay UPI + Cards', region: 'India Instant Pay', latency: '210ms' },
};

const MARQUEE_ITEMS = [
  'Swift 6 & SwiftUI',
  'UIKit & Xcode',
  'Swift Concurrency',
  'Flutter & GetX',
  'CallKit & PushKit',
  'StoreKit & Stripe',
  'Core Bluetooth (BLE)',
  'Real-Time Signal Visualization',
  'IoT Smart Home & Office',
  'Amazon Alexa Skills',
  'Core Data & Keychain',
  'Instruments Profiling',
  'XCTest & XCUITest',
  'Fastlane & App Store Connect',
];

export function HeroSection({ resumeHref, theme, onChangeTheme }: HeroSectionProps) {
  const {
    content: { profile, proofMetrics },
  } = usePortfolio();
  const [activePreview, setActivePreview] = useState<PreviewMode>('profiler');
  const [optimizedMode, setOptimizedMode] = useState(true);
  const [selectedGateway, setSelectedGateway] = useState<GatewayOption>('Apple Pay');
  const [callMuted, setCallMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);

  const gatewayInfo = GATEWAY_DETAILS[selectedGateway];
  const highlightPhrase = 'iOS and Flutter';
  const headlineParts = profile.headline.includes(highlightPhrase)
    ? profile.headline.split(highlightPhrase)
    : null;

  return (
    <section id="top" className="hero-canvas relative overflow-hidden transition-colors duration-200">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 pt-12 pb-14 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col justify-between py-1"
          >
            <div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                <span className="text-[#0066CC] dark:text-sky-400 font-semibold">
                  {profile.role}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-slate-300 dark:text-slate-600"
                >
                  ·
                </span>
                <span>{profile.location}</span>
              </p>

              <h1 className="mt-5 font-display text-[clamp(2.45rem,4.6vw,3.8rem)] font-bold tracking-[-0.032em] leading-[1.05] text-slate-950 dark:text-slate-50 text-balance max-w-2xl">
                {headlineParts ? (
                  <>
                    {headlineParts[0]}
                    <span className="bg-gradient-to-r from-[#0052A3] via-[#0066CC] to-[#0284C7] dark:from-[#38BDF8] dark:via-[#60A5FA] dark:to-[#0EA5E9] bg-clip-text text-transparent">
                      {highlightPhrase}
                    </span>
                    {headlineParts.slice(1).join(highlightPhrase)}
                  </>
                ) : (
                  profile.headline
                )}
              </h1>

              <p className="mt-6 text-base sm:text-[17px] leading-[1.68] text-slate-600 dark:text-slate-300 max-w-[58ch]">
                {profile.subheadline}
              </p>

              <p className="mt-5 text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
                Swift · SwiftUI · UIKit · Flutter · Core Bluetooth (BLE) · IoT &amp; Alexa Skills · CallKit · StoreKit · Fastlane CI/CD
              </p>
            </div>

            <div className="mt-9 pt-8 border-t border-slate-200/90 dark:border-slate-800/90 flex flex-wrap items-center gap-4">
              <a
                href="#apps"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-b from-[#0071E3] to-[#005BB8] hover:from-[#0066CC] hover:to-[#004D9E] rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.08),0_10px_24px_-6px_rgba(0,102,204,0.42)] hover:-translate-y-0.5 transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
              >
                <span>Explore Live App Store Apps</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>

              <a
                href={resumeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:text-[#0066CC] dark:hover:text-sky-400 bg-white/80 dark:bg-[#121823] hover:bg-white dark:hover:bg-[#192231] border border-slate-200/90 dark:border-slate-700/90 rounded-xl transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] dark:focus-visible:outline-sky-400"
              >
                <span>View Full Resume (PDF)</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-3 px-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Appearance
              </span>
              <ThemeToggle theme={theme} onChange={onChangeTheme} compact />
            </div>

            <div
              className="relative flex-1 rounded-[28px] bg-gradient-to-b from-[#131924] via-[#0E131C] to-[#0A0E16] text-slate-100 p-5 sm:p-6 flex flex-col justify-between border border-slate-800/90 dark:border-slate-700/75 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.42)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] overflow-hidden"
              data-testid="hero-ios-stage"
            >
              <div
                className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-[#0066CC]/20 blur-3xl"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-24 -left-20 w-56 h-56 rounded-full bg-[#0EA5E9]/14 blur-3xl"
                aria-hidden="true"
              />

              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-400 tracking-wide">
                    Interactive iOS Preview
                  </span>
                  <span className="font-mono text-[11px] text-sky-400/90">Tap inside device</span>
                </div>
                <div
                  role="tablist"
                  aria-label="Interactive iOS module preview"
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/10"
                >
                  {PREVIEW_TABS.map((tab) => {
                    const isSelected = activePreview === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActivePreview(tab.id)}
                        className={`px-2 py-2 text-xs font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#60A5FA] ${
                          isSelected
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative z-10 mt-5 flex-1 flex items-center justify-center">
                <div className="w-full max-w-[322px] rounded-[36px] bg-gradient-to-b from-[#3A4150] via-[#1C222D] to-[#11151D] p-[2px] shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
                  <div className="rounded-[34px] bg-[#0B0F17] p-3.5">
                    <div className="flex items-center justify-between px-3 pt-0.5 pb-3 text-[11px] font-mono text-slate-300 tabular-nums">
                      <span>9:41</span>
                      <div
                        className="w-20 h-[18px] rounded-full bg-black border border-white/10 flex items-center justify-end pr-2"
                        aria-hidden="true"
                      >
                        <span className="w-2 h-2 rounded-full bg-slate-800 ring-1 ring-sky-400/30" />
                      </div>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Wifi className="w-3 h-3" aria-hidden="true" />
                        <span>5G</span>
                      </span>
                    </div>

                    <div className="min-h-[240px] rounded-[22px] bg-gradient-to-b from-[#141C2A] to-[#0D121C] p-4 border border-white/10 flex flex-col justify-between">
                      <AnimatePresence mode="wait">
                        {activePreview === 'profiler' && (
                          <motion.div
                            key="profiler"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18 }}
                            className="space-y-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-mono text-sky-400">
                                  Instruments · Cold Start
                                </p>
                                <p className="text-sm font-display font-semibold text-white mt-0.5">
                                  Swift Concurrency Pipeline
                                </p>
                              </div>
                              <Gauge className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                            </div>

                            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-black/35 border border-white/8">
                              <button
                                type="button"
                                onClick={() => setOptimizedMode(true)}
                                aria-pressed={optimizedMode}
                                className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                                  optimizedMode
                                    ? 'bg-[#0066CC] text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                async/await
                              </button>
                              <button
                                type="button"
                                onClick={() => setOptimizedMode(false)}
                                aria-pressed={!optimizedMode}
                                className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                                  !optimizedMode
                                    ? 'bg-slate-700 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Legacy GCD
                              </button>
                            </div>

                            <div className="rounded-xl bg-black/30 border border-white/8 p-3 space-y-2.5 font-mono tabular-nums">
                              <div className="flex items-baseline justify-between">
                                <span className="text-[11px] text-slate-400">Time to Interactive</span>
                                <span
                                  className={`text-base font-semibold ${
                                    optimizedMode ? 'text-sky-400' : 'text-slate-300'
                                  }`}
                                >
                                  {optimizedMode ? '1.11s (-25%)' : '1.48s'}
                                </span>
                              </div>

                              <svg
                                viewBox="0 0 220 44"
                                className="w-full h-10 overflow-visible"
                                aria-hidden="true"
                              >
                                <defs>
                                  <linearGradient id="traceFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop
                                      offset="0%"
                                      stopColor={optimizedMode ? '#38BDF8' : '#94A3B8'}
                                      stopOpacity="0.35"
                                    />
                                    <stop
                                      offset="100%"
                                      stopColor={optimizedMode ? '#38BDF8' : '#94A3B8'}
                                      stopOpacity="0"
                                    />
                                  </linearGradient>
                                </defs>
                                <path
                                  d={
                                    optimizedMode
                                      ? 'M0,36 C30,34 55,14 95,18 C135,22 165,8 220,6 L220,44 L0,44 Z'
                                      : 'M0,38 C40,36 75,30 120,26 C160,22 185,20 220,18 L220,44 L0,44 Z'
                                  }
                                  fill="url(#traceFill)"
                                />
                                <path
                                  d={
                                    optimizedMode
                                      ? 'M0,36 C30,34 55,14 95,18 C135,22 165,8 220,6'
                                      : 'M0,38 C40,36 75,30 120,26 C160,22 185,20 220,18'
                                  }
                                  fill="none"
                                  stroke={optimizedMode ? '#38BDF8' : '#94A3B8'}
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                              </svg>

                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span>{optimizedMode ? 'ARC Leaks: 0' : 'Retain Warnings: 3'}</span>
                                <span>{optimizedMode ? 'Main Thread Free' : 'Blocking Queue'}</span>
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {activePreview === 'checkout' && (
                          <motion.div
                            key="checkout"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18 }}
                            className="space-y-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-mono text-sky-400">
                                  PaymentCoordinator · Swift
                                </p>
                                <p className="text-sm font-display font-semibold text-white mt-0.5">
                                  Unified Gateway Adapter
                                </p>
                              </div>
                              <ShieldCheck
                                className="w-4 h-4 text-sky-400 shrink-0"
                                aria-hidden="true"
                              />
                            </div>

                            <div className="space-y-1.5">
                              {(['Apple Pay', 'Stripe', 'Razorpay'] as GatewayOption[]).map(
                                (gateway) => {
                                  const active = selectedGateway === gateway;
                                  return (
                                    <button
                                      key={gateway}
                                      type="button"
                                      onClick={() => setSelectedGateway(gateway)}
                                      aria-pressed={active}
                                      className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between transition-colors ${
                                        active
                                          ? 'bg-[#0066CC]/20 border-sky-400/60 text-white'
                                          : 'bg-black/25 border-white/8 text-slate-300 hover:border-white/20'
                                      }`}
                                    >
                                      <span className="text-xs font-medium">{gateway}</span>
                                      {active ? (
                                        <Check
                                          className="w-3.5 h-3.5 text-sky-400"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <span className="text-[11px] font-mono text-slate-500">
                                          Select
                                        </span>
                                      )}
                                    </button>
                                  );
                                }
                              )}
                            </div>

                            <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums">
                              <span className="truncate">{gatewayInfo.framework}</span>
                              <span className="text-sky-400 shrink-0">{gatewayInfo.latency}</span>
                            </div>
                          </motion.div>
                        )}

                        {activePreview === 'callkit' && (
                          <motion.div
                            key="callkit"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18 }}
                            className="space-y-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-mono text-sky-400">
                                  CXProvider · PushKit
                                </p>
                                <p className="text-sm font-display font-semibold text-white mt-0.5">
                                  Native VoIP Session
                                </p>
                              </div>
                              <PhoneCall
                                className="w-4 h-4 text-sky-400 shrink-0"
                                aria-hidden="true"
                              />
                            </div>

                            <div className="rounded-xl bg-black/30 border border-white/8 p-3.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-white">PKPushRegistry Wakeup</span>
                                <span className="font-mono text-[11px] text-sky-400 tabular-nums">
                                  00:42
                                </span>
                              </div>
                              <div className="mt-3 flex items-end justify-between gap-1 h-8">
                                {[35, 65, 90, 50, 80, 100, 60, 85, 45, 70, 55, 40].map(
                                  (bar, idx) => (
                                    <div
                                      key={idx}
                                      className={`flex-1 rounded-full transition-opacity ${
                                        callMuted ? 'bg-slate-600' : 'bg-sky-400/85'
                                      }`}
                                      style={{ height: `${callMuted ? 22 : bar}%` }}
                                    />
                                  )
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setCallMuted((prev) => !prev)}
                                aria-pressed={callMuted}
                                className={`py-2 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                                  callMuted
                                    ? 'bg-white text-slate-950 border-white'
                                    : 'bg-white/8 text-slate-200 border-white/10 hover:bg-white/12'
                                }`}
                              >
                                {callMuted ? (
                                  <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>{callMuted ? 'Muted' : 'Mute'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSpeakerOn((prev) => !prev)}
                                aria-pressed={speakerOn}
                                className={`py-2 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                                  speakerOn
                                    ? 'bg-[#0066CC] text-white border-[#0066CC]'
                                    : 'bg-white/8 text-slate-200 border-white/10 hover:bg-white/12'
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{speakerOn ? 'Speaker On' : 'Earpiece'}</span>
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="mt-3 flex justify-center" aria-hidden="true">
                      <div className="w-24 h-1 rounded-full bg-white/25" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 mt-5 pt-3.5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-sky-400/80" aria-hidden="true" />
                  <span>Native iOS · Flutter</span>
                </span>
                <span className="font-mono text-[11px] text-slate-400">App Store Ready</span>
              </div>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="mt-12 sm:mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {proofMetrics.map((metric, idx) => (
            <div
              key={`${metric.label}-${idx}`}
              className="rounded-2xl bg-white/90 dark:bg-[#121823]/95 backdrop-blur-xs border border-slate-200/90 dark:border-slate-800/90 p-5 flex flex-col justify-between transition-colors duration-200"
            >
              <p className="font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 tabular-nums">
                {metric.value}
              </p>
              <div className="mt-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {metric.label}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {metric.detail}
                </p>
              </div>
            </div>
          ))}
        </motion.div>
      </div>

      <div
        className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#0E131B]/90 backdrop-blur-xs py-3.5 overflow-hidden transition-colors duration-200"
        aria-hidden="true"
      >
        <div className="marquee-track">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="inline-flex items-center text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              <span className="px-5">{item}</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
