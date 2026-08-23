/**
 * Unit tests for the staging fixture controller
 * (scripts/ops/staging-fixture-controller-core.mts and the CLI seams in
 * scripts/ops/staging-fixture-controller.mts). Everything here runs WITHOUT a
 * network: the HTTP layer is the injectable `ControllerApi` (plus an
 * injectable fetch for the fixture-route wiring), so recording fakes prove:
 *
 *   - idempotent provision (no duplicate learners/invites on re-run),
 *   - drift repair (a missing learner.beta is created exactly once),
 *   - renew rotates a consumed collaboration-invite lease,
 *   - the fixtures capability group converges quiz/homework/lesson-session/
 *     identity-invite/caregiver/therapist with the exact bodies, and the live
 *     wiring (buildFixturesApi) calls the exact BFF routes with the
 *     x-fixture-auth header,
 *   - ops-absent → the honest `fixture-auth:` class; a 404 route → the honest
 *     `staging-test-mode:` class (never a silent pass),
 *   - --only restricts convergence (no unselected mutations; unknown alias
 *     exits 2 with the valid list), and --secrets-out writes the leased raw
 *     tokens 0600 while the manifest stays token-free,
 *   - production hosts AND prod-matching namespaces are rejected before any
 *     API call (structurally, not by flag),
 *   - the emitted manifest passes assertValidManifest and never embeds a
 *     planted secret value (and a poisoned API response is refused),
 *   - the manifest round-trips against journey-fixture.schema.json's required
 *     fields (structural check, no schema library).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runController,
  ProductionRejectionError,
  FixtureRouteDarkError,
  FIXTURE_AUTH_MISSING_DETAIL,
  stagingTestModeDetail,
  parseRequiredState,
  fingerprint,
  scanForSecretLeaks,
} from "../ops/staging-fixture-controller-core.mts";
import { buildFixturesApi, writeSecretsOut } from "../ops/staging-fixture-controller.mts";
import { assertValidManifest, ALIAS_ENV_BRIDGE, isSecretEnvName } from "../../e2e/fixtures/schema.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../ops/staging-fixture-controller.mts");
const REQUIRED_STATE = readFileSync(path.resolve(HERE, "../../e2e/fixtures/required-state.yaml"), "utf8");
const SCHEMA = JSON.parse(
  readFileSync(path.resolve(HERE, "../../e2e/fixtures/journey-fixture.schema.json"), "utf8"),
);

const BASE = "https://staging.aivolearning.com";
const PARENT_EMAIL = "e2e-parent@example.com";
const PARENT_PW = "hunter2-secret-parent-pw";
const FIXTURE_TOKEN = "fixture-shared-secret-value";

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
 * optional groups so the implemented path, the absent path (`fixture-auth:`),
 * and the dark-route path (`staging-test-mode:`) are all provable.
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
    patchPermissions: [],
    putSubjects: [],
    // fixtures capability group (staging /api/__test__ routes)
    mintInvite: [],
    previewInvite: [],
    seedAccount: [],
    quizFixture: [],
    homeworkAssignment: [],
    lessonSession: [],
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
      // REAL parent product route (family capability group) — the raw token
      // is returned only here, exactly like the live 201 response.
      async createCaregiverInvite(session, learnerId, email) {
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

  if (capabilities.fixtures) {
    // The staging /api/__test__ fixture routes, faked at the capability seam.
    api.fixtures = {
      async mintInvite(email, ttlMinutes) {
        calls.mintInvite.push({ email, ttlMinutes });
        const token = `tok-mint-${id("secret")}`;
        return { token, publicRef: id("ref"), expiresAt: new Date(Date.now() + ttlMinutes * 60_000).toISOString(), kind: "identity" };
      },
      async previewInvite(token) {
        calls.previewInvite.push(token);
        return { ok: true, detail: "HTTP 200" };
      },
      async seedAccount(input) {
        calls.seedAccount.push({ ...input });
        const created = ensureAccount(input.email, input.password, input.role) === "created";
        return { userId: account(input.email).userId, created };
      },
      async quizFixture(input) {
        calls.quizFixture.push({ ...input });
        state.quiz = { id: id("quiz"), published: true, assigned: true, submitted: false };
        return { quizId: state.quiz.id, linked: true, published: true, questionCount: 3, submissionsCleared: true };
      },
      async homeworkAssignment(input) {
        calls.homeworkAssignment.push({ ...input });
        return { assignmentId: id("hw"), status: "READY", problemCount: 2 };
      },
      async lessonSession(input) {
        calls.lessonSession.push({ ...input });
        return { sessionId: id("lesson"), status: "CONTENT_READY" };
      },
    };
  }
  if (capabilities.darkFixtures) {
    // The token was provided but every /api/__test__ route answers 404 —
    // exactly what a staging deployment without *_TEST_MODE flags looks like.
    api.fixtures = {
      mintInvite: async () => { throw new FixtureRouteDarkError("identity-svc"); },
      previewInvite: async () => ({ ok: false, detail: "unreachable" }),
      seedAccount: async () => { throw new FixtureRouteDarkError("identity-svc"); },
      quizFixture: async () => { throw new FixtureRouteDarkError("family-svc"); },
      homeworkAssignment: async () => { throw new FixtureRouteDarkError("tutor-svc"); },
      lessonSession: async () => { throw new FixtureRouteDarkError("learning-svc"); },
    };
  }
  if (capabilities.poisonInvites) {
    // Adversarial fake: an API that echoes a secret back as an identifier.
    api.family.createCaregiverInvite = async () => ({
      id: PARENT_PW, // the planted secret value as a resolved id
      publicRef: "ref-poison",
      token: "tok-poison",
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
  }

  return { api, calls, state };
}

function opts(verb, api, { env = plantedEnv(), namespace = "shared-424242-1", base = BASE, platform = "shared", only = undefined } = {}) {
  return [
    { verb, base, namespace, platform, requiredStateText: REQUIRED_STATE, env, only },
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

test("reset re-arms quiz/homework via the fixture routes when the capability exists", async () => {
  // A staging where a suite already SUBMITTED the assigned quiz — reset calls
  // the family-svc quiz-fixture route (which clears submissions) and the
  // tutor-svc homework route with replaceExisting.
  const { api, calls } = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { quiz: { id: "quiz-9", published: true, assigned: true, submitted: true } },
  });
  await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alpha = await api.family.createLearner(session, { firstName: "E2E Alpha", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "E2E Beta", gradeBand: "k2" });

  const result = await runController(...opts("reset", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }));
  assert.deepEqual(calls.quizFixture, [{ teacherEmail: TEACHER_EMAIL, learnerId: alpha.id }], "reset converges via the quiz fixture route with the run's teacher email");
  assert.equal(calls.homeworkAssignment.length, 1);
  assert.equal(calls.homeworkAssignment[0].replaceExisting, true, "reset replaces any existing assignment");
  const entry = entryOf(result.manifest, "quiz.assigned_unsubmitted");
  assert.equal(entry.action, "reset");
  assert.equal(entry.verification.status, "verified");
  assert.equal(entryOf(result.manifest, "homework.ready").verification.status, "verified");
});

// ─────────────────────────────────────────────────────────────────────────────
// converge (mobile E2E delta, gap C): ONE verb with provision + reset + fresh
// per-suite invite leases — the non-PR CI lane's full-convergence entrypoint.
// The failed run's exact shape ("canonical E2E Alpha and E2E Beta do not
// exist; renew cannot create them") must be impossible under converge.
// ─────────────────────────────────────────────────────────────────────────────

test("converge on EMPTY staging provisions accounts/learners AND re-arms content in one pass", async () => {
  const { api, calls } = makeFakeApi({
    capabilities: { fixtures: true },
    // Same caregiver-grant seed as the provision full-convergence test: the
    // grant itself is created out-of-band (product flow), the controller only
    // RESTRICTS it — without one, caregiver.restricted honestly fails.
    seed: { grants: [{ id: "grant-1", relationship: "caregiver", permissions: ["messages"], status: "ACTIVE" }] },
  });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("converge", api, { env }));

  // Provision semantics: missing durable state is created (renew never could).
  assert.equal(calls.createLearner.length, 3, "converge creates alpha + beta + foreign learners when absent");
  assert.equal(entryOf(result.manifest, "learner.alpha").action, "created");
  // Reset semantics: content is re-armed deterministically.
  assert.equal(calls.homeworkAssignment.length, 1);
  assert.equal(calls.homeworkAssignment[0].replaceExisting, true, "converge replaces any existing assignment (reset semantics)");
  assert.equal(entryOf(result.manifest, "quiz.assigned_unsubmitted").action, "reset");
  // Lease semantics: fresh per-suite invites are minted.
  assert.equal(calls.mintInvite.length, 1, "converge leases a fresh identity invite");
  assert.equal(calls.createCollab.length, 1, "converge leases a fresh collaboration invite");
  // Every alias verified in the SAME pass — a selected failed/unresolved
  // alias must block device execution, so nothing may be left unverified.
  for (const entry of result.manifest.entries) {
    assert.equal(entry.verification.status, "verified", `${entry.alias}: ${JSON.stringify(entry.verification)}`);
  }
  assert.deepEqual(result.blockingFailures, []);
  assert.equal(result.audit.outcome, "converged");
});

test("converge is idempotent over durable state and ALWAYS rotates the invite leases", async () => {
  const { api, calls } = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { grants: [{ id: "grant-1", relationship: "caregiver", permissions: ["messages"], status: "ACTIVE" }] },
  });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("converge", api, { env }));
  const createsAfterFirst = calls.createLearner.length;
  const pinsAfterFirst = calls.pinSet.length;
  const collabAfterFirst = calls.createCollab.length;
  const identityAfterFirst = calls.mintInvite.length;

  const second = await runController(...opts("converge", api, { env }));
  assert.equal(calls.createLearner.length, createsAfterFirst, "second converge creates NO new learners");
  assert.equal(calls.pinSet.length, pinsAfterFirst, "second converge does not rewrite the PIN");
  // Invitation reset behavior (acceptance #8): every converge re-leases.
  assert.equal(calls.createCollab.length, collabAfterFirst + 1, "second converge rotates the collaboration invite");
  assert.equal(calls.mintInvite.length, identityAfterFirst + 1, "second converge mints a fresh identity invite");
  assert.equal(entryOf(second.manifest, "learner.alpha").action, "reused");
  assert.equal(entryOf(second.manifest, "invite.collaboration_existing_account").action, "renewed");
  assert.deepEqual(second.blockingFailures, []);
});

test("converge accepts the single MAESTRO_LEARNER_PIN secret (no per-digit secrets required)", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  delete env.MAESTRO_LEARNER_PIN_D1;
  delete env.MAESTRO_LEARNER_PIN_D2;
  delete env.MAESTRO_LEARNER_PIN_D3;
  delete env.MAESTRO_LEARNER_PIN_D4;
  const result = await runController(...opts("converge", api, { env }));
  assert.equal(entryOf(result.manifest, "learner.pin").verification.status, "verified");
});

test("renew stays invitation-lease-only: it never creates missing learners", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  // Parent exists (so a session forms) but NO learners — the exact staging
  // shape of failed run 32614559173.
  await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
  calls.createLearner.length = 0;
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("renew", api, { env }));
  assert.equal(calls.createLearner.length, 0, "renew must not provision — it is a lease verb");
  assert.equal(entryOf(result.manifest, "learner.alpha").verification.status, "failed");
  assert.match(
    entryOf(result.manifest, "learner.alpha").verification.detail ?? "",
    /does not create/,
    "renew reports honestly that it cannot create the missing learner",
  );
});

test("reset without the fixtures capability yields the honest fixture-auth failure class", async () => {
  const { api } = makeFakeApi(); // no fixtures capability, no FIXTURE_AUTH_TOKEN in env
  await runController(...opts("provision", api));
  const result = await runController(...opts("reset", api));
  const entry = entryOf(result.manifest, "quiz.assigned_unsubmitted");
  assert.equal(entry.verification.status, "failed", "never unverified, never silently ok");
  assert.equal(entry.verification.detail, FIXTURE_AUTH_MISSING_DETAIL);
  assert.match(
    entry.verification.detail,
    /^fixture-auth: FIXTURE_AUTH_TOKEN not provided — staging fixture routes stay dark without it \(scripts\/ops\/staging-fixture-controller\.md\)/,
  );
  assert.ok(
    result.blockingFailures.some((f) => f.alias === "quiz.assigned_unsubmitted"),
    "the dark fixture path FAILS the reset verb",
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
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const result = await runController(
    ...opts("provision", api, { platform: "android", namespace: "android-424242-1", env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }),
  );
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
// Honesty of the live capability map — the two machine-readable failure classes
// ─────────────────────────────────────────────────────────────────────────────

const FIXTURE_ALIAS_LIST = [
  "quiz.assigned_unsubmitted",
  "homework.ready",
  "lesson_run.beta_not_started",
  "invite.identity_new_account",
  "caregiver.primary",
  "therapist.primary",
];

test("fixtures capability absent (no FIXTURE_AUTH_TOKEN) fails the six aliases with the fixture-auth class", async () => {
  const { api } = makeFakeApi(); // mirrors bootstrap-mode live: no fixtures group wired
  const result = await runController(...opts("provision", api)); // plantedEnv has no FIXTURE_AUTH_TOKEN
  for (const alias of FIXTURE_ALIAS_LIST) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "failed", `${alias} must be failed, never unverified`);
    assert.equal(entry.verification.detail, FIXTURE_AUTH_MISSING_DETAIL, `${alias} carries the machine-readable fixture-auth class`);
    assert.ok(result.blockingFailures.some((f) => f.alias === alias), `${alias} blocks provision`);
  }
  // caregiver.restricted is blocked BY caregiver.primary and says so.
  const restricted = entryOf(result.manifest, "caregiver.restricted");
  assert.equal(restricted.verification.status, "failed");
  assert.match(restricted.verification.detail, /blocked by caregiver\.primary/);
});

test("a dark /api/__test__ route (404) fails with the staging-test-mode class naming the service flag", async () => {
  const { api } = makeFakeApi({ capabilities: { darkFixtures: true } });
  const result = await runController(...opts("provision", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }));
  const expectations = [
    ["quiz.assigned_unsubmitted", "family-svc", "FAMILY_TEST_MODE"],
    ["homework.ready", "tutor-svc", "TUTOR_TEST_MODE"],
    ["lesson_run.beta_not_started", "learning-svc", "LEARNING_TEST_MODE"],
    ["invite.identity_new_account", "identity-svc", "IDENTITY_TEST_MODE"],
    ["caregiver.primary", "identity-svc", "IDENTITY_TEST_MODE"],
    ["therapist.primary", "identity-svc", "IDENTITY_TEST_MODE"],
  ];
  for (const [alias, svc, flag] of expectations) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "failed", `${alias} must be failed`);
    assert.equal(
      entry.verification.detail,
      `staging-test-mode: ${svc} is not exposing /api/__test__ fixture routes — enable ${flag}=1 and FIXTURE_AUTH_TOKEN in infra/helm/aivo-service/values-staging.yaml`,
      `${alias} names the exact service + helm flag`,
    );
    assert.equal(entry.verification.detail, stagingTestModeDetail(svc), "the exported detail builder matches verbatim");
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures capability present — full convergence with the exact bodies
// ─────────────────────────────────────────────────────────────────────────────

test("provision with the fixtures capability converges every alias with the contract bodies", async () => {
  const { api, calls } = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { grants: [{ id: "grant-1", relationship: "caregiver", permissions: ["messages"], status: "ACTIVE" }] },
  });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("provision", api, { env }));

  const alphaId = entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId;
  const betaId = entryOf(result.manifest, "learner.beta").resolvedIds.learnerId;

  // Exact op bodies per the fixed route contracts.
  assert.deepEqual(calls.quizFixture, [{ teacherEmail: TEACHER_EMAIL, learnerId: alphaId }]);
  assert.deepEqual(calls.homeworkAssignment, [{ learnerId: alphaId }]);
  assert.deepEqual(calls.lessonSession, [{ learnerId: betaId }]);
  assert.equal(calls.mintInvite.length, 1);
  assert.match(calls.mintInvite[0].email, /^e2e-parent\+new-\d+@example\.com$/, "fresh derived recipient per mint");
  assert.equal(calls.mintInvite[0].ttlMinutes, 30, "ttl comes from required-state.yaml leases.inviteTtlMinutes");
  assert.deepEqual(
    calls.seedAccount.map((c) => ({ email: c.email, role: c.role })).sort((a, b) => a.role.localeCompare(b.role)),
    [
      { email: derive(PARENT_EMAIL, "e2e-caregiver"), role: "CAREGIVER" },
      { email: derive(PARENT_EMAIL, "e2e-therapist"), role: "THERAPIST" },
    ],
  );
  assert.equal(calls.previewInvite.length, 1, "the minted identity invite is verified via the real preview route");

  // EVERY alias verified — including the previously dark six and the chained
  // caregiver.restricted — so provision converges with zero blocking failures.
  for (const entry of result.manifest.entries) {
    assert.equal(entry.verification.status, "verified", `${entry.alias}: ${JSON.stringify(entry.verification)}`);
  }
  assert.deepEqual(result.blockingFailures, []);
  assert.equal(result.audit.outcome, "converged");

  // Leased raw tokens surface ONLY via leasedSecrets under the bridge's env
  // names — never inside the manifest.
  const identityEnvName = ALIAS_ENV_BRIDGE["invite.identity_new_account"].find((b) => b.secret).env;
  const collabEnvName = ALIAS_ENV_BRIDGE["invite.collaboration_existing_account"].find((b) => b.secret).env;
  assert.deepEqual(Object.keys(result.leasedSecrets).sort(), [collabEnvName, identityEnvName].sort());
  for (const raw of Object.values(result.leasedSecrets)) {
    assert.ok(raw.startsWith("tok-"), "leased value is the raw token");
    assert.ok(!result.serializedManifest.includes(raw), "raw leased token never appears in the manifest");
  }
  assert.match(entryOf(result.manifest, "invite.identity_new_account").fingerprints[identityEnvName], /^sha256:[0-9a-f]{12}$/);

  // resolvedEnv: the manifest's non-secret env bridge — CI adopts it over the
  // static repo vars so post-provision runs target the canonical records the
  // controller actually converged (ids AND the canonical learner names).
  const renv = result.manifest.resolvedEnv;
  assert.ok(renv, "a fully-converged provision manifest carries resolvedEnv");
  assert.equal(renv.MAESTRO_LEARNER_ID, alphaId);
  assert.equal(renv.MAESTRO_LEARNER2_ID, betaId);
  assert.equal(renv.MAESTRO_LEARNER_NAME, "E2E Alpha");
  assert.equal(renv.MAESTRO_LEARNER_A_NAME, "E2E Alpha");
  assert.equal(renv.MAESTRO_LEARNER_B_NAME, "E2E Beta");
  assert.equal(renv.MAESTRO_FOREIGN_LEARNER_ID, entryOf(result.manifest, "learner.foreign").resolvedIds.learnerId);
  assert.equal(renv.MAESTRO_FOREIGN_LEARNER_NAME, "E2E Foreign Learner");
  assert.equal(renv.MAESTRO_QUIZ_ID, entryOf(result.manifest, "quiz.assigned_unsubmitted").resolvedIds.quizId);
  assert.equal(renv.MAESTRO_ASSIGNMENT_ID, entryOf(result.manifest, "homework.ready").resolvedIds.assignmentId);
  assert.ok(renv.MAESTRO_RESOURCE_SLUG, "resource slug resolved");
  assert.ok(renv.MAESTRO_PRO_SUBJECT, "pro subject resolved");
  assert.ok(renv.MAESTRO_CAREGIVER_UNGRANTED_SECTION, "withheld section resolved");
  for (const key of Object.keys(renv)) {
    assert.ok(!isSecretEnvName(key), `resolvedEnv must never carry a secret-named var (${key})`);
    assert.match(key, /^MAESTRO_[A-Z0-9_]+$/);
  }
  for (const raw of Object.values(result.leasedSecrets)) {
    assert.ok(!Object.values(renv).includes(raw), "no leased token value may appear in resolvedEnv");
  }
});

test("resolvedEnv carries only VERIFIED aliases — a dark run resolves nothing content-bound", async () => {
  const { api } = makeFakeApi(); // no fixtures capability, no FIXTURE_AUTH_TOKEN
  const result = await runController(...opts("provision", api));
  const renv = result.manifest.resolvedEnv ?? {};
  for (const key of ["MAESTRO_QUIZ_ID", "MAESTRO_ASSIGNMENT_ID"]) {
    assert.ok(!(key in renv), `${key} must be absent when its alias failed (got ${renv[key]})`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// --only restriction + --secrets-out
// ─────────────────────────────────────────────────────────────────────────────

test("renew --only invite aliases leases both tokens and excludes everything else without mutations", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("provision", api, { env })); // staging already converged
  const baseline = {
    register: calls.register.length,
    createLearner: calls.createLearner.length,
    pinSet: calls.pinSet.length,
    seedAccount: calls.seedAccount.length,
    quizFixture: calls.quizFixture.length,
    homeworkAssignment: calls.homeworkAssignment.length,
    lessonSession: calls.lessonSession.length,
  };

  const only = ["invite.identity_new_account", "invite.collaboration_existing_account"];
  const result = await runController(...opts("renew", api, { env, only }));

  // Exactly the invite leases moved — nothing else was touched.
  assert.equal(calls.register.length, baseline.register, "--only renew performs no registers");
  assert.equal(calls.createLearner.length, baseline.createLearner);
  assert.equal(calls.pinSet.length, baseline.pinSet);
  assert.equal(calls.seedAccount.length, baseline.seedAccount);
  assert.equal(calls.quizFixture.length, baseline.quizFixture);
  assert.equal(calls.homeworkAssignment.length, baseline.homeworkAssignment);
  assert.equal(calls.lessonSession.length, baseline.lessonSession);

  for (const alias of only) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "verified", `${alias} renewed`);
    assert.equal(entry.action, "renewed");
  }
  const excluded = result.manifest.entries.filter((e) => !only.includes(e.alias));
  assert.equal(excluded.length, result.manifest.entries.length - 2);
  for (const entry of excluded) {
    assert.equal(entry.verification.status, "unverified", `${entry.alias} is excluded, not silently passed`);
    assert.match(entry.verification.reason, /^excluded by --only/);
  }
  assert.deepEqual(result.blockingFailures, [], "excluded aliases never block");

  // Both leased raw tokens are surfaced for --secrets-out, manifest token-free.
  assert.deepEqual(Object.keys(result.leasedSecrets).sort(), ["MAESTRO_COLLAB_INVITE_TOKEN", "MAESTRO_INVITE_TOKEN"]);
  for (const raw of Object.values(result.leasedSecrets)) {
    assert.ok(!result.serializedManifest.includes(raw));
  }
  assert.doesNotThrow(() => assertValidManifest(result.manifest));
});

test("--only with an unknown alias is rejected before any API call (core) and exits 2 with the valid list (CLI)", async () => {
  const { api, calls } = makeFakeApi();
  await assert.rejects(
    runController(...opts("provision", api, { only: ["bogus.alias"] })),
    /unknown alias\(es\): bogus\.alias.*parent\.primary/s,
  );
  assert.equal(calls.register.length, 0, "no API call was made");

  // CLI contract: exit 2 + the valid alias list on stderr (no network happens —
  // argument validation fails before any fetch).
  const res = spawnSync(process.execPath, [CLI, "renew", "--base", BASE, "--only", "bogus.alias"], { encoding: "utf8" });
  assert.equal(res.status, 2);
  assert.match(res.stderr, /unknown alias\(es\): bogus\.alias/);
  assert.match(res.stderr, /invite\.identity_new_account/);
  // And the plain no-args parse path still exits 2 with usage (CLI parses).
  const usage = spawnSync(process.execPath, [CLI], { encoding: "utf8" });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /usage: node --experimental-strip-types scripts\/ops\/staging-fixture-controller\.mts/);
  assert.match(usage.stderr, /--only <a,b,\.\.\.>/);
  assert.match(usage.stderr, /--secrets-out <path>/);
});

test("writeSecretsOut writes an env-format file with mode 600 and refuses newline values", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-secrets-"));
  const file = path.join(dir, "leased.env");
  const n = writeSecretsOut(file, { MAESTRO_INVITE_TOKEN: "tok-abc123", MAESTRO_COLLAB_INVITE_TOKEN: "tok-def456" });
  assert.equal(n, 2);
  assert.equal(statSync(file).mode & 0o777, 0o600, "file mode is 600");
  assert.equal(
    readFileSync(file, "utf8"),
    "MAESTRO_COLLAB_INVITE_TOKEN=tok-def456\nMAESTRO_INVITE_TOKEN=tok-abc123\n",
    "env format, sorted, newline-terminated",
  );
  // Re-write over an existing file keeps 600 (chmod after write).
  writeSecretsOut(file, { MAESTRO_INVITE_TOKEN: "tok-rotated" });
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(readFileSync(file, "utf8"), "MAESTRO_INVITE_TOKEN=tok-rotated\n");
  assert.throws(() => writeSecretsOut(file, { MAESTRO_INVITE_TOKEN: "bad\nvalue" }), /contains a newline/);
});

// ─────────────────────────────────────────────────────────────────────────────
// Live fixture-route wiring — exact routes, bodies, and the shared-secret header
// ─────────────────────────────────────────────────────────────────────────────

test("buildFixturesApi calls the exact BFF /api/__test__ routes with x-fixture-auth and maps 404 to staging-test-mode", async () => {
  const seen = [];
  const answers = {
    "mint-invite": { status: 201, body: { token: "tok-live-1", publicRef: "ref-1", expiresAt: "2026-08-20T12:00:00Z", kind: "identity" } },
    "seed-account": { status: 201, body: { userId: "u-1", created: true } },
    "quiz-fixture": { status: 200, body: { quizId: "q-1", linked: true, published: true, questionCount: 4, submissionsCleared: true } },
    "homework-assignment": { status: 201, body: { assignmentId: "hw-1", status: "READY", problemCount: 2 } },
    "lesson-session": { status: 201, body: { sessionId: "ls-1", status: "CONTENT_READY" } },
  };
  const fakeFetch = async (url, init = {}) => {
    seen.push({ url: String(url), method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body ? JSON.parse(init.body) : null });
    const route = String(url).split("/").pop().split("?")[0];
    const hit = answers[route];
    if (!hit) return new Response(JSON.stringify({}), { status: 200 });
    return new Response(JSON.stringify(hit.body), { status: hit.status });
  };

  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, fakeFetch);
  const minted = await fx.mintInvite("a@example.com", 30);
  assert.deepEqual(minted, { token: "tok-live-1", publicRef: "ref-1", expiresAt: "2026-08-20T12:00:00Z", kind: "identity" });
  await fx.seedAccount({ email: "c@example.com", password: "pw-secret-1", role: "CAREGIVER", name: "E2E Caregiver" });
  await fx.quizFixture({ teacherEmail: "t@example.com", learnerId: "l-1" });
  await fx.homeworkAssignment({ learnerId: "l-1", replaceExisting: true });
  await fx.lessonSession({ learnerId: "l-2" });
  await fx.previewInvite(minted.token);

  const posts = seen.filter((s) => s.method === "POST");
  assert.deepEqual(
    posts.map((s) => s.url),
    [
      `${BASE}/api/bff/identity/api/__test__/mint-invite`,
      `${BASE}/api/bff/identity/api/__test__/seed-account`,
      `${BASE}/api/bff/family/api/__test__/quiz-fixture`,
      `${BASE}/api/bff/tutor/api/__test__/homework-assignment`,
      `${BASE}/api/bff/learning/api/__test__/lesson-session`,
    ],
    "each op hits exactly its contract route through the staging BFF",
  );
  for (const s of posts) {
    assert.equal(s.headers["x-fixture-auth"], FIXTURE_TOKEN, `${s.url} sends the shared-secret header`);
    assert.equal(s.headers["content-type"], "application/json");
  }
  assert.deepEqual(posts[0].body, { email: "a@example.com", ttlMinutes: 30 });
  assert.deepEqual(posts[1].body, { email: "c@example.com", password: "pw-secret-1", role: "CAREGIVER", name: "E2E Caregiver" });
  assert.deepEqual(posts[2].body, { teacherEmail: "t@example.com", learnerId: "l-1" });
  assert.deepEqual(posts[3].body, { learnerId: "l-1", replaceExisting: true });
  assert.deepEqual(posts[4].body, { learnerId: "l-2" });

  // The preview goes to the REAL product route — token in the path, NO fixture header.
  const preview = seen.find((s) => s.url.includes("/api/auth/invite/"));
  assert.equal(preview.url, `${BASE}/api/auth/invite/tok-live-1`);
  assert.equal(preview.headers["x-fixture-auth"], undefined, "the real preview route never receives the shared secret");

  // 404 (test mode off / wrong header) surfaces as FixtureRouteDarkError with
  // the exact staging-test-mode detail.
  const fx404 = buildFixturesApi(BASE, FIXTURE_TOKEN, async () => new Response("not found", { status: 404 }));
  await assert.rejects(fx404.homeworkAssignment({ learnerId: "l-1" }), (err) => {
    assert.ok(err instanceof FixtureRouteDarkError);
    assert.equal(err.svc, "tutor-svc");
    assert.equal(err.message, stagingTestModeDetail("tutor-svc"));
    return true;
  });
});
