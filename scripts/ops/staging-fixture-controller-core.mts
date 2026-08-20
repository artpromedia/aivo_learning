/**
 * staging-fixture-controller-core.mts — pure convergence logic for the staging
 * fixture controller (AIVO-DR-0021-C · Prompt 2).
 * =============================================================================
 * This module holds everything that can be proven WITHOUT a network:
 *
 *   - the required-state.yaml subset parser (dependency-free, targeted at that
 *     one canonical file — never a general YAML implementation),
 *   - the production rejection (host + namespace patterns; structurally
 *     unavoidable — `runController` evaluates it before touching any API and
 *     no option exists that skips it),
 *   - the per-alias converge/verify/reset/renew/cleanup state machine,
 *   - manifest assembly + the secret self-scan.
 *
 * The HTTP layer is INJECTED (`ControllerDeps.api`): the CLI wires real
 * staging calls, the unit tests wire an in-memory fake. Capability groups the
 * live CLI cannot wire (because the platform exposes no trusted staging route
 * for them) are simply absent from the live `api` object — this module then
 * emits the honest, machine-readable `unimplemented-api:` failure naming the
 * exact service route that must be exposed. The same seam is where a future
 * staging-only fixture-control API (approach 1) plugs in without rewriting
 * the convergence logic.
 *
 * Nothing here prints or embeds a secret: credentials/PINs/tokens travel only
 * through the injected env record and leave as `sha256:<12 hex>` fingerprints.
 */
import { createHash } from "node:crypto";
import {
  FIXTURE_ALIASES,
  ALIAS_ENV_BRIDGE,
  FIXTURE_SCHEMA_VERSION,
  isSecretEnvName,
  assertValidManifest,
  type FixtureAlias,
  type FixtureEntry,
  type FixtureVerification,
  type JourneyFixtureManifest,
} from "../../e2e/fixtures/schema.ts";

// ─────────────────────────────────────────────────────────────────────────────
// required-state.yaml (canonical contract) — targeted subset parser
// ─────────────────────────────────────────────────────────────────────────────

type YamlNode = string | YamlNode[] | { [k: string]: YamlNode };

/**
 * Parse the exact YAML subset required-state.yaml uses: nested maps by
 * two-space indent, `key: value` scalars, `key: [flow, lists]`, `- item`
 * block lists whose items may WRAP onto deeper-indented continuation lines,
 * full-line comments. Fails closed on anything it does not recognize rather
 * than guessing. Not a general YAML parser — do not reuse it for other files.
 */
export function parseYamlSubset(text: string): { [k: string]: YamlNode } {
  interface Line { indent: number; body: string }
  const lines: Line[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const indent = raw.match(/^ */)![0].length;
    lines.push({ indent, body: raw.trim() });
  }
  const unquote = (s: string): string => {
    const t = s.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.slice(1, -1);
    }
    return t;
  };
  const flowList = (s: string): string[] =>
    s.slice(1, -1).split(",").map((p) => unquote(p)).filter((p) => p.length > 0);

  let i = 0;
  function parseBlock(indent: number): YamlNode {
    // List block?
    if (i < lines.length && lines[i].indent === indent && lines[i].body.startsWith("- ")) {
      const out: string[] = [];
      while (i < lines.length && lines[i].indent === indent && lines[i].body.startsWith("- ")) {
        let item = lines[i].body.slice(2).trim();
        i++;
        // Continuation lines: deeper indent, not a new list item at this level.
        while (i < lines.length && lines[i].indent > indent && !lines[i].body.startsWith("- ")) {
          item += ` ${lines[i].body}`;
          i++;
        }
        out.push(unquote(item));
      }
      return out;
    }
    // Map block.
    const map: { [k: string]: YamlNode } = {};
    while (i < lines.length && lines[i].indent === indent && !lines[i].body.startsWith("- ")) {
      const m = lines[i].body.match(/^([^:]+):\s*(.*)$/);
      if (!m) throw new Error(`required-state.yaml parser: unrecognized line "${lines[i].body}"`);
      const key = unquote(m[1]);
      const rest = m[2];
      i++;
      if (rest === "") {
        if (i < lines.length && lines[i].indent > indent) {
          map[key] = parseBlock(lines[i].indent);
        } else {
          map[key] = {};
        }
      } else if (rest.startsWith("[") && rest.endsWith("]")) {
        map[key] = flowList(rest);
      } else {
        map[key] = unquote(rest);
      }
    }
    return map;
  }
  const root = parseBlock(0);
  if (Array.isArray(root) || typeof root !== "object") {
    throw new Error("required-state.yaml parser: document root must be a map");
  }
  return root;
}

export interface RequiredState {
  schemaVersion: number;
  revision: string;
  environment: string;
  rejectedHosts: string[];
  rejectedNamespacePatterns: string[];
  platforms: string[];
  ttlMinutes: number;
  inviteTtlMinutes: number;
  aliases: Record<string, { kind: string; converge: string[]; verify: string[] }>;
}

