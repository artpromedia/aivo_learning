/**
 * staging-fixture-controller.mts — idempotent STAGING fixture controller
 * (AIVO-DR-0021-C · Prompt 2). Replaces manual repository-variable maintenance
 * with converge/verify/reset/renew/cleanup against the canonical contract in
 * e2e/fixtures/required-state.yaml, emitting a JourneyFixtureManifest
 * (e2e/fixtures/journey-fixture.schema.json) per invocation.
 * =============================================================================
 * SECURITY POSTURE — the safe-architecture ladder:
 *
 *   1. (preferred future) a staging-ONLY fixture-control API: a service-side,
 *      authenticated, audit-logged surface (e.g. `fixture-svc` or per-service
 *      `/api/__fixture__/*` routes compiled out of production images) that
 *      converges state transactionally. This CLI is structured so each
 *      capability group in `ControllerApi` maps 1:1 onto such an API — when it
 *      exists, only the deps builder below changes; the convergence logic,
 *      manifest, and tests carry over unchanged.
 *   2. (THIS CLI) a trusted operations CLI that drives the SAME public/internal
 *      staging HTTP APIs the product itself uses (register/login/learners/PIN/
 *      invites/grants/billing/resources through the web BFF) — exactly like the
 *      existing provisioner (provision-staging-e2e-fixtures.mts) — PLUS the
 *      staging-only fixture routes (approach 1, now live): per-service
 *      `/api/__test__/*` surfaces reached through the BFF
 *      (`/api/bff/{identity|family|tutor|learning}/api/__test__/...`), gated by
 *      `*_TEST_MODE=1` + `NODE_ENV !== "production"` + the shared-secret header
 *      `x-fixture-auth: $FIXTURE_AUTH_TOKEN`. When that path is dark the
 *      controller does NOT fake convergence — the affected aliases fail with a
 *      machine-readable class: `fixture-auth:` (FIXTURE_AUTH_TOKEN not provided
 *      to this run) or `staging-test-mode:` (the service answered 404 — its
 *      test-mode flag is off in infra/helm/aivo-service/values-staging.yaml).
 *   3. (rejected) direct database access from CI. This CLI NEVER opens a DB
 *      connection, never reads STAGING_DATABASE_URL, never uses a kubeconfig.
 *
 * WHY 2 (+ the __test__ routes) today: the fixture routes are narrowly scoped,
 * header-authenticated, staging-only converge surfaces; everything else stays
 * on the product's own audited write paths. 3 remains structurally
 * unacceptable (bypasses every product invariant, RLS, and audit trail).
 *
 * PRODUCTION REJECTION: the base host and lease namespace are checked against
 * rejectedEnvironments in required-state.yaml INSIDE runController, before any
 * network call. There is deliberately no flag that bypasses it.
 *
 * SECRET HYGIENE: credentials/PINs are read from ENV ONLY (never argv — argv
 * leaks into `ps`). The manifest carries `sha256:<12 hex>` fingerprints, and a
 * self-check scans the serialized manifest for every secret env value before
 * anything is written; a hit aborts the write.
 *
 * AUDIT: every invocation appends a JSON line to --audit-log (default
 * `$GITHUB_WORKSPACE/journey-fixture-audit.jsonl`, else CWD). The controller
 * also POSTs a best-effort audit event to the staging web `/api/audit`
 * ingestion route with the parent session (that route requires an
 * authenticated `audit:write` actor; there is no unauthenticated staging audit
 * ingestion API reachable from this repo) — when that POST is refused, the
 * local log plus the workflow step summary IS the audit record.
 *
 * USAGE (plain Node ≥ 22.18; earlier 22.x needs --experimental-strip-types):
 *
 *   node --experimental-strip-types scripts/ops/staging-fixture-controller.mts \
 *     <provision|verify|reset|renew|cleanup|converge> \
 *     --base https://staging.aivolearning.com \
 *     [--namespace <lease-namespace>] [--platform android|ios|web|shared] \
 *     [--manifest-out <path>] [--revision rYYYY-MM-DD.N] [--json] \
 *     [--audit-log <path>] [--only <alias1,alias2,...>] [--secrets-out <path>]
 *
 *   Credentials via env: E2E_STAGING_PARENT_EMAIL / E2E_STAGING_PARENT_PASSWORD
 *   (MAESTRO_* fallbacks), MAESTRO_LEARNER_PIN_D1..D4, MAESTRO_TEACHER_*, … and
 *   FIXTURE_AUTH_TOKEN (shared secret for the staging /api/__test__ fixture
 *   routes — absent, those aliases fail honestly with `fixture-auth:`).
 *
 *   --only restricts the verb to a subset of aliases (unknown names exit 2
 *   with the valid list); device-lab jobs lease per-job invite tokens with
 *   `renew --only invite.identity_new_account,invite.collaboration_existing_account
 *   --secrets-out <path>`. --secrets-out writes the leased RAW tokens (env
 *   format, file mode 600) under the env names ALIAS_ENV_BRIDGE assigns to the
 *   invite aliases; the manifest itself only ever carries fingerprints.
 *
 * Runbook: scripts/ops/staging-fixture-controller.md
 * =============================================================================
 */
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  runController,
  VERBS,
  ProductionRejectionError,
  FixtureRouteDarkError,
  LearnerTeamNotOwnerError,
  defaultNamespace,
  curriculumDocumentDeleteOutcome,
  curriculumUnassignedArchiveOutcome,
  type Verb,
  type ControllerApi,
  type LessonReserveDepth,
  type Session,
  type InviteRecord,
  type GrantRecord,
  type InboxRow,
  type FixtureService,
} from "./staging-fixture-controller-core.mts";
import { FIXTURE_ALIASES, type FixtureAlias } from "../../e2e/fixtures/schema.ts";
import { FileLeaseStore, createRouteLeaseStore, fixtureFamilyFromEnv, scopedLeaseStore, type LeaseStore } from "./fixture-lease.mts";
import {
  abortableSleep,
  endpointTemplate,
  fetchWithRetryPolicy,
  HttpRetryError,
  type ReplayClass,
  type RetryDeps,
  type RetryEvent,
  type RetryPolicy,
} from "./http-retry-policy.mts";
import { AsyncLocalStorage } from "node:async_hooks";
import { registerLeaseProcess } from "../ci/lease-process-registry.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REQUIRED_STATE_PATH = path.resolve(HERE, "../../e2e/fixtures/required-state.yaml");

// ─────────────────────────────────────────────────────────────────────────────
// CLI parsing
// ─────────────────────────────────────────────────────────────────────────────

interface CliArgs {
  verb: Verb;
  base: string;
  namespace: string | null;
  platform: "android" | "ios" | "web" | "shared";
  manifestOut: string | null;
  revision: string | null;
  json: boolean;
  auditLog: string | null;
  only: FixtureAlias[] | null;
  secretsOut: string | null;
  /** Consuming lane (`android-shard2`, `ios-preflight`) — the lease owner's distinguishing half. */
  lane: string | null;
  /** Local lease directory; without it (and without the fixture route) `preflight` fails honestly. */
  leaseDir: string | null;
  /** Exact deployed release SHA (plan job output) — recorded as manifest.releaseSha. */
  releaseSha: string | null;
  /** Lease only this subset of mutableLeases.resources (lane preflights). */
  leaseResources: string[] | null;
  /** Hold these SHARED (reader leases — consumed, never mutated, by this lane). */
  leaseSharedResources: string[] | null;
  /** Bounded wait for a held lease before failing (seconds). */
  leaseWaitSeconds: number | null;
  /** Sanitized diagnostics JSON output (written on BOTH failure and success; never contains secrets). */
  diagnosticsOut: string | null;
}

function usage(): never {
  console.error(
    [
      "usage: node --experimental-strip-types scripts/ops/staging-fixture-controller.mts <verb> --base <url> [flags]",
      "",
      "verbs:",
      "  provision   converge staging to e2e/fixtures/required-state.yaml (idempotent)",
      "  verify      read-only semantic health per the verify: blocks (no mutations)",
      "  reset       re-arm mutated content state (quiz/homework/lesson-run/pro-subject)",
      "  renew       re-lease per-suite tokens (invite aliases) + extend the lease expiry — LEASE-ONLY, never provisions;",
      "              with --lane and --lease-resources invite.collaboration it takes and HOLDS that lease (cleanup releases)",
      "  converge    full convergence in one pass: provision + reset semantics + fresh",
      "              per-suite invite leases, every selected alias verified (non-PR CI lane)",
      "  preflight   LANE-LOCAL reconvergence run immediately before a mutable device flow: acquires the",
      "              EXCLUSIVE mutable-identity lease, re-arms the mutable state (subject selection) to the",
      "              exact canonical set, re-asserts the exact E2E roster, and FAILS before Maestro starts",
      "              whenever the contract cannot be established. Creates nothing new.",
      "  cleanup     release the lease, remove per-run artifacts (never durable accounts)",
      "",
      "flags:",
      "  --base <url>            staging base URL (production hosts are REJECTED — no override exists)",
      "  --namespace <ns>        lease namespace (default <platform>-<run id>-<attempt>; prod-matching namespaces REJECTED)",
      "  --platform <p>          android|ios|web|shared (default shared)",
      "  --manifest-out <path>   write the JourneyFixtureManifest here",
      "  --diagnostics-out <p>   write sanitized fixture diagnostics JSON here (both failure and success; no secrets)",
      "  --revision <r>          fixture revision (default: required-state.yaml revision)",
      "  --json                  print the manifest JSON to stdout (logs go to stderr)",
      "  --audit-log <path>      JSONL audit log (default $GITHUB_WORKSPACE/journey-fixture-audit.jsonl)",
      "  --only <a,b,...>        restrict the verb to these aliases (others are excluded, never mutated;",
      "                          unknown names exit 2 with the valid list)",
      "  --secrets-out <path>    write per-suite RAW tokens leased THIS run as NAME=value lines, file mode 600",
      "                          (env names per e2e/fixtures/schema.ts ALIAS_ENV_BRIDGE; never printed, never in the manifest)",
      "  --lane <label>          consuming lane (android-shard2, ios-preflight, seed) — distinguishes shards and",
      "                          platforms so two lanes never share a mutable-identity lease owner (default: platform)",
      "  --lease-dir <path>      LOCAL lease store (a shared directory, atomic via O_EXCL). Hosted CI leases through",
      "                          the staging fixture-lease route instead, which FIXTURE_AUTH_TOKEN unlocks.",
      "  --release-sha <sha>     exact deployed 40-hex release SHA (plan job output) — recorded as manifest.releaseSha;",
      "                          consumers refuse a manifest for any other release (absent = all-zeros, never adoptable)",
      "  --lease-resources <a,b> lease only this subset of required-state.yaml mutableLeases.resources (lane preflights",
      "                          hold exactly what their shard's flows touch; unknown names fail before any API call)",
      "  --lease-shared-resources <a,b> hold these SHARED: the lane consumes them without mutating (journey-group",
      "                          `reads`); another lane's writer waits for every reader, and a reader never runs",
      "                          alongside another lane's writer. With only shared resources, nothing is held exclusively.",
      "  --lease-wait-seconds <n> bounded wait for a HELD lease before failing (concurrent runs serialize here)",
      "",
      "credentials come from env ONLY (E2E_STAGING_PARENT_EMAIL/PASSWORD, MAESTRO_LEARNER_PIN (4 digits;",
      "legacy MAESTRO_LEARNER_PIN_D1..D4 also accepted), MAESTRO_{CAREGIVER,TEACHER,THERAPIST}_{EMAIL,PASSWORD}, ...);",
      "FIXTURE_AUTH_TOKEN unlocks the staging /api/__test__ fixture routes (absent = those aliases fail `fixture-auth:`).",
    ].join("\n"),
  );
  process.exit(2);
}

function parseArgs(argv: string[]): CliArgs {
  const verb = argv[0] as Verb | undefined;
  if (!verb || verb.startsWith("--") || !VERBS.includes(verb)) usage();
  const rest = argv.slice(1);
  const get = (flag: string): string | null => {
    const i = rest.indexOf(flag);
    return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[i + 1] : null;
  };
  const base = get("--base");
  if (!base) usage();
  const platform = (get("--platform") ?? "shared") as CliArgs["platform"];
  if (!["android", "ios", "web", "shared"].includes(platform)) usage();
  let only: FixtureAlias[] | null = null;
  const onlyRaw = get("--only");
  if (onlyRaw !== null) {
    const names = onlyRaw.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
    const unknown = names.filter((n) => !(FIXTURE_ALIASES as readonly string[]).includes(n));
    if (names.length === 0 || unknown.length > 0) {
      console.error(
        `--only names unknown alias(es): ${unknown.join(", ") || "(none given)"}\n` +
          `valid aliases:\n  ${FIXTURE_ALIASES.join("\n  ")}`,
      );
      process.exit(2);
    }
    only = names as FixtureAlias[];
  }
  return {
    verb,
    base: base.replace(/\/+$/, ""),
    namespace: get("--namespace"),
    platform,
    manifestOut: get("--manifest-out"),
    revision: get("--revision"),
    json: rest.includes("--json"),
    auditLog: get("--audit-log"),
    only,
    secretsOut: get("--secrets-out"),
    lane: get("--lane"),
    leaseDir: get("--lease-dir"),
    releaseSha: get("--release-sha"),
    leaseResources: (() => {
      const raw = get("--lease-resources");
      if (raw === null) return null;
      const names = raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
      if (names.length === 0) usage();
      return names;
    })(),
    leaseSharedResources: (() => {
      const raw = get("--lease-shared-resources");
      if (raw === null) return null;
      const names = raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
      if (names.length === 0) usage();
      return names;
    })(),
    leaseWaitSeconds: (() => {
      const raw = get("--lease-wait-seconds");
      if (raw === null) return null;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) usage();
      return n;
    })(),
    diagnosticsOut: get("--diagnostics-out"),
  };
}

/**
 * Write the leased raw tokens as an env-format file (NAME=value per line),
 * created/re-written with mode 600. Values NEVER go to stdout/stderr; a value
 * containing a newline is refused rather than silently corrupting the format.
 * Returns the number of names written.
 */
export function writeSecretsOut(filePath: string, leased: Record<string, string>): number {
  const names = Object.keys(leased).sort();
  for (const name of names) {
    if (/[\r\n]/.test(leased[name])) {
      throw new Error(`--secrets-out refused: leased value for ${name} contains a newline (env format would corrupt)`);
    }
  }
  const resolved = path.resolve(filePath);
  mkdirSync(path.dirname(resolved), { recursive: true });
  writeFileSync(resolved, names.map((n) => `${n}=${leased[n]}\n`).join(""), { mode: 0o600 });
  chmodSync(resolved, 0o600); // writeFileSync mode only applies on creation
  return names.length;
}

// ─────────────────────────────────────────────────────────────────────────────
// Live HTTP API (capability groups the staging deployment actually exposes)
// ─────────────────────────────────────────────────────────────────────────────

interface Envelope<T> {
  status?: string;
  data?: T;
  error?: { code?: string; message?: string };
}

function cookieHeader(setCookies: string[]): string {
  return setCookies.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
}

// ─────────────────────────────────────────────────────────────────────────────
// HTTP transport: every controller request goes through the bounded retry
// policy (scripts/ops/http-retry-policy.mts) and is counted.
// ─────────────────────────────────────────────────────────────────────────────

/** Per-endpoint request accounting for one invocation (the fixture request budget). */
export interface RequestLedgerRow {
  endpoint: string;
  requests: number;
  attempts: number;
  rateLimited: number;
  waitMs: number;
  failures: number;
}

export interface RequestLedger {
  rows(): RequestLedgerRow[];
  totals(): Omit<RequestLedgerRow, "endpoint">;
}

/** Sanitized trace record for one lesson-shell/prepare operation (zero PII/tokens/prompts). */
export interface PrepareTraceEntry {
  requestId: string;
  upstreamRequestId: string | null;
  operationKey: string;
  tutorSlug: string;
  elapsedMs: number;
  httpStatus: number | null;
  outcome: "ready" | "refused" | "expired" | "timeout" | "cancelled" | "error";
  reconcilePolls: number;
  safeReasonCodes: string[];
  failedGates: string[];
  contentSource: string | null;
  /** 1-based attempt within one prepare() call; a refusal the server marks retryable is tried again under a new key. */
  attempt?: number;
  /** What the server said about a refusal, as codes. Absent on every other outcome. */
  refusal?: PrepareRefusalDiagnosis;
}

/** One rejected red-team verdict from lesson-reserve-depth's `recentRejections`. */
export interface ReserveRejectionEntry {
  verdictId: string;
  createdAt: string;
  failureReasons: string[];
  details: Array<{ dimension: string; quote: string }>;
}

const SAFE_REJECTION_CODE_RE = /^[A-Za-z0-9_.:\-]{1,96}$/;

/** Parse `recentRejections` defensively: bounded codes, at most 3 quotes of 200 characters, at most 6 entries. */
export function parseReserveRejections(raw: unknown): ReserveRejectionEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ReserveRejectionEntry[] = [];
  for (const item of raw.slice(0, 6)) {
    const r = item as { verdictId?: unknown; createdAt?: unknown; failureReasons?: unknown; details?: unknown } | null;
    if (!r || typeof r.verdictId !== "string") continue;
    const failureReasons = Array.isArray(r.failureReasons)
      ? r.failureReasons.filter((c): c is string => typeof c === "string" && SAFE_REJECTION_CODE_RE.test(c)).slice(0, 8)
      : [];
    const details = safeFailureDetails(r.details);
    out.push({
      verdictId: r.verdictId.slice(0, 160),
      createdAt: typeof r.createdAt === "string" ? r.createdAt.slice(0, 40) : "",
      failureReasons,
      details,
    });
  }
  return out;
}

/** What the server said about a refused prepare, reduced to codes (staging 1262). */
export interface PrepareRefusalDiagnosis {
  /** The server's own retry hint; null when the body carried none (a server older than the refusal contract). */
  retryable: boolean | null;
  verdictOutcome: string | null;
  verdictSource: string | null;
  reviewFailureReasons: string[];
  /** Bounded reviewer failure quotes from verified fixture diagnostics (max 3, <= 200 chars). */
  reviewFailureDetails?: Array<{ dimension: string; quote: string }>;
  verdictId: string | null;
  lessonDigestPrefix: string | null;
  contentSource: string | null;
  fallbacksTried: string[];
  scriptRetired: boolean | null;
  /** The refusal's own code (`lesson_generation_unavailable`, ...); the hint reads it, the one-line description does not repeat it. */
  code: string | null;
  /**
   * Why the server refused, as a code: for `lesson_generation_unavailable`,
   * why fresh generation failed (`ai_unreachable`, `fresh_deadline_exceeded`,
   * ...). Before this field the 2026-12-05 seed preflight showed only the
   * 503 and the stored-lesson count, and the cause sat in pod logs.
   */
  reason: string | null;
  /** The state the server reports for the refusal (`preparing`, `paused`). */
  state: string | null;
  /**
   * Where fresh generation failed, from the 503's `generationFailure`
   * (learning-svc GenerationFailureDiagnostic): the parse stage and first
   * refused path for `schema_invalid`, the failed grounding gates for
   * `grounding_gate_failed`. Staging run 48853854550 refused lesson.servable
   * with only `lesson_generation_unavailable`, because these were dropped.
   */
  generationStage?: string | null;
  generationPath?: string | null;
  generationGates?: string[];
  /**
   * `safety_denied` / `safety_unavailable`: the responsible-AI violation
   * codes ai-svc named (`generationFailure.safety`), codes only. Staging run
   * 48853854550 had 7 denials and no way to see which rule fired.
   */
  generationSafety?: string[];
}

