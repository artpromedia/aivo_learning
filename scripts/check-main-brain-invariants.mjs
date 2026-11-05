#!/usr/bin/env node
/**
 * Main Brain closed-loop invariants gate (ADR 0011, Phase 17).
 *
 * The loop dies quietly when a refactor reintroduces one of the audited
 * defects: a fire-and-forget evidence hop, a client-supplied actorRole, a
 * same-tenant-only learner read, a default-success recommendation effect,
 * a second recommendation writer, or process-local corroboration state.
 * This gate turns each of those into a CI failure, not an audit finding.
 *
 * Checks are structural source invariants; behaviour is pinned by the
 * service suites (recommendation-svc main-brain-e2e, learning-svc golden
 * path, brain-svc regression-mapping, mastery-svc support/barrier tests).
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

function mustContain(file, needles, why) {
  const p = path.join(ROOT, file);
  if (!existsSync(p)) {
    failures.push(`${file}: MISSING FILE — ${why}`);
    return;
  }
  const src = readFileSync(p, "utf8");
  for (const needle of needles) {
    if (!src.includes(needle)) {
      failures.push(`${file}: missing \`${needle}\` — ${why}`);
    }
  }
}

function mustNotContain(file, needles, why) {
  const p = path.join(ROOT, file);
  if (!existsSync(p)) {
    failures.push(`${file}: MISSING FILE — ${why}`);
    return;
  }
  const src = readFileSync(p, "utf8");
  for (const needle of needles) {
    if (src.includes(needle)) {
      failures.push(`${file}: contains banned \`${needle}\` — ${why}`);
    }
  }
}

/** git grep helper returning matching lines (empty when none). */
function gitGrep(pattern, pathspecs) {
  try {
    return execSync(
      `git grep -nE ${JSON.stringify(pattern)} -- ${pathspecs.map((p) => JSON.stringify(p)).join(" ")}`,
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    )
      .trim()
      .split("\n")
      .filter(Boolean);
  } catch {
    return []; // git grep exits 1 on no match
  }
}

// ── 1. Evidence emitters are outbox-backed and authenticated ────────────────
mustContain(
  "services/learning-svc/src/services/mastery-signal-emitter.ts",
  ["enqueueAdaptiveEvent(", "callInternalService"],
  "learning-svc evidence must flow through the transactional outbox + authenticated client",
);
mustNotContain(
  "services/learning-svc/src/services/mastery-signal-emitter.ts",
  ["await fetch(`${RECOMMENDATION_SVC_URL}"],
  "no direct fire-and-forget fetch to recommendation-svc",
);
mustContain(
  "services/problem-session-svc/src/services/recommendation-signal-emitter.ts",
  ["enqueueAdaptiveEvent(", "callInternalService"],
  "problem-session evidence must be durable + authenticated",
);
mustContain(
  "services/brain-svc/src/brain_svc/routes/brain.py",
  ["enqueue_adaptive_event", "previousMastery", '"drop": drop'],
  "regression signals must map real evaluator fields and enqueue durably",
);
mustContain(
  "services/brain-svc/src/brain_svc/services/outbox.py",
  ["FOR UPDATE SKIP LOCKED", "dead_letter", "x-service-token"],
  "brain-svc outbox drain must claim safely, dead-letter, and authenticate",
);

// ── 2. No client-supplied actorRole on decisions ───────────────────────────
mustContain(
  "services/recommendation-svc/src/routes/recommendations.ts",
  ["rejectBodyActorRole", "authorizeDecision", "resolveAccess"],
  "decisions must derive the actor from the verified context and an active relationship",
);
const bodyActorRole = gitGrep("body:\\s*\\{[^}]*actorRole", [
  "apps/",
  "services/",
]).filter((l) => !l.includes("__tests__") && !l.includes(".test."));
if (bodyActorRole.length > 0) {
  failures.push(
    `client-supplied actorRole in request bodies:\n  ${bodyActorRole.join("\n  ")}`,
  );
}

// ── 3. Relationship-scoped reads (never same-tenant-only) ──────────────────
mustContain(
  "services/recommendation-svc/src/routes/recommendations.ts",
  ["requireLearnerScope", "projectForRelationship"],
  "recommendation reads must resolve active relationships and project fields per audience",
);
mustNotContain(
  "services/recommendation-svc/src/routes/recommendations.ts",
  ["isSameTenant"],
  "same-tenant membership must never be sufficient for learner reads",
);
mustContain(
  "packages/db/src/learner-access.ts",
  ["cross_tenant_denied", "no_active_relationship", "admin_requires_reason"],
  "the canonical resolver must deny cross-tenant, relationship-less, and reason-less admin access",
);

