import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Mail,
  Paperclip,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import {
  buildDeterministicProfessionalEmail,
  buildGmailComposeUrl,
  buildOutreachMailtoUrl,
  checkCompanyExclusion,
  computeSkillOverlap,
  extractExcludedEmployerList,
  extractPortfolioSkillList,
  isValidEmailAddress,
  loadJobAutomationStore,
  mergeRunSummaries,
  mergeScheduledJobsIntoQueue,
  normalizeJobOpportunity,
  parseImportedJobAutomationStore,
  saveJobAutomationStore,
  type EmailTone,
  type GithubWorkflowRunInfo,
  type JobAutomationStore,
  type JobOpportunity,
  type JobOutreachStatus,
  type JobSourceCitation,
  type SchedulerHistorySnapshot,
  type SchedulerRunSummary,
  type TrustedSourceMode,
  type WorkModeFilter,
} from '../../utils/jobAutomation';
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_LIST_CARD_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './adminStyles';

interface AdminJobsPanelProps {
  onNotify: (message: string) => void;
}

interface ServerCapabilities {
  checked: boolean;
  serverReachable: boolean;
  aiDiscoveryAvailable: boolean;
  smtpConfigured: boolean;
  smtpFrom: string | null;
  schedulerSecretConfigured: boolean;
  serverSchedulerActive: boolean;
  lastLiveRunIstDate: string | null;
}

interface BatchRunItem {
  jobId: string;
  company: string;
  roleTitle: string;
  hrEmail: string;
  state: 'pending' | 'sending' | 'sent' | 'failed';
  detail?: string;
}

const STATUS_LABELS: Record<JobOutreachStatus, string> = {
  discovered: 'Discovered',
  drafted: 'Draft Ready',
  sent: 'Sent',
  replied: 'Replied',
  interview: 'Interview',
  archived: 'Archived',
};

const WORK_MODE_OPTIONS: { id: WorkModeFilter; label: string }[] = [
  { id: 'all', label: 'All Modes' },
  { id: 'remote', label: 'Remote' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'onsite', label: 'Onsite' },
];

const EMAIL_TONE_OPTIONS: { id: EmailTone; label: string }[] = [
  { id: 'concise-executive', label: 'Executive' },
  { id: 'technical-depth', label: 'Technical' },
  { id: 'startup-direct', label: 'Direct' },
];

const TRUSTED_SOURCE_OPTIONS: { id: TrustedSourceMode; label: string }[] = [
  { id: 'all-trusted', label: 'Official + Portals' },
  { id: 'official-only', label: 'Official Sites / ATS' },
  { id: 'trusted-portals', label: 'LinkedIn / Indeed / Naukri' },
];

type QueueFilter = 'all' | 'ready' | 'sent' | 'interviews' | 'archived';

async function safeReadJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text.trim()) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      response.ok
        ? 'Received an unexpected non-JSON response from the server.'
        : `Server returned HTTP ${response.status}. Please retry in a moment.`
    );
  }
}

