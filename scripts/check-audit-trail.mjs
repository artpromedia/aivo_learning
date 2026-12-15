#!/usr/bin/env node
/**
 * check-audit-trail.mjs
 *
 * Audit-emission auditor for mutating HTTP routes. Every POST/PUT/PATCH/DELETE
 * handler in services/<svc>/src/routes/**.ts and apps/web/src/app/api/**
 * /route.ts is inspected for an audit-event emission call.
 *
 * Why this matters: hash-chained `audit_events` / `admin_audit_log` /
 * `district_activity_log` rows are how we prove WHO did WHAT in compliance
 * dashboards (SOC2 / FERPA / COPPA evidence). A mutating route that silently
 * skips its audit emit will make tamper-evidence and admin activity feeds
 * incomplete and is a non-starter for the trust review.
 *
 * Detection — accepted emit shapes (any of these in the handler body or via
 * a helper call defined in the same file passes the audit-emit check):
 *   - auditClient.* / new AuditClient(...)
 *   - auditLog(...) / appendAudit(...) / logAuditEvent(...)
 *   - audit.emit(...) / audit.write(...) / audit.append(...)
 *   - recordAudit(...) / writeAudit(...)
 *   - emit<X>Audit(...)  — billing/tutor/comms/admin/etc service-specific
 *     emitters (e.g. emitBillingAudit, emitCommsAudit, emitTutorAudit,
 *     emitScimAudit, emitAuditEvent, emitFamilyAudit, emitTenantAudit)
 *   - append<X>Audit(...) — e.g. appendPlatformStaffAudit
 *   - record<X> / log<X> in-file helpers whose body itself appendAudit()s
 *     (e.g. logBoth, logKeyAction, audit() shim in admin-svc/identity-svc)
 *   - AuditTrail.write(...) / AuditEvent.create(...)
 *   - outbox.audit(...) / outbox.emit("audit", ...) / outbox.publish("audit"
 *   - audited(...) Fastify route-option wrapper (tenant-svc/audit-client)
 *   - viaService(...) / viaServiceWrite(...) in apps/web BFF routes — the
 *     downstream service owns the audit emission, the BFF is just transport.
 *
 * Severity:
 *   P0 — Sensitive route (billing / subscription / invitation / consent /
 *        mfa / impersonation / sso / scim / dsar / retention / role-grant /
 *        access-grant / tenant / school / classroom roster / user PII edit)
 *        has NO audit emit. These are the compliance-must-have surfaces.
 *   P2 — Mutating-but-not-sensitive route with no audit emit.
 *
 * Scope:
 *   services/<svc>/src/routes/**.ts         (Fastify / Hono / Express handlers)
 *   apps/web/src/app/api/** /route.ts       (Next.js BFF route handlers)
 *   apps/{platform-admin,help-center,shop}/src/app/** /route.ts
 *                                           (their Next.js route handlers; their
 *                                           exemptions are listed per app)
 *
 * Conventions: see scripts/check-rbac-audit.mjs for the in-repo style this
 * script extends (plain ESM, node-only, deterministic output).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    omit the leading scan banner
 *
 * Exit codes: 1 if any P0/P1 finding, 0 otherwise.
 *
 * Always writes machine-readable findings to .sweep/findings-audit-trail.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  findNextRouteHandlers,
  NEXT_ROUTE_FILE_RE,
  NEXT_ROUTE_SCAN_ROOTS,
  nextRouteLocation,
} from "./release/next-route-handlers.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-audit-trail";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-audit-trail.json");

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects we WANT flagged.
// ---------------------------------------------------------------------------

// Whole files exempt from audit-emit detection. Use only for routes that
// don't materially mutate user-visible state OR for routes whose audit is
// emitted asynchronously by a downstream consumer (a queue worker, a CDC
// stream, etc.) that we can't statically detect.
const ALLOW_PATH_SUFFIXES = [
  // Liveness/readiness probes — never written-to.
  "/routes/health.ts",
  "/routes/healthz.ts",
  // Public webhook receivers — they ingest events that ARE the audit log
  // already (Stripe/Postmark/Twilio-signed callbacks). The transformed
  // outcome is audited by the downstream handlers (subscription updates,
  // bounce processing).
  "services/billing-svc/src/routes/webhooks.ts",
  "services/comms-svc/src/routes/webhook-email-events.ts",
  // Test-mode-only helpers (registration guarded by NODE_ENV != production
  // and ADMIN_TEST_MODE=1). These are e2e fixtures that never run in prod.
  "services/admin-svc/src/routes/test-helpers.ts",
  "services/billing-svc/src/routes/test-helpers.ts",
  "services/identity-svc/src/routes/test-helpers.ts",
  // Cron-driven internal-jobs proxies — they fire other jobs that themselves
  // emit audit; the runner is just a thin trigger.
  "services/admin-svc/src/routes/internal-jobs.ts",
  "services/billing-svc/src/routes/internal-jobs.ts",
  "services/admin-svc/src/routes/jobs.ts",
  // --- audit-trail coverage sweep (2026-06-30): genuinely non-auditable files ---
  // Audit SINK's own append endpoints — the audit writer auditing itself is
  // circular (every emitAuditEvent() ultimately POSTs here).
  "services/audit-svc/src/routes/audit-events.ts",
  "services/audit-svc/src/routes/events.ts",
  // First-party product analytics (docs/privacy/product-analytics.md):
  // telemetry INGESTION, not a user-visible state mutation. The subject is
  // an anonymous session; rows are aggregate-only, idempotent, and hold no
  // admin-actionable state — an audit event per batch would build a SECOND
  // event log about the event log. The one privacy-relevant transition
  // (de-linking a user's rows on account deletion) IS audited, in
  // accountDeletion.ts (details.analyticsDeLinked).
  "apps/web/src/app/api/product-analytics/route.ts",
  "apps/web/src/app/api/product-analytics/experiment/route.ts",
  // First-party LEARNER analytics (route's own docstring is the identity
  // model doc): telemetry INGESTION on a closed, learner-safe vocabulary —
  // rows are idempotent (idempotencyKey), never admin-actionable, and hold
  // no state an adult surface reads back. Same non-circular reasoning as
  // product-analytics above, one step stricter: the batch schema itself
  // forbids a subject-identifying key, so there is no user-visible mutation
  // for an audit event to describe beyond "a batch of the app's own
  // telemetry was accepted."
  "apps/web/src/app/api/learner-analytics/route.ts",
  // Validated transport only; speech-eval-svc/routes/attempts.ts appends
  // SPEECH_ATTEMPT_RECORDED to the hash-chained audit_events on persistence.
  "apps/web/src/app/api/learner/stage/speech-attempts/route.ts",
  // Stateless compute / inference RPCs — recognize/analyze/evaluate return a
  // computed result and persist no durable record of their own.
  "services/math-recognizer-svc/src/routes/recognize.ts",
  "services/science-solver-svc/src/routes/analyze.ts",
  "services/speech-eval-svc/src/routes/evaluate.ts",
  // Ephemeral tutoring compute — candidate generation + surface submit; the
  // durable mastery/progress they feed is audited in learning-svc.
  "services/tutor-svc/src/routes/recommendationCandidates.ts",
  "services/tutor-svc/src/routes/surfaceSubmit.ts",
  // Test-mode-only fixtures (registration guarded; never run in prod).
  // learning/tutor entries (2026-08-20): staging fixture-control seams —
  // registration additionally requires FIXTURE_AUTH_TOKEN and every request
  // the x-fixture-auth shared secret; mutations are recorded in the fixture
  // controller's own audit log (scripts/ops/staging-fixture-controller.mts
  // --audit-log), which is the durable record for this seam.
  "services/family-svc/src/routes/test-helpers.ts",
  "services/learning-svc/src/routes/test-helpers.ts",
  "services/tutor-svc/src/routes/test-helpers.ts",
  // apps/web brain tutoring turn — high-frequency learner interaction; the
  // durable mastery/progress change is audited in the progress service.
  "/api/brain/[learnerId]/turn/route.ts",
  // Family language cascade PREVIEW — read-only planCascade compute the review
  // screen re-runs per checkbox tick; the APPLY that mutates is audited where
  // it writes. An audit row per preview would flood the hash chain.
  "apps/web/src/app/api/family/language/cascade/preview/route.ts",
];

// Specific route-path substrings to skip — public-by-design unauthenticated
// surfaces that don't have an actor identity to attribute the audit to.
const ALLOW_ROUTE_SUBSTRINGS = [
  "/api/health",
  "/api/healthz",
  "/api/statuspage/rss",       // public RSS feed
  "/api/statuspage/public",    // public status JSON
  "/api/comms/public/",        // newsletter / contact / demo-request receivers
  "/api/admin-svc/leads",      // sales lead form receiver (audited by the marketing inbox)
  "/api/admin-svc/newsletter", // newsletter signup (audited via comms-svc)
  // D20 N1: the closed learner instant login is exempt by exact path, in
  // ALLOW_ROUTE_EXACT below. No entry here: a substring would also exempt any
  // other route whose path contains it.
  "/api/auth/refresh",         // refresh-token exchange; audited by identity-svc internally
  "/api/auth/logout",          // logout invalidates session; no audit needed at this layer
  "/api/auth/forgot-password", // pre-auth flow
  // Clerk review-intake BFF bridge: a pass-through — identity-svc appends the
  // authoritative CLERK_IDENTITY_REVIEW_REQUESTED audit event (hash-chained,
  // keyed on the collision event) for every accepted intake.
  "/api/auth/clerk/review",
  // Baseline finalize delegates to the ONE idempotent finalizer service
  // (services/assessment-svc/src/services/baseline-finalizer.ts, red-team
  // AIVO P0 §I) shared with the reconciliation worker. The finalizer emits
  // BASELINE_ASSESSMENT_COMPLETED atomically INSIDE the finalize transaction
  // (and BASELINE_FINALIZE_BLOCKED on the readiness refusal) — asserted
  // DB-backed by test/baseline-finalize-e2e.test.ts. This scanner resolves
  // only same-file delegation, so the emit is invisible at the route.
  "/api/baseline/:learnerId/finalize",
  // Sponsor voucher / renewal routes delegate to services/billing-svc/src/lib/sponsor-vouchers.ts,
  // which emits billing.sponsor.vouchers_issued, billing.sponsor.voucher_redeemed, and
  // billing.sponsor.renewal_requested via emitBillingAudit() in that module.
  "/api/billing/sponsors/:tenantId/vouchers",
  "/api/billing/sponsors/vouchers/redeem",
  "/api/billing/sponsors/:tenantId/renewal-request",
  // Parent learner deletion-request BFF is a thin pass-through to data-governance-svc
  // (/api/governance/family-deletion/:learnerId), where routes/family-deletion.ts appends
  // hash-chained account_deletion_requested / account_deletion_cancelled audit rows atomically.
  "/api/parent/learners/:learnerId/deletion-request",
  "/api/auth/send-verification-email",
  // Grade suggestion (onboarding, 5 Nov 2026): a pure computation from the
  // date of birth and ZIP the parent is typing. POST only so the child's date
  // of birth never appears in a URL, access log or cache; it reads and writes
  // nothing. An audit row here would have to store the date of birth (or a
  // derivative) for every keystroke. The learner create that uses the result
  // IS audited (apps/web/src/app/api/parent/learners/route.ts, identity-svc).
  "/api/parent/learners/grade-suggestion",
  // Roster setup stages (onboarding and discovery, OD-2 §1): a batch READ of
  // the onboarding projection for up to 20 learners. POST only so the list of
  // learner ids travels in a body; it writes nothing (loadLearner, the
  // readiness read access check and loadOnboardingProjection only select).
  // The single-learner form is the GET projection route in the same file,
  // which is not audited either. Learners the caller cannot fully read are
  // returned as `unavailable`.
  "/api/assessments/onboarding/stages",
  // Anonymous crash-report intake ("Diagnostics NOT linked to identity"):
  // there is deliberately no actor to attribute, the structured log line IS
  // the durable record, and an unauthenticated surface must never be able to
  // append to the tamper-evident audit ledger (flood vector at 60 req/min/IP).
  "/api/client-errors",
  "/.well-known/",
  // --- audit-trail coverage sweep (2026-06-30) ---
  // apps/web BFF transport to identity-svc (which owns the auth audit — same
  // rationale as /api/auth/refresh above; identity-svc/auth.ts emits on each).
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/reset-password",
  "/api/auth/token",
  "/api/auth/verify-email",
  // apps/web BFF transport to comms-svc public receivers (lead/subscription is
  // persisted + audited downstream, like /api/comms/public/ above).
  "/api/marketing/contact",
  "/api/marketing/newsletter",
  "/api/marketing/enquiry",    // discovery / partner intake (M05): persisted + audited downstream by comms-svc like /api/comms/public/
  // Consent-aware marketing collector (M04): records opaque, PII-free funnel
  // events for a visitor with no session — telemetry, not an auditable
  // mutation of any user, learner or tenant record.
  "/api/marketing/collect",
  // Internal automated ingestion (service-key auth, no human actor in scope);
  // the human review action PATCH /moderation/:id is the audited event.
  "/api/admin-svc/internal/moderation",
  // AI compute / inference RPCs that persist nothing of their own.
  "/api/assessments/learner/discovery/:learnerId/chapter",
  "/api/ai/generate-baseline",
  "/api/subject-brain/context",
  // CR-B scoped practice runner (Pixel coding workspace): runs the learner's
  // program once in the sandboxed runner with no test case and returns what
  // it printed. NEVER ASSESSED — the route's own contract (learning-svc
  // services/practice-run.ts) writes no attempt, verdict, item statistic,
  // mastery, stars or shell event; the only row it touches is the rate-limit
  // counter. The assessed submission goes through POST …/answer, whose
  // durable receipt is audited (tutor-svc TUTOR_CODE_RECEIPT_ISSUED). Same
  // class as the recognize/analyze/evaluate compute RPCs above.
  "/api/learning/lesson-shell/:sessionId/practice-run",
  // Its tutor-svc backend: the service-role-gated internal twin that executes
  // the practice program ("never a receipt" by contract — it refuses cases
  // and item bindings so it cannot be turned into an unaudited test run) and
  // persists nothing. The assessed route in the same file emits
  // TUTOR_CODE_RECEIPT_ISSUED. Same precedent as the service-key internal
  // receivers below plus the stateless compute RPCs above.
  "/api/tutor/internal/code-practice-runs",
  // Internal cron trigger (x-internal-key) that fans out IEP reminders — no
  // single per-actor action; the notifications it sends are the side effect.
  "/api/iep/internal/run-review-reminders",
  // RT-08 sales-order tenant creation (service-to-service from admin-svc's
  // fulfillment worker). recordDistrictCreated (identity-svc
  // lib/district-onboarding.ts) appends the district.created audit row,
  // attributed to the operator who requested fulfillment, in the SAME
  // transaction as the tenant insert, exactly as POST /api/admin/create-district
  // does. The helper lives in another file, which this scanner cannot follow.
  "/api/admin/internal/sales/tenants",
  // Read receipts / notification mark-read — low-value transient UI state.
  "/api/comms/threads/:threadId/read",
  "/api/comms/in-app-notifications/mark-read",
  "/api/comms/notifications/:id/read",
  // Internal consent-verify probe + per-subject feedback token-bucket route.
  "/api/family/internal/speech-buddy/consent/verify",
  // Same probe for the voice-capable tutors: reads the latest
  // child_data_collection row from the consent ledger and writes nothing.
  // The grant and withdrawal themselves are audited by data-governance-svc.
  "/api/family/internal/tutor/consent/verify",
  // Internal outbox receiver for holiday.item.completed (service-key auth,
  // acknowledge-only: persists nothing — the durable progress event + the
  // HOLIDAY_PLAN_ITEM_MARKED / parent-mark audits are written where the mark
  // happened, in learning-svc/family-svc markHolidayPlanItem routes).
  "/api/family/internal/holiday-progress",
  "/api/family/whats-working/",
  // OCR extract on an already-uploaded (and audited) homework image — compute.
  "/api/homework-sessions/:id/extract",
  // Session heartbeat (high-frequency keepalive) + email→tenant discovery (read).
  "/api/auth/session/heartbeat",
  "/api/auth/discover",
  // Pilot provisioning already audits via recordDistrictCreated()->appendAudit
  // (admin_audit_log); the static gate can't trace it through the helper.
  "/api/admin/pilots",
  // LTI launch-token validation (read-ish verification; platform CRUD + launch
  // are themselves audited).
  "/api/lti/validate",
  // Usage heartbeat (high-frequency session keepalive).
  "/api/learning/usage/heartbeat",
  // Tutor plan / surface-beat reads + speech-buddy tutoring turns (high-frequency
  // interaction; durable mastery/progress is audited in learning-svc).
  "/api/tutors/:tutorKey/plan",
  "/api/tutor/:tutorKey/surface-beats",
  "/speech-buddy/sessions",
  // Support-case lifecycle ops delegate to handleOperation() which emits the
  // SUPPORT_CASE_{OP}D audit (same-file helper indirection the static gate
  // cannot trace — same precedent as /api/admin/pilots above).
  "/api/support-cases/:id/resolve",
  "/api/support-cases/:id/close",
  "/api/support-cases/:id/reopen",
  // Service-key internal receivers — no human actor in scope (same precedent
  // as /api/iep/internal/run-review-reminders and
  // /api/admin-svc/internal/moderation above).
  "/api/support-cases/internal/sweep",
  "/api/recommendations/internal/evidence-corrections",
  // Service-token internal receiver (same precedent as evidence-corrections
  // above): writes are receipted by the durable recommendation row + notifier.
  "/api/recommendations/internal/rebaseline-requests",
  // Read-only version freshness lookup (select() only — nothing persists);
  // POST solely to carry the contentVersions[] payload.
  "/api/learning/content/revalidate",
];

// Exact route paths to skip, for a route whose path other routes may share
// or extend. A substring entry would exempt those too.
const ALLOW_ROUTE_EXACT = new Set([
  // D20 N1: closed route. It refuses every request with 403 before reading
  // the body or the database and signs nobody in, so there is no event to
  // record (pinned by services/identity-svc/tests/learner-instant-sso-closed.test.ts).
  // Remove this entry when the route reopens as a provider-verified sign-in.
  "/api/sso/instant/:provider/login",
]);

// ---------------------------------------------------------------------------
// Sensitive route classifier — these MUST emit audit (compliance-required).
// Match against the URL path string. Order matters only in that ALL matching
// patterns mark a route as sensitive; the first matching label is used in the
// finding message.
// ---------------------------------------------------------------------------
const SENSITIVE_PATTERNS = [
  { label: "billing", re: /\/billing\b|\/billing-coupons\b|\/coupons\b|\/subscription/i },
  { label: "subscription", re: /\/subscription/i },
  { label: "invitation", re: /\/invite|\/invitation|\/invites\b/i },
  { label: "consent", re: /\/consent|\/coppa|\/parental-consent/i },
  { label: "mfa", re: /\/mfa\b|\/two-factor|\/2fa\b|\/step-up\b/i },
  { label: "impersonation", re: /\/impersonate|\/impersonation/i },
  { label: "sso", re: /\/sso\b|\/saml\b|\/oidc\b|\/oauth\b/i },
  { label: "scim", re: /\/scim\b/i },
  { label: "dsar", re: /\/dsar\b|\/data-rights|\/data-subject|\/exports\/parent|\/exports\b/i },
  { label: "retention", re: /\/retention\b|\/deletion-requests?/i },
  { label: "role-grant", re: /\/role-grants?\b|\/roles\/grants?\b|\/role\/grants?\b/i },
  { label: "access-grant", re: /\/access\/grants?\b|\/access-grants?\b|\/learner-access-grants?\b/i },
  { label: "tenant", re: /\/tenants?\b/i },
  { label: "school", re: /\/schools?\b/i },
  { label: "district", re: /\/districts?\b/i },
  // Classroom *roster* mutations — POST/PUT/PATCH/DELETE under
  // /classrooms/:id/roster or /admin/classrooms/:id/learners
  { label: "classroom-roster", re: /\/classrooms?\b.*\/(roster|learners?|teachers?|co-?teachers?)\b/i },
  // User PII edits — `/users/:id` PATCH/PUT, `/parents/:id`, profile edits.
  { label: "user-pii", re: /\/users?\b\/(?!login|register|me\b|verify|refresh|logout|password|forgot)/i },
  { label: "parent-pii", re: /\/parents?\b\/[^/]+/i },
  // Other compliance-flagged surfaces.
  { label: "evidence", re: /\/evidence\b|\/iep\/.*evidence/i },
  { label: "approval", re: /\/approvals?\b|\/approve\b|\/decline\b|\/reject\b/i },
  { label: "publish", re: /\/publish\b|\/unpublish\b/i },
  { label: "pwn", re: /\/pwn\b|\/prior-written-notice\b/i },
  { label: "signature", re: /\/signatures?\b|\/sign\b/i },
];

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
// Next route roots: apps/web's BFF and every route.ts of platform-admin,
// help-center and shop (scripts/release/next-route-handlers.mjs). The other
// apps' exemptions are listed per app in OTHER_APP_UNAUDITED_ROUTES, never
// through web's lists.
const SCAN_ROUTE_ROOTS = [
  { kind: "service-route", root: "services" },
  ...NEXT_ROUTE_SCAN_ROOTS.map(({ root }) => ({ kind: "next-route", root })),
];

const SCAN_EXTS = new Set([".ts"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".spec.ts",
  ".spec.tsx",
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Files that are NOT route registrations even though they live in routes/.
const SKIP_BY_BASENAME = new Set(["schemas.ts", "types.ts", "index.ts"]);

const SERVICE_ROUTE_RE = /\/services\/[^/]+\/src\/(?:[^/]+\/)*routes\/[^/]+\.ts$/;
const NEXT_ROUTE_RE = NEXT_ROUTE_FILE_RE;
const SCRIPTS_DIR_RE = /(^|\/)(?:apps|packages|services)\/[^/]+\/scripts\//;
const TOP_SCRIPTS_RE = /(^|\/)scripts\/check-[^/]+\.(mjs|ts|js)$/;

// ---------------------------------------------------------------------------
// Walker — single shared, memoized.
// ---------------------------------------------------------------------------
const walkCache = new Map();
const readCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcludedPath(slashed) {
  if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) return true;
  if (EXCLUDE_FILE_SUFFIXES.some((s) => slashed.endsWith(s))) return true;
  if (SCRIPTS_DIR_RE.test(slashed)) return true;
  if (TOP_SCRIPTS_RE.test(slashed)) return true;
  for (const allow of ALLOW_PATH_SUFFIXES) {
    if (slashed.endsWith(allow)) return true;
  }
  return false;
}

function walk(dir) {
  if (walkCache.has(dir)) return walkCache.get(dir);
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    walkCache.set(dir, out);
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const slashed = (full + (entry.isDirectory() ? "/" : "")).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) continue;
      out.push(...walk(full));
    } else if (entry.isFile()) {
      if (!SCAN_EXTS.has(path.extname(entry.name))) continue;
      if (SKIP_BY_BASENAME.has(entry.name)) continue;
      if (isExcludedPath(slashed)) continue;
      out.push(full);
    }
  }
  walkCache.set(dir, out);
  return out;
}

function readFile(file) {
  if (readCache.has(file)) return readCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  readCache.set(file, text);
  return text;
}

function gatherRouteFiles() {
  const out = [];
  for (const { root } of SCAN_ROUTE_ROOTS) {
    const full = path.join(ROOT, root);
    if (!fs.existsSync(full)) continue;
    for (const f of walk(full)) {
      const slashed = "/" + relativize(f);
      if (SERVICE_ROUTE_RE.test(slashed) || NEXT_ROUTE_RE.test(slashed)) {
        out.push(f);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Route extraction — same shape as check-rbac-audit.mjs so both audits agree
// on what a "route registration" is. Kept inline here to keep each script
// self-contained.
// ---------------------------------------------------------------------------

function extractFastifyRoutes(text) {
  const out = [];
  const re =
    /\b(?:app|fastify|server|instance|router)\s*\.\s*(get|post|put|patch|delete|head|options|all)\s*(?:<[^>]*>)?\s*\(/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const method = m[1].toLowerCase();
    const openIdx = re.lastIndex - 1;
    const close = matchBalanced(text, openIdx, "(", ")");
    if (close === -1) continue;
    const argSlice = text.slice(openIdx + 1, close);
    const pathMatch = /^\s*(["'`])((?:[^\\\1]|\\.)*?)\1/.exec(argSlice);
    if (!pathMatch) continue;
    const routePath = pathMatch[2];
    const handlerBounds = findLastHandlerInArgs(text, openIdx + 1, close);
    let handlerSlice = handlerBounds
      ? text.slice(handlerBounds.bodyOpen + 1, handlerBounds.bodyClose)
      : "";
    if (!handlerSlice) {
      // Bare named-handler registration — `app.post(path, handleAutosave)`,
      // with or without a trailing comma after the handler. Resolve the
      // identifier to its same-file definition so delegation to a named
      // handler is analyzed exactly like an inline handler.
      const bare = /,\s*([A-Za-z_$][\w$]*)\s*,?\s*$/.exec(argSlice);
      if (bare) handlerSlice = sliceNamedFunctionBody(text, bare[1]);
    }
    out.push({
      method,
      routePath,
      registerStart: m.index,
      registerEnd: close + 1,
      registerSlice: text.slice(m.index, close + 1),
      handlerSlice,
      lineNumber: lineFromOffset(text, m.index),
    });
  }
  return out;
}

/**
 * Body of a same-file `function name(...)` / `const name = (...) => {...}`
 * definition, or "" when the name isn't defined in this file. Used to
 * analyze bare named-handler registrations.
 */
