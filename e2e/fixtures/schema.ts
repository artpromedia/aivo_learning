/**
 * Canonical fixture contract for the deterministic E2E control plane
 * (AIVO-DR-0021-C · Prompt 2). One versioned vocabulary shared by Android
 * Maestro, iOS Maestro, web Playwright, and staging journey evidence.
 *
 * Rules of the contract:
 *  - Suites reference LOGICAL ALIASES (`learner.beta`), never long-lived raw
 *    identifiers. The controller resolves aliases to concrete staging IDs and
 *    hands consumers a manifest (validated by journey-fixture.schema.json).
 *  - A manifest NEVER carries a secret. Credentials, PINs, session tokens and
 *    invitation tokens travel exclusively through the CI secret store; the
 *    manifest carries non-secret fingerprints (`sha256:<12 hex>` of the value)
 *    so drift is detectable without disclosure.
 *  - Every alias required by a selected suite must be VERIFIED by a semantic
 *    health contract before device/browser execution. `UNVERIFIED` is not a
 *    legal state for a required alias.
 */
import { createHash } from "node:crypto";

/**
 * v2 (fixture-lease authority, AIVO mobile E2E security response): the
 * manifest became a LEASED runtime contract — it now carries the exact
 * release SHA it was converged against, a unique fixture generation, the
 * run-lease identity (leaseId/issuedAt/owner), the tenant/actor identity
 * block, and content checksums, and consumers fail closed on any mismatch
 * (stale, expired, wrong-SHA, wrong-revision, or foreign-owner manifests are
 * refused before a device boots).
 */
export const FIXTURE_SCHEMA_VERSION = 3 as const;

/** Where a fixture plane may point. `production` is REJECTED by the controller. */
export type FixtureEnvironment = "staging" | "local" | "ci-ephemeral";

/**
 * The complete logical-alias vocabulary. Adding an alias is a schema change:
 * bump FIXTURE_REVISION in required-state.yaml and extend the controller's
 * converge + verify maps in the same commit.
 */
export const FIXTURE_ALIASES = [
  // ── family ────────────────────────────────────────────────────────────────
  "parent.primary", // authenticated parent guarding the canonical learner roster
  "learner.alpha", // learner ONE — past Setup, valid DOB or explicit unknown-age, canonical grade
  "learner.beta", // learner TWO — same completeness + a not-started lesson run
  "learner.setup_incomplete", // learner THREE — DELIBERATELY pre-Setup (setup/baseline-resume journeys); never doubles as a ready learner
  "learner.collaboration", // isolated learner for single-seat collaboration invitation leases
  "learner.baseline_handoff", // per-namespace transient learner for baseline handoff
  "learner.foreign", // learner under a DIFFERENT tenant (isolation tests)
  "care-team.beta.teacher-seat", // learner.beta has a genuinely available Premium teacher seat
  // ── content state ─────────────────────────────────────────────────────────
  "quiz.assigned_unsubmitted", // published, assigned to learner.alpha, not submitted
  "homework.ready", // READY assignment for learner.alpha with ≥1 adapted problem
  "lesson_run.beta_not_started", // not-started run for learner.beta, visible on the parent homework tab
  "brain.approved", // approved brain_states rows for learner.alpha + learner.beta (lesson-shell gate)
  "baseline.completed", // learner_profiles rows for learner.alpha + learner.beta (lesson-shell baseline gate — canonical store, not the web mirror)
  // ── invitations (leased immediately before the consuming suite) ───────────
  "invite.identity_new_account", // new-account identity invitation token
  "invite.collaboration_existing_account", // existing-account collaboration invitation token
  "notification.destination_rows", // namespace-scoped session destination and legacy notification rows
  "session.completed_alpha", // completed lesson-shell session for learner.alpha (writes learner.alpha.progress)
  "lesson.servable", // learner.alpha's next lesson start can claim reviewed reserve lessons for the lesson tutor, so a journey that opens a lesson does not wait on a live generation
  "lesson.pinned_alpha", // reviewed generated lesson content pinned for learner.alpha's mobile lesson start
  "focus.entitlement", // active contract Focus entitlement for learner.alpha
  "learner.alpha.entry_check", // NO music entry-check session at lane start (the cadence offer stays reachable)
  // ── other required state ──────────────────────────────────────────────────
  "resource.article", // resource guide slug WITH a written article
  "caregiver.restricted", // caregiver account + a section its grant withholds
  "billing.pro_upgrade_subject", // eligible, currently unselected Pro subject
  "lesson_tutor.content_qualified", // the contract's lesson tutor (canonical.lessonTutor) has content QUALIFIED for the lesson learner's level (D02 availability) — publishes MAESTRO_LESSON_TUTOR_SLUG
  "billing.catalog", // plan catalog present (tolerates the staging "AIVO " prefix)
  "teacher.primary", // seeded teacher with the required role relationships
  "classroom.teacher_primary", // teacher-owned classroom context for classroom sync
  "learner.iep_canonical", // school-rostered learner in teacher.primary's tenant whose canonical IEP plan names the teacher as active case manager (iep-lifecycle; writes learner.iep_canonical.iep)
  "curriculum.version_publishable", // one fresh, unpublished teacher-owned curriculum draft PER teacher-curriculum flow and platform (writes teacher.curriculum.version)
  "therapist.primary", // seeded therapist with authorized learner access
  "caregiver.primary", // seeded caregiver with the granted scope
  "learner.pin", // server-verified learner PIN, provisioned in the same trusted transaction
] as const;