export function AdminJobsPanel({ onNotify }: AdminJobsPanelProps) {
  const { content, cloudAssets, resolvedResumeHref, resolvedResumeFileName, user } = usePortfolio();

  const [store, setStore] = useState<JobAutomationStore>(() => loadJobAutomationStore());
  const [capabilities, setCapabilities] = useState<ServerCapabilities>({
    checked: false,
    serverReachable: false,
    aiDiscoveryAvailable: false,
    smtpConfigured: false,
    smtpFrom: null,
    schedulerSecretConfigured: false,
    serverSchedulerActive: false,
    lastLiveRunIstDate: null,
  });

  const [selectedJobId, setSelectedJobId] = useState<string | null>(() => {
    const initial = loadJobAutomationStore();
    return initial.jobs[0]?.id ?? null;
  });
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [queueSearch, setQueueSearch] = useState('');

  const [discovering, setDiscovering] = useState(false);
  const [runningScheduler, setRunningScheduler] = useState<'live' | 'dry' | null>(null);
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [latestGithubRun, setLatestGithubRun] = useState<GithubWorkflowRunInfo | null>(null);
  const [showCronSetup, setShowCronSetup] = useState(false);
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);
  const [verifyingAi, setVerifyingAi] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);
  const [customDraftNote, setCustomDraftNote] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [pendingExternalConfirm, setPendingExternalConfirm] = useState<{
    jobId: string;
    channel: 'gmail-web' | 'mailto';
  } | null>(null);

  // Manual lead drawer state
  const [showAddModal, setShowAddModal] = useState(false);
  const [manualCompany, setManualCompany] = useState('');
  const [manualRole, setManualRole] = useState('Senior iOS Developer');
  const [manualLocation, setManualLocation] = useState('Remote / India');
  const [manualHrEmail, setManualHrEmail] = useState('');
  const [manualHrName, setManualHrName] = useState('');
  const [manualApplyUrl, setManualApplyUrl] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  // Explicit Confirmation Modal state (Single or Batch SMTP Send)
  const [confirmTargets, setConfirmTargets] = useState<JobOpportunity[] | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchRunItem[] | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const stopBatchRef = useRef(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const portfolioSkills = useMemo(() => extractPortfolioSkillList(content), [content]);
  const experienceEmployerNames = useMemo(
    () => content.experience.map((exp) => exp.company.trim()).filter(Boolean),
    [content.experience]
  );
  const activeExcludedEmployers = useMemo(
    () =>
      extractExcludedEmployerList(
        experienceEmployerNames,
        store.preferences.excludedCompanies
      ),
    [experienceEmployerNames, store.preferences.excludedCompanies]
  );

  // Persist job store to localStorage
  useEffect(() => {
    saveJobAutomationStore(store);
  }, [store]);

  // Detect live backend capabilities (requires authenticated admin session)
  useEffect(() => {
    if (!user) {
      return;
    }
    let active = true;
    user
      .getIdToken()
      .then((idToken) =>
        fetch('/api/jobs/capabilities', {
          headers: { Authorization: `Bearer ${idToken}` },
        })
      )
      .then(async (res) => {
        if (!res.ok) throw new Error('Capabilities unavailable');
        const data = (await res.json()) as {
          aiDiscoveryAvailable?: boolean;
          smtpConfigured?: boolean;
          smtpFrom?: string | null;
          schedulerSecretConfigured?: boolean;
          serverSchedulerActive?: boolean;
          lastLiveRunIstDate?: string | null;
        };
        if (!active) return;
        setCapabilities({
          checked: true,
          serverReachable: true,
          aiDiscoveryAvailable: Boolean(data.aiDiscoveryAvailable),
          smtpConfigured: Boolean(data.smtpConfigured),
          smtpFrom: data.smtpFrom ?? null,
          schedulerSecretConfigured: Boolean(data.schedulerSecretConfigured),
          serverSchedulerActive: Boolean(data.serverSchedulerActive),
          lastLiveRunIstDate: data.lastLiveRunIstDate ?? null,
        });
      })
      .catch(() => {
        if (!active) return;
        setCapabilities({
          checked: true,
          serverReachable: false,
          aiDiscoveryAvailable: false,
          smtpConfigured: false,
          smtpFrom: null,
          schedulerSecretConfigured: false,
          serverSchedulerActive: false,
          lastLiveRunIstDate: null,
        });
      });

    return () => {
      active = false;
    };
  }, [user?.uid]);

  const syncSchedulerHistory = async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!capabilities.serverReachable || !user) {
      return;
    }
    setSyncingHistory(true);
    try {
      const headers = await getAdminAuthHeader();
      const response = await fetch('/api/jobs/scheduler-history', {
        method: 'GET',
        headers,
      });
      const payload = await safeReadJson<SchedulerHistorySnapshot & { ok?: boolean; error?: string }>(
        response
      );
      if (!response.ok || !payload.ok) {
        if (!silent) {
          throw new Error(payload.error || `Failed to sync cron history (${response.status}).`);
        }
        return;
      }

      if (payload.latestGithubRun) {
        setLatestGithubRun(payload.latestGithubRun);
      }

      const incomingJobs = Array.isArray(payload.jobs) ? payload.jobs : [];
      const incomingRuns = Array.isArray(payload.runs) ? payload.runs : [];
      const latestServerRun = incomingRuns[0] ?? null;
      const incomingSources = Array.isArray(payload.sources) ? payload.sources : [];

      const previewMerge = mergeScheduledJobsIntoQueue(store.jobs, incomingJobs);

      if (incomingJobs.length > 0 || incomingRuns.length > 0) {
        setStore((prev) => {
          const merged = mergeScheduledJobsIntoQueue(prev.jobs, incomingJobs);
          const combinedRuns = mergeRunSummaries(prev.runHistory, incomingRuns);
          const latestRun =
            combinedRuns[0] ??
            (latestServerRun &&
            (!prev.lastSchedulerRun ||
              new Date(latestServerRun.runAt).getTime() >=
                new Date(prev.lastSchedulerRun.runAt).getTime())
              ? latestServerRun
              : prev.lastSchedulerRun ?? null);

          return {
            ...prev,
            jobs: merged.jobs,
            lastSearchAt: latestServerRun?.runAt || prev.lastSearchAt,
            lastSources: incomingSources.length > 0 ? incomingSources : prev.lastSources,
            lastSchedulerRun: latestRun,
            runHistory: combinedRuns,
          };
        });
      }

      if (!silent && incomingJobs.length > 0) {
        setQueueFilter('all');
        setQueueSearch('');
      }
      if (previewMerge.newestAddedId) {
        setSelectedJobId(previewMerge.newestAddedId);
      }
      if (!silent) {
        onNotify(
          previewMerge.addedCount > 0 || previewMerge.updatedCount > 0
            ? `Synced ${previewMerge.addedCount} new and ${previewMerge.updatedCount} updated job opening${previewMerge.addedCount + previewMerge.updatedCount === 1 ? '' : 's'} from server cron history.`
            : incomingJobs.length > 0
              ? 'Pipeline is already up to date with the latest cron run.'
              : 'No recent cron run jobs cached on this server instance yet—click Dry Run (Preview) to load today’s openings.'
        );
      }
    } catch (error) {
      if (!silent) {
        setPanelError(
          error instanceof Error ? error.message : 'Unable to sync cron run history.'
        );
      }
    } finally {
      setSyncingHistory(false);
    }
  };

  useEffect(() => {
    if (!capabilities.checked || !capabilities.serverReachable || !user) {
      return;
    }
    void syncSchedulerHistory({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capabilities.checked, capabilities.serverReachable, user?.uid]);

  const metrics = useMemo(() => {
    const activeJobs = store.jobs.filter((j) => j.status !== 'archived');
    const archivedCount = store.jobs.length - activeJobs.length;
    const readyToSend = activeJobs.filter(
      (j) =>
        isValidEmailAddress(j.hrEmail) &&
        (j.status === 'discovered' || j.status === 'drafted')
    );
    const sentCount = activeJobs.filter(
      (j) => j.status === 'sent' || j.status === 'replied' || j.status === 'interview'
    ).length;
    const interviewsCount = activeJobs.filter(
      (j) => j.status === 'replied' || j.status === 'interview'
    ).length;

    return {
      total: activeJobs.length,
      ready: readyToSend.length,
      sent: sentCount,
      interviews: interviewsCount,
      archived: archivedCount,
    };
  }, [store.jobs]);

  const filteredJobs = useMemo(() => {
    const query = queueSearch.trim().toLowerCase();
    return store.jobs.filter((job) => {
      if (queueFilter === 'archived') {
        if (job.status !== 'archived') return false;
      } else {
        if (job.status === 'archived') return false;
        if (queueFilter === 'ready') {
          const isReady =
            isValidEmailAddress(job.hrEmail) &&
            (job.status === 'discovered' || job.status === 'drafted');
          if (!isReady) return false;
        } else if (queueFilter === 'sent') {
          if (job.status !== 'sent' && job.status !== 'replied' && job.status !== 'interview') {
            return false;
          }
        } else if (queueFilter === 'interviews') {
          if (job.status !== 'replied' && job.status !== 'interview') return false;
        }
      }

      if (!query) return true;
      return (
        job.company.toLowerCase().includes(query) ||
        job.roleTitle.toLowerCase().includes(query) ||
        job.location.toLowerCase().includes(query) ||
        job.hrEmail.toLowerCase().includes(query)
      );
    });
  }, [store.jobs, queueFilter, queueSearch]);

  const selectedJob = useMemo(
    () => filteredJobs.find((job) => job.id === selectedJobId) ?? filteredJobs[0] ?? null,
    [filteredJobs, selectedJobId]
  );

  useEffect(() => {
    if (selectedJob && selectedJob.id !== selectedJobId) {
      setSelectedJobId(selectedJob.id);
    }
  }, [selectedJob, selectedJobId]);

  // Reset per-job transient composer state when switching selected job
  useEffect(() => {
    setCustomDraftNote('');
    setPendingExternalConfirm(null);
  }, [selectedJob?.id]);

  // Close open modals on Escape
  useEffect(() => {
    if (!showAddModal && !confirmTargets) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowAddModal(false);
        setConfirmTargets(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAddModal, confirmTargets]);

  const updateJob = (jobId: string, updater: (job: JobOpportunity) => JobOpportunity) => {
    setStore((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => (job.id === jobId ? updater(job) : job)),
    }));
  };

  const getAdminAuthHeader = async (): Promise<Record<string, string>> => {
    if (!user) {
      throw new Error('Please sign in with your authorized admin Google account first.');
    }
    const idToken = await user.getIdToken();
    return {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    };
  };

  const handleVerifySmtp = async () => {
    setPanelError(null);
    setVerifyingSmtp(true);
    try {
      const headers = await getAdminAuthHeader();
      const response = await fetch('/api/jobs/verify-smtp', {
        method: 'POST',
        headers,
      });
      const payload = await safeReadJson<{
        ok?: boolean;
        host?: string;
        port?: number;
        error?: string;
      }>(response);
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'SMTP verification failed.');
      }
      onNotify(`SMTP verified cleanly (${payload.host}:${payload.port}). Ready to send applications.`);
    } catch (error) {
      setPanelError(
        error instanceof Error ? error.message : 'Unable to verify SMTP connection.'
      );
    } finally {
      setVerifyingSmtp(false);
    }
  };

  const handleVerifyAi = async () => {
    setPanelError(null);
    setPanelNotice(null);
    if (!capabilities.serverReachable) {
      setPanelError('Gemini AI verification requires the published full-stack server.');
      return;
    }
    setVerifyingAi(true);
    try {
      const headers = await getAdminAuthHeader();
      const response = await fetch('/api/jobs/verify-ai', {
        method: 'POST',
        headers,
      });
      const payload = await safeReadJson<{
        ok?: boolean;
        textOk?: boolean;
        textModel?: string | null;
        searchOk?: boolean;
        searchModel?: string | null;
        searchError?: string | null;
        error?: string;
      }>(response);

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Gemini AI verification failed.');
      }

      if (payload.searchOk) {
        onNotify(
          `Gemini AI & Google Search Verified cleanly (${payload.searchModel || 'gemini-4-hydrogen'}). Live web job search is active.`
        );
      } else {
        setPanelNotice(
          `Gemini AI Email Drafting is active (${payload.textModel || 'gemini-3.5-flash-lite'}), but Google Search Grounding hit quota: ${payload.searchError || '429 Quota Exceeded'}`
        );
        onNotify(
          'Gemini Text AI works, but Google Search hit 429 quota (Official Company Career Portals fallback stays active).'
        );
      }
    } catch (error) {
      setPanelError(
        error instanceof Error ? error.message : 'Unable to verify Gemini AI key.'
      );
    } finally {
      setVerifyingAi(false);
    }
  };

  const handleDiscoverJobs = async () => {
    setPanelError(null);
    setPanelNotice(null);
    if (!capabilities.serverReachable) {
      setPanelError(
        'Live job discovery runs on the full-stack server. On static hosting, click "+ Add Lead" to add jobs from LinkedIn, Naukri, or Wellfound and auto-draft professional HR emails.'
      );
      return;
    }

    setDiscovering(true);
    try {
      const headers = await getAdminAuthHeader();
      const experienceSummary = content.experience
        .map((exp) => `${exp.role} at ${exp.company} (${exp.period}): ${exp.highlight}`)
        .join(' | ');

      const response = await fetch('/api/jobs/discover', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetRoles: store.preferences.targetRoles,
          locations: store.preferences.locations,
          workMode: store.preferences.workMode,
          trustedSourcesMode: store.preferences.trustedSourcesMode,
          keywords: store.preferences.keywords,
          maxResults: store.preferences.maxResults,
          candidateName: content.profile.name,
          candidateRole: content.profile.role,
          experienceSummary,
          topSkills: portfolioSkills.slice(0, 25),
          shippedApps: [],
          excludedCompanies: activeExcludedEmployers,
        }),
      });

      const payload = await safeReadJson<{
        jobs?: Array<Partial<JobOpportunity>>;
        sources?: JobSourceCitation[];
        excludedCount?: number;
        discoverySource?: 'gemini-search' | 'official-career-portals' | 'live-job-feeds';
        notice?: string | null;
        error?: string;
      }>(response);

      if (!response.ok) {
        throw new Error(payload.error || `Job discovery failed (${response.status}).`);
      }

      if (payload.notice) {
        setPanelNotice(payload.notice);
      }

      const incomingRaw = Array.isArray(payload.jobs) ? payload.jobs : [];
      if (incomingRaw.length === 0) {
        setPanelError(
          payload.excludedCount && payload.excludedCount > 0
            ? `Filtered out ${payload.excludedCount} opening(s) from your current/previous employers. No other matching roles found—try broadening locations or target roles.`
            : 'No matching live job listings were returned for those filters. Try broadening locations or target roles.'
        );
        return;
      }

      const existingKeys = new Set(
        store.jobs.map((j) => `${j.company.toLowerCase()}::${j.roleTitle.toLowerCase()}`)
      );

      const createdJobs: JobOpportunity[] = [];
      incomingRaw.forEach((raw, idx) => {
        const normalized = normalizeJobOpportunity(raw, idx);
        if (checkCompanyExclusion(normalized, activeExcludedEmployers).excluded) {
          return;
        }
        const dedupeKey = `${normalized.company.toLowerCase()}::${normalized.roleTitle.toLowerCase()}`;
        if (existingKeys.has(dedupeKey)) {
          return;
        }
        existingKeys.add(dedupeKey);

        const draft = buildDeterministicProfessionalEmail(normalized, content, store.preferences);
        createdJobs.push({
          ...normalized,
          status: 'drafted',
          emailSubject: draft.subject,
          emailBody: draft.body,
        });
      });

      const nowIso = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        jobs: [...createdJobs, ...prev.jobs],
        lastSearchAt: nowIso,
        lastSources: Array.isArray(payload.sources) ? payload.sources : prev.lastSources,
      }));

      if (createdJobs[0]) {
        setQueueFilter('all');
        setQueueSearch('');
        setSelectedJobId(createdJobs[0].id);
      }

      const blockedNote =
        payload.excludedCount && payload.excludedCount > 0
          ? ` (${payload.excludedCount} current/previous employer listing blocked)`
          : '';
      const sourceNote =
        payload.discoverySource === 'official-career-portals' ||
        payload.discoverySource === 'live-job-feeds'
          ? ' from official company career portals'
          : ' from verified trusted sources';
      onNotify(
        createdJobs.length > 0
          ? `Found ${createdJobs.length} matching Native iOS opening${createdJobs.length === 1 ? '' : 's'}${sourceNote} and drafted tailored HR emails${blockedNote}.`
          : `All discovered openings are already in your outreach pipeline${blockedNote}.`
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to discover matching jobs.';
      setPanelError(msg);
    } finally {
      setDiscovering(false);
    }
  };

  const handleRunAutoScheduler = async (dryRun: boolean) => {
    setPanelError(null);
    setPanelNotice(null);
    if (!capabilities.serverReachable) {
      setPanelError(
        'Auto-Scheduler requires the full-stack server. Publish this app in AI Studio to enable scheduled runs.'
      );
      return;
    }
    if (!dryRun && store.preferences.autoSendEnabled && !capabilities.smtpConfigured) {
      setPanelError(
        'SMTP credentials are not configured yet. Configure SMTP secrets (with Gmail App Password) or click "Dry Run (Preview)" to discover and draft without sending.'
      );
      return;
    }

    setRunningScheduler(dryRun ? 'dry' : 'live');
    try {
      const headers = await getAdminAuthHeader();
      const experienceSummary = content.experience
        .map((exp) => `${exp.role} at ${exp.company} (${exp.period}): ${exp.highlight}`)
        .join(' | ');
      const previouslySentEmails = store.jobs
        .filter((j) => (j.status === 'sent' || j.status === 'replied' || j.status === 'interview') && j.hrEmail)
        .map((j) => j.hrEmail.trim().toLowerCase());
      const previouslyAppliedKeys = store.jobs
        .filter((j) => j.status === 'sent' || j.status === 'replied' || j.status === 'interview')
        .map((j) => `${j.company.toLowerCase()}::${j.roleTitle.toLowerCase()}`);

      const response = await fetch('/api/jobs/scheduled-run', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetRoles: store.preferences.targetRoles,
          locations: store.preferences.locations,
          workMode: store.preferences.workMode,
          trustedSourcesMode: store.preferences.trustedSourcesMode,
          keywords: store.preferences.keywords,
          emailTone: store.preferences.emailTone,
          noticePeriod: store.preferences.noticePeriod,
          portfolioUrl: store.preferences.portfolioUrl,
          maxResults: store.preferences.maxResults,
          autoSend: store.preferences.autoSendEnabled,
          dryRun,
          maxAutoSends: store.preferences.maxAutoSendsPerRun,
          sendSummaryEmail: store.preferences.sendDailySummaryEmail,
          excludedCompanies: activeExcludedEmployers,
          previouslySentEmails,
          previouslyAppliedKeys,
          candidateName: content.profile.name,
          candidateRole: content.profile.role,
          candidateLocation: content.profile.location,
          candidateEmail: content.profile.email,
          linkedinUrl: content.profile.linkedinUrl,
          experienceSummary,
          experienceHighlights: content.experience.map(
            (exp) => `${exp.role} at ${exp.company} (${exp.period}): ${exp.highlight}`
          ),
          shippedApps: [],
          topSkills: portfolioSkills.slice(0, 25),
          resumeDataUrl: cloudAssets.resumePdf?.dataUrl || undefined,
          resumeFileName: resolvedResumeFileName,
        }),
      });

      const payload = await safeReadJson<{
        ok?: boolean;
        runSummary?: SchedulerRunSummary;
        runHistory?: SchedulerRunSummary[];
        jobs?: Array<Partial<JobOpportunity>>;
        sources?: JobSourceCitation[];
        notice?: string | null;
        error?: string;
      }>(response);

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || `Scheduled run failed (${response.status}).`);
      }

      const s = payload.runSummary;
      if (payload.notice) {
        setPanelNotice(payload.notice);
      } else if (s && s.discoveredCount === 0) {
        setPanelNotice(
          'This scheduler run returned 0 matching Native iOS openings for your current filters. See the Recent Scheduler Runs log below for details.'
        );
      }

      const incoming = Array.isArray(payload.jobs) ? payload.jobs : [];
      const incomingRunList = [
        ...(Array.isArray(payload.runHistory) ? payload.runHistory : []),
        ...(s ? [s] : []),
      ];
      const previewMerge = mergeScheduledJobsIntoQueue(store.jobs, incoming);
      const nowIso = new Date().toISOString();

      setStore((prev) => {
        const merged = mergeScheduledJobsIntoQueue(prev.jobs, incoming);
        return {
          ...prev,
          jobs: merged.jobs,
          lastSearchAt: nowIso,
          lastSources: Array.isArray(payload.sources) ? payload.sources : prev.lastSources,
          lastSchedulerRun: s ?? prev.lastSchedulerRun ?? null,
          runHistory: mergeRunSummaries(prev.runHistory, incomingRunList),
        };
      });

      setQueueFilter('all');
      setQueueSearch('');
      if (previewMerge.newestAddedId) {
        setSelectedJobId(previewMerge.newestAddedId);
      }

      if (s) {
        onNotify(
          dryRun
            ? `Dry Run complete: ${s.discoveredCount} safe Native iOS jobs drafted, ${s.excludedCount} employer listing(s) blocked.`
            : `Auto-Scheduler complete: ${s.autoSentCount} HR email${s.autoSentCount === 1 ? '' : 's'} sent, ${s.discoveredCount} safe openings found, ${s.excludedCount} employer listing(s) blocked.`
        );
      }
    } catch (error) {
      setPanelError(
        error instanceof Error ? error.message : 'Unable to complete scheduled job run.'
      );
    } finally {
      setRunningScheduler(null);
    }
  };

  const handleRegenerateDraft = async (job: JobOpportunity) => {
    setPanelError(null);
    setDraftingId(job.id);
    try {
      if (capabilities.serverReachable && capabilities.aiDiscoveryAvailable) {
        const headers = await getAdminAuthHeader();
        const response = await fetch('/api/jobs/draft-email', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            job: {
              company: job.company,
              roleTitle: job.roleTitle,
              location: job.location,
              summary: job.summary,
              matchedSkills: job.matchedSkills,
              whyGoodFit: job.whyGoodFit,
              hrContactName: job.hrContactName,
            },
            candidate: {
              name: content.profile.name,
              role: content.profile.role,
              location: content.profile.location,
              email: content.profile.email,
              linkedinUrl: content.profile.linkedinUrl,
              portfolioUrl: store.preferences.portfolioUrl,
              noticePeriod: store.preferences.noticePeriod,
              experienceHighlights: content.experience.map(
                (exp) => `${exp.role} at ${exp.company} (${exp.period}): ${exp.highlight}`
              ),
              shippedApps: [],
              skills: portfolioSkills,
            },
            tone: store.preferences.emailTone,
            customNote: customDraftNote.trim(),
            attachResumePdf: job.attachResumePdf,
          }),
        });

        const payload = await safeReadJson<{
          subject?: string;
          body?: string;
          quotaExceeded?: boolean;
          error?: string;
        }>(response);

        if (response.status === 429 || payload.quotaExceeded) {
          const fallbackDraft = buildDeterministicProfessionalEmail(
            job,
            content,
            store.preferences,
            customDraftNote
          );
          updateJob(job.id, (current) => ({
            ...current,
            emailSubject: fallbackDraft.subject,
            emailBody: fallbackDraft.body,
            status: current.status === 'discovered' ? 'drafted' : current.status,
          }));
          setPanelNotice(
            payload.error ||
              'Gemini API quota reached (429) — refreshed your executive Native iOS email template locally instead.'
          );
          onNotify(`Refreshed executive template for ${job.company} (Gemini quota fallback).`);
          return;
        }

        if (!response.ok) {
          throw new Error(payload.error || 'AI drafting failed.');
        }

        updateJob(job.id, (current) => ({
          ...current,
          emailSubject: payload.subject || current.emailSubject,
          emailBody: payload.body || current.emailBody,
          status: current.status === 'discovered' ? 'drafted' : current.status,
        }));
        onNotify(`AI crafted a fresh ${store.preferences.emailTone} email for ${job.company}.`);
        return;
      }

      // Deterministic executive fallback when static hosting is active
      const draft = buildDeterministicProfessionalEmail(
        job,
        content,
        store.preferences,
        customDraftNote
      );
      updateJob(job.id, (current) => ({
        ...current,
        emailSubject: draft.subject,
        emailBody: draft.body,
        status: current.status === 'discovered' ? 'drafted' : current.status,
      }));
      onNotify(`Refreshed tailored executive email template for ${job.company}.`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not regenerate draft email.';
      setPanelError(msg);
    } finally {
      setDraftingId(null);
    }
  };

  const sendSingleJobViaSmtp = async (job: JobOpportunity): Promise<{ ok: boolean; error?: string }> => {
    const exclusion = checkCompanyExclusion(job, activeExcludedEmployers);
    if (exclusion.excluded) {
      return {
        ok: false,
        error: `Blocked by Employer Protection: ${exclusion.reason || 'Current or previous employer.'}`,
      };
    }

    try {
      const headers = await getAdminAuthHeader();
      const response = await fetch('/api/jobs/send-email', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          toEmail: job.hrEmail.trim(),
          subject: job.emailSubject.trim(),
          body: job.emailBody.trim(),
          replyTo: content.profile.email,
          senderName: content.profile.name,
          attachResumePdf: job.attachResumePdf,
          resumeDataUrl: cloudAssets.resumePdf?.dataUrl || undefined,
          resumeFileName: resolvedResumeFileName,
          company: job.company,
          applyUrl: job.applyUrl,
          sourceUrl: job.sourceUrl,
          excludedCompanies: activeExcludedEmployers,
        }),
      });
      const payload = await safeReadJson<{ ok?: boolean; sentAt?: string; error?: string }>(
        response
      );
      if (!response.ok || !payload.ok) {
        return { ok: false, error: payload.error || `Delivery failed (${response.status}).` };
      }

      updateJob(job.id, (current) => ({
        ...current,
        status: 'sent',
        sentAt: payload.sentAt || new Date().toISOString(),
        deliveryChannel: 'smtp',
      }));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Network error sending email.',
      };
    }
  };

  const handleConfirmAndDispatchSmtp = async () => {
    if (!confirmTargets || confirmTargets.length === 0) return;
    setPanelError(null);

    if (confirmTargets.length === 1) {
      const target = confirmTargets[0];
      setConfirmTargets(null);
      setSendingId(target.id);
      const res = await sendSingleJobViaSmtp(target);
      setSendingId(null);
      if (!res.ok) {
        setPanelError(res.error || 'Failed to send email via SMTP.');
        return;
      }
      onNotify(`Application email sent to ${target.company} (${target.hrEmail}).`);
      return;
    }

    // Batch sequential dispatch with live progress & stop control
    const targets = [...confirmTargets];
    setConfirmTargets(null);
    stopBatchRef.current = false;
    setBatchRunning(true);
    const initialProgress: BatchRunItem[] = targets.map((job) => ({
      jobId: job.id,
      company: job.company,
      roleTitle: job.roleTitle,
      hrEmail: job.hrEmail,
      state: 'pending',
    }));
    setBatchProgress(initialProgress);

    let sentCount = 0;
    for (let i = 0; i < targets.length; i++) {
      if (stopBatchRef.current) {
        break;
      }
      const job = targets[i];
      setBatchProgress((prev) =>
        prev
          ? prev.map((row) => (row.jobId === job.id ? { ...row, state: 'sending' } : row))
          : prev
      );

      const result = await sendSingleJobViaSmtp(job);
      if (result.ok) {
        sentCount += 1;
        setCheckedIds((prev) => {
          const next = new Set(prev);
          next.delete(job.id);
          return next;
        });
      }

      setBatchProgress((prev) =>
        prev
          ? prev.map((row) =>
              row.jobId === job.id
                ? {
                    ...row,
                    state: result.ok ? 'sent' : 'failed',
                    detail: result.error,
                  }
                : row
            )
          : prev
      );

      // Polite spacing between consecutive SMTP deliveries to protect sender reputation
      if (i < targets.length - 1 && !stopBatchRef.current) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
      }
    }

    setBatchRunning(false);
    onNotify(`Batch outreach finished: ${sentCount}/${targets.length} application emails sent.`);
  };

  const handleAddManualLead = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setManualError(null);
    if (!manualCompany.trim()) {
      setManualError('Company name is required.');
      return;
    }
    if (!manualRole.trim()) {
      setManualError('Role title is required.');
      return;
    }
    if (manualHrEmail.trim() && !isValidEmailAddress(manualHrEmail)) {
      setManualError('Please enter a valid HR email address (or leave blank to fill later).');
      return;
    }
    const manualExclusion = checkCompanyExclusion(
      {
        company: manualCompany,
        hrEmail: manualHrEmail,
        applyUrl: manualApplyUrl,
      },
      activeExcludedEmployers
    );
    if (manualExclusion.excluded) {
      setManualError(
        `Blocked by Employer Protection: ${manualExclusion.reason}. Remove it from Excluded Companies only if you truly intend to apply.`
      );
      return;
    }

    const created = normalizeJobOpportunity(
      {
        id: `manual-${Date.now()}`,
        company: manualCompany,
        roleTitle: manualRole,
        location: manualLocation || 'India / Remote',
        workMode: 'Hybrid / Remote',
        hrEmail: manualHrEmail.trim(),
        hrContactName: manualHrName.trim(),
        applyUrl: manualApplyUrl.trim(),
        sourceName: 'Manual Lead',
        summary: manualSummary.trim(),
        matchedSkills: ['Swift', 'SwiftUI', 'UIKit', 'Swift Concurrency'],
        whyGoodFit: manualSummary.trim()
          ? `Direct alignment with ${manualCompany.trim()}'s native iOS engineering goals.`
          : '',
        isManual: true,
      },
      0
    );

    const draft = buildDeterministicProfessionalEmail(created, content, store.preferences);
    const fullLead: JobOpportunity = {
      ...created,
      status: 'drafted',
      emailSubject: draft.subject,
      emailBody: draft.body,
    };

    setStore((prev) => ({
      ...prev,
      jobs: [fullLead, ...prev.jobs],
    }));
    setSelectedJobId(fullLead.id);
    setShowAddModal(false);
    setManualCompany('');
    setManualRole('Senior iOS Developer');
    setManualHrEmail('');
    setManualHrName('');
    setManualApplyUrl('');
    setManualSummary('');
    onNotify(`Added ${fullLead.company} and drafted a tailored HR application email.`);
  };

  const handleDeleteJob = (jobId: string) => {
    setStore((prev) => ({
      ...prev,
      jobs: prev.jobs.filter((j) => j.id !== jobId),
    }));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.delete(jobId);
      return next;
    });
    onNotify('Removed job lead from pipeline.');
  };

  const handleCopyEmail = async (job: JobOpportunity) => {
    try {
      const fullText = `To: ${job.hrEmail || '(HR Email)'}\nSubject: ${job.emailSubject}\n\n${job.emailBody}`;
      await navigator.clipboard.writeText(fullText);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2500);
      onNotify('Copied HR application email to clipboard.');
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleExportPipeline = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `job-outreach-pipeline-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Exported Job Automation pipeline JSON.');
  };

  const handleImportPipeline = async (event: ChangeEvent<HTMLInputElement>) => {
    setPanelError(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedJobAutomationStore(text);
      if (!parsed.ok) {
        setPanelError(parsed.error);
        return;
      }
      setStore(parsed.data);
      setSelectedJobId(parsed.data.jobs[0]?.id ?? null);
      setCheckedIds(new Set());
      onNotify(
        `Imported ${parsed.data.jobs.length} job lead${parsed.data.jobs.length === 1 ? '' : 's'} from "${file.name}".`
      );
    } catch {
      setPanelError('Could not read the selected JSON backup file.');
    }
  };

  const selectedReadyBatch = useMemo(
    () =>
      store.jobs.filter(
        (job) =>
          checkedIds.has(job.id) &&
          (job.status === 'discovered' || job.status === 'drafted') &&
          !checkCompanyExclusion(job, activeExcludedEmployers).excluded &&
          isValidEmailAddress(job.hrEmail) &&
          job.emailSubject.trim().length > 0 &&
          job.emailBody.trim().length >= 20
      ),
    [store.jobs, checkedIds, activeExcludedEmployers]
  );

  const toggleSelectAllReady = () => {
    const readyIds = filteredJobs
      .filter(
        (j) =>
          isValidEmailAddress(j.hrEmail) &&
          !checkCompanyExclusion(j, activeExcludedEmployers).excluded &&
          (j.status === 'discovered' || j.status === 'drafted')
      )
      .map((j) => j.id);
    if (readyIds.length === 0) return;
    const allSelected = readyIds.every((id) => checkedIds.has(id));
    setCheckedIds(allSelected ? new Set() : new Set(readyIds));
  };

  const selectedJobExclusion = useMemo(
    () =>
      selectedJob
        ? checkCompanyExclusion(selectedJob, activeExcludedEmployers)
        : { excluded: false, matchedRule: null, reason: null },
    [selectedJob, activeExcludedEmployers]
  );

  const selectedWordCount = selectedJob
    ? selectedJob.emailBody.trim().split(/\s+/).filter(Boolean).length
    : 0;

  const selectedSkillOverlap = selectedJob
    ? computeSkillOverlap(selectedJob.matchedSkills, portfolioSkills)
    : null;

  return (
    <div className="space-y-8" data-testid="admin-jobs-panel">
      {/* 1. Primary Focal Anchor: AI Job Discovery & Automation Criteria */}
      <section className={ADMIN_LIST_CARD_CLASS} aria-labelledby="job-automation-heading">
        <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-start justify-between gap-6 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="font-semibold text-[#0066CC] dark:text-sky-400">
                Job Discovery &amp; HR Outreach
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                {content.liveApps.length} Live Apps · {portfolioSkills.length} Skills Synced
              </span>
              {capabilities.checked && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span
                    className={
                      capabilities.smtpConfigured
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {capabilities.smtpConfigured
                      ? `Direct SMTP Ready (${capabilities.smtpFrom})`
                      : 'Gmail Compose / Mail App Ready'}
                  </span>
                </>
              )}
            </div>

            <h2
              id="job-automation-heading"
              className="mt-1.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50 text-balance"
            >
              Find matching Native iOS roles and send tailored HR applications
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Searches verified trusted sources only — official company career websites &amp; ATS
              portals (Greenhouse, Lever, Ashby, SmartRecruiters, Workday) plus LinkedIn, Indeed,
              Naukri, and Wellfound — matched to {content.profile.name}&rsquo;s 6+ years of Native
              iOS experience (excluding Flutter-only roles and third-party scrapers).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {capabilities.smtpConfigured && (
              <button
                type="button"
                disabled={verifyingSmtp}
                onClick={handleVerifySmtp}
                className={`${ADMIN_SECONDARY_BTN_CLASS} disabled:opacity-60`}
              >
                {verifyingSmtp ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Checking SMTP…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Verify SMTP</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              disabled={verifyingAi || !capabilities.serverReachable}
              onClick={handleVerifyAi}
              className={`${ADMIN_SECONDARY_BTN_CLASS} disabled:opacity-60`}
            >
              {verifyingAi ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Checking AI…</span>
                </>
              ) : (
                <>
                  <Sparkles
                    className={`w-3.5 h-3.5 ${
                      capabilities.aiDiscoveryAvailable
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Verify Gemini AI</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Lead</span>
            </button>
            <button
              type="button"
              disabled={discovering}
              onClick={handleDiscoverJobs}
              className={`${ADMIN_PRIMARY_BTN_CLASS} disabled:opacity-60`}
            >
              {discovering ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Searching Live Jobs…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Find Matching Jobs</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Search & Outreach Preferences Form */}
        <div className="p-6 sm:px-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4">
            <label htmlFor="jobs-target-roles" className={ADMIN_LABEL_CLASS}>
              Target Roles
            </label>
            <input
              id="jobs-target-roles"
              type="text"
              value={store.preferences.targetRoles}
              onChange={(e) =>
                setStore((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, targetRoles: e.target.value },
                }))
              }
              className={`${ADMIN_INPUT_CLASS} mt-1.5`}
              placeholder="Senior iOS Developer, Lead iOS Engineer..."
            />
          </div>

          <div className="lg:col-span-4">
            <label htmlFor="jobs-locations" className={ADMIN_LABEL_CLASS}>
              Preferred Locations
            </label>
            <input
              id="jobs-locations"
              type="text"
              value={store.preferences.locations}
              onChange={(e) =>
                setStore((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, locations: e.target.value },
                }))
              }
              className={`${ADMIN_INPUT_CLASS} mt-1.5`}
              placeholder="Mohali, Chandigarh, Bengaluru, Remote India"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="jobs-notice" className={ADMIN_LABEL_CLASS}>
              Notice Period
            </label>
            <input
              id="jobs-notice"
              type="text"
              value={store.preferences.noticePeriod}
              onChange={(e) =>
                setStore((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, noticePeriod: e.target.value },
                }))
              }
              className={`${ADMIN_INPUT_CLASS} mt-1.5`}
              placeholder="Immediate / 30 Days"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="jobs-portfolio-url" className={ADMIN_LABEL_CLASS}>
              Portfolio URL
            </label>
            <input
              id="jobs-portfolio-url"
              type="url"
              value={store.preferences.portfolioUrl}
              onChange={(e) =>
                setStore((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, portfolioUrl: e.target.value },
                }))
              }
              className={`${ADMIN_INPUT_CLASS} mt-1.5`}
              placeholder="https://zapmon.github.io/maheshgiri/"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-12">
            <label htmlFor="jobs-keywords" className={ADMIN_LABEL_CLASS}>
              Priority Skills &amp; Stack Keywords (used for live job matching)
            </label>
            <input
              id="jobs-keywords"
              type="text"
              value={store.preferences.keywords}
              onChange={(e) =>
                setStore((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, keywords: e.target.value },
                }))
              }
              className={`${ADMIN_INPUT_CLASS} mt-1.5`}
              placeholder="Swift, SwiftUI, UIKit, Swift Concurrency, Core Bluetooth (BLE), IoT, CallKit"
            />
          </div>

          <div className="lg:col-span-4 flex flex-wrap items-center gap-3 pt-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Work Mode
            </span>
            <div
              role="group"
              aria-label="Filter work mode"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              {WORK_MODE_OPTIONS.map((opt) => {
                const active = store.preferences.workMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setStore((prev) => ({
                        ...prev,
                        preferences: { ...prev.preferences, workMode: opt.id },
                      }))
                    }
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#1A2333] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-wrap items-center gap-3 pt-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Trusted Sources
            </span>
            <div
              role="group"
              aria-label="Trusted job sources filter"
              className="inline-flex flex-wrap items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              {TRUSTED_SOURCE_OPTIONS.map((opt) => {
                const active = (store.preferences.trustedSourcesMode || 'all-trusted') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setStore((prev) => ({
                        ...prev,
                        preferences: { ...prev.preferences, trustedSourcesMode: opt.id },
                      }))
                    }
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#1A2333] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2 flex items-center lg:justify-end gap-4 pt-1">
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportPipeline}
              className="sr-only"
              aria-label="Import Job Automation pipeline JSON"
            />
            <button
              type="button"
              onClick={handleExportPipeline}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>

          <div className="md:col-span-2 lg:col-span-12 flex flex-wrap items-center gap-3 pt-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Email Tone
            </span>
            <div
              role="group"
              aria-label="Outreach email tone"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              {EMAIL_TONE_OPTIONS.map((opt) => {
                const active = store.preferences.emailTone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setStore((prev) => ({
                        ...prev,
                        preferences: { ...prev.preferences, emailTone: opt.id },
                      }))
                    }
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#1A2333] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 1.5 Daily Auto-Scheduler & Current/Previous Employer Protection */}
      <section className={ADMIN_CARD_CLASS} aria-labelledby="auto-scheduler-heading">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Employer Protection Active</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Daily IST · 8:41–9:23 AM</span>
              </span>
            </div>
            <h3
              id="auto-scheduler-heading"
              className="mt-1 font-display text-base font-bold text-slate-950 dark:text-slate-50"
            >
              Daily AI Job Scheduler &amp; Auto-Send Guardrails
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Automatically finds matching Native iOS (Swift / SwiftUI / UIKit) openings, skips
              Flutter-only posts, drafts tailored emails, and dispatches verified HR outreach with
              your Resume PDF—while strictly blocking your current and previous employers across
              company names, email domains, and career links.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={syncingHistory || !capabilities.serverReachable}
              onClick={() => syncSchedulerHistory({ silent: false })}
              className={`${ADMIN_SECONDARY_BTN_CLASS} disabled:opacity-60`}
            >
              {syncingHistory ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Syncing…</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sync Cron Jobs</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={runningScheduler !== null}
              onClick={() => handleRunAutoScheduler(true)}
              className={`${ADMIN_SECONDARY_BTN_CLASS} disabled:opacity-60`}
            >
              {runningScheduler === 'dry' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Running Preview…</span>
                </>
              ) : (
                <>
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dry Run (Preview)</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={runningScheduler !== null}
              onClick={() => handleRunAutoScheduler(false)}
              className={`${ADMIN_PRIMARY_BTN_CLASS} disabled:opacity-60`}
            >
              {runningScheduler === 'live' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Running Auto-Send…</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Run Auto-Scheduler Now</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Employer Blocklist (Auto-synced from Experience + Custom) */}
          <div className="lg:col-span-7 space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="jobs-excluded-companies" className={ADMIN_LABEL_CLASS}>
                  Protected Current &amp; Previous Employers (Never Apply)
                </label>
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {activeExcludedEmployers.length} blocked on server &amp; client
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeExcludedEmployers.map((company) => (
                  <span
                    key={company}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>{company}</span>
                  </span>
                ))}
              </div>
            </div>

            <div>
              <input
                id="jobs-excluded-companies"
                type="text"
                value={store.preferences.excludedCompanies}
                onChange={(e) =>
                  setStore((prev) => ({
                    ...prev,
                    preferences: { ...prev.preferences, excludedCompanies: e.target.value },
                  }))
                }
                placeholder="Add extra companies or domains to block (comma-separated, e.g. Sister Company, @agency.com)…"
                className={`${ADMIN_INPUT_CLASS} text-xs`}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                All employers in your Portfolio Experience section are automatically locked here and
                re-verified on the server before every SMTP email.
              </p>
            </div>
          </div>

          {/* Auto-Send Toggles & Daily Cron Setup */}
          <div className="lg:col-span-5 space-y-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 p-4">
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={store.preferences.autoSendEnabled}
                  onChange={(e) =>
                    setStore((prev) => ({
                      ...prev,
                      preferences: { ...prev.preferences, autoSendEnabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#0066CC]"
                />
                <span>Auto-send verified HR emails via SMTP</span>
              </label>
              <select
                aria-label="Max auto-sends per run"
                value={store.preferences.maxAutoSendsPerRun}
                onChange={(e) =>
                  setStore((prev) => ({
                    ...prev,
                    preferences: {
                      ...prev.preferences,
                      maxAutoSendsPerRun: Number(e.target.value) || 5,
                    },
                  }))
                }
                className="rounded-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value={3}>Max 3 / run</option>
                <option value={5}>Max 5 / run</option>
                <option value={8}>Max 8 / run</option>
                <option value={10}>Max 10 / run</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={store.preferences.sendDailySummaryEmail}
                onChange={(e) =>
                  setStore((prev) => ({
                    ...prev,
                    preferences: {
                      ...prev.preferences,
                      sendDailySummaryEmail: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#0066CC]"
              />
              <span>Email daily summary digest to {content.profile.email}</span>
            </label>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-2 text-[11px]">
              <span
                className={
                  capabilities.schedulerSecretConfigured
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {capabilities.schedulerSecretConfigured
                  ? 'Daily Cron Secret Configured'
                  : 'Add JOB_SCHEDULER_SECRET for daily GitHub cron'}
              </span>
              <button
                type="button"
                onClick={() => setShowCronSetup((prev) => !prev)}
                className="font-semibold text-[#0066CC] dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                {showCronSetup ? 'Hide Cron Setup' : 'Cron Setup Guide'}
              </button>
            </div>
          </div>
        </div>

        {store.lastSchedulerRun && (
          <div className="mt-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Last {store.lastSchedulerRun.dryRun ? 'Dry Run' : 'Auto-Scheduler Run'}:
              </strong>{' '}
              {new Date(store.lastSchedulerRun.runAt).toLocaleString()}
              {store.lastSchedulerRun.discoverySource === 'official-career-portals' ||
              store.lastSchedulerRun.discoverySource === 'live-job-feeds' ? (
                <span className="ml-2 text-amber-700 dark:text-amber-400 font-medium">
                  · Official Company Career Portals (Gemini 429 fallback)
                </span>
              ) : store.lastSchedulerRun.discoverySource === 'gemini-search' ? (
                <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-medium">
                  · Trusted Portals &amp; Official Sites (Gemini Search)
                </span>
              ) : null}
            </span>
            <span>
              {store.lastSchedulerRun.discoveredCount} safe found ·{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {store.lastSchedulerRun.autoSentCount} auto-sent
              </strong>{' '}
              · {store.lastSchedulerRun.excludedCount} employer blocked ·{' '}
              {store.lastSchedulerRun.skippedNoEmailCount} portal-only
            </span>
          </div>
        )}

        {(store.runHistory ?? []).length > 0 && (
          <div className="mt-3 rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/70 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800/70">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Recent Scheduler Runs ({Math.min((store.runHistory ?? []).length, 5)})
              </span>
              <span className="text-[11px] text-slate-400">
                Tracks manual runs, dry previews, and daily cron executions
              </span>
            </div>
            <ul className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-xs tabular-nums">
              {(store.runHistory ?? []).slice(0, 5).map((run) => {
                const triggerLabel =
                  run.triggerSource === 'github-schedule'
                    ? 'GitHub Cron'
                    : run.triggerSource === 'github-manual'
                      ? 'GitHub Manual'
                      : run.triggerSource === 'server-cron'
                        ? 'Server Cron'
                        : run.triggerSource === 'external-cron'
                          ? 'External Cron'
                          : 'Admin Manual';
                return (
                  <li
                    key={`${run.runAt}-${run.dryRun ? 'dry' : 'live'}`}
                    className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700 dark:text-slate-300">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {new Date(run.runAt).toLocaleString()}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-[11px] font-medium text-[#0066CC] dark:text-sky-400">
                        {triggerLabel} ({run.dryRun ? 'Dry Run' : 'Live'})
                      </span>
                      {run.notice && (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 truncate max-w-md">
                          · {run.notice}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                      {run.discoveredCount} found ·{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {run.autoSentCount} sent
                      </strong>{' '}
                      · {run.excludedCount} blocked · {run.skippedNoEmailCount} portal-only
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {latestGithubRun && (
          <div className="mt-3 rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/70 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex flex-wrap items-center gap-2">
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                GitHub Actions Cron:
              </strong>
              <span>
                {new Date(latestGithubRun.updatedAt || latestGithubRun.createdAt).toLocaleString()} (
                {latestGithubRun.event} ·{' '}
                <span
                  className={
                    latestGithubRun.conclusion === 'success'
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : 'text-amber-700 dark:text-amber-400 font-medium'
                  }
                >
                  {latestGithubRun.conclusion || latestGithubRun.status}
                </span>
                )
              </span>
            </span>
            <span className="inline-flex items-center gap-3">
              {(!store.lastSchedulerRun ||
                new Date(latestGithubRun.createdAt).getTime() >
                  new Date(store.lastSchedulerRun.runAt).getTime() + 60_000) && (
                <button
                  type="button"
                  disabled={runningScheduler !== null}
                  onClick={() => handleRunAutoScheduler(true)}
                  className="font-semibold text-[#0066CC] dark:text-sky-400 hover:underline disabled:opacity-50"
                >
                  Load Latest Openings Here
                </button>
              )}
              {latestGithubRun.htmlUrl && (
                <a
                  href={latestGithubRun.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <span>View Run Log</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </span>
          </div>
        )}

        {showCronSetup && (
          <div className="mt-4 rounded-xl bg-slate-950 text-slate-200 border border-slate-800 p-4 text-xs space-y-2 leading-relaxed">
            <p className="font-semibold text-white">
              Automatic Daily Run at 9:00 AM IST (Reliable External Cron + GitHub Actions)
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
              <li>
                <strong>Republish this app in AI Studio</strong> first so the live server runs the
                latest scheduler, run history tracking, and human outreach templates.
              </li>
              <li>
                In GitHub{' '}
                <strong>Zapmon/maheshgiri → Actions → Daily AI Job Automation &amp; Auto-Send</strong>,
                open the <code className="text-sky-300">...</code> menu and click{' '}
                <strong>Disable workflow</strong> → <strong>Enable workflow</strong> so GitHub
                re-registers the 3 IST cron slots (<strong>8:41, 9:01, and 9:23 AM IST</strong>).
              </li>
              <li>
                <strong>100% Reliable 9:00 AM IST Trigger (Recommended):</strong> Because GitHub
                Actions’ free shared cron queue can drop scheduled slots and Cloud Run sleeps when
                idle, create a free daily <strong>09:00 Asia/Kolkata</strong> job on{' '}
                <code className="text-sky-300">cron-job.org</code> sending{' '}
                <code className="text-sky-300">
                  POST https://mahesh-giri-senior-ios-flutter-developer.ai.studio/api/jobs/scheduled-run
                </code>{' '}
                with header{' '}
                <code className="text-sky-300">Authorization: Bearer &lt;JOB_SCHEDULER_SECRET&gt;</code>{' '}
                and JSON body{' '}
                <code className="text-sky-300">
                  {`{"triggerSource":"external-cron","autoSend":true,"dryRun":false,"maxAutoSends":5,"sendSummaryEmail":true}`}
                </code>
                .
              </li>
            </ol>
          </div>
        )}
      </section>

      {panelNotice && (
        <div
          role="status"
          className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 px-4 py-3 flex items-start justify-between gap-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200"
        >
          <span className="inline-flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{panelNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setPanelNotice(null)}
            aria-label="Dismiss notice"
            className="text-amber-600 hover:text-amber-900 dark:hover:text-amber-200"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {panelError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 px-4 py-3 flex items-start justify-between gap-3 text-xs leading-relaxed text-rose-800 dark:text-rose-200"
        >
          <span className="inline-flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{panelError}</span>
          </span>
          <button
            type="button"
            onClick={() => setPanelError(null)}
            aria-label="Dismiss error"
            className="text-rose-500 hover:text-rose-800 dark:hover:text-rose-200"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Batch Progress Strip (visible during/after batch SMTP send) */}
      {batchProgress && (
        <section className={ADMIN_CARD_CLASS} aria-label="Batch outreach delivery progress">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                {batchRunning ? 'Sending Batch Applications…' : 'Batch Outreach Summary'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {batchProgress.filter((b) => b.state === 'sent').length} sent ·{' '}
                {batchProgress.filter((b) => b.state === 'failed').length} failed ·{' '}
                {batchProgress.length} total
              </p>
            </div>
            {batchRunning ? (
              <button
                type="button"
                onClick={() => {
                  stopBatchRef.current = true;
                }}
                className={ADMIN_DANGER_BTN_CLASS}
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop Batch</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setBatchProgress(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <span>Dismiss</span>
              </button>
            )}
          </div>
          <ul className="mt-3 divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
            {batchProgress.map((item) => (
              <li key={item.jobId} className="py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.company}
                  </span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="text-slate-600 dark:text-slate-400">{item.hrEmail}</span>
                  {item.detail && (
                    <p className="text-rose-600 dark:text-rose-400 mt-0.5">{item.detail}</p>
                  )}
                </div>
                <span className="shrink-0 font-medium">
                  {item.state === 'sending' && (
                    <span className="inline-flex items-center gap-1.5 text-[#0066CC] dark:text-sky-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Sending
                    </span>
                  )}
                  {item.state === 'sent' && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Sent
                    </span>
                  )}
                  {item.state === 'failed' && (
                    <span className="text-rose-600 dark:text-rose-400">Failed</span>
                  )}
                  {item.state === 'pending' && (
                    <span className="text-slate-400">Queued</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 2. Unified Single-Elevation Pipeline KPI Strip */}
      <section aria-label="Outreach pipeline metrics" className={ADMIN_LIST_CARD_CLASS}>
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800/80">
          {(
            [
              {
                id: 'all' as QueueFilter,
                label: 'Matched Openings',
                value: metrics.total,
                hint: 'Active leads in pipeline',
              },
              {
                id: 'ready' as QueueFilter,
                label: 'Ready to Send',
                value: metrics.ready,
                hint: 'Verified HR email + draft',
              },
              {
                id: 'sent' as QueueFilter,
                label: 'Applications Sent',
                value: metrics.sent,
                hint: 'Delivered to hiring teams',
              },
              {
                id: 'interviews' as QueueFilter,
                label: 'Replies & Interviews',
                value: metrics.interviews,
                hint: 'Active HR conversations',
              },
            ]
          ).map((kpi) => {
            const active = queueFilter === kpi.id;
            return (
              <button
                key={kpi.id}
                type="button"
                onClick={() => setQueueFilter(kpi.id)}
                className={`p-5 text-left transition-colors ${
                  active
                    ? 'bg-[#0066CC]/[0.05] dark:bg-sky-500/[0.08]'
                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                }`}
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </p>
                <p className="mt-1.5 font-display text-2xl font-bold text-slate-950 dark:text-slate-50 tabular-nums">
                  {kpi.value}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{kpi.hint}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Master-Detail Outreach Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Job Leads Queue */}
        <div className={`lg:col-span-5 ${ADMIN_LIST_CARD_CLASS}`}>
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-slate-50">
                {queueFilter === 'archived' ? 'Archived Leads' : 'Job Leads Queue'}
              </h3>
              <div className="flex items-center gap-2.5 text-xs">
                {metrics.archived > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setQueueFilter((prev) => (prev === 'archived' ? 'all' : 'archived'))
                    }
                    className="font-medium text-slate-500 hover:text-[#0066CC] dark:text-slate-400 dark:hover:text-sky-400"
                  >
                    {queueFilter === 'archived'
                      ? 'Back to active'
                      : `Archived (${metrics.archived})`}
                  </button>
                )}
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredJobs.length} shown
                </span>
              </div>
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="Search company, role, location, HR email…"
                aria-label="Filter job leads"
                className={`${ADMIN_INPUT_CLASS} pl-9 py-2 text-xs`}
              />
            </div>

            {filteredJobs.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={toggleSelectAllReady}
                  className="text-xs font-medium text-[#0066CC] dark:text-sky-400 hover:underline"
                >
                  Select ready leads
                </button>
                {selectedReadyBatch.length > 0 && (
                  <button
                    type="button"
                    disabled={!capabilities.smtpConfigured || batchRunning}
                    onClick={() => setConfirmTargets(selectedReadyBatch)}
                    title={
                      capabilities.smtpConfigured
                        ? 'Review and send selected applications via SMTP'
                        : 'Configure SMTP_* secrets to enable direct batch sending'
                    }
                    className={`${ADMIN_PRIMARY_BTN_CLASS} py-1.5 px-3 text-xs disabled:opacity-50`}
                  >
                    <Send className="w-3 h-3" aria-hidden="true" />
                    <span>Send Batch ({selectedReadyBatch.length})</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {filteredJobs.length === 0 ? (
            <div className="p-8 text-center">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="mt-3 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                No job leads in this view yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Click <strong>Find Matching Jobs</strong> to search live openings for your Native iOS
                stack, or add a specific hiring company manually.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-[680px] overflow-y-auto">
              {filteredJobs.map((job) => {
                const isSelected = selectedJob?.id === job.id;
                const hasValidEmail = isValidEmailAddress(job.hrEmail);
                const isBatchEligible =
                  hasValidEmail && (job.status === 'discovered' || job.status === 'drafted');
                const isChecked = isBatchEligible && checkedIds.has(job.id);
                return (
                  <li
                    key={job.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-[#0066CC]/[0.06] dark:bg-sky-500/[0.10]'
                        : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/35'
                    }`}
                  >
                    <div className="px-4 py-3.5 flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={!isBatchEligible}
                        title={
                          isBatchEligible
                            ? 'Select for batch SMTP outreach'
                            : !hasValidEmail
                              ? 'Add a valid HR email first'
                              : 'Already sent or archived (excluded from batch sends to prevent duplicates)'
                        }
                        aria-label={`Select ${job.company} for batch outreach`}
                        onChange={(e) => {
                          setCheckedIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(job.id);
                            else next.delete(job.id);
                            return next;
                          });
                        }}
                        className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#0066CC] focus:ring-[#0066CC] disabled:opacity-35"
                      />

                      <button
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="font-display text-sm font-bold text-slate-950 dark:text-slate-50 truncate">
                            {job.company}
                          </p>
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${
                              job.status === 'sent' || job.status === 'interview' || job.status === 'replied'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : hasValidEmail
                                  ? 'text-[#0066CC] dark:text-sky-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {STATUS_LABELS[job.status]}
                          </span>
                        </div>

                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate mt-0.5">
                          {job.roleTitle}
                        </p>

                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {job.sourceName ? `${job.sourceName} · ` : ''}
                          {job.location}
                          {' · '}
                          {hasValidEmail ? job.hrEmail : 'Portal / HR email'}
                        </p>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Column: Professional Email Composer & HR Outreach Studio */}
        <div className={`lg:col-span-7 ${ADMIN_CARD_CLASS}`}>
          {!selectedJob ? (
            <div className="py-12 text-center">
              <Mail className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="mt-3 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Select a job lead to inspect and customize the HR email
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Every outreach email is tailored to the target company using your shipped iOS work,
                Swift / SwiftUI experience, and Resume PDF.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Selected Job Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedJob.company}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedJob.location}</span>
                    {selectedJob.workMode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedJob.workMode}</span>
                      </>
                    )}
                    {selectedJob.sourceName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {selectedJob.sourceName}
                        </span>
                      </>
                    )}
                    {selectedJob.salaryRange && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{selectedJob.salaryRange}</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-950 dark:text-slate-50">
                    {selectedJob.roleTitle}
                  </h3>
                  {selectedJob.summary && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedJob.summary}
                    </p>
                  )}
                  {selectedSkillOverlap && selectedJob.matchedSkills.length > 0 && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Stack fit ({selectedSkillOverlap.scoreLabel}):
                      </span>{' '}
                      {selectedJob.matchedSkills.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {selectedJob.applyUrl && (
                    <a
                      href={selectedJob.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      <span>{selectedJob.sourceName || 'Careers Page'}</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteJob(selectedJob.id)}
                    aria-label={`Remove ${selectedJob.company} lead`}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Recipient HR & Status Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="hr-email-input" className={ADMIN_LABEL_CLASS}>
                    HR / Recruiting Email
                  </label>
                  <input
                    id="hr-email-input"
                    type="email"
                    value={selectedJob.hrEmail}
                    onChange={(e) =>
                      updateJob(selectedJob.id, (j) => ({ ...j, hrEmail: e.target.value }))
                    }
                    placeholder="careers@company.com"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                  {selectedJob.hrEmail.trim() && !isValidEmailAddress(selectedJob.hrEmail) && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      Enter a valid email address
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="hr-name-input" className={ADMIN_LABEL_CLASS}>
                    HR / Hiring Manager Name
                  </label>
                  <input
                    id="hr-name-input"
                    type="text"
                    value={selectedJob.hrContactName}
                    onChange={(e) =>
                      updateJob(selectedJob.id, (j) => ({ ...j, hrContactName: e.target.value }))
                    }
                    placeholder="Optional (e.g. Priya Sharma)"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>

                <div>
                  <label htmlFor="job-status-select" className={ADMIN_LABEL_CLASS}>
                    Application Status
                  </label>
                  <select
                    id="job-status-select"
                    value={selectedJob.status}
                    onChange={(e) =>
                      updateJob(selectedJob.id, (j) => ({
                        ...j,
                        status: e.target.value as JobOutreachStatus,
                        sentAt:
                          e.target.value === 'sent' && !j.sentAt
                            ? new Date().toISOString()
                            : j.sentAt,
                      }))
                    }
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  >
                    {Object.entries(STATUS_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* AI Tailoring Note + Regenerate Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  value={customDraftNote}
                  onChange={(e) => setCustomDraftNote(e.target.value)}
                  placeholder="Optional focus note for AI (e.g. highlight BLE + IoT apps or immediate joining)…"
                  aria-label="Custom angle for email drafting"
                  className={`${ADMIN_INPUT_CLASS} flex-1 py-2 text-xs`}
                />
                <button
                  type="button"
                  disabled={draftingId === selectedJob.id}
                  onClick={() => handleRegenerateDraft(selectedJob)}
                  className={`${ADMIN_SECONDARY_BTN_CLASS} shrink-0 disabled:opacity-60`}
                >
                  {draftingId === selectedJob.id ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Drafting…</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {capabilities.aiDiscoveryAvailable ? 'Tailor with AI' : 'Refresh Template'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Subject & Professional Email Body */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="outreach-subject" className={ADMIN_LABEL_CLASS}>
                    Email Subject
                  </label>
                  <input
                    id="outreach-subject"
                    type="text"
                    value={selectedJob.emailSubject}
                    onChange={(e) =>
                      updateJob(selectedJob.id, (j) => ({ ...j, emailSubject: e.target.value }))
                    }
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs font-medium`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="outreach-body" className={ADMIN_LABEL_CLASS}>
                      Professional Application Email
                    </label>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {selectedWordCount} words
                    </span>
                  </div>
                  <textarea
                    id="outreach-body"
                    rows={12}
                    value={selectedJob.emailBody}
                    onChange={(e) =>
                      updateJob(selectedJob.id, (j) => ({ ...j, emailBody: e.target.value }))
                    }
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs leading-relaxed font-sans resize-y`}
                  />
                </div>

                {/* Resume PDF Attachment Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 px-3.5 py-2.5">
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={selectedJob.attachResumePdf}
                      onChange={(e) =>
                        updateJob(selectedJob.id, (j) => ({
                          ...j,
                          attachResumePdf: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#0066CC]"
                    />
                    <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      Attach Resume PDF ({resolvedResumeFileName})
                    </span>
                  </label>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {cloudAssets.resumePdf ? 'Cloud PDF' : 'Default PDF'}
                    </span>
                    <a
                      href={resolvedResumeHref}
                      download={resolvedResumeFileName}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0066CC] dark:text-sky-400 hover:underline"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      <span>Download PDF</span>
                    </a>
                  </div>
                </div>

                {/* Private Recruiter / Interview Follow-up Notes */}
                <div>
                  <label htmlFor="job-private-notes" className={ADMIN_LABEL_CLASS}>
                    Private Follow-up Notes (recruiter calls, CTC, interview dates)
                  </label>
                  <input
                    id="job-private-notes"
                    type="text"
                    value={selectedJob.notes}
                    onChange={(e) =>
                      updateJob(selectedJob.id, (j) => ({ ...j, notes: e.target.value }))
                    }
                    placeholder="e.g. Follow up Friday, HR asked for expected CTC…"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>
              </div>

              {/* Real Dispatch Actions */}
              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
                {selectedJob.sentAt && (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Last sent on {new Date(selectedJob.sentAt).toLocaleString()}
                    {selectedJob.deliveryChannel ? ` via ${selectedJob.deliveryChannel}` : ''}.
                  </p>
                )}

                {selectedJobExclusion.excluded && (
                  <div
                    role="alert"
                    className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Blocked by Employer Protection:</strong> {selectedJobExclusion.reason}.
                      Outbound SMTP sending is disabled for current and previous employers.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {capabilities.smtpConfigured && (
                    <button
                      type="button"
                      disabled={
                        batchRunning ||
                        selectedJobExclusion.excluded ||
                        !isValidEmailAddress(selectedJob.hrEmail) ||
                        sendingId === selectedJob.id ||
                        !selectedJob.emailSubject.trim() ||
                        selectedJob.emailBody.trim().length < 20
                      }
                      onClick={() => setConfirmTargets([selectedJob])}
                      className={`${ADMIN_PRIMARY_BTN_CLASS} disabled:opacity-50`}
                    >
                      {sendingId === selectedJob.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Sending…</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {selectedJob.status === 'sent' ||
                            selectedJob.status === 'replied' ||
                            selectedJob.status === 'interview'
                              ? 'Re-send via SMTP'
                              : 'Send via SMTP'}
                          </span>
                        </>
                      )}
                    </button>
                  )}

                  <a
                    href={
                      isValidEmailAddress(selectedJob.hrEmail)
                        ? buildGmailComposeUrl({
                            to: selectedJob.hrEmail,
                            subject: selectedJob.emailSubject,
                            body: selectedJob.emailBody,
                          })
                        : undefined
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-disabled={!isValidEmailAddress(selectedJob.hrEmail)}
                    onClick={(e) => {
                      if (!isValidEmailAddress(selectedJob.hrEmail)) {
                        e.preventDefault();
                        setPanelError('Please enter a valid HR email address first.');
                        return;
                      }
                      setPendingExternalConfirm({ jobId: selectedJob.id, channel: 'gmail-web' });
                      onNotify(
                        `Opened Gmail compose for ${selectedJob.company} — attach your Resume PDF before hitting Send.`
                      );
                    }}
                    className={`${
                      capabilities.smtpConfigured
                        ? ADMIN_SECONDARY_BTN_CLASS
                        : ADMIN_PRIMARY_BTN_CLASS
                    } ${!isValidEmailAddress(selectedJob.hrEmail) ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open in Gmail</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>

                  <a
                    href={
                      isValidEmailAddress(selectedJob.hrEmail)
                        ? buildOutreachMailtoUrl({
                            to: selectedJob.hrEmail,
                            subject: selectedJob.emailSubject,
                            body: selectedJob.emailBody,
                          })
                        : undefined
                    }
                    aria-disabled={!isValidEmailAddress(selectedJob.hrEmail)}
                    onClick={(e) => {
                      if (!isValidEmailAddress(selectedJob.hrEmail)) {
                        e.preventDefault();
                        setPanelError('Please enter a valid HR email address first.');
                        return;
                      }
                      const mailtoHref = buildOutreachMailtoUrl({
                        to: selectedJob.hrEmail,
                        subject: selectedJob.emailSubject,
                        body: selectedJob.emailBody,
                      });
                      if (mailtoHref.length > 1900) {
                        onNotify(
                          'Email is long for some desktop mail apps — if truncated, use Copy Email or Open in Gmail.'
                        );
                      }
                      setPendingExternalConfirm({ jobId: selectedJob.id, channel: 'mailto' });
                    }}
                    className={`${ADMIN_SECONDARY_BTN_CLASS} ${
                      !isValidEmailAddress(selectedJob.hrEmail) ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    <span>Mail App</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopyEmail(selectedJob)}
                    className={ADMIN_SECONDARY_BTN_CLASS}
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400" aria-hidden="true" />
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

                {pendingExternalConfirm && pendingExternalConfirm.jobId === selectedJob.id && (
                  <div className="rounded-xl bg-[#0066CC]/[0.06] dark:bg-sky-500/[0.10] border border-[#0066CC]/20 dark:border-sky-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-slate-700 dark:text-slate-200">
                      {pendingExternalConfirm.channel === 'gmail-web'
                        ? 'Gmail compose opened. Remember to attach your Resume PDF before hitting Send.'
                        : 'Mail app opened. Remember to attach your Resume PDF before sending.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        updateJob(selectedJob.id, (j) => ({
                          ...j,
                          status: 'sent',
                          sentAt: new Date().toISOString(),
                          deliveryChannel: pendingExternalConfirm.channel,
                        }));
                        setPendingExternalConfirm(null);
                        onNotify(`Marked ${selectedJob.company} application as Sent.`);
                      }}
                      className="font-semibold text-[#0066CC] dark:text-sky-400 hover:underline shrink-0"
                    >
                      Mark as Sent
                    </button>
                  </div>
                )}

                {!capabilities.smtpConfigured && capabilities.checked && (
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    For 1-click automated background sending with PDF resume attachment (including
                    batch sends), configure <code className="font-mono">SMTP_HOST</code>,{' '}
                    <code className="font-mono">SMTP_USER</code>, and{' '}
                    <code className="font-mono">SMTP_PASS</code> in server secrets. Meanwhile,{' '}
                    <strong>Open in Gmail</strong> pre-fills the complete HR email immediately.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Grounded Google Search Sources (when available) */}
      {store.lastSources.length > 0 && (
        <section className={ADMIN_CARD_CLASS} aria-label="Grounded job search sources">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-[#0066CC] dark:text-sky-400" aria-hidden="true" />
              <span>Verified Web Search Sources</span>
            </h3>
            {store.lastSearchAt && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                Searched {new Date(store.lastSearchAt).toLocaleString()}
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
            {store.lastSources.slice(0, 10).map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-[#0066CC] dark:hover:text-sky-400 transition-colors max-w-[260px] truncate"
              >
                <span className="truncate">{src.title || src.url}</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Manual Add Lead Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-lead-modal-title"
        >
          <div className={`${ADMIN_CARD_CLASS} w-full max-w-lg max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3
                id="add-lead-modal-title"
                className="font-display text-base font-bold text-slate-950 dark:text-slate-50"
              >
                Add Hiring Company / HR Lead
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddManualLead} className="mt-4 space-y-4">
              {manualError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {manualError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="manual-company" className={ADMIN_LABEL_CLASS}>
                    Company Name
                  </label>
                  <input
                    id="manual-company"
                    type="text"
                    required
                    value={manualCompany}
                    onChange={(e) => setManualCompany(e.target.value)}
                    placeholder="e.g. Swiggy, Razorpay, Zomato"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>

                <div>
                  <label htmlFor="manual-role" className={ADMIN_LABEL_CLASS}>
                    Role Title
                  </label>
                  <input
                    id="manual-role"
                    type="text"
                    required
                    value={manualRole}
                    onChange={(e) => setManualRole(e.target.value)}
                    placeholder="Senior iOS Developer"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="manual-hr-email" className={ADMIN_LABEL_CLASS}>
                    HR / Recruiter Email
                  </label>
                  <input
                    id="manual-hr-email"
                    type="email"
                    value={manualHrEmail}
                    onChange={(e) => setManualHrEmail(e.target.value)}
                    placeholder="hr@company.com"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>

                <div>
                  <label htmlFor="manual-hr-name" className={ADMIN_LABEL_CLASS}>
                    HR Name (Optional)
                  </label>
                  <input
                    id="manual-hr-name"
                    type="text"
                    value={manualHrName}
                    onChange={(e) => setManualHrName(e.target.value)}
                    placeholder="Priya Sharma"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="manual-location" className={ADMIN_LABEL_CLASS}>
                    Location
                  </label>
                  <input
                    id="manual-location"
                    type="text"
                    value={manualLocation}
                    onChange={(e) => setManualLocation(e.target.value)}
                    placeholder="Bengaluru / Remote"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>

                <div>
                  <label htmlFor="manual-apply-url" className={ADMIN_LABEL_CLASS}>
                    Job Link (Optional)
                  </label>
                  <input
                    id="manual-apply-url"
                    type="url"
                    value={manualApplyUrl}
                    onChange={(e) => setManualApplyUrl(e.target.value)}
                    placeholder="https://company.com/careers/ios"
                    className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="manual-summary" className={ADMIN_LABEL_CLASS}>
                  Job Description / Key Requirements (Optional)
                </label>
                <textarea
                  id="manual-summary"
                  rows={3}
                  value={manualSummary}
                  onChange={(e) => setManualSummary(e.target.value)}
                  placeholder="Paste key requirements (SwiftUI, BLE, VoIP, Combine, etc.) so the email highlights matching engineering experience…"
                  className={`${ADMIN_INPUT_CLASS} mt-1.5 text-xs resize-y`}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  <span>Cancel</span>
                </button>
                <button type="submit" className={ADMIN_PRIMARY_BTN_CLASS}>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add &amp; Draft Email</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal Before Sending Real Emails */}
      {confirmTargets && confirmTargets.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-send-modal-title"
        >
          <div className={`${ADMIN_CARD_CLASS} w-full max-w-lg max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3
                id="confirm-send-modal-title"
                className="font-display text-base font-bold text-slate-950 dark:text-slate-50"
              >
                Confirm Sending {confirmTargets.length} Application Email
                {confirmTargets.length === 1 ? '' : 's'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmTargets(null)}
                aria-label="Cancel sending"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Please review the recipient{confirmTargets.length === 1 ? '' : 's'} below. Clicking{' '}
              <strong>Confirm &amp; Send</strong> will dispatch real outreach emails from{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {capabilities.smtpFrom || content.profile.email}
              </span>
              .
            </p>

            <ul className="mt-4 divide-y divide-slate-200/80 dark:divide-slate-800/80 border-y border-slate-200/80 dark:border-slate-800/80 max-h-60 overflow-y-auto text-xs">
              {confirmTargets.map((target) => (
                <li key={target.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-950 dark:text-slate-50">
                      {target.company} · {target.roleTitle}
                    </span>
                    {target.attachResumePdf && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        <FileText className="w-3 h-3" aria-hidden="true" />
                        PDF
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-[#0066CC] dark:text-sky-400">
                    To: {target.hrEmail}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 truncate">
                    Subject: {target.emailSubject}
                  </p>
                  {target.sentAt && (
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      Note: Previously sent on {new Date(target.sentAt).toLocaleString()} — sending
                      again will deliver a follow-up copy.
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmTargets(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmAndDispatchSmtp}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Confirm &amp; Send ({confirmTargets.length})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
