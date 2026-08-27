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
 * staging calls, the unit tests wire an in-memory fake. The staging fixture
 * routes (`/api/__test__/*`, header-authenticated with FIXTURE_AUTH_TOKEN)
 * arrive as the `fixtures` capability group; when the CLI cannot wire it the
 * affected aliases fail honestly with one of two machine-readable classes:
 *
 *   - `fixture-auth:`      FIXTURE_AUTH_TOKEN was not provided to the run, or
 *   - `staging-test-mode:` the service answered 404 — its *_TEST_MODE flag /
 *                          FIXTURE_AUTH_TOKEN are not enabled in
 *                          infra/helm/aivo-service/values-staging.yaml.
 *
 * Capability groups with NO trusted staging route (none remain today beyond
 * profile completion) keep the older `unimplemented-api:` prefix.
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
  /** Roster routes split the stored name ("E2E Alpha" → firstName "E2E", lastName "Alpha"). */
  lastName?: string;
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
  /** learner_access_grants.status — live vocabulary: ACCEPTED (never "ACTIVE"). */
  status?: string;
  /** The authorized user (grant holder), when the wire carries it. */
  userId?: string;
}

/** One subject option as the ordinary billing subjects API serves it. */
export interface SubjectOption {
  id: string;
  name: string;
}

/**
 * The ordinary billing subjects read, in the API's real shape: planId plus
 * {id,name} option lists (the mobile flow taps subjects by display NAME;
 * the write API takes ids — carrying both ends the name/id drift).
 */
export interface SubjectsRead {
  planId: string;
  selectable: SubjectOption[];
  selected: SubjectOption[];
}