export function parseRequiredState(text: string): RequiredState {
  const doc = parseYamlSubset(text);
  const rej = doc.rejectedEnvironments as { [k: string]: YamlNode } | undefined;
  const leases = doc.leases as { [k: string]: YamlNode } | undefined;
  const hosts = (rej?.hosts as string[] | undefined) ?? [];
  const patterns = (rej?.namespacePatterns as string[] | undefined) ?? [];
  // FAIL CLOSED: a contract without rejection rules must never silently allow
  // everything — refuse to run at all.
  if (hosts.length === 0 || patterns.length === 0) {
    throw new Error(
      "required-state.yaml is missing rejectedEnvironments.hosts / namespacePatterns — refusing to run without production-rejection rules",
    );
  }
  const aliases: RequiredState["aliases"] = {};
  const aliasDoc = (doc.aliases ?? {}) as { [k: string]: YamlNode };
  for (const [name, spec] of Object.entries(aliasDoc)) {
    const s = spec as { [k: string]: YamlNode };
    aliases[name] = {
      kind: String(s.kind ?? "unknown"),
      converge: (s.converge as string[] | undefined) ?? [],
      verify: (s.verify as string[] | undefined) ?? [],
    };
  }
  return {
    schemaVersion: Number(doc.schemaVersion ?? 0),
    revision: String(doc.revision ?? ""),
    environment: String(doc.environment ?? "staging"),
    rejectedHosts: hosts,
    rejectedNamespacePatterns: patterns,
    platforms: (leases?.platforms as string[] | undefined) ?? ["shared"],
    ttlMinutes: Number(leases?.ttlMinutes ?? 120),
    inviteTtlMinutes: Number(leases?.inviteTtlMinutes ?? 30),
    aliases,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Production rejection — fail closed, no bypass
// ─────────────────────────────────────────────────────────────────────────────

export class ProductionRejectionError extends Error {
  readonly rejected: { base: string; namespace: string; rule: string };
  constructor(base: string, namespace: string, rule: string) {
    super(
      `PRODUCTION REJECTED: refusing to run against base=${base} namespace=${namespace} — matched ${rule}. ` +
        "This controller only ever touches staging; there is deliberately no flag that overrides this.",
    );
    this.name = "ProductionRejectionError";
    this.rejected = { base, namespace, rule };
  }
}

/**
 * Throws ProductionRejectionError when the base URL's host matches (equals or
 * is a subdomain of) any rejected host, or the namespace matches any rejected
 * pattern. Called unconditionally inside runController BEFORE any API call —
 * there is no option, flag, or dependency injection that skips it.
 */
export function assertNotProduction(baseUrl: string, namespace: string, state: RequiredState): void {
  let host: string;
  try {
    host = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    throw new Error(`--base "${baseUrl}" is not a valid URL`);
  }
  for (const rejected of state.rejectedHosts) {
    const r = rejected.toLowerCase();
    if (host === r || host.endsWith(`.${r}`)) {
      // `staging.aivolearning.com` ends with `.aivolearning.com`, which IS a
      // rejected apex — so an exact-or-subdomain match must first carve out
      // hosts that are themselves under a longer non-rejected label. The rule:
      // reject when the host EQUALS a rejected host, or when the host is a
      // subdomain of a rejected host that is itself a fully-qualified
      // production host (contains a dot before the apex, e.g. app./api./www.).
      // The apex itself (aivolearning.com) only rejects exact matches, so the
      // staging subdomain remains reachable while every production host and
      // anything under it is refused.
      const isApex = r.split(".").length <= 2;
      if (!isApex || host === r) {
        throw new ProductionRejectionError(baseUrl, namespace, `rejectedEnvironments.hosts entry "${rejected}"`);
      }
    }
  }
  for (const pattern of state.rejectedNamespacePatterns) {
    let re: RegExp;
    try {
      re = new RegExp(pattern, "i");
    } catch {
      // Fail closed on an unparseable pattern: substring match.
      if (namespace.toLowerCase().includes(pattern.toLowerCase())) {
        throw new ProductionRejectionError(baseUrl, namespace, `rejectedEnvironments.namespacePatterns entry "${pattern}"`);
      }
      continue;
    }
    if (re.test(namespace)) {
      throw new ProductionRejectionError(baseUrl, namespace, `rejectedEnvironments.namespacePatterns entry "${pattern}"`);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Small shared helpers
// ─────────────────────────────────────────────────────────────────────────────

/** `sha256:<first 12 hex>` of a secret value — drift detection without disclosure. */
export function fingerprint(value: string): string {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex").slice(0, 12)}`;
}

export function resolveOwner(env: Record<string, string | undefined>): string {
  if (env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID) {
    return `${env.GITHUB_REPOSITORY}/${env.GITHUB_RUN_ID}/${env.GITHUB_RUN_ATTEMPT ?? "1"}`;
  }
  return `local:${env.USER ?? env.USERNAME ?? "operator"}`;
}

export function defaultNamespace(platform: string, env: Record<string, string | undefined>): string {
  if (env.GITHUB_RUN_ID) return `${platform}-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT ?? "1"}`;
  return `${platform}-local-${(env.USER ?? "operator").toLowerCase().replace(/[^a-z0-9-]/g, "-")}`;
}

/**
 * Self-check before a manifest is written anywhere: scan the serialized JSON
 * for the VALUE of every secret-named env var (length ≥ 4 — shorter values
 * would false-positive on ids). Returns the offending env names; the caller
 * must refuse to write when non-empty.
 */
export function scanForSecretLeaks(serialized: string, env: Record<string, string | undefined>): string[] {
  const leaked: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!value || value.length < 4) continue;
    if (!isSecretEnvName(name)) continue;
    if (serialized.includes(value)) leaked.push(name);
  }
  return leaked;
}

// ─────────────────────────────────────────────────────────────────────────────
// Injectable API surface (capability groups)
// ─────────────────────────────────────────────────────────────────────────────

export interface Session {
  userId: string;
  tenantId: string;
  cookie?: string;
  accessToken?: string;
}

export interface LearnerRecord {
  id: string;
  firstName: string;
  gradeBand?: string;
  setupComplete?: boolean;
}

export interface InviteRecord {
  id: string;
  publicRef?: string;
  status: string; // PENDING | ACCEPTED | EXPIRED | REVOKED...
  relationship?: string;
  recipientEmail?: string;
  expiresAt?: string;
}

export interface GrantRecord {
  id: string;
  relationship: string;
  permissions: string[];
  status?: string;
}

/**
 * Capability groups. A group the live CLI cannot honestly wire (no trusted
 * staging route exists in this repo) is ABSENT — core then emits the named
 * `unimplemented-api:` failure from UNIMPLEMENTED_ROUTES below. The unit tests
 * inject fakes for both present and absent groups to prove both behaviors.
 */
export interface ControllerApi {
  family: {
    /** POST /api/auth/register — returns "created" | "exists" (409/EMAIL_TAKEN) or throws. */
    register(email: string, password: string, name: string, role: string): Promise<"created" | "exists">;
    /** POST /api/auth/login — cookie session; throws with the explained failure. */
    login(email: string, password: string): Promise<Session>;
    /** POST /api/auth/token (native transport) — proves the mobile sign-in path. */
    tokenSignIn(email: string, password: string): Promise<{ ok: boolean; role?: string; detail: string }>;
    /** GET users/me through the BFF — session resolves. */
    usersMe(session: Session): Promise<{ ok: boolean; detail: string }>;
    /** GET /api/parent/learners — roster DTOs. */
    listLearners(session: Session): Promise<LearnerRecord[]>;
    /** Family-svc canonical learner ids (activity feed) — screens web-local ghosts. */
    canonicalLearnerIds(session: Session): Promise<Set<string>>;
    /** POST /api/parent/learners — create canonical learner. */
    createLearner(session: Session, input: { firstName: string; gradeBand: string }): Promise<LearnerRecord>;
  };
  pin?: {
    /** POST /api/parent/learners/:id/pin — trusted guardian transaction (never a sign-in). */
    set(session: Session, learnerId: string, pin: string): Promise<void>;
    /**
     * CONFIG READ / NO-OP CONTRACT: POST /api/auth/learner-profiles {learnerId}
     * answers "is a PIN configured" (409 PIN_REQUIRED = no) without ever
     * attempting a learner sign-in — identity-svc's brute-force budget is
     * never spent.
     */
    configured(session: Session, learnerId: string): Promise<boolean>;
  };
  invites?: {
    /** POST /api/access/learner/:learnerId/invite/caregiver — raw token returned ONLY at creation. */
    createCollab(
      session: Session,
      learnerId: string,
      email: string,
    ): Promise<{ id: string; publicRef: string; token: string; expiresAt: string }>;
    list(session: Session, learnerId: string): Promise<InviteRecord[]>;
    /** DELETE /api/access/invitations/:id — revoke a pending invitation. */
    remove(session: Session, inviteId: string): Promise<void>;
  };
  grants?: {
    list(session: Session, learnerId: string): Promise<GrantRecord[]>;
    patchPermissions(session: Session, grantId: string, permissions: string[]): Promise<void>;
  };
  billing?: {
    /** GET /api/billing/plans (billing-svc via BFF) — catalog plan ids. */
    planIds(session: Session): Promise<string[]>;
    /** GET /api/billing/learners/:id/subjects. */
    subjects(session: Session, learnerId: string): Promise<{ selectable: string[]; selected: string[] }>;
    /** PUT /api/billing/learners/:id/subjects — deselect for reset re-arm. */
    putSubjects(session: Session, learnerId: string, subjects: string[]): Promise<void>;
  };
  resources?: {
    /** GET /api/parent/resources — canonical guide slugs present for this deploy. */
    slugs(session: Session): Promise<string[]>;
  };
  audit?: {
    /** Best-effort POST /api/audit — staging audit ingestion (session-scoped). */
    post(session: Session, event: { action: string; resource: string; subjectId: string }): Promise<boolean>;
  };
  // ── Capability groups with NO reachable staging route today (absent live) ──
  identityInvite?: {
    /** Would mint a fresh new-account identity invitation. */
    create(session: Session, email: string): Promise<{ token: string; expiresAt: string }>;
    preview(token: string): Promise<{ ok: boolean; detail: string }>;
  };
  quiz?: {
    status(session: Session, learnerId: string): Promise<{ id: string; published: boolean; assigned: boolean; submitted: boolean } | null>;
    createAssigned(session: Session, learnerId: string): Promise<{ id: string }>;
    /** Unsubmit/replace a submitted quiz. */
    reset(session: Session, quizId: string): Promise<void>;
  };
  homework?: {
    status(session: Session, learnerId: string): Promise<{ id: string; ready: boolean; problemCount: number; sessionOpen: boolean } | null>;
    seed(session: Session, learnerId: string): Promise<{ id: string }>;
    reset(session: Session, assignmentId: string): Promise<void>;
  };
  lessonRun?: {
    status(session: Session, learnerId: string): Promise<{ id: string; state: string } | null>;
    seed(session: Session, learnerId: string): Promise<{ id: string }>;
    reset(session: Session, runId: string): Promise<void>;
  };
  caregiverAccount?: {
    /** Would mint/converge a CAREGIVER-role account (register allowlist excludes it). */
    ensure(email: string, password: string): Promise<{ userId: string; created: boolean }>;
  };
  therapistAccount?: {
    ensure(email: string, password: string): Promise<{ userId: string; created: boolean }>;
  };
}

/**
 * The honest map: aliases (or steps) with NO reachable staging API from this
 * repo, each naming the exact service route that must be exposed before the
 * controller can converge it. Machine-readable prefix `unimplemented-api:` is
 * asserted by the unit tests and consumed by the closure aggregator.
 */
export const UNIMPLEMENTED_ROUTES: Partial<Record<FixtureAlias, string>> = {
  "quiz.assigned_unsubmitted":
    "unimplemented-api: family-svc POST /api/family/teacher/quizzes requires a TEACHER actor linked to learner.alpha " +
    "(cross-tenant linkage via POST /api/teacher/enroll has no trusted fixture path) and no unsubmit/reset route exists " +
    "(services/family-svc/src/routes/teacher-quizzes.ts exposes POST /api/family/quizzes/:id/submit but no inverse) — " +
    "expose a staging fixture-control route before this alias can converge",
  "homework.ready":
    "unimplemented-api: homework-svc has no deterministic assignment-ingestion fixture route — the live path is " +
    "POST /api/homework-sessions/:id/upload + /extract (services/homework-svc/src/routes/uploads.ts), which is " +
    "content-pipeline-dependent and non-deterministic — expose a fixture ingestion route returning a READY assignment",
  "lesson_run.beta_not_started":
    "unimplemented-api: no service exposes lesson-run seeding — lesson_runs rows are written only by the live lesson " +
    "flow and read by services/family-svc/src/routes/parent-dashboard.ts — expose a learning-svc/family-svc fixture " +
    "route that creates a NOT-STARTED run for a learner",
  "invite.identity_new_account":
    "unimplemented-api: new-account identity invitations are minted only by DISTRICT_ADMIN actors " +
    "(services/identity-svc/src/routes/district-invitations.ts; previewed via GET /api/auth/invite/:token) — " +
    "no B2C staging route mints one, so per-suite leasing needs a fixture-control mint route",
  "caregiver.primary":
    "unimplemented-api: self-serve registration excludes CAREGIVER (apps/web/src/app/api/auth/register/route.ts " +
    "ALLOWED_ROLES); CAREGIVER-role accounts are only created via the district invite-accept flow " +
    "(services/identity-svc/src/routes/auth.ts POST /api/auth/invite/:token/accept) whose mint requires DISTRICT_ADMIN — " +
    "expose a staging fixture-control account mint before this alias can converge",
  "therapist.primary":
    "unimplemented-api: self-serve registration excludes THERAPIST (apps/web/src/app/api/auth/register/route.ts " +
    "ALLOWED_ROLES); THERAPIST-role accounts are only created via the district invite-accept flow " +
    "(services/identity-svc/src/routes/auth.ts) — expose a staging fixture-control account mint before this alias can converge",
};

// ─────────────────────────────────────────────────────────────────────────────
// Controller options / result
// ─────────────────────────────────────────────────────────────────────────────

export type Verb = "provision" | "verify" | "reset" | "renew" | "cleanup";
export const VERBS: readonly Verb[] = ["provision", "verify", "reset", "renew", "cleanup"];

export interface ControllerOptions {
  verb: Verb;
  base: string;
  namespace: string;
  platform: "android" | "ios" | "web" | "shared";
  revision?: string;
  requiredStateText: string;
  /** Secret + config env (process.env in the CLI; a planted record in tests). */
  env: Record<string, string | undefined>;
  now?: () => Date;
}

export interface ControllerDeps {
  api: ControllerApi;
  log?: (line: string) => void;
}

export interface AuditEvent {
  timestamp: string;
  verb: Verb;
  base: string;
  namespace: string;
  platform: string;
  revision: string;
  owner: string;
  aliasesTouched: string[];
  verified: number;
  failed: number;
  outcome: "converged" | "failed";
}

export interface ControllerResult {
  manifest: JourneyFixtureManifest;
  serializedManifest: string;
  failures: Array<{ alias: FixtureAlias; detail: string }>;
  /** Aliases whose failure blocks THIS verb (drives the exit code). */
  blockingFailures: Array<{ alias: FixtureAlias; detail: string }>;
  audit: AuditEvent;
}

const ALIAS_NAMES = {
  alpha: "E2E Alpha",
  beta: "E2E Beta",
  foreign: "E2E Foreign Learner",
} as const;

const GRADE_BANDS = { alpha: "g35", beta: "k2" } as const;
const PLAN_IDS = ["free", "pro", "premium"] as const;
const DEFAULT_RESOURCE_SLUG = "building-reading-stamina-at-home";

/** Aliases whose failure fails the given verb (others are reported, not blocking). */
const BLOCKING_SCOPE: Record<Verb, "all" | readonly FixtureAlias[]> = {
  provision: "all",
  verify: "all",
  reset: ["quiz.assigned_unsubmitted", "homework.ready", "lesson_run.beta_not_started", "billing.pro_upgrade_subject"],
  renew: ["invite.identity_new_account", "invite.collaboration_existing_account"],
  cleanup: [],
};

function verified(detail: string): FixtureVerification {
  return { status: "verified", detail };
}
function failedV(detail: string): FixtureVerification {
  return { status: "failed", detail };
}

function deriveEmail(parentEmail: string, tag: string): string {
  const at = parentEmail.indexOf("@");
  if (at < 0) return `${parentEmail}+${tag}`;
  return `${parentEmail.slice(0, at)}+${tag}@${parentEmail.slice(at + 1)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// runController — the verb state machine
// ─────────────────────────────────────────────────────────────────────────────

export async function runController(opts: ControllerOptions, deps: ControllerDeps): Promise<ControllerResult> {
  const log = deps.log ?? (() => {});
  const state = parseRequiredState(opts.requiredStateText);

  // PRODUCTION REJECTION — first, unconditional, no bypass. Everything below
  // is unreachable for a production host or a prod-matching namespace.
  assertNotProduction(opts.base, opts.namespace, state);

  if (!state.platforms.includes(opts.platform)) {
    throw new Error(`--platform ${opts.platform} is not in required-state.yaml leases.platforms [${state.platforms.join(", ")}]`);
  }

  const now = (opts.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const revision = opts.revision ?? state.revision;
  const owner = resolveOwner(opts.env);
  const host = new URL(opts.base).hostname;
  const environment: JourneyFixtureManifest["environment"] =
    host === "localhost" || host.startsWith("127.") || host === "::1" ? "local" : "staging";

  const lease = {
    namespace: opts.namespace,
    platform: opts.platform,
    createdAt: nowIso,
    expiresAt: new Date(now.getTime() + state.ttlMinutes * 60_000).toISOString(),
  };

  const env = opts.env;
  const api = deps.api;
  const verb = opts.verb;
  const mutating = verb === "provision"; // account/learner creation only on provision
  const entries = new Map<FixtureAlias, FixtureEntry>();
  const put = (
    alias: FixtureAlias,
    action: FixtureEntry["action"],
    verification: FixtureVerification,
    resolvedIds: Record<string, string> = {},
    expectedState: Record<string, string | number | boolean> = {},
  ) => {
    entries.set(alias, { alias, resolvedIds, expectedState, fingerprints: {}, verification, action });
  };
  const unimplemented = (alias: FixtureAlias) => {
    put(alias, "reused", failedV(UNIMPLEMENTED_ROUTES[alias] ?? `unimplemented-api: no route known for ${alias}`));
  };

  // ── Credentials (env only — never argv, never printed) ─────────────────────
  const parentEmail = env.E2E_STAGING_PARENT_EMAIL ?? env.MAESTRO_PARENT_EMAIL ?? "";
  const parentPassword = env.E2E_STAGING_PARENT_PASSWORD ?? env.MAESTRO_PARENT_PASSWORD ?? "";
  const foreignEmail = env.E2E_STAGING_FOREIGN_EMAIL ?? (parentEmail ? deriveEmail(parentEmail, "e2e-foreign") : "");
  const foreignPassword = env.E2E_STAGING_FOREIGN_PASSWORD ?? (parentPassword ? `${parentPassword}Fx9!` : "");
  const collabEmail = env.E2E_STAGING_COLLAB_EMAIL ?? (parentEmail ? deriveEmail(parentEmail, "e2e-collab") : "");
  const collabPassword = env.E2E_STAGING_COLLAB_PASSWORD ?? (parentPassword ? `${parentPassword}Cb7!` : "");
  const teacherEmail = env.MAESTRO_TEACHER_EMAIL ?? (parentEmail ? deriveEmail(parentEmail, "e2e-teacher") : "");
  const teacherPassword = env.MAESTRO_TEACHER_PASSWORD ?? (parentPassword ? `${parentPassword}Tc3!` : "");
  const pinDigits = [1, 2, 3, 4].map((d) => env[`MAESTRO_LEARNER_PIN_D${d}`] ?? "").join("");
  const pin = /^\d{4}$/.test(pinDigits) ? pinDigits : (env.MAESTRO_LEARNER_PIN && /^\d{4}$/.test(env.MAESTRO_LEARNER_PIN) ? env.MAESTRO_LEARNER_PIN : "");

  // ── parent.primary + learners (family core) ────────────────────────────────
  let session: Session | null = null;
  let parentAction: FixtureEntry["action"] = "reused";
  let alphaId = "";
  let betaId = "";

  if (!parentEmail || !parentPassword) {
    put("parent.primary", "reused", failedV("parent credentials not provided to this run (E2E_STAGING_PARENT_EMAIL/PASSWORD)"));
  } else {
    try {
      if (mutating) {
        const reg = await api.family.register(parentEmail, parentPassword, "E2E Parent", "PARENT");
        parentAction = reg === "created" ? "created" : "reused";
        log(`[parent.primary] register: ${reg}`);
      }
      session = await api.family.login(parentEmail, parentPassword);
    } catch (err) {
      put("parent.primary", parentAction, failedV(`login failed: ${err instanceof Error ? err.message : String(err)}`));
      session = null;
    }
  }

  if (session) {
    // learners alpha + beta: reuse canonical, create only when absent (provision).
    try {
      const roster = await api.family.listLearners(session);
      const canonical = await api.family.canonicalLearnerIds(session);
      const findCanonical = (name: string): LearnerRecord | undefined =>
        roster.find((l) => l.firstName === name && canonical.has(l.id));

      for (const which of ["alpha", "beta"] as const) {
        const alias: FixtureAlias = which === "alpha" ? "learner.alpha" : "learner.beta";
        const name = ALIAS_NAMES[which];
        const band = GRADE_BANDS[which];
        let learner = findCanonical(name);
        let action: FixtureEntry["action"] = "reused";
        if (!learner && mutating) {
          learner = await api.family.createLearner(session, { firstName: name, gradeBand: band });
          const after = await api.family.canonicalLearnerIds(session);
          if (!after.has(learner.id)) {
            put(alias, "created", failedV(`learner ${learner.id} created but NOT visible to family-svc (web-local fallback) — fix IDENTITY_SVC_URL on the web deployment`));
            continue;
          }
          action = "created";
          log(`[${alias}] created canonical learner ${learner.id} (${band})`);
        }
        if (!learner) {
          put(alias, "reused", failedV(`no canonical learner named "${name}" exists and verb=${verb} does not create (run provision)`));
          continue;
        }
        if (which === "alpha") alphaId = learner.id;
        else betaId = learner.id;
        const setup = learner.setupComplete === true;
        const expected: Record<string, string | number | boolean> = {
          gradeBand: learner.gradeBand ?? band,
          setupComplete: setup,
          dobSemantics: "explicit-unknown-age", // POST /api/parent/learners carries no DOB; contract allows explicit unknown-age
        };
        if (setup) {
          put(alias, action, verified(`canonical learner under parent.primary; grade band ${expected.gradeBand}; setup complete`), { learnerId: learner.id }, expected);
        } else {
          put(
            alias,
            action,
            failedV(
              "unimplemented-api: profile completion (submitted parent assessment + completed baseline) has no trusted " +
                "fixture route — the baseline must stay journey-driven (finalizing it by hand breaks the resume journey) " +
                "and identity-svc's seed routes (services/identity-svc/src/routes/test-helpers.ts) require " +
                "IDENTITY_TEST_MODE=1 which staging never enables — learner exists+canonical but setupComplete=false",
            ),
            { learnerId: learner.id },
            expected,
          );
        }
      }
      if (alphaId && betaId && alphaId === betaId) {
        put("learner.beta", "reused", failedV("learner.beta resolved to the SAME id as learner.alpha — distinctness violated"));
      }

      // parent.primary verification (after learners so the roster check is
      // meaningful — re-read when this run created one).
      const tok = await api.family.tokenSignIn(parentEmail, parentPassword);
      const me = await api.family.usersMe(session);
      const createdThisRun = [entries.get("learner.alpha"), entries.get("learner.beta")].some((e) => e?.action === "created");
      const finalRoster = createdThisRun ? await api.family.listLearners(session) : roster;
      const rosterIds = new Set(finalRoster.map((l) => l.id));
      const rosterOk = (!alphaId || rosterIds.has(alphaId)) && (!betaId || rosterIds.has(betaId));
      if (tok.ok && me.ok && rosterOk && alphaId && betaId) {
        put(
          "parent.primary",
          parentAction,
          verified(`native token sign-in ok (${tok.detail}); users/me ok; roster lists learner.alpha+learner.beta`),
          { userId: session.userId, tenantId: session.tenantId },
          { role: "PARENT", mfaArmed: false, rosterCount: finalRoster.length },
        );
      } else {
        put(
          "parent.primary",
          parentAction,
          failedV(
            `${tok.ok ? "" : `native token sign-in failed: ${tok.detail}; `}` +
              `${me.ok ? "" : `users/me failed: ${me.detail}; `}` +
              `${rosterOk && alphaId && betaId ? "" : "roster does not list both required learners"}`,
          ),
          { userId: session.userId, tenantId: session.tenantId },
        );
      }
    } catch (err) {
      const detail = `family roster convergence errored: ${err instanceof Error ? err.message : String(err)}`;
      if (!entries.has("parent.primary")) put("parent.primary", parentAction, failedV(detail));
      if (!entries.has("learner.alpha")) put("learner.alpha", "reused", failedV(detail));
      if (!entries.has("learner.beta")) put("learner.beta", "reused", failedV(detail));
    }
  } else {
    const dep = "blocked: parent.primary session unavailable";
    if (!entries.has("learner.alpha")) put("learner.alpha", "reused", failedV(dep));
    if (!entries.has("learner.beta")) put("learner.beta", "reused", failedV(dep));
  }

  // ── learner.pin — trusted transaction converge, config-read verify ─────────
  if (!api.pin) {
    put("learner.pin", "reused", failedV("unimplemented-api: PIN capability not wired (expected apps/web POST /api/parent/learners/:id/pin + POST /api/auth/learner-profiles config read)"));
  } else if (!session || !alphaId) {
    put("learner.pin", "reused", failedV("blocked: learner.alpha unresolved — cannot converge or read PIN config"));
  } else {
    try {
      let configured = await api.pin.configured(session, alphaId);
      let action: FixtureEntry["action"] = "reused";
      if (!configured && mutating && pin) {
        await api.pin.set(session, alphaId, pin);
        configured = await api.pin.configured(session, alphaId);
        action = "created";
        log("[learner.pin] provisioned via guardian PIN route (no sign-in attempted)");
      }
      if (configured) {
        put("learner.pin", action, verified("PIN configured — confirmed by the learner-profiles config read (no sign-in attempt)"), { learnerId: alphaId }, { pinConfigured: true });
      } else {
        put(
          "learner.pin",
          "reused",
          failedV(pin ? "PIN not configured after convergence — guardian PIN route did not persist" : "PIN not configured and PIN secret not provided (MAESTRO_LEARNER_PIN_D1..D4)"),
          { learnerId: alphaId },
          { pinConfigured: false },
        );
      }
    } catch (err) {
      put("learner.pin", "reused", failedV(`PIN convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── learner.foreign — derived foreign-tenant family ────────────────────────
  if (!foreignEmail || !foreignPassword) {
    put("learner.foreign", "reused", failedV("foreign credentials unavailable (derive from parent secret or set E2E_STAGING_FOREIGN_EMAIL/PASSWORD)"));
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      if (mutating) {
        const reg = await api.family.register(foreignEmail, foreignPassword, "E2E Foreign", "PARENT");
        if (reg === "created") action = "created";
      }
      const fs = await api.family.login(foreignEmail, foreignPassword);
      const froster = await api.family.listLearners(fs);
      const fcanon = await api.family.canonicalLearnerIds(fs);
      let flearner = froster.find((l) => l.firstName === ALIAS_NAMES.foreign && fcanon.has(l.id));
      if (!flearner && mutating) {
        flearner = await api.family.createLearner(fs, { firstName: ALIAS_NAMES.foreign, gradeBand: "g35" });
        action = "created";
      }
      if (!flearner) {
        put("learner.foreign", "reused", failedV("no canonical foreign learner exists and this verb does not create (run provision)"));
      } else if (session && fs.tenantId === session.tenantId) {
        put("learner.foreign", action, failedV("foreign learner landed in the SAME tenant as parent.primary — isolation broken"), { learnerId: flearner.id, tenantId: fs.tenantId });
      } else {
        put("learner.foreign", action, verified("foreign learner exists under a different tenant"), { learnerId: flearner.id, tenantId: fs.tenantId }, { tenantIsolation: true });
      }
    } catch (err) {
      put("learner.foreign", "reused", failedV(`foreign family convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── content aliases with injectable capabilities ───────────────────────────
  // quiz.assigned_unsubmitted
  if (!api.quiz) {
    unimplemented("quiz.assigned_unsubmitted");
  } else if (!session || !alphaId) {
    put("quiz.assigned_unsubmitted", "reused", failedV("blocked: learner.alpha unresolved"));
  } else {
    try {
      let q = await api.quiz.status(session, alphaId);
      let action: FixtureEntry["action"] = "reused";
      if (!q && (verb === "provision")) {
        q = { id: (await api.quiz.createAssigned(session, alphaId)).id, published: true, assigned: true, submitted: false };
        action = "created";
      }
      if (q && q.submitted && (verb === "provision" || verb === "reset")) {
        await api.quiz.reset(session, q.id);
        q = { ...q, submitted: false };
        action = "reset";
      }
      if (q && q.published && q.assigned && !q.submitted) {
        put("quiz.assigned_unsubmitted", action, verified("quiz published+assigned+unsubmitted for learner.alpha"), { quizId: q.id }, { published: true, assigned: true, submitted: false });
      } else if (!q) {
        put("quiz.assigned_unsubmitted", "reused", failedV(`no assigned quiz exists and verb=${verb} does not create`));
      } else {
        put("quiz.assigned_unsubmitted", action, failedV(`quiz state not converged (published=${q.published} assigned=${q.assigned} submitted=${q.submitted})`), { quizId: q.id });
      }
    } catch (err) {
      put("quiz.assigned_unsubmitted", "reused", failedV(`quiz convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // homework.ready
  if (!api.homework) {
    unimplemented("homework.ready");
  } else if (!session || !alphaId) {
    put("homework.ready", "reused", failedV("blocked: learner.alpha unresolved"));
  } else {
    try {
      let hw = await api.homework.status(session, alphaId);
      let action: FixtureEntry["action"] = "reused";
      if (!hw && verb === "provision") {
        hw = { id: (await api.homework.seed(session, alphaId)).id, ready: true, problemCount: 1, sessionOpen: false };
        action = "created";
      }
      if (hw && hw.sessionOpen && (verb === "provision" || verb === "reset")) {
        await api.homework.reset(session, hw.id);
        hw = { ...hw, sessionOpen: false };
        action = "reset";
      }
      if (hw && hw.ready && hw.problemCount >= 1 && !hw.sessionOpen) {
        put("homework.ready", action, verified("assignment READY with ≥1 adapted problem; session resettable"), { assignmentId: hw.id }, { ready: true, problemCount: hw.problemCount });
      } else if (!hw) {
        put("homework.ready", "reused", failedV(`no READY assignment exists and verb=${verb} does not create`));
      } else {
        put("homework.ready", action, failedV(`assignment not converged (ready=${hw.ready} problems=${hw.problemCount} sessionOpen=${hw.sessionOpen})`), { assignmentId: hw.id });
      }
    } catch (err) {
      put("homework.ready", "reused", failedV(`homework convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // lesson_run.beta_not_started
  if (!api.lessonRun) {
    unimplemented("lesson_run.beta_not_started");
  } else if (!session || !betaId) {
    put("lesson_run.beta_not_started", "reused", failedV("blocked: learner.beta unresolved"));
  } else {
    try {
      let run = await api.lessonRun.status(session, betaId);
      let action: FixtureEntry["action"] = "reused";
      if (!run && verb === "provision") {
        run = { id: (await api.lessonRun.seed(session, betaId)).id, state: "not-started" };
        action = "created";
      }
      if (run && run.state !== "not-started" && (verb === "provision" || verb === "reset")) {
        await api.lessonRun.reset(session, run.id);
        run = { ...run, state: "not-started" };
        action = "reset";
      }
      if (run && run.state === "not-started") {
        put("lesson_run.beta_not_started", action, verified("not-started lesson run addressed to learner.beta"), { runId: run.id, learnerId: betaId }, { state: "not-started" });
      } else if (!run) {
        put("lesson_run.beta_not_started", "reused", failedV(`no lesson run exists and verb=${verb} does not create`));
      } else {
        put("lesson_run.beta_not_started", action, failedV(`lesson run state=${run.state}, expected not-started`), { runId: run.id });
      }
    } catch (err) {
      put("lesson_run.beta_not_started", "reused", failedV(`lesson-run convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── invite.collaboration_existing_account (per-suite lease) ────────────────
  if (!api.invites) {
    put("invite.collaboration_existing_account", "reused", failedV("unimplemented-api: invites capability not wired (expected family-svc POST /api/access/learner/:learnerId/invite/caregiver via the BFF)"));
  } else if (!session || !alphaId) {
    put("invite.collaboration_existing_account", "reused", failedV("blocked: learner.alpha unresolved"));
  } else {
    try {
      // The collaboration invitee must be an EXISTING account: converge a durable
      // derived account (register 409-tolerated) before addressing the invite.
      if (mutating && collabEmail && collabPassword) {
        await api.family.register(collabEmail, collabPassword, "E2E Collab Invitee", "PARENT");
      }
      const existing = (await api.invites.list(session, alphaId)).filter(
        (inv) => inv.status === "PENDING" && (!inv.recipientEmail || inv.recipientEmail === collabEmail),
      );
      const inTtl = (inv: InviteRecord): boolean =>
        !inv.expiresAt || Date.parse(inv.expiresAt) > now.getTime();
      const usable = existing.filter(inTtl);
      let action: FixtureEntry["action"] = "reused";
      let inviteRef: { id: string; publicRef?: string; expiresAt?: string } | null = usable[0] ?? null;
      let mintedTokenFp: string | null = null;

      const rotate = async () => {
        for (const inv of existing) {
          try {
            await api.invites!.remove(session!, inv.id);
          } catch {
            /* stale-invite removal is best-effort */
          }
        }
        const fresh = await api.invites!.createCollab(session!, alphaId, collabEmail);
        mintedTokenFp = fingerprint(fresh.token);
        inviteRef = fresh;
        action = "renewed";
      };

      if (verb === "renew") {
        // Renew ALWAYS re-leases: consumed/expired/held tokens are replaced.
        await rotate();
      } else if (!inviteRef && (verb === "provision")) {
        const fresh = await api.invites.createCollab(session, alphaId, collabEmail);
        mintedTokenFp = fingerprint(fresh.token);
        inviteRef = fresh;
        action = "created";
      } else if (verb === "cleanup") {
        // Per-run artifact removal: pending invitations this controller created.
        for (const inv of usable) {
          await api.invites.remove(session, inv.id);
        }
        inviteRef = null;
        action = "reset";
      }

      if (verb === "cleanup") {
        put("invite.collaboration_existing_account", action, verified("pending per-run invitations revoked (lease released)"), {}, { pendingInvitations: 0 });
      } else if (inviteRef) {
        const entry: FixtureEntry = {
          alias: "invite.collaboration_existing_account",
          resolvedIds: {
            invitationId: inviteRef.id,
            ...(inviteRef.publicRef ? { publicRef: inviteRef.publicRef } : {}),
          },
          expectedState: { relationship: "caregiver", lifecycle: "unconsumed", withinTtl: true },
          fingerprints: mintedTokenFp ? { MAESTRO_COLLAB_INVITE_TOKEN: mintedTokenFp } : {},
          verification: verified("collaboration invitation PENDING, addressed to an existing account, inside TTL"),
          action,
        };
        entries.set("invite.collaboration_existing_account", entry);
      } else {
        put("invite.collaboration_existing_account", "reused", failedV(`no unconsumed collaboration invitation inside TTL and verb=${verb} does not mint one (run provision or renew)`));
      }
    } catch (err) {
      put("invite.collaboration_existing_account", "reused", failedV(`collaboration-invite convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── invite.identity_new_account (per-suite lease — unimplemented live) ─────
  if (!api.identityInvite) {
    unimplemented("invite.identity_new_account");
  } else if (!session) {
    put("invite.identity_new_account", "reused", failedV("blocked: parent.primary session unavailable"));
  } else {
    try {
      if (verb === "provision" || verb === "renew") {
        const minted = await api.identityInvite.create(session, deriveEmail(parentEmail, `new-${now.getTime()}`));
        const preview = await api.identityInvite.preview(minted.token);
        if (preview.ok) {
          const entry: FixtureEntry = {
            alias: "invite.identity_new_account",
            resolvedIds: {},
            expectedState: { lifecycle: "unconsumed", withinTtl: true },
            fingerprints: { MAESTRO_INVITE_TOKEN: fingerprint(minted.token) },
            verification: verified("fresh new-account identity invitation minted; preview answers the identity-invite contract"),
            action: verb === "renew" ? "renewed" : "created",
          };
          entries.set("invite.identity_new_account", entry);
        } else {
          put("invite.identity_new_account", "created", failedV(`minted identity invite does not preview: ${preview.detail}`));
        }
      } else {
        put("invite.identity_new_account", "reused", failedV("per-suite token: only provision/renew mint one — a stored token is never verified as reusable"));
      }
    } catch (err) {
      put("invite.identity_new_account", "reused", failedV(`identity-invite convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── resource.article (read-only content contract) ──────────────────────────
  const resourceSlug = env.MAESTRO_RESOURCE_SLUG ?? DEFAULT_RESOURCE_SLUG;
  if (!api.resources) {
    put("resource.article", "reused", failedV("unimplemented-api: resources capability not wired (expected GET /api/parent/resources)"));
  } else if (!session) {
    put("resource.article", "reused", failedV("blocked: parent.primary session unavailable"));
  } else {
    try {
      const slugs = await api.resources.slugs(session);
      if (slugs.includes(resourceSlug)) {
        put("resource.article", "reused", verified("guide slug resolves through the resource read API"), { slug: resourceSlug }, { hasArticle: true });
      } else {
        put("resource.article", "reused", failedV(`slug "${resourceSlug}" not present in the resource catalog (deploy/content issue — the catalog is code-shipped)`), { slug: resourceSlug });
      }
    } catch (err) {
      put("resource.article", "reused", failedV(`resource read errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── caregiver.primary / therapist.primary (accounts) ───────────────────────
  if (!api.caregiverAccount) {
    unimplemented("caregiver.primary");
  } else {
    try {
      const email = env.MAESTRO_CAREGIVER_EMAIL ?? deriveEmail(parentEmail, "e2e-caregiver");
      const password = env.MAESTRO_CAREGIVER_PASSWORD ?? (parentPassword ? `${parentPassword}Cg5!` : "");
      const res = mutating ? await api.caregiverAccount.ensure(email, password) : { userId: "", created: false };
      const tok = await api.family.tokenSignIn(email, password);
      if (tok.ok) {
        put("caregiver.primary", res.created ? "created" : "reused", verified(`caregiver sign-in ok (${tok.detail})`), res.userId ? { userId: res.userId } : {}, { role: "CAREGIVER" });
      } else {
        put("caregiver.primary", "reused", failedV(`caregiver sign-in failed: ${tok.detail}`));
      }
    } catch (err) {
      put("caregiver.primary", "reused", failedV(`caregiver convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }
  if (!api.therapistAccount) {
    unimplemented("therapist.primary");
  } else {
    try {
      const email = env.MAESTRO_THERAPIST_EMAIL ?? deriveEmail(parentEmail, "e2e-therapist");
      const password = env.MAESTRO_THERAPIST_PASSWORD ?? (parentPassword ? `${parentPassword}Th5!` : "");
      const res = mutating ? await api.therapistAccount.ensure(email, password) : { userId: "", created: false };
      const tok = await api.family.tokenSignIn(email, password);
      if (tok.ok) {
        put("therapist.primary", res.created ? "created" : "reused", verified(`therapist sign-in ok (${tok.detail})`), res.userId ? { userId: res.userId } : {}, { role: "THERAPIST" });
      } else {
        put("therapist.primary", "reused", failedV(`therapist sign-in failed: ${tok.detail}`));
      }
    } catch (err) {
      put("therapist.primary", "reused", failedV(`therapist convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── teacher.primary (self-serve registrable) ───────────────────────────────
  if (!teacherEmail || !teacherPassword) {
    put("teacher.primary", "reused", failedV("teacher credentials unavailable (derive from parent secret or set MAESTRO_TEACHER_EMAIL/PASSWORD)"));
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      if (mutating) {
        const reg = await api.family.register(teacherEmail, teacherPassword, "E2E Teacher", "TEACHER");
        if (reg === "created") action = "created";
      }
      const tok = await api.family.tokenSignIn(teacherEmail, teacherPassword);
      if (tok.ok) {
        put("teacher.primary", action, verified(`teacher sign-in ok (${tok.detail})`), {}, { role: "TEACHER" });
      } else {
        put("teacher.primary", action, failedV(`teacher sign-in failed: ${tok.detail}`));
      }
    } catch (err) {
      put("teacher.primary", "reused", failedV(`teacher convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── caregiver.restricted (policy — depends on a caregiver-role grant) ──────
  const withheldSection = env.MAESTRO_CAREGIVER_UNGRANTED_SECTION ?? "reports";
  const caregiverEntry = entries.get("caregiver.primary");
  if (!api.grants) {
    put("caregiver.restricted", "reused", failedV("unimplemented-api: grants capability not wired (expected family-svc GET /api/access/learner/:learnerId/grants + PATCH /api/access/grants/:id/permissions via the BFF)"));
  } else if (caregiverEntry?.verification.status !== "verified") {
    put(
      "caregiver.restricted",
      "reused",
      failedV(
        "blocked by caregiver.primary: " +
          (caregiverEntry?.verification.status === "failed" ? caregiverEntry.verification.detail : "caregiver account unavailable") +
          " — the restriction PATCH itself is reachable (family-svc PATCH /api/access/grants/:id/permissions)",
      ),
    );
  } else if (!session || !alphaId) {
    put("caregiver.restricted", "reused", failedV("blocked: learner.alpha unresolved"));
  } else {
    try {
      const grants = await api.grants.list(session, alphaId);
      const grant = grants.find((g) => g.relationship === "caregiver" && (g.status ?? "ACTIVE") === "ACTIVE");
      if (!grant) {
        put("caregiver.restricted", "reused", failedV("no active caregiver grant on learner.alpha to restrict"));
      } else if (grant.permissions.includes(withheldSection)) {
        if (verb === "provision" || verb === "reset") {
          await api.grants.patchPermissions(session, grant.id, grant.permissions.filter((p) => p !== withheldSection));
          put("caregiver.restricted", "repaired", verified(`grant now WITHHOLDS section "${withheldSection}"`), { grantId: grant.id, withheldSection }, { sectionWithheld: true });
        } else {
          put("caregiver.restricted", "reused", failedV(`grant still includes section "${withheldSection}" and verb=${verb} does not repair`), { grantId: grant.id });
        }
      } else {
        put("caregiver.restricted", "reused", verified(`grant WITHHOLDS section "${withheldSection}" (policy read)`), { grantId: grant.id, withheldSection }, { sectionWithheld: true });
      }
    } catch (err) {
      put("caregiver.restricted", "reused", failedV(`caregiver-restriction convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── billing.catalog / billing.pro_upgrade_subject ──────────────────────────
  if (!api.billing) {
    put("billing.catalog", "reused", failedV("unimplemented-api: billing capability not wired (expected billing-svc GET /api/billing/plans via the BFF)"));
    put("billing.pro_upgrade_subject", "reused", failedV("unimplemented-api: billing capability not wired (expected GET/PUT /api/billing/learners/:id/subjects)"));
  } else if (!session) {
    put("billing.catalog", "reused", failedV("blocked: parent.primary session unavailable"));
    put("billing.pro_upgrade_subject", "reused", failedV("blocked: parent.primary session unavailable"));
  } else {
    try {
      const ids = await api.billing.planIds(session);
      const missing = PLAN_IDS.filter((p) => !ids.includes(p));
      if (missing.length === 0) {
        put("billing.catalog", "reused", verified("plan catalog returns free/pro/premium (identity by id, not copy)"), {}, { planIds: PLAN_IDS.join(",") });
      } else {
        put("billing.catalog", "reused", failedV(`plan catalog missing ids: ${missing.join(", ")}`), {}, { planIds: ids.join(",") });
      }
    } catch (err) {
      put("billing.catalog", "reused", failedV(`plan catalog read errored: ${err instanceof Error ? err.message : String(err)}`));
    }
    if (!alphaId) {
      put("billing.pro_upgrade_subject", "reused", failedV("blocked: learner.alpha unresolved"));
    } else {
      try {
        let sub = await api.billing.subjects(session, alphaId);
        const preferred = env.MAESTRO_PRO_SUBJECT;
        let action: FixtureEntry["action"] = "reused";
        const eligibleUnselected = () => sub.selectable.filter((s) => !sub.selected.includes(s));
        if (preferred && sub.selected.includes(preferred) && (verb === "provision" || verb === "reset")) {
          await api.billing.putSubjects(session, alphaId, sub.selected.filter((s) => s !== preferred));
          sub = await api.billing.subjects(session, alphaId);
          action = "reset";
        }
        const candidates = eligibleUnselected();
        const target = preferred && candidates.includes(preferred) ? preferred : candidates[0];
        if (target) {
          put("billing.pro_upgrade_subject", action, verified(`subject "${target}" reads eligible and unselected`), { subject: target }, { eligible: true, selected: false });
        } else {
          put("billing.pro_upgrade_subject", action, failedV("no eligible unselected Pro subject remains (all selected or none selectable)"), {}, { selectableCount: sub.selectable.length, selectedCount: sub.selected.length });
        }
      } catch (err) {
        put("billing.pro_upgrade_subject", "reused", failedV(`pro-subject convergence errored: ${err instanceof Error ? err.message : String(err)}`));
      }
    }
  }

  // ── generic fingerprints: env secrets per alias bridge ─────────────────────
  for (const entry of entries.values()) {
    for (const bridge of ALIAS_ENV_BRIDGE[entry.alias] ?? []) {
      if (!bridge.secret) continue;
      const value = env[bridge.env];
      if (value) entry.fingerprints[bridge.env] = fingerprint(value);
    }
  }

  // ── manifest assembly ──────────────────────────────────────────────────────
  const ordered: FixtureEntry[] = [];
  for (const alias of FIXTURE_ALIASES) {
    const e = entries.get(alias);
    if (e) ordered.push(e);
    else ordered.push({ alias, resolvedIds: {}, expectedState: {}, fingerprints: {}, verification: failedV("controller produced no result for this alias (internal gap — treat as failed, never unverified)"), action: "reused" });
  }

  const cleanupStatus: JourneyFixtureManifest["cleanup"] =
    verb === "provision"
      ? { status: "pending", detail: "lease active — run cleanup after the consuming suite" }
      : verb === "verify"
        ? { status: "not-required", detail: "read-only verification" }
        : verb === "reset"
          ? { status: "reset", detail: "mutated content state re-armed where a reset API exists" }
          : verb === "renew"
            ? { status: "renewed", detail: "per-suite tokens re-leased; lease expiry extended" }
            : { status: "complete", detail: "lease released; per-run artifacts removed; durable family accounts preserved" };

  const manifest: JourneyFixtureManifest = {
    schemaVersion: FIXTURE_SCHEMA_VERSION,
    fixtureRevision: revision,
    environment,
    lease,
    owner,
    generatedAt: nowIso,
    entries: ordered,
    cleanup: cleanupStatus,
  };

  assertValidManifest(manifest);

  // SECRET SELF-CHECK: refuse to hand back a manifest that embeds any secret
  // env value. This runs on the exact serialization the CLI would write.
  const serializedManifest = JSON.stringify(manifest, null, 2);
  const leaks = scanForSecretLeaks(serializedManifest, env);
  if (leaks.length > 0) {
    throw new Error(
      `SECRET LEAK REFUSAL: serialized manifest contains the value of secret env var(s) [${leaks.join(", ")}] — refusing to emit it`,
    );
  }

  const failures = ordered
    .filter((e) => e.verification.status === "failed")
    .map((e) => ({ alias: e.alias, detail: (e.verification as { detail: string }).detail }));
  const scope = BLOCKING_SCOPE[verb];
  const blockingFailures = scope === "all" ? failures : failures.filter((f) => scope.includes(f.alias));

  const audit: AuditEvent = {
    timestamp: nowIso,
    verb,
    base: opts.base,
    namespace: opts.namespace,
    platform: opts.platform,
    revision,
    owner,
    aliasesTouched: ordered.filter((e) => e.action !== "reused").map((e) => e.alias),
    verified: ordered.filter((e) => e.verification.status === "verified").length,
    failed: failures.length,
    outcome: blockingFailures.length === 0 ? "converged" : "failed",
  };

  // Best-effort staging audit POST (session-scoped web /api/audit); the local
  // audit log + workflow summary remain the canonical audit record.
  if (api.audit && session) {
    try {
      await api.audit.post(session, {
        action: `e2e_fixture_${verb}`,
        resource: `fixture-lease/${opts.namespace}`,
        subjectId: alphaId || session.userId,
      });
    } catch {
      /* the local audit log is the record when the staging POST is unavailable */
    }
  }

  return { manifest, serializedManifest, failures, blockingFailures, audit };
}