export interface HttpTransport {
  /**
   * Send one logical request under the retry policy. `replay` defaults from
   * the method (GET/HEAD read, anything else unsafe). `signal: null` opts out
   * of the transport's cancellation signal: lease release must still run
   * after the invocation is cancelled.
   */
  send(
    url: string,
    init: RequestInit,
    opts?: {
      replay?: ReplayClass;
      signal?: AbortSignal | null;
      policy?: Partial<RetryPolicy>;
      requestId?: string;
    },
  ): Promise<Response>;
  /** Tag every request made inside `fn` with the fixture alias being converged (diagnostics only). */
  withAlias<T>(alias: string, fn: () => Promise<T>): Promise<T>;
  /** The section the (sequential) controller core is converging; used when no withAlias scope is active. */
  setAlias(alias: string | null): void;
  ledger: RequestLedger;
  /** Sanitized lesson-shell/prepare trace entries recorded during this run. */
  prepareTraces: PrepareTraceEntry[];
  /**
   * The red-team rejections in the fixture learner's tenant that the last
   * lesson-reserve-depth read returned (the background refill's verdicts never
   * reach a prepare refusal). Replaced on each read that carries them.
   */
  reserveRejections: ReserveRejectionEntry[];
  /** Transport clock, abortable sleep, and active cancellation signal (injectable for tests). */
  now: () => number;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
}

export interface HttpTransportOptions {
  fetchImpl?: typeof fetch;
  policy?: Partial<RetryPolicy>;
  deps?: Partial<Omit<RetryDeps, "fetch" | "onEvent">>;
  /** Cancels in-flight attempts and pending waits (SIGINT/SIGTERM in the CLI). */
  signal?: AbortSignal;
  /** Receives one sanitized line per replay. Default: stderr. */
  log?: (line: string) => void;
}

export function formatRetryEvent(e: RetryEvent): string {
  const s = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  return (
    `[http-retry] ${e.endpoint}${e.alias ? ` alias=${e.alias}` : ""} status=${e.status ?? "none"} attempt=${e.attempt} ` +
    `reason=${e.reason} retry-after=${e.retryAfter} wait=${s(e.waitMs)} elapsed=${s(e.elapsedMs)} ` +
    `x-request-id=${e.correlationId}${e.upstreamRequestId && e.upstreamRequestId !== e.correlationId ? ` upstream-request-id=${e.upstreamRequestId}` : ""}`
  );
}

export function createHttpTransport(options: HttpTransportOptions = {}): HttpTransport {
  const aliasContext = new AsyncLocalStorage<string>();
  let currentAlias: string | null = null;
  const table = new Map<string, RequestLedgerRow>();
  const prepareTraces: PrepareTraceEntry[] = [];
  const reserveRejections: ReserveRejectionEntry[] = [];
  const row = (endpoint: string): RequestLedgerRow => {
    let r = table.get(endpoint);
    if (!r) {
      r = { endpoint, requests: 0, attempts: 0, rateLimited: 0, waitMs: 0, failures: 0 };
      table.set(endpoint, r);
    }
    return r;
  };
  const log = options.log ?? ((line: string) => console.error(line));
  const fetchImpl = options.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const nowFn = options.deps?.now ?? (() => Date.now());
  const sleepFn = options.deps?.sleep ?? abortableSleep;
  return {
    ledger: {
      rows: () => [...table.values()].sort((a, b) => b.requests - a.requests || a.endpoint.localeCompare(b.endpoint)),
      totals: () =>
        [...table.values()].reduce(
          (t, r) => ({
            requests: t.requests + r.requests,
            attempts: t.attempts + r.attempts,
            rateLimited: t.rateLimited + r.rateLimited,
            waitMs: t.waitMs + r.waitMs,
            failures: t.failures + r.failures,
          }),
          { requests: 0, attempts: 0, rateLimited: 0, waitMs: 0, failures: 0 },
        ),
    },
    prepareTraces,
    reserveRejections,
    now: nowFn,
    sleep: sleepFn,
    ...(options.signal ? { signal: options.signal } : {}),
    withAlias: (alias, fn) => aliasContext.run(alias, fn),
    setAlias: (alias) => {
      currentAlias = alias;
    },
    async send(url, init, opts = {}) {
      const r = row(endpointTemplate(init.method ?? "GET", url));
      r.requests++;
      const alias = aliasContext.getStore() ?? currentAlias ?? undefined;
      const signal = opts.signal === null ? undefined : (opts.signal ?? options.signal);
      const mergedPolicy =
        options.policy || opts.policy ? { ...options.policy, ...opts.policy } : undefined;
      try {
        const res = await fetchWithRetryPolicy(
          {
            url,
            init,
            ...(opts.replay ? { replay: opts.replay } : {}),
            ...(alias ? { alias } : {}),
            ...(signal ? { signal } : {}),
            ...(mergedPolicy ? { policy: mergedPolicy } : {}),
            ...(opts.requestId ? { requestId: opts.requestId } : {}),
          },
          {
            ...options.deps,
            fetch: async (u, i) => {
              r.attempts++;
              return fetchImpl(u, i);
            },
            onEvent: (e) => {
              if (e.status === 429) r.rateLimited++;
              r.waitMs += e.waitMs;
              log(formatRetryEvent(e));
            },
          },
        );
        return res;
      } catch (err) {
        r.failures++;
        if (err instanceof HttpRetryError && err.status === 429) r.rateLimited++;
        throw err;
      }
    },
  };
}

/** One-line request-budget summary for the job log (templates only, never ids). */
export function formatRequestLedger(ledger: RequestLedger, top = 12): string[] {
  const t = ledger.totals();
  const lines = [
    `requests: ${t.requests} logical / ${t.attempts} attempts; 429s ${t.rateLimited}; waited ${(t.waitMs / 1000).toFixed(1)}s; failed ${t.failures}`,
  ];
  for (const r of ledger.rows().slice(0, top)) {
    lines.push(
      `  ${String(r.requests).padStart(3)}× ${r.endpoint}` +
        (r.attempts !== r.requests ? ` (${r.attempts} attempts)` : "") +
        (r.rateLimited ? ` 429×${r.rateLimited}` : "") +
        (r.waitMs ? ` waited ${(r.waitMs / 1000).toFixed(1)}s` : "") +
        (r.failures ? ` failed×${r.failures}` : ""),
    );
  }
  return lines;
}

/**
 * Live wiring for the staging fixture routes (ControllerApi.fixtures). Every
 * /api/__test__ call goes through the staging BFF
 * (`{base}/api/bff/{identity|family|tutor|learning}/api/__test__/...`) and
 * sends `x-fixture-auth: <FIXTURE_AUTH_TOKEN>`. A 404 means the service's
 * test mode is off (or the header is wrong) — surfaced as
 * FixtureRouteDarkError so the alias fails with the `staging-test-mode:`
 * class. `fetchImpl` is injectable so the unit tests can prove the exact
 * routes/bodies/headers without a network.
 */
/**
 * How each staging fixture route may be replayed (see ReplayClass in
 * http-retry-policy.mts):
 *   - idempotent: safe even while an earlier attempt may still be running
 *     (the lease compare-and-set; removal where "already absent" is done);
 *   - sequential-idempotent: check-then-insert converge routes. Repeating one
 *     after the earlier attempt FINISHED reaches the same state, so a 429
 *     replays; after a timeout the earlier attempt may still be running and
 *     two could both insert, so it does not;
 *   - pre-handler-429: routes that create a NEW row per call replay a 429 only
 *     when it carries the pre-handler limiter signature (@fastify/rate-limit
 *     answers in onRequest, before the body is parsed or the handler runs).
 * An unlisted route is "unsafe": never replayed.
 */
export const FIXTURE_ROUTE_REPLAY: Readonly<Record<string, ReplayClass>> = Object.freeze({
  "mint-invite": "pre-handler-429", // mints a NEW invite per call
  "homework-assignment": "pre-handler-429", // creates a NEW assignment per call
  "lesson-session": "pre-handler-429", // creates a NEW lesson session per call
  "seed-account": "sequential-idempotent", // upsert by email ({created}); unique email
  "fixture-register": "sequential-idempotent", // create-only by unique email; a replay after success answers {created: false}
  "clerk-cohort": "idempotent", // the controller sends only pin_tenant, which sets one tenant's door to a fixed value
  "quiz-fixture": "sequential-idempotent", // converges one quiz (select-then-insert, no unique key)
  "teacher-classroom": "sequential-idempotent", // converges one teacher-owned classroom (+ its school learner by name)
  "iep-case-manager": "sequential-idempotent", // converges one open plan + active case manager ({idempotent})
  "therapy-session": "sequential-idempotent", // reuses today's session row ({reused})
  "brain-state": "sequential-idempotent", // converge ({reused})
  "lesson-reserve-depth": "idempotent", // read only: counts claimable and ready reserve rows
  "baseline-profile": "sequential-idempotent", // converge ({reused})
  "learner-readiness": "sequential-idempotent", // records readiness evidence when missing
  "pro-entitlement": "sequential-idempotent", // converges the plan (unique active assignment)
  "e2e-learner-remove": "idempotent", // namespace-guarded removal: "already absent" is done
  "learner-remove": "idempotent", // same guard on the web roster mirror
  "fixture-lease": "idempotent", // ONE compare-and-set keyed on the read version
  "entry-check-reset": "idempotent", // deletes by (tenant, learner, domain): "already absent" is done
});