export type FixtureAlias = (typeof FIXTURE_ALIASES)[number];

/**
 * One env-bridge entry. `perPlatform: true` marks a name whose value differs
 * per device platform because the flows that read it CONSUME the fixture
 * (Android and iOS lanes of one run adopt the SAME shared manifest, so a
 * single value would let the first platform's flow consume what the second
 * platform's flow needs). The manifest carries it once per platform as
 * `<env>_ANDROID` / `<env>_IOS` (platformEnvName); manifest adoption exports
 * the adopting lane's own value under the plain `<env>` the flows read.
 */
export interface AliasEnvBridge {
  env: string;
  secret: boolean;
  perPlatform?: true;
}

/** The device platforms a per-platform bridge name is resolved for. */
export const BRIDGE_PLATFORMS = ["android", "ios"] as const;
export type BridgePlatform = (typeof BRIDGE_PLATFORMS)[number];

/** `<env>_ANDROID` / `<env>_IOS` — the manifest key of a perPlatform bridge name. */
export function platformEnvName(env: string, platform: BridgePlatform): string {
  return `${env}_${platform.toUpperCase()}`;
}

/**
 * Alias → the CI variable/secret names historic Maestro flows read. The bridge
 * lets the manifest drive the existing `${MAESTRO_*}` placeholders without a
 * second hand-maintained list. `secret: true` names never appear resolved in a
 * manifest — only as fingerprints.
 */
