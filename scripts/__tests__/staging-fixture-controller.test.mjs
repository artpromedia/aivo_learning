/**
 * Unit tests for the staging fixture controller
 * (scripts/ops/staging-fixture-controller-core.mts). Everything here runs
 * WITHOUT a network: the HTTP layer is the injectable `ControllerApi`, so a
 * recording in-memory fake proves:
 *
 *   - idempotent provision (no duplicate learners/invites on re-run),
 *   - drift repair (a missing learner.beta is created exactly once),
 *   - renew rotates a consumed collaboration-invite lease,
 *   - reset triggers the quiz reset call — or the honest named
 *     `unimplemented-api:` failure when the capability is absent,
 *   - production hosts AND prod-matching namespaces are rejected before any
 *     API call (structurally, not by flag),
 *   - the emitted manifest passes assertValidManifest and never embeds a
 *     planted secret value (and a poisoned API response is refused),
 *   - the manifest round-trips against journey-fixture.schema.json's required
 *     fields (structural check, no schema library).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runController,
  ProductionRejectionError,
  parseRequiredState,
  fingerprint,
  scanForSecretLeaks,
} from "../ops/staging-fixture-controller-core.mts";
import { assertValidManifest } from "../../e2e/fixtures/schema.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REQUIRED_STATE = readFileSync(path.resolve(HERE, "../../e2e/fixtures/required-state.yaml"), "utf8");
const SCHEMA = JSON.parse(
  readFileSync(path.resolve(HERE, "../../e2e/fixtures/journey-fixture.schema.json"), "utf8"),
);

const BASE = "https://staging.aivolearning.com";
const PARENT_EMAIL = "e2e-parent@example.com";
const PARENT_PW = "hunter2-secret-parent-pw";

/** Planted secrets — none of these values may ever appear in a manifest. */
function plantedEnv(extra = {}) {
  return {
    E2E_STAGING_PARENT_EMAIL: PARENT_EMAIL,
    E2E_STAGING_PARENT_PASSWORD: PARENT_PW,
    MAESTRO_PARENT_PASSWORD: "hunter2-secret-maestro-pw",
    MAESTRO_LEARNER_PIN: "4321",
    MAESTRO_LEARNER_PIN_D1: "4",
    MAESTRO_LEARNER_PIN_D2: "3",
    MAESTRO_LEARNER_PIN_D3: "2",
    MAESTRO_LEARNER_PIN_D4: "1",
    MAESTRO_TEACHER_PASSWORD: "hunter2-secret-teacher-pw",
    GITHUB_REPOSITORY: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY",
    GITHUB_RUN_ID: "424242",
    GITHUB_RUN_ATTEMPT: "1",
    ...extra,
  };
}

const derive = (email, tag) => {
  const [local, domain] = email.split("@");
  return `${local}+${tag}@${domain}`;
};
const FOREIGN_EMAIL = derive(PARENT_EMAIL, "e2e-foreign");
const COLLAB_EMAIL = derive(PARENT_EMAIL, "e2e-collab");
const TEACHER_EMAIL = derive(PARENT_EMAIL, "e2e-teacher");

/**
 * Recording in-memory fake of the staging API. `capabilities` toggles the
 * optional groups so both the implemented and the absent (`unimplemented-api:`)
 * paths are provable.
 */