export function buildFixturesApi(
  base: string,
  fixtureAuthToken: string,
  fetchImpl: typeof fetch = fetch,
  // Injectable so the unit tests exercise the retry ladder without real sleeps.
  sleep: (ms: number, signal?: AbortSignal) => Promise<void> = abortableSleep,
  transport: HttpTransport = createHttpTransport({ fetchImpl, deps: { sleep } }),
): NonNullable<ControllerApi["fixtures"]> {
  // The four services are reached through the BFF proxy; the web app IS the
  // BFF, so its own fixture routes live directly under {base}/api/__test__.
  const SVC_SEGMENT: Record<Exclude<FixtureService, "web">, string> = {
    "identity-svc": "identity",
    "family-svc": "family",
    "tutor-svc": "tutor",
    "learning-svc": "learning",
    "comms-svc": "comms",
    "iep-svc": "iepCanonical",
  };
  const routeUrl = (svc: FixtureService, route: string): string =>
    svc === "web"
      ? `${base}/api/__test__/${route}`
      : `${base}/api/bff/${SVC_SEGMENT[svc]}/api/__test__/${route}`;
  async function testRoute<T>(
    svc: FixtureService,
    route: string,
    body: unknown,
    okStatuses: number[],
    transientAttempts = 1,
  ): Promise<T> {
    let res!: Response;
    for (let attempt = 1; ; attempt++) {
      // 429s are recovered inside the transport (bounded by the retry policy,
      // replayed only as FIXTURE_ROUTE_REPLAY allows). The lease route is sent
      // WITHOUT the cancellation signal: releasing a lease must still run
      // after the invocation was cancelled.
      res = await transport.send(
        routeUrl(svc, route),
        {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            "x-fixture-auth": fixtureAuthToken,
          },
          body: JSON.stringify(body),
          redirect: "manual",
        },
        { replay: FIXTURE_ROUTE_REPLAY[route] ?? "unsafe", ...(route === "fixture-lease" ? { signal: null } : {}) },
      );
      // 502/503/504 are the gateway/rollout hiccup class (run #581: one 502
      // from the staging BFF killed the whole seed-preflight). Only callers
      // whose route is safe to replay opt in via transientAttempts > 1.
      if (attempt >= transientAttempts || ![502, 503, 504].includes(res.status)) break;
      res.body?.cancel().catch(() => {}); // fire-and-forget (see discardBody)
      await sleep(Math.min(5_000 * attempt, 15_000));
    }
    if (res.status === 404) throw new FixtureRouteDarkError(svc);
    const json = (await res.json().catch(() => null)) as
      | (T & {
          error?: string | { code?: string; message?: string };
          detail?: string;
          pgCode?: string;
          schema?: string;
          table?: string;
          column?: string;
          constraint?: string;
          pgDetail?: string;
        })
      | null;
    if (!okStatuses.includes(res.status) || json === null) {
      // Never echo request bodies here — they can carry credentials.
      const error = json?.error;
      const objectError = typeof error === "object" && error !== null ? error : undefined;
      const details = [
        `${svc} /api/__test__/${route} failed: HTTP ${res.status}`,
        typeof error === "string" ? error : undefined,
        objectError?.code,
        objectError?.message,
        typeof json?.detail === "string" ? json.detail : undefined,
        typeof json?.pgCode === "string" ? `pgCode=${json.pgCode}` : undefined,
        typeof json?.schema === "string" ? `schema=${json.schema}` : undefined,
        typeof json?.table === "string" ? `table=${json.table}` : undefined,
        typeof json?.column === "string" ? `column=${json.column}` : undefined,
        typeof json?.constraint === "string" ? `constraint=${json.constraint}` : undefined,
        typeof json?.pgDetail === "string" ? `pgDetail=${json.pgDetail}` : undefined,
      ].filter((detail): detail is string => typeof detail === "string" && detail.length > 0);
      throw new Error(details.join(" "));
    }
    return json;
  }
  return {
    async mintInvite(email, ttlMinutes) {
      const j = await testRoute<{ token?: string; publicRef?: string; expiresAt?: string; kind?: string }>(
        "identity-svc",
        "mint-invite",
        { email, ttlMinutes },
        [201],
      );
      if (!j.token || !j.expiresAt || j.kind !== "identity") {
        throw new Error("identity-svc /api/__test__/mint-invite answered 201 without the {token, expiresAt, kind:\"identity\"} contract");
      }
      return { token: j.token, publicRef: j.publicRef, expiresAt: j.expiresAt, kind: "identity" };
    },
    async previewInvite(token) {
      // REAL product preview route — no fixture header, token in the path only.
      // identity-svc serves it, and the browser/app reaches it through the BFF
      // proxy: the web origin itself has no /api/auth/invite route (Next.js
      // answers 404 there — that 404 killed mobile lane run #162).
      // A read: the transport replays a 429 within budget. The token never
      // reaches a log line (diagnostics carry the ":id" template only).
      const res = await transport.send(`${base}/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`, {
        headers: { accept: "application/json" },
        redirect: "manual",
      });
      res.body?.cancel().catch(() => {}); // fire-and-forget (see discardBody)
      return { ok: res.status === 200, detail: `HTTP ${res.status}` };
    },
    async verifiedIssuerHolders(email) {
      const url = new URL(routeUrl("identity-svc", "clerk-state"));
      url.searchParams.set("email", email);
      const result = await transport.send(url.toString(), {
        headers: { accept: "application/json", "x-fixture-auth": fixtureAuthToken }, redirect: "manual",
      });
      const data = await result.json().catch(() => null) as { usersByEmail?: unknown } | null;
      if (result.status !== 200 || !Array.isArray(data?.usersByEmail) || !data.usersByEmail.every(row =>
        row && typeof row.userId === "string" && typeof row.tenantId === "string" &&
        typeof row.role === "string" && typeof row.deactivated === "boolean")) {
        throw new Error(`verified device issuer lookup failed: HTTP ${result.status}`);
      }
      return data.usersByEmail;
    },
    async clerkAccountPosture(email) {
      const url = new URL(routeUrl("identity-svc", "clerk-state"));
      url.searchParams.set("email", email);
      const result = await transport.send(url.toString(), {
        headers: { accept: "application/json", "x-fixture-auth": fixtureAuthToken }, redirect: "manual",
      });
      const data = await result.json().catch(() => null) as { usersByEmail?: unknown; tenants?: unknown } | null;
      if (result.status !== 200 || !Array.isArray(data?.usersByEmail)) {
        throw new Error(`collab-recipient-posture-unreadable: identity-svc clerk-state answered HTTP ${result.status}`);
      }
      const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
      return {
        users: (data.usersByEmail as Array<Record<string, unknown>>).map((row) => ({
          userId: String(row.userId ?? ""), tenantId: text(row.tenantId), role: String(row.role ?? ""), deactivated: row.deactivated === true,
        })),
        tenants: (Array.isArray(data.tenants) ? data.tenants as Array<Record<string, unknown>> : []).map((row) => ({
          id: String(row.id ?? ""), authProvider: text(row.authProvider), status: text(row.status),
        })),
      };
    },
    async pinTenantDoor(email, door) {
      await testRoute<{ tenantId?: string }>("identity-svc", "clerk-cohort", { kind: "pin_tenant", email, authProvider: door }, [200]);
    },
    async seedAccount(input) {
      const j = await testRoute<{ userId?: string; created?: boolean }>("identity-svc", "seed-account", input, [200, 201]);
      if (!j.userId) throw new Error("identity-svc /api/__test__/seed-account answered without a userId");
      return { userId: j.userId, created: j.created === true };
    },
    async fixtureRegister(input) {
      const j = await testRoute<{ userId?: string; created?: boolean }>("identity-svc", "fixture-register", input, [200, 201]);
      if (!j.userId) throw new Error("identity-svc /api/__test__/fixture-register answered without a userId");
      return { userId: j.userId, created: j.created === true };
    },
    async quizFixture(input) {
      const j = await testRoute<{ quizId?: string; linked?: boolean; published?: boolean; questionCount?: number; submissionsCleared?: boolean | number; availableToLearner?: unknown; unavailableReason?: unknown }>(
        "family-svc",
        "quiz-fixture",
        input,
        [200],
      );
      if (!j.quizId) throw new Error("family-svc /api/__test__/quiz-fixture answered without a quizId");
      return {
        quizId: j.quizId,
        linked: j.linked === true,
        published: j.published === true,
        questionCount: j.questionCount ?? 0,
        // The live route reports the NUMBER of submissions it cleared (0 =
        // nothing to clear — still a converged, unsubmitted state).
        submissionsCleared: j.submissionsCleared === true || typeof j.submissionsCleared === "number",
        // The route's own report of whether the learner can be shown and open
        // this quiz. Only a literal boolean counts; a family-svc build that
        // does not report it is unknown (null), never "unavailable".
        availableToLearner: typeof j.availableToLearner === "boolean" ? j.availableToLearner : null,
        ...(typeof j.unavailableReason === "string" && j.unavailableReason ? { unavailableReason: j.unavailableReason } : {}),
      };
    },
    async teacherClassroom(input) {
      const j = await testRoute<{ classroomId?: string; schoolId?: string; reused?: boolean; enrolled?: boolean; learnerId?: string; learnerName?: string; learnerCreated?: boolean }>(
        "family-svc",
        "teacher-classroom",
        input,
        [200],
      );
      if (!j.classroomId || !j.schoolId) throw new Error("family-svc teacher-classroom fixture answered without classroomId/schoolId");
      return {
        classroomId: j.classroomId,
        schoolId: j.schoolId,
        reused: j.reused === true,
        enrolled: j.enrolled === true,
        ...(typeof j.learnerId === "string" && j.learnerId ? { learnerId: j.learnerId } : {}),
        ...(typeof j.learnerName === "string" ? { learnerName: j.learnerName } : {}),
        ...(typeof j.learnerCreated === "boolean" ? { learnerCreated: j.learnerCreated } : {}),
      };
    },
    async iepCaseManager(input) {
      const j = await testRoute<{ planId?: string; membershipId?: string; caseManagerId?: string; createdPlan?: boolean; createdMembership?: boolean; archivedPlanIds?: unknown; idempotent?: boolean }>(
        "iep-svc",
        "iep-case-manager",
        input,
        [200, 201],
      );
      if (!j.planId || !j.membershipId || !j.caseManagerId) throw new Error("iep-svc iep-case-manager fixture answered without planId/membershipId/caseManagerId");
      return {
        planId: j.planId,
        membershipId: j.membershipId,
        caseManagerId: j.caseManagerId,
        createdPlan: j.createdPlan === true,
        createdMembership: j.createdMembership === true,
        archivedPlanIds: Array.isArray(j.archivedPlanIds) ? j.archivedPlanIds.filter((id): id is string => typeof id === "string") : [],
        idempotent: j.idempotent === true,
      };
    },
    async therapySession(input) {
      const j = await testRoute<{ sessionId?: string; learnerId?: string; discipline?: string; reused?: boolean }>(
        "family-svc",
        "therapy-session",
        input,
        [200],
      );
      if (!j.sessionId) throw new Error("family-svc /api/__test__/therapy-session answered without a sessionId");
      return {
        sessionId: j.sessionId,
        learnerId: j.learnerId ?? input.learnerId,
        discipline: j.discipline ?? input.discipline ?? "SLP",
        reused: j.reused === true,
      };
    },
    async homeworkAssignment(input) {
      const j = await testRoute<{ assignmentId?: string; status?: string; problemCount?: number }>(
        "tutor-svc",
        "homework-assignment",
        input,
        [201],
      );
      if (!j.assignmentId) throw new Error("tutor-svc /api/__test__/homework-assignment answered without an assignmentId");
      return { assignmentId: j.assignmentId, status: j.status as "READY", problemCount: j.problemCount ?? 0 };
    },
    async entryCheckReset(input) {
      const j = await testRoute<{ deletedSessions?: number }>("learning-svc", "entry-check-reset", input, [200]);
      if (typeof j.deletedSessions !== "number") {
        throw new Error("learning-svc /api/__test__/entry-check-reset answered without deletedSessions");
      }
      return { deletedSessions: j.deletedSessions };
    },
    async lessonSession(input) {
      const j = await testRoute<{ sessionId?: string; status?: string }>("learning-svc", "lesson-session", input, [201]);
      if (!j.sessionId) throw new Error("learning-svc /api/__test__/lesson-session answered without a sessionId");
      return { sessionId: j.sessionId, status: j.status as "CONTENT_READY" };
    },
    async inAppNotification(input) {
      const j = await testRoute<{ id?: string }>("comms-svc", "in-app-notification", input, [200, 201]);
      if (!j.id) throw new Error("comms-svc /api/__test__/in-app-notification answered without a notification id");
      return { id: j.id };
    },
    async brainState(input) {
      const j = await testRoute<{ brainStateId?: string; approvalStatus?: string; reused?: boolean }>(
        "learning-svc",
        "brain-state",
        input,
        [200, 201],
      );
      if (!j.brainStateId) throw new Error("learning-svc /api/__test__/brain-state answered without a brainStateId");
      return { brainStateId: j.brainStateId, approvalStatus: j.approvalStatus ?? "", reused: j.reused === true };
    },
    async lessonReserveDepth(input) {
      const read = async (): Promise<LessonReserveDepth> => {
        const j = await testRoute<{
          claimable?: unknown;
          readyTotal?: unknown;
          objectiveId?: unknown;
          probe?: unknown;
          mismatch?: unknown;
          recentRejections?: unknown;
        }>(
          "learning-svc",
          "lesson-reserve-depth",
          {
            learnerId: input.learnerId,
            tutorSlug: input.tutorSlug,
            ...(input.rejectionsSince ? { rejectionsSince: input.rejectionsSince } : {}),
          },
          [200],
          3,
        );
        const rejections = input.rejectionsSince ? parseReserveRejections(j.recentRejections) : null;
        if (rejections) transport.reserveRejections.splice(0, transport.reserveRejections.length, ...rejections);
        // A route that predates the claim's own match answers only readyLessons, which counted
        // every ready row; that count is not what a lesson start can claim, so it is not read.
        if (typeof j.claimable !== "number" || typeof j.readyTotal !== "number") {
          throw new Error("learning-svc /api/__test__/lesson-reserve-depth answered without claimable/readyTotal (deploy the claimable count)");
        }
        return {
          claimable: j.claimable,
          readyTotal: j.readyTotal,
          objectiveId: typeof j.objectiveId === "string" ? j.objectiveId : null,
          probe: typeof j.probe === "string" ? j.probe : null,
          mismatch: j.mismatch && typeof j.mismatch === "object" && !Array.isArray(j.mismatch)
            ? Object.fromEntries(Object.entries(j.mismatch).filter(([, value]) => typeof value === "number" && Number.isInteger(value))) as Record<string, number>
            : {},
          ...(rejections ? { recentRejections: rejections } : {}),
        };
      };
      let depth = await read();
      if (input.atLeast === undefined) return depth;
      const deadline = transport.now() + (input.waitSeconds ?? 0) * 1000;
      while (depth.claimable < input.atLeast && transport.now() < deadline) {
        await sleep(15_000);
        depth = await read();
      }
      return depth;
    },
    async lessonPinnedAlpha(input) {
      const { MOBILE_STAGE_CLIENT_CAPABILITIES, mobileStagePrepareBody } = await import("../e2e/lesson-servability.mjs");
      const mobileBody = mobileStagePrepareBody(input);
      const j = await testRoute<{
        status?: unknown;
        error?: unknown;
        claimable?: unknown;
        objectiveId?: unknown;
        contentHash?: unknown;
        generationId?: unknown;
        stocked?: unknown;
        reused?: unknown;
        refusalCodes?: unknown;
        mismatch?: unknown;
      }>(
        "learning-svc",
        "lesson-pinned-alpha",
        {
          learnerId: input.learnerId,
          tutorSlug: input.tutorSlug,
          clientCapabilities: { ...MOBILE_STAGE_CLIENT_CAPABILITIES },
          acceptsStatuses: mobileBody.acceptsStatuses,
          copies: 2,
          expectObjectivePrefix: input.expectObjectivePrefix,
        },
        [200, 409],
        3,
      );
      return {
        status: typeof j.status === "string" ? j.status : undefined,
        error: typeof j.error === "string" ? j.error : undefined,
        claimable: typeof j.claimable === "number" ? j.claimable : undefined,
        objectiveId: typeof j.objectiveId === "string" ? j.objectiveId : null,
        contentHash: typeof j.contentHash === "string" ? j.contentHash : undefined,
        generationId: typeof j.generationId === "string" ? j.generationId : undefined,
        stocked: typeof j.stocked === "number" ? j.stocked : undefined,
        reused: j.reused === true,
        refusalCodes: Array.isArray(j.refusalCodes) ? j.refusalCodes.filter((code): code is string => typeof code === "string") : [],
        mismatch: j.mismatch && typeof j.mismatch === "object" && !Array.isArray(j.mismatch)
          ? Object.fromEntries(Object.entries(j.mismatch).filter(([, value]) => typeof value === "number" && Number.isInteger(value))) as Record<string, number>
          : {},
      };
    },
    async brainStateLocal(input) {
      // The web app's OWN brain_states (its lesson-shell prepare reads the
      // web-local store, not learning-svc's) — see the route header at
      // apps/web/src/app/api/e2e-fixtures/brain-state/route.ts.
      const j = await testRoute<{ brainStateId?: string; approvalStatus?: string; reused?: boolean; teachReady?: boolean }>(
        "web",
        "brain-state",
        input,
        [200, 201],
      );
      if (!j.brainStateId) throw new Error("web /api/__test__/brain-state answered without a brainStateId");
      return {
        brainStateId: j.brainStateId,
        approvalStatus: j.approvalStatus ?? "",
        reused: j.reused === true,
        teachReady: j.teachReady === true,
      };
    },
    async baselineProfile(input) {
      const j = await testRoute<{ profileId?: string; baselineCompletedAt?: string | null; reused?: boolean }>(
        "learning-svc",
        "baseline-profile",
        input,
        [200, 201],
      );
      if (!j.profileId) throw new Error("learning-svc /api/__test__/baseline-profile answered without a profileId");
      return { profileId: j.profileId, baselineCompletedAt: j.baselineCompletedAt ?? null, reused: j.reused === true };
    },
    async learnerReadiness(input) {
      const j = await testRoute<{ status?: string; assessed?: boolean; baselined?: boolean }>(
        "web",
        "learner-readiness",
        input,
        [200],
      );
      if (typeof j.status !== "string") {
        throw new Error("web /api/__test__/learner-readiness answered without a derived status");
      }
      return { status: j.status, assessed: j.assessed === true, baselined: j.baselined === true };
    },
    async proEntitlement(input) {
      const j = await testRoute<{ planId?: string | null; status?: string | null }>(
        "family-svc",
        "pro-entitlement",
        input,
        [200],
      );
      return { planId: j.planId ?? null, status: j.status ?? null };
    },
    async proEntitlementLocal(input) {
      const j = await testRoute<{ planId?: string; status?: string | null }>(
        "web",
        "pro-entitlement",
        input,
        [200],
      );
      if (!j.planId) throw new Error("web /api/__test__/pro-entitlement answered without a planId");
      return { planId: j.planId, status: j.status ?? null };
    },
    async focusEntitlement(input) {
      const j = await testRoute<{
        granted?: boolean;
        decision?: string;
        source?: string | null;
      }>("web", "focus-entitlement", input, [200]);
      if (typeof j.granted !== "boolean" || typeof j.decision !== "string") {
        throw new Error("web /api/__test__/focus-entitlement answered without a derived entitlement resolution");
      }
      return { granted: j.granted, decision: j.decision, source: j.source ?? null };
    },
    async removeLearner(input) {
      // NAMESPACE-GUARDED removal. The route re-derives the learner's stored
      // name and refuses (409 not_in_e2e_namespace) anything whose last token
      // is not the marker — the caller's assertion is never taken on trust,
      // because a bug on this side would delete a real family's learner.
      const j = await testRoute<{ removed?: boolean; reason?: string; detail?: string }>(
        "family-svc",
        "e2e-learner-remove",
        input,
        [200, 409],
      );
      if (j.removed !== true) return { removed: false, detail: j.detail ?? j.reason ?? "" };
      // The parent roster reads the web mirror: the learner is gone only when both stores agree.
      const w = await testRoute<{ removed?: boolean; reason?: string; detail?: string }>(
        "web",
        "learner-remove",
        input,
        [200, 409],
      );
      return {
        removed: w.removed === true,
        detail: w.removed === true ? `${j.detail ?? ""} · ${w.detail ?? ""}` : `web mirror: ${w.detail ?? w.reason ?? ""}`,
      };
    },
    async lease(op, body) {
      // Replay-safe: the route is ONE database compare-and-set keyed on the
      // read version, so a duplicate of a lost/refused response can only lose
      // the CAS and re-read — it can never double-acquire.
      const j = await testRoute<{ record?: unknown; version?: string | null; ok?: boolean; snapshots?: Array<{ resource?: string; record?: unknown; version?: string | null }> }>(
        "family-svc",
        "fixture-lease",
        { op, ...body },
        [200, 409],
        4,
      );
      return j;
    },
  };
}

/**
 * Replay classes of the product write routes the controller drives (see
 * ReplayClass in http-retry-policy.mts). Reads need none: GET replays.
 *   - idempotent: repeating the call cannot change the converged state, even
 *     overlapping an earlier attempt (set-to-value writes, sign-ins that only
 *     mint a session/token, the device-profile registration).
 *   - sequential-idempotent: repeating it AFTER the earlier attempt finished
 *     cannot change the state (register, grant revoke, learner-team invite);
 *     replayed on a 429, never after a timeout.
 *   - pre-handler-429: family-svc routes that create or consume something per
 *     call. family-svc answers 429 only from @fastify/rate-limit's onRequest
 *     hook, so a 429 CARRYING that limiter's headers proves nothing ran.
 *   - unsafe (the default): creating a learner, the best-effort audit post.
 */
/**
 * Operation reference for one add-learner save. Shape matches the BFF's
 * validator in apps/web/src/app/api/parent/learners/route.ts
 * (`^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$`); pinned by the controller tests.
 */
export function learnerOperationKey(): string {
  return `fixture-learner.${randomUUID()}`;
}

const WRITE_REPLAY = {
  register: "sequential-idempotent", // a replay after success answers 409 EMAIL_TAKEN → "exists"
  signIn: "idempotent", // login / token: a new session or token, no fixture state
  deviceProfile: "idempotent", // learner-profiles: cookie + audit line only; no fixture state
  setToValue: "idempotent", // PIN, language, subjects, grant permissions
  revokeGrant: "sequential-idempotent", // already REVOKED (409) / gone (404 "Grant not found") counts as done
  archiveVersion: "sequential-idempotent", // a replay of a curriculum draft archive answers 409 (already ARCHIVED)
  deleteDocument: "sequential-idempotent", // a replay of a curriculum document delete answers 404 (already gone)
  teamInvite: "sequential-idempotent", // learner-team invite: idempotent for an existing active link
  familyCreateOrConsume: "pre-handler-429", // caregiver invite, invitation accept, team/invite removal
  lessonShellPrepare: "unsafe",
  lessonShellComplete: "sequential-idempotent",
} as const satisfies Record<string, ReplayClass>;

/** Longest server-error field carried into a failure line. */
export const UPSTREAM_ERROR_FIELD_MAX = 200;