export const ALIAS_ENV_BRIDGE: Record<FixtureAlias, AliasEnvBridge[]> = {
  "parent.primary": [
    { env: "MAESTRO_PARENT_EMAIL", secret: true },
    { env: "MAESTRO_PARENT_PASSWORD", secret: true },
  ],
  "learner.alpha": [
    { env: "MAESTRO_LEARNER_ID", secret: false },
    { env: "MAESTRO_LEARNER_A_NAME", secret: false },
    { env: "MAESTRO_LEARNER_NAME", secret: false },
  ],
  "learner.beta": [
    { env: "MAESTRO_LEARNER2_ID", secret: false },
    { env: "MAESTRO_LEARNER_B_NAME", secret: false },
  ],
  "learner.setup_incomplete": [
    { env: "MAESTRO_SETUP_LEARNER_ID", secret: false },
    { env: "MAESTRO_SETUP_LEARNER_NAME", secret: false },
  ],
  "learner.collaboration": [],
  "learner.baseline_handoff": [
    { env: "MAESTRO_BASELINE_LEARNER_ID", secret: false },
    { env: "MAESTRO_BASELINE_LEARNER_NAME", secret: false },
  ],
  "learner.foreign": [
    { env: "MAESTRO_FOREIGN_LEARNER_ID", secret: false },
    { env: "MAESTRO_FOREIGN_LEARNER_NAME", secret: false },
  ],
  "care-team.beta.teacher-seat": [
    { env: "MAESTRO_CARE_TEAM_INVITE_EMAIL", secret: true },
  ],
  "quiz.assigned_unsubmitted": [{ env: "MAESTRO_QUIZ_ID", secret: false }],
  "homework.ready": [{ env: "MAESTRO_ASSIGNMENT_ID", secret: false }],
  // The EXACT not-started lesson-run id this manifest generation provisioned —
  // the semantic health gate re-reads THIS run, never "any ready run".
  "lesson_run.beta_not_started": [{ env: "MAESTRO_LESSON_RUN_ID", secret: false }],
  "brain.approved": [],
  "baseline.completed": [],
  "learner.alpha.entry_check": [],
  "invite.identity_new_account": [{ env: "MAESTRO_INVITE_TOKEN", secret: true }],
  "invite.collaboration_existing_account": [
    { env: "MAESTRO_COLLAB_INVITE_TOKEN", secret: true },
  ],
  "notification.destination_rows": [
    { env: "MAESTRO_NOTIF_SESSION_ID", secret: false },
    { env: "MAESTRO_NOTIF_LEGACY_ID", secret: false },
  ],
  "session.completed_alpha": [{ env: "MAESTRO_SESSION_ID", secret: false }],
  // Read from the manifest by the web Focus journeys (resolvedIds.tutorSlug); no Maestro flow reads it.
  "lesson.servable": [],
  "lesson.pinned_alpha": [],
  "focus.entitlement": [{ env: "MAESTRO_FOCUS_ENTITLEMENT_LEARNER_ID", secret: false }],
  "resource.article": [{ env: "MAESTRO_RESOURCE_SLUG", secret: false }],
  "caregiver.restricted": [
    { env: "MAESTRO_CAREGIVER_UNGRANTED_SECTION", secret: false },
  ],
  "billing.pro_upgrade_subject": [{ env: "MAESTRO_PRO_SUBJECT", secret: false }],
  // The contract-selected lesson tutor slug (canonical.lessonTutor in
  // required-state.yaml). The learner lesson flows tap
  // tutors-card-${MAESTRO_LESSON_TUTOR_SLUG}; the health gate proves the slug
  // is UNLOCKED through the same learner-facing entitlement endpoint the
  // mobile client renders from — never a broad first-match tap — and this
  // alias proves its CONTENT is qualified for the lesson learner's level.
  // Because the bridge is what selects aliases for a lane, only lanes whose
  // flows read the slug select the content gate: the deploy's web subset
  // (which needs billing.pro_upgrade_subject for the Pro subject-selection
  // journey) never does.
  "lesson_tutor.content_qualified": [{ env: "MAESTRO_LESSON_TUTOR_SLUG", secret: false }],
  "billing.catalog": [],
  "teacher.primary": [
    { env: "MAESTRO_TEACHER_EMAIL", secret: true },
    { env: "MAESTRO_TEACHER_PASSWORD", secret: true },
  ],
  "classroom.teacher_primary": [
    { env: "MAESTRO_CLASSROOM_ID", secret: false },
  ],
  "learner.iep_canonical": [
    { env: "MAESTRO_IEP_LEARNER_ID", secret: false, perPlatform: true },
  ],
  // The EXACT drafts this manifest generation converged: a published version is
  // immutable, so an id changes whenever the re-arm prepares a fresh draft —
  // it can never be a repository variable. ONE draft per teacher-curriculum
  // flow (each flow reads only its own name; revision-publish publishes its
  // draft and web-handoff saves into its draft, so a shared draft made every
  // order of the group fail) and per platform (both device platforms run the
  // group against the same shared manifest).
  "curriculum.version_publishable": [
    { env: "MAESTRO_CURRICULUM_DIRTY_VERSION_ID", secret: false, perPlatform: true },
    { env: "MAESTRO_CURRICULUM_PUBLISH_VERSION_ID", secret: false, perPlatform: true },
    { env: "MAESTRO_CURRICULUM_HANDOFF_VERSION_ID", secret: false, perPlatform: true },
  ],
  "therapist.primary": [
    { env: "MAESTRO_THERAPIST_EMAIL", secret: true },
    { env: "MAESTRO_THERAPIST_PASSWORD", secret: true },
  ],
  "caregiver.primary": [
    { env: "MAESTRO_CAREGIVER_EMAIL", secret: true },
    { env: "MAESTRO_CAREGIVER_PASSWORD", secret: true },
  ],
  "learner.pin": [
    { env: "MAESTRO_LEARNER_PIN_D1", secret: true },
    { env: "MAESTRO_LEARNER_PIN_D2", secret: true },
    { env: "MAESTRO_LEARNER_PIN_D3", secret: true },
    { env: "MAESTRO_LEARNER_PIN_D4", secret: true },
  ],
};

