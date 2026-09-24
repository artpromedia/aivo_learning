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
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  runController,
  VERBS,
  ProductionRejectionError,
  FixtureRouteDarkError,
  defaultNamespace,
  type Verb,
  type ControllerApi,
  type Session,
  type InviteRecord,
  type GrantRecord,
  type FixtureService,
} from "./staging-fixture-controller-core.mts";
import { FIXTURE_ALIASES, type FixtureAlias } from "../../e2e/fixtures/schema.ts";
import { FileLeaseStore, createRouteLeaseStore, type LeaseStore } from "./fixture-lease.mts";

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
      "  renew       re-lease per-suite tokens (invite aliases) + extend the lease expiry — LEASE-ONLY, never provisions",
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

export const RATE_LIMIT_ATTEMPTS = 4;
const RATE_LIMIT_MAX_WAIT_MS = 30_000;

/**
 * How long to wait before replaying a 429, or null to stop. A rate-limited
 * request was refused before its handler ran, so any request may replay it
 * (run #588: 429s on the caseload/grants reads and every lease release).
 */
export function rateLimitDelayMs(res: Response, attempt: number): number | null {
  if (res.status !== 429 || attempt >= RATE_LIMIT_ATTEMPTS) return null;
  const seconds = Number(res.headers.get("retry-after"));
  const ms = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 2_000 * 2 ** (attempt - 1);
  return ms <= RATE_LIMIT_MAX_WAIT_MS ? ms : null;
}