// ── 4. Service identity is never platform_admin ────────────────────────────
mustNotContain(
  "services/recommendation-svc/src/server.ts",
  ['role: "platform_admin"'],
  "an internal service credential must resolve to role service, never platform_admin",
);
// The legacy-secret comparison moved out of service-client.ts (SEC-2,
// signed service tokens): resolveServiceIdentity verifies the signed token,
// then calls matchesInternalServiceToken, which compares through
// timingSafeEqualAny (digests + timingSafeEqual). The chain is checked link
// by link, so dropping the constant-time step anywhere still fails here.
mustContain(
  "packages/security/src/service-client.ts",
  ['role: "service"', "verifyServiceToken(", "matchesInternalServiceToken("],
  "service identity resolution must be first-class and constant-time",
);
mustContain(
  "packages/security/src/internal-service-token.ts",
  ["timingSafeEqualAny(presented, internalServiceTokenCandidates())"],
  "the internal service secret must be compared in constant time",
);
mustContain(
  "packages/security/src/timing-safe.ts",
  ["timingSafeEqual(presentedDigest, digest(candidate))", "timingSafeEqual(digest(presented), digest(expected))"],
  "secret comparison must use crypto.timingSafeEqual over fixed-length digests",
);
mustNotContain(
  "packages/security/src/service-client.ts",
  ["=== presented", "presented ===", "=== internalServiceToken()"],
  "the service secret must never be compared with ===",
);

// ── 5. Exhaustive recommendation effects (no default success) ──────────────
mustContain(
  "services/recommendation-svc/src/services/apply-persistence.ts",
  ["const exhaustive: never = recommendation.type", "db.transaction", "AppliedReceipt"],
  "effect application must be compiler-exhaustive, transactional, and receipted",
);
mustNotContain(
  "services/recommendation-svc/src/services/apply-persistence.ts",
  ["default:\n        return { ok: true }"],
  "no default-success arm",
);

// ── 6. Canonical tenant ownership ──────────────────────────────────────────
const v2Schema = readFileSync(
  path.join(ROOT, "packages/db/src/schema/recommendations-v2.ts"),
  "utf8",
);
if (!/tenantId: uuid\("tenant_id"\).notNull\(\)/.test(v2Schema)) {
  failures.push(
    "packages/db/src/schema/recommendations-v2.ts: tenant_id must be NOT NULL (canonical tenant ownership)",
  );
}

// ── 7. One recommendation writer ───────────────────────────────────────────
mustContain(
  "services/brain-svc/src/brain_svc/services/recommendation_generator.py",
  ['"delegated": "profile_recommendations_v2"'],
  "the legacy generator must delegate when the v2 loop is on",
);
mustContain(
  "packages/db/drizzle/0177_reconcile_legacy_recommendations.sql",
  ["superseded_by_v2_id"],
  "legacy rows must be migrated + marked, not left as a competing record",
);

// ── 8. No process-local authoritative corroboration state ──────────────────
mustContain(
  "services/recommendation-svc/src/services/observation-consumer.ts",
  ["observationCorroborations"],
  "corroboration windows must persist in Postgres",
);
mustNotContain(
  "services/recommendation-svc/src/services/observation-consumer.ts",
  ["const emittedTypes = new Map"],
  "no process-local dedup latch",
);

// ── 9. Monitor: no single-session regression; versioned policy ─────────────
mustContain(
  "services/recommendation-svc/src/services/monitor-rules.ts",
  [
    "minSessions",
    "insufficient_sessions",
    "access_barrier_dominant",
    "within_uncertainty",
    "MONITOR_POLICY_VERSION",
  ],
  "regression rules must require multiple sessions, respect uncertainty, and rule out barrier explanations",
);
mustContain(
  "services/mastery-svc/src/mastery_svc/services/mastery_store.py",
  ["access_barrier_count", "independent_obs", "supported_obs"],
  "the knowledge-tracing store must keep supported/independent/barrier evidence distinct",
);

// ── 10. Version-stamped evidence ───────────────────────────────────────────
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  [
    // Phase 4 (AIVO-P1-11) strengthened the pin: the approved revision is read
    // BEFORE planning and travels through the planner, so the persisted
    // version is the revision that actually shaped the plan (plus the UUID
    // revision id as the authoritative, never-fabricated provenance key).
    "profileVersion: adaptivePlan.profileRevision?.profileVersion",
    "profileRevisionId: adaptivePlan.profileRevision?.id ?? null",
    "observedStateVersion: checkpointRow?.version",
  ],
  "every lesson must persist the exact governed-profile + observed-state versions that shaped it",
);