function boundErrorField(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\b(Bearer|Basic)\s+\S+/gi, "$1 [redacted]")
    // A JWT (Clerk session tokens are JWTs) in any position: its base64url
    // segments carry "-" and "_", which split it into runs the length rule
    // below would miss.
    .replace(/\beyJ[A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]*){1,2}/g, "[redacted]")
    // Token-, key- or base64(url)-shaped runs (a credential, a request body
    // echo). Slashes stay out of the class so a file path keeps its short
    // segments, and a uuid (36 characters) stays under the length bar.
    .replace(/[A-Za-z0-9+=_-]{40,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  return cleaned.length > UPSTREAM_ERROR_FIELD_MAX ? `${cleaned.slice(0, UPSTREAM_ERROR_FIELD_MAX)}…` : cleaned;
}

/**
 * The server's own account of a failed write, for the failure line: the
 * `error`, `message` and `code` string fields of a Fastify error body
 * (`{ statusCode, code?, error, message }`) or of the BFF envelope
 * (`{ status: "error", error: { code, message } }`). Each field is
 * whitespace-collapsed, stripped of token-shaped runs and capped at
 * UPSTREAM_ERROR_FIELD_MAX characters; non-string fields are ignored and the
 * request body is never consulted. "" when the body carries none of them.
 */
export function describeUpstreamError(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const j = json as Record<string, unknown>;
  const nested = j.error && typeof j.error === "object" ? (j.error as Record<string, unknown>) : null;
  const error = boundErrorField(j.error);
  const message = boundErrorField(j.message) ?? boundErrorField(nested?.message);
  const code = boundErrorField(j.code) ?? boundErrorField(nested?.code);
  const parts: string[] = [];
  if (error) parts.push(error);
  if (message && message !== error) parts.push(parts.length ? `: ${message}` : message);
  if (code) parts.push(` (code ${code})`);
  return parts.join("").trim();
}

/**
 * Route-scoped timeouts for `POST /api/bff/learning/api/learning/lesson-shell/prepare`
 * and its authorized read reconciliation (`GET /api/learning/lesson-shell/prepare`).
 * Coherent with learning-svc's 25s interactive budget, NGINX's 60s proxy read
 * timeout, learning-svc's 110s hard prepare deadline, and the 1200s lease budget.
 */
export const LESSON_SHELL_PREPARE_REQUEST_TIMEOUT_MS = 45_000;
export const LESSON_SHELL_PREPARE_RECONCILE_BUDGET_MS = 120_000;
export const LESSON_SHELL_PREPARE_POLL_MS = 2_000;

export function prepareOperationKey(): string {
  return `fixture-prepare.${randomUUID()}`;
}

export function prepareRequestId(): string {
  return `fxc-prep-${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

/**
 * A refused prepare that the server marks `retryable: true` is tried again
 * under a NEW Idempotency-Key and request id, at most this many times
 * (staging 1262). A refusal commits no session, so each retry is a new
 * operation and never a replay of an ambiguous write: a timed-out POST is
 * still reconciled through GET only. `retryable: false`, or a body without
 * the field, is never retried.
 */
export const LESSON_SHELL_PREPARE_GATE_RETRIES = 2;
export const LESSON_SHELL_PREPARE_GATE_RETRY_WAIT_MS: readonly number[] = [3_000, 10_000];

/**
 * A 503 `lesson_generation_unavailable` marked `retryable: true` is the
 * server's "preparing" answer (staging 1281): no ready stored lesson matched
 * and fresh generation missed LESSON_FRESH_DEADLINE_MS. learning-svc now
 * stocks that learner and subject in the background when it answers this
 * way, so the controller asks again after waits long enough for one
 * background generation. The attempt ceiling and the new-operation rule are
 * the gate retry's; a lesson still has to pass every gate to be served.
 */
export const LESSON_SHELL_PREPARE_PREPARING_RETRY_WAIT_MS: readonly number[] = [20_000, 40_000];

/** Which retry schedule a refused prepare gets, or null when it is final. */
export function prepareRetrySchedule(err: unknown): readonly number[] | null {
  if (!(err instanceof PrepareRefusedError) || err.diagnosis.retryable !== true) return null;
  if (err.code === "lesson_gate_failed") return LESSON_SHELL_PREPARE_GATE_RETRY_WAIT_MS;
  if (err.code === "lesson_generation_unavailable" && err.httpStatus === 503 && err.diagnosis.state === "preparing") {
    return LESSON_SHELL_PREPARE_PREPARING_RETRY_WAIT_MS;
  }
  return null;
}

const SAFE_REFUSAL_CODE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const MAX_REFUSAL_CODES = 8;

function safeRefusalCode(raw: unknown): string | null {
  return typeof raw === "string" && SAFE_REFUSAL_CODE_RE.test(raw) ? raw : null;
}

function safeRefusalCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const value of raw) {
    const code = safeRefusalCode(value);
    if (code && !out.includes(code)) out.push(code);
    if (out.length >= MAX_REFUSAL_CODES) break;
  }
  return out;
}

/**
 * Read the refusal diagnosis off a prepare response body. Only code-shaped
 * values are kept (bounded length, bounded count); anything else, including
 * free text, is dropped, so nothing the server echoes can carry lesson or
 * learner content into a log line.
 */
function safeFailureDetails(raw: unknown): Array<{ dimension: string; quote: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ dimension: string; quote: string }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const dim = safeRefusalCode(rec.dimension);
    if (!dim || typeof rec.quote !== "string") continue;
    const quote = rec.quote.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 200);
    if (!quote) continue;
    out.push({ dimension: dim, quote });
    if (out.length >= 3) break;
  }
  return out;
}

export function parsePrepareRefusal(body: unknown): PrepareRefusalDiagnosis {
  const j = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const details = safeFailureDetails(j.reviewFailureDetails);
  return {
    retryable: typeof j.retryable === "boolean" ? j.retryable : null,
    verdictOutcome: safeRefusalCode(j.verdictOutcome),
    verdictSource: safeRefusalCode(j.verdictSource),
    reviewFailureReasons: safeRefusalCodes(j.reviewFailureReasons),
    ...(details.length ? { reviewFailureDetails: details } : {}),
    verdictId: typeof j.verdictId === "string" && /^rtv_[A-Za-z0-9_-]{8,64}$/.test(j.verdictId) ? j.verdictId : null,
    lessonDigestPrefix:
      typeof j.lessonDigestPrefix === "string" && /^[0-9a-f]{12}$/.test(j.lessonDigestPrefix) ? j.lessonDigestPrefix : null,
    contentSource: safeRefusalCode(j.contentSource),
    fallbacksTried: safeRefusalCodes(j.fallbacksTried),
    scriptRetired: typeof j.scriptRetired === "boolean" ? j.scriptRetired : null,
    code: safeRefusalCode(j.code),
    reason: safeRefusalCode(j.reason),
    state: safeRefusalCode(j.state),
    ...parseGenerationFailure(j.generationFailure),
  };
}

/** The 503's `generationFailure`, codes only (the same bounds as every other refusal field). */
function parseGenerationFailure(
  raw: unknown,
): Pick<PrepareRefusalDiagnosis, "generationStage" | "generationPath" | "generationGates" | "generationSafety"> {
  const g = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    generationStage: safeRefusalCode(g.stage),
    generationPath: safeRefusalCode(g.path),
    generationGates: safeRefusalCodes(g.gates),
    generationSafety: safeRefusalCodes(g.safety),
  };
}

function refusalHasDiagnosis(d: PrepareRefusalDiagnosis): boolean {
  return (
    d.verdictOutcome !== null ||
    d.verdictSource !== null ||
    d.reviewFailureReasons.length > 0 ||
    d.verdictId !== null ||
    d.fallbacksTried.length > 0 ||
    d.reason !== null ||
    Boolean(d.generationStage) ||
    Boolean(d.generationPath) ||
    (d.generationGates?.length ?? 0) > 0 ||
    (d.generationSafety?.length ?? 0) > 0
  );
}

/**
 * The diagnosis as one line of `key: value` pairs. The separators are chosen
 * so no pair forms a 40-character token-shaped run, which the diagnostics
 * sanitizer would redact.
 */
export function describePrepareRefusal(d: PrepareRefusalDiagnosis): string {
  if (!refusalHasDiagnosis(d)) return "";
  const parts: string[] = [];
  if (d.retryable !== null) parts.push(`retryable: ${d.retryable}`);
  if (d.reason) parts.push(`reason: ${d.reason}${d.state ? ` (${d.state})` : ""}`);
  if (d.generationStage || d.generationPath) {
    parts.push(`failed at: ${[d.generationStage, d.generationPath].filter(Boolean).join(" ")}`);
  }
  if (d.generationGates && d.generationGates.length > 0) parts.push(`generation gates: ${d.generationGates.join(", ")}`);
  if (d.generationSafety && d.generationSafety.length > 0) parts.push(`safety: ${d.generationSafety.join(", ")}`);
  if (d.verdictOutcome || d.verdictSource) parts.push(`verdict: ${d.verdictOutcome ?? "none"} (${d.verdictSource ?? "unknown"})`);
  if (d.reviewFailureReasons.length > 0) parts.push(`reasons: ${d.reviewFailureReasons.join(", ")}`);
  if (d.verdictId) parts.push(`verdictId: ${d.verdictId}`);
  if (d.lessonDigestPrefix) parts.push(`digest: ${d.lessonDigestPrefix}`);
  if (d.contentSource) parts.push(`content: ${d.contentSource}`);
  if (d.fallbacksTried.length > 0) parts.push(`fallbacksTried: ${d.fallbacksTried.join(", ")}`);
  if (d.scriptRetired === true) parts.push("scriptRetired: true");
  return parts.join("; ");
}

/**
 * What to do when the review ended without a verdict. The server names the
 * class of the failure as `review_error:<class>` (staging 1265 had only
 * `review_not_completed`, and the cause could be read only in pod logs).
 */
function reviewNotCompletedHint(reasons: readonly string[]): string {
  const cls = reasons.find((reason) => reason.startsWith("review_error:"))?.slice("review_error:".length) ?? null;
  if (cls === "verdict_secret_missing") {
    return (
      "learning-svc has no verdict signing secret, so no review can produce a verdict and no retry can pass: add " +
      "AIVO_REDTEAM_VERDICT_SECRET to the secret document aivo-staging/test-bridge (docs/runbooks/staging-platform-works.md) " +
      "and restart learning-svc"
    );
  }
  if (cls?.startsWith("independence:")) {
    return (
      "the reviewer was refused on independence before any review ran (code above): check the reviewer model family " +
      "(REDTEAM_REVIEWER_MODEL_FAMILY), the generator's model family and the staging bridge override"
    );
  }
  if (cls?.startsWith("verdict_cache_read") || cls?.startsWith("verdict_cache_write") || cls?.startsWith("certified_verdict_read")) {
    return (
      "learning-svc could not read or write the verdict it needs in the database (SQLSTATE above when the driver gave one): " +
      "check migrations 0467 and 0471 and the service role's privileges on redteam_review_verdicts"
    );
  }
  return cls
    ? "the review threw before a verdict (error class above): read learning-svc logs under the request id above"
    : "the review did not complete: read learning-svc logs under the request id above";
}

/**
 * Why no generated lesson could be served, from the reason the server gave
 * with `lesson_generation_unavailable`. Prepare refuses this way only after
 * fresh generation failed AND no ready stored lesson matched the request's
 * key (objective, grade target, profile revision, learner context, prompt,
 * model and safety versions, grounding). A stocked reserve with this refusal
 * means the stored lessons were made for a different key.
 */
const NO_MATCHING_STORED_LESSON =
  "no ready stored lesson matched this request (objective, grade target, profile revision, learner context, " +
  "prompt, model and safety versions); a stocked reserve here means its lessons were made for another key";
function generationUnavailableHint(reason: string | null): string | null {
  switch (reason) {
    case "ai_unreachable":
      return `fresh generation could not reach ai-svc or its model, and ${NO_MATCHING_STORED_LESSON}: check ai-svc and the hosted test bridge under the request id above`;
    case "fresh_deadline_exceeded":
      return (
        `fresh generation did not answer within LESSON_FRESH_DEADLINE_MS, and ${NO_MATCHING_STORED_LESSON}: ` +
        "check generation latency under the request id above and whether the reserve fill for this learner and tutor ran after the last profile or plan change"
      );
    case "quality_gate_failed":
    case "grounding_gate_failed":
    case "schema_invalid":
    case "invalid_json":
    case "cached_invalid":
    case "cached_inputs_mismatch":
      return `the model's lesson failed a deterministic check (reason above), and ${NO_MATCHING_STORED_LESSON}: read learning-svc logs under the request id above for the check's detail`;
    case "safety_denied":
      return (
        `ai-svc's responsible-AI review refused the generated draft (violation codes above, when ai-svc sent them), and ${NO_MATCHING_STORED_LESSON}: ` +
        "read responsible-ai-svc's audit for the rule that fired (its audit write must succeed), then check the objective's prompt and the policy that rule enforces"
      );
    case "safety_unavailable":
      return (
        `ai-svc could not run the responsible-AI review (responsible-ai-svc unreachable or erroring), so no draft can be checked, and ${NO_MATCHING_STORED_LESSON}: ` +
        "check responsible-ai-svc health and ai-svc's connection to it under the request id above"
      );
    case "required_sources_missing":
      return "this lesson needs pinned source material and the request pinned none, so nothing can be generated for it: check the learner's curriculum assignment and its source material";
    case "flag_off":
      return "learning-svc's lesson script mode is authored_only while this tenant takes generated lessons only: check the lesson script mode on the deployment";
    case "served_gate_rejected":
      return `a lesson was generated and the served-lesson gate refused it, and ${NO_MATCHING_STORED_LESSON}`;
    case "no_generated_lesson":
      return "content selection ended without a generated lesson (no adaptive plan, a concept or an empty cell): read the lesson_generation_unavailable log line under the request id above (wouldHaveServed)";
    default:
      return null;
  }
}

/**
 * What an operator should do about a refused prepare, from the codes alone.
 * Null when there is nothing specific to say.
 */
export function prepareRefusalHint(failedGates: readonly string[], d: PrepareRefusalDiagnosis | null | undefined): string | null {
  if (!d) return null;
  if (!refusalHasDiagnosis(d)) {
    return failedGates.length > 0
      ? "the server sent no diagnosis with this refusal, so it predates the refusal contract: deploy the candidate and run again"
      : null;
  }
  const REVIEW_GATE = "redteam-review";
  const reasons = d.reviewFailureReasons;
  const lines: string[] = [];
  if (failedGates.includes(REVIEW_GATE)) {
    if (d.verdictOutcome === "unavailable_refused" || reasons.includes("reviewer_unavailable")) {
      lines.push(
        "the reviewer returned no verdict, so nothing was decided about the lesson: check ai-svc " +
          "/api/ai/redteam/review-call and the hosted test bridge under the request id above",
      );
    } else if (reasons.includes("reviewer_independence_violated")) {
      lines.push("the reviewer shares a model family with the generator: check the reviewer and generator model configuration");
    } else if (reasons.length > 0 && reasons.every((reason) => reason.endsWith(":low_confidence"))) {
      lines.push(
        "the reviewer named no fault but answered below the confidence threshold on the listed checks. The stored " +
          "verdict expires and the lesson is then reviewed again; if this repeats, read the evidence stored under the verdict id",
      );
    } else if (d.verdictOutcome === "rejected") {
      lines.push(
        d.contentSource === "authored" || d.contentSource === "authored_fallback"
          ? "the reviewer named a fault in the authored lesson (reason codes above). The lesson template needs the fix; " +
              "an identical request ends the same way until the lesson or the review basis changes"
          : "the reviewer named a fault in this lesson (reason codes above)" +
              (d.scriptRetired === true ? "; it was withdrawn and the next request generates a replacement" : ""),
      );
    } else {
      lines.push(reviewNotCompletedHint(reasons));
    }
  }
  const otherGates = failedGates.filter((gate) => gate !== REVIEW_GATE);
  if (otherGates.length > 0) {
    lines.push(`gate(s) outside the review failed (${otherGates.join(", ")}): these are deterministic checks of the lesson or of this learner's accommodations`);
  }
  if (d.fallbacksTried.includes("authored")) lines.push("the authored fallback was tried through the same gate and refused too");
  if (d.code === "lesson_generation_unavailable") {
    const generation = generationUnavailableHint(d.reason);
    if (generation) lines.push(generation);
  }
  return lines.length > 0 ? lines.join(". ") : null;
}

/** A definite refusal of a prepare (the server committed no session). */
export class PrepareRefusedError extends Error {
  readonly httpStatus: number;
  readonly code: string;
  readonly failedGates: string[];
  readonly diagnosis: PrepareRefusalDiagnosis;
  constructor(message: string, init: { httpStatus: number; code: string; failedGates: string[]; diagnosis: PrepareRefusalDiagnosis }) {
    super(message);
    this.name = "PrepareRefusedError";
    this.httpStatus = init.httpStatus;
    this.code = init.code;
    this.failedGates = init.failedGates;
    this.diagnosis = init.diagnosis;
  }
}

function safeEchoedRequestId(res: Response): string | null {
  const raw = res.headers.get("x-request-id");
  return raw && /^[A-Za-z0-9._:-]{1,128}$/.test(raw.trim()) ? raw.trim() : null;
}