export async function fetchWithRateLimit(
  send: () => Promise<Response>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await send();
    const wait = rateLimitDelayMs(res, attempt);
    if (wait === null) return res;
    await res.body?.cancel();
    await sleep(wait);
  }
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
export function buildFixturesApi(
  base: string,
  fixtureAuthToken: string,
  fetchImpl: typeof fetch = fetch,
  // Injectable so the unit tests exercise the retry ladder without real sleeps.
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): NonNullable<ControllerApi["fixtures"]> {
  // The four services are reached through the BFF proxy; the web app IS the
  // BFF, so its own fixture routes live directly under {base}/api/__test__.
  const SVC_SEGMENT: Record<Exclude<FixtureService, "web">, string> = {
    "identity-svc": "identity",
    "family-svc": "family",
    "tutor-svc": "tutor",
    "learning-svc": "learning",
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
      res = await fetchImpl(routeUrl(svc, route), {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "x-fixture-auth": fixtureAuthToken,
        },
        body: JSON.stringify(body),
        redirect: "manual",
      });
      // 502/503/504 are the gateway/rollout hiccup class (run #581: one 502
      // from the staging BFF killed the whole seed-preflight). Only callers
      // whose route is safe to replay opt in via transientAttempts > 1.
      const wait = rateLimitDelayMs(res, attempt);
      if (wait !== null) {
        await res.body?.cancel();
        await sleep(wait);
        continue;
      }
      if (attempt >= transientAttempts || ![502, 503, 504].includes(res.status)) break;
      await sleep(Math.min(5_000 * attempt, 15_000));
    }
    if (res.status === 404) throw new FixtureRouteDarkError(svc);
    const json = (await res.json().catch(() => null)) as (T & { error?: { code?: string; message?: string } }) | null;
    if (!okStatuses.includes(res.status) || json === null) {
      // Never echo request bodies here — they can carry credentials.
      throw new Error(
        `${svc} /api/__test__/${route} failed: HTTP ${res.status} ${json?.error?.code ?? ""} ${json?.error?.message ?? ""}`.trim(),
      );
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
      const res = await fetchImpl(`${base}/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`, {
        headers: { accept: "application/json" },
        redirect: "manual",
      });
      return { ok: res.status === 200, detail: `HTTP ${res.status}` };
    },
    async seedAccount(input) {
      const j = await testRoute<{ userId?: string; created?: boolean }>("identity-svc", "seed-account", input, [200, 201]);
      if (!j.userId) throw new Error("identity-svc /api/__test__/seed-account answered without a userId");
      return { userId: j.userId, created: j.created === true };
    },
    async quizFixture(input) {
      const j = await testRoute<{ quizId?: string; linked?: boolean; published?: boolean; questionCount?: number; submissionsCleared?: boolean | number }>(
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
    async lessonSession(input) {
      const j = await testRoute<{ sessionId?: string; status?: string }>("learning-svc", "lesson-session", input, [201]);
      if (!j.sessionId) throw new Error("learning-svc /api/__test__/lesson-session answered without a sessionId");
      return { sessionId: j.sessionId, status: j.status as "CONTENT_READY" };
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
      return { removed: j.removed === true, detail: j.detail ?? j.reason ?? "" };
    },
    async lease(op, body) {
      // Replay-safe: the route is ONE database compare-and-set keyed on the
      // read version, so a duplicate of a lost/refused response can only lose
      // the CAS and re-read — it can never double-acquire.
      const j = await testRoute<{ record?: unknown; version?: string | null; ok?: boolean }>(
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

export function buildLiveApi(base: string, env: Record<string, string | undefined>): ControllerApi {
  const NATIVE = { "x-aivo-client": "native", accept: "application/json" };

  async function req(
    method: string,
    pathName: string,
    body: unknown,
    session?: Session,
    extraHeaders?: Record<string, string>,
  ): Promise<{ status: number; json: unknown; setCookies: string[] }> {
    const headers: Record<string, string> = {
      accept: "application/json",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(session?.cookie ? { cookie: session.cookie } : {}),
      ...(session?.accessToken && !session.cookie ? { authorization: `Bearer ${session.accessToken}` } : {}),
      ...extraHeaders,
    };
    const res = await fetchWithRateLimit(() =>
      fetch(`${base}${pathName}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        redirect: "manual",
      }),
    );
    const json = await res.json().catch(() => null);
    const h = res.headers as unknown as { getSetCookie?: () => string[] };
    const setCookies = typeof h.getSetCookie === "function" ? h.getSetCookie() : ([res.headers.get("set-cookie")].filter(Boolean) as string[]);
    return { status: res.status, json, setCookies };
  }

  const api: ControllerApi = {
    family: {
      async register(email, password, name, role) {
        const r = await req("POST", "/api/auth/register", { name, email, password, role });
        const env = r.json as Envelope<{ userId: string }> | null;
        if (env?.status === "success") return "created";
        if (r.status === 409 || env?.error?.code === "EMAIL_TAKEN") return "exists";
        throw new Error(`register failed: HTTP ${r.status} ${env?.error?.code ?? ""} ${env?.error?.message ?? ""}`.trim());
      },
      async login(email, password) {
        const r = await req("POST", "/api/auth/login", { email, password });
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
        const r = await req("POST", "/api/auth/token", { email, password }, undefined, NATIVE);
        const env = r.json as Envelope<{ accessToken?: string; role?: string }> | null;
        if (r.status === 200 && env?.status === "success" && env.data?.accessToken) {
          return { ok: true, role: env.data.role, detail: `role=${env.data.role ?? "?"}` };
        }
        if (env?.status === "mfa_required") return { ok: false, detail: "account unexpectedly requires MFA" };
        return { ok: false, detail: `HTTP ${r.status}` };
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
      async canonicalLearnerIds(session) {
        const res = await fetch(`${base}/api/bff/family/api/family/activity-feed/${encodeURIComponent(session.userId)}`, {
          headers: { cookie: session.cookie ?? "", accept: "application/json" },
        });
        if (!res.ok) {
          throw new Error(`canonical roster probe failed (HTTP ${res.status}) — family-svc must answer before a learner id can be trusted`);
        }
        const wire = (await res.json().catch(() => null)) as { learners?: Array<{ id?: string }> } | null;
        if (!Array.isArray(wire?.learners)) throw new Error("canonical roster probe returned no learners[] — refusing to guess");
        return new Set(wire.learners.map((l) => l?.id).filter((id): id is string => Boolean(id)));
      },
      async createLearner(session, input) {
        const r = await req("POST", "/api/parent/learners", { firstName: input.firstName, grade: input.gradeBand }, session);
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
        const r = await req("POST", `/api/bff/family/api/access/learner/${encodeURIComponent(learnerId)}/invite/caregiver`, { email }, session);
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
        const r = await req("POST", "/api/auth/token", { email, password }, undefined, NATIVE);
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
        const r = await req("POST", `/api/bff/family/api/access/invitations/${encodeURIComponent(invitationId)}/accept`, { token }, session);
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
        const r = await req("POST", `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/therapists/invite`, { email }, session);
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
    },
    team: {
      // The parent's OWN learner-team routes (family-svc learner-team.ts via
      // the BFF, requireParentOwner): the caseload bound reads the stale
      // learner's team and soft-revokes only the E2E therapist's membership.
      async members(session, learnerId) {
        const r = await req("GET", `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/members`, undefined, session);
        const j = r.json as { members?: Array<{ id?: string; role?: string; email?: string; userId?: string; status?: string }> } | null;
        if (r.status !== 200 || !Array.isArray(j?.members)) {
          throw new Error(`learner-team members read failed: HTTP ${r.status}`);
        }
        return j.members
          .filter((m): m is { id: string; role: string; email?: string; userId?: string; status?: string } => Boolean(m?.id && m?.role))
          .map((m) => ({ id: m.id, role: m.role, email: m.email, userId: m.userId, status: m.status }));
      },
      async removeMember(session, learnerId, memberId) {
        const r = await req(
          "DELETE",
          `/api/bff/family/api/learners/${encodeURIComponent(learnerId)}/team/members/${encodeURIComponent(memberId)}`,
          undefined,
          session,
        );
        const j = r.json as { status?: string; error?: string } | null;
        if (r.status !== 200 || j?.status !== "removed") {
          throw new Error(`learner-team member removal failed: HTTP ${r.status} ${j?.error ?? ""}`.trim());
        }
      },
    },
    pin: {
      async set(session, learnerId, pin) {
        const r = await req("POST", `/api/parent/learners/${encodeURIComponent(learnerId)}/pin`, { pin }, session);
        const env = r.json as Envelope<{ saved: boolean }> | null;
        if (env?.status !== "success") {
          throw new Error(`PIN set failed: HTTP ${r.status} ${env?.error?.code ?? ""}`.trim());
        }
      },
      async configured(session, learnerId) {
        // CONFIG READ / NO-OP: the device-profile registration validates "a PIN
        // is configured" (409 PIN_REQUIRED when not) WITHOUT any sign-in
        // attempt, so identity-svc's brute-force budget is never spent.
        const r = await req("POST", "/api/auth/learner-profiles", { learnerId }, session);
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
        const r = await req("PATCH", "/api/account/language-preferences", { uiLocale }, session);
        const j = r.json as { status?: string; code?: string } | null;
        if (r.status !== 200 || j?.status !== "ok") {
          throw new Error(`language-preferences write failed: HTTP ${r.status} ${j?.code ?? ""}`.trim());
        }
      },
    },
    invites: {
      async list(session, learnerId) {
        const r = await req("GET", `/api/bff/family/api/access/learner/${encodeURIComponent(learnerId)}/invitations`, undefined, session);
        const j = r.json as { invitations?: InviteRecord[] } | InviteRecord[] | null;
        const arr = Array.isArray(j) ? j : (j?.invitations ?? []);
        if (r.status !== 200) throw new Error(`invitation list failed: HTTP ${r.status}`);
        return arr;
      },
      async remove(session, inviteId) {
        const r = await req("DELETE", `/api/bff/family/api/access/invitations/${encodeURIComponent(inviteId)}`, undefined, session);
        if (r.status >= 300) throw new Error(`invitation revoke failed: HTTP ${r.status}`);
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
        const r = await req("PATCH", `/api/bff/family/api/access/grants/${encodeURIComponent(grantId)}/permissions`, { permissions }, session);
        if (r.status >= 300) throw new Error(`grant permissions patch failed: HTTP ${r.status}`);
      },
      async revoke(session, grantId) {
        // The parent's OWN revoke route — used only to repair DUPLICATE grants
        // so the caregiver contract stays exactly one ACCEPTED grant. A 404
        // means it is already gone, which is the state we wanted.
        const r = await req("DELETE", `/api/bff/family/api/access/grants/${encodeURIComponent(grantId)}`, undefined, session);
        if (r.status >= 300 && r.status !== 404) throw new Error(`grant revoke failed: HTTP ${r.status}`);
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
        const bff = await req("GET", `/api/bff/billing/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, undefined, session).catch(() => null);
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
        const bff = await req("PUT", `/api/bff/billing/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, { subjects: subjectIds }, session).catch(() => null);
        if (bff && bff.status < 300) return;
        if (bff && ![404, 501, 502, 503, 504].includes(bff.status)) {
          throw new Error(`subjects write failed: HTTP ${bff.status} (409 = no active Pro plan)`);
        }
        const local = await req("PUT", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, { subjects: subjectIds }, session);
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
        const r = await req("POST", "/api/audit", event, session);
        return r.status === 200;
      },
    },
    // The staging fixture routes (/api/__test__/* via the BFF) are wired ONLY
    // when FIXTURE_AUTH_TOKEN is present — absent, the group stays out of the
    // api object and core fails the dependent aliases with the honest
    // `fixture-auth:` class (see FIXTURE_AUTH_MISSING_DETAIL in the core
    // module). A wired route answering 404 fails with `staging-test-mode:`.
    ...(env.FIXTURE_AUTH_TOKEN ? { fixtures: buildFixturesApi(base, env.FIXTURE_AUTH_TOKEN) } : {}),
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
      resource: body.resource,
      ...(body.expectedVersion !== undefined ? { expectedVersion: body.expectedVersion } : {}),
      ...(body.record !== undefined ? { record: body.record } : {}),
    }),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// main
// ─────────────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const log = (line: string) => console.error(line);

  const requiredStateText = readFileSync(REQUIRED_STATE_PATH, "utf8");
  const namespace = args.namespace ?? defaultNamespace(args.platform, process.env);

  log(`staging-fixture-controller ${args.verb} → ${args.base} (namespace=${namespace}, platform=${args.platform})`);

  const api = buildLiveApi(args.base, process.env);
  const leaseStore = buildLeaseStore(api, args.leaseDir);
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
    { api, log, ...(leaseStore ? { leaseStore } : {}) },
  );

  // Local audit record (append-only JSONL) — written even when the verb failed.
  const auditPath =
    args.auditLog ?? path.join(process.env.GITHUB_WORKSPACE ?? process.cwd(), "journey-fixture-audit.jsonl");
  mkdirSync(path.dirname(auditPath), { recursive: true });
  appendFileSync(auditPath, `${JSON.stringify(result.audit)}\n`);
  log(`audit line appended → ${auditPath}`);

  if (args.manifestOut) {
    mkdirSync(path.dirname(path.resolve(args.manifestOut)), { recursive: true });
    writeFileSync(args.manifestOut, `${result.serializedManifest}\n`);
    log(`manifest written → ${args.manifestOut}`);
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
    const mark = e.verification.status === "verified" ? "✓" : "✗";
    const detail = e.verification.status === "unverified" ? e.verification.reason : e.verification.detail;
    log(`${mark} [${e.action}] ${e.alias} — ${detail}`);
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
    log(`lease ${l.status === "held" ? "✓" : "✗"} ${l.resource} — ${l.detail ?? l.status}`);
  }
  if (m.stateHashes) {
    log(`state: before=${m.stateHashes.before} after=${m.stateHashes.after} canonical=${m.stateHashes.canonical} converged=${m.stateHashes.converged}`);
  }
  for (const pc of result.postconditions) {
    log(`${pc.status === "pass" ? "✓" : "✗"} postcondition ${pc.name} — ${pc.detail}`);
  }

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
  main().catch((err: unknown) => {
    if (err instanceof ProductionRejectionError) {
      console.error(err.message);
      process.exit(3);
    }
    console.error(String(err instanceof Error ? (err.stack ?? err.message) : err));
    process.exit(1);
  });
}