// ── 11. Aggregates: tenant/school scope + suppression + no zero-for-missing ─
mustContain(
  "services/admin-svc/src/lib/district-adaptive-rollup.ts",
  ["suppressSmallCells", "SMALL_CELL_THRESHOLD"],
  "district aggregates must small-cell-suppress",
);
mustContain(
  "services/admin-svc/src/routes/district-adaptive.ts",
  ["forbidden_cross_tenant", "no_school_assignment", '"delayed"'],
  "aggregate serving must be tenant/school scoped and render degraded as delayed, never zero",
);

// ── 12. Design-handoff surface gates (doc 22 §CI) ──────────────────────────
// 12a. No internal jargon in Main Brain customer bundles. Infra terms,
// model acronyms, and env-flag names must never render to families or
// school staff. Scope: the `brain` message namespace in every locale +
// the brain components/pages. (Two pre-existing strings outside the Main
// Brain surface — the ops provisioning `qrIncomplete` env-var hint and the
// StandardsProgress professional "BKT" label — are tracked as MB-12
// residual hardening, not silently grandfathered into this scope.)
const FORBIDDEN_CUSTOMER_TERMS = /JetStream|\bBKT\b|\bDKT\b|canary|AIVO_[A-Z_]+/;
for (const file of readdirSync(path.join(ROOT, "apps/web/messages")).filter((f) =>
  f.endsWith(".json"),
)) {
  const catalog = JSON.parse(
    readFileSync(path.join(ROOT, "apps/web/messages", file), "utf8"),
  );
  if (catalog.brain && FORBIDDEN_CUSTOMER_TERMS.test(JSON.stringify(catalog.brain))) {
    failures.push(
      `apps/web/messages/${file}: \`brain\` namespace leaks internal jargon (JetStream/BKT/DKT/canary/AIVO_* flag names) into customer-facing text`,
    );
  }
}
const brainSurfaceLeaks = gitGrep("JetStream|\\bBKT\\b|\\bDKT\\b|canary|AIVO_[A-Z_]+", [
  "apps/web/src/components/brain/",
  "apps/web/src/lib/api/main-brain.ts",
  "apps/web/src/app/parent/learners/",
  "apps/web/src/app/teacher/students/",
  "apps/web/src/app/therapist/clients/",
  "apps/web/src/app/caregiver/brain/",
  "apps/web/src/app/admin/district/adaptive/",
]);
if (brainSurfaceLeaks.length > 0) {
  failures.push(
    `internal jargon in Main Brain customer surfaces:\n  ${brainSurfaceLeaks.join("\n  ")}`,
  );
}

// 12b. No editable identity/authority fields anywhere in the apps: a form
// input named after an identity claim is a forged-authority vector even
// when the server ignores it.
const editableIdentity = gitGrep('name=["\'](actorRole|tenantId|schoolId)["\']', ["apps/"]);
if (editableIdentity.length > 0) {
  failures.push(
    `editable identity fields in app form inputs:\n  ${editableIdentity.join("\n  ")}`,
  );
}

// 12c. Learner-surface leak audit: any learner-facing string under the
// `brain` namespace must never carry clinical/eligibility/risk vocabulary.
// (No learner brain surface ships yet — MB-11 — but the gate is armed so
// the first learner string added is audited, not trusted.)
const LEARNER_LEAK = /diagnos|\biep\b|functioning|percentile|risk score|regression/i;
for (const file of readdirSync(path.join(ROOT, "apps/web/messages")).filter((f) =>
  f.endsWith(".json"),
)) {
  const catalog = JSON.parse(
    readFileSync(path.join(ROOT, "apps/web/messages", file), "utf8"),
  );
  const brain = catalog.brain ?? {};
  for (const [key, value] of Object.entries(brain)) {
    if (!/learner/i.test(key)) continue;
    if (LEARNER_LEAK.test(JSON.stringify(value))) {
      failures.push(
        `apps/web/messages/${file}: brain.${key} leaks clinical/risk vocabulary into a learner-facing string`,
      );
    }
  }
}

// ── Report ─────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\n✖ ${failures.length} Main Brain invariant violation(s):\n`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error(
    "\nThese are release-blocking (ADR 0011). Fix the regression — do not weaken the gate.\n",
  );
  process.exit(1);
}
console.log("✓ Main Brain closed-loop invariants hold (check-main-brain-invariants)");