/**
 * Verification outcome for one alias. `not-selected` (schema v3; v2 said
 * `unverified`) marks an alias outside a restricted run's --only set: neither
 * a pass nor a failure, and illegal for any alias the verb was required to
 * verify (see FixtureReadiness).
 */
export type FixtureVerification =
  | { status: "verified"; detail: string }
  | { status: "failed"; detail: string }
  | { status: "not-selected"; reason: string };

export interface FixtureEntry {
  alias: FixtureAlias;
  /** Concrete staging identifiers (learner UUID, quiz id, slug…). Never secrets. */
  resolvedIds: Record<string, string>;
  /** Declarative expected state the health contract asserted (e.g. quiz.status=PUBLISHED). */
  expectedState: Record<string, string | number | boolean>;
  /** `sha256:<12 hex>` fingerprints of secret values (never the values). */
  fingerprints: Record<string, string>;
  verification: FixtureVerification;
  /** Reset/renew discipline applied on this convergence, if any. */
  action: "reused" | "created" | "repaired" | "reset" | "renewed";
}

export interface FixtureLease {
  /** e.g. `android-32345557656-1` — platform + workflow run id + attempt. */
  namespace: string;
  /** Platform the lease isolates: separate leases keep Android/iOS/web from racing. */
  platform: "android" | "ios" | "web" | "shared";
  /** Unique id of THIS run-lease (UUID) — no two manifests ever share one. */
  leaseId?: string;
  /** When this lease was issued (same instant as createdAt; explicit for consumers). */
  issuedAt?: string; // ISO-8601
  createdAt: string; // ISO-8601
  expiresAt: string; // ISO-8601
  /**
   * The LANE that owns this run's mutable fixtures — `android-shard2`,
   * `ios-preflight`, `seed`. Shards of one job and platforms of one run are
   * distinct lanes, so the owner below is unique per consumer.
   */
  lane?: string;
  /**
   * Owner of the EXCLUSIVE mutable-identity leases this run holds:
   * `${repo}/${runId}/${attempt}#${lane}`. Never an address or a token.
   */
  leaseOwner?: string;
  /** Per-resource exclusive leases held (or refused) for the mutable identities. */
  mutable?: FixtureMutableLease[];
}

/** One exclusive lease over a mutable fixture identity (e.g. `subjects:learner.alpha`). */
export interface FixtureMutableLease {
  /** Logical resource — an ALIAS-scoped name, never a raw identifier. */
  resource: string;
  /**
   * `held`     — this lane owns it right now (a preflight keeps it across its flow).
   * `released` — this lane held it and gave it back (the seeding verbs cycle it).
   * `refused`  — another live lane owns it, so this run mutated nothing.
   */
  status: "held" | "released" | "refused";
  /**
   * `exclusive` — this lane mutates the resource (journey-group `mutates`);
   * `shared`    — this lane only CONSUMES it (journey-group `reads`): many
   *               readers may hold it at once, never alongside a writer of
   *               another lane (mobile E2E P06, nightly 35815707186).
   * Absent on manifests written before shared leases existed = exclusive.
   */
  mode?: "exclusive" | "shared";
  /** How it was obtained: a free slot, our own lease again, or a dead lane's expired one. */
  acquisition?: "fresh" | "reentrant" | "stale-takeover";
  leaseId?: string;
  expiresAt?: string;
  detail?: string;
}

/**
 * Exact-convergence accounting for the E2E-managed namespace. Every count here
 * is an EQUALITY the preflight asserts — never a floor. `nonE2ePreserved`
 * records how many records the controller deliberately left alone: data outside
 * the namespace is never counted against the contract and never removed.
 */
export interface FixtureRosterReport {
  /** Exact number of E2E-managed learners the contract requires. */
  expectedCount: number;
  /** Exact number found under the canonical parent after convergence. */
  actualCount: number;
  /** Canonical aliases resolved exactly once. */
  aliasesResolved: string[];
  /** Extra E2E-managed learners found (sanitized names) — removed, or the reason convergence failed. */
  extraFound: string[];
  extraRemoved: number;
  /** Canonical aliases that appeared more than once; the surplus is repaired. */
  duplicatesRepaired: number;
  /** Records OUTSIDE the E2E namespace that were observed and deliberately left untouched. */
  nonE2ePreserved: number;
  exact: boolean;
}