function sliceNamedFunctionBody(text, name) {
  const patterns = [
    new RegExp(`\\b(?:export\\s+)?(?:async\\s+)?function\\s+${name}\\s*\\(`),
    new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*(?::[^=]+)?=\\s*(?:async\\s*)?\\(`),
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const parenOpen = text.indexOf("(", m.index + m[0].length - 1);
    if (parenOpen === -1) continue;
    const parenClose = matchBalanced(text, parenOpen, "(", ")");
    if (parenClose === -1) continue;
    const bodyOpen = text.indexOf("{", parenClose);
    if (bodyOpen === -1) continue;
    const bodyClose = matchBalanced(text, bodyOpen, "{", "}");
    if (bodyClose === -1) continue;
    return text.slice(bodyOpen + 1, bodyClose);
  }
  return "";
}

function extractNextRoutes(text, filePath) {
  const out = [];
  const location = nextRouteLocation(relativize(filePath));
  const app = location?.app ?? "web";
  const routePath = location?.routePath ?? "";
  // Every export form the App Router accepts (async and non-async function,
  // const / alias, local and module re-export): scripts/release/
  // next-route-handlers.mjs. The handler slice is the handler's own body,
  // followed through aliases and re-exports.
  for (const h of findNextRouteHandlers(text, { filePath })) {
    out.push({
      method: h.method.toLowerCase(),
      app,
      routePath,
      registerStart: h.registerStart,
      registerEnd: h.registerEnd,
      registerSlice: h.registerSlice,
      handlerSlice: h.handlerSlice,
      lineNumber: h.lineNumber,
    });
  }
  return out;
}

function matchBalanced(text, openIdx, openCh, closeCh) {
  let depth = 0;
  let inSingle = false,
    inDouble = false,
    inBack = false,
    inLine = false,
    inBlock = false;
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    if (inLine) {
      if (c === "\n") inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === "/" && prev === "*") inBlock = false;
      continue;
    }
    if (inSingle) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === '"') inDouble = false;
      continue;
    }
    if (inBack) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "`") inBack = false;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      inLine = true;
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      inBlock = true;
      i++;
      continue;
    }
    if (c === "'") {
      inSingle = true;
      continue;
    }
    if (c === '"') {
      inDouble = true;
      continue;
    }
    if (c === "`") {
      inBack = true;
      continue;
    }
    if (c === openCh) depth++;
    else if (c === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findLastHandlerInArgs(text, start, end) {
  let depth = 0;
  let candidates = [];
  let inSingle = false,
    inDouble = false,
    inBack = false,
    inLine = false,
    inBlock = false;
  for (let i = start; i < end; i++) {
    const c = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    if (inLine) {
      if (c === "\n") inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === "/" && prev === "*") inBlock = false;
      continue;
    }
    if (inSingle) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === '"') inDouble = false;
      continue;
    }
    if (inBack) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "`") inBack = false;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      inLine = true;
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      inBlock = true;
      i++;
      continue;
    }
    if (c === "'") {
      inSingle = true;
      continue;
    }
    if (c === '"') {
      inDouble = true;
      continue;
    }
    if (c === "`") {
      inBack = true;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    if (depth === 0 && c === ">" && text[i - 1] === "=") {
      let j = i + 1;
      while (j < end && /\s/.test(text[j])) j++;
      if (text[j] === "{") {
        const close = matchBalanced(text, j, "{", "}");
        if (close !== -1) candidates.push({ bodyOpen: j, bodyClose: close });
      }
    }
  }
  return candidates.length ? candidates[candidates.length - 1] : null;
}