/**
 * Capability groups. A group the live CLI cannot honestly wire is ABSENT —
 * core then emits the honest machine-readable failure for the aliases that
 * need it (`fixture-auth:` when FIXTURE_AUTH_TOKEN was not provided;
 * `staging-test-mode:` when a wired route answers 404 because the service's
 * *_TEST_MODE flag is off). The unit tests inject fakes for present, absent,
 * and dark-route groups to prove all three behaviors.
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
    /**
     * POST /api/bff/family/api/access/learner/:learnerId/invite/caregiver —
     * the REAL parent product route (parent session, not a __test__ route).
     * The raw invitation token is returned ONLY in this 201 response; it
     * leaves the controller solely as a fingerprint (manifest) or through
     * --secrets-out (leased, 0600 env file).
     */
    createCaregiverInvite(
      session: Session,
      learnerId: string,
      email: string,
    ): Promise<{ id: string; publicRef: string; token: string; expiresAt: string }>;
    /**
     * POST /api/auth/token (native transport) — like tokenSignIn, but returns
     * a USABLE Bearer session so the controller can drive invitee-side
     * PRODUCT routes (invitation acceptance, caseload reads) as the caregiver
     * or therapist account itself.
     */
    tokenSession(email: string, password: string): Promise<Session>;
    /**
     * POST /api/bff/family/api/access/invitations/:id/accept — the REAL
     * acceptance route, called AS THE INVITEE (caregiver session). Creates
     * the ACCEPTED learner_access_grants row with the invitation's seeded
     * permission set — the controller NEVER inserts a grant directly.
     */
    acceptAccessInvitation(
      session: Session,
      invitationId: string,
      token: string,
    ): Promise<{ grantId: string; status: string }>;
    /**
     * POST /api/bff/family/api/learners/:learnerId/team/therapists/invite —
     * the REAL parent product route. Auto-accepts (status ACCEPTED) when the
     * invitee account already exists; idempotent for an existing active link;
     * SEAT-GATED by the learner's plan (Free has zero therapist seats — the
     * canonical Pro entitlement must converge first).
     */
    inviteTherapistToTeam(
      session: Session,
      learnerId: string,
      email: string,
    ): Promise<{ id?: string; status: string; idempotent?: boolean }>;
    /**
     * GET /api/bff/family/api/family/therapist/caseload — the REAL caseload
     * read the mobile therapist surfaces use, called AS THE THERAPIST. The
     * relationship is verified through this ordinary read, never inferred
     * from the invite response alone.
     */
    therapistCaseload(session: Session): Promise<Array<{ id: string }>>;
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
    /** GET /api/access/learner/:learnerId/invitations — pending-invite housekeeping reads. */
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
    /**
     * GET /api/billing/learners/:id/subjects — the ordinary read the app
     * uses (billing-svc via the BFF, web-local fallback). Returns the REAL
     * wire shape: planId + {id,name} eligible/selected lists.
     */
    subjects(session: Session, learnerId: string): Promise<SubjectsRead>;
    /** PUT /api/billing/learners/:id/subjects — subject IDS; deselect for reset re-arm. */
    putSubjects(session: Session, learnerId: string, subjectIds: string[]): Promise<void>;
  };
  resources?: {
    /** GET /api/parent/resources — canonical guide slugs present for this deploy. */
    slugs(session: Session): Promise<string[]>;
  };
  audit?: {
    /** Best-effort POST /api/audit — staging audit ingestion (session-scoped). */
    post(session: Session, event: { action: string; resource: string; subjectId: string }): Promise<boolean>;
  };
  // ── Staging fixture-control routes (/api/__test__/* via the BFF) ──────────
  /**
   * The staging fixture capability group. Every op maps 1:1 onto a service
   * fixture route reached through the staging BFF
   * (`{base}/api/bff/{identity|family|tutor|learning}/api/__test__/...`) and
   * MUST send `x-fixture-auth: $FIXTURE_AUTH_TOKEN` — the routes answer 404
   * when the service's *_TEST_MODE flag is off or the header is wrong (the
   * live wiring surfaces that as FixtureRouteDarkError so the affected alias
   * fails with the `staging-test-mode:` class). The live CLI wires this group
   * ONLY when FIXTURE_AUTH_TOKEN is present in the env; absent, the dependent
   * aliases fail with the `fixture-auth:` class instead of a silent pass.
   */
  fixtures?: {
    /** identity-svc POST /api/__test__/mint-invite {email, ttlMinutes?} → 201; raw token ONLY in this response. */
    mintInvite(email: string, ttlMinutes: number): Promise<{ token: string; publicRef?: string; expiresAt: string; kind: "identity" }>;
    /** REAL product preview route — identity-svc GET /api/auth/invite/:token via the BFF proxy (no fixture header) — verifies the mint. */
    previewInvite(token: string): Promise<{ ok: boolean; detail: string }>;
    /** identity-svc POST /api/__test__/seed-account → 200/201 {userId, created}; 409 on role mismatch (thrown). */
    seedAccount(input: { email: string; password: string; role: "CAREGIVER" | "THERAPIST"; name?: string }): Promise<{ userId: string; created: boolean }>;
    /** family-svc POST /api/__test__/quiz-fixture → published+linked quiz for the learner, submissions cleared. */
    quizFixture(input: { teacherEmail: string; learnerId: string; title?: string }): Promise<{ quizId: string; linked: boolean; published: boolean; questionCount: number; submissionsCleared: boolean }>;
    /** tutor-svc POST /api/__test__/homework-assignment → 201 READY assignment with adapted problems. */
    homeworkAssignment(input: { learnerId: string; subject?: string; problems?: string[]; replaceExisting?: boolean }): Promise<{ assignmentId: string; status: "READY"; problemCount: number }>;
    /** learning-svc POST /api/__test__/lesson-session → 201 CONTENT_READY (not-started) session for the learner. */
    lessonSession(input: { learnerId: string; subject?: string; tutorSku?: string; tenantId?: string }): Promise<{ sessionId: string; status: "CONTENT_READY" }>;
    /** learning-svc POST /api/__test__/brain-state → 200 reused / 201 appended APPROVED brain_states row (lesson-shell gate). */
    brainState(input: { learnerId: string; tenantId?: string }): Promise<{ brainStateId: string; approvalStatus: string; reused: boolean }>;
    /**
     * web POST /api/__test__/learner-readiness — establishes (direction
     * "ready") or removes (direction "setup_needed") the GENUINE
     * setup-completion evidence resolveSetupState() reads (submitted parent
     * assessment + baseline row). The response's `status` is RE-DERIVED
     * server-side; the controller additionally re-reads the ordinary roster
     * before trusting it. Never a status override.
     */
    learnerReadiness(input: { learnerId: string; direction: "ready" | "setup_needed" }): Promise<{ status: string; assessed: boolean; baselined: boolean }>;
    /**
     * family-svc POST /api/__test__/pro-entitlement — CANONICAL live plan
     * assignment (billing-svc subjects + collaboration seats read it).
     * Non-chargeable by construction: no subscription/gateway reference.
     */
    proEntitlement(input: { learnerId: string; planId?: "pro" | "premium" }): Promise<{ planId: string | null; status: string | null }>;
    /**
     * web POST /api/__test__/pro-entitlement — the WEB-LOCAL twin of the
     * canonical assignment (the web subjects fallback route's 409 gate reads
     * it). The controller converges BOTH stores.
     */
    proEntitlementLocal(input: { learnerId: string; planId?: "pro" | "premium" }): Promise<{ planId: string; status: string | null }>;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Honest-failure classes for a dark fixture path (machine-readable prefixes)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Emitted (per dependent alias) when the run has no FIXTURE_AUTH_TOKEN, so the
 * staging fixture routes cannot be called at all. Machine-readable prefix
 * `fixture-auth:` — asserted by the unit tests and printed verbatim in
 * manifests/summaries. Never a silent pass.
 */
export const FIXTURE_AUTH_MISSING_DETAIL =
  "fixture-auth: FIXTURE_AUTH_TOKEN not provided — staging fixture routes stay dark without it " +
  "(scripts/ops/staging-fixture-controller.md)";

/** Surfaces that expose /api/__test__ fixture routes, → their test-mode flag. */
export const FIXTURE_SERVICES = {
  "identity-svc": "IDENTITY_TEST_MODE",
  "family-svc": "FAMILY_TEST_MODE",
  "tutor-svc": "TUTOR_TEST_MODE",
  "learning-svc": "LEARNING_TEST_MODE",
  // The web app itself (learner-readiness + the web-local pro-entitlement
  // twin). Reached DIRECTLY at {base}/api/__test__/* — the web app IS the
  // BFF, there is no proxy hop — and flag-gated by the kustomize overlay,
  // not the Helm chart.
  web: "WEB_TEST_MODE",
} as const;
export type FixtureService = keyof typeof FIXTURE_SERVICES;

/**
 * Detail for the second failure class: the token was provided but the service
 * answered 404 — its /api/__test__ routes are not enabled on this deployment.
 * Machine-readable prefix `staging-test-mode:`.
 */
export function stagingTestModeDetail(svc: FixtureService): string {
  const where =
    svc === "web"
      ? "infra/k8s/web/overlays/staging (aivo-web-flags: WEB_TEST_MODE=1 + AIVO_DEPLOY_ENV=staging)"
      : "infra/helm/aivo-service/values-staging.yaml";
  return (
    `staging-test-mode: ${svc} is not exposing /api/__test__ fixture routes — ` +
    `enable ${FIXTURE_SERVICES[svc]}=1 and FIXTURE_AUTH_TOKEN in ${where}`
  );
}

/**
 * Thrown by the live fixtures wiring when a /api/__test__ route answers 404
 * (test mode off or wrong shared secret). The per-alias catch blocks surface
 * `message` verbatim as the alias's failure detail.
 */
export class FixtureRouteDarkError extends Error {
  readonly svc: FixtureService;
  constructor(svc: FixtureService) {
    super(stagingTestModeDetail(svc));
    this.name = "FixtureRouteDarkError";
    this.svc = svc;
  }
}

function isRouteDark(err: unknown): err is FixtureRouteDarkError {
  return err instanceof FixtureRouteDarkError || (err instanceof Error && err.name === "FixtureRouteDarkError");
}

// ─────────────────────────────────────────────────────────────────────────────
// Controller options / result
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `converge` (mobile E2E red-team delta, gap C) is the full-convergence verb
 * non-PR CI lanes run: provision semantics (create missing durable accounts/
 * learners/PIN) + reset semantics (deterministically re-arm mutated content —
 * quiz submissions cleared, homework replaced, fresh not-started lesson run)
 * + fresh per-suite invite leases, with every alias verified in the SAME
 * pass. `renew` stays invitation-lease-only and is never a provisioning verb.
 */
export type Verb = "provision" | "verify" | "reset" | "renew" | "cleanup" | "converge";
export const VERBS: readonly Verb[] = ["provision", "verify", "reset", "renew", "cleanup", "converge"];

export interface ControllerOptions {
  verb: Verb;
  base: string;
  namespace: string;
  platform: "android" | "ios" | "web" | "shared";
  revision?: string;
  requiredStateText: string;
  /** Secret + config env (process.env in the CLI; a planted record in tests). */
  env: Record<string, string | undefined>;
  /**
   * Restrict the verb to these aliases (--only). Unselected aliases are
   * excluded — reported `unverified` with an explicit reason, never mutated,
   * never blocking. Unknown names throw before any API call (the CLI turns
   * that into exit 2 with the valid list).
   */
  only?: readonly FixtureAlias[];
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
  /**
   * Raw per-suite tokens leased THIS run, keyed by the env names
   * ALIAS_ENV_BRIDGE assigns to the invite aliases (source of truth). These
   * NEVER appear in the manifest, stdout, or logs — the CLI writes them only
   * to the 0600 file named by --secrets-out.
   */
  leasedSecrets: Record<string, string>;
  audit: AuditEvent;
}

// First run on real devices (#182) proved the app greets and labels learners
// by the roster wire's SPLIT firstName only — "E2E Alpha" rendered "Hi E2E!",
// failing every `Hi <name>!` assertion, and the old canon gave alpha AND beta
// the SAME first token so the multichild identity canary could never
// distinguish them. The distinguishing token now comes FIRST; "E2E" survives
// as the lastName for grep-ability and roster hygiene.
const ALIAS_NAMES = {
  alpha: "Alpha E2E",
  beta: "Beta E2E",
  setup: "Setup E2E",
  foreign: "Foreign E2E",
} as const;

/** What tiles/greetings actually render (and device flows must assert). */
const tileFirstName = (name: string): string => name.split(/\s+/)[0] ?? "";

const GRADE_BANDS = { alpha: "g35", beta: "k2", setup: "k2" } as const;

/** Compose the stored name back from the split roster wire (firstName "E2E" + lastName "Alpha"). */
const rosterDisplayName = (l: { firstName?: string; lastName?: string }): string =>
  [l.firstName, l.lastName].filter(Boolean).join(" ").trim();

/**
 * Section nav label → the catalogue permission key the mobile ScopeGate
 * actually gates that section on (packages/security/src/learner-permissions.ts;
 * apps/mobile screens pair each section with exactly one
 * `caregiver.<section>.view` key). The controller previously compared the raw
 * label against the permission array — which can never match catalogue keys,
 * so a fully-granted grant read as "withheld" (a false pass).
 */
export function caregiverSectionPermissionKey(sectionLabel: string): string {
  return `caregiver.${sectionLabel.trim().toLowerCase()}.view`;
}

/** The one grant scope the caregiver home cannot render without. */
const CAREGIVER_BASELINE_PERMISSION = "caregiver.dashboard.view";
const PLAN_IDS = ["free", "pro", "premium"] as const;
const DEFAULT_RESOURCE_SLUG = "building-reading-stamina-at-home";

/** Aliases whose failure fails the given verb (others are reported, not blocking). */
const BLOCKING_SCOPE: Record<Verb, "all" | readonly FixtureAlias[]> = {
  provision: "all",
  verify: "all",
  reset: ["quiz.assigned_unsubmitted", "homework.ready", "lesson_run.beta_not_started", "billing.pro_upgrade_subject"],
  renew: ["invite.identity_new_account", "invite.collaboration_existing_account"],
  cleanup: [],
  // Full convergence: every selected alias must come out verified — a failed
  // or unresolved selected alias blocks device execution (delta gap C).
  converge: "all",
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
  // Account/learner creation happens only on the provisioning verbs — renew
  // is invitation-lease-only by contract and never creates durable state.
  const mutating = verb === "provision" || verb === "converge";

  // --only: validate against the contract BEFORE any API call.
  if (opts.only) {
    const unknown = opts.only.filter((a) => !(FIXTURE_ALIASES as readonly string[]).includes(a));
    if (unknown.length > 0) {
      throw new Error(
        `--only names unknown alias(es): ${unknown.join(", ")} — valid aliases: ${FIXTURE_ALIASES.join(", ")}`,
      );
    }
  }
  const only = opts.only && opts.only.length > 0 ? new Set<FixtureAlias>(opts.only) : null;
  /** Is this alias selected for convergence on this run? */
  const sel = (alias: FixtureAlias): boolean => !only || only.has(alias);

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

  // Raw per-suite tokens leased THIS run — env-name keyed per ALIAS_ENV_BRIDGE
  // (the bridge is the source of truth for which env name each alias fills).
  // Never serialized into the manifest; only --secrets-out receives them.
  const leasedSecrets: Record<string, string> = {};
  const leaseSecret = (alias: FixtureAlias, token: string) => {
    for (const bridge of ALIAS_ENV_BRIDGE[alias] ?? []) {
      if (bridge.secret) leasedSecrets[bridge.env] = token;
    }
  };

  // Honest failure when the fixtures capability group is absent: the env token
  // is the reason live (the CLI wires the group whenever the token is set).
  const fixturesAbsentDetail = env.FIXTURE_AUTH_TOKEN
    ? "fixture-auth: FIXTURE_AUTH_TOKEN is set but this entrypoint did not wire ControllerApi.fixtures — " +
      "the live CLI wires the staging fixture routes whenever the token is present (scripts/ops/staging-fixture-controller.md)"
    : FIXTURE_AUTH_MISSING_DETAIL;
  const fixturesDark = (alias: FixtureAlias) => {
    put(alias, "reused", failedV(fixturesAbsentDetail));
  };
  /** A 404 from a /api/__test__ route surfaces verbatim as `staging-test-mode:`; anything else gets the fallback. */
  const darkOr = (err: unknown, fallback: string): string =>
    isRouteDark(err) ? err.message : `${fallback}: ${err instanceof Error ? err.message : String(err)}`;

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
      if (mutating && sel("parent.primary")) {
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

  let setupIncompleteId = "";
  if (session) {
    // learners alpha + beta (+ the deliberately pre-Setup third learner):
    // reuse canonical, create only when absent (provision/converge). READINESS
    // is converged through the triple-gated staging fixture route and then
    // RE-READ through the ordinary roster API — the controller never trusts a
    // hardcoded boolean and never overrides a status field (final delta gap A).
    try {
      let roster = await api.family.listLearners(session);
      const canonical = await api.family.canonicalLearnerIds(session);
      // The roster splits stored names (firstName "E2E", lastName "Alpha"), so
      // a bare firstName comparison against "E2E Alpha" NEVER matched — every
      // converge minted a fresh pair (21 orphans on the fixture parent) and
      // renew, which cannot create, could never resolve alpha for the
      // collaboration lease (run #181: "blocked: learner.alpha unresolved").
      const findCanonical = (list: LearnerRecord[], name: string): LearnerRecord | undefined =>
        list.find((l) => (l.firstName === name || rosterDisplayName(l) === name) && canonical.has(l.id));

      for (const which of ["alpha", "beta", "setup"] as const) {
        const alias: FixtureAlias =
          which === "alpha" ? "learner.alpha" : which === "beta" ? "learner.beta" : "learner.setup_incomplete";
        const name = ALIAS_NAMES[which];
        const band = GRADE_BANDS[which];
        // Ready-state learners must be genuinely past Setup; the setup alias
        // must stay genuinely pre-Setup — never the same learner as both.
        const wantReady = which !== "setup";
        let learner = findCanonical(roster, name);
        let action: FixtureEntry["action"] = "reused";
        if (!learner && mutating && sel(alias)) {
          learner = await api.family.createLearner(session, { firstName: name, gradeBand: band });
          const after = await api.family.canonicalLearnerIds(session);
          if (!after.has(learner.id)) {
            put(alias, "created", failedV(`learner ${learner.id} created but NOT visible to family-svc (web-local fallback) — fix IDENTITY_SVC_URL on the web deployment`));
            continue;
          }
          canonical.add(learner.id);
          action = "created";
          log(`[${alias}] created canonical learner ${learner.id} (${band})`);
        }
        if (!learner) {
          put(alias, "reused", failedV(`no canonical learner named "${name}" exists and verb=${verb} does not create (run provision)`));
          continue;
        }
        if (which === "alpha") alphaId = learner.id;
        else if (which === "beta") betaId = learner.id;
        else setupIncompleteId = learner.id;

        // Current readiness ALWAYS comes from a roster RE-READ after any
        // mutation — the live createLearner honestly reports a fresh learner
        // as setup-incomplete, and the adapter derives setupComplete from the
        // roster's status field, never from a fixture assertion.
        let observed = action === "created" ? undefined : findCanonical(roster, name);
        if (!observed) {
          roster = await api.family.listLearners(session);
          observed = roster.find((l) => l.id === learner.id);
        }
        let setup = observed?.setupComplete === true;

        if (setup !== wantReady && mutating && sel(alias)) {
          // Converge the evidence rows through the trusted fixture route,
          // then re-read the ordinary roster and judge from THAT alone.
          if (!api.fixtures?.learnerReadiness) {
            put(
              alias,
              action,
              failedV(
                api.fixtures
                  ? "learner readiness fixture op not wired (expected web POST /api/__test__/learner-readiness) — update the live CLI"
                  : fixturesAbsentDetail,
              ),
              { learnerId: learner.id },
            );
            continue;
          }
          try {
            const direction = wantReady ? ("ready" as const) : ("setup_needed" as const);
            const converged = await api.fixtures.learnerReadiness({ learnerId: learner.id, direction });
            roster = await api.family.listLearners(session);
            const reread = roster.find((l) => l.id === learner.id);
            setup = reread?.setupComplete === true;
            if (action === "reused") action = "repaired";
            log(`[${alias}] readiness converged (${direction}) — route derived status=${converged.status}; roster re-read setupComplete=${setup}`);
          } catch (err) {
            put(alias, action, failedV(darkOr(err, "learner-readiness convergence errored")), { learnerId: learner.id });
            continue;
          }
        }

        const expected: Record<string, string | number | boolean> = {
          gradeBand: learner.gradeBand ?? band,
          setupComplete: setup,
          dobSemantics: "explicit-unknown-age", // POST /api/parent/learners carries no DOB; contract allows explicit unknown-age
        };
        if (setup === wantReady) {
          put(
            alias,
            action,
            verified(
              wantReady
                ? `canonical learner under parent.primary; grade band ${expected.gradeBand}; setup complete (roster re-read)`
                : `canonical learner under parent.primary; DELIBERATELY pre-Setup (roster re-read reports setup_needed)`,
            ),
            { learnerId: learner.id },
            expected,
          );
        } else if (wantReady) {
          put(
            alias,
            action,
            failedV(
              mutating && sel(alias)
                ? "learner readiness fixture ran but the ordinary roster still reports setup_needed — the evidence rows (learner_assessments/learner_baselines) did not converge; inspect the web deployment"
                : `setup incomplete (submitted parent assessment + baseline evidence missing) and verb=${verb} does not converge readiness (run provision or converge)`,
            ),
            { learnerId: learner.id },
            expected,
          );
        } else {
          put(
            alias,
            action,
            failedV(
              mutating && sel(alias)
                ? "setup-incomplete learner still reads setup complete after evidence removal — an active IEP or foreign evidence row keeps it active; inspect the web store"
                : `learner drifted to setup-complete and verb=${verb} does not repair (run provision or converge)`,
            ),
            { learnerId: learner.id },
            expected,
          );
        }
      }
      if (alphaId && betaId && alphaId === betaId) {
        put("learner.beta", "reused", failedV("learner.beta resolved to the SAME id as learner.alpha — distinctness violated"));
      }
      if (setupIncompleteId && (setupIncompleteId === alphaId || setupIncompleteId === betaId)) {
        put(
          "learner.setup_incomplete",
          "reused",
          failedV("learner.setup_incomplete resolved to the SAME learner as a ready-state alias — a learner must never be both setup-incomplete and ready (final delta gap A)"),
        );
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
      if (!entries.has("learner.setup_incomplete")) put("learner.setup_incomplete", "reused", failedV(detail));
    }
  } else {
    const dep = "blocked: parent.primary session unavailable";
    if (!entries.has("learner.alpha")) put("learner.alpha", "reused", failedV(dep));
    if (!entries.has("learner.beta")) put("learner.beta", "reused", failedV(dep));
    if (!entries.has("learner.setup_incomplete")) put("learner.setup_incomplete", "reused", failedV(dep));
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
      // Write on EVERY converge, not only when no PIN exists at all. `configured`
      // is a PRESENCE read (200 vs 409 PIN_REQUIRED) and cannot see WHICH pin is
      // stored, so a learner whose PIN had drifted from MAESTRO_LEARNER_PIN
      // converged to "verified" while every real sign-in 401'd — and convergence
      // could never heal it, because the one branch that writes the secret was
      // gated on the PIN being absent. mobile-e2e run #222 died on exactly that:
      // "learner PIN mints a session — HTTP 401 — server said: Invalid PIN",
      // with this fixture reported healthy. The guardian route upserts the
      // credential and resets the lockout counters, so the write is idempotent
      // and spends none of identity-svc's brute-force budget.
      if (mutating && pin && sel("learner.pin")) {
        const existed = configured;
        await api.pin.set(session, alphaId, pin);
        configured = await api.pin.configured(session, alphaId);
        action = existed ? "repaired" : "created";
        log(
          `[learner.pin] ${existed ? "reset to the configured PIN" : "provisioned"} via guardian PIN route (no sign-in attempted)`,
        );
      }
      if (configured) {
        put(
          "learner.pin",
          action,
          verified(
            action === "reused"
              ? "PIN configured — confirmed by the learner-profiles config read (presence only: this run did not write, so the stored VALUE is unverified)"
              : "PIN set to the configured secret this run, presence confirmed by the learner-profiles config read (no sign-in attempt)",
          ),
          { learnerId: alphaId },
          { pinConfigured: true },
        );
      } else {
        put(
          "learner.pin",
          "reused",
          failedV(pin ? "PIN not configured after convergence — guardian PIN route did not persist" : "PIN not configured and PIN secret not provided (MAESTRO_LEARNER_PIN, or legacy MAESTRO_LEARNER_PIN_D1..D4)"),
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
      if (mutating && sel("learner.foreign")) {
        const reg = await api.family.register(foreignEmail, foreignPassword, "E2E Foreign", "PARENT");
        if (reg === "created") action = "created";
      }
      const fs = await api.family.login(foreignEmail, foreignPassword);
      const froster = await api.family.listLearners(fs);
      const fcanon = await api.family.canonicalLearnerIds(fs);
      // Same split-roster-name reality as the primary family: "Foreign E2E"
      // reads back as firstName "Foreign" — match the composed name, or
      // every converge mints another orphan foreign learner.
      let flearner = froster.find(
        (l) => (l.firstName === ALIAS_NAMES.foreign || rosterDisplayName(l) === ALIAS_NAMES.foreign) && fcanon.has(l.id),
      );
      if (!flearner && mutating && sel("learner.foreign")) {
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

  // ── content aliases converged via the staging fixture routes ───────────────
  // The /api/__test__ routes are converge-to-state WRITES (no read companion),
  // so provision/reset call them and other verbs report honestly that they do
  // not converge content fixtures — never a silent pass, never a fake read.
  const contentConvergeVerb = verb === "provision" || verb === "reset" || verb === "converge";
  // converge re-arms deterministically like reset (replace-existing semantics),
  // so its content entries read honestly as "reset", not "created".
  const contentAction: FixtureEntry["action"] =
    verb === "reset" || verb === "converge" ? "reset" : "created";

  // quiz.assigned_unsubmitted — family-svc POST /api/__test__/quiz-fixture
  if (!api.fixtures) {
    fixturesDark("quiz.assigned_unsubmitted");
  } else if (!sel("quiz.assigned_unsubmitted")) {
    /* excluded by --only — filled in by the exclusion pass below */
  } else if (!session || !alphaId) {
    put("quiz.assigned_unsubmitted", "reused", failedV("blocked: learner.alpha unresolved"));
  } else if (!teacherEmail) {
    put("quiz.assigned_unsubmitted", "reused", failedV("blocked: teacher email unavailable (MAESTRO_TEACHER_EMAIL or parent-derived) — the quiz fixture links a teacher"));
  } else if (!contentConvergeVerb) {
    put("quiz.assigned_unsubmitted", "reused", failedV(`fixture route POST /api/__test__/quiz-fixture is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else {
    try {
      const q = await api.fixtures.quizFixture({ teacherEmail, learnerId: alphaId });
      if (q.published && q.linked && q.questionCount >= 1) {
        put(
          "quiz.assigned_unsubmitted",
          contentAction,
          verified(`quiz fixture converged: published, teacher-linked, ${q.questionCount} question(s), submissions cleared`),
          { quizId: q.quizId },
          { published: true, assigned: true, submitted: false, questionCount: q.questionCount },
        );
      } else {
        put("quiz.assigned_unsubmitted", "reused", failedV(`quiz fixture route answered but did not converge (published=${q.published} linked=${q.linked} questions=${q.questionCount})`), { quizId: q.quizId });
      }
    } catch (err) {
      put("quiz.assigned_unsubmitted", "reused", failedV(darkOr(err, "quiz fixture convergence errored")));
    }
  }

  // homework.ready — tutor-svc POST /api/__test__/homework-assignment
  if (!api.fixtures) {
    fixturesDark("homework.ready");
  } else if (!sel("homework.ready")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("homework.ready", "reused", failedV("blocked: learner.alpha unresolved"));
  } else if (!contentConvergeVerb) {
    put("homework.ready", "reused", failedV(`fixture route POST /api/__test__/homework-assignment is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else {
    try {
      const hw = await api.fixtures.homeworkAssignment({ learnerId: alphaId, ...(verb === "reset" || verb === "converge" ? { replaceExisting: true } : {}) });
      if (hw.status === "READY" && hw.problemCount >= 1) {
        put("homework.ready", contentAction, verified(`assignment READY with ${hw.problemCount} adapted problem(s)`), { assignmentId: hw.assignmentId }, { ready: true, problemCount: hw.problemCount });
      } else {
        put("homework.ready", "reused", failedV(`homework fixture route answered but did not converge (status=${hw.status} problems=${hw.problemCount})`), { assignmentId: hw.assignmentId });
      }
    } catch (err) {
      put("homework.ready", "reused", failedV(darkOr(err, "homework fixture convergence errored")));
    }
  }

  // lesson_run.beta_not_started — learning-svc POST /api/__test__/lesson-session
  if (!api.fixtures) {
    fixturesDark("lesson_run.beta_not_started");
  } else if (!sel("lesson_run.beta_not_started")) {
    /* excluded by --only */
  } else if (!session || !betaId) {
    put("lesson_run.beta_not_started", "reused", failedV("blocked: learner.beta unresolved"));
  } else if (!contentConvergeVerb) {
    put("lesson_run.beta_not_started", "reused", failedV(`fixture route POST /api/__test__/lesson-session is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else {
    try {
      // Pass the parent's tenant explicitly: a FRESHLY created learner.beta
      // has no prior lesson session for learning-svc to infer a tenant from,
      // and the route answers 422 "tenantId unresolvable" without it — the
      // exact empty-staging shape converge exists to close.
      const run = await api.fixtures.lessonSession({ learnerId: betaId, ...(session.tenantId ? { tenantId: session.tenantId } : {}) });
      if (run.status === "CONTENT_READY") {
        put("lesson_run.beta_not_started", contentAction, verified("CONTENT_READY (not-started) lesson session addressed to learner.beta"), { sessionId: run.sessionId, learnerId: betaId }, { state: "not-started", status: "CONTENT_READY" });
      } else {
        put("lesson_run.beta_not_started", "reused", failedV(`lesson-session fixture answered status=${run.status}, expected CONTENT_READY`), { sessionId: run.sessionId });
      }
    } catch (err) {
      put("lesson_run.beta_not_started", "reused", failedV(darkOr(err, "lesson-session fixture convergence errored")));
    }
  }

  // brain.approved — learning-svc POST /api/__test__/brain-state for BOTH
  // ready learners: the lesson-shell prepare gate refuses missing_brain, and
  // run 237 proved every fixture learner had zero brain_states rows.
  if (!api.fixtures) {
    fixturesDark("brain.approved");
  } else if (!sel("brain.approved")) {
    /* excluded by --only */
  } else if (!session || !alphaId || !betaId) {
    put("brain.approved", "reused", failedV("blocked: learner.alpha/learner.beta unresolved"));
  } else if (!contentConvergeVerb) {
    put("brain.approved", "reused", failedV(`fixture route POST /api/__test__/brain-state is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else {
    try {
      const results = [] as Array<{ learnerId: string; approvalStatus: string; reused: boolean }>;
      for (const learnerId of [alphaId, betaId]) {
        const r = await api.fixtures.brainState({ learnerId, ...(session.tenantId ? { tenantId: session.tenantId } : {}) });
        results.push({ learnerId, approvalStatus: r.approvalStatus, reused: r.reused });
      }
      const bad = results.filter((r) => r.approvalStatus !== "approved" && r.approvalStatus !== "amended");
      if (bad.length === 0) {
        put("brain.approved", contentAction, verified(`approved brain_states for alpha+beta (${results.map((r) => (r.reused ? "reused" : "appended")).join("/")})`), { alphaLearnerId: alphaId, betaLearnerId: betaId }, { approvalStatus: "approved" });
      } else {
        put("brain.approved", "reused", failedV(`brain-state fixture answered but did not converge (${bad.map((b) => `${b.learnerId.slice(0, 8)}=${b.approvalStatus}`).join(", ")})`));
      }
    } catch (err) {
      put("brain.approved", "reused", failedV(darkOr(err, "brain-state fixture convergence errored")));
    }
  }

  // ── invite.collaboration_existing_account (per-suite lease) ────────────────
  // Minted through the REAL parent product route (family capability group):
  // POST /api/bff/family/api/access/learner/:learnerId/invite/caregiver — the
  // raw token appears ONLY in that 201 response, leaves the manifest as a
  // fingerprint, and reaches consumers only through --secrets-out.
  if (!api.invites) {
    put("invite.collaboration_existing_account", "reused", failedV("unimplemented-api: invites list/revoke capability not wired (expected GET /api/access/learner/:learnerId/invitations + DELETE /api/access/invitations/:id via the BFF)"));
  } else if (!sel("invite.collaboration_existing_account")) {
    /* excluded by --only */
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
        const fresh = await api.family.createCaregiverInvite(session!, alphaId, collabEmail);
        mintedTokenFp = fingerprint(fresh.token);
        leaseSecret("invite.collaboration_existing_account", fresh.token);
        inviteRef = fresh;
        action = "renewed";
      };

      if (verb === "renew" || verb === "converge") {
        // Renew/converge ALWAYS re-lease: consumed/expired/held tokens are
        // replaced with a fresh one (deterministic invitation reset).
        await rotate();
      } else if (!inviteRef && (verb === "provision")) {
        const fresh = await api.family.createCaregiverInvite(session, alphaId, collabEmail);
        mintedTokenFp = fingerprint(fresh.token);
        leaseSecret("invite.collaboration_existing_account", fresh.token);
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

  // ── invite.identity_new_account (per-suite lease via the fixture mint) ─────
  // identity-svc POST /api/__test__/mint-invite, TTL from required-state.yaml
  // leases.inviteTtlMinutes; verified through the REAL preview route
  // (identity-svc GET /api/auth/invite/:token, reached via the BFF proxy).
  // The raw token is leased (--secrets-out) and fingerprinted — never
  // serialized.
  if (!api.fixtures) {
    fixturesDark("invite.identity_new_account");
  } else if (!sel("invite.identity_new_account")) {
    /* excluded by --only */
  } else if (!parentEmail) {
    put("invite.identity_new_account", "reused", failedV("blocked: parent email unavailable to derive a fresh recipient (E2E_STAGING_PARENT_EMAIL)"));
  } else {
    try {
      if (verb === "provision" || verb === "renew" || verb === "converge") {
        const minted = await api.fixtures.mintInvite(deriveEmail(parentEmail, `new-${now.getTime()}`), state.inviteTtlMinutes);
        leaseSecret("invite.identity_new_account", minted.token);
        const preview = await api.fixtures.previewInvite(minted.token);
        if (preview.ok) {
          const entry: FixtureEntry = {
            alias: "invite.identity_new_account",
            resolvedIds: minted.publicRef ? { publicRef: minted.publicRef } : {},
            expectedState: { lifecycle: "unconsumed", withinTtl: true, kind: minted.kind, ttlMinutes: state.inviteTtlMinutes },
            fingerprints: { MAESTRO_INVITE_TOKEN: fingerprint(minted.token) },
            verification: verified(`fresh new-account identity invitation minted (ttl ${state.inviteTtlMinutes}m); preview answers the identity-invite contract`),
            action: verb === "renew" || verb === "converge" ? "renewed" : "created",
          };
          entries.set("invite.identity_new_account", entry);
        } else {
          put("invite.identity_new_account", "created", failedV(`minted identity invite does not preview: ${preview.detail}`));
        }
      } else {
        put("invite.identity_new_account", "reused", failedV("per-suite token: only provision/renew mint one — a stored token is never verified as reusable"));
      }
    } catch (err) {
      put("invite.identity_new_account", "reused", failedV(darkOr(err, "identity-invite mint errored")));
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

  // ── billing.catalog / billing.pro_upgrade_subject ──────────────────────────
  // Converged BEFORE the care-team relationships (final delta gaps B+C): the
  // learner-team therapist invitation is SEAT-GATED by learner.alpha's
  // canonical plan (Free ships zero therapist seats), so the non-chargeable
  // Pro entitlement must be live first.
  const subjectName = (o: SubjectOption): string => o.name || o.id;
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
        let action: FixtureEntry["action"] = "reused";

        // 1. ENTITLEMENT: the subjects surface only exists on an ACTIVE Pro
        //    plan. When the ordinary read reports anything else, converge the
        //    non-chargeable staging entitlement in BOTH stores (canonical
        //    family/billing assignment + web-local mirror), then RE-READ the
        //    ordinary API — never assume, never fake the read.
        if (sub.planId !== "pro" && (verb === "provision" || verb === "reset" || verb === "converge") && sel("billing.pro_upgrade_subject")) {
          if (!api.fixtures?.proEntitlement || !api.fixtures?.proEntitlementLocal) {
            put(
              "billing.pro_upgrade_subject",
              "reused",
              failedV(
                api.fixtures
                  ? "pro-entitlement fixture ops not wired (expected family-svc + web POST /api/__test__/pro-entitlement) — update the live CLI"
                  : fixturesAbsentDetail,
              ),
              {},
              { planId: sub.planId },
            );
            throw null; // handled — skip the shared catch's generic detail
          }
          await api.fixtures.proEntitlement({ learnerId: alphaId, planId: "pro" });
          await api.fixtures.proEntitlementLocal({ learnerId: alphaId, planId: "pro" });
          sub = await api.billing.subjects(session, alphaId);
          action = "created";
          log(`[billing.pro_upgrade_subject] entitlement converged — ordinary read now reports planId=${sub.planId}`);
        }
        if (sub.planId !== "pro") {
          put(
            "billing.pro_upgrade_subject",
            action,
            failedV(
              (verb === "provision" || verb === "reset" || verb === "converge") && sel("billing.pro_upgrade_subject")
                ? `entitlement converged but the ordinary subjects read still reports planId=${sub.planId} — the live plan assignment did not take effect`
                : `learner.alpha is on planId=${sub.planId} (subject selection needs an ACTIVE Pro plan) and verb=${verb} does not converge the entitlement (run provision or converge)`,
            ),
            {},
            { planId: sub.planId },
          );
        } else {
          // 2. SUBJECT: the flow needs one eligible, currently UNSELECTED Pro
          //    subject. MAESTRO_PRO_SUBJECT is a display NAME (the flow taps
          //    it); the write API takes ids — match either, case-insensitive.
          const preferred = (env.MAESTRO_PRO_SUBJECT ?? "").trim().toLowerCase();
          const matches = (o: SubjectOption): boolean =>
            preferred.length > 0 && (o.id.toLowerCase() === preferred || o.name.toLowerCase() === preferred);
          const selectedPreferred = sub.selected.find(matches);
          if (selectedPreferred && (verb === "provision" || verb === "reset" || verb === "converge") && sel("billing.pro_upgrade_subject")) {
            await api.billing.putSubjects(
              session,
              alphaId,
              sub.selected.filter((o) => !matches(o)).map((o) => o.id),
            );
            sub = await api.billing.subjects(session, alphaId);
            if (action === "reused") action = "reset";
          }
          const selectedIds = new Set(sub.selected.map((o) => o.id));
          const candidates = sub.selectable.filter((o) => !selectedIds.has(o.id));
          const target = candidates.find(matches) ?? candidates[0];
          if (target) {
            put(
              "billing.pro_upgrade_subject",
              action,
              verified(`subject "${subjectName(target)}" reads eligible and unselected on an ACTIVE Pro plan (ordinary subjects read)`),
              { subject: subjectName(target), subjectId: target.id },
              { eligible: true, selected: false, planId: "pro" },
            );
          } else {
            put(
              "billing.pro_upgrade_subject",
              action,
              failedV("no eligible unselected Pro subject remains (all selected or none selectable)"),
              {},
              { selectableCount: sub.selectable.length, selectedCount: sub.selected.length, planId: sub.planId },
            );
          }
        }
      } catch (err) {
        if (err !== null) {
          put("billing.pro_upgrade_subject", "reused", failedV(darkOr(err, "pro-subject convergence errored")));
        }
      }
    }
  }

  // ── caregiver.primary / therapist.primary (accounts + relationships) ───────
  // Accounts seed via identity-svc POST /api/__test__/seed-account (self-serve
  // registration excludes these roles), verified with a native token sign-in.
  // The RELATIONSHIPS to learner.alpha then converge through the REAL product
  // routes (final delta gap B):
  //   caregiver — access invitation minted AS THE PARENT + accepted AS THE
  //               CAREGIVER → the ACCEPTED learner_access_grants row the
  //               mobile caregiver scope reads; never a direct grant insert.
  //   therapist — parent learner-team invitation (auto-accepts for an existing
  //               account; seat-gated → the Pro entitlement above runs first),
  //               verified through the therapist's OWN ordinary caseload read.
  let caregiverUserId = "";
  let caregiverGrant: GrantRecord | null = null;
  for (const which of [
    { alias: "caregiver.primary" as FixtureAlias, role: "CAREGIVER" as const, tag: "e2e-caregiver", name: "E2E Caregiver", emailEnv: "MAESTRO_CAREGIVER_EMAIL", passwordEnv: "MAESTRO_CAREGIVER_PASSWORD", suffix: "Cg5!" },
    { alias: "therapist.primary" as FixtureAlias, role: "THERAPIST" as const, tag: "e2e-therapist", name: "E2E Therapist", emailEnv: "MAESTRO_THERAPIST_EMAIL", passwordEnv: "MAESTRO_THERAPIST_PASSWORD", suffix: "Th5!" },
  ]) {
    if (!api.fixtures) {
      fixturesDark(which.alias);
      continue;
    }
    if (!sel(which.alias)) continue; // excluded by --only
    try {
      const email = env[which.emailEnv] ?? (parentEmail ? deriveEmail(parentEmail, which.tag) : "");
      const password = env[which.passwordEnv] ?? (parentPassword ? `${parentPassword}${which.suffix}` : "");
      if (!email || !password) {
        put(which.alias, "reused", failedV(`${which.role.toLowerCase()} credentials unavailable (derive from parent secret or set ${which.emailEnv}/${which.passwordEnv})`));
        continue;
      }
      const res = mutating
        ? await api.fixtures.seedAccount({ email, password, role: which.role, name: which.name })
        : { userId: "", created: false };
      const tok = await api.family.tokenSignIn(email, password);
      if (!tok.ok) {
        put(which.alias, "reused", failedV(`${which.role.toLowerCase()} sign-in failed: ${tok.detail}`));
        continue;
      }
      let action: FixtureEntry["action"] = res.created ? "created" : "reused";
      if (!session || !alphaId) {
        put(which.alias, action, failedV(`${which.role.toLowerCase()} account ok but learner.alpha unresolved — the ${which.role.toLowerCase()} relationship cannot converge`), res.userId ? { userId: res.userId } : {}, { role: which.role });
        continue;
      }

      if (which.role === "CAREGIVER") {
        // ACCEPTED caregiver access grant on learner.alpha, via the product
        // invitation + acceptance routes. Idempotent: an existing ACCEPTED
        // grant for THIS account is reused, never duplicated (the live table
        // enforces one active grant per user/learner/relationship/source).
        caregiverUserId = res.userId;
        if (!api.grants) {
          put(which.alias, action, failedV("unimplemented-api: grants capability not wired — cannot read or converge the caregiver grant"), res.userId ? { userId: res.userId } : {}, { role: which.role });
          continue;
        }
        const findGrant = (list: GrantRecord[]): GrantRecord | undefined =>
          list.find(
            (g) =>
              g.relationship === "caregiver" &&
              (g.status ?? "") === "ACCEPTED" &&
              (!caregiverUserId || !g.userId || g.userId === caregiverUserId),
          );
        let grant = findGrant(await api.grants.list(session, alphaId));
        if (!grant && mutating) {
          const invite = await api.family.createCaregiverInvite(session, alphaId, email);
          const caregiverSession = await api.family.tokenSession(email, password);
          await api.family.acceptAccessInvitation(caregiverSession, invite.id, invite.token);
          grant = findGrant(await api.grants.list(session, alphaId));
          if (grant) action = res.created ? "created" : "repaired";
        }
        if (!grant) {
          put(
            which.alias,
            action,
            failedV(
              mutating
                ? "caregiver invitation was minted and accepted but the grants read still lists no ACCEPTED caregiver grant on learner.alpha"
                : `no ACCEPTED caregiver grant on learner.alpha and verb=${verb} does not converge relationships (run provision or converge)`,
            ),
            res.userId ? { userId: res.userId } : {},
            { role: which.role },
          );
          continue;
        }
        caregiverGrant = grant;
        put(
          which.alias,
          action,
          verified(`caregiver sign-in ok (${tok.detail}); ACCEPTED caregiver grant on learner.alpha (grants read)`),
          { ...(res.userId ? { userId: res.userId } : {}), grantId: grant.id },
          { role: which.role, grantOnAlpha: true },
        );
      } else {
        // THERAPIST: ACCEPTED caseload link via the parent learner-team
        // invitation (auto-accepts — the account exists), then verified
        // through the therapist's OWN ordinary caseload read.
        const therapistSession = await api.family.tokenSession(email, password);
        const onCaseload = async (): Promise<boolean> =>
          (await api.family.therapistCaseload(therapistSession)).some((c) => c.id === alphaId);
        let listed = await onCaseload();
        if (!listed && mutating) {
          try {
            const inv = await api.family.inviteTherapistToTeam(session, alphaId, email);
            log(`[therapist.primary] learner-team invite → status=${inv.status}${inv.idempotent ? " (idempotent)" : ""}`);
          } catch (err) {
            put(
              which.alias,
              action,
              failedV(
                `therapist caseload convergence failed: ${err instanceof Error ? err.message : String(err)} — ` +
                  "the learner-team invitation is seat-gated by learner.alpha's plan (Free has zero therapist seats); " +
                  "billing.pro_upgrade_subject converges the Pro entitlement first — select it (or run without --only)",
              ),
              res.userId ? { userId: res.userId } : {},
              { role: which.role },
            );
            continue;
          }
          listed = await onCaseload();
          action = res.created ? "created" : "repaired";
        }
        if (listed) {
          put(
            which.alias,
            action,
            verified(`therapist sign-in ok (${tok.detail}); learner.alpha on the caseload (ordinary caseload read)`),
            res.userId ? { userId: res.userId } : {},
            { role: which.role, caseloadHasAlpha: true },
          );
        } else {
          put(
            which.alias,
            action,
            failedV(
              mutating
                ? "learner-team invitation completed but the therapist caseload read still does not list learner.alpha"
                : `learner.alpha is not on this therapist's caseload and verb=${verb} does not converge relationships (run provision or converge)`,
            ),
            res.userId ? { userId: res.userId } : {},
            { role: which.role },
          );
        }
      }
    } catch (err) {
      put(which.alias, "reused", failedV(darkOr(err, `${which.role.toLowerCase()} convergence errored`)));
    }
  }

  // ── teacher.primary (self-serve registrable) ───────────────────────────────
  if (!teacherEmail || !teacherPassword) {
    put("teacher.primary", "reused", failedV("teacher credentials unavailable (derive from parent secret or set MAESTRO_TEACHER_EMAIL/PASSWORD)"));
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      if (mutating && sel("teacher.primary")) {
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

  // ── caregiver.restricted (policy — the grant withholds ONE section) ────────
  // The grant is the one caregiver.primary just converged. The section label
  // (a NAV destination, e.g. "Reports") maps to its catalogue permission key
  // (caregiver.reports.view) — the raw label never appears in a permission
  // array, so comparing it directly produced a FALSE "withheld" on a
  // fully-granted grant (final delta gap B).
  const withheldSection = env.MAESTRO_CAREGIVER_UNGRANTED_SECTION ?? "reports";
  const withheldKey = caregiverSectionPermissionKey(withheldSection);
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
      const grant =
        caregiverGrant ??
        (await api.grants.list(session, alphaId)).find(
          (g) => g.relationship === "caregiver" && (g.status ?? "") === "ACCEPTED" && (!caregiverUserId || !g.userId || g.userId === caregiverUserId),
        ) ??
        null;
      if (!grant) {
        put("caregiver.restricted", "reused", failedV("no ACCEPTED caregiver grant on learner.alpha to restrict (caregiver.primary converges it on provision/converge)"));
      } else if (grant.permissions.includes(withheldKey)) {
        if ((verb === "provision" || verb === "reset" || verb === "converge") && sel("caregiver.restricted")) {
          await api.grants.patchPermissions(session, grant.id, grant.permissions.filter((p) => p !== withheldKey));
          const after = (await api.grants.list(session, alphaId)).find((g) => g.id === grant.id);
          if (after && !after.permissions.includes(withheldKey) && after.permissions.includes(CAREGIVER_BASELINE_PERMISSION)) {
            put("caregiver.restricted", "repaired", verified(`grant now WITHHOLDS section "${withheldSection}" (${withheldKey} absent; dashboard scope retained — grants re-read)`), { grantId: grant.id, withheldSection, withheldKey }, { sectionWithheld: true });
          } else {
            put("caregiver.restricted", "repaired", failedV(`restriction PATCH did not converge: ${withheldKey} ${after?.permissions.includes(withheldKey) ? "still present" : "absent"} / ${CAREGIVER_BASELINE_PERMISSION} ${after?.permissions.includes(CAREGIVER_BASELINE_PERMISSION) ? "present" : "MISSING"} on re-read`), { grantId: grant.id });
          }
        } else {
          put("caregiver.restricted", "reused", failedV(`grant still includes ${withheldKey} (section "${withheldSection}") and verb=${verb} does not repair`), { grantId: grant.id });
        }
      } else if (!grant.permissions.includes(CAREGIVER_BASELINE_PERMISSION)) {
        put("caregiver.restricted", "reused", failedV(`grant withholds "${withheldSection}" but ALSO lacks ${CAREGIVER_BASELINE_PERMISSION} — the caregiver home cannot render, so the restricted-section journey never reaches its assertion`), { grantId: grant.id });
      } else {
        put("caregiver.restricted", "reused", verified(`grant WITHHOLDS section "${withheldSection}" (${withheldKey} absent; dashboard scope present — policy read)`), { grantId: grant.id, withheldSection, withheldKey }, { sectionWithheld: true });
      }
    } catch (err) {
      put("caregiver.restricted", "reused", failedV(`caregiver-restriction convergence errored: ${err instanceof Error ? err.message : String(err)}`));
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

  // ── --only: unselected aliases are EXCLUDED, with an explicit reason ───────
  // (unverified + reason, never a silent pass, never blocking — they were not
  // required by this restricted run).
  if (only) {
    const reason = `excluded by --only (${verb} restricted to: ${[...only].join(", ")})`;
    for (const alias of FIXTURE_ALIASES) {
      if (!only.has(alias)) {
        entries.set(alias, {
          alias,
          resolvedIds: {},
          expectedState: {},
          fingerprints: {},
          verification: { status: "unverified", reason },
          action: "reused",
        });
      }
    }
  }

  // ── resolvedEnv: non-secret env bridge for THIS run's verified state ───────
  // CI adopts these over the static repo vars so the health gate and device
  // flows describe the exact records this run converged — after provision the
  // suite targets the canonical E2E Alpha/Beta learners, not whatever legacy
  // ids the vars still carry. Runs after the --only exclusion pass, and only
  // VERIFIED aliases contribute. Secret env names are structurally refused —
  // leased tokens travel only through --secrets-out.
  const resolvedEnv: Record<string, string> = {};
  const putResolvedEnv = (alias: FixtureAlias, values: Record<string, string | undefined>) => {
    if (entries.get(alias)?.verification.status !== "verified") return;
    for (const [envName, value] of Object.entries(values)) {
      if (!value || isSecretEnvName(envName)) continue;
      resolvedEnv[envName] = value;
    }
  };
  const rid = (alias: FixtureAlias, key: string): string | undefined => {
    const v = entries.get(alias)?.resolvedIds[key];
    return typeof v === "string" && v.length > 0 ? v : undefined;
  };
  putResolvedEnv("learner.alpha", {
    MAESTRO_LEARNER_ID: rid("learner.alpha", "learnerId"),
    // NAME vars carry the TILE-FACING first name (the split wire's firstName),
    // because that is the exact string PinGate/LearnerHome interpolate into
    // "Hi {name}!" — the full stored name never renders on-device (#182).
    MAESTRO_LEARNER_A_NAME: tileFirstName(ALIAS_NAMES.alpha),
    MAESTRO_LEARNER_NAME: tileFirstName(ALIAS_NAMES.alpha),
  });
  putResolvedEnv("learner.beta", {
    MAESTRO_LEARNER2_ID: rid("learner.beta", "learnerId"),
    MAESTRO_LEARNER_B_NAME: tileFirstName(ALIAS_NAMES.beta),
  });
  putResolvedEnv("learner.setup_incomplete", {
    MAESTRO_SETUP_LEARNER_ID: rid("learner.setup_incomplete", "learnerId"),
    MAESTRO_SETUP_LEARNER_NAME: tileFirstName(ALIAS_NAMES.setup),
  });
  putResolvedEnv("learner.foreign", {
    MAESTRO_FOREIGN_LEARNER_ID: rid("learner.foreign", "learnerId"),
    MAESTRO_FOREIGN_LEARNER_NAME: tileFirstName(ALIAS_NAMES.foreign),
  });
  putResolvedEnv("quiz.assigned_unsubmitted", { MAESTRO_QUIZ_ID: rid("quiz.assigned_unsubmitted", "quizId") });
  putResolvedEnv("homework.ready", { MAESTRO_ASSIGNMENT_ID: rid("homework.ready", "assignmentId") });
  putResolvedEnv("resource.article", { MAESTRO_RESOURCE_SLUG: rid("resource.article", "slug") ?? resourceSlug });
  putResolvedEnv("caregiver.restricted", { MAESTRO_CAREGIVER_UNGRANTED_SECTION: withheldSection });
  putResolvedEnv("billing.pro_upgrade_subject", { MAESTRO_PRO_SUBJECT: rid("billing.pro_upgrade_subject", "subject") });

  // ── manifest assembly ──────────────────────────────────────────────────────
  const ordered: FixtureEntry[] = [];
  for (const alias of FIXTURE_ALIASES) {
    const e = entries.get(alias);
    if (e) ordered.push(e);
    else ordered.push({ alias, resolvedIds: {}, expectedState: {}, fingerprints: {}, verification: failedV("controller produced no result for this alias (internal gap — treat as failed, never unverified)"), action: "reused" });
  }

  const cleanupStatus: JourneyFixtureManifest["cleanup"] =
    verb === "provision" || verb === "converge"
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
    ...(Object.keys(resolvedEnv).length > 0 ? { resolvedEnv } : {}),
    cleanup: cleanupStatus,
  };

  assertValidManifest(manifest);

  // SECRET SELF-CHECK: refuse to hand back a manifest that embeds any secret
  // env value OR any raw token leased this run. This runs on the exact
  // serialization the CLI would write.
  const serializedManifest = JSON.stringify(manifest, null, 2);
  const leaks = scanForSecretLeaks(serializedManifest, env);
  for (const [name, value] of Object.entries(leasedSecrets)) {
    if (value && value.length >= 4 && serializedManifest.includes(value)) leaks.push(`leased:${name}`);
  }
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

  return { manifest, serializedManifest, failures, blockingFailures, leasedSecrets, audit };
}