/** Exact grant accounting for the canonical caregiver grant. */
export interface FixtureGrantReport {
  expectedCount: number;
  actualCount: number;
  duplicatesRepaired: number;
  /** The permission key the contract WITHHOLDS (absent from the grant). */
  withheldKey?: string;
  exact: boolean;
}

/** The mutable subject selection, as the ordinary billing read reports it. */
export interface FixtureSubjectSelectionReport {
  planId: string;
  /** The subject the Pro flow will select — it MUST start unselected. */
  targetSubject?: string;
  /** EXACT selected set after convergence (display names, never ids of other tenants). */
  selected: string[];
  targetUnselected: boolean;
  /** True when this run rewrote the selection to the canonical set. */
  reset: boolean;
}

/**
 * A named postcondition the run asserted. A `fail` on a blocking verb stops the
 * lane BEFORE Maestro starts — that is the whole point of the preflight. A
 * `warn` means the contract could not be established because of state the run
 * is not authorized to change; it is reported, never blocking.
 */
export interface FixturePostcondition {
  name: string;
  status: "pass" | "warn" | "fail";
  detail: string;
}

/**
 * The run's AGGREGATE fixture readiness (schema v3), distinct from
 * stateHashes.converged: `converged` only says the OBSERVED components equal
 * the canonical projection (an unobserved component takes its canonical
 * value), so it can be true next to a failed alias. `ready` ⇔ every alias the
 * verb was required to verify is verified AND no blocking postcondition
 * failed — the same decision as the controller's exit code. Consumers adopt
 * only a `ready` manifest.
 */
export interface FixtureReadiness {
  status: "ready" | "not-ready";
  /** Aliases this verb was required to verify: selected by --only (or all) ∩ the verb's blocking scope. */
  required: FixtureAlias[];
  /** Required aliases that did not verify. */
  failedAliases: FixtureAlias[];
  /** Blocking postconditions that failed. */
  failedPostconditions: string[];
  /** Aliases outside --only: reported as not-selected, never counted as a pass or a failure. */
  notSelected: FixtureAlias[];
}

/**
 * Content-addressed state hashes. `canonical` is derived from the contract
 * alone, so it changes only when required-state.yaml changes; `before` and
 * `after` hash the OBSERVED E2E-namespace projection. Converged ⇔
 * `after === canonical`, and repeated convergence must reproduce the same
 * `after` — that is the idempotence proof.
 */
export interface FixtureStateHashes {
  /** Observed projection at each subsystem's FIRST read this run (pre-mutation). */
  before: string;
  /** The intended canonical projection, derived from required-state.yaml. */
  canonical: string;
  /** Observed projection after convergence. */
  after: string;
  converged: boolean;
}

/**
 * Tenant/actor identity block: WHICH staging identities this manifest
 * generation converged. IDs only, never addresses or credentials.
 */
export interface FixtureIdentity {
  tenantId?: string;
  parentUserId?: string;
  /** alias → learner UUID for every learner alias this run resolved. */
  learnerIds?: Record<string, string>;
}

/**
 * Content checksums (`sha256:<16 hex>`). `requiredState` binds the manifest to
 * the exact contract text it converged against; `resolvedEnv` lets a consumer
 * detect a tampered or truncated env bridge before exporting a single value.
 */
export interface FixtureChecksums {
  requiredState: string;
  resolvedEnv: string;
}