export function buildLiveApi(
  base: string,
  env: Record<string, string | undefined>,
  transport: HttpTransport = createHttpTransport(),
): ControllerApi {
  const NATIVE = { "x-aivo-client": "native", accept: "application/json" };

  async function req(
    method: string,
    pathName: string,
    body: unknown,
    session?: Session,
    extraHeaders?: Record<string, string>,
    replay?: ReplayClass,
    sendOpts?: { policy?: Partial<RetryPolicy>; requestId?: string },
  ): Promise<{ status: number; json: unknown; setCookies: string[]; upstreamRequestId: string | null }> {
    const headers: Record<string, string> = {
      accept: "application/json",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(session?.cookie ? { cookie: session.cookie } : {}),
      ...(session?.accessToken && !session.cookie ? { authorization: `Bearer ${session.accessToken}` } : {}),
      ...extraHeaders,
    };
    const res = await transport.send(
      `${base}${pathName}`,
      {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        redirect: "manual",
      },
      {
        ...(replay ? { replay } : {}),
        ...(sendOpts?.policy ? { policy: sendOpts.policy } : {}),
        ...(sendOpts?.requestId ? { requestId: sendOpts.requestId } : {}),
      },
    );
    const json = await res.json().catch(() => null);
    const h = res.headers as unknown as { getSetCookie?: () => string[] };
    const setCookies = typeof h.getSetCookie === "function" ? h.getSetCookie() : ([res.headers.get("set-cookie")].filter(Boolean) as string[]);
    return { status: res.status, json, setCookies, upstreamRequestId: safeEchoedRequestId(res) };
  }

  // The web-local subjects fallback exists for an UNAVAILABLE BFF hop (network
  // error / timeout). A rate-limit budget running out, a write not replayed or
  // a cancellation is a real failure, never a reason to read somewhere else.
  const bffUnavailable = (err: unknown): null => {
    if (err instanceof HttpRetryError && err.code !== "request-failed" && err.code !== "request-timeout") throw err;
    return null;
  };

  const api: ControllerApi = {
    async familyJourney<T>(session: Session, method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
      const result = await req(method, "/api/bff/family/api/family/adult-journeys" + path, body, session, NATIVE,
        method === "GET" ? undefined : WRITE_REPLAY.familyCreateOrConsume);
      if (result.status !== 200 || !result.json || typeof result.json !== "object") {
        throw new Error(`family workspace ${method} failed: HTTP ${result.status}`);
      }
      return result.json as T;
    },
    diagnostics: { setAlias: (alias) => transport.setAlias(alias) },
    family: {
      async register(email, password, name, role) {
        const r = await req("POST", "/api/auth/register", { name, email, password, role }, undefined, undefined, WRITE_REPLAY.register);
        const env = r.json as Envelope<{ userId: string }> | null;
        if (env?.status === "success") return "created";
        if (r.status === 409 || env?.error?.code === "EMAIL_TAKEN") return "exists";
        // B6.5: account entry v2 closes the public register route (410
        // use_family_signup). A fixture account is then created through the
        // create-only test route, which never changes an account that exists.
        // The web route keeps the 410 but sanitizes the body to
        // REGISTER_FAILED / AIVO-AUTH-410 (apps/web/src/app/api/auth/register),
        // and identity-svc's register answers 410 for nothing else.
        const closedCode = (r.json as { error?: unknown } | null)?.error;
        const registerClosed =
          r.status === 410 &&
          (closedCode === "use_family_signup" ||
            env?.error?.code === "use_family_signup" ||
            (env?.error?.code === "REGISTER_FAILED" && (env.error as { ref?: unknown }).ref === "AIVO-AUTH-410"));
        if (registerClosed) {
          if (role !== "PARENT" && role !== "TEACHER") {
            throw new Error(`register closed (HTTP 410 use_family_signup) and the fixture register route serves PARENT and TEACHER only, not ${role}`);
          }
          const fixtureRegister = api.fixtures?.fixtureRegister;
          if (!fixtureRegister) {
            throw new Error("fixture-auth: register closed (HTTP 410 use_family_signup) and FIXTURE_AUTH_TOKEN is unset, so the fixture register route cannot be used");
          }
          const made = await fixtureRegister.call(api.fixtures, { email, password, name, role });
          return made.created ? "created" : "exists";
        }
        throw new Error(`register failed: HTTP ${r.status} ${env?.error?.code ?? ""} ${env?.error?.message ?? ""}`.trim());
      },
      async login(email, password) {
        const r = await req("POST", "/api/auth/login", { email, password }, undefined, undefined, WRITE_REPLAY.signIn);
        const env = r.json as Envelope<{ userId: string; tenantId: string }> | null;
        if (env?.status === "mfa_required") {
          throw new Error("account unexpectedly requires MFA — an MFA-armed seed hangs every password flow");
        }
        if (env?.status !== "success" || !env.data?.userId) {
          throw new Error(`HTTP ${r.status} ${env?.error?.code ?? ""} ${env?.error?.message ?? ""}`.trim());
        }
        const cookie = cookieHeader(r.setCookies);
        if (!cookie.includes("aivo_session=")) throw new Error("login succeeded but no aivo_session cookie was set");
        return { userId: env.data.userId, tenantId: env.data.tenantId ?? "", cookie };
      },
      async tokenSignIn(email, password) {
        const r = await req("POST", "/api/auth/token", { email, password }, undefined, NATIVE, WRITE_REPLAY.signIn);
        const env = r.json as Envelope<{ accessToken?: string; role?: string }> | null;
        if (r.status === 200 && env?.status === "success" && env.data?.accessToken) {
          return { ok: true, role: env.data.role, detail: `role=${env.data.role ?? "?"}` };
        }
        if (env?.status === "mfa_required") return { ok: false, detail: "account unexpectedly requires MFA" };
        return { ok: false, detail: `HTTP ${r.status}` };
      },
      async verifiedInvitationRecipient(session, email) {
        const r = await req("GET", "/api/bff/identity/api/users/me/profile", undefined, session, NATIVE);
        const profile = (r.json as { profile?: { id?: string; email?: string; emailVerified?: boolean } } | null)?.profile;
        return r.status === 200 && !!session.userId && profile?.id === session.userId &&
          profile.emailVerified === true && profile.email?.trim().toLowerCase() === email.trim().toLowerCase();
      },
      async usersMe(session) {
        const r = await req("GET", "/api/bff/identity/api/users/me", undefined, session, NATIVE);
        return { ok: r.status === 200, detail: `HTTP ${r.status}` };
      },
      async listLearners(session) {
        const r = await req("GET", "/api/parent/learners", undefined, session);
        const env = r.json as Envelope<Array<{ id?: string; firstName?: string; gradeBand?: string; status?: string }>> | null;
        if (env?.status !== "success" || !Array.isArray(env.data)) {
          throw new Error(`roster read failed: HTTP ${r.status}`);
        }
        return env.data
          .filter((l): l is { id: string; firstName: string; lastName?: string; gradeBand?: string; status?: string } => Boolean(l?.id))
          .map((l) => ({ id: l.id, firstName: l.firstName ?? "", lastName: (l as { lastName?: string }).lastName ?? "", gradeBand: l.gradeBand, setupComplete: l.status !== "setup_needed" }));
      },
      async baselineReadiness(session, learnerId) {
        const r = await req(
          "GET",
          `/api/bff/assessment/api/assessments/baseline/${encodeURIComponent(learnerId)}/readiness`,
          undefined,
          session,
        );
        const wire = r.json as {
          status?: string;
          canStart?: boolean;
          blockers?: unknown;
          data?: { status?: string; canStart?: boolean; blockers?: unknown };
          error?: { code?: string };
        } | null;
        const projection = wire?.data ?? wire;
        if (
          r.status !== 200 ||
          typeof projection?.status !== "string" ||
          typeof projection.canStart !== "boolean" ||
          !Array.isArray(projection.blockers)
        ) {
          throw new Error(`canonical baseline readiness read failed: HTTP ${r.status} ${wire?.error?.code ?? ""}`.trim());
        }
        // Blocker codes are machine codes + ids only (PII-safe by contract).
        const blockerCodes = projection.blockers.map((blocker: unknown) => {
          if (!blocker || typeof blocker !== "object" || !("code" in blocker) ||
              typeof blocker.code !== "string" || !blocker.code) {
            throw new TypeError("canonical baseline readiness blocker code must be a non-empty string");
          }
          return blocker.code;
        });
        return { status: projection.status, canStart: projection.canStart, blockerCodes };
      },
      async guardianConsentActive(session, learnerId) {
        const r = await req("GET", `/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}`, undefined, session);
        const env = r.json as Envelope<{ active?: unknown }> | null;
        if (r.status !== 200 || env?.status !== "success" || typeof env.data?.active !== "boolean") {
          throw new Error(`guardian consent read failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
        return env.data.active;
      },
      async grantGuardianConsent(session, learnerId, evidenceRef) {
        // The enrollment scope mobile activation grants since the one consent
        // covers AI (owner decision 2026-12-03), third-party AI included, so a
        // fixture learner is never one the parent's ask-once question is for.
        const r = await req(
          "POST",
          "/api/compliance/consent",
          { action: "grant", learnerId, method: "in_app_attestation", scope: "ai_tutoring,data_processing,third_party_ai", evidenceRef },
          session,
        );
        const env = r.json as Envelope<{ id?: string; status?: string }> | null;
        if (r.status !== 200 || env?.status !== "success" ||
            typeof env.data?.id !== "string" || !env.data.id || env.data.status !== "active") {
          throw new Error(`guardian consent grant failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
      },
      async thirdPartyAiConsentActive(session, learnerId) {
        const r = await req("GET", `/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}`, undefined, session);
        const env = r.json as Envelope<{ thirdPartyAi?: unknown }> | null;
        if (r.status !== 200 || env?.status !== "success" || typeof env.data?.thirdPartyAi !== "boolean") {
          throw new Error(`third-party AI consent read failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
        return env.data.thirdPartyAi;
      },
      async grantThirdPartyAiConsent(session, learnerId, evidenceRef) {
        const current = await req("GET", `/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}`, undefined, session);
        const currentEnv = current.json as Envelope<{ active?: unknown; thirdPartyAi?: unknown }> | null;
        if (current.status !== 200 || currentEnv?.status !== "success" || typeof currentEnv.data?.active !== "boolean") {
          throw new Error(`guardian consent read failed: HTTP ${current.status} ${currentEnv?.error?.code ?? ""}`.trim());
        }
        if (currentEnv.data.thirdPartyAi === true) return;
        if (!currentEnv.data.active) {
          const baseGrant = await req(
            "POST",
            "/api/compliance/consent",
            { action: "grant", learnerId, method: "in_app_attestation", scope: "ai_tutoring,data_processing", evidenceRef },
            session,
          );
          const baseEnv = baseGrant.json as Envelope<{ id?: string; status?: string }> | null;
          if (baseGrant.status !== 200 || baseEnv?.status !== "success" ||
              typeof baseEnv.data?.id !== "string" || !baseEnv.data.id || baseEnv.data.status !== "active") {
            throw new Error(`guardian consent grant failed: HTTP ${baseGrant.status} ${baseEnv?.error?.code ?? ""}`.trim());
          }
        }
        const r = await req(
          "POST",
          "/api/compliance/consent",
          { action: "set_ai_processing", learnerId, allowed: true, evidenceRef },
          session,
        );
        const env = r.json as Envelope<{ updated?: unknown; allowed?: unknown }> | null;
        if (r.status !== 200 || env?.status !== "success" || env.data?.updated !== true || env.data?.allowed !== true) {
          throw new Error(`third-party AI consent grant failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
      },
      async saveAssessmentSection(session, learnerId, section, answers) {
        const r = await req(
          "PATCH",
          `/api/assessments/${encodeURIComponent(learnerId)}/${encodeURIComponent(section)}`,
          answers,
          session,
        );
        const wire = r.json as { status?: string; error?: { code?: string } } | null;
        if (r.status !== 200 || wire?.status !== "success") {
          throw new Error(`parent assessment section save failed: HTTP ${r.status} ${wire?.error?.code ?? ""}`.trim());
        }
      },
      async submitAssessment(session, learnerId) {
        const r = await req(
          "POST",
          `/api/assessments/${encodeURIComponent(learnerId)}/submit`,
          { relationship: "parent" },
          session,
        );
        const wire = r.json as {
          status?: string;
          data?: { syncStatus?: unknown; syncError?: string | null };
          error?: { code?: string };
        } | null;
        if (r.status !== 200 || wire?.status !== "success") {
          throw new Error(`parent assessment submit failed: HTTP ${r.status} ${wire?.error?.code ?? ""}`.trim());
        }
        if (typeof wire.data?.syncStatus !== "string") {
          throw new TypeError("parent assessment submit response syncStatus must be a string");
        }
        return {
          syncStatus: wire.data.syncStatus,
          syncError: wire.data.syncError ?? null,
        };
      },
      async focusEntitlement(session, learnerId) {
        const r = await req("GET", `/api/parent/learners/${encodeURIComponent(learnerId)}/focus/entitlement`, undefined, session);
        type Resolution = { granted?: boolean; decision?: string; source?: string | null };
        const env = r.json as Envelope<{ resolution?: Resolution }> | null;
        const resolution = env?.status === "success" ? env.data?.resolution : undefined;
        if (r.status !== 200 || typeof resolution?.granted !== "boolean" || typeof resolution.decision !== "string") {
          throw new Error(`Focus entitlement read failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
        return {
          granted: resolution.granted,
          decision: resolution.decision,
          source: resolution.source ?? null,
        };
      },
      async canonicalLearnerIds(session) {
        const res = await transport.send(`${base}/api/bff/family/api/family/activity-feed/${encodeURIComponent(session.userId)}`, {
          headers: { cookie: session.cookie ?? "", accept: "application/json" },
        });
        if (!res.ok) {
          throw new Error(`canonical roster probe failed (HTTP ${res.status}) — family-svc must answer before a learner id can be trusted`);
        }
        const wire = (await res.json().catch(() => null)) as { learners?: Array<{ id?: string; relationship?: unknown }> } | null;
        if (!Array.isArray(wire?.learners)) throw new Error("canonical roster probe returned no learners[] — refusing to guess");
        // D10: the roster also lists the parent's co-parent seats
        // (`relationship: "co_parent"`), which the parent does not own; only
        // owner entries (or a pre-D10 entry with no relationship) are this
        // parent's learners, as web guardianship reads them.
        return new Set(
          wire.learners
            .filter((l) => l?.relationship === undefined || l?.relationship === "owner")
            .map((l) => l?.id)
            .filter((id): id is string => Boolean(id)),
        );
      },
      async createLearner(session, input) {
        // The BFF refuses an add-learner save without an operation reference
        // (428 IDEMPOTENCY_KEY_REQUIRED): identity-svc dedupes the provisioning
        // on it. One reference per attempt, as the product clients mint it
        // (apps/web/src/lib/api/operation-key.ts). This write is never replayed
        // (WRITE_REPLAY: unsafe), so one call is exactly one attempt.
        const r = await req(
          "POST",
          "/api/parent/learners",
          { firstName: input.firstName, grade: input.gradeBand },
          session,
          { "idempotency-key": learnerOperationKey() },
        );
        const env = r.json as Envelope<{ id: string; firstName: string }> | null;
        if (env?.status !== "success" || !env.data?.id) {
          throw new Error(`learner creation failed: HTTP ${r.status} ${env?.error?.code ?? ""} ${env?.error?.message ?? ""}`.trim());
        }
        return { id: env.data.id, firstName: env.data.firstName ?? input.firstName, gradeBand: input.gradeBand, setupComplete: false };
      },
      async createCaregiverInvite(session, learnerId, email) {
        // REAL parent product route — the raw token appears ONLY in this 201
        // response and leaves the controller only fingerprinted or via
        // --secrets-out (never the manifest, never a log line).
        const r = await req("POST", `/api/bff/family/api/access/learner/${encodeURIComponent(learnerId)}/invite/caregiver`, { email }, session, undefined, WRITE_REPLAY.familyCreateOrConsume);
        const j = r.json as { id?: string; publicRef?: string; token?: string; expiresAt?: string; error?: string } | null;
        if (r.status !== 201 || !j?.id || !j.token) {
          throw new Error(`collaboration invite creation failed: HTTP ${r.status} ${j?.error ?? ""}`.trim());
        }
        return { id: j.id, publicRef: j.publicRef ?? "", token: j.token, expiresAt: j.expiresAt ?? "" };
      },
      async tokenSession(email, password) {
        // Same native transport as tokenSignIn, but KEEPS the Bearer token so
        // the controller can drive invitee-side product routes (invitation
        // acceptance, caseload reads) as the caregiver/therapist account.
        const r = await req("POST", "/api/auth/token", { email, password }, undefined, NATIVE, WRITE_REPLAY.signIn);
        const env = r.json as Envelope<{ userId?: string; tenantId?: string; accessToken?: string }> | null;
        if (r.status !== 200 || env?.status !== "success" || !env.data?.accessToken) {
          throw new Error(`native token sign-in failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
        return { userId: env.data.userId ?? "", tenantId: env.data.tenantId ?? "", accessToken: env.data.accessToken };
      },
      async acceptAccessInvitation(session, invitationId, token) {
        // REAL acceptance route, called AS THE INVITEE (Bearer session). The
        // single-use raw token proves inbox control; family-svc creates the
        // ACCEPTED grant row + permissions + status history in one tx.
        const r = await req("POST", `/api/bff/family/api/access/invitations/${encodeURIComponent(invitationId)}/accept`, { token }, session, undefined, WRITE_REPLAY.familyCreateOrConsume);
        const j = r.json as { grantId?: string; status?: string; error?: string } | null;
        if (r.status !== 201 || !j?.grantId) {
          throw new Error(`access invitation acceptance failed: HTTP ${r.status} ${j?.error ?? ""}`.trim());
        }
        return { grantId: j.grantId, status: j.status ?? "" };
      },
      async inviteTherapistToTeam(session, learnerId, email) {
        // REAL parent learner-team route — auto-accepts for an existing
        // account, idempotent for an existing active link, seat-gated by the
        // learner's plan (a 4xx here surfaces verbatim so the seat cause is
        // visible in the alias detail).
        const r = await req("POST", `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/therapists/invite`, { email }, session, undefined, WRITE_REPLAY.teamInvite);
        const j = r.json as { id?: string; status?: string; idempotent?: boolean; error?: string } | null;
        if (r.status >= 300 || !j?.status) {
          throw new Error(`learner-team therapist invite failed: HTTP ${r.status} ${j?.error ?? ""}`.trim());
        }
        return { id: j.id, status: j.status, idempotent: j.idempotent === true };
      },
      async therapistCaseload(session) {
        // Ordinary therapist caseload read (the mobile Clients tab's source).
        const r = await req("GET", "/api/bff/family/api/family/therapist/caseload", undefined, session);
        const j = r.json as Array<{ id?: string; name?: string }> | { error?: string } | null;
        if (r.status !== 200 || !Array.isArray(j)) {
          throw new Error(`therapist caseload read failed: HTTP ${r.status}`);
        }
        // `name` is what the client list renders (TherapistNotes chips) —
        // the caseload bound classifies stale links by it.
        return j
          .filter((c): c is { id: string; name?: string } => Boolean(c?.id))
          .map((c) => ({ id: c.id, ...(typeof c.name === "string" ? { name: c.name } : {}) }));
      },
      async teacherLearningContexts(session) {
        const r = await req("GET", "/api/bff/family/api/teacher/learning-contexts", undefined, session);
        const j = r.json as { contexts?: Array<{ id?: string; kind?: string; name?: string }> } | null;
        if (r.status !== 200 || !Array.isArray(j?.contexts)) {
          throw new Error(`teacher learning-contexts read failed: HTTP ${r.status}`);
        }
        return j.contexts
          .filter((c): c is { id: string; kind: string; name?: string } => Boolean(c?.id && c.kind))
          .map((c) => ({ id: c.id, kind: c.kind, ...(typeof c.name === "string" ? { name: c.name } : {}) }));
      },
    },
    team: {
      // The parent's OWN learner-team routes (family-svc learner-team.ts via
      // the BFF, requireParentOwner): the caseload bound reads the stale
      // learner's team and soft-revokes only the E2E therapist's membership.
      async members(session, learnerId) {
        const r = await req("GET", `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/members`, undefined, session);
        const j = r.json as { members?: Array<{ id?: string; role?: string; email?: string; userId?: string; status?: string; source?: string }> } | null;
        if (r.status === 403) throw new LearnerTeamNotOwnerError(learnerId);
        if (r.status !== 200 || !Array.isArray(j?.members)) {
          throw new Error(`learner-team members read failed: HTTP ${r.status}`);
        }
        return j.members
          .filter((m): m is { id: string; role: string; email?: string; userId?: string; status?: string; source?: string } => Boolean(m?.id && m?.role))
          .map((m) => ({
            id: m.id,
            role: m.role,
            email: m.email,
            userId: m.userId,
            status: m.status,
            ...(typeof m.source === "string" ? { source: m.source } : {}),
          }));
      },
      async entitlements(session, learnerId) {
        const r = await req(
          "GET",
          `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/entitlements`,
          undefined,
          session,
        );
        const j = r.json as {
          roles?: { teacher?: { availableCount?: number | null } };
        } | null;
        const availableCount = j?.roles?.teacher?.availableCount;
        if (r.status !== 200 || typeof availableCount !== "number" && availableCount !== null) {
          throw new Error(`learner-team entitlements read failed: HTTP ${r.status}`);
        }
        return { teacherAvailableCount: availableCount };
      },
      async careMembers(session, learnerId) {
        const r = await req(
          "GET",
          `/api/bff/family/api/family/collaboration/${encodeURIComponent(learnerId)}/members`,
          undefined,
          session,
        );
        const j = r.json as {
          teachers?: Array<{ id?: string; teacherEmail?: string; teacherUserId?: string; userId?: string; status?: string; source?: string }>;
        } | null;
        if (r.status !== 200 || !Array.isArray(j?.teachers)) {
          throw new Error(`CareTeam member read failed: HTTP ${r.status}`);
        }
        return j.teachers
          .filter((member): member is { id: string; teacherEmail?: string; teacherUserId?: string; userId?: string; status?: string; source?: string } => Boolean(member?.id))
          .map((member) => ({
            id: member.id,
            role: "teacher",
            email: member.teacherEmail,
            userId: member.userId ?? member.teacherUserId,
            status: member.status,
            ...(typeof member.source === "string" ? { source: member.source } : {}),
          }));
      },
      async revokeCareMember(session, learnerId, memberId, role) {
        const r = await req(
          "DELETE",
          `/api/bff/family/api/family/collaboration/${encodeURIComponent(learnerId)}/member/${encodeURIComponent(memberId)}?memberType=${encodeURIComponent(role)}`,
          undefined,
          session,
          undefined,
          WRITE_REPLAY.familyCreateOrConsume,
        );
        if (r.status !== 200) {
          throw new Error(`CareTeam member revoke failed: HTTP ${r.status}`);
        }
      },
      async removeMember(session, learnerId, memberId) {
        const r = await req(
          "DELETE",
          `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/members/${encodeURIComponent(memberId)}`,
          undefined,
          session,
          undefined,
          WRITE_REPLAY.familyCreateOrConsume,
        );
        const j = r.json as { status?: string; error?: string } | null;
        if (r.status !== 200 || j?.status !== "removed") {
          throw new Error(`learner-team member removal failed: HTTP ${r.status} ${j?.error ?? ""}`.trim());
        }
      },
    },
    pin: {
      async set(session, learnerId, pin) {
        const r = await req("POST", `/api/parent/learners/${encodeURIComponent(learnerId)}/pin`, { pin }, session, undefined, WRITE_REPLAY.setToValue);
        const env = r.json as Envelope<{ saved: boolean }> | null;
        if (env?.status !== "success") {
          throw new Error(`PIN set failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
      },
      async configured(session, learnerId) {
        // CONFIG READ / NO-OP: the device-profile registration validates "a PIN
        // is configured" (409 PIN_REQUIRED when not) WITHOUT any sign-in
        // attempt, so identity-svc's brute-force budget is never spent.
        const r = await req("POST", "/api/auth/learner-profiles", { learnerId }, session, undefined, WRITE_REPLAY.deviceProfile);
        if (r.status === 200) return true;
        const env = r.json as Envelope<never> | null;
        if (r.status === 409 && env?.error?.code === "PIN_REQUIRED") return false;
        throw new Error(`PIN config read failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
      },
    },
    language: {
      // Self-scoped product route (web BFF edge of the canonical store) — the
      // SAME endpoint useAccountLocale reconciles from on every sign-in, so a
      // heal here is exactly what the device will read next launch.
      async read(session) {
        const r = await req("GET", "/api/account/language-preferences", undefined, session);
        const j = r.json as { status?: string; data?: { stored?: boolean; preferences?: { uiLocale?: string } } } | null;
        if (r.status !== 200 || j?.status !== "ok" || !j.data) {
          throw new Error(`language-preferences read failed: HTTP ${r.status} ${(j as { code?: string } | null)?.code ?? ""}`.trim());
        }
        return { uiLocale: String(j.data.preferences?.uiLocale ?? ""), stored: j.data.stored === true };
      },
      async set(session, uiLocale) {
        const r = await req("PATCH", "/api/account/language-preferences", { uiLocale }, session, undefined, WRITE_REPLAY.setToValue);
        const j = r.json as { status?: string; code?: string } | null;
        if (r.status !== 200 || j?.status !== "ok") {
          throw new Error(`language-preferences write failed: HTTP ${r.status} ${j?.code ?? ""}`.trim());
        }
      },
    },
    // learning-svc through the BFF: the store the parent sessions / session-review
    // surfaces read on staging (the web-local mirror only answers on setup-degrade).
    lessonShell: {
      async summaries(session, learnerId) {
        const r = await req("GET", `/api/bff/learning/api/learning/lesson-shell/summaries/${encodeURIComponent(learnerId)}`, undefined, session);
        const rows = r.json as Array<{ sessionId?: string; tutorSlug?: string; summary?: { completed?: boolean } }> | null;
        if (r.status !== 200 || !Array.isArray(rows)) {
          throw new Error(`lesson-shell summaries read failed: HTTP ${r.status}`);
        }
        return rows.filter((row): row is { sessionId: string; tutorSlug?: string; summary?: { completed?: boolean } } => Boolean(row?.sessionId));
      },
      async parentSessions(session, learnerId) {
        // family-svc: the learner's 20 most recent lesson sessions — the exact
        // read the parent Sessions screen (ParentSessions.tsx → listSessions)
        // renders `sessions-row-<id>` from.
        const r = await req("GET", `/api/bff/family/api/family/learners/${encodeURIComponent(learnerId)}/sessions`, undefined, session);
        const rows = r.json as Array<{ id?: string; kind?: string }> | null;
        if (r.status !== 200 || !Array.isArray(rows)) {
          throw new Error(`family learner sessions read failed: HTTP ${r.status}`);
        }
        return rows
          .filter((row): row is { id: string; kind?: string } => typeof row?.id === "string" && row.id.length > 0)
          .map((row) => ({ id: row.id, ...(typeof row.kind === "string" ? { kind: row.kind } : {}) }));
      },
      async prepare(session, input) {
        const maxAttempts = 1 + LESSON_SHELL_PREPARE_GATE_RETRIES;
        const attemptOnce = async (attempt: number): Promise<{ sessionId: string }> => {
          const opKey = prepareOperationKey();
          const reqId = prepareRequestId();
          const startedAt = transport.now();
          let upstreamRequestId: string | null = null;
          let reconcilePolls = 0;

          type PrepareWire = {
            status?: string;
            operationState?: string;
            sessionId?: string;
            error?: string;
            code?: string;
            failedGates?: unknown;
            retryAfterMs?: unknown;
            contentSource?: unknown;
            requestId?: unknown;
          };

          const gatesOf = (j: PrepareWire | null): string[] =>
            Array.isArray(j?.failedGates)
              ? j.failedGates.filter((g): g is string => typeof g === "string" && g.length > 0)
              : [];

          const recordTrace = (partial: Omit<PrepareTraceEntry, "requestId" | "upstreamRequestId" | "operationKey" | "tutorSlug" | "elapsedMs" | "reconcilePolls">) => {
            transport.prepareTraces.push({
              requestId: reqId,
              upstreamRequestId,
              operationKey: opKey,
              tutorSlug: input.tutorSlug,
              elapsedMs: Math.max(0, transport.now() - startedAt),
              reconcilePolls,
              attempt,
              ...partial,
            });
          };

          const formatFailure = (status: number, j: PrepareWire | null): string => {
            const gates = gatesOf(j);
            const suffix = gates.length > 0 ? ` (failedGates: ${gates.join(", ")})` : "";
            const why = j?.status ?? j?.code ?? j?.error ?? "";
            const diagnosis = describePrepareRefusal(parsePrepareRefusal(j));
            const attempts = attempt > 1 ? ` [attempt ${attempt} of ${maxAttempts}]` : "";
            return `lesson-shell prepare failed: HTTP ${status} ${why}${suffix}${diagnosis ? ` ${diagnosis}` : ""}${attempts} [requestId=${reqId}]`.trim();
          };
          /** Record and build the error for a definite refusal or failure response. */
          const refused = (status: number, j: PrepareWire | null): Error => {
            const gates = gatesOf(j);
            const reason = String(j?.code ?? j?.error ?? j?.status ?? `http_${status}`);
            const isRefusal = status === 503 || status === 409;
            const diagnosis = parsePrepareRefusal(j);
            recordTrace({
              httpStatus: status,
              outcome: isRefusal ? "refused" : "error",
              safeReasonCodes: reason ? [reason] : [],
              failedGates: gates,
              contentSource: typeof j?.contentSource === "string" ? j.contentSource : null,
              ...(isRefusal ? { refusal: diagnosis } : {}),
            });
            return isRefusal
              ? new PrepareRefusedError(formatFailure(status, j), { httpStatus: status, code: reason, failedGates: gates, diagnosis })
              : new Error(formatFailure(status, j));
          };

          let postRes: { status: number; json: unknown; upstreamRequestId: string | null } | null = null;
          let postTimeoutErr: HttpRetryError | null = null;
          try {
            postRes = await req(
              "POST",
              "/api/bff/learning/api/learning/lesson-shell/prepare",
              {
                learnerId: input.learnerId,
                tutorSlug: input.tutorSlug,
                mode: input.mode ?? "lesson",
                startFresh: input.startFresh ?? true,
                acceptsStatuses: ["preparing"],
              },
              session,
              { "idempotency-key": opKey },
              WRITE_REPLAY.lessonShellPrepare,
              {
                policy: { requestTimeoutMs: LESSON_SHELL_PREPARE_REQUEST_TIMEOUT_MS },
                requestId: reqId,
              },
            );
            upstreamRequestId = postRes.upstreamRequestId;
          } catch (err) {
            if (err instanceof HttpRetryError && err.code === "request-timeout") {
              // Ambiguous write: NEVER replay POST; reconcile through the authorized GET below.
              postTimeoutErr = err;
            } else {
              const isCancelled = err instanceof HttpRetryError && err.code === "cancelled";
              recordTrace({
                httpStatus: err instanceof HttpRetryError ? err.status : null,
                outcome: isCancelled ? "cancelled" : "error",
                safeReasonCodes: [err instanceof HttpRetryError ? err.code : "prepare_transport_error"],
                failedGates: [],
                contentSource: null,
              });
              throw err;
            }
          }

          if (postRes) {
            const j = postRes.json as PrepareWire | null;
            if (!upstreamRequestId && typeof j?.requestId === "string" && j.requestId) {
              upstreamRequestId = j.requestId;
            }
            if (postRes.status === 200 && j?.sessionId) {
              recordTrace({
                httpStatus: 200,
                outcome: "ready",
                safeReasonCodes: [],
                failedGates: [],
                contentSource: typeof j.contentSource === "string" ? j.contentSource : null,
              });
              return { sessionId: j.sessionId };
            }
            const isPending =
              postRes.status === 202 &&
              (j?.status === "preparing" || j?.operationState === "pending");
            if (!isPending) throw refused(postRes.status, j);
          }

          // Reconcile pending (202) or timed-out POST through authorized GET only.
          const reconcilePath = `/api/bff/learning/api/learning/lesson-shell/prepare?learnerId=${encodeURIComponent(input.learnerId)}&tutorSlug=${encodeURIComponent(input.tutorSlug)}`;
          const initialJson = (postRes?.json ?? null) as PrepareWire | null;
          let pollWaitMs = postTimeoutErr
            ? 0
            : typeof initialJson?.retryAfterMs === "number" && Number.isFinite(initialJson.retryAfterMs)
              ? Math.min(5_000, Math.max(500, initialJson.retryAfterMs))
              : LESSON_SHELL_PREPARE_POLL_MS;

          while (true) {
            if (transport.signal?.aborted) {
              recordTrace({
                httpStatus: null,
                outcome: "cancelled",
                safeReasonCodes: ["cancelled"],
                failedGates: [],
                contentSource: null,
              });
              throw new HttpRetryError(
                "cancelled",
                "GET /api/bff/learning/api/learning/lesson-shell/prepare",
                `prepare reconciliation cancelled [requestId=${reqId}]`,
                { attempts: reconcilePolls, elapsedMs: Math.max(0, transport.now() - startedAt), status: null, correlationId: reqId },
              );
            }
            const elapsed = transport.now() - startedAt;
            const remaining = LESSON_SHELL_PREPARE_RECONCILE_BUDGET_MS - elapsed;
            if (remaining <= 0) break;
            if (pollWaitMs > 0) {
              try {
                await transport.sleep(Math.min(pollWaitMs, remaining), transport.signal);
              } catch {
                recordTrace({
                  httpStatus: null,
                  outcome: "cancelled",
                  safeReasonCodes: ["cancelled"],
                  failedGates: [],
                  contentSource: null,
                });
                throw new HttpRetryError(
                  "cancelled",
                  "GET /api/bff/learning/api/learning/lesson-shell/prepare",
                  `prepare reconciliation cancelled during wait [requestId=${reqId}]`,
                  { attempts: reconcilePolls, elapsedMs: Math.max(0, transport.now() - startedAt), status: null, correlationId: reqId },
                );
              }
            }
            if (transport.signal?.aborted) {
              recordTrace({
                httpStatus: null,
                outcome: "cancelled",
                safeReasonCodes: ["cancelled"],
                failedGates: [],
                contentSource: null,
              });
              throw new HttpRetryError(
                "cancelled",
                "GET /api/bff/learning/api/learning/lesson-shell/prepare",
                `prepare reconciliation cancelled [requestId=${reqId}]`,
                { attempts: reconcilePolls, elapsedMs: Math.max(0, transport.now() - startedAt), status: null, correlationId: reqId },
              );
            }

            reconcilePolls += 1;
            let pollRes: { status: number; json: unknown; upstreamRequestId: string | null };
            try {
              pollRes = await req("GET", reconcilePath, undefined, session, { "idempotency-key": opKey });
            } catch (err) {
              const isCancelled = err instanceof HttpRetryError && err.code === "cancelled";
              recordTrace({
                httpStatus: err instanceof HttpRetryError ? err.status : null,
                outcome: isCancelled ? "cancelled" : "timeout",
                safeReasonCodes: [err instanceof HttpRetryError ? err.code : "reconcile_failed"],
                failedGates: [],
                contentSource: null,
              });
              throw postTimeoutErr && !isCancelled ? postTimeoutErr : err;
            }

            if (pollRes.upstreamRequestId) upstreamRequestId = pollRes.upstreamRequestId;
            const pj = pollRes.json as PrepareWire | null;
            if (pollRes.status === 200 && pj?.sessionId && pj.operationState !== "expired") {
              recordTrace({
                httpStatus: 200,
                outcome: "ready",
                safeReasonCodes: [],
                failedGates: [],
                contentSource: typeof pj.contentSource === "string" ? pj.contentSource : null,
              });
              return { sessionId: pj.sessionId };
            }
            if (pollRes.status === 202 && (pj?.operationState === "pending" || pj?.status === "preparing")) {
              pollWaitMs =
                typeof pj?.retryAfterMs === "number" && Number.isFinite(pj.retryAfterMs)
                  ? Math.min(5_000, Math.max(500, pj.retryAfterMs))
                  : LESSON_SHELL_PREPARE_POLL_MS;
              continue;
            }
            if (pollRes.status === 200 && (pj?.operationState === "expired" || pj?.status === "expired")) {
              recordTrace({
                httpStatus: 200,
                outcome: "expired",
                safeReasonCodes: ["prepare_operation_expired"],
                failedGates: [],
                contentSource: null,
              });
              throw new Error(`lesson-shell prepare failed: prepare_operation_expired [requestId=${reqId}]`);
            }
            if (pollRes.status === 404) {
              if (postTimeoutErr) {
                // The server never recorded the timed-out write (or predates GET reconcile);
                // never replay POST — surface the original request-timeout honestly.
                recordTrace({
                  httpStatus: null,
                  outcome: "timeout",
                  safeReasonCodes: ["request-timeout", "prepare_operation_not_found"],
                  failedGates: [],
                  contentSource: null,
                });
                throw postTimeoutErr;
              }
              recordTrace({
                httpStatus: 404,
                outcome: "expired",
                safeReasonCodes: ["prepare_operation_not_found"],
                failedGates: [],
                contentSource: null,
              });
              throw new Error(`lesson-shell prepare failed: HTTP 404 prepare_operation_not_found [requestId=${reqId}]`);
            }
            // Terminal refusal (503 lesson_gate_failed, 409 content_quarantined, etc.)
            throw refused(pollRes.status, pj);
          }

          recordTrace({
            httpStatus: postRes?.status ?? null,
            outcome: "timeout",
            safeReasonCodes: ["prepare_reconcile_timeout"],
            failedGates: [],
            contentSource: null,
          });
          throw new HttpRetryError(
            "request-timeout",
            "POST /api/bff/learning/api/learning/lesson-shell/prepare",
            `operation remained pending after ${reconcilePolls} reconcile poll(s) (${Math.max(0, transport.now() - startedAt)} ms) [requestId=${reqId}]`,
            { attempts: 1 + reconcilePolls, elapsedMs: Math.max(0, transport.now() - startedAt), status: postRes?.status ?? null, correlationId: reqId },
          );
        };

        for (let attempt = 1; ; attempt += 1) {
          try {
            return await attemptOnce(attempt);
          } catch (err) {
            const schedule = prepareRetrySchedule(err);
            if (!schedule || attempt >= maxAttempts || transport.signal?.aborted) throw err;
            const waitMs = schedule[attempt - 1] ?? schedule[schedule.length - 1] ?? 0;
            try {
              await transport.sleep(waitMs, transport.signal);
            } catch {
              // Cancelled while waiting: the refusal already on record is the honest outcome.
              throw err;
            }
          }
        }
      },
      async complete(session, sessionId) {
        const r = await req("POST", `/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/complete`, {}, session, undefined, WRITE_REPLAY.lessonShellComplete);
        const j = r.json as { sessionId?: string; status?: string; error?: string; stage?: string; sqlstate?: string; correlationId?: string } | null;
        if (r.status !== 200 || !j?.sessionId || j.status !== "COMPLETED") {
          const why = [j?.error, j?.stage && `stage=${j.stage}`, j?.sqlstate && `sqlstate=${j.sqlstate}`, j?.correlationId && `correlationId=${j.correlationId}`].filter(Boolean).join(" ");
          throw new Error(`lesson-shell complete failed: HTTP ${r.status} ${why}`.trim());
        }
        return { sessionId: j.sessionId, status: j.status };
      },
      async abandon(session, sessionId) {
        const r = await req("POST", `/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/abandon`, {}, session);
        return { ok: r.status === 200 || r.status === 204 };
      },
    },
    learning: {
      async adaptiveDomains(session, learnerId) {
        // The ordinary read the mobile listAdaptiveDomains uses — reports each
        // adaptive domain's latest entry-check state so the entry_check re-arm
        // observes and re-verifies through the product surface, never the
        // fixture response.
        const r = await req("GET", `/api/bff/learning/api/learning/learners/${encodeURIComponent(learnerId)}/adaptive/domains`, undefined, session);
        const j = r.json as {
          domains?: Array<{ tutorSlug?: unknown; entryCheck?: { available?: unknown; status?: unknown; sessionId?: unknown } | null }>;
        } | null;
        if (r.status !== 200 || !Array.isArray(j?.domains)) {
          throw new Error(`adaptive domains read failed: HTTP ${r.status}`);
        }
        return {
          domains: j.domains.map((d) => {
            if (typeof d?.tutorSlug !== "string" || !d.tutorSlug) {
              throw new Error("adaptive domains read returned a missing or invalid tutorSlug");
            }
            const entryCheck = d.entryCheck;
            if (entryCheck == null) return { tutorSlug: d.tutorSlug, entryCheck: null };
            if (
              typeof entryCheck.available !== "boolean" ||
              !(entryCheck.status === null || typeof entryCheck.status === "string") ||
              !(entryCheck.sessionId === null || typeof entryCheck.sessionId === "string")
            ) {
              throw new Error("adaptive domains read returned a malformed entry-check projection");
            }
            return {
              tutorSlug: d.tutorSlug,
              entryCheck: { available: entryCheck.available, status: entryCheck.status, sessionId: entryCheck.sessionId },
            };
          }),
        };
      },
    },
    iep: {
      // The teacher's IEP wizard routes, called with the fixture teacher's
      // Bearer session exactly as the mobile IEP screens do.
      async authorableLearners(session) {
        const r = await req("GET", "/api/iep/authorable-learners", undefined, session);
        const j = r.json as { data?: Array<{ id?: unknown; name?: unknown }> } | null;
        if (r.status !== 200 || !Array.isArray(j?.data)) throw new Error(`IEP authorable-learners read failed: HTTP ${r.status}`);
        return j.data
          .filter((l): l is { id: string; name?: unknown } => typeof l?.id === "string" && l.id.length > 0)
          .map((l) => ({ id: l.id, ...(typeof l.name === "string" ? { name: l.name } : {}) }));
      },
      async openDraft(session, learnerId) {
        // The wizard's own create-or-resume: never replayed (a timeout may
        // still have created the version; the next run resumes it).
        const r = await req("POST", `/api/iep-canonical/learners/${encodeURIComponent(learnerId)}/draft`, {}, session);
        const j = r.json as { code?: unknown; error?: { code?: unknown }; plan?: { id?: unknown }; version?: { id?: unknown } } | null;
        const code = typeof j?.code === "string" ? j.code : typeof j?.error?.code === "string" ? j.error.code : undefined;
        return {
          status: r.status,
          ...(code ? { code } : {}),
          ...(typeof j?.plan?.id === "string" ? { planId: j.plan.id } : {}),
          ...(typeof j?.version?.id === "string" ? { versionId: j.version.id } : {}),
        };
      },
    },
    teacherCurriculum: {
      // The teacher's OWN curriculum workspace routes (family-svc
      // curriculum-workspace.ts via the BFF, requireTeacher) — called with the
      // fixture teacher's Bearer session, exactly as the Syllabus screen does.
      async versions(session, opts) {
        // D13: without a status the route leaves out ARCHIVED versions.
        const qs = opts?.status ? `?status=${encodeURIComponent(opts.status)}` : "";
        const r = await req("GET", `/api/bff/family/api/teacher/curriculum/versions${qs}`, undefined, session);
        const j = r.json as { versions?: Array<{ id?: unknown; title?: unknown; status?: unknown; createdAt?: unknown; publishedAt?: unknown }> } | null;
        if (r.status !== 200 || !Array.isArray(j?.versions)) {
          throw new Error(`teacher curriculum versions read failed: HTTP ${r.status}`);
        }
        return j.versions
          .filter((v) => typeof v?.id === "string" && v.id)
          .map((v) => ({
            id: v.id as string,
            title: typeof v.title === "string" ? v.title : "",
            status: typeof v.status === "string" ? v.status : "",
            createdAt: typeof v.createdAt === "string" ? v.createdAt : null,
            publishedAt: typeof v.publishedAt === "string" ? v.publishedAt : null,
          }));
      },
      async version(session, versionId) {
        const r = await req("GET", `/api/bff/family/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}`, undefined, session);
        if (r.status === 404) return null;
        const j = r.json as {
          version?: { id?: unknown; title?: unknown; status?: unknown } | null;
          readOnly?: unknown;
          source?: { extraction?: { omitted?: unknown[] } | null } | null;
          units?: Array<{ objectives?: Array<{ id?: unknown; text?: unknown; sourceAnchor?: unknown; skillMatchStatus?: unknown }> }>;
        } | null;
        if (r.status !== 200 || !j?.version || typeof j.version.status !== "string" || !Array.isArray(j.units)) {
          throw new Error(`teacher curriculum version read failed: HTTP ${r.status}`);
        }
        const omittedCount = Array.isArray(j.source?.extraction?.omitted) ? j.source.extraction.omitted.length : 0;
        let skillsToConfirm = 0;
        const units = j.units.map((u) => ({
          objectives: (Array.isArray(u?.objectives) ? u.objectives : [])
            .filter((o) => typeof o?.id === "string" && o.id)
            .map((o) => {
              if (o.skillMatchStatus === "needs_review") skillsToConfirm += 1;
              return { id: o.id as string, text: typeof o.text === "string" ? o.text : "", sourceAnchor: o.sourceAnchor ?? null };
            }),
        }));
        return {
          id: typeof j.version.id === "string" ? j.version.id : versionId,
          title: typeof j.version.title === "string" ? j.version.title : "",
          status: j.version.status,
          readOnly: j.readOnly === true,
          omittedCount,
          skillsToConfirm,
          units,
        };
      },
      async objectiveSource(session, versionId, objectiveId) {
        const r = await req(
          "GET",
          `/api/bff/family/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/objectives/${encodeURIComponent(objectiveId)}/source`,
          undefined,
          session,
        );
        return { ok: r.status === 200, status: r.status };
      },
      async documents(session) {
        const r = await req("GET", "/api/bff/family/api/teacher/curriculum/documents", undefined, session);
        const j = r.json as {
          documents?: Array<{
            id?: unknown;
            fileName?: unknown;
            uploadedAt?: unknown;
            parseStatus?: unknown;
            parseJob?: { status?: unknown; resultVersionId?: unknown; lastError?: unknown } | null;
          }>;
        } | null;
        if (r.status !== 200 || !Array.isArray(j?.documents)) {
          throw new Error(`teacher curriculum documents read failed: HTTP ${r.status}`);
        }
        return j.documents
          .filter((d) => typeof d?.id === "string" && d.id)
          .map((d) => ({
            id: d.id as string,
            fileName: typeof d.fileName === "string" ? d.fileName : null,
            uploadedAt: typeof d.uploadedAt === "string" ? d.uploadedAt : null,
            parseStatus: typeof d.parseStatus === "string" ? d.parseStatus : null,
            parseJob: d.parseJob
              ? {
                  status: typeof d.parseJob.status === "string" ? d.parseJob.status : "",
                  resultVersionId: typeof d.parseJob.resultVersionId === "string" ? d.parseJob.resultVersionId : null,
                  lastError: typeof d.parseJob.lastError === "string" ? d.parseJob.lastError : null,
                }
              : null,
          }));
      },
      async uploadDocument(session, input) {
        // Creates a document + parse job per call: replayed only on a 429 the
        // family-svc rate limiter answered before the handler ran.
        const r = await req("POST", "/api/bff/family/api/teacher/curriculum/documents", input, session, undefined, WRITE_REPLAY.familyCreateOrConsume);
        const j = r.json as { document?: { id?: unknown }; parseJobId?: unknown; error?: unknown } | null;
        if (r.status !== 201 || typeof j?.document?.id !== "string") {
          // The server's message and code name the cause (Mobile E2E run
          // 43668927185 printed only "HTTP 500 Internal Server Error").
          throw new Error(`teacher curriculum upload failed: HTTP ${r.status} ${describeUpstreamError(j)}`.trim());
        }
        return { documentId: j.document.id, parseJobId: typeof j.parseJobId === "string" ? j.parseJobId : null };
      },
      async archiveVersion(session, versionId) {
        // The teacher's own archive (D13 prune of older fixture drafts). A
        // replay after success answers 409 "Cannot archive a ARCHIVED version",
        // which the caller reports rather than counts.
        const r = await req(
          "POST",
          `/api/bff/family/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/archive`,
          {},
          session,
          undefined,
          WRITE_REPLAY.archiveVersion,
        );
        const j = r.json as { archived?: unknown } | null;
        if (r.status !== 200 || j?.archived !== true) {
          throw new Error(`teacher curriculum archive failed: HTTP ${r.status} ${describeUpstreamError(j)}`.trim());
        }
      },
      async archiveUnassignedVersion(session, versionId) {
        // D13: archive a superseded fixture publication only when it was never
        // assigned; family-svc answers 409 version_has_assignments otherwise and
        // changes nothing. Every HTTP answer maps to an outcome; only a
        // transport failure throws, which the caller reports and moves past.
        const r = await req(
          "POST",
          `/api/bff/family/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/archive`,
          { onlyIfUnassigned: true },
          session,
          undefined,
          WRITE_REPLAY.archiveVersion,
        );
        return curriculumUnassignedArchiveOutcome(r.status, r.json as { archived?: unknown; code?: unknown; error?: unknown } | null);
      },
      async deleteDocument(session, documentId) {
        // The teacher's own delete of a never-published fixture document
        // (D13 document cleanup). Every HTTP answer maps to an outcome; only a
        // transport failure throws, which the caller reports and moves past.
        const r = await req(
          "DELETE",
          `/api/bff/family/api/teacher/curriculum/documents/${encodeURIComponent(documentId)}`,
          undefined,
          session,
          undefined,
          WRITE_REPLAY.deleteDocument,
        );
        return curriculumDocumentDeleteOutcome(r.status, r.json as { code?: unknown; storedObjectRemoved?: unknown } | null);
      },
    },
    invites: {
      async list(session, learnerId, filter) {
        const query = filter?.grantId ? `?grantId=${encodeURIComponent(filter.grantId)}` : "";
        const r = await req("GET", `/api/bff/family/api/access/learner/${encodeURIComponent(learnerId)}/invitations${query}`, undefined, session);
        const j = r.json as { invitations?: InviteRecord[] } | InviteRecord[] | null;
        const arr = Array.isArray(j) ? j : (j?.invitations ?? []);
        if (r.status !== 200) throw new Error(`invitation list failed: HTTP ${r.status}`);
        return arr;
      },
      async remove(session, inviteId) {
        const r = await req("DELETE", `/api/bff/family/api/access/invitations/${encodeURIComponent(inviteId)}`, undefined, session, undefined, WRITE_REPLAY.familyCreateOrConsume);
        if (r.status >= 300) throw new Error(`invitation revoke failed: HTTP ${r.status}`);
      },
    },
    notifications: {
      async list(session) {
        // The parent's ordinary inbox read (comms-svc via the BFF): used to
        // measure inbox depth before topping it up, so filler rows are added
        // once per fresh environment, never on every converge.
        const r = await req("GET", "/api/bff/comms/api/comms/in-app-notifications", undefined, session);
        const j = r.json as { items?: InboxRow[] } | null;
        if (r.status !== 200) throw new Error(`in-app notification list failed: HTTP ${r.status}`);
        return Array.isArray(j?.items) ? j!.items! : [];
      },
    },
    grants: {
      async list(session, learnerId) {
        const r = await req("GET", `/api/bff/family/api/access/learner/${encodeURIComponent(learnerId)}/grants`, undefined, session);
        const j = r.json as { grants?: GrantRecord[] } | GrantRecord[] | null;
        const arr = Array.isArray(j) ? j : (j?.grants ?? []);
        if (r.status !== 200) throw new Error(`grants list failed: HTTP ${r.status}`);
        return arr;
      },
      async patchPermissions(session, grantId, permissions) {
        const r = await req("PATCH", `/api/bff/family/api/access/grants/${encodeURIComponent(grantId)}/permissions`, { permissions }, session, undefined, WRITE_REPLAY.setToValue);
        if (r.status >= 300) throw new Error(`grant permissions patch failed: HTTP ${r.status}`);
      },
      async revoke(session, grantId) {
        // The parent's OWN revoke route (family-svc POST
        // /api/access/grants/:id/revoke) — used only to repair DUPLICATE grants
        // so the caregiver contract stays exactly one ACCEPTED grant. There is
        // no DELETE route: the old DELETE got Fastify's route-level 404, which
        // read as "already gone", so duplicates were never actually revoked.
        // Only the ROUTE's own answers count as done: 404 "Grant not found"
        // and 409 for a grant already REVOKED.
        const r = await req("POST", `/api/bff/family/api/access/grants/${encodeURIComponent(grantId)}/revoke`, {}, session, undefined, WRITE_REPLAY.revokeGrant);
        if (r.status < 300) return;
        const error = String((r.json as { error?: unknown } | null)?.error ?? "");
        if (r.status === 404 && error === "Grant not found") return;
        if (r.status === 409 && /in state REVOKED\b/.test(error)) return;
        throw new Error(`grant revoke failed: HTTP ${r.status} ${error}`.trim());
      },
    },
    // tutor-svc through the BFF: the two reads the Tutors screen makes before
    // it enables a card's start button (TutorPreview/Tutors.tsx →
    // useEffectiveAvailability with the learner detail's gradeBand).
    tutors: {
      async learnerGradeBand(session, learnerId) {
        const r = await req("GET", `/api/bff/family/api/family/learners/${encodeURIComponent(learnerId)}/detail`, undefined, session);
        const j = r.json as { gradeBand?: unknown; learner?: { gradeBand?: unknown } } | null;
        if (r.status !== 200 || !j) throw new Error(`family learner detail read failed: HTTP ${r.status}`);
        const raw = j.gradeBand ?? j.learner?.gradeBand;
        return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
      },
      async availability(session, input) {
        const query = new URLSearchParams({ learnerId: input.learnerId });
        if (input.gradeBand) query.set("gradeBand", input.gradeBand);
        const r = await req("GET", `/api/bff/tutor/api/tutors/${encodeURIComponent(input.tutorKey)}/availability?${query.toString()}`, undefined, session);
        const j = r.json as { content?: { state?: unknown; sources?: unknown } } | null;
        if (r.status !== 200 || typeof j?.content?.state !== "string") {
          throw new Error(`tutor availability read failed: HTTP ${r.status}`);
        }
        const sources = Array.isArray(j.content.sources) ? j.content.sources.filter((v): v is string => typeof v === "string") : [];
        return { content: { state: j.content.state, sources } };
      },
    },
    billing: {
      async planIds(session) {
        const r = await req("GET", "/api/bff/billing/api/billing/plans", undefined, session);
        const j = r.json as { plans?: Array<{ id?: string }> } | Envelope<Array<{ id?: string }>> | null;
        const arr = Array.isArray((j as { plans?: unknown })?.plans)
          ? (j as { plans: Array<{ id?: string }> }).plans
          : Array.isArray((j as Envelope<Array<{ id?: string }>>)?.data)
            ? (j as Envelope<Array<{ id?: string }>>).data!
            : null;
        if (r.status !== 200 || !arr) throw new Error(`plan catalog read failed: HTTP ${r.status}`);
        return arr.map((p) => p?.id).filter((id): id is string => Boolean(id));
      },
      // Subjects use the SAME surface the app does (apps/web/src/lib/api
      // getLearnerSubjects/setLearnerSubjects): billing-svc through the BFF
      // first, web-local fallback only when the BFF hop itself is
      // unavailable. Both serve {planId, eligibleSubjects, selectedSubjects}
      // with {id,name} options — the previous string-array parse matched
      // NEITHER shape, so live reads always came back empty.
      async subjects(session, learnerId) {
        type Wire = {
          planId?: string;
          eligibleSubjects?: Array<{ id?: string; name?: string }>;
          selectedSubjects?: Array<{ id?: string; name?: string }>;
        };
        const opts = (w: Array<{ id?: string; name?: string }> | undefined) =>
          (w ?? [])
            .filter((o): o is { id: string; name?: string } => Boolean(o?.id))
            .map((o) => ({ id: o.id, name: o.name ?? o.id }));
        const parse = (w: Wire | null | undefined): { planId: string; selectable: Array<{ id: string; name: string }>; selected: Array<{ id: string; name: string }> } | null => {
          if (!w || typeof w.planId !== "string") return null;
          return { planId: w.planId, selectable: opts(w.eligibleSubjects), selected: opts(w.selectedSubjects) };
        };
        const bff = await req("GET", `/api/bff/billing/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, undefined, session).catch(bffUnavailable);
        if (bff && bff.status === 200) {
          const parsed = parse(bff.json as Wire | null);
          if (parsed) return parsed;
        }
        if (bff && ![404, 501, 502, 503, 504].includes(bff.status)) {
          throw new Error(`subjects read failed: HTTP ${bff.status} (billing-svc via BFF)`);
        }
        const local = await req("GET", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, undefined, session);
        const env = local.json as Envelope<Wire> | null;
        const parsed = env?.status === "success" ? parse(env.data) : null;
        if (!parsed) throw new Error(`subjects read failed: HTTP ${local.status} (web-local fallback)`);
        return parsed;
      },
      async putSubjects(session, learnerId, subjectIds) {
        const bff = await req("PUT", `/api/bff/billing/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, { subjects: subjectIds }, session, undefined, WRITE_REPLAY.setToValue).catch(bffUnavailable);
        if (bff && bff.status < 300) return;
        if (bff && ![404, 501, 502, 503, 504].includes(bff.status)) {
          throw new Error(`subjects write failed: HTTP ${bff.status} (409 = no active Pro plan)`);
        }
        const local = await req("PUT", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, { subjects: subjectIds }, session, undefined, WRITE_REPLAY.setToValue);
        if (local.status >= 300) throw new Error(`subjects write failed: HTTP ${local.status} (409 = no active Pro plan)`);
      },
    },
    resources: {
      async slugs(session) {
        const r = await req("GET", "/api/parent/resources", undefined, session);
        const env = r.json as Envelope<never> | (Envelope<never> & { data?: unknown }) | null;
        const data = (env as { data?: { recommended?: Array<{ key?: string }>; library?: Array<{ key?: string }> } })?.data;
        if (r.status !== 200 || !data) throw new Error(`resource read failed: HTTP ${r.status}`);
        return [...(data.recommended ?? []), ...(data.library ?? [])]
          .map((g) => g?.key)
          .filter((k): k is string => Boolean(k));
      },
    },
    audit: {
      async post(session, event) {
        // Best-effort (the local audit log is the record): never replayed, and
        // a refusal of any kind is "not recorded", not a converge failure.
        try {
          const r = await req("POST", "/api/audit", event, session);
          return r.status === 200;
        } catch (err) {
          if (err instanceof HttpRetryError) return false;
          throw err;
        }
      },
    },
    // The staging fixture routes (/api/__test__/* via the BFF) are wired ONLY
    // when FIXTURE_AUTH_TOKEN is present — absent, the group stays out of the
    // api object and core fails the dependent aliases with the honest
    // `fixture-auth:` class (see FIXTURE_AUTH_MISSING_DETAIL in the core
    // module). A wired route answering 404 fails with `staging-test-mode:`.
    ...(env.FIXTURE_AUTH_TOKEN ? { fixtures: buildFixturesApi(base, env.FIXTURE_AUTH_TOKEN, fetch, abortableSleep, transport) } : {}),
  };
  // The roster-repair capability is the fixture route, surfaced under its own
  // group so core's namespace guard sits between the convergence logic and the
  // only call that can delete anything.
  if (api.fixtures?.removeLearner) {
    const removeLearner = api.fixtures.removeLearner.bind(api.fixtures);
    api.roster = {
      async removeLearner(_session, input) {
        return removeLearner(input);
      },
    };
  }
  return api;
}

/**
 * The lease store hosted CI uses: the staging fixture-lease route, reached with
 * the same header-authenticated transport as every other fixture route. Absent
 * FIXTURE_AUTH_TOKEN there is no store — and `preflight`, which must hold an
 * exclusive lease, then fails honestly instead of pretending it holds one.
 * `--lease-dir` gives local runs a real (O_EXCL-atomic) store on a shared
 * directory without any staging dependency.
 */
export function buildLeaseStore(api: ControllerApi, leaseDir: string | null): LeaseStore | undefined {
  if (leaseDir) return new FileLeaseStore(path.resolve(leaseDir));
  const lease = api.fixtures?.lease;
  if (!lease) return undefined;
  return createRouteLeaseStore(async (op, body) =>
    lease(op, {
      ...(body.resource !== undefined ? { resource: body.resource } : {}),
      ...(body.resources !== undefined ? { resources: body.resources } : {}),
      ...(body.expectedVersion !== undefined ? { expectedVersion: body.expectedVersion } : {}),
      ...(body.record !== undefined ? { record: body.record } : {}),
    }) as ReturnType<Parameters<typeof createRouteLeaseStore>[0]>,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// main
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Sanitized diagnostics artifact (Staging #1260)
// ─────────────────────────────────────────────────────────────────────────────

export interface SanitizedAliasDiagnostic {
  alias: string;
  status: "verified" | "failed";
  action: string;
  blockedByDependency: boolean;
  safeReasonCode: string | null;
  detail: string;
}

export interface SanitizedFixtureDiagnostics {
  schemaVersion: "aivo.staging-fixture-diagnostics/v1";
  generatedAt: string;
  verb: string;
  platform: string;
  namespace: string;
  candidateSha: string | null;
  fixtureRevision: string | null;
  runId: string | null;
  runAttempt: string | null;
  readinessStatus: "ready" | "not-ready";
  selectedAliasCount: number;
  verifiedAliasCount: number;
  failedAliasCount: number;
  selectedAliases: SanitizedAliasDiagnostic[];
  primaryFailure: {
    alias: string;
    safeReasonCode: string;
    detail: string;
    requestId: string | null;
    upstreamRequestId: string | null;
    elapsedMs: number | null;
    failedGates: string[];
    /** Refusal diagnosis from the last prepare attempt, as codes; null when there was none. */
    refusal: PrepareRefusalDiagnosis | null;
    /** How many prepare attempts this run made for the alias. */
    prepareAttempts: number | null;
    /** What to do about it, derived from the codes. */
    hint: string | null;
  } | null;
  blockedDependencies: Array<{
    alias: string;
    blockedBy: string | null;
    detail: string;
  }>;
  leases: Array<{
    resource: string;
    status: string;
  }>;
  requests: {
    totals: Omit<RequestLedgerRow, "endpoint">;
    byEndpoint: RequestLedgerRow[];
  };
  prepareTraces: PrepareTraceEntry[];
  /** Why the reserve refill's drafts were rejected (lesson-reserve-depth recentRejections), quotes bounded. */
  reserveRejections: ReserveRejectionEntry[];
}

function collectSecretValues(
  env: Record<string, string | undefined>,
  leasedSecrets: Record<string, string> = {},
): string[] {
  const secretKeyPattern = /(TOKEN|PASSWORD|SECRET|KEY|COOKIE|CREDENTIAL|PIN|EMAIL)/i;
  const values = new Set<string>();
  for (const [k, v] of Object.entries(env)) {
    if (secretKeyPattern.test(k) && typeof v === "string" && v.trim().length >= 4) {
      values.add(v.trim());
    }
  }
  for (const v of Object.values(leasedSecrets)) {
    if (typeof v === "string" && v.trim().length >= 4) {
      values.add(v.trim());
    }
  }
  return [...values];
}

function sanitizeDiagnosticText(raw: string, secrets: readonly string[]): string {
  let text = boundErrorField(raw) ?? "";
  text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[redacted-email]");
  for (const s of secrets) {
    if (s.length >= 4 && text.includes(s)) {
      text = text.split(s).join("[redacted]");
    }
  }
  return text;
}

/** The refusal diagnosis with every string passed through the diagnostics sanitizer (defence in depth: the parser already keeps codes only). */
function sanitizeFailureDetailList(
  details: ReadonlyArray<{ dimension: string; quote: string }>,
  secrets: readonly string[],
): Array<{ dimension: string; quote: string }> {
  return details.slice(0, 3).map((d) => ({
    dimension: sanitizeDiagnosticText(d.dimension, secrets),
    quote: sanitizeDiagnosticText(d.quote, secrets),
  }));
}

function sanitizeRefusal(d: PrepareRefusalDiagnosis, secrets: readonly string[]): PrepareRefusalDiagnosis {
  const text = (value: string | null): string | null => (value === null ? null : sanitizeDiagnosticText(value, secrets));
  return {
    retryable: d.retryable,
    verdictOutcome: text(d.verdictOutcome),
    verdictSource: text(d.verdictSource),
    reviewFailureReasons: d.reviewFailureReasons.map((reason) => sanitizeDiagnosticText(reason, secrets)),
    ...(d.reviewFailureDetails?.length ? { reviewFailureDetails: sanitizeFailureDetailList(d.reviewFailureDetails, secrets) } : {}),
    verdictId: text(d.verdictId),
    lessonDigestPrefix: text(d.lessonDigestPrefix),
    contentSource: text(d.contentSource),
    fallbacksTried: d.fallbacksTried.map((item) => sanitizeDiagnosticText(item, secrets)),
    scriptRetired: d.scriptRetired,
    code: text(d.code),
    reason: text(d.reason),
    state: text(d.state),
    generationStage: text(d.generationStage ?? null),
    generationPath: text(d.generationPath ?? null),
    generationGates: (d.generationGates ?? []).map((gate) => sanitizeDiagnosticText(gate, secrets)),
    generationSafety: (d.generationSafety ?? []).map((code) => sanitizeDiagnosticText(code, secrets)),
  };
}

function classifySafeReasonCode(detail: string): string {
  if (/^blocked:/i.test(detail)) return "blocked_dependency";
  if (/request-timeout/i.test(detail)) return "request_timeout";
  if (/lesson_gate_failed/i.test(detail)) return "lesson_gate_failed";
  if (/content_quarantined/i.test(detail)) return "content_quarantined";
  if (/prepare_operation_expired/i.test(detail)) return "prepare_operation_expired";
  if (/rate-limit-budget-exhausted/i.test(detail)) return "rate_limit_budget_exhausted";
  if (/fixture-auth:/i.test(detail)) return "fixture_auth_missing";
  if (/staging-test-mode:/i.test(detail)) return "staging_test_mode_disabled";
  const httpMatch = /HTTP\s+(\d{3})/i.exec(detail);
  if (httpMatch) return `http_${httpMatch[1]}`;
  return "convergence_failed";
}

function blockedByAliasOf(detail: string): string | null {
  const m = /^blocked:\s*([a-z0-9_.-]+)/i.exec(detail.trim());
  return m ? m[1] : null;
}

/**
 * Build a strictly sanitized diagnostics JSON object suitable for upload with
 * `staging-journey-report` on BOTH failure and success. Excludes secrets,
 * tokens, cookies, emails, prompts, and raw payloads.
 */
export function buildSanitizedDiagnostics(input: {
  result: Awaited<ReturnType<typeof runController>>;
  transport: Pick<HttpTransport, "ledger" | "prepareTraces"> & Partial<Pick<HttpTransport, "reserveRejections">>;
  env: Record<string, string | undefined>;
  verb: string;
  platform: string;
  namespace: string;
}): SanitizedFixtureDiagnostics {
  const { result, transport, env, verb, platform, namespace } = input;
  const secrets = collectSecretValues(env, result.leasedSecrets);
  const selectedAliases: SanitizedAliasDiagnostic[] = [];
  const blockedDependencies: SanitizedFixtureDiagnostics["blockedDependencies"] = [];

  for (const e of result.manifest.entries) {
    if (e.verification.status === "not-selected") continue;
    const status = e.verification.status === "verified" ? "verified" : "failed";
    const rawDetail = e.verification.detail ?? "";
    const blockedBy = status === "failed" ? blockedByAliasOf(rawDetail) : null;
    const blockedByDependency = blockedBy !== null;
    const detail = sanitizeDiagnosticText(rawDetail, secrets);
    const safeReasonCode = status === "failed" ? classifySafeReasonCode(rawDetail) : null;
    selectedAliases.push({
      alias: e.alias,
      status,
      action: e.action,
      blockedByDependency,
      safeReasonCode,
      detail,
    });
    if (blockedByDependency) {
      blockedDependencies.push({
        alias: e.alias,
        blockedBy,
        detail,
      });
    }
  }

  const failedEntries = selectedAliases.filter((a) => a.status === "failed");
  const rootFailed = failedEntries.find((a) => !a.blockedByDependency) ?? failedEntries[0] ?? null;
  const lastPrepareTrace = transport.prepareTraces.length > 0 ? transport.prepareTraces[transport.prepareTraces.length - 1] : null;
  const matchedTrace =
    rootFailed?.alias === "session.completed_alpha" && lastPrepareTrace ? lastPrepareTrace : null;

  const primaryFailure = rootFailed
    ? {
        alias: rootFailed.alias,
        safeReasonCode: rootFailed.safeReasonCode ?? "convergence_failed",
        detail: rootFailed.detail,
        requestId: matchedTrace?.requestId ?? null,
        upstreamRequestId: matchedTrace?.upstreamRequestId ?? null,
        elapsedMs: matchedTrace?.elapsedMs ?? null,
        failedGates: matchedTrace ? [...matchedTrace.failedGates] : [],
        refusal: matchedTrace?.refusal ? sanitizeRefusal(matchedTrace.refusal, secrets) : null,
        prepareAttempts: matchedTrace ? (matchedTrace.attempt ?? 1) : null,
        hint: matchedTrace ? prepareRefusalHint(matchedTrace.failedGates, matchedTrace.refusal) : null,
      }
    : null;

  const diagnostics: SanitizedFixtureDiagnostics = {
    schemaVersion: "aivo.staging-fixture-diagnostics/v1",
    generatedAt: new Date().toISOString(),
    verb,
    platform,
    namespace,
    candidateSha: result.manifest.releaseSha ?? null,
    fixtureRevision: result.manifest.revision ?? null,
    runId: env.GITHUB_RUN_ID ?? null,
    runAttempt: env.GITHUB_RUN_ATTEMPT ?? null,
    readinessStatus: result.manifest.readiness.status === "ready" ? "ready" : "not-ready",
    selectedAliasCount: selectedAliases.length,
    verifiedAliasCount: selectedAliases.filter((a) => a.status === "verified").length,
    failedAliasCount: failedEntries.length,
    selectedAliases,
    primaryFailure,
    blockedDependencies,
    leases: (result.manifest.lease.mutable ?? []).map((l) => ({
      resource: l.resource,
      status: l.status,
    })),
    requests: {
      totals: transport.ledger.totals(),
      byEndpoint: transport.ledger.rows(),
    },
    prepareTraces: transport.prepareTraces.map((t) => ({
      ...t,
      requestId: sanitizeDiagnosticText(t.requestId, secrets),
      upstreamRequestId: t.upstreamRequestId ? sanitizeDiagnosticText(t.upstreamRequestId, secrets) : null,
      safeReasonCodes: t.safeReasonCodes.map((c) => sanitizeDiagnosticText(c, secrets)),
      failedGates: t.failedGates.map((g) => sanitizeDiagnosticText(g, secrets)),
      ...(t.refusal ? { refusal: sanitizeRefusal(t.refusal, secrets) } : {}),
    })),
    reserveRejections: (transport.reserveRejections ?? []).map((r) => ({
      verdictId: sanitizeDiagnosticText(r.verdictId, secrets),
      createdAt: sanitizeDiagnosticText(r.createdAt, secrets),
      failureReasons: r.failureReasons.map((c) => sanitizeDiagnosticText(c, secrets)),
      details: sanitizeFailureDetailList(r.details, secrets),
    })),
  };

  // Final defense-in-depth scan: refuse to emit any known secret value.
  const serialized = JSON.stringify(diagnostics);
  for (const s of secrets) {
    if (s.length >= 6 && serialized.includes(s)) {
      throw new Error("sanitized diagnostics self-check failed: secret value detected in diagnostics payload");
    }
  }
  return diagnostics;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const log = (line: string) => console.error(line);

  const requiredStateText = readFileSync(REQUIRED_STATE_PATH, "utf8");
  const namespace = args.namespace ?? defaultNamespace(args.platform, process.env);

  log(`staging-fixture-controller ${args.verb} → ${args.base} (namespace=${namespace}, platform=${args.platform})`);

  // Cancellation (the runner sends SIGINT, then SIGTERM, when a job is
  // cancelled or times out): stop in-flight attempts and pending rate-limit
  // waits so the verb fails fast. Lease release is sent WITHOUT this signal
  // (see buildFixturesApi), so leases are still released, bounded by the retry
  // policy. A second signal falls through to the default and exits; a forced
  // runner termination is never assumed to have cleaned up (the next run's
  // stale-takeover does, after the lease expires).
  const cancellation = new AbortController();
  const onSignal = (sig: "SIGINT" | "SIGTERM") => {
    if (cancellation.signal.aborted) {
      // Any SECOND signal (the runner follows SIGINT with SIGTERM) exits now.
      log(`${sig} received again — exiting without waiting for cleanup`);
      process.exit(sig === "SIGINT" ? 130 : 143);
    }
    log(`${sig} received — cancelling in-flight requests, rate-limit and lease waits; acquired leases are still released`);
    cancellation.abort(new Error(`${sig} received`));
  };
  process.on("SIGINT", () => onSignal("SIGINT"));
  process.on("SIGTERM", () => onSignal("SIGTERM"));
  const transport = createHttpTransport({ signal: cancellation.signal, log });
  const api = buildLiveApi(args.base, process.env, transport);
  // A named fixture family (FIXTURE_FAMILY) keeps its leases in its own key
  // space, so two families in different tenants never meet in the store.
  const family = fixtureFamilyFromEnv(process.env);
  if (family) log(`fixture family: ${family} (leases are kept under this family's own keys)`);
  const bareLeaseStore = buildLeaseStore(api, args.leaseDir);
  const leaseStore = bareLeaseStore ? scopedLeaseStore(bareLeaseStore, family) : undefined;
  const result = await runController(
    {
      verb: args.verb,
      base: args.base,
      namespace,
      platform: args.platform,
      revision: args.revision ?? undefined,
      requiredStateText,
      env: process.env,
      only: args.only ?? undefined,
      lane: args.lane ?? undefined,
      releaseSha: args.releaseSha ?? process.env.RELEASE_SHA ?? undefined,
      leaseResources: args.leaseResources ?? undefined,
      leaseSharedResources: args.leaseSharedResources ?? undefined,
      leaseWaitSeconds: args.leaseWaitSeconds ?? undefined,
    },
    { api, log, signal: cancellation.signal, ...(leaseStore ? { leaseStore } : {}) },
  );

  // Local audit record (append-only JSONL) — written even when the verb failed.
  // It carries the request budget: per-endpoint TEMPLATES and counts only.
  const auditPath =
    args.auditLog ?? path.join(process.env.GITHUB_WORKSPACE ?? process.cwd(), "journey-fixture-audit.jsonl");
  mkdirSync(path.dirname(auditPath), { recursive: true });
  appendFileSync(
    auditPath,
    `${JSON.stringify({ ...result.audit, requests: { totals: transport.ledger.totals(), byEndpoint: transport.ledger.rows() } })}\n`,
  );
  log(`audit line appended → ${auditPath}`);

  if (args.manifestOut) {
    mkdirSync(path.dirname(path.resolve(args.manifestOut)), { recursive: true });
    writeFileSync(args.manifestOut, `${result.serializedManifest}\n`);
    log(`manifest written → ${args.manifestOut}`);
  }
  if (args.diagnosticsOut) {
    const diagnostics = buildSanitizedDiagnostics({
      result,
      transport,
      env: process.env,
      verb: args.verb,
      platform: args.platform,
      namespace,
    });
    const diagPath = path.resolve(args.diagnosticsOut);
    mkdirSync(path.dirname(diagPath), { recursive: true });
    writeFileSync(diagPath, `${JSON.stringify(diagnostics, null, 2)}\n`);
    log(`sanitized diagnostics written → ${args.diagnosticsOut}`);
  }
  if (args.secretsOut) {
    // Leased raw tokens (invite aliases) — written ONLY here, mode 600, and
    // written even when the verb fails so consumers see exactly what leased.
    const count = writeSecretsOut(args.secretsOut, result.leasedSecrets);
    log(`secrets-out written → ${args.secretsOut} (${count} leased name(s), mode 600 — values never logged)`);
  }
  if (args.json) {
    console.log(result.serializedManifest);
  }

  for (const e of result.manifest.entries) {
    // Only a FAILURE is ✗. An alias outside --only is "–": not a pass, not a failure.
    if (e.verification.status === "not-selected") {
      log(`– [not selected] ${e.alias} — ${e.verification.reason}`);
      continue;
    }
    log(`${e.verification.status === "verified" ? "✓" : "✗"} [${e.action}] ${e.alias} — ${e.verification.detail}`);
  }

  // Exact-convergence summary: the counts, the leases, and every postcondition.
  // A lane that stops here should be able to read WHY off this block alone.
  const m = result.manifest;
  if (m.roster) {
    log(
      `\nroster: ${m.roster.actualCount}/${m.roster.expectedCount} E2E-managed (${m.roster.aliasesResolved.join(", ") || "none"}); ` +
        `extras removed ${m.roster.extraRemoved}, duplicates repaired ${m.roster.duplicatesRepaired}, ` +
        `${m.roster.nonE2ePreserved} non-E2E record(s) preserved`,
    );
  }
  if (m.grants) log(`grants: ${m.grants.actualCount}/${m.grants.expectedCount} ACCEPTED (duplicates repaired ${m.grants.duplicatesRepaired})`);
  if (m.subjectSelection) {
    log(
      `subjects: plan=${m.subjectSelection.planId || "?"} selected=[${m.subjectSelection.selected.join(", ") || "none"}] ` +
        `target="${m.subjectSelection.targetSubject ?? "?"}" unselected=${m.subjectSelection.targetUnselected}` +
        `${m.subjectSelection.reset ? " (re-armed this run)" : ""}`,
    );
  }
  for (const l of m.lease.mutable ?? []) {
    // The glyph answers "did this lease do what this verb needed?": a lease
    // released after a converge's writes is ✓, like one a preflight still holds.
    // Only a refusal, or a hold that should have been released, is ✗ (#588/#595
    // printed ✗ for a normal release and ✓ next to "RELEASE FAILED").
    const releaseFailed = l.status === "held" && /RELEASE (FAILED|WITHHELD)/.test(l.detail ?? "");
    const mark = l.status === "refused" || releaseFailed ? "✗" : "✓";
    log(`lease ${mark} ${l.resource} [${l.status}] — ${l.detail ?? l.status}`);
  }
  if (m.stateHashes) {
    log(
      `state (components only, not readiness): before=${m.stateHashes.before} after=${m.stateHashes.after} ` +
        `canonical=${m.stateHashes.canonical} converged=${m.stateHashes.converged}`,
    );
  }
  for (const pc of result.postconditions) {
    log(`${pc.status === "pass" ? "✓" : "✗"} postcondition ${pc.name} — ${pc.detail}`);
  }
  for (const line of formatRequestLedger(transport.ledger)) log(line);
  const r = m.readiness;
  log(
    `readiness: ${r.status.toUpperCase()} — ${r.required.length - r.failedAliases.length}/${r.required.length} required alias(es) verified` +
      (r.failedAliases.length > 0 ? `; failed: ${r.failedAliases.join(", ")}` : "") +
      (r.failedPostconditions.length > 0 ? `; blocking postcondition(s) failed: ${r.failedPostconditions.join(", ")}` : "") +
      (r.notSelected.length > 0 ? `; ${r.notSelected.length} not selected (--only)` : ""),
  );

  if (result.blockingFailures.length > 0) {
    // BLOCKING aliases only: on a scoped verb the other failures are recorded
    // in the manifest but were never this run's job to fix.
    const failedAliases = [...new Set(result.blockingFailures.map((f) => f.alias))].filter((alias) =>
      result.manifest.entries.some((e) => e.alias === alias && e.verification.status === "failed"),
    );
    const failedPostconditions = result.postconditions.filter((pc) => pc.status === "fail").map((pc) => pc.name);
    log(
      `\n✗ ${args.verb} FAILED — ` +
        `${failedAliases.length} alias(es): ${failedAliases.join(", ") || "(none)"}` +
        (failedPostconditions.length > 0 ? `; ${failedPostconditions.length} postcondition(s): ${failedPostconditions.join(", ")}` : ""),
    );
    if (failedAliases.includes("session.completed_alpha")) {
      const lastPrepare = transport.prepareTraces[transport.prepareTraces.length - 1];
      const hint = lastPrepare ? prepareRefusalHint(lastPrepare.failedGates, lastPrepare.refusal) : null;
      if (hint) log(`  lesson gate (session.completed_alpha): ${hint}`);
    }
    log(
      "  (`fixture-auth:` = provide FIXTURE_AUTH_TOKEN to this run; `staging-test-mode:` = enable the named " +
        "*_TEST_MODE flag + FIXTURE_AUTH_TOKEN in infra/helm/aivo-service/values-staging.yaml — see the runbook)",
    );
    process.exit(1);
  }
  log(`\n✓ ${args.verb} converged (${result.failures.length} non-blocking failure(s) recorded honestly in the manifest)`);
}

// Only run as a CLI when executed directly — the unit tests import
// buildFixturesApi/writeSecretsOut from this module without triggering main.
const runDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (runDirectly) {
  // A controller that outlives its cancelled step keeps waiting for a held
  // lease and takes it after the job's release step. In CI it writes its pid
  // where that step finds it and stops it first
  // (scripts/ci/stop-lease-processes.mjs); outside CI this writes nothing.
  registerLeaseProcess("fixture-controller");
  main().catch((err: unknown) => {
    if (err instanceof ProductionRejectionError) {
      console.error(err.message);
      process.exit(3);
    }
    console.error(String(err instanceof Error ? (err.stack ?? err.message) : err));
    process.exit(1);
  });
}