function lineFromOffset(text, off) {
  let line = 1;
  for (let i = 0; i < off && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

// ---------------------------------------------------------------------------
// Audit-emit detection.
// ---------------------------------------------------------------------------

// Each pattern returns true if the source slice contains a recognizable
// audit-emit call. Patterns are deliberately broad — we'd rather under-flag
// (false negatives are tolerable; false positives erode trust). The complete
// list captures every audit shape in the repo today.
const AUDIT_EMIT_PATTERNS = [
  // Generic appendAudit / logAuditEvent / writeAudit / recordAudit
  /\bappendAudit\s*\(/,
  /\blogAuditEvent\s*\(/,
  /\brecordAudit\s*\(/,
  /\bwriteAudit\s*\(/,
  /\bauditLog\s*\(/,
  // audit.* object/instance methods
  /\baudit\s*\.\s*(?:emit|write|append|log|record|trail)\s*\(/i,
  /\bauditClient\s*\.\s*\w+\s*\(/,
  /\bAuditClient\s*\(/,
  /\bAuditTrail\s*\.\s*\w+\s*\(/,
  /\bAuditEvent\s*\.\s*(?:create|append|write|publish)\s*\(/,
  // Outbox-based emission
  /\boutbox\s*\.\s*(?:audit|emit\s*\(\s*["']audit|publish\s*\(\s*["']audit)/i,
  // Service-specific emitters by NAME shape: a leading verb
  // (emit/append/record/log/track/publish) + any CamelCase middle + a
  // trailing noun (Audit/Event/Trail/Log/Activity). Catches the full
  // family of helpers used across services, e.g.:
  //   emitBillingAudit, emitCommsAudit, emitScimAudit, emitAuditEvent,
  //   emitFamilyAudit, emitTenantAudit, emitConsentAudit, emitTutorAudit,
  //   appendAudit, appendPlatformStaffAudit, recordAdminLogin,
  //   recordProviderEvent, logAuditEvent, logActivity, publishAudit,
  //   trackAuditEvent, enqueueAudit.
  // The leading word-boundary keeps `logger.info` and similar prose out.
  // `write` joined the verb list for writeAdminAudit (@aivo/db) — the
  // transactional admin_audit_log appender used by admin-svc receipts/retry.
  /\b(?:emit|append|record|log|track|publish|enqueue|write)[A-Z]\w*(?:Audit|Event|Trail|Log|Activity)\s*\(/,
  // Durable-operation lifecycle (@aivo/db admin-operations): one transaction
  // commits the mutation, its admin_audit_log row AND the operation receipt
  // together — an audit failure rolls the mutation back. Strictly stronger
  // than a post-hoc emit; callers pass an optional result type argument.
  /\brunAdminOperation\s*(?:<[^(]*>)?\s*\(/,
  // Bare `emitAudit(...)` / `appendAudit(...)` etc — already covered above
  // but kept explicit for readability.
  /\bemitAudit\w*\s*\(/,
  // tenant-svc/audit-client `audited("event", ...)` Fastify route option
  /\baudited\s*\(\s*["'`]/,
  // identity-svc-style `publishAudit` / `enqueueAudit`
  /\bpublishAudit\s*\(/,
  /\benqueueAudit\s*\(/,
  // family-svc/learning-svc-style `audit({...})`. Also catches the
  // impersonation routes that take an injected `deps.audit({...})`.
  /\baudit\s*\(\s*\{/,
  /\bdeps\s*\.\s*audit\s*\(/,
  // explicit drizzle insert into audit table
  /\.\s*insert\s*\(\s*(?:auditEvents|adminAuditLog|districtActivityLog|auditTrail|complianceAudit|auditLogs?)\b/,
  // emit("audit.X", ...) style event bus emission
  /\bemit\s*\(\s*["'`]audit\./i,
  /\bpublish\s*\(\s*["'`]audit\./i,
  /\bbus\s*\.\s*emit\s*\(\s*["'`]audit/i,
  // post-handler-style: `await logActivity(...)` is sometimes used as the
  // audit shim in tenant-svc rosters.
  /\blogActivity\s*\(/,
  // older identity-svc helpers whose names don't follow the verb+noun
  // convention but still wrap appendAudit: `logBoth`, `logKeyAction`.
  /\blogBoth\s*\(/,
  /\blogKeyAction\s*\(/,
];

function hasAuditEmit(text) {
  return AUDIT_EMIT_PATTERNS.some((re) => re.test(text));
}

// Memoize per-service-file audit-emit lookups so BFF route checks across many
// route files don't re-scan the same service module repeatedly.
const SERVICE_AUDIT_CACHE = new Map();
function serviceFileEmitsAudit(serviceImportPath) {
  if (SERVICE_AUDIT_CACHE.has(serviceImportPath)) {
    return SERVICE_AUDIT_CACHE.get(serviceImportPath);
  }
  // Resolve `@/server/services/<x>/service` → apps/web/src/server/services/<x>/service.ts
  let rel = serviceImportPath;
  if (rel.startsWith("@/")) rel = rel.slice(2);
  // Try common extensions.
  const candidates = [
    `apps/web/src/${rel}.ts`,
    `apps/web/src/${rel}/index.ts`,
    `apps/web/src/${rel}/service.ts`,
  ];
  let emits = false;
  for (const c of candidates) {
    const full = path.join(ROOT, c);
    if (!fs.existsSync(full)) continue;
    const t = readFile(full);
    if (hasAuditEmit(t)) {
      emits = true;
      break;
    }
  }
  SERVICE_AUDIT_CACHE.set(serviceImportPath, emits);
  return emits;
}

function handlerCallsService(fileText, handlerSlice) {
  // Look for `import { foo, bar } from "@/server/services/..."` in the file.
  const imports = [];
  // [^};] (not [^}\n;]) so multi-line `import {\n a,\n b,\n}` bindings match.
  const importRe =
    /import\s*(?:type\s*)?\{?\s*([^};]+?)\s*\}?\s*from\s*["'](@\/server\/services\/[^"']+)["']/g;
  let mi;
  while ((mi = importRe.exec(fileText)) !== null) {
    const namesRaw = mi[1];
    const importPath = mi[2];
    const names = namesRaw
      .split(",")
      .map((n) => n.trim().replace(/\s+as\s+\w+$/, "").trim())
      .filter(Boolean);
    for (const n of names) imports.push({ name: n, path: importPath });
  }
  if (!imports.length) return false;
  for (const { name, path: ip } of imports) {
    if (!name) continue;
    // Skip non-identifier names (commas, comments, etc.)
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
    // Check the handler body calls `name(...)` as an awaited expression.
    const callRe = new RegExp(`\\b(?:await\\s+)?${name}\\s*\\(`);
    if (callRe.test(handlerSlice)) {
      if (serviceFileEmitsAudit(ip)) return true;
    }
  }
  return false;
}

// Discover audit-emitting helper functions defined in the same file. A
// helper qualifies if (a) its name follows the verb+noun convention
// (emit/append/record/log/track/publish + ...Audit/Event/Trail/Log/Activity),
// or (b) the function body contains a recognized audit-emit call. The
// returned list is used to short-circuit the "handler delegates to a helper"
// check without requiring the handler to pass req/request as the first arg.
function discoverFileHelpers(fileText) {
  const helpers = new Set();
  const nameByPrefix =
    /^(?:emit|append|record|log|track|publish|enqueue)[A-Z]\w*(?:Audit|Event|Trail|Log|Activity)$/;

  // (1) `function name(...) { body }` declarations. We brace-balance the
  // body so we don't accidentally pick up audit-emit from a sibling
  // function declared later in the file.
  const fnRe = /\b(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = fnRe.exec(fileText)) !== null) {
    const name = m[1];
    if (!name || helpers.has(name)) continue;
    if (nameByPrefix.test(name)) {
      helpers.add(name);
      continue;
    }
    // Find the opening `{` of the function body, then walk to its match.
    const argOpen = fileText.indexOf("(", m.index + 8);
    if (argOpen === -1) continue;
    const argClose = matchBalanced(fileText, argOpen, "(", ")");
    if (argClose === -1) continue;
    let cursor = argClose + 1;
    // Skip return-type annotations and whitespace until the body opens.
    while (cursor < fileText.length && fileText[cursor] !== "{") cursor++;
    if (cursor >= fileText.length) continue;
    const bodyClose = matchBalanced(fileText, cursor, "{", "}");
    if (bodyClose === -1) continue;
    const body = fileText.slice(cursor + 1, bodyClose);
    if (hasAuditEmit(body)) helpers.add(name);
  }

  // (2) `const name = async (...) => { body }` arrow assignments.
  const arrRe = /\b(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/g;
  while ((m = arrRe.exec(fileText)) !== null) {
    const name = m[1];
    if (!name || helpers.has(name)) continue;
    if (nameByPrefix.test(name)) {
      helpers.add(name);
      continue;
    }
    const argOpen = fileText.indexOf("(", m.index + 6);
    if (argOpen === -1) continue;
    const argClose = matchBalanced(fileText, argOpen, "(", ")");
    if (argClose === -1) continue;
    // Look for `) =>` then either `{ body }` (block body) or expression body.
    let cursor = argClose + 1;
    while (cursor < fileText.length && /[\s:]/.test(fileText[cursor])) cursor++;
    // Skip return-type annotation (e.g. `: Promise<void> =>`).
    if (fileText[cursor] !== "=") {
      // Could be `: Type =>` — scan ahead for `=>` within ~200 chars.
      const arrowIdx = fileText.indexOf("=>", argClose);
      if (arrowIdx === -1 || arrowIdx - argClose > 300) continue;
      cursor = arrowIdx;
    }
    // Cursor now at `=` of `=>` — advance past it.
    cursor = fileText.indexOf("=>", cursor);
    if (cursor === -1) continue;
    cursor += 2;
    while (cursor < fileText.length && /\s/.test(fileText[cursor])) cursor++;
    if (fileText[cursor] === "{") {
      const bodyClose = matchBalanced(fileText, cursor, "{", "}");
      if (bodyClose === -1) continue;
      const body = fileText.slice(cursor + 1, bodyClose);
      if (hasAuditEmit(body)) helpers.add(name);
    }
    // Expression-body arrows are short and unlikely to contain a real
    // audit emit; skip.
  }

  // (3) A handful of legacy identity/admin helpers that pre-date the
  // naming convention but are unambiguously audit shims. Only added when
  // the file actually declares them AND the file as a whole audit-emits
  // (so we don't accept stray `function audit()` shims in unrelated files).
  for (const legacy of ["logBoth", "logKeyAction", "audit", "audited"]) {
    if (
      new RegExp(`\\b(?:async\\s+)?function\\s+${legacy}\\s*\\(`).test(fileText) &&
      hasAuditEmit(fileText)
    ) {
      helpers.add(legacy);
    }
  }
  return helpers;
}

function handlerCallsFileHelper(handlerSlice, helpers) {
  if (!helpers || helpers.size === 0) return false;
  for (const name of helpers) {
    // Match `name(`, `await name(`, `void name(`, `return name(`, etc.
    // We don't care which argument position req/request occupies — the
    // helper is itself the audit emitter.
    const callRe = new RegExp(`\\b${name}\\s*\\(`);
    if (callRe.test(handlerSlice)) return true;
  }
  return false;
}

// BFF pass-through via the wire/transport layer. Any `viaService(...)` or
// `viaServiceWrite(...)` call delegates to a downstream service that owns
// the audit emission, so the BFF row would just duplicate. This is the
// canonical BFF→service wire used in apps/web; treating these as
// audit-emitted at the downstream is consistent with how the BFF is meant
// to be deployed.
const BFF_PROXY_RE = /\bvia(?:Service|ServiceWrite|Identity|IdentityRaw)\s*\(/;
function handlerProxiesToService(handlerSlice) {
  return BFF_PROXY_RE.test(handlerSlice);
}

// The generic BFF proxy (apps/web/src/app/api/bff/[svc]/[...path]) relays a
// request to the service route it names through the service registry's
// `buildUpstreamUrl(...)`, the same transport role viaService plays: the
// downstream service route (scanned by this auditor too) owns the audit row.
// Its handlers are `export const POST = handler` aliases that call a
// same-file `proxy(...)`; the export-form fix (next-route-handlers.mjs) made
// them visible here for the first time. Recognized only when the file
// imports buildUpstreamUrl from the BFF registry and the handler calls a
// same-file function whose body uses it.
// apps/platform-admin's console proxy (api/bff/[svc]/[...path]) has the same
// shape with its own registry module (@/lib/platform-api/service-registry):
// it forwards only allowlisted (svc, method, path) tuples to the service
// routes, which own the audit row.
// apps/platform-admin's workforce staff gateway (api/staff/v1/[...segments])
// has the same transport role through @/lib/platform-api/staff-gateway:
// proxyStaffRequest forwards only manifest-declared routes to owner services
// that write staff_audit_ledger rows inside their own DB transactions.
const BFF_REGISTRY_IMPORT_RE =
  /import\s*\{[^}]*\b(?:buildUpstreamUrl|proxyStaffRequest)\b[^}]*\}\s*from\s*["']@\/lib\/(?:services\/registry|platform-api\/(?:service-registry|staff-gateway))["']/;
function handlerRelaysThroughRegistry(fileText, handlerSlice) {
  if (!BFF_REGISTRY_IMPORT_RE.test(fileText)) return false;
  // `export const POST = proxy`: the handler slice is the proxy's own body.
  if (/\b(?:buildUpstreamUrl|proxyStaffRequest)\s*\(/.test(handlerSlice)) return true;
  const fnRe = /\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = fnRe.exec(fileText)) !== null) {
    const name = m[1];
    if (!new RegExp(`\\b${name}\\s*\\(`).test(handlerSlice)) continue;
    const argOpen = fileText.indexOf("(", m.index + m[0].length - 1);
    const argClose = argOpen === -1 ? -1 : matchBalanced(fileText, argOpen, "(", ")");
    if (argClose === -1) continue;
    const bodyOpen = fileText.indexOf("{", argClose);
    const bodyClose = bodyOpen === -1 ? -1 : matchBalanced(fileText, bodyOpen, "{", "}");
    if (bodyClose === -1) continue;
    if (/\b(?:buildUpstreamUrl|proxyStaffRequest)\s*\(/.test(fileText.slice(bodyOpen, bodyClose))) return true;
  }
  return false;
}

// apps/platform-admin's identity transport: the sign-in and MFA routes
// forward to identity-svc's internal-key-gated admin doors, through the
// platform* functions of @/lib/auth/identity or (the resend route) an inline
// fetch of identity-svc's /api/auth/admin/* path. Those identity-svc routes
// own the auth audit (completeMfaLogin appends the ADMIN_LOGIN_* and MFA rows)
// and are scanned by this auditor too: the same transport role viaService
// plays in apps/web. Recognized only for platform-admin route files.
const PLATFORM_IDENTITY_IMPORT_RE = /import\s*\{([^}]*)\}\s*from\s*["']@\/lib\/auth\/identity["']/;
function handlerForwardsToPlatformIdentity(fileText, handlerSlice) {
  const imports = PLATFORM_IDENTITY_IMPORT_RE.exec(fileText);
  if (imports) {
    for (const raw of imports[1].split(",")) {
      const spec = raw.trim();
      if (!spec || /^type\s/.test(spec)) continue;
      const local = spec.split(/\s+as\s+/).pop().trim();
      if (/^[A-Za-z_$][\w$]*$/.test(local) && new RegExp(`\\b${local.replace(/\$/g, "\\$")}\\s*\\(`).test(handlerSlice)) return true;
    }
  }
  return (
    /\bprocess\.env\.IDENTITY_SVC_URL\b/.test(handlerSlice) &&
    /\bfetch\s*\(\s*`[^`]*\/api\/auth\/admin\//.test(handlerSlice)
  );
}

function classifySensitive(routePath, method) {
  // Only mutating methods can trigger the sensitive=P0 path.
  if (!["post", "put", "patch", "delete"].includes(method)) return null;
  // Internal service-to-service routes: the sensitive action is audited by
  // the CALLER (e.g. identity-svc records the MFA challenge; comms-svc's
  // internal email send-back is a thin transport). Downgrade these to P2.
  if (
    /\/api\/[^/]+\/internal\//.test(routePath) ||
    routePath.startsWith("/internal/")
  ) {
    return null;
  }
  // Webhook receivers are signed-callback ingest points; their audit lives in
  // the provider's side (Stripe events log, Postmark, Twilio, etc.) plus the
  // service's outbox-processed downstream. Don't double-flag at the receiver.
  if (/\/webhook/i.test(routePath)) return null;
  for (const { label, re } of SENSITIVE_PATTERNS) {
    if (re.test(routePath)) return label;
  }
  return null;
}

// Routes of the other Next apps that write no audit row of their own, by app
// and exact URL path, each with its reason. web's ALLOW_ROUTE_SUBSTRINGS
// never applies to them.
const OTHER_APP_UNAUDITED_ROUTES = {
  "platform-admin": {
    "/api/auth/logout": "clears the host-only platform session cookie and redirects; no record changes (web's /api/auth/logout has the same entry)",
  },
  "help-center": {
    // Anonymous telemetry on a public site, like web's product-analytics:
    // no actor to attribute, nothing an operator acts on, and an
    // unauthenticated surface must not be able to append to the audit ledger.
    "/api/feedback": "anonymous article helpfulness vote (slug and vote only), 30/min/IP",
    "/api/search/failure": "anonymous no-result search log (query text and locale only), 60/min/IP",
    // createSupportRequest (apps/help-center/src/lib/support.ts) emits the
    // request's audit event inside the submit; this scanner follows only
    // same-file helpers.
    "/api/support/requests": "audited by createSupportRequest in lib/support.ts",
    "/api/support/attachments/:id": "removes an anonymous upload no request has claimed; claimed attachments cannot be deleted here. The submit that claims uploads is audited (attachmentCount) and so is every infected rejection",
  },
  shop: {
    // Owner decision, 2026-11-15 ("Accept both routes"): the shop app has no
    // audit sink of its own. Until it has one, the order row and the
    // payment-event row are the record of these two writes, the same
    // reasoning that exempts billing-svc's Stripe webhook receiver in
    // ALLOW_PATH_SUFFIXES. Removing an entry makes the gate fail again;
    // a shop audit log would let both entries go.
    "/api/checkout": "writes the shop_orders row (pending, then its Stripe session id) in reserveOrder and the route; that row is the record; the shop has no audit sink yet",
    "/api/webhooks/stripe": "Stripe-signed receiver: inserts the event id into shop_payment_events (the idempotency ledger) and moves shop_orders to paid or expired in one transaction; those rows are the record",
  },
};

function isPublicRoute(routePath, app = "web") {
  if (app !== "web") return Object.prototype.hasOwnProperty.call(OTHER_APP_UNAUDITED_ROUTES[app] ?? {}, routePath);
  if (ALLOW_ROUTE_EXACT.has(routePath)) return true;
  for (const p of ALLOW_ROUTE_SUBSTRINGS) {
    if (routePath.includes(p)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Findings.
// ---------------------------------------------------------------------------
const findings = [];

function add(severity, file, line, message, evidence = "") {
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: evidence.replace(/\s+/g, " ").trim().slice(0, 240),
  });
}

function trimSnippet(s) {
  return s.replace(/\s+/g, " ").trim().slice(0, 240);
}

function analyzeFile(file) {
  const text = readFile(file);
  if (!text) return;
  const slashed = "/" + relativize(file);
  const isNext = NEXT_ROUTE_RE.test(slashed);
  const isService = SERVICE_ROUTE_RE.test(slashed);
  if (!isNext && !isService) return;

  const routes = isService ? extractFastifyRoutes(text) : extractNextRoutes(text, file);
  if (!routes.length) return;

  // Files emit audit either inside the handler body OR via a helper defined
  // in the same file. We check the file-wide hasAuditEmit for the
  // "helper-emits" case (e.g. a `function audit(req, action) { ... }`
  // helper that wraps appendAudit).
  const fileHasAuditEmit = hasAuditEmit(text);
  // Discover named helpers up-front so per-route checks are fast.
  const fileHelpers = discoverFileHelpers(text);

  for (const route of routes) {
    const { method, app, routePath, registerSlice, handlerSlice, lineNumber } = route;
    if (isPublicRoute(routePath, app)) continue;
    const isMutating = ["post", "put", "patch", "delete"].includes(method);
    if (!isMutating) continue;

    const scopeText = (registerSlice || "") + "\n" + (handlerSlice || "");

    // Direct emit in the register-options or handler body counts.
    const directEmit = hasAuditEmit(scopeText);
    // (a) Legacy permissive heuristic — keeps existing detections working
    // for handlers like `myFunc(req, ...)` where any req-first-arg call
    // co-located with a file-wide audit emit was treated as delegation.
    const handlerCallsReqHelper =
      /\b[A-Za-z_$][\w$]*\s*\(\s*(?:request|req|ctx)\b/.test(handlerSlice) ||
      /\)\s*\(\s*(?:request|req|ctx)\b/.test(handlerSlice);
    // (b) New name-based detection — handler invokes a function whose body
    // (defined in this same file) audit-emits, regardless of whether
    // request/req is the first arg. This is what catches `await
    // appendPlatformStaffAudit(db, req, "platform_staff.created", ...)`
    // in identity-svc/staff.ts (db first, req second), `logBoth(db, {...})`
    // in identity-svc/parents.ts + district-admins.ts, and
    // `logKeyAction(db, "API_KEY_CREATED", req.user, ...)` in
    // admin-svc/api-keys.ts. It also captures helpers called from the
    // catch arm of a try/catch, or the .then() arm of a promise chain —
    // the prior heuristic required the audit-helper call to be in the
    // top-level handler body adjacent to the request, which missed those.
    const handlerCallsNamedHelper = handlerCallsFileHelper(handlerSlice, fileHelpers);
    const helperEmit =
      (handlerCallsReqHelper && fileHasAuditEmit) || handlerCallsNamedHelper;
    // Next.js routes share file-level state heavily; treat the file as scope.
    const nextEmit = isNext && fileHasAuditEmit;
    // BFF pass-through. Two recognized shapes:
    //  1. Handler imports a service from `@/server/services/<x>` and that
    //     downstream module audit-emits — covers the original BFF pattern.
    //  2. Handler calls `viaService(...)` / `viaServiceWrite(...)` from
    //     the wire/transport layer (apps/web/src/lib/api/wire/transport.ts).
    //     Every such call proxies to a downstream service that owns the
    //     audit row; emitting a BFF-side row would just duplicate.
    const isBffPassthrough =
      isNext &&
      (handlerCallsService(text, handlerSlice) ||
        handlerProxiesToService(handlerSlice) ||
        handlerRelaysThroughRegistry(text, handlerSlice) ||
        (app === "platform-admin" && handlerForwardsToPlatformIdentity(text, handlerSlice)));
    // Permanently retired legacy staff aliases (admin-svc legacy-staff-boundary.ts)
    // unconditionally return 403 governed_workflow_required without mutating state.
    const isRetiredTombstone =
      /\bimport\s*\{[^}]*\bretiredStaffAlias\b[^}]*\}\s*from\s*["'][^"']*legacy-staff-boundary(?:\.js)?["']/.test(text) &&
      /\bretiredStaffAlias\b/.test(registerSlice);
    if (directEmit || helperEmit || nextEmit || isBffPassthrough || isRetiredTombstone) continue;

    const sensitive = classifySensitive(routePath, method);
    const severity = sensitive ? "P0" : "P2";
    const message = sensitive
      ? `${method.toUpperCase()} ${routePath} is a sensitive ${sensitive} route but emits NO audit event`
      : `${method.toUpperCase()} ${routePath} mutates state but emits no audit event`;
    add(
      severity,
      file,
      lineNumber,
      message,
      trimSnippet(
        (handlerSlice || registerSlice).split("\n").slice(0, 3).join(" "),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
const t0 = Date.now();
if (!QUIET && !JSON_OUT) {
  process.stdout.write(`[${SCRIPT_NAME}] scanning service + Next.js BFF routes for missing audit emits...\n`);
}

const files = gatherRouteFiles();
for (const f of files) analyzeFile(f);

findings.sort((a, b) => {
  const order = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (order[a.severity] !== order[b.severity]) return order[a.severity] - order[b.severity];
  if (a.file !== b.file) return a.file.localeCompare(b.file);
  return a.line - b.line;
});

const summary = {
  total: findings.length,
  p0: findings.filter((f) => f.severity === "P0").length,
  p1: findings.filter((f) => f.severity === "P1").length,
  p2: findings.filter((f) => f.severity === "P2").length,
  p3: findings.filter((f) => f.severity === "P3").length,
};

const payload = { script: SCRIPT_NAME, ran_at: null, findings, summary };

try {
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(payload, null, 2) + "\n");
} catch (err) {
  process.stderr.write(`[${SCRIPT_NAME}] failed to write findings file: ${err.message}\n`);
}

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  for (const f of findings) {
    process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
    if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
  }
  const fail = summary.p0 + summary.p1 > 0;
  const elapsed = Date.now() - t0;
  process.stdout.write(
    `\n${fail ? "FAIL" : "PASS"} — ${summary.total} finding(s) [${summary.p0} P0, ${summary.p1} P1, ${summary.p2} P2, ${summary.p3} P3] across ${files.length} route file(s) in ${elapsed}ms\n`,
  );
}

process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