export interface JourneyFixtureManifest {
  schemaVersion: typeof FIXTURE_SCHEMA_VERSION;
  /** Revision of required-state.yaml this manifest satisfies. */
  fixtureRevision: string;
  /**
   * The EXACT 40-hex release SHA staging served when this manifest was
   * produced. Consumers refuse a manifest for any other release — converging
   * fixtures on the wrong release is how stale-ID validation happened.
   */
  releaseSha: string;
  /**
   * Fixture generation: strictly increasing per producing run (epoch ms at
   * generation). Uniqueness comes from (generation, lease.leaseId, owner);
   * consumers record it in lane-result.json so every lane's evidence names
   * the generation it executed against.
   */
  generation: number;
  environment: FixtureEnvironment;
  lease: FixtureLease;
  /** Workflow run that owns this manifest (repo/run id/attempt), or `local`. */
  owner: string;
  generatedAt: string; // ISO-8601
  /** Tenant + actor + learner IDs this generation converged. */
  identity?: FixtureIdentity;
  /** Content checksums binding the manifest to its contract + env bridge. */
  checksums?: FixtureChecksums;
  entries: FixtureEntry[];
  /**
   * Non-secret env bridge for the run's VERIFIED state: MAESTRO_* names →
   * the identities the controller actually converged (ids, names, slugs,
   * subject/section values). CI adopts these over static repo vars so the
   * health gate and device flows describe the exact records this manifest
   * verified. Secret-named env vars never appear here — leased tokens travel
   * only through --secrets-out.
   */
  resolvedEnv?: Record<string, string>;
  /** before/canonical/after hashes of the E2E-namespace projection. */
  stateHashes?: FixtureStateHashes;
  /** Exact roster accounting for the E2E-managed namespace. */
  roster?: FixtureRosterReport;
  /** Exact grant accounting for the canonical caregiver grant. */
  grants?: FixtureGrantReport;
  /** Mutable subject-selection state (the Pro flow's starting condition). */
  subjectSelection?: FixtureSubjectSelectionReport;
  /** Every postcondition this run asserted, with pass/fail detail. */
  postconditions?: FixturePostcondition[];
  /** Aggregate readiness: the only field that answers "may a lane use this?". */
  readiness: FixtureReadiness;
  cleanup: {
    status: "pending" | "reset" | "renewed" | "complete" | "not-required";
    detail?: string;
  };
}

/**
 * Stable content checksum used by manifest producers AND consumers:
 * `sha256:<16 hex>` over the exact text (or the key-sorted serialization of a
 * record). Dependency-free so plain node can verify a downloaded artifact.
 */
export function contentChecksum(text: string): string {
  return `sha256:${createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16)}`;
}

/** Canonical serialization for resolvedEnv checksumming: key-sorted NAME=value lines. */
export function resolvedEnvChecksum(resolvedEnv: Record<string, string> | undefined): string {
  const lines = Object.entries(resolvedEnv ?? {})
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  return contentChecksum(lines);
}

const SECRET_ENV_NAMES = new Set(
  Object.values(ALIAS_ENV_BRIDGE)
    .flat()
    .filter((b) => b.secret)
    .map((b) => b.env),
);

/** True when `name` may only ever appear in a manifest as a fingerprint. */
export function isSecretEnvName(name: string): boolean {
  return (
    SECRET_ENV_NAMES.has(name) ||
    /PASSWORD|TOKEN|PIN|SECRET|COOKIE|AUTHORIZATION/i.test(name)
  );
}

/**
 * True when a manifest-visible LABEL looks like something that must never be in
 * a manifest: an email address, or a long opaque credential-shaped blob. Lane
 * names, lease owners, aliases and subject labels are all checked against it.
 */
export function looksLikeCredential(value: string): boolean {
  if (typeof value !== "string") return true;
  if (value.includes("@")) return true; // an address is never a label
  return /^[A-Za-z0-9+/_-]{40,}={0,2}$/.test(value); // opaque token shape
}

/**
 * Structural validation for a manifest produced by the controller. Kept
 * dependency-free so CI can run it with plain node. Throws with a list of
 * violations (including any embedded secret value it can detect).
 */