function makeFakeApi({ capabilities = {}, seed = {} } = {}) {
  let nextId = 1;
  const id = (p) => `${p}-${String(nextId++).padStart(4, "0")}`;
  const uuidish = (p) => `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;

  const state = {
    // email -> { userId, tenantId, password, role, learners: [] }
    accounts: new Map(),
    invites: [], // { id, publicRef, status, relationship, recipientEmail, expiresAt }
    grants: [], // { id, relationship, permissions, status }
    quiz: seed.quiz ?? null, // { id, published, assigned, submitted }
    pinConfigured: new Set(),
    plans: ["free", "pro", "premium"],
    subjects: { selectable: ["math", "reading"], selected: [] },
    resourceSlugs: ["building-reading-stamina-at-home", "talking-about-feelings"],
    ...seed.state,
  };
  const calls = {
    register: [],
    createLearner: [],
    pinSet: [],
    createCollab: [],
    removeInvite: [],
    quizReset: [],
    homeworkReset: [],
    lessonRunReset: [],
    patchPermissions: [],
    putSubjects: [],
  };

  const account = (email) => state.accounts.get(email);
  const bySession = (session) => {
    for (const acc of state.accounts.values()) if (acc.userId === session.userId) return acc;
    throw new Error("fake: unknown session");
  };
  const ensureAccount = (email, password, role) => {
    if (!state.accounts.has(email)) {
      state.accounts.set(email, { userId: uuidish("u"), tenantId: uuidish("t"), password, role, learners: [] });
      return "created";
    }
    return "exists";
  };
  // Pre-seed (idempotence tests start from an already-converged staging).
  for (const s of seed.accounts ?? []) {
    ensureAccount(s.email, s.password, s.role ?? "PARENT");
    const acc = account(s.email);
    for (const l of s.learners ?? []) acc.learners.push({ ...l });
  }
  for (const inv of seed.invites ?? []) state.invites.push({ ...inv });
  for (const g of seed.grants ?? []) state.grants.push({ ...g });
  for (const p of seed.pinConfigured ?? []) state.pinConfigured.add(p);

  const api = {
    family: {
      async register(email, password, name, role) {
        calls.register.push({ email, role });
        return ensureAccount(email, password, role);
      },
      async login(email, password) {
        const acc = account(email);
        if (!acc || acc.password !== password) throw new Error("HTTP 401");
        return { userId: acc.userId, tenantId: acc.tenantId, cookie: "aivo_session=fake" };
      },
      async tokenSignIn(email, password) {
        const acc = account(email);
        if (!acc || acc.password !== password) return { ok: false, detail: "HTTP 401" };
        return { ok: true, role: acc.role, detail: `role=${acc.role}` };
      },
      async usersMe() {
        return { ok: true, detail: "HTTP 200" };
      },
      async listLearners(session) {
        return bySession(session).learners.map((l) => ({ ...l }));
      },
      async canonicalLearnerIds(session) {
        return new Set(bySession(session).learners.filter((l) => l.canonical !== false).map((l) => l.id));
      },
      async createLearner(session, input) {
        calls.createLearner.push({ ...input });
        const learner = { id: uuidish("l"), firstName: input.firstName, gradeBand: input.gradeBand, setupComplete: true, canonical: true };
        bySession(session).learners.push(learner);
        return { ...learner };
      },
    },
    pin: {
      async set(session, learnerId, pin) {
        calls.pinSet.push({ learnerId, pin });
        state.pinConfigured.add(learnerId);
      },
      async configured(session, learnerId) {
        return state.pinConfigured.has(learnerId);
      },
    },
    invites: {
      async createCollab(session, learnerId, email) {
        const invite = {
          id: id("inv"),
          publicRef: id("ref"),
          status: "PENDING",
          relationship: "caregiver",
          recipientEmail: email,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        };
        state.invites.push(invite);
        const token = `tok-${id("secret")}`;
        calls.createCollab.push({ learnerId, email, token });
        return { id: invite.id, publicRef: invite.publicRef, token, expiresAt: invite.expiresAt };
      },
      async list() {
        return state.invites.map((i) => ({ ...i }));
      },
      async remove(session, inviteId) {
        calls.removeInvite.push(inviteId);
        state.invites = state.invites.filter((i) => i.id !== inviteId);
      },
    },
    grants: {
      async list() {
        return state.grants.map((g) => ({ ...g }));
      },
      async patchPermissions(session, grantId, permissions) {
        calls.patchPermissions.push({ grantId, permissions });
        const g = state.grants.find((x) => x.id === grantId);
        if (g) g.permissions = permissions;
      },
    },
    billing: {
      async planIds() {
        return [...state.plans];
      },
      async subjects() {
        return { selectable: [...state.subjects.selectable], selected: [...state.subjects.selected] };
      },
      async putSubjects(session, learnerId, subjects) {
        calls.putSubjects.push({ learnerId, subjects });
        state.subjects.selected = subjects;
      },
    },
    resources: {
      async slugs() {
        return [...state.resourceSlugs];
      },
    },
    audit: {
      async post() {
        return true;
      },
    },
  };

  if (capabilities.quiz) {
    api.quiz = {
      async status() {
        return state.quiz ? { ...state.quiz } : null;
      },
      async createAssigned() {
        state.quiz = { id: id("quiz"), published: true, assigned: true, submitted: false };
        return { id: state.quiz.id };
      },
      async reset(session, quizId) {
        calls.quizReset.push(quizId);
        if (state.quiz) state.quiz.submitted = false;
      },
    };
  }
  if (capabilities.caregiverAccount) {
    api.caregiverAccount = {
      async ensure(email, password) {
        const created = ensureAccount(email, password, "CAREGIVER") === "created";
        return { userId: account(email).userId, created };
      },
    };
  }
  if (capabilities.poisonInvites) {
    // Adversarial fake: an API that echoes a secret back as an identifier.
    api.invites.createCollab = async () => ({
      id: PARENT_PW, // the planted secret value as a resolved id
      publicRef: "ref-poison",
      token: "tok-poison",
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
  }

  return { api, calls, state };
}

function opts(verb, api, { env = plantedEnv(), namespace = "shared-424242-1", base = BASE, platform = "shared" } = {}) {
  return [
    { verb, base, namespace, platform, requiredStateText: REQUIRED_STATE, env },
    { api },
  ];
}

const entryOf = (manifest, alias) => manifest.entries.find((e) => e.alias === alias);

// ─────────────────────────────────────────────────────────────────────────────
// Idempotent convergence
// ─────────────────────────────────────────────────────────────────────────────

test("re-running provision against already-converged state creates no duplicates", async () => {
  const { api, calls } = makeFakeApi();

  const first = await runController(...opts("provision", api));
  const createsAfterFirst = calls.createLearner.length;
  const invitesAfterFirst = calls.createCollab.length;
  const pinsAfterFirst = calls.pinSet.length;
  assert.equal(createsAfterFirst, 3, "first run creates alpha + beta + foreign learners");
  assert.equal(entryOf(first.manifest, "learner.alpha").action, "created");
  assert.equal(entryOf(first.manifest, "learner.beta").action, "created");

  const second = await runController(...opts("provision", api));
  assert.equal(calls.createLearner.length, createsAfterFirst, "re-run creates NO new learners");
  assert.equal(calls.createCollab.length, invitesAfterFirst, "re-run mints NO new invite (pending lease inside TTL is reused)");
  assert.equal(calls.pinSet.length, pinsAfterFirst, "re-run does not rewrite the PIN");
  assert.equal(entryOf(second.manifest, "learner.alpha").action, "reused");
  assert.equal(entryOf(second.manifest, "learner.beta").action, "reused");
  assert.equal(entryOf(second.manifest, "parent.primary").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.alpha").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.beta").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.pin").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.foreign").verification.status, "verified");
});

test("drift repair: missing learner.beta is created exactly once, alpha untouched", async () => {
  const { api, calls } = makeFakeApi();
  // Seed a staging that already has parent + alpha (canonical) but NO beta.
  await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await api.family.createLearner(session, { firstName: "E2E Alpha", gradeBand: "g35" });
  calls.createLearner.length = 0;
  calls.register.length = 0;

  const result = await runController(...opts("provision", api));
  const betaCreates = calls.createLearner.filter((c) => c.firstName === "E2E Beta");
  assert.equal(betaCreates.length, 1, "exactly one create for learner.beta");
  assert.equal(betaCreates[0].gradeBand, "k2", "beta uses its canonical grade band");
  assert.equal(calls.createLearner.filter((c) => c.firstName === "E2E Alpha").length, 0, "alpha is reused, not recreated");
  assert.equal(entryOf(result.manifest, "learner.alpha").action, "reused");
  assert.equal(entryOf(result.manifest, "learner.beta").action, "created");
  assert.equal(entryOf(result.manifest, "learner.beta").verification.status, "verified");
});

// ─────────────────────────────────────────────────────────────────────────────
// renew / reset
// ─────────────────────────────────────────────────────────────────────────────

test("renew rotates a consumed collaboration-invite lease (fresh token minted)", async () => {
  const { api, calls } = makeFakeApi({
    seed: {
      invites: [
        {
          id: "inv-consumed",
          publicRef: "ref-consumed",
          status: "ACCEPTED", // consumed by a previous suite
          relationship: "caregiver",
          recipientEmail: COLLAB_EMAIL,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        },
      ],
    },
  });
  // Converge accounts/learners once so renew has a resolvable learner.alpha.
  await runController(...opts("provision", api));
  calls.createCollab.length = 0;

  const result = await runController(...opts("renew", api));
  assert.equal(calls.createCollab.length, 1, "renew mints exactly one fresh collaboration invite");
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.action, "renewed");
  assert.equal(entry.verification.status, "verified");
  assert.match(entry.fingerprints.MAESTRO_COLLAB_INVITE_TOKEN ?? "", /^sha256:[0-9a-f]{12}$/);
  const minted = calls.createCollab[0].token;
  assert.ok(!result.serializedManifest.includes(minted), "raw invite token never appears in the manifest");
  // Lease expiry is extended: recomputed from now + ttlMinutes.
  assert.ok(Date.parse(result.manifest.lease.expiresAt) > Date.now(), "renewed lease expiry is in the future");
});

test("reset unsubmits a submitted quiz when the capability exists", async () => {
  // A staging where a suite already SUBMITTED the assigned quiz.
  const { api, calls } = makeFakeApi({
    capabilities: { quiz: true },
    seed: { quiz: { id: "quiz-9", published: true, assigned: true, submitted: true } },
  });
  await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await api.family.createLearner(session, { firstName: "E2E Alpha", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "E2E Beta", gradeBand: "k2" });

  const result = await runController(...opts("reset", api));
  assert.deepEqual(calls.quizReset, ["quiz-9"], "reset triggers the quiz reset call");
  const entry = entryOf(result.manifest, "quiz.assigned_unsubmitted");
  assert.equal(entry.action, "reset");
  assert.equal(entry.verification.status, "verified");
});

test("reset without a quiz API yields the honest named unimplemented-api failure", async () => {
  const { api } = makeFakeApi(); // no quiz capability — like live staging today
  await runController(...opts("provision", api));
  const result = await runController(...opts("reset", api));
  const entry = entryOf(result.manifest, "quiz.assigned_unsubmitted");
  assert.equal(entry.verification.status, "failed", "never unverified, never silently ok");
  assert.match(entry.verification.detail, /^unimplemented-api:/);
  assert.match(entry.verification.detail, /teacher-quizzes\.ts/, "failure names the exact service route file");
  assert.ok(
    result.blockingFailures.some((f) => f.alias === "quiz.assigned_unsubmitted"),
    "the unimplemented reset FAILS the reset verb",
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Production rejection — both axes, before any API call
// ─────────────────────────────────────────────────────────────────────────────

test("production host is rejected before any API call", async () => {
  const { api, calls } = makeFakeApi();
  await assert.rejects(
    runController(...opts("provision", api, { base: "https://app.aivolearning.com" })),
    ProductionRejectionError,
  );
  assert.equal(calls.register.length, 0, "no API call was made");
  // Subdomain of a production host is also rejected.
  await assert.rejects(
    runController(...opts("verify", api, { base: "https://x.api.aivolearning.com" })),
    ProductionRejectionError,
  );
});

test("prod-matching namespace is rejected before any API call", async () => {
  const { api, calls } = makeFakeApi();
  for (const namespace of ["aivo-prod-shared", "prod-android-1", "eu-production-2"]) {
    await assert.rejects(runController(...opts("provision", api, { namespace })), ProductionRejectionError);
  }
  assert.equal(calls.register.length, 0, "no API call was made");
});

test("a contract without rejection rules fails closed", () => {
  assert.throws(
    () => parseRequiredState("schemaVersion: 1\nrevision: r2026-08-20.1\nenvironment: staging\n"),
    /refusing to run without production-rejection rules/,
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Manifest validity + secret hygiene
// ─────────────────────────────────────────────────────────────────────────────

test("emitted manifest passes assertValidManifest and contains no planted secret", async () => {
  const env = plantedEnv();
  const { api } = makeFakeApi();
  const result = await runController(...opts("provision", api, { env }));

  assert.doesNotThrow(() => assertValidManifest(result.manifest));

  for (const [name, value] of Object.entries(env)) {
    if (!/PASSWORD|TOKEN|PIN|SECRET/i.test(name)) continue;
    // Single characters (per-digit PIN vars) appear in any JSON by chance; the
    // scanner's ≥4 threshold applies. The FULL pin is asserted below.
    if (value.length < 4) continue;
    assert.ok(!result.serializedManifest.includes(value), `${name} value must not appear in the manifest`);
  }
  assert.ok(!result.serializedManifest.includes("4321"), "the assembled 4-digit PIN must not appear in the manifest");
  // Fingerprints are present INSTEAD of values, in the sealed format.
  const parent = entryOf(result.manifest, "parent.primary");
  assert.match(parent.fingerprints.MAESTRO_PARENT_PASSWORD, /^sha256:[0-9a-f]{12}$/);
  assert.equal(parent.fingerprints.MAESTRO_PARENT_PASSWORD, fingerprint(env.MAESTRO_PARENT_PASSWORD));
});

test("a poisoned API response embedding a secret is refused (self-check)", async () => {
  const { api } = makeFakeApi({ capabilities: { poisonInvites: true } });
  await assert.rejects(runController(...opts("provision", api)), /SECRET LEAK REFUSAL/);
  // And the scanner primitive itself:
  const leaks = scanForSecretLeaks(`{"x":"${PARENT_PW}"}`, plantedEnv());
  assert.deepEqual(leaks.sort(), ["E2E_STAGING_PARENT_PASSWORD"]);
  assert.deepEqual(scanForSecretLeaks('{"x":"clean"}', plantedEnv()), []);
});

// ─────────────────────────────────────────────────────────────────────────────
// Round-trip against journey-fixture.schema.json (structural, no library)
// ─────────────────────────────────────────────────────────────────────────────

test("manifest JSON round-trips against journey-fixture.schema.json required fields", async () => {
  const { api } = makeFakeApi({ capabilities: { caregiverAccount: true } });
  const result = await runController(...opts("provision", api, { platform: "android", namespace: "android-424242-1" }));
  const m = JSON.parse(result.serializedManifest); // the round-trip

  // Top-level required + no unknown keys (schema has additionalProperties:false).
  for (const key of SCHEMA.required) assert.ok(key in m, `manifest missing required "${key}"`);
  for (const key of Object.keys(m)) assert.ok(key in SCHEMA.properties, `manifest has unknown key "${key}"`);

  // schemaVersion const, revision pattern, environment enum.
  assert.equal(m.schemaVersion, SCHEMA.properties.schemaVersion.const);
  assert.match(m.fixtureRevision, new RegExp(SCHEMA.properties.fixtureRevision.pattern));
  assert.ok(SCHEMA.properties.environment.enum.includes(m.environment));

  // Lease required fields + platform enum.
  const leaseSchema = SCHEMA.properties.lease;
  for (const key of leaseSchema.required) assert.ok(key in m.lease, `lease missing "${key}"`);
  assert.ok(leaseSchema.properties.platform.enum.includes(m.lease.platform));

  // Entries: required fields, alias/action enums, verification oneOf shapes,
  // fingerprint pattern — all read from the schema file, not hardcoded.
  const entrySchema = SCHEMA.properties.entries.items;
  assert.ok(m.entries.length >= SCHEMA.properties.entries.minItems);
  const fpPattern = new RegExp(entrySchema.properties.fingerprints.additionalProperties.pattern);
  for (const entry of m.entries) {
    for (const key of entrySchema.required) assert.ok(key in entry, `entry ${entry.alias} missing "${key}"`);
    assert.ok(entrySchema.properties.alias.enum.includes(entry.alias), `alias "${entry.alias}" not in schema enum`);
    assert.ok(entrySchema.properties.action.enum.includes(entry.action));
    if (entry.verification.status === "unverified") {
      assert.equal(typeof entry.verification.reason, "string");
    } else {
      assert.ok(["verified", "failed"].includes(entry.verification.status));
      assert.equal(typeof entry.verification.detail, "string");
    }
    for (const fp of Object.values(entry.fingerprints)) assert.match(fp, fpPattern);
    for (const idKey of Object.keys(entry.resolvedIds)) {
      assert.ok(!/password|token|pin|secret|cookie|authorization/i.test(idKey), `resolvedIds key "${idKey}" is secret-named`);
    }
  }

  // Cleanup status enum.
  assert.ok(SCHEMA.properties.cleanup.properties.status.enum.includes(m.cleanup.status));

  // Schema enum and the controller's alias vocabulary must be in lockstep:
  // every schema alias appears in the manifest exactly once.
  const seen = m.entries.map((e) => e.alias).sort();
  assert.deepEqual(seen, [...entrySchema.properties.alias.enum].sort());
});

// ─────────────────────────────────────────────────────────────────────────────
// Honesty of the live capability map
// ─────────────────────────────────────────────────────────────────────────────

test("aliases without a reachable API fail with named unimplemented-api reasons on provision", async () => {
  const { api } = makeFakeApi(); // mirrors live capabilities: no quiz/homework/lessonRun/identityInvite/caregiver/therapist
  const result = await runController(...opts("provision", api));
  for (const alias of [
    "quiz.assigned_unsubmitted",
    "homework.ready",
    "lesson_run.beta_not_started",
    "invite.identity_new_account",
    "caregiver.primary",
    "therapist.primary",
  ]) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "failed", `${alias} must be failed, never unverified`);
    assert.match(entry.verification.detail, /^unimplemented-api:/, `${alias} carries the machine-readable reason`);
    assert.ok(result.blockingFailures.some((f) => f.alias === alias), `${alias} blocks provision`);
  }
  // caregiver.restricted is blocked BY caregiver.primary and says so.
  const restricted = entryOf(result.manifest, "caregiver.restricted");
  assert.equal(restricted.verification.status, "failed");
  assert.match(restricted.verification.detail, /blocked by caregiver\.primary/);
});
