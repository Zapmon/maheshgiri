import type { CaseStudy } from '../data/profile';

interface CaseStudyVisualProps {
  type: CaseStudy['visualType'];
}

export function CaseStudyVisual({ type }: CaseStudyVisualProps) {
  if (type === 'performance') {
    return (
      <div
        className="w-full h-44 rounded-xl bg-[#0F131A] border border-slate-800 p-4 flex flex-col justify-between overflow-hidden"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>Time Profiler · Main Thread</span>
          <span className="text-[#60A5FA] tabular-nums">-25% Cold Launch</span>
        </div>
        <div className="grid grid-cols-12 gap-1.5 items-end h-20 pt-2">
          {[88, 76, 82, 68, 54, 48, 42, 36, 32, 28, 25, 22].map((height, idx) => (
            <div
              key={idx}
              className={`rounded-t-sm transition-opacity ${
                idx >= 6 ? 'bg-[#2563EB]' : 'bg-slate-700'
              }`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
          <span>GCD Callbacks</span>
          <span>Swift async/await + ARC Audit</span>
        </div>
      </div>
    );
  }

  if (type === 'payments') {
    return (
      <div
        className="w-full h-44 rounded-xl bg-[#F3F5F8] dark:bg-[#0D1119] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between overflow-hidden"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>Protocol Layer</span>
          <span>Keychain Encrypted</span>
        </div>
        <div className="grid grid-cols-3 gap-2 my-1">
          {['StoreKit', 'Stripe', 'Razorpay', 'PayPal', 'PayU', 'Apple Auth'].map((provider) => (
            <div
              key={provider}
              className="rounded-lg bg-white dark:bg-[#171F2E] border border-slate-200 dark:border-slate-700/80 px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 text-center"
            >
              {provider}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>PaymentGateway.swift</span>
          <span>Codable Error Map</span>
        </div>
      </div>
    );
  }

  if (type === 'voip') {
    return (
      <div
        className="w-full h-44 rounded-xl bg-[#F3F5F8] dark:bg-[#0D1119] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between overflow-hidden"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>Apple Frameworks</span>
          <span>Background Safe</span>
        </div>
        <div className="flex items-center justify-between gap-2 my-2">
          <div className="flex-1 rounded-lg bg-white dark:bg-[#171F2E] border border-slate-200 dark:border-slate-700/80 p-2.5">
            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">01</p>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              PushKit
            </p>
          </div>
          <span className="text-slate-400 font-mono text-xs">→</span>
          <div className="flex-1 rounded-lg bg-white dark:bg-[#171F2E] border border-slate-200 dark:border-slate-700/80 p-2.5">
            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">02</p>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              CallKit
            </p>
          </div>
          <span className="text-slate-400 font-mono text-xs">→</span>
          <div className="flex-1 rounded-lg bg-white dark:bg-[#171F2E] border border-slate-200 dark:border-slate-700/80 p-2.5">
            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">03</p>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              Core Data
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>APNs + Combine</span>
          <span>CXProvider Compliant</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full h-44 rounded-xl bg-[#0F131A] border border-slate-800 p-4 flex flex-col justify-between overflow-hidden"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>Flutter + Fastlane Pipeline</span>
        <span className="text-[#60A5FA]">GitHub Actions</span>
      </div>
      <div className="grid grid-cols-4 gap-2 my-1">
        {[
          { step: '01', name: 'GetX UI' },
          { step: '02', name: 'XCTest' },
          { step: '03', name: 'Fastlane' },
          { step: '04', name: 'TestFlight' },
        ].map((stage) => (
          <div
            key={stage.step}
            className="rounded-lg bg-[#161B24] border border-slate-800 p-2.5"
          >
            <p className="text-[10px] font-mono text-slate-500 tabular-nums">{stage.step}</p>
            <p className="text-xs font-medium text-slate-100 mt-1">{stage.name}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
        <span>Dart · SwiftLint</span>
        <span>App Store Connect</span>
      </div>
    </div>
  );
}