export function assertValidManifest(m: JourneyFixtureManifest): void {
  const errors: string[] = [];
  if (m.schemaVersion !== FIXTURE_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${FIXTURE_SCHEMA_VERSION}`);
  }
  if (!/^r\d{4}-\d{2}-\d{2}\.\d+$/.test(m.fixtureRevision)) {
    errors.push(`fixtureRevision "${m.fixtureRevision}" must look like r2026-08-20.1`);
  }
  if (m.environment === ("production" as string)) {
    errors.push("environment=production is never a legal fixture plane");
  }
  if (!/^[0-9a-f]{40}$/.test(m.releaseSha ?? "")) {
    errors.push(`releaseSha "${m.releaseSha}" must be a full 40-hex commit SHA — a manifest unbound from a release cannot be adopted fail-closed`);
  }
  if (!Number.isFinite(m.generation) || m.generation <= 0) {
    errors.push("generation must be a positive number — consumers fence on it");
  }
  if (!m.lease?.namespace) errors.push("lease.namespace is required");
  if (m.lease?.leaseId !== undefined && !/^[0-9a-f-]{8,64}$/i.test(m.lease.leaseId)) {
    errors.push("lease.leaseId must be a UUID-shaped identifier");
  }
  if (m.lease?.issuedAt !== undefined && !Number.isFinite(Date.parse(m.lease.issuedAt))) {
    errors.push("lease.issuedAt must be an ISO-8601 timestamp");
  }
  if (Date.parse(m.lease?.expiresAt ?? "") <= Date.parse(m.lease?.createdAt ?? "")) {
    errors.push("lease.expiresAt must be after lease.createdAt");
  }
  if (m.identity) {
    for (const [k, v] of Object.entries({ tenantId: m.identity.tenantId, parentUserId: m.identity.parentUserId, ...(m.identity.learnerIds ?? {}) })) {
      if (v !== undefined && looksLikeCredential(v)) {
        errors.push(`identity.${k} looks like an address or a credential — the identity block carries IDs only`);
      }
    }
  }
  if (m.checksums) {
    for (const [name, value] of Object.entries({ requiredState: m.checksums.requiredState, resolvedEnv: m.checksums.resolvedEnv })) {
      if (!/^sha256:[0-9a-f]{16}$/.test(value ?? "")) {
        errors.push(`checksums.${name} must be sha256:<16 hex>`);
      }
    }
    // A manifest may never carry a resolvedEnv checksum its own content contradicts.
    if (/^sha256:[0-9a-f]{16}$/.test(m.checksums.resolvedEnv ?? "") && m.checksums.resolvedEnv !== resolvedEnvChecksum(m.resolvedEnv)) {
      errors.push("checksums.resolvedEnv does not match the manifest's own resolvedEnv content");
    }
  }
  const seen = new Set<string>();
  for (const e of m.entries) {
    if (!(FIXTURE_ALIASES as readonly string[]).includes(e.alias)) {
      errors.push(`unknown alias ${e.alias}`);
    }
    if (seen.has(e.alias)) errors.push(`duplicate alias ${e.alias}`);
    seen.add(e.alias);
    for (const [k, v] of Object.entries(e.resolvedIds)) {
      if (isSecretEnvName(k)) errors.push(`${e.alias}.resolvedIds.${k} is secret-named — fingerprint it instead`);
      if (typeof v === "string" && v.length > 512) errors.push(`${e.alias}.resolvedIds.${k} suspiciously long`);
    }
    for (const [k, v] of Object.entries(e.fingerprints)) {
      if (!/^sha256:[0-9a-f]{12}$/.test(v)) {
        errors.push(`${e.alias}.fingerprints.${k} must be sha256:<12 hex>, got a raw value?`);
      }
    }
  }
  for (const [k, v] of Object.entries(m.resolvedEnv ?? {})) {
    if (!/^MAESTRO_[A-Z0-9_]+$/.test(k)) errors.push(`resolvedEnv.${k} is not a MAESTRO_* env name`);
    if (isSecretEnvName(k)) errors.push(`resolvedEnv.${k} is secret-named — secrets travel only via --secrets-out`);
    if (typeof v !== "string" || v.length === 0 || v.length > 512 || /[\r\n]/.test(v)) {
      errors.push(`resolvedEnv.${k} must be a non-empty single-line string`);
    }
  }

  // ── Lease + exact-convergence reporting ───────────────────────────────────
  // Manifests are uploaded as CI artifacts and read by humans, so every field
  // added here is checked for the two things that must never reach one: an
  // address (the aliases are sanitized labels, never accounts) and a
  // credential-shaped value.
  if (m.lease?.leaseOwner !== undefined && looksLikeCredential(m.lease.leaseOwner)) {
    errors.push("lease.leaseOwner must be a sanitized run/lane label — it looks like an address or a credential");
  }
  if (m.lease?.lane !== undefined && !/^[a-z0-9._-]{1,64}$/.test(m.lease.lane)) {
    errors.push(`lease.lane "${m.lease.lane}" must be a short sanitized label ([a-z0-9._-], ≤64)`);
  }
  for (const l of m.lease?.mutable ?? []) {
    if (!l.resource || looksLikeCredential(l.resource)) {
      errors.push(`lease.mutable resource "${l.resource}" must be an alias-scoped label, never an address or identifier`);
    }
    if (!["held", "released", "refused"].includes(l.status)) {
      errors.push(`lease.mutable.${l.resource}.status must be held|released|refused`);
    }
    if (l.mode !== undefined && !["exclusive", "shared"].includes(l.mode)) {
      errors.push(`lease.mutable.${l.resource}.mode must be exclusive|shared`);
    }
  }
  const h = m.stateHashes;
  if (h) {
    for (const [name, value] of Object.entries({ before: h.before, canonical: h.canonical, after: h.after })) {
      if (!/^sha256:[0-9a-f]{16}$/.test(value)) {
        errors.push(`stateHashes.${name} must be sha256:<16 hex>, got "${value}"`);
      }
    }
    if (h.converged !== (h.after === h.canonical)) {
      errors.push("stateHashes.converged must equal (after === canonical) — a manifest may never claim a convergence its hashes contradict");
    }
  }
  if (m.roster) {
    if (m.roster.exact !== (m.roster.actualCount === m.roster.expectedCount && m.roster.extraFound.length === m.roster.extraRemoved)) {
      errors.push("roster.exact must equal (actualCount === expectedCount AND every extra was removed)");
    }
    for (const name of m.roster.extraFound) {
      if (looksLikeCredential(name)) errors.push("roster.extraFound entries must be sanitized display names, never addresses");
    }
  }
  if (m.grants && m.grants.exact !== (m.grants.actualCount === m.grants.expectedCount)) {
    errors.push("grants.exact must equal (actualCount === expectedCount)");
  }
  for (const s of m.subjectSelection?.selected ?? []) {
    if (looksLikeCredential(s)) errors.push("subjectSelection.selected entries must be subject labels, never addresses");
  }
  for (const p of m.postconditions ?? []) {
    if (!p.name || !["pass", "warn", "fail"].includes(p.status)) {
      errors.push(`postcondition "${p.name}" must carry a name and status pass|warn|fail`);
    }
  }
  // Readiness may never claim what the entries and postconditions contradict.
  const r = m.readiness;
  if (!r || !["ready", "not-ready"].includes(r.status)) {
    errors.push("readiness.status must be ready|not-ready — a manifest without an aggregate verdict cannot be adopted");
  } else {
    const byAlias = new Map((m.entries ?? []).map((e) => [e.alias, e]));
    const failedPcs = new Set((m.postconditions ?? []).filter((p) => p.status === "fail").map((p) => p.name));
    const notSelected = new Set(r.notSelected ?? []);
    for (const alias of r.required ?? []) {
      const status = byAlias.get(alias)?.verification.status;
      if (notSelected.has(alias)) errors.push(`readiness: ${alias} is both required and notSelected`);
      if (status !== "verified" && !(r.failedAliases ?? []).includes(alias)) {
        errors.push(`readiness: required alias ${alias} is ${status ?? "absent"} but not listed in failedAliases`);
      }
    }
    for (const alias of r.failedAliases ?? []) {
      if (!(r.required ?? []).includes(alias)) errors.push(`readiness.failedAliases names ${alias}, which is not required`);
      if (byAlias.get(alias)?.verification.status === "verified") errors.push(`readiness.failedAliases names ${alias}, which is verified`);
    }
    for (const name of r.failedPostconditions ?? []) {
      if (!failedPcs.has(name)) errors.push(`readiness.failedPostconditions names ${name}, which did not fail`);
    }
    for (const e of m.entries ?? []) {
      if ((e.verification.status === "not-selected") !== notSelected.has(e.alias)) {
        errors.push(`readiness.notSelected and ${e.alias}'s verification (${e.verification.status}) disagree`);
      }
    }
    const shouldBeReady = (r.failedAliases ?? []).length === 0 && (r.failedPostconditions ?? []).length === 0;
    if ((r.status === "ready") !== shouldBeReady) {
      errors.push(`readiness.status "${r.status}" contradicts its own failedAliases/failedPostconditions`);
    }
  }
  if (errors.length) {
    throw new Error(`invalid journey-fixture manifest:\n  - ${errors.join("\n  - ")}`);
  }
}
