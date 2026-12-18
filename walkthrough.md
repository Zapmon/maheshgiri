# Security Summary

### Reviewed Files
- `/server.ts` — Express server, authentication middleware, rate limiting, Gemini & official ATS discovery, SMTP dispatch, daily IST scheduler, and error handling
- `/src/components/admin/AdminJobsPanel.tsx` — Private admin Job Discovery & HR Outreach workspace
- `/src/utils/jobAutomation.ts` — Pure domain helpers for trusted-source validation, employer protection, human-style email composition, IST schedule checks, and run-history merging
- `/firestore.rules` & `/firestore.rules.test.ts` — Cloud Firestore security rules and structural validation tests
- `/.github/workflows/job-scheduler.yml` — Scheduled daily job automation workflow

### Issues Resolved
| Area | What Was Found | What Changed | Location |
| --- | --- | --- | --- |
| Endpoint Access Control | `/api/jobs/capabilities` returned internal SMTP sender address, scheduler secret status, and run dates without authentication. | Protected `/api/jobs/capabilities` with verified admin Firebase ID token checks and added a minimal public `/api/health` (`{ ok: true }`) probe. Updated the admin panel to send the bearer token when fetching capabilities. | `/server.ts`, `/src/components/admin/AdminJobsPanel.tsx` |
| Auth & Abuse Throttling | Auth checks lacked per-IP failed-attempt lockouts, token length caps, and burst limits on scheduler/job routes. | Added sliding-window rate limiters for failed auth attempts, `/api/jobs/*` API bursts, and `/api/jobs/scheduled-run`, enabled `trust proxy`, and rejected oversized bearer tokens before signature or digest checks. | `/server.ts` |
| Digest & Outbound Email Controls | Daily digest recipient trusted `body.candidateEmail` when env overrides were absent; manual SMTP sends allowed admin addresses; digest lines interpolated raw fields; project names were sent to discovery prompts. | Locked daily digest recipient to the configured owner/SMTP mailbox, blocked outbound outreach emails to admin addresses, sanitized URLs and single-line headers across all digest lines, and removed project names from AI prompts. | `/server.ts`, `/src/components/admin/AdminJobsPanel.tsx` |
| HTTP Headers & Error Handling | Express exposed `X-Powered-By`, missed baseline security headers, and lacked a JSON API error handler for malformed payloads. | Disabled `X-Powered-By`, added `nosniff`, `Referrer-Policy`, `Permissions-Policy`, production HSTS, and `no-store` API caching, plus a clean JSON error handler that avoids stack traces. | `/server.ts` |
| Firestore Array Validation | Array validation helpers (`isBoundedStringList`, `isValidProofMetricsList`) checked only index `0`, leaving items `1..N` unchecked. | Expanded element validation up to indices `0..4` for string lists and `0..7` for profile proof metric objects, backed by unit tests. | `/firestore.rules`, `/firestore.rules.test.ts` |
| Run Visibility & Queue Sync | Running the scheduler manually could hide new portal leads behind active filters, fail to select newly added items reliably under batched state updates, and overwrite/omit run history entries. | Persisted `runHistory` with trigger attribution (`Admin Manual`, `GitHub Cron`, `Server Cron`), auto-reset queue filters/search on new runs, refreshed non-sent queued leads, and added a **Recent Scheduler Runs** list. | `/src/utils/jobAutomation.ts`, `/server.ts`, `/src/components/admin/AdminJobsPanel.tsx` |

### Safeguards Verified
| Safeguard | Outcome | Scope |
| --- | --- | --- |
| Server-Side Auth Verification | Active | Admin routes verify Google RS256 signatures, issuer/audience, expiration, verified email, and admin email allowlist; cron calls use SHA-256 constant-time secret comparison. |
| Employer Protection | Active | Blocks current and previous employers across company names, HR email domains, and apply URLs on discovery, manual entry, and final server SMTP dispatch. |
| Trusted Job Source Enforcement | Active | Restricts discovered jobs to official company career sites/ATS portals and major portals, blocking third-party aggregators and Flutter-only roles. |
| HTTP Security Headers & Secrets Isolation | Active | Private keys (`GEMINI_API_KEY`, `SMTP_PASS`, `JOB_SCHEDULER_SECRET`) stay strictly server-side; `/api/*` disables caching; dependency audit reported 0 vulnerabilities. |

---

## PoC Verification

### Verification Environment
- **Local Server**: `http://127.0.0.1:3000` (Express + TypeScript + Vite middleware)
- **Automated Test Runner**: `npx --yes tsx --test src/utils/*.test.ts firestore.rules.test.ts`
- **Live HTTP Checks**: `curl` probes after server restart for auth enforcement, rate-limiting headers, clean error JSON, and UI browser render via Playwright.

### Scenario 1: Unauthenticated Capabilities Disclosure Blocked
1. An unauthenticated HTTP `GET` request is sent to `http://127.0.0.1:3000/api/jobs/capabilities`.
2. Before the fix, the endpoint returned HTTP `200` with `smtpFrom`, `smtpHost`, and internal scheduler state.
3. After the fix, `requireAdminAuth` intercepts the request and returns HTTP `401` with `{ "error": "Admin authentication required. Please sign in with your authorized Google account." }`, while `GET /api/health` returns `{ "ok": true }` with `X-Content-Type-Options: nosniff` and no `X-Powered-By` header.

### Scenario 2: Malformed JSON Request Handling
1. An HTTP `POST` request with `Content-Type: application/json` and invalid JSON body `{broken` is sent to `/api/jobs/discover`.
2. The Express JSON error handler catches the parser `SyntaxError` and responds with HTTP `400` and `{ "error": "Invalid JSON request body." }`, preventing HTML stack-trace output.

### Scenario 3: Failed Auth Brute-Force Rate Limiting
1. Repeated requests with missing or invalid `Authorization: Bearer` tokens to protected `/api/jobs/*` endpoints are tracked per client IP in `authFailureLimiter`.
2. After 15 failed attempts inside a 15-minute window, subsequent requests are rejected immediately with HTTP `429` and a `Retry-After` header before performing JWT signature verification or secret hashing.

### Scenario 4: Admin Run History & Filter Visibility
1. After running `Dry Run (Preview)` or `Run Auto-Scheduler Now`, `executeScheduledJobAutomation` returns `runSummary` (with `triggerSource`) and `runHistory`, and refreshes queued `drafted` leads via `mergeScheduledJobsIntoQueue`.
2. `AdminJobsPanel` clears active queue filters (`All` / empty search), persists `runHistory` via `mergeRunSummaries`, and displays each execution inside **Recent Scheduler Runs**, even when `0` new matching roles were found.

### Scenario 5: Firestore Multi-Item List Validation
1. `firestore.rules.test.ts` confirms `isBoundedStringList` checks elements `0..4` and `isValidProofMetricsList` validates metric objects `0..7` in addition to top-level `hasAll`/`hasOnly`, timestamp immutability, and `email_verified == true` admin gating.
