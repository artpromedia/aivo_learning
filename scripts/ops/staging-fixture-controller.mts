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
 *      existing provisioner (provision-staging-e2e-fixtures.mts). Where no such
 *      API exists the controller does NOT fake convergence: it fails that alias
 *      with a machine-readable `unimplemented-api:` reason naming the exact
 *      service route that must be exposed (see UNIMPLEMENTED_ROUTES in
 *      staging-fixture-controller-core.mts).
 *   3. (rejected) direct database access from CI. This CLI NEVER opens a DB
 *      connection, never reads STAGING_DATABASE_URL, never uses a kubeconfig.
 *
 * WHY 2 today: staging exposes no fixture-control API (the services' test
 * helper routes require *_TEST_MODE env flags that deployed staging never
 * sets), and 3 is structurally unacceptable (bypasses every product invariant,
 * RLS, and audit trail). 2 keeps every mutation on the product's own audited
 * write paths.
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
 *     <provision|verify|reset|renew|cleanup> \
 *     --base https://staging.aivolearning.com \
 *     [--namespace <lease-namespace>] [--platform android|ios|web|shared] \
 *     [--manifest-out <path>] [--revision rYYYY-MM-DD.N] [--json] \
 *     [--audit-log <path>]
 *
 *   Credentials via env: E2E_STAGING_PARENT_EMAIL / E2E_STAGING_PARENT_PASSWORD
 *   (MAESTRO_* fallbacks), MAESTRO_LEARNER_PIN_D1..D4, MAESTRO_TEACHER_*, …
 *
 * Runbook: scripts/ops/staging-fixture-controller.md
 * =============================================================================
 */
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runController,
  VERBS,
  ProductionRejectionError,
  defaultNamespace,
  type Verb,
  type ControllerApi,
  type Session,
  type InviteRecord,
  type GrantRecord,
} from "./staging-fixture-controller-core.mts";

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
      "  renew       re-lease per-suite tokens (invite aliases) + extend the lease expiry",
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
      "",
      "credentials come from env ONLY (E2E_STAGING_PARENT_EMAIL/PASSWORD, MAESTRO_LEARNER_PIN_D1..D4, ...).",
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
  return {
    verb,
    base: base.replace(/\/+$/, ""),
    namespace: get("--namespace"),
    platform,
    manifestOut: get("--manifest-out"),
    revision: get("--revision"),
    json: rest.includes("--json"),
    auditLog: get("--audit-log"),
  };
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

function buildLiveApi(base: string): ControllerApi {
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
    const res = await fetch(`${base}${pathName}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      redirect: "manual",
    });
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
          .filter((l): l is { id: string; firstName: string; gradeBand?: string; status?: string } => Boolean(l?.id))
          .map((l) => ({ id: l.id, firstName: l.firstName ?? "", gradeBand: l.gradeBand, setupComplete: l.status !== "setup_needed" }));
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
    invites: {
      async createCollab(session, learnerId, email) {
        const r = await req("POST", `/api/bff/family/api/access/learner/${encodeURIComponent(learnerId)}/invite/caregiver`, { email }, session);
        const j = r.json as { id?: string; publicRef?: string; token?: string; expiresAt?: string; error?: string } | null;
        if (r.status !== 201 || !j?.id || !j.token) {
          throw new Error(`collaboration invite creation failed: HTTP ${r.status} ${j?.error ?? ""}`.trim());
        }
        return { id: j.id, publicRef: j.publicRef ?? "", token: j.token, expiresAt: j.expiresAt ?? "" };
      },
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
      async subjects(session, learnerId) {
        const r = await req("GET", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, undefined, session);
        const env = r.json as Envelope<{ selectableSubjects?: string[]; selectable?: string[]; selectedSubjects?: string[]; selected?: string[] }> | null;
        if (env?.status !== "success" || !env.data) throw new Error(`subjects read failed: HTTP ${r.status}`);
        return {
          selectable: env.data.selectableSubjects ?? env.data.selectable ?? [],
          selected: env.data.selectedSubjects ?? env.data.selected ?? [],
        };
      },
      async putSubjects(session, learnerId, subjects) {
        const r = await req("PUT", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, { subjects }, session);
        if (r.status >= 300) throw new Error(`subjects write failed: HTTP ${r.status} (409 = no active Pro plan)`);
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
    // DELIBERATELY ABSENT capability groups — no reachable staging API exists
    // in this repo for them, so the core emits the named `unimplemented-api:`
    // failure instead of a stub (see UNIMPLEMENTED_ROUTES in the core module):
    //   identityInvite    (identity-svc district-invitations — DISTRICT_ADMIN only)
    //   quiz              (family-svc teacher-quizzes — needs teacher↔learner linkage + an unsubmit route)
    //   homework          (homework-svc — no deterministic fixture ingestion)
    //   lessonRun         (no lesson-run seeding route anywhere)
    //   caregiverAccount  (register allowlist excludes CAREGIVER)
    //   therapistAccount  (register allowlist excludes THERAPIST)
  };
  return api;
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

  const result = await runController(
    {
      verb: args.verb,
      base: args.base,
      namespace,
      platform: args.platform,
      revision: args.revision ?? undefined,
      requiredStateText,
      env: process.env,
    },
    { api: buildLiveApi(args.base), log },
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
  if (args.json) {
    console.log(result.serializedManifest);
  }

  for (const e of result.manifest.entries) {
    const mark = e.verification.status === "verified" ? "✓" : "✗";
    const detail = e.verification.status === "unverified" ? e.verification.reason : e.verification.detail;
    log(`${mark} [${e.action}] ${e.alias} — ${detail}`);
  }

  if (result.blockingFailures.length > 0) {
    log(
      `\n✗ ${args.verb} FAILED for ${result.blockingFailures.length} alias(es): ` +
        result.blockingFailures.map((f) => f.alias).join(", "),
    );
    log("  (aliases marked `unimplemented-api:` need the named service route exposed — see the runbook)");
    process.exit(1);
  }
  log(`\n✓ ${args.verb} converged (${result.failures.length} non-blocking failure(s) recorded honestly in the manifest)`);
}

main().catch((err: unknown) => {
  if (err instanceof ProductionRejectionError) {
    console.error(err.message);
    process.exit(3);
  }
  console.error(String(err instanceof Error ? (err.stack ?? err.message) : err));
  process.exit(1);
});
