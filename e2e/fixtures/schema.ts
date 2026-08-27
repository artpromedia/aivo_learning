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

export const FIXTURE_SCHEMA_VERSION = 1 as const;

/** Where a fixture plane may point. `production` is REJECTED by the controller. */
export type FixtureEnvironment = "staging" | "local" | "ci-ephemeral";

/**
 * The complete logical-alias vocabulary. Adding an alias is a schema change:
 * bump FIXTURE_REVISION in required-state.yaml and extend the controller's
 * converge + verify maps in the same commit.
 */
export const FIXTURE_ALIASES = [
  // ── family ────────────────────────────────────────────────────────────────
  "parent.primary", // authenticated parent guarding two learners
  "learner.alpha", // learner ONE — past Setup, valid DOB or explicit unknown-age, canonical grade
  "learner.beta", // learner TWO — same completeness + a not-started lesson run
  "learner.setup_incomplete", // learner THREE — DELIBERATELY pre-Setup (setup/baseline-resume journeys); never doubles as a ready learner
  "learner.foreign", // learner under a DIFFERENT tenant (isolation tests)
  // ── content state ─────────────────────────────────────────────────────────
  "quiz.assigned_unsubmitted", // published, assigned to learner.alpha, not submitted
  "homework.ready", // READY assignment for learner.alpha with ≥1 adapted problem
  "lesson_run.beta_not_started", // not-started run for learner.beta, visible on the parent homework tab
  "brain.approved", // approved brain_states rows for learner.alpha + learner.beta (lesson-shell gate)
  // ── invitations (leased immediately before the consuming suite) ───────────
  "invite.identity_new_account", // new-account identity invitation token
  "invite.collaboration_existing_account", // existing-account collaboration invitation token
  // ── other required state ──────────────────────────────────────────────────
  "resource.article", // resource guide slug WITH a written article
  "caregiver.restricted", // caregiver account + a section its grant withholds
  "billing.pro_upgrade_subject", // eligible, currently unselected Pro subject
  "billing.catalog", // plan catalog present (tolerates the staging "AIVO " prefix)
  "teacher.primary", // seeded teacher with the required role relationships
  "therapist.primary", // seeded therapist with authorized learner access
  "caregiver.primary", // seeded caregiver with the granted scope
  "learner.pin", // server-verified learner PIN, provisioned in the same trusted transaction
] as const;

export type FixtureAlias = (typeof FIXTURE_ALIASES)[number];

/**
 * Alias → the CI variable/secret names historic Maestro flows read. The bridge
 * lets the manifest drive the existing `${MAESTRO_*}` placeholders without a
 * second hand-maintained list. `secret: true` names never appear resolved in a
 * manifest — only as fingerprints.
 */
export const ALIAS_ENV_BRIDGE: Record<
  FixtureAlias,
  Array<{ env: string; secret: boolean }>
> = {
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
  "learner.foreign": [
    { env: "MAESTRO_FOREIGN_LEARNER_ID", secret: false },
    { env: "MAESTRO_FOREIGN_LEARNER_NAME", secret: false },
  ],
  "quiz.assigned_unsubmitted": [{ env: "MAESTRO_QUIZ_ID", secret: false }],
  "homework.ready": [{ env: "MAESTRO_ASSIGNMENT_ID", secret: false }],
  "lesson_run.beta_not_started": [],
  "brain.approved": [],
  "invite.identity_new_account": [{ env: "MAESTRO_INVITE_TOKEN", secret: true }],
  "invite.collaboration_existing_account": [
    { env: "MAESTRO_COLLAB_INVITE_TOKEN", secret: true },
  ],
  "resource.article": [{ env: "MAESTRO_RESOURCE_SLUG", secret: false }],
  "caregiver.restricted": [
    { env: "MAESTRO_CAREGIVER_UNGRANTED_SECTION", secret: false },
  ],
  "billing.pro_upgrade_subject": [{ env: "MAESTRO_PRO_SUBJECT", secret: false }],
  "billing.catalog": [],
  "teacher.primary": [
    { env: "MAESTRO_TEACHER_EMAIL", secret: true },
    { env: "MAESTRO_TEACHER_PASSWORD", secret: true },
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

/** Verification outcome for one alias. `unverified` is illegal for required aliases. */
export type FixtureVerification =
  | { status: "verified"; detail: string }
  | { status: "failed"; detail: string }
  | { status: "unverified"; reason: string };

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
  createdAt: string; // ISO-8601
  expiresAt: string; // ISO-8601
}

export interface JourneyFixtureManifest {
  schemaVersion: typeof FIXTURE_SCHEMA_VERSION;
  /** Revision of required-state.yaml this manifest satisfies. */
  fixtureRevision: string;
  environment: FixtureEnvironment;
  lease: FixtureLease;
  /** Workflow run that owns this manifest (repo/run id/attempt), or `local`. */
  owner: string;
  generatedAt: string; // ISO-8601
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
  cleanup: {
    status: "pending" | "reset" | "renewed" | "complete" | "not-required";
    detail?: string;
  };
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
  if (!m.lease?.namespace) errors.push("lease.namespace is required");
  if (Date.parse(m.lease?.expiresAt ?? "") <= Date.parse(m.lease?.createdAt ?? "")) {
    errors.push("lease.expiresAt must be after lease.createdAt");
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
  if (errors.length) {
    throw new Error(`invalid journey-fixture manifest:\n  - ${errors.join("\n  - ")}`);
  }
}
