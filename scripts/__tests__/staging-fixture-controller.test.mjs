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
  runController as runControllerWithRealWaits,
  ProductionRejectionError,
  FixtureRouteDarkError,
  LearnerTeamNotOwnerError,
  FIXTURE_AUTH_MISSING_DETAIL,
  stagingTestModeDetail,
  parseRequiredState,
  parseYamlSubset,
  REARMED_RESOURCES,
  REPEATABLE_LEASE_RESOURCES,
  aliasBlocksVerb,
  ALIAS_WRITE_LEASES,
  isLegacyDebrisName,
  fingerprint,
  scanForSecretLeaks,
  curriculumDocumentDeleteOutcome,
  curriculumDocumentDeleteCandidates,
  curriculumUnassignedArchiveOutcome,
  curriculumSupersededPublicationCandidates,
  CURRICULUM_FIXTURE_FILENAME,
  CURRICULUM_DOCUMENT_DELETE_LIMIT,
  lessonStartRefusal,
} from "../ops/staging-fixture-controller-core.mts";
import {
  buildFixturesApi,
  buildLiveApi,
  buildSanitizedDiagnostics,
  parseReserveRejections,
  describeUpstreamError,
  writeSecretsOut,
  createHttpTransport,
  formatRequestLedger,
  FIXTURE_ROUTE_REPLAY,
  learnerOperationKey,
  LESSON_SHELL_PREPARE_REQUEST_TIMEOUT_MS,
  LESSON_SHELL_PREPARE_GATE_RETRIES,
  LESSON_SHELL_PREPARE_GATE_RETRY_WAIT_MS,
  LESSON_SHELL_PREPARE_PREPARING_RETRY_WAIT_MS,
  PrepareRefusedError,
  parsePrepareRefusal,
  describePrepareRefusal,
  prepareRefusalHint,
} from "../ops/staging-fixture-controller.mts";
import { HttpRetryError } from "../ops/http-retry-policy.mts";
import { InMemoryLeaseStore, readerSlotResource, scopedLeaseStore } from "../ops/fixture-lease.mts";
import { controllerEnv, resolveFamily } from "../ci/fixture-family.mjs";
import { assertValidManifest, ALIAS_ENV_BRIDGE, FIXTURE_ALIASES, isSecretEnvName } from "../../e2e/fixtures/schema.ts";

/**
 * The controller waits between polls: 2 s before it reads baseline readiness
 * again, a poll interval while curriculum parses, a back-off while a lease is
 * held. Against the fake API there is nothing to wait for, and a run that did
 * not inject its own `sleep` used to sit out the real 2 s readiness wait. With
 * 260 cases that was about ten minutes of sleeping per CI run.
 *
 * A run here gets a wait capped at WAIT_CAP_MS unless the test supplies its
 * own `sleep`. The cap changes how long a wait lasts and nothing else: the
 * controller still waits where it waited and still polls as often. A run
 * that passes an abort signal keeps the controller's own waits, because what
 * a wait does when it is aborted is the behaviour under test there.
 */
const WAIT_CAP_MS = 2;
const cappedWait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, Math.min(milliseconds, WAIT_CAP_MS)));
const runController = (options, deps = {}) =>
  runControllerWithRealWaits(options, deps.signal || deps.sleep ? deps : { ...deps, sleep: cappedWait });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../ops/staging-fixture-controller.mts");
const REQUIRED_STATE = readFileSync(path.resolve(HERE, "../../e2e/fixtures/required-state.yaml"), "utf8");
const SCHEMA = JSON.parse(
  readFileSync(path.resolve(HERE, "../../e2e/fixtures/journey-fixture.schema.json"), "utf8"),
);
const OFFER = JSON.parse(
  readFileSync(path.resolve(HERE, "../../packages/billing-entitlements/fixtures/offers/offer.2026-11-22.1.json"), "utf8"),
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
    MAESTRO_CARE_TEAM_INVITE_EMAIL: "maestro-care-team-invite@example.test",
    GITHUB_REPOSITORY: "artpromedia/aivo_learning",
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
    invites: [], // { id, publicRef, status, relationship, recipientEmail, recipientUserId, rawToken, expiresAt }
    grants: [], // { id, relationship, permissions, status: 'ACCEPTED'|..., userId } — PRODUCTION vocabulary
    quiz: seed.quiz ?? null, // { id, published, assigned, submitted }
    pinConfigured: new Set(),
    plans: ["free", "pro", "premium"],
    // PRODUCTION-LIKE billing: NO plan assignment exists until the staging
    // entitlement fixture converges one; subject options carry {id,name}
    // like the real subjects API, and nothing is selectable off-Pro.
    planCanonical: null, // canonical learner_plan_assignments planId (null = free ladder)
    planLocal: null, // web-local assignment planId
    planCanonicalByLearner: new Map(),
    planLocalByLearner: new Map(),
    focusGranted: new Set(seed.state?.focusGranted ?? []),
    // family-svc lists a learner's 20 most recent lesson sessions, newest
    // first — the parent Sessions screen renders exactly that window.
    parentSessionsWindow: seed.state?.parentSessionsWindow ?? 20,
    // tutor-svc effective availability per tutor key (D02 content state);
    // production-like default: the contract tutor's content is qualified.
    tutorContent: {},
    // The gradeBand the family learner detail reports (what the app sends).
    learnerGradeBand: seed.state?.learnerGradeBand ?? "3-5",
    subjectCatalog: [
      // The canonical contract selects music so cadence (the expansion tutor
      // the entry-check journey opens) is unlocked for learner.alpha.
      { id: "music", name: "Music" },
      { id: "science", name: "Science" },
      { id: "coding", name: "Coding" },
    ],
    selectedSubjectIds: [],
    // PRODUCTION-LIKE readiness: a freshly created learner has NO submitted
    // assessment and NO baseline row — only the readiness fixture op (or a
    // seeded readiness entry) makes setupComplete read true on the roster.
    readiness: new Map(), // learnerId -> true (assessed+baselined)
    baselineProfiles: new Set(),
    parentAssessmentAnswers: new Map(),
    parentAssessmentSubmitted: new Set(),
    // learnerId set with an ACTIVE COPPA guardian consent. PRODUCTION-LIKE:
    // canonical readiness fails closed on required_guardian_consent without it.
    guardianConsent: new Set(),
    baselineReadinessOverride: null,
    therapistLinks: [], // { learnerId, email, userId, status: 'ACCEPTED' } (learner_therapists)
    resourceSlugs: ["building-reading-stamina-at-home", "talking-about-feelings"],
    // PRODUCTION-LIKE account language: the live route resolves its store
    // from the TRANSPORT (cookie → identity-svc store, Bearer → web-local
    // twin), so the fake keeps one value per transport. null = no stored row.
    // Run 33355540887's miss: the device poison lived ONLY in the native
    // store while the web store answered "no stored row".
    uiLocaleNative: null,
    uiLocaleWeb: null,
    // The parent's in-app inbox as comms-svc would list it: every row the
    // in-app-notification fixture creates lands here, so the inbox-depth
    // top-up can be proven to run once, not on every converge.
    notifications: [], // { id, title, learnerId, link, readAt }
    // learnerId -> the learner's latest music entry-check session (or absent):
    // completed/skipped/open — any row hides the fresh offer. Seeded via
    // seed.state.entryChecks = new Map([[learnerId, {status}]]).
    entryChecks: new Map(),
    ...seed.state,
  };
  const calls = {
    register: [],
    createLearner: [],
    pinSet: [],
    createCollab: [],
    removeInvite: [],
    listInvites: [],
    patchPermissions: [],
    revokeGrant: [],
    removeLearner: [],
    putSubjects: [],
    acceptInvite: [],
    teamInvite: [],
    teamRemove: [],
    languageSet: [],
    // fixtures capability group (staging /api/__test__ routes)
    mintInvite: [],
    previewInvite: [],
    seedAccount: [],
    quizFixture: [],
    teacherClassroom: [],
    iepCaseManager: [],
    iepOpenDraft: [],
    therapySession: [],
    homeworkAssignment: [],
    lessonSession: [],
    lessonShellPrepare: [],
    lessonShellComplete: [],
    tutorAvailability: [],
    notification: [],
    brainState: [],
    baselineProfile: [],
    learnerReadiness: [],
    proEntitlement: [],
    proEntitlementLocal: [],
    assessmentSectionSaved: [],
    assessmentSubmitted: [],
    parentAssessmentWrites: [],
    baselineReadiness: [],
    guardianConsentGrant: [],
    teamEntitlements: [],
    focusEntitlement: [],
    lessonReserveDepth: [],
    lessonPinnedAlpha: [],
    entryCheckReset: [],
  };

  const account = (email) => state.accounts.get(email);
  const bySession = (session) => {
    for (const acc of state.accounts.values()) if (acc.userId === session.userId) return acc;
    throw new Error("fake: unknown session");
  };
  const ensureAccount = (email, password, role) => {
    if (!state.accounts.has(email)) {
      state.accounts.set(email, { email, userId: uuidish("u"), tenantId: uuidish("t"), password, role, learners: [] });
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
  for (const r of seed.readiness ?? []) state.readiness.set(r, true);

  // The default catalogue grant a caregiver acceptance produces (subset —
  // includes the dashboard baseline and the reports section key the
  // restriction removes).
  const DEFAULT_CAREGIVER_PERMISSIONS = [
    "caregiver.dashboard.view",
    "caregiver.progress.view",
    "caregiver.assignments.view",
    "caregiver.goals.view",
    "caregiver.reports.view",
  ];

  const effectivePlan = (learnerId) =>
    learnerId === undefined ? state.planCanonical ?? "free" : state.planCanonicalByLearner.get(learnerId) ?? "free";

  const assertCaregiverSeat = (learnerId, excludeInvitationId) => {
    if (!capabilities.enforceCaregiverSeats) return;
    const limit = effectivePlan(learnerId) === "pro" ? 1 : 0;
    const active = state.grants.filter((g) =>
      g.learnerId === learnerId && g.relationship === "caregiver" && ["ACCEPTED", "PENDING", "SUSPENDED"].includes(g.status));
    const pending = state.invites.filter((i) =>
      i.learnerId === learnerId && i.id !== excludeInvitationId && i.status === "PENDING");
    if (active.length + pending.length >= limit) throw new Error("HTTP 409 policy.denied_seat_limit");
  };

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
      async tokenSession(email, password) {
        const acc = account(email);
        if (!acc || acc.password !== password) throw new Error("native token sign-in failed: HTTP 401");
        return { userId: acc.userId, tenantId: acc.tenantId, accessToken: `tok-access-${acc.userId}` };
      },
      async verifiedInvitationRecipient(session, email) {
        const acc = bySession(session);
        return acc.email === email && acc.emailVerified === true;
      },
      async usersMe() {
        return { ok: true, detail: "HTTP 200" };
      },
      // PRODUCTION-LIKE: the roster wires split the stored name exactly like
      // apps/web api/parent/learners ("Alpha E2E" → firstName "Alpha",
      // lastName "E2E") — matching a full alias name against bare firstName
      // must fail here just like it failed live in lane #181.
      async listLearners(session) {
        // PRODUCTION-LIKE: setupComplete derives from the evidence rows
        // (readiness map), exactly like the roster derives it from
        // resolveSetupState — never from a stored boolean on the learner.
        return bySession(session).learners.map((l) => {
          const parts = String(l.firstName ?? "").trim().split(/\s+/).filter(Boolean);
          return {
            ...l,
            firstName: parts[0] ?? "",
            lastName: parts.slice(1).join(" "),
            setupComplete: state.readiness.get(l.id) === true,
          };
        });
      },
      async baselineReadiness(session, learnerId) {
        const submitted = state.parentAssessmentSubmitted.has(learnerId);
        const consented = state.guardianConsent.has(learnerId);
        const readiness = state.baselineReadinessOverride ?? {
          status: submitted && consented ? "ready" : "waiting_for_required_inputs",
          canStart: submitted && consented,
          blockerCodes: [
            ...(!submitted ? ["required_assessment_incomplete"] : []),
            ...(!consented ? ["required_guardian_consent"] : []),
          ],
        };
        calls.baselineReadiness.push({ learnerId, ...readiness });
        return readiness;
      },
      async guardianConsentActive(session, learnerId) {
        assert.ok(bySession(session).learners.some((learner) => learner.id === learnerId));
        return state.guardianConsent.has(learnerId);
      },
      async grantGuardianConsent(session, learnerId, evidenceRef) {
        assert.ok(bySession(session).learners.some((learner) => learner.id === learnerId));
        calls.guardianConsentGrant.push({ learnerId, evidenceRef });
        state.guardianConsent.add(learnerId);
      },
      async saveAssessmentSection(session, learnerId, section, answers) {
        calls.assessmentSectionSaved.push({ learnerId, section, answers: { ...answers } });
        calls.parentAssessmentWrites.push({ method: "PATCH", learnerId, section, answers: { ...answers } });
        const saved = state.parentAssessmentAnswers.get(learnerId) ?? {};
        saved[section] = { ...answers };
        state.parentAssessmentAnswers.set(learnerId, saved);
      },
      async submitAssessment(session, learnerId) {
        calls.assessmentSubmitted.push({ learnerId, relationship: "parent" });
        calls.parentAssessmentWrites.push({ method: "POST", learnerId });
        const answers = state.parentAssessmentAnswers.get(learnerId) ?? {};
        if (
          answers.communicationMode?.mode === "verbal" &&
          answers.deviceInteraction?.mode === "independent" &&
          answers.responseMethod?.method === "touch_select"
        ) {
          state.parentAssessmentSubmitted.add(learnerId);
          return { syncStatus: "synced", syncError: null };
        }
        return { syncStatus: "sync_failed", syncError: "status_400" };
      },
      async focusEntitlement(session, learnerId) {
        const granted = state.focusGranted.has(learnerId);
        return { granted, decision: granted ? "enterprise_contract" : "none", source: granted ? "contract" : null };
      },
      async canonicalLearnerIds(session) {
        return new Set(bySession(session).learners.filter((l) => l.canonical !== false).map((l) => l.id));
      },
      async createLearner(session, input) {
        calls.createLearner.push({ ...input });
        // PRODUCTION-LIKE: a fresh learner has NO setup evidence — the live
        // route creates status "setup_needed" and the live adapter reports
        // setupComplete:false. Only the readiness fixture op changes that.
        // The record keeps the FULL name (like the DB row); wires split it.
        const learner = { id: uuidish("l"), firstName: input.firstName, gradeBand: input.gradeBand, canonical: true };
        bySession(session).learners.push(learner);
        const parts = String(input.firstName ?? "").trim().split(/\s+/).filter(Boolean);
        return { ...learner, firstName: parts[0] ?? "", lastName: parts.slice(1).join(" "), setupComplete: false };
      },
      // REAL parent product route (family capability group) — the raw token
      // is returned only here, exactly like the live 201 response.
      async createCaregiverInvite(session, learnerId, email) {
        assertCaregiverSeat(learnerId);
        const token = `tok-${id("secret")}`;
        const invite = {
          id: id("inv"),
          learnerId,
          publicRef: id("ref"),
          status: "PENDING",
          relationship: "caregiver",
          recipientEmail: email,
          recipientUserId: account(email)?.userId ?? null,
          rawToken: token,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        };
        state.invites.push(invite);
        calls.createCollab.push({ learnerId, email, token });
        return { id: invite.id, publicRef: invite.publicRef, token, expiresAt: invite.expiresAt };
      },
      // REAL acceptance route, called AS THE INVITEE — produces the ACCEPTED
      // grant row exactly like acceptAccessInvitation does live.
      async acceptAccessInvitation(session, invitationId, token) {
        calls.acceptInvite.push({ invitationId, userId: session.userId });
        const invite = state.invites.find((i) => i.id === invitationId);
        if (!invite) throw new Error("HTTP 404 Invitation not found");
        if (invite.status !== "PENDING") throw new Error(`HTTP 409 Invitation already ${invite.status.toLowerCase()}`);
        if (invite.rawToken && token !== invite.rawToken) throw new Error("HTTP 400 Invalid invitation token");
        if (invite.recipientUserId && invite.recipientUserId !== session.userId) {
          throw new Error("HTTP 403 Invitation belongs to a different account");
        }
        assertCaregiverSeat(invite.learnerId, invite.id);
        invite.status = "ACCEPTED";
        const grant = {
          id: id("grant"),
          learnerId: invite.learnerId,
          relationship: invite.relationship,
          permissions: [...DEFAULT_CAREGIVER_PERMISSIONS],
          status: "ACCEPTED",
          userId: session.userId,
        };
        state.grants.push(grant);
        // Live sanitizeInvitation exposes the grant an ACCEPTED invitation
        // produced; the lease hygiene binds revocation to exactly that id.
        invite.grantId = grant.id;
        return { grantId: grant.id, status: grant.status };
      },
      // REAL parent learner-team therapist invite — auto-accepts for an
      // existing account, idempotent, and SEAT-GATED like production (Free
      // ships zero therapist seats; the canonical Pro entitlement must be
      // live first).
      async inviteTherapistToTeam(session, learnerId, email) {
        calls.teamInvite.push({ learnerId, email });
        const existing = state.therapistLinks.find((l) => l.learnerId === learnerId && l.email === email);
        if (existing) return { id: existing.id ?? "link-existing", status: existing.status, idempotent: true };
        if (effectivePlan() === "free") {
          throw new Error("learner-team therapist invite failed: HTTP 402 relationship_therapist_limit_reached (plan has zero therapist seats)");
        }
        const acc = account(email);
        const link = { id: id("link"), learnerId, email, userId: acc?.userId ?? null, status: acc ? "ACCEPTED" : "PENDING" };
        state.therapistLinks.push(link);
        return { id: link.id, status: link.status };
      },
      // PRODUCTION-LIKE: the caseload lists the learner's STORED name (the
      // chip text TherapistNotes renders), across every parent's learners.
      async therapistCaseload(session) {
        const nameOf = (learnerId) => {
          for (const acc of state.accounts.values()) {
            const l = acc.learners.find((x) => x.id === learnerId);
            if (l) return String(l.firstName ?? "");
          }
          return "Learner";
        };
        return state.therapistLinks
          .filter((l) => l.userId === session.userId && l.status === "ACCEPTED")
          .map((l) => ({ id: l.learnerId, name: nameOf(l.learnerId) }));
      },
      async teacherLearningContexts(session) {
        const teacher = [...state.accounts.values()].find((acc) => acc.userId === session.userId);
        return (state.classrooms ?? [])
          .filter((c) => c.teacherEmail === teacher?.email)
          .map((c) => ({ id: c.id, kind: "classroom", name: c.name }));
      },
    },
    // The parent's OWN learner-team routes: requireParentOwner, soft revoke.
    team: {
      async members(session, learnerId) {
        if (!bySession(session).learners.some((l) => l.id === learnerId) || state.webOnlyLearners?.has(learnerId)) {
          throw new LearnerTeamNotOwnerError(learnerId);
        }
        return [
          ...state.therapistLinks
          .filter((l) => l.learnerId === learnerId)
          .map((l) => ({ id: l.id, role: "therapist", email: l.email, userId: l.userId, status: l.status, source: "parent_invited" })),
          ...(state.careTeamMembers ?? []).filter((m) => m.learnerId === learnerId).map((m) => ({ ...m })),
        ];
      },
      async careMembers(session, learnerId) {
        if (!bySession(session).learners.some((l) => l.id === learnerId)) {
          throw new LearnerTeamNotOwnerError(learnerId);
        }
        return (state.careTeamMembers ?? [])
          .filter((member) => member.learnerId === learnerId)
          .map((member) => ({ ...member }));
      },
      async revokeCareMember(session, learnerId, memberId, role) {
        if (!bySession(session).learners.some((l) => l.id === learnerId)) {
          throw new Error("HTTP 403 not the learner's parent");
        }
        const member = (state.careTeamMembers ?? []).find(
          (row) => row.learnerId === learnerId && row.id === memberId && row.role === role,
        );
        if (!member) throw new Error("HTTP 404 Member not found");
        calls.teamRemove.push({ learnerId, memberId, email: member.email });
        member.status = "REVOKED";
      },
      async removeMember(session, learnerId, memberId) {
        if (!bySession(session).learners.some((l) => l.id === learnerId) || state.webOnlyLearners?.has(learnerId)) {
          throw new Error("HTTP 403 not the learner's parent");
        }
        const link = state.therapistLinks.find((l) => l.id === memberId && l.learnerId === learnerId);
        const careTeamMember = (state.careTeamMembers ?? []).find((m) => m.id === memberId && m.learnerId === learnerId);
        const member = link ?? careTeamMember;
        if (!member) throw new Error("HTTP 404 Member not found");
        calls.teamRemove.push({ learnerId, memberId, email: member.email });
        member.status = "REVOKED"; // soft: the row (history) stays
      },
      async entitlements(session, learnerId) {
        const planId = effectivePlan(learnerId);
        const occupied = (state.careTeamMembers ?? []).filter((m) =>
          m.learnerId === learnerId &&
          String(m.role).toLowerCase() === "teacher" &&
          ["pending", "accepted", "active", "suspended"].includes(String(m.status).toLowerCase()),
        ).length;
        const limit = OFFER.plans[planId]?.collaborationLimits.teacher ?? 0;
        const teacherAvailableCount = Math.max(0, limit - occupied);
        calls.teamEntitlements.push({ learnerId, teacherAvailableCount });
        return { teacherAvailableCount };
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
    language: {
      // TRANSPORT-KEYED like production: a cookie session reaches the
      // identity-svc store, a Bearer (native) session reaches the web-local
      // twin. The controller must heal BOTH; reading only one is the exact
      // bug run 33355540887 shipped.
      async read(session) {
        const key = session?.cookie ? "uiLocaleWeb" : "uiLocaleNative";
        return { uiLocale: state[key] ?? "", stored: state[key] !== null };
      },
      async set(session, uiLocale) {
        const key = session?.cookie ? "uiLocaleWeb" : "uiLocaleNative";
        calls.languageSet.push({ transport: session?.cookie ? "web" : "native", uiLocale });
        state[key] = uiLocale;
      },
    },
    invites: {
      async list(session, learnerId, filter) {
        calls.listInvites.push({ learnerId, ...(filter?.grantId ? { grantId: filter.grantId } : {}) });
        let rows = state.invites.filter((i) => !i.learnerId || i.learnerId === learnerId);
        if (filter?.grantId) rows = rows.filter((i) => i.grantId === filter.grantId);
        // Live semantics when a test plants `state.inviteListLimit`: family-svc
        // answers open invitations first, then the newest ended ones (here:
        // the latest pushed), up to INVITATION_LIST_LIMIT. Filters apply first.
        if (state.inviteListLimit) {
          const open = rows.filter((i) => i.status === "PENDING").reverse();
          const ended = rows.filter((i) => i.status !== "PENDING").reverse();
          rows = [...open, ...ended].slice(0, state.inviteListLimit);
        }
        return rows.map((i) => ({ ...i }));
      },
      async remove(session, inviteId) {
        calls.removeInvite.push(inviteId);
        state.invites = state.invites.filter((i) => i.id !== inviteId);
      },
    },
    notifications: {
      // The parent's ordinary inbox read (comms-svc via the BFF). A fixture
      // may plant `state.inboxListError` to model a relayed 5xx once.
      async list() {
        if (state.inboxListError) {
          const message = state.inboxListError;
          state.inboxListError = null;
          throw new Error(message);
        }
        return state.notifications.map((n) => ({ ...n }));
      },
    },
    grants: {
      async list(session, learnerId) {
        return state.grants.filter((g) => !g.learnerId || g.learnerId === learnerId).map((g) => ({ ...g }));
      },
      async patchPermissions(session, grantId, permissions) {
        calls.patchPermissions.push({ grantId, permissions });
        const g = state.grants.find((x) => x.id === grantId);
        if (g) g.permissions = permissions;
      },
      async revoke(session, grantId) {
        calls.revokeGrant.push(grantId);
        // ROUTE semantics, deliberately STRICTER than the live adapter: revoke
        // is a status transition and the grants list keeps returning the row
        // (status REVOKED). A second revoke throws the route's 409 text and an
        // unknown id its 404 — the live adapter swallows both, so only a
        // stricter fake can prove the controller never re-revokes. A grant the
        // fixture marks `revokeError` refuses (e.g. the 403 a co-guardian's
        // grant gets) so the hygiene's failure posture can be proven.
        const g = state.grants.find((x) => x.id === grantId);
        if (!g) throw new Error("grant revoke failed: HTTP 404 Grant not found");
        if (g.revokeError) throw new Error(`grant revoke failed: HTTP ${g.revokeError}`);
        if (g.status === "REVOKED") throw new Error("grant revoke failed: HTTP 409 Cannot revoke a grant in state REVOKED");
        g.status = "REVOKED";
      },
    },
    billing: {
      async planIds() {
        return [...state.plans];
      },
      // PRODUCTION-LIKE wire shape: planId + {id,name} option lists; the
      // eligible catalogue is served regardless of plan (like billing-svc),
      // but selections only exist on Pro.
      async subjects(session, learnerId) {
        const planId = effectivePlan(learnerId);
        return {
          planId,
          selectable: state.subjectCatalog.map((o) => ({ ...o })),
          selected:
            planId === "pro"
              ? state.selectedSubjectIds.map((sid) => state.subjectCatalog.find((o) => o.id === sid) ?? { id: sid, name: sid })
              : [],
        };
      },
      async putSubjects(session, learnerId, subjectIds) {
        calls.putSubjects.push({ learnerId, subjects: subjectIds });
        // PRODUCTION-LIKE 409: subject writes need an ACTIVE Pro plan.
        if (effectivePlan(learnerId) !== "pro") {
          throw new Error("subjects write failed: HTTP 409 (409 = no active Pro plan)");
        }
        state.selectedSubjectIds = [...subjectIds];
      },
    },
    resources: {
      async slugs() {
        return [...state.resourceSlugs];
      },
    },
    // NAMESPACE-GUARDED roster repair, faked exactly like the staging route:
    // the STORED name decides, never the caller's claim, so a learner outside
    // the E2E namespace is refused here just as family-svc refuses it with 409
    // not_in_e2e_namespace.
    roster: {
      async removeLearner(session, input) {
        calls.removeLearner.push({ ...input });
        for (const acc of state.accounts.values()) {
          const learner = acc.learners.find((l) => l.id === input.learnerId);
          if (!learner) continue;
          // PRODUCTION-LIKE: family-svc resolves the learner in ITS OWN store.
          // A web-local ghost (a row the web roster lists but the canonical
          // store has never seen) is "already absent" from where this route
          // looks — it answers success and the web roster still lists it.
          if (learner.canonical === false) {
            return { removed: true, detail: "already_absent" };
          }
          const tokens = String(learner.firstName ?? "").trim().split(/\s+/).filter(Boolean);
          const inNamespace =
            tokens.length >= 2 && tokens[tokens.length - 1].toLowerCase() === input.nameMarker.toLowerCase();
          const legacy =
            /^(Ext|Ctl)[0-9]+[a-z][0-9]+$/.test(String(learner.firstName ?? "").trim()) ||
            ["E2E Alpha", "E2E Beta", "E2E Setup"].includes(String(learner.firstName ?? "").trim());
          if (!inNamespace && !legacy) {
            return { removed: false, detail: `not_in_e2e_namespace: "${learner.firstName}"` };
          }
          if (learner.undeletable === true) {
            return {
              removed: false,
              detail: `delete_failed: learner ${learner.id} could not be removed: Failed query: delete from "learners"`,
            };
          }
          acc.learners = acc.learners.filter((l) => l.id !== input.learnerId);
          return { removed: true, detail: `removed "${learner.firstName}"` };
        }
        return { removed: true, detail: "already_absent" };
      },
    },
    audit: {
      async post() {
        return true;
      },
    },
  };

  // A staging deployment without the roster-repair route: extras must then be
  // REPORTED and the verb must FAIL — never silently tolerated.
  if (capabilities.roster === false) delete api.roster;
  if (capabilities.team === false) delete api.team;
  if (capabilities.grantRevoke === false) delete api.grants.revoke;

  if (capabilities.fixtures) {
    // The staging /api/__test__ fixture routes, faked at the capability seam.
    api.fixtures = {
      async mintInvite(email, ttlMinutes) {
        calls.mintInvite.push({ email, ttlMinutes });
        const token = `tok-mint-${id("secret")}`;
        return { token, publicRef: id("ref"), expiresAt: new Date(Date.now() + ttlMinutes * 60_000).toISOString(), kind: "identity" };
      },
      async inAppNotification(input) {
        calls.notification.push({ ...input });
        const row = { id: id("notification"), title: input.title, learnerId: input.learnerId ?? null, link: input.link ?? null, readAt: null };
        state.notifications.push(row);
        return { id: row.id };
      },
      async previewInvite(token) {
        calls.previewInvite.push(token);
        return { ok: true, detail: "HTTP 200" };
      },
      async seedAccount(input) {
        calls.seedAccount.push({ ...input });
        const created = ensureAccount(input.email, input.password, input.role) === "created";
        if (input.verifyEmail && account(input.email).role !== input.role) throw new Error("seed-account role mismatch");
        if (input.verifyEmail) account(input.email).emailVerified = true;
        return { userId: account(input.email).userId, created };
      },
      async quizFixture(input) {
        calls.quizFixture.push({ ...input });
        state.quiz = { id: id("quiz"), published: true, assigned: true, submitted: false };
        return { quizId: state.quiz.id, linked: true, published: true, questionCount: 3, submissionsCleared: true };
      },
      async teacherClassroom(input) {
        calls.teacherClassroom.push({ ...input });
        // schoolLearnerName: a school learner in the TEACHER's tenant, reused by name.
        let school = {};
        if (input.schoolLearnerName) {
          state.iepSchoolLearners ??= new Map();
          const had = state.iepSchoolLearners.get(input.schoolLearnerName);
          const learner = had ?? { id: uuidish("iep-learner"), name: input.schoolLearnerName };
          state.iepSchoolLearners.set(learner.name, learner);
          school = { learnerId: learner.id, learnerName: learner.name, learnerCreated: !had };
        }
        const existing = (state.classrooms ?? []).find((c) => c.teacherEmail === input.teacherEmail);
        if (existing) return { classroomId: existing.id, schoolId: existing.schoolId, reused: true, enrolled: false, ...school };
        const classroom = { id: id("classroom"), schoolId: id("school"), teacherEmail: input.teacherEmail, name: "E2E Fixture Classroom" };
        (state.classrooms ??= []).push(classroom);
        return { classroomId: classroom.id, schoolId: classroom.schoolId, reused: false, enrolled: Boolean(input.learnerId || input.schoolLearnerName), ...school };
      },
      async iepCaseManager(input) {
        calls.iepCaseManager.push({ ...input });
        const teacher = state.accounts.get(input.teacherEmail);
        state.iepPlans ??= new Map();
        const prior = state.iepPlans.get(input.learnerId);
        // Re-arm: a plan whose draft was opened is archived for a fresh one.
        if (prior && prior.caseManagerId === teacher?.userId && !prior.draftOpened) {
          return { planId: prior.id, membershipId: prior.membershipId, caseManagerId: prior.caseManagerId, createdPlan: false, createdMembership: false, archivedPlanIds: [], idempotent: true };
        }
        const plan = { id: uuidish("iep-plan"), membershipId: uuidish("iep-membership"), learnerId: input.learnerId, caseManagerId: teacher?.userId, draftOpened: false };
        state.iepPlans.set(input.learnerId, plan);
        return {
          planId: plan.id, membershipId: plan.membershipId, caseManagerId: plan.caseManagerId,
          createdPlan: true, createdMembership: true, archivedPlanIds: prior ? [prior.id] : [], idempotent: false,
        };
      },
      async therapySession(input) {
        calls.therapySession.push({ ...input });
        // Idempotent like the live route: one session per (learner, therapist).
        const had = state.therapySessions?.has(input.learnerId) === true;
        (state.therapySessions ??= new Set()).add(input.learnerId);
        return {
          sessionId: id("therapy-session"),
          learnerId: input.learnerId,
          discipline: input.discipline ?? "SLP",
          reused: had,
        };
      },
      async homeworkAssignment(input) {
        calls.homeworkAssignment.push({ ...input });
        return { assignmentId: id("hw"), status: "READY", problemCount: 2 };
      },
      async lessonSession(input) {
        calls.lessonSession.push({ ...input });
        // PRODUCTION-LIKE: a fresh learner has no prior session for
        // learning-svc to infer a tenant from — the live route 422s without
        // an explicit tenantId (the empty-staging shape).
        if (!input.tenantId) {
          throw new Error("learning-svc /api/__test__/lesson-session failed: HTTP 422 tenantId unresolvable");
        }
        return { sessionId: id("lesson"), status: "CONTENT_READY" };
      },
      async brainState(input) {
        calls.brainState.push({ ...input });
        // Idempotent like the live route: first call appends, repeats reuse.
        const had = state.brains?.has(input.learnerId) === true;
        (state.brains ??= new Set()).add(input.learnerId);
        return { brainStateId: id("brain"), approvalStatus: "approved", reused: had };
      },
      async brainStateLocal(input) {
        (calls.brainStateLocal ??= []).push({ ...input });
        // The web mirror's own store — idempotent like the live route.
        const had = state.webBrains?.has(input.learnerId) === true;
        (state.webBrains ??= new Set()).add(input.learnerId);
        return { brainStateId: id("web-brain"), approvalStatus: "approved", reused: had, teachReady: true };
      },
      async baselineProfile(input) {
        calls.baselineProfile.push({ ...input });
        // Idempotent like the live route: first call creates, repeats reuse.
        const had = state.baselineProfiles?.has(input.learnerId) === true;
        (state.baselineProfiles ??= new Set()).add(input.learnerId);
        return { profileId: id("profile"), baselineCompletedAt: new Date().toISOString(), reused: had };
      },
      // web learner-readiness — writes/removes the evidence rows and reports
      // the DERIVED state, exactly like the real route re-derives via
      // resolveSetupState.
      async learnerReadiness(input) {
        calls.learnerReadiness.push({ ...input });
        if (input.direction === "ready") state.readiness.set(input.learnerId, true);
        else state.readiness.delete(input.learnerId);
        const ready = state.readiness.get(input.learnerId) === true;
        return { status: ready ? "active" : "setup_needed", assessed: ready, baselined: ready };
      },
      async proEntitlement(input) {
        calls.proEntitlement.push({ ...input });
        state.planCanonical = input.planId ?? "pro";
        state.planCanonicalByLearner.set(input.learnerId, input.planId ?? "pro");
        return { planId: state.planCanonical, status: "active" };
      },
      async proEntitlementLocal(input) {
        calls.proEntitlementLocal.push({ ...input });
        state.planLocal = input.planId ?? "pro";
        state.planLocalByLearner.set(input.learnerId, input.planId ?? "pro");
        return { planId: state.planLocal, status: "active" };
      },
      async focusEntitlement(input) {
        calls.focusEntitlement.push({ ...input });
        state.focusGranted.add(input.learnerId);
        return { granted: true, decision: "enterprise_contract", source: "contract" };
      },
      async lessonReserveDepth(input) {
        calls.lessonReserveDepth.push({ ...input });
        // A waited read sees what the refill produced; a plain read sees the store as it is.
        // `reserveDepth` is what the current cell's claim accepts; `reserveTotal` every ready row (any objective).
        const claimable = (input.atLeast === undefined ? state.reserveDepth : state.reserveDepthAfterRefill ?? state.reserveDepth) ?? 2;
        return { claimable, readyTotal: Math.max(claimable, state.reserveTotal ?? claimable), objectiveId: "3.NF.d", probe: "reserve_depth", mismatch: {} };
      },
      async lessonPinnedAlpha(input) {
        calls.lessonPinnedAlpha.push({ ...input });
        return {
          status: "reserve_pinned",
          objectiveId: "ccss-math.4.NF.B.3d",
          contentHash: "a".repeat(64),
          generationId: "generation-pinned-alpha",
          stocked: 2,
          reused: false,
          claimable: 2,
          mismatch: {},
        };
      },
      async entryCheckReset(input) {
        calls.entryCheckReset.push({ ...input });
        // PRODUCTION-LIKE: deletes only that (tenant, learner, domain)'s
        // sessions — idempotent, 0 on a second call.
        const existing = state.entryChecks.get(input.learnerId);
        state.entryChecks.delete(input.learnerId);
        return { deletedSessions: existing ? 1 : 0 };
      },
    };
  }

  api.learning = {
    // The ordinary adaptive-domains read: reports each domain's latest
    // entry-check state — a leftover session survives here until reset.
    async adaptiveDomains(session, learnerId) {
      const ec = state.entryChecks.get(learnerId);
      return {
        domains: [
          {
            tutorSlug: "cadence",
            entryCheck: ec
              ? { available: true, status: ec.status, sessionId: ec.sessionId ?? `ec-${learnerId}` }
              : { available: true, status: null, sessionId: null },
          },
        ],
      };
    },
  };

  api.lessonShell = {
    async summaries(session, learnerId) {
      return state.lessonShellSessions?.filter((row) => row.learnerId === learnerId).map((row) => ({
        sessionId: row.sessionId,
        tutorSlug: row.tutorSlug,
        summary: { completed: row.completed },
      })) ?? [];
    },
    async parentSessions(session, learnerId) {
      // Newest first, bounded like family-svc's `.orderBy(desc(startedAt)).limit(20)`:
      // sessions are appended in creation order, so the window is the tail.
      const mine = (state.lessonShellSessions ?? []).filter((row) => row.learnerId === learnerId);
      return mine.slice(-state.parentSessionsWindow).reverse().map((row) => ({ id: row.sessionId, kind: "ai_lesson" }));
    },
    async prepare(session, input) {
      calls.lessonShellPrepare.push({ ...input });
      const sessionId = id("shell");
      (state.lessonShellSessions ??= []).push({ sessionId, learnerId: input.learnerId, tutorSlug: input.tutorSlug, completed: false });
      return { sessionId };
    },
    async complete(session, sessionId) {
      calls.lessonShellComplete.push(sessionId);
      const row = state.lessonShellSessions?.find((item) => item.sessionId === sessionId);
      if (!row) throw new Error("fake: unknown lesson-shell session");
      row.completed = true;
      return { sessionId, status: "completed" };
    },
  };
  api.tutors = {
    async learnerGradeBand() {
      return state.learnerGradeBand;
    },
    async availability(session, input) {
      calls.tutorAvailability.push({ ...input });
      const content = state.tutorContent?.[input.tutorKey] ?? { state: "available", sources: ["default:math-3-fall-2026"] };
      return { content };
    },
  };
  // family-svc teacher curriculum workspace, PRODUCTION-LIKE: an upload only
  // queues a parse job; the job turns into a NEEDS_REVIEW draft (one unit per
  // "Unit" line, one anchored objective per bullet) after
  // state.curriculumParsePolls documents reads; a version is owned by the
  // teacher who uploaded it; a PUBLISHED version is read-only.
  state.curriculumVersions ??= []; // { id, ownerUserId, title, status, units: [{ objectives: [{ id, text, sourceAnchor }] }] }
  state.curriculumDocuments ??= []; // { id, ownerUserId, title, text, fileName, uploadedAt, pollsLeft, parseJob }
  state.curriculumParsePolls ??= 0;
  // D13 document delete: documentId → { status, code?, storedObjectRemoved? } answered instead of a delete.
  state.curriculumDeleteAnswers ??= new Map();
  calls.curriculumUpload = [];
  calls.curriculumArchive = [];
  calls.curriculumArchiveUnassigned = [];
  calls.curriculumDelete = [];
  calls.curriculumDocumentsRead = 0;
  const ownVersion = (session, versionId) =>
    state.curriculumVersions.find((v) => v.id === versionId && v.ownerUserId === bySession(session).userId) ?? null;
  const parseDocument = (doc) => {
    const units = [];
    for (const line of doc.text.split("\n")) {
      if (/^Unit \d+:/.test(line)) units.push({ objectives: [] });
      const bullet = /^\s+- (.+)$/.exec(line);
      if (bullet && units.length > 0) {
        units.at(-1).objectives.push({ id: uuidish("obj"), text: bullet[1], sourceAnchor: { label: `line ${units.length}`, page: null } });
      }
    }
    const versionId = uuidish("cv");
    state.curriculumVersions.push({
      id: versionId,
      ownerUserId: doc.ownerUserId,
      title: doc.title,
      status: "NEEDS_REVIEW",
      omittedCount: doc.omittedCount ?? 0,
      skillsToConfirm: 0,
      units,
    });
    doc.parseJob = { status: "succeeded", resultVersionId: versionId, lastError: null };
  };
  // The teacher's canonical IEP wizard routes: the chooser offers the learner
  // only while the teacher is its active case manager (canonical cut-over),
  // and the draft open refuses with the service's own code otherwise.
  api.iep = {
    async authorableLearners(session) {
      return [...(state.iepSchoolLearners?.values() ?? [])]
        .filter((l) => state.iepPlans?.get(l.id)?.caseManagerId === session.userId)
        .map((l) => ({ id: l.id, name: l.name }));
    },
    async openDraft(session, learnerId) {
      calls.iepOpenDraft.push({ learnerId });
      if (state.iepDraftRefusal) return { ...state.iepDraftRefusal };
      const plan = state.iepPlans?.get(learnerId);
      if (!plan) return { status: 404, code: "no_plan_head" };
      if (plan.caseManagerId !== session.userId) return { status: 403, code: "IEP_CAPABILITY_REQUIRED" };
      const created = !plan.draftOpened;
      plan.draftOpened = true;
      return { status: created ? 201 : 200, planId: plan.id, versionId: `${plan.id}-v1` };
    },
  };
  api.teacherCurriculum = {
    // family-svc GET /api/teacher/curriculum/versions: since D13 an
    // unfiltered list leaves out ARCHIVED; `status` lists exactly that status.
    async versions(session, opts) {
      const owner = bySession(session).userId;
      return state.curriculumVersions
        .filter((v) => v.ownerUserId === owner)
        .filter((v) => (opts?.status ? v.status === opts.status.toUpperCase() : v.status !== "ARCHIVED"))
        .slice()
        .reverse()
        .map((v) => ({
          id: v.id,
          title: v.title,
          status: v.status,
          createdAt: v.createdAt ?? null,
          publishedAt: v.publishedAt ?? (v.status === "PUBLISHED" ? (v.createdAt ?? new Date(0).toISOString()) : null),
        }));
    },
    async version(session, versionId) {
      const v = ownVersion(session, versionId);
      if (!v) return null;
      return {
        id: v.id,
        title: v.title,
        status: v.status,
        readOnly: v.status === "PUBLISHED",
        ...(v.omittedCount !== undefined ? { omittedCount: v.omittedCount } : {}),
        ...(v.skillsToConfirm !== undefined ? { skillsToConfirm: v.skillsToConfirm } : {}),
        units: structuredClone(v.units),
      };
    },
    async objectiveSource(session, versionId, objectiveId) {
      const v = ownVersion(session, versionId);
      const objective = v?.units.flatMap((u) => u.objectives).find((o) => o.id === objectiveId);
      return objective?.sourceAnchor ? { ok: true, status: 200 } : { ok: false, status: 404 };
    },
    async documents(session) {
      calls.curriculumDocumentsRead += 1;
      const owner = bySession(session).userId;
      const mine = state.curriculumDocuments.filter((d) => d.ownerUserId === owner);
      for (const doc of mine) {
        if (doc.parseJob.status !== "pending") continue;
        if (doc.pollsLeft > 0) doc.pollsLeft -= 1;
        else parseDocument(doc);
      }
      return mine
        .slice()
        .reverse()
        .map((d) => ({
          id: d.id,
          fileName: d.fileName ?? null,
          uploadedAt: d.uploadedAt ?? null,
          parseStatus: d.parseJob.status === "succeeded" ? "parsed" : "queued",
          parseJob: { ...d.parseJob },
        }));
    },
    async uploadDocument(session, input) {
      calls.curriculumUpload.push({ ...input });
      const acc = bySession(session);
      if (acc.role !== "TEACHER") throw new Error("teacher curriculum upload failed: HTTP 403 Teacher role required");
      const raw = Buffer.from(input.contentBase64, "base64");
      let text = raw.toString("utf8");
      let omittedCount = 0;
      if (raw.length >= 4 && raw.readUInt32LE(0) === 0x04034b50) {
        // Minimal stored-entry DOCX mirror of family-svc readDocx().
        omittedCount = (text.match(/<(?:w:drawing|w:pict)\b/g) ?? []).length;
        const lines = [];
        for (const m of text.replace(/<\/w:p>/g, "<w:t>\n</w:t>").matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
          lines.push(m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
        }
        text = lines.join("").trim();
      }
      const doc = {
        id: uuidish("doc"),
        ownerUserId: acc.userId,
        title: input.title,
        text,
        omittedCount,
        fileName: input.filename,
        uploadedAt: new Date().toISOString(),
        pollsLeft: state.curriculumParsePolls,
        parseJob: { status: "pending", resultVersionId: null, lastError: null },
      };
      state.curriculumDocuments.push(doc);
      return { documentId: doc.id, parseJobId: uuidish("job") };
    },
    // family-svc POST /api/teacher/curriculum/versions/:id/archive (owner only;
    // 409 for a status the route refuses, e.g. one already ARCHIVED).
    async archiveVersion(session, versionId) {
      calls.curriculumArchive.push(versionId);
      const v = ownVersion(session, versionId);
      if (!v) throw new Error("teacher curriculum archive failed: HTTP 404 Version not found");
      if (!["PUBLISHED", "NEEDS_REVIEW", "APPROVED", "DRAFT"].includes(v.status)) {
        throw new Error(`teacher curriculum archive failed: HTTP 409 Cannot archive a ${v.status} version`);
      }
      v.status = "ARCHIVED";
    },
    // family-svc POST …/versions/:id/archive { onlyIfUnassigned: true } (D13):
    // 409 version_has_assignments for a version that was ever assigned.
    async archiveUnassignedVersion(session, versionId) {
      calls.curriculumArchiveUnassigned.push(versionId);
      const v = ownVersion(session, versionId);
      if (!v) return curriculumUnassignedArchiveOutcome(404, { error: "Version not found" });
      if (!["PUBLISHED", "NEEDS_REVIEW", "APPROVED", "DRAFT"].includes(v.status)) {
        return curriculumUnassignedArchiveOutcome(409, { error: `Cannot archive a ${v.status} version` });
      }
      if (v.assigned) return curriculumUnassignedArchiveOutcome(409, { error: "version_has_assignments", code: "version_has_assignments" });
      if (v.status === "PUBLISHED") v.publishedAt ??= v.createdAt ?? new Date(0).toISOString();
      v.status = "ARCHIVED";
      return curriculumUnassignedArchiveOutcome(200, { archived: true });
    },
    // family-svc DELETE /api/teacher/curriculum/documents/:id (uploader only;
    // refuses a document with a published version), mapped like the live API.
    async deleteDocument(session, documentId) {
      calls.curriculumDelete.push(documentId);
      const planned = state.curriculumDeleteAnswers.get(documentId);
      if (planned) return curriculumDocumentDeleteOutcome(planned.status, planned);
      const owner = bySession(session).userId;
      const doc = state.curriculumDocuments.find((d) => d.id === documentId && d.ownerUserId === owner);
      if (!doc) return curriculumDocumentDeleteOutcome(404, { code: "document_not_found" });
      const versionId = doc.parseJob?.resultVersionId;
      const version = state.curriculumVersions.find((v) => v.id === versionId);
      if (version && (version.publishedAt || !["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED", "REJECTED", "ARCHIVED"].includes(version.status))) {
        return curriculumDocumentDeleteOutcome(409, { code: "document_has_published_version" });
      }
      state.curriculumDocuments = state.curriculumDocuments.filter((d) => d !== doc);
      if (version) state.curriculumVersions = state.curriculumVersions.filter((v) => v !== version);
      return curriculumDocumentDeleteOutcome(200, { deleted: true, storedObjectRemoved: true });
    },
  };
  if (capabilities.darkFixtures) {
    // The token was provided but every /api/__test__ route answers 404 —
    // exactly what a staging deployment without *_TEST_MODE flags looks like.
    api.fixtures = {
      mintInvite: async () => { throw new FixtureRouteDarkError("identity-svc"); },
      previewInvite: async () => ({ ok: false, detail: "unreachable" }),
      seedAccount: async () => { throw new FixtureRouteDarkError("identity-svc"); },
      quizFixture: async () => { throw new FixtureRouteDarkError("family-svc"); },
      teacherClassroom: async () => { throw new FixtureRouteDarkError("family-svc"); },
      iepCaseManager: async () => { throw new FixtureRouteDarkError("iep-svc"); },
      homeworkAssignment: async () => { throw new FixtureRouteDarkError("tutor-svc"); },
      lessonSession: async () => { throw new FixtureRouteDarkError("learning-svc"); },
      brainState: async () => { throw new FixtureRouteDarkError("learning-svc"); },
      brainStateLocal: async () => { throw new FixtureRouteDarkError("web"); },
      baselineProfile: async () => { throw new FixtureRouteDarkError("learning-svc"); },
      learnerReadiness: async () => { throw new FixtureRouteDarkError("web"); },
      proEntitlement: async () => { throw new FixtureRouteDarkError("family-svc"); },
      proEntitlementLocal: async () => { throw new FixtureRouteDarkError("web"); },
      entryCheckReset: async () => { throw new FixtureRouteDarkError("learning-svc"); },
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

function opts(
  verb,
  api,
  {
    env = plantedEnv(),
    namespace = "shared-424242-1",
    base = BASE,
    platform = "shared",
    only = undefined,
    lane = undefined,
    now = undefined,
    leaseStore = undefined,
    releaseSha = undefined,
    leaseResources = undefined,
    leaseSharedResources = undefined,
    leaseWaitSeconds = undefined,
    requiredStateText = REQUIRED_STATE,
  } = {},
) {
  return [
    { verb, base, namespace, platform, requiredStateText, env, only, lane, now, releaseSha, leaseResources, leaseSharedResources, leaseWaitSeconds },
    { api, ...(leaseStore ? { leaseStore } : {}) },
  ];
}

const entryOf = (manifest, alias) => manifest.entries.find((e) => e.alias === alias);

/** The alias subset a lane preflight converges — mirrors mobile-e2e.yml's --only. */
const PREFLIGHT_ALIASES = [
  "parent.primary",
  "learner.alpha",
  "learner.beta",
  "learner.setup_incomplete",
  "billing.pro_upgrade_subject",
];

// ─────────────────────────────────────────────────────────────────────────────
// Idempotent convergence
// ─────────────────────────────────────────────────────────────────────────────

test("re-running provision against already-converged state creates no duplicates", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });

  const first = await runController(...opts("provision", api, { env }));
  const createsAfterFirst = calls.createLearner.length;
  const invitesAfterFirst = calls.createCollab.length;
  const pinsAfterFirst = calls.pinSet.length;
  const readinessAfterFirst = calls.learnerReadiness.length;
  assert.equal(createsAfterFirst, 6, "first run creates canonical learners plus the baseline-handoff transient");
  assert.equal(entryOf(first.manifest, "learner.alpha").action, "created");
  assert.equal(entryOf(first.manifest, "learner.beta").action, "created");
  assert.equal(entryOf(first.manifest, "learner.setup_incomplete").action, "created");
  // Readiness converged ONLY for the three ready-state learners — the
  // setup-incomplete learner stays genuinely pre-Setup, untouched.
  assert.deepEqual(
    calls.learnerReadiness.map((c) => c.direction),
    ["ready", "ready", "ready"],
    "first run establishes readiness evidence for alpha, beta and collaboration",
  );

  const second = await runController(...opts("provision", api, { env }));
  assert.equal(calls.createLearner.length, createsAfterFirst, "re-run creates NO new learners");
  assert.equal(calls.createCollab.length, invitesAfterFirst, "re-run mints NO new invite (pending lease inside TTL is reused; the ACCEPTED caregiver grant is reused)");
  // The PIN is the one alias whose converged VALUE cannot be read back — it is
  // verified by a presence probe (200 vs 409 PIN_REQUIRED), never a comparison
  // — so every run rewrites it instead of trusting presence. Idempotent by end
  // state (the guardian route upserts), not by call count.
  assert.equal(calls.pinSet.length, pinsAfterFirst + 2, "re-run rewrites both learner PINs to the configured secret");
  assert.equal(calls.learnerReadiness.length, readinessAfterFirst, "re-run does not re-write readiness evidence (roster already reads complete)");
  assert.equal(entryOf(second.manifest, "learner.alpha").action, "reused");
  assert.equal(entryOf(second.manifest, "learner.beta").action, "reused");
  assert.equal(entryOf(second.manifest, "learner.setup_incomplete").action, "reused");
  assert.equal(entryOf(second.manifest, "parent.primary").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.alpha").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.beta").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.setup_incomplete").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.pin").verification.status, "verified");
  assert.equal(entryOf(second.manifest, "learner.foreign").verification.status, "verified");
});

test("drift repair: missing learner.beta is created exactly once, alpha untouched", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  // Seed a staging that already has parent + alpha (canonical, ready) but NO beta.
  await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alpha = await api.family.createLearner(session, { firstName: "Alpha E2E", gradeBand: "g35" });
  state.readiness.set(alpha.id, true); // alpha already past Setup (converged earlier)
  calls.createLearner.length = 0;
  calls.register.length = 0;
  calls.learnerReadiness.length = 0;

  const result = await runController(...opts("provision", api, { env }));
  const betaCreates = calls.createLearner.filter((c) => c.firstName === "Beta E2E");
  assert.equal(betaCreates.length, 1, "exactly one create for learner.beta");
  assert.equal(betaCreates[0].gradeBand, "k2", "beta uses its canonical grade band");
  assert.equal(calls.createLearner.filter((c) => c.firstName === "Alpha E2E").length, 0, "alpha is reused, not recreated");
  assert.equal(entryOf(result.manifest, "learner.alpha").action, "reused");
  assert.equal(entryOf(result.manifest, "learner.beta").action, "created");
  assert.equal(entryOf(result.manifest, "learner.beta").verification.status, "verified");
  // Readiness repaired only where evidence was missing.
  assert.deepEqual(
    calls.learnerReadiness.map((c) => c.learnerId !== alpha.id && c.direction === "ready"),
    [true, true],
    "readiness converges for the newly created beta and collaboration learners",
  );
});

test("a ready-state learner drifted to setup-incomplete is REPAIRED via the readiness fixture (never a status override)", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("converge", api, { env }));
  const alphaId = state.accounts.get(PARENT_EMAIL).learners.find((l) => l.firstName === "Alpha E2E").id;
  // Drift: someone wiped the evidence rows (or the learner was re-created).
  state.readiness.delete(alphaId);
  calls.learnerReadiness.length = 0;

  const result = await runController(...opts("converge", api, { env }));
  assert.equal(entryOf(result.manifest, "learner.alpha").verification.status, "verified");
  assert.equal(entryOf(result.manifest, "learner.alpha").action, "repaired");
  assert.deepEqual(calls.learnerReadiness, [{ learnerId: alphaId, direction: "ready" }]);
});

test("a setup-incomplete learner drifted to READY is repaired by REMOVING the evidence rows", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("converge", api, { env }));
  const setupId = state.accounts.get(PARENT_EMAIL).learners.find((l) => l.firstName === "Setup E2E").id;
  // Drift: someone completed Setup on the deliberately-incomplete learner.
  state.readiness.set(setupId, true);
  calls.learnerReadiness.length = 0;

  const result = await runController(...opts("converge", api, { env }));
  assert.equal(entryOf(result.manifest, "learner.setup_incomplete").verification.status, "verified");
  assert.equal(entryOf(result.manifest, "learner.setup_incomplete").action, "repaired");
  assert.deepEqual(calls.learnerReadiness, [{ learnerId: setupId, direction: "setup_needed" }]);
  assert.notEqual(state.readiness.get(setupId), true, "the evidence rows are genuinely removed");
});

// ─────────────────────────────────────────────────────────────────────────────
// renew / reset
// ─────────────────────────────────────────────────────────────────────────────

test("renew rotates a consumed collaboration-invite lease (fresh token minted)", async () => {
  const { api, calls } = makeFakeApi({
    capabilities: { fixtures: true },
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

function attachVerifiedDeviceFamily(api, state) {
  const parent = state.accounts.get(PARENT_EMAIL);
  parent.emailVerified = true;
  const learner = parent.learners.find(l => l.firstName === "Collab E2E");
  const offers = [];
  const profile = { role: "parent", source: "family", active: true, verifiedParent: true, membershipId: "parent-member",
    learnerId: learner.id, learnerName: "Collab E2E" };
  // This test exercises the real primary-parent source branch. Both device
  // accounts reach the same tenant, as required by the subsequent context read.
  const seedAccount = api.fixtures.seedAccount;
  api.fixtures.seedAccount = async (input) => {
    const seeded = await seedAccount(input);
    if (input.name === "E2E Collaboration Caregiver") state.accounts.get(input.email).tenantId = parent.tenantId;
    return seeded;
  };
  api.familyJourney = async (session, method, path, body) => {
    if (path === "/contexts") return { principalId: session.userId, contexts: [profile] };
    if (path.endsWith("/team?source=family")) return {
      principalId: parent.userId, subject: { source: "family", learnerId: learner.id },
      members: [{ memberPrincipalId: parent.userId, isVerifiedParent: true }], invitations: offers,
    };
    if (method === "POST" && path.endsWith("/invitations")) {
      assert.equal(session.userId, parent.userId);
      const row = { recordId: "offer-" + (offers.length + 1), revision: "1", token: "private-device-secret-" + (offers.length + 1),
        flow: body.flow, recipientLabel: body.recipientLabel, issuerId: parent.userId, email: body.recipientEmail, status: "pending" };
      offers.push(row);
      assert.deepEqual(body.scopes, ["progress"]);
      return { receipt: "created", ...row };
    }
    if (path === "/invitations/resolve") {
      const row = offers.find(r => body.token ? r.token === body.token : r.recordId === body.recordId);
      assert.equal(state.accounts.get(row.email).userId, session.userId);
      return { kind: "family-invitation", flow: row.flow, recordId: row.recordId, revision: row.revision,
        link: row.status === "pending" ? "active" : "withdrawn", verifiedRecipientId: session.userId,
        subject: { source: "family", learnerId: learner.id }, scopes: [{id: "progress"}], durationLabel: "30 days", activeMembership: null };
    }
    const withdrawn = offers.find(r => path === "/invitations/" + r.recordId + "/withdraw");
    if (withdrawn) {
      assert.equal(session.userId, parent.userId);
      assert.equal(body.revision, withdrawn.revision);
      withdrawn.status = "withdrawn";
      return { status: withdrawn.status };
    }
    throw new Error("unexpected device family request " + method + " " + path);
  };
  return offers;
}

test("device lease verifies the native recipient and rotates the previous derived fixture reservation", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  const offers = attachVerifiedDeviceFamily(api, state);
  const oldParent = state.accounts.get(COLLAB_EMAIL);
  const deviceEmail = derive(PARENT_EMAIL, "e2e-collab-caregiver");
  const env = plantedEnv({
    RESOLVED_MAESTRO_COLLAB_KIND: "derived", RESOLVED_MAESTRO_COLLAB_EMAIL: deviceEmail,
    E2E_STAGING_COLLAB_EMAIL: deviceEmail, E2E_STAGING_COLLAB_PASSWORD: "device-test-password",
  });
  const oldPending = state.invites.find((r) => r.recipientEmail === COLLAB_EMAIL && r.status === "PENDING");
  const result = await runController(...opts("converge", api, { env }));
  const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(verification.status, "verified", verification.detail);
  const recipient = state.accounts.get(deviceEmail);
  assert.equal(recipient.role, "CAREGIVER");
  assert.equal(recipient.emailVerified, true);
  assert.equal(oldParent.emailVerified, undefined);
  assert.equal(oldParent.role, "PARENT");
  assert.ok(calls.removeInvite.includes(oldPending.id));
  assert.equal(offers.at(-1).email, deviceEmail);
  assert.ok(!calls.createCollab.some(call => call.email === deviceEmail));
  const leaseStore = new InMemoryLeaseStore();
  const shard = { lane: "android-shard2", platform: "android", only: ["parent.primary", "invite.collaboration_existing_account"],
    leaseStore, leaseResources: ["invite.collaboration"] };
  const renewed = await runController(...opts("renew", api, { ...shard, env }));
  assert.equal(entryOf(renewed.manifest, "invite.collaboration_existing_account").verification.status, "verified");
  assert.equal(offers.at(-1).email, deviceEmail);
  assert.ok(!calls.createCollab.some(call => call.email === deviceEmail));
  assert.deepEqual(offers.map(row => row.status), ["withdrawn", "pending"]);
  const cleanupEnv = { ...env, RESOLVED_MAESTRO_COLLAB_PASSWORD: env.E2E_STAGING_COLLAB_PASSWORD };
  delete cleanupEnv.E2E_STAGING_COLLAB_EMAIL;
  delete cleanupEnv.E2E_STAGING_COLLAB_PASSWORD;
  const request = api.familyJourney;
  api.familyJourney = async (actor, method, path, body) => {
    if (path.endsWith("/withdraw")) {
      assert.ok((await leaseStore.read("invite.collaboration")).record, "the device lease stays held during its withdrawal");
    }
    return request(actor, method, path, body);
  };
  const cleanup = await runController(...opts("cleanup", api, { ...shard, env: cleanupEnv }));
  const cleaned = entryOf(cleanup.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(cleaned.status, "verified", cleaned.detail);
  assert.equal(offers.at(-1).status, "withdrawn");
  assert.equal((await leaseStore.read("invite.collaboration")).record, null);
  assert.ok(!result.serializedManifest.includes(offers[0].token));
  assert.ok(!result.serializedManifest.includes(env.E2E_STAGING_COLLAB_PASSWORD));
});

test("migrating to the device recipient releases only the grant bound to the former fixture lease", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  const offers = attachVerifiedDeviceFamily(api, state);
  const oldInvitation = state.invites.find((inv) => inv.recipientEmail === COLLAB_EMAIL && inv.status === "PENDING");
  const oldRecipient = await api.family.tokenSession(COLLAB_EMAIL, `${PARENT_PW}Cb7!`);
  const grant = await api.family.acceptAccessInvitation(oldRecipient, oldInvitation.id, oldInvitation.rawToken);
  const deviceEmail = derive(PARENT_EMAIL, "e2e-collab-caregiver");
  const env = plantedEnv({ RESOLVED_MAESTRO_COLLAB_KIND: "derived", RESOLVED_MAESTRO_COLLAB_EMAIL: deviceEmail,
    E2E_STAGING_COLLAB_EMAIL: deviceEmail, E2E_STAGING_COLLAB_PASSWORD: "device-test-password" });
  const result = await runController(...opts("converge", api, { env }));
  const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(verification.status, "verified", verification.detail);
  assert.ok(calls.revokeGrant.includes(grant.grantId));
  assert.equal(offers.at(-1).email, deviceEmail);
  assert.ok(!calls.createCollab.some(call => call.email === deviceEmail));
});

test("configured unverified device recipient cannot receive a lease or be reseeded", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  const env = plantedEnv({
    RESOLVED_MAESTRO_COLLAB_KIND: "configured", RESOLVED_MAESTRO_COLLAB_EMAIL: COLLAB_EMAIL,
    E2E_STAGING_COLLAB_EMAIL: COLLAB_EMAIL, E2E_STAGING_COLLAB_PASSWORD: `${PARENT_PW}Cb7!`,
  });
  const before = [calls.seedAccount.length, calls.createCollab.length, calls.removeInvite.length];
  const result = await runController(...opts("renew", api, { env }));
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /verified native recipient profile/);
  assert.deepEqual([calls.seedAccount.length, calls.createCollab.length, calls.removeInvite.length], before);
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
  const alpha = await api.family.createLearner(session, { firstName: "Alpha E2E", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "Beta E2E", gradeBand: "k2" });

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

test("converge on EMPTY staging provisions accounts/learners/relationships/entitlement AND re-arms content in one pass", async () => {
  // NOTHING is pre-seeded: no grants, no plan assignment, no readiness
  // evidence, no therapist link. Production-shaped emptiness — converge must
  // create/repair EVERYTHING through the trusted fixture ops and the real
  // product routes, or fail honestly.
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("converge", api, { env }));

  // Provision semantics: missing durable state is created (renew never could).
  assert.equal(calls.createLearner.length, 6, "converge creates canonical learners plus the baseline-handoff transient when absent");
  assert.equal(entryOf(result.manifest, "learner.alpha").action, "created");
  // Readiness (gap A): the fake's createLearner returns setupComplete=false —
  // exactly like production — so alpha/beta verify ONLY because the trusted
  // readiness op ran and the roster re-read now reports setup complete.
  assert.deepEqual(calls.learnerReadiness.map((c) => c.direction), ["ready", "ready", "ready"], "readiness evidence established for alpha, beta and collaboration (never for the setup-incomplete learner)");
  assert.equal(entryOf(result.manifest, "learner.setup_incomplete").verification.status, "verified");
  // Beta needs Premium for a teacher seat; Alpha and Collab remain on Pro.
  assert.equal(calls.proEntitlement.length, 3, "converge establishes separate entitlements for Alpha, Beta and Collab");
  assert.equal(calls.proEntitlementLocal.length, 3, "converge mirrors all three entitlements into the web-local store");
  const betaId = entryOf(result.manifest, "learner.beta").resolvedIds.learnerId;
  assert.deepEqual(calls.proEntitlement.find((c) => c.learnerId === betaId), { learnerId: betaId, planId: "premium" });
  assert.deepEqual(calls.proEntitlementLocal.find((c) => c.learnerId === betaId), { learnerId: betaId, planId: "premium" });
  assert.equal(entryOf(result.manifest, "care-team.beta.teacher-seat").expectedState.teacherAvailableCount, 1);
  assert.equal(entryOf(result.manifest, "care-team.beta.teacher-seat").verification.status, "verified");
  assert.equal(entryOf(result.manifest, "billing.pro_upgrade_subject").verification.status, "verified");
  const baselineLearnerId = entryOf(result.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  assert.deepEqual(
    calls.assessmentSectionSaved.filter((c) => c.learnerId === baselineLearnerId).map(({ section, answers }) => ({ section, answers })),
    [
      { section: "communicationMode", answers: { mode: "verbal" } },
      { section: "deviceInteraction", answers: { mode: "independent" } },
      { section: "responseMethod", answers: { method: "touch_select" } },
    ],
    "baseline handoff submits the exact parent assessment answers through ordinary section writes",
  );
  assert.deepEqual(calls.assessmentSubmitted.find((c) => c.learnerId === baselineLearnerId), {
    learnerId: baselineLearnerId,
    relationship: "parent",
  });
  assert.equal(state.parentAssessmentSubmitted.has(baselineLearnerId), true);
  assert.deepEqual(
    calls.baselineReadiness.filter((c) => c.learnerId === baselineLearnerId).map(({ status, canStart }) => ({ status, canStart })),
    [
      { status: "waiting_for_required_inputs", canStart: false },
      { status: "ready", canStart: true },
    ],
    "canonical readiness is polled after ordinary parent assessment submission",
  );
  assert.deepEqual(
    calls.guardianConsentGrant.filter((c) => c.learnerId === baselineLearnerId).map((c) => c.learnerId),
    [baselineLearnerId],
    "guardian consent is granted exactly once through the ordinary parent consent route (readiness requires it)",
  );
  assert.deepEqual(
    calls.parentAssessmentWrites.filter((c) => c.learnerId === baselineLearnerId),
    [
      { method: "PATCH", learnerId: baselineLearnerId, section: "communicationMode", answers: { mode: "verbal" } },
      { method: "PATCH", learnerId: baselineLearnerId, section: "deviceInteraction", answers: { mode: "independent" } },
      { method: "PATCH", learnerId: baselineLearnerId, section: "responseMethod", answers: { method: "touch_select" } },
      { method: "POST", learnerId: baselineLearnerId },
    ],
    "ordinary parent evidence PATCHes precede the submit",
  );
  assert.equal(entryOf(result.manifest, "learner.baseline_handoff").verification.status, "verified");
  assert.deepEqual(calls.learnerReadiness.filter((c) => c.learnerId === baselineLearnerId), []);
  assert.equal(state.readiness.has(baselineLearnerId), false, "parent evidence does not use the readiness fixture or create a baseline row");
  assert.equal(calls.baselineProfile.some((c) => c.learnerId === baselineLearnerId), false);
  assert.equal(state.baselineProfiles.has(baselineLearnerId), false, "parent evidence does not create a learner baseline profile");
  assert.equal(entryOf(result.manifest, "learner.baseline_handoff").expectedState.baselineEvidence, false);
  // Care team (gap B): the caregiver grant is created through the REAL
  // invitation + acceptance routes; the therapist link through the REAL
  // learner-team invite (seat-gated — possible only because the entitlement
  // converged first) and verified through the therapist's own caseload read.
  assert.equal(calls.acceptInvite.length, 1, "converge accepts the caregiver invitation AS the caregiver");
  assert.ok(state.grants.some((g) => g.relationship === "caregiver" && g.status === "ACCEPTED"), "an ACCEPTED caregiver grant exists");
  assert.equal(calls.teamInvite.length, 1, "converge creates the therapist caseload link via the learner-team invite");
  const alphaId = entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId;
  assert.ok(state.therapistLinks.some((l) => l.learnerId === alphaId && l.status === "ACCEPTED"), "the therapist link targets learner.alpha and is ACCEPTED");
  // Restriction (gap B): the withheld section's CATALOGUE KEY was removed
  // from the grant while the dashboard baseline scope survives.
  const grant = state.grants.find((g) => g.relationship === "caregiver");
  assert.ok(!grant.permissions.includes("caregiver.reports.view"), "the reports section key is withheld");
  assert.ok(grant.permissions.includes("caregiver.dashboard.view"), "the dashboard scope survives the restriction");
  // Reset semantics: content is re-armed deterministically.
  assert.equal(calls.homeworkAssignment.length, 1);
  assert.equal(calls.homeworkAssignment[0].replaceExisting, true, "converge replaces any existing assignment (reset semantics)");
  assert.equal(entryOf(result.manifest, "quiz.assigned_unsubmitted").action, "reset");
  assert.equal(calls.lessonSession[0].tenantId, state.accounts.get(PARENT_EMAIL).tenantId, "the lesson-session op carries the parent tenant (a fresh learner has no session to infer one from)");
  // Lease semantics: fresh per-suite invites are minted.
  assert.equal(calls.mintInvite.length, 1, "converge leases a fresh identity invite");
  assert.equal(calls.createCollab.filter((c) => c.email === COLLAB_EMAIL).length, 1, "converge leases a fresh collaboration invite");
  // Every alias verified in the SAME pass — a selected failed/unresolved
  // alias must block device execution, so nothing may be left unverified.
  for (const entry of result.manifest.entries) {
    assert.equal(entry.verification.status, "verified", `${entry.alias}: ${JSON.stringify(entry.verification)}`);
  }
  assert.deepEqual(result.blockingFailures, []);
  assert.equal(result.audit.outcome, "converged");
});

test("baseline handoff requires both guardian consent and parent evidence before it is startable", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const originalDateNow = Date.now;
  let fakeNow = originalDateNow();
  Date.now = () => fakeNow;
  let result;
  try {
    const [controllerOpts, controllerDeps] = opts("converge", api, {
      env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }),
      only: ["parent.primary", "learner.baseline_handoff"],
    });
    result = await runController(controllerOpts, {
      ...controllerDeps,
      sleep: async (milliseconds) => { fakeNow += milliseconds; },
    });
  } finally {
    Date.now = originalDateNow;
  }
  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.guardianConsentGrant.map((c) => c.learnerId), [entry.resolvedIds.learnerId]);
  assert.equal(state.parentAssessmentSubmitted.has(entry.resolvedIds.learnerId), true);
  assert.equal(state.readiness.has(entry.resolvedIds.learnerId), false);
  assert.equal(state.baselineProfiles.has(entry.resolvedIds.learnerId), false);
  const second = await runController(...opts("converge", api, {
    env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }),
    only: ["parent.primary", "learner.baseline_handoff"],
  }));
  assert.equal(entryOf(second.manifest, "learner.baseline_handoff").verification.status, "verified");
  assert.equal(calls.guardianConsentGrant.length, 1, "an already-ready learner gets no duplicate consent");
});

test("baseline handoff fails with the final readiness status when it never becomes startable", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const baselineLearnerId = entryOf(
    (await runController(...opts("verify", api, { env }))).manifest,
    "learner.baseline_handoff",
  ).resolvedIds.learnerId;
  state.parentAssessmentSubmitted.delete(baselineLearnerId);
  state.guardianConsent.delete(baselineLearnerId);
  state.baselineReadinessOverride = {
    status: "waiting_for_required_inputs", canStart: false, blockerCodes: ["required_guardian_consent"],
  };
  calls.guardianConsentGrant.length = 0;
  calls.baselineReadiness.length = 0;
  calls.assessmentSectionSaved.length = 0;
  calls.assessmentSubmitted.length = 0;
  calls.parentAssessmentWrites.length = 0;

  const originalDateNow = Date.now;
  let fakeNow = originalDateNow();
  Date.now = () => fakeNow;
  let result;
  try {
    const [controllerOpts, controllerDeps] = opts("converge", api, {
      env,
      only: ["parent.primary", "learner.baseline_handoff"],
    });
    result = await runController(controllerOpts, {
      ...controllerDeps,
      sleep: async (milliseconds) => {
        fakeNow += milliseconds;
      },
    });
  } finally {
    Date.now = originalDateNow;
  }

  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /last status=waiting_for_required_inputs canStart=false/);
  assert.match(entry.verification.detail, /blockers=\[required_guardian_consent\]/);
  assert.match(
    result.manifest.postconditions.find((p) => p.name === "baseline-handoff.readiness").detail,
    /blockers=\[required_guardian_consent\]/,
  );
  assert.equal(calls.guardianConsentGrant.length, 1, "a local grant is not treated as canonical readiness");
  assert.equal(entry.expectedState.guardianConsentGranted, true);
  assert.equal(calls.parentAssessmentWrites.length, 4, "evidence writes ran before readiness polling");
  assert.equal(calls.baselineReadiness.at(-1).status, "waiting_for_required_inputs");

  // The governance mirror is asynchronous: while readiness still reports the
  // blocker but the web ledger already holds an active grant, a re-run waits
  // instead of stacking another consent row.
  Date.now = () => fakeNow;
  try {
    const [controllerOpts, controllerDeps] = opts("converge", api, {
      env,
      only: ["parent.primary", "learner.baseline_handoff"],
    });
    result = await runController(controllerOpts, {
      ...controllerDeps,
      sleep: async (milliseconds) => {
        fakeNow += milliseconds;
      },
    });
  } finally {
    Date.now = originalDateNow;
  }
  assert.equal(entryOf(result.manifest, "learner.baseline_handoff").verification.status, "failed");
  assert.equal(calls.guardianConsentGrant.length, 1, "an active web-ledger grant is never re-recorded");
});

test("baseline handoff grants missing guardian consent for a reused learner whose readiness is blocked only on required_guardian_consent (Mobile E2E #1122)", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const baselineLearnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  // The staging shape after BD-1: parent evidence is already on file, but the
  // fixture-created learner never had COPPA consent recorded.
  assert.equal(state.parentAssessmentSubmitted.has(baselineLearnerId), true);
  state.guardianConsent.delete(baselineLearnerId);
  calls.baselineReadiness.length = 0;
  calls.guardianConsentGrant.length = 0;

  const verifyOnly = await runController(...opts("verify", api, { env, only: ["parent.primary", "learner.baseline_handoff"] }));
  const failed = entryOf(verifyOnly.manifest, "learner.baseline_handoff");
  assert.equal(failed.verification.status, "failed");
  assert.match(failed.verification.detail, /blockers=\[required_guardian_consent\]/, "the failure names the canonical blocker");
  assert.deepEqual(calls.guardianConsentGrant, [], "verify never grants consent");

  calls.baselineReadiness.length = 0;
  const result = await runController(...opts("converge", api, { env, only: ["parent.primary", "learner.baseline_handoff"] }));
  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "verified", JSON.stringify(entry.verification));
  assert.equal(calls.guardianConsentGrant.length, 1);
  assert.equal(calls.guardianConsentGrant[0].learnerId, baselineLearnerId);
  assert.match(calls.guardianConsentGrant[0].evidenceRef, /^e2e-fixture:.+:baseline-handoff$/);
  assert.equal(calls.baselineReadiness.at(-1).status, "ready");

  // Idempotent: an active grant is never re-recorded.
  const again = await runController(...opts("converge", api, { env, only: ["parent.primary", "learner.baseline_handoff"] }));
  assert.equal(entryOf(again.manifest, "learner.baseline_handoff").verification.status, "verified");
  assert.equal(calls.guardianConsentGrant.length, 1, "a second converge does not stack consent rows");
});

test("baseline handoff fails fast when canonical parent assessment delivery is parked", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const baselineLearnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  state.parentAssessmentSubmitted.delete(baselineLearnerId);
  state.baselineReadinessOverride = {
    status: "waiting_for_required_inputs", canStart: false, blockerCodes: ["required_assessment_incomplete"],
  };
  calls.baselineReadiness.length = 0;
  calls.assessmentSectionSaved.length = 0;
  calls.assessmentSubmitted.length = 0;
  calls.parentAssessmentWrites.length = 0;

  const saveAssessmentSection = api.family.saveAssessmentSection;
  api.family.saveAssessmentSection = async (session, learnerId, section, answers) => {
    await saveAssessmentSection(session, learnerId, section, answers);
    if (section === "deviceInteraction") {
      state.parentAssessmentAnswers.get(learnerId).deviceInteraction = { mode: "touch" };
    }
  };

  const result = await runController(...opts("converge", api, {
    env,
    only: ["parent.primary", "learner.baseline_handoff"],
  }));

  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /canonical delivery failed: status_400/);
  assert.equal(calls.assessmentSubmitted.length, 1);
  assert.equal(calls.baselineReadiness.length, 1, "only the initial readiness read occurs; no polling follows the parked delivery");
  assert.equal(state.parentAssessmentSubmitted.has(baselineLearnerId), false);
});

test("baseline handoff verify-only runs read readiness and do not submit parent evidence", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const baselineLearnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  state.parentAssessmentSubmitted.delete(baselineLearnerId);
  state.baselineReadinessOverride = {
    status: "waiting_for_required_inputs", canStart: true, blockerCodes: ["required_guardian_consent"],
  };
  calls.baselineReadiness.length = 0;
  calls.guardianConsentGrant.length = 0;
  calls.assessmentSectionSaved.length = 0;
  calls.assessmentSubmitted.length = 0;
  calls.parentAssessmentWrites.length = 0;

  const result = await runController(...opts("verify", api, {
    env,
    only: ["parent.primary", "learner.baseline_handoff"],
  }));

  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /last status=waiting_for_required_inputs canStart=true/);
  assert.equal(calls.baselineReadiness.length, 1, "verify reads readiness once and fails closed without polling writes");
  assert.deepEqual(calls.guardianConsentGrant, [], "verify never grants guardian consent");
  assert.deepEqual(calls.assessmentSectionSaved, []);
  assert.deepEqual(calls.assessmentSubmitted, []);
  assert.deepEqual(calls.parentAssessmentWrites, []);
});

test("baseline handoff read-only verbs never write the learner PIN — they read whether one is configured and report", async () => {
  const BASELINE_ONLY = ["parent.primary", "learner.baseline_handoff"];
  for (const verb of ["verify", "renew", "cleanup"]) {
    const { api, calls, state, env, first } = await convergedFixture();
    const baselineLearnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
    calls.pinSet.length = 0;

    // Configured: the config read alone carries the verdict.
    const healthy = await runController(...opts(verb, api, { env, only: BASELINE_ONLY }));
    assert.deepEqual(calls.pinSet, [], `verb=${verb} does not rewrite a configured PIN (the guardian route resets lockout counters)`);
    assert.equal(entryOf(healthy.manifest, "learner.baseline_handoff").verification.status, "verified", `verb=${verb}`);

    // Unconfigured: reported as drift, never repaired by a read-only verb.
    state.pinConfigured.delete(baselineLearnerId);
    const drifted = await runController(...opts(verb, api, { env, only: BASELINE_ONLY }));
    const entry = entryOf(drifted.manifest, "learner.baseline_handoff");
    assert.equal(entry.verification.status, "failed", `verb=${verb}`);
    assert.ok(
      entry.verification.detail.includes(
        `no canonical PIN is configured for the baseline-handoff learner and verb=${verb} does not write one (run provision or converge)`,
      ),
      entry.verification.detail,
    );
    assert.deepEqual(calls.pinSet, [], `verb=${verb} leaves the missing PIN missing`);
    assert.equal(state.pinConfigured.has(baselineLearnerId), false);
  }

  // Control: a lane that re-arms mutable state still heals the same drift.
  const { api, calls, state, env, first } = await convergedFixture();
  const baselineLearnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  state.pinConfigured.delete(baselineLearnerId);
  calls.pinSet.length = 0;
  const healed = await runController(...opts("preflight", api, {
    env, leaseStore: new InMemoryLeaseStore(), lane: "baseline-pin-heal",
    only: BASELINE_ONLY, leaseResources: ["learner.baseline_handoff.baseline"],
  }));
  assert.deepEqual(calls.pinSet.map((c) => c.learnerId), [baselineLearnerId], "preflight writes the PIN exactly once");
  assert.equal(entryOf(healed.manifest, "learner.baseline_handoff").verification.status, "verified");
});

test("baseline handoff preflight does not submit parent evidence without its exclusive lease", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const baselineLearnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  state.parentAssessmentSubmitted.delete(baselineLearnerId);
  state.baselineReadinessOverride = {
    status: "waiting_for_required_inputs", canStart: true, blockerCodes: ["required_guardian_consent"],
  };
  calls.guardianConsentGrant.length = 0;
  calls.baselineReadiness.length = 0;
  calls.assessmentSectionSaved.length = 0;
  calls.assessmentSubmitted.length = 0;
  calls.parentAssessmentWrites.length = 0;
  const leaseStore = new InMemoryLeaseStore();

  const result = await runController(...opts("preflight", api, {
    env,
    lane: "baseline-without-lease",
    leaseStore,
    only: ["parent.primary", "learner.baseline_handoff"],
    leaseResources: ["learner.alpha.progress"],
  }));

  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /learner\.baseline_handoff\.baseline lease is not held/);
  assert.ok(result.leases.some((lease) => lease.resource === "learner.alpha.progress" && lease.status === "held"));
  assert.ok(!result.leases.some((lease) => lease.resource === "learner.baseline_handoff.baseline"));
  assert.equal(calls.baselineReadiness.length, 1);
  assert.deepEqual(calls.assessmentSectionSaved, []);
  assert.deepEqual(calls.assessmentSubmitted, []);
  assert.deepEqual(calls.parentAssessmentWrites, []);
  assert.deepEqual(calls.guardianConsentGrant, []);
});

test("baseline handoff fails immediately if the guardian consent grant fails", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const learnerId = entryOf(first.manifest, "learner.baseline_handoff").resolvedIds.learnerId;
  state.guardianConsent.delete(learnerId);
  calls.baselineReadiness.length = 0;
  calls.parentAssessmentWrites.length = 0;
  api.family.grantGuardianConsent = async () => {
    throw new Error("guardian consent grant failed: HTTP 503");
  };
  const result = await runController(...opts("converge", api, {
    env, only: ["parent.primary", "learner.baseline_handoff"],
  }));
  const entry = entryOf(result.manifest, "learner.baseline_handoff");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /guardian consent grant failed: HTTP 503/);
  assert.equal(calls.baselineReadiness.length, 1);
  assert.deepEqual(calls.parentAssessmentWrites, []);
});

test("Beta seat preflight repairs a Pro fixture to Premium only with the entitlement lease", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const betaId = entryOf(first.manifest, "learner.beta").resolvedIds.learnerId;
  state.planCanonicalByLearner.set(betaId, "pro");
  state.planLocalByLearner.set(betaId, "pro");
  calls.proEntitlement.length = 0;
  calls.proEntitlementLocal.length = 0;

  const noLease = await runController(...opts("preflight", api, {
    env, lane: "beta-no-plan-lease", leaseStore: new InMemoryLeaseStore(),
    only: ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"],
    leaseResources: ["learner.beta.care-team"],
  }));
  assert.equal(entryOf(noLease.manifest, "care-team.beta.teacher-seat").verification.status, "failed");
  assert.deepEqual(calls.proEntitlement, []);
  assert.deepEqual(calls.proEntitlementLocal, []);

  const repaired = await runController(...opts("preflight", api, {
    env, lane: "beta-with-plan-lease", leaseStore: new InMemoryLeaseStore(),
    only: ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"],
    leaseResources: ["learner.beta.care-team", "tenant.entitlements"],
  }));
  assert.equal(entryOf(repaired.manifest, "care-team.beta.teacher-seat").verification.status, "verified");
  assert.deepEqual(calls.proEntitlement, [{ learnerId: betaId, planId: "premium" }]);
  assert.deepEqual(calls.proEntitlementLocal, [{ learnerId: betaId, planId: "premium" }]);
  assert.equal(pcOf(repaired, "care-team.beta.teacher-seat.free").status, "pass");
});

test("Beta seat plan repair retries after the canonical fixture write fails", async () => {
  const { api, state, env, first } = await convergedFixture();
  const betaId = entryOf(first.manifest, "learner.beta").resolvedIds.learnerId;
  state.planCanonicalByLearner.set(betaId, "pro");
  state.planLocalByLearner.set(betaId, "pro");
  const writeCanonical = api.fixtures.proEntitlement;
  api.fixtures.proEntitlement = async () => { throw new Error("canonical write failed"); };
  const options = () => opts("preflight", api, {
    env, lane: "beta-retry", leaseStore: new InMemoryLeaseStore(),
    only: ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"],
    leaseResources: ["learner.beta.care-team", "tenant.entitlements"],
  });

  const failed = await runController(...options());
  assert.equal(entryOf(failed.manifest, "care-team.beta.teacher-seat").verification.status, "failed");
  assert.equal(state.planLocalByLearner.get(betaId), "premium");
  assert.equal(state.planCanonicalByLearner.get(betaId), "pro");

  api.fixtures.proEntitlement = writeCanonical;
  const retried = await runController(...options());
  assert.equal(entryOf(retried.manifest, "care-team.beta.teacher-seat").verification.status, "verified");
  assert.equal(state.planCanonicalByLearner.get(betaId), "premium");
  assert.equal(state.planLocalByLearner.get(betaId), "premium");
});

test("Beta seat cleanup removes only the exact non-revoked teacher invite and verifies the ordinary available-count read", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const result = await runController(...opts("verify", api, { env }));
  const betaId = entryOf(result.manifest, "learner.beta").resolvedIds.learnerId;
  state.careTeamMembers = [
    { id: "fixture-pending", learnerId: betaId, role: "teacher", email: env.MAESTRO_CARE_TEAM_INVITE_EMAIL, status: "PENDING" },
    { id: "fixture-revoked", learnerId: betaId, role: "teacher", email: env.MAESTRO_CARE_TEAM_INVITE_EMAIL, status: "REVOKED" },
    { id: "other-role", learnerId: betaId, role: "caregiver", email: env.MAESTRO_CARE_TEAM_INVITE_EMAIL, status: "PENDING" },
  ];
  const seat = await runController(...opts("preflight", api, {
    env,
    lane: "care-team-beta-cleanup",
    leaseStore: new InMemoryLeaseStore(),
    only: ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"],
    leaseResources: ["learner.beta.care-team"],
  }));
  assert.equal(
    entryOf(seat.manifest, "care-team.beta.teacher-seat").verification.status,
    "verified",
    JSON.stringify(entryOf(seat.manifest, "care-team.beta.teacher-seat").verification),
  );
  assert.deepEqual(calls.teamRemove, [{ learnerId: betaId, memberId: "fixture-pending", email: env.MAESTRO_CARE_TEAM_INVITE_EMAIL }]);
  assert.equal(state.careTeamMembers.find((m) => m.id === "fixture-revoked").status, "REVOKED");
  assert.equal(state.careTeamMembers.find((m) => m.id === "other-role").status, "PENDING");
  assert.equal(calls.teamEntitlements.at(-1).teacherAvailableCount, 1);
  assert.equal(pcOf(seat, "care-team.beta.teacher-seat.free").status, "pass");
});

test("Beta seat verification fails closed and names another teacher without removing them", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const result = await runController(...opts("verify", api, { env }));
  const betaId = entryOf(result.manifest, "learner.beta").resolvedIds.learnerId;
  state.careTeamMembers = [
    { id: "other-teacher-id", learnerId: betaId, role: "teacher", email: "someone-else@example.test", userId: "teacher-user-id", status: "ACCEPTED", source: "district" },
  ];
  const seat = await runController(...opts("preflight", api, {
    env,
    only: ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"],
    leaseResources: ["learner.beta.care-team"],
  }));
  assert.equal(entryOf(seat.manifest, "care-team.beta.teacher-seat").verification.status, "failed");
  assert.match(entryOf(seat.manifest, "care-team.beta.teacher-seat").verification.detail, /someone-else@example\.test/);
  assert.match(pcOf(seat, "care-team.beta.teacher-seat.free").detail, /someone-else@example\.test/);
  assert.deepEqual(calls.teamRemove, [], "only the exact fixture email may be removed");
  assert.equal(state.careTeamMembers[0].status, "ACCEPTED");
});

test("Beta seat verification fails closed on an unrecognized other-teacher status", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const result = await runController(...opts("verify", api, { env }));
  const betaId = entryOf(result.manifest, "learner.beta").resolvedIds.learnerId;
  state.careTeamMembers = [
    { id: "unknown-teacher-id", learnerId: betaId, role: "teacher", email: "uncertain@example.test", status: "FUTURE_STATUS" },
  ];
  const seat = await runController(...opts("preflight", api, {
    env,
    only: ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"],
    leaseResources: ["learner.beta.care-team"],
  }));
  assert.equal(entryOf(seat.manifest, "care-team.beta.teacher-seat").verification.status, "failed");
  assert.match(entryOf(seat.manifest, "care-team.beta.teacher-seat").verification.detail, /uncertain@example\.test.*FUTURE_STATUS/);
  assert.match(pcOf(seat, "care-team.beta.teacher-seat.free").detail, /uncertain@example\.test.*FUTURE_STATUS/);
  assert.deepEqual(calls.teamRemove, []);
  assert.equal(state.careTeamMembers[0].status, "FUTURE_STATUS");
});

test("a Beta seat held by the invite address in ANOTHER letter case is refused by row id — the invite secret never reaches the manifest", async () => {
  // The contract revokes EXACT matches of MAESTRO_CARE_TEAM_INVITE_EMAIL only,
  // so a secret typed with capitals does not match the normalized address
  // staging stores and the member is reported as a seat conflict. That report
  // names the conflicting teacher — which here is the secret in everything but
  // letter case. The manifest's secret scan and GitHub's log masking compare
  // exact values, so neither would stop it reaching the uploaded manifest and
  // the workflow's step summary (the manual fixture workflow prints `detail`).
  const stored = "maestro-care-team-invite@example.test";
  const secret = " Maestro-Care-Team-Invite@Example.test";
  const { api, calls, state, env } = await convergedFixture();
  assert.equal(env.MAESTRO_CARE_TEAM_INVITE_EMAIL, stored, "the fixture's own secret is the stored, normalized address");
  const betaId = parentLearners(state).find((l) => l.firstName === "Beta E2E").id;
  const SEAT_ONLY = ["parent.primary", "learner.beta", "care-team.beta.teacher-seat"];
  for (const { verb, status, lane } of [
    { verb: "verify", status: "ACCEPTED", lane: {} },
    // A lane that HOLDS the care-team lease still revokes nothing: the match is not exact.
    { verb: "converge", status: "ACCEPTED", lane: { leaseStore: new InMemoryLeaseStore(), lane: "care-team-case", leaseResources: ["learner.beta.care-team", "tenant.entitlements"] } },
    { verb: "verify", status: "FUTURE_STATUS", lane: {} },
  ]) {
    state.careTeamMembers = [
      { id: "fixture-other-case", learnerId: betaId, role: "teacher", email: stored, status, source: "parent_invited" },
    ];
    const seat = await runController(...opts(verb, api, {
      env: { ...env, MAESTRO_CARE_TEAM_INVITE_EMAIL: secret }, only: SEAT_ONLY, ...lane,
    }));
    const where = `verb=${verb} status=${status}`;
    const entry = entryOf(seat.manifest, "care-team.beta.teacher-seat");
    assert.equal(entry.verification.status, "failed", where);
    assert.deepEqual(calls.teamRemove, [], `${where}: only an exact match is revoked`);
    assert.equal(state.careTeamMembers[0].status, status, `${where}: the member is left as it was`);
    assert.equal(
      seat.serializedManifest.toLowerCase().includes(stored),
      false,
      `${where}: the manifest carries the invite address in no letter case`,
    );
    for (const pc of seat.postconditions) {
      assert.equal(pc.detail.toLowerCase().includes(stored), false, `${where}: postcondition ${pc.name} does not print it either`);
    }
    // Still diagnosable: the row is named by id and the cause by the secret's NAME.
    assert.match(entry.verification.detail, /member fixture-other-case/, where);
    assert.match(entry.verification.detail, /MAESTRO_CARE_TEAM_INVITE_EMAIL/, where);
    assert.match(pcOf(seat, "care-team.beta.teacher-seat.free").detail, /member fixture-other-case/, where);
  }
});

test("converge is idempotent over durable state and ALWAYS rotates the invite leases", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("converge", api, { env }));
  const createsAfterFirst = calls.createLearner.length;
  const pinsAfterFirst = calls.pinSet.length;
  const collabAfterFirst = calls.createCollab.filter((c) => c.email === COLLAB_EMAIL).length;
  const identityAfterFirst = calls.mintInvite.length;
  const readinessAfterFirst = calls.learnerReadiness.length;
  const entitlementAfterFirst = calls.proEntitlement.length;
  const acceptAfterFirst = calls.acceptInvite.length;
  const teamAfterFirst = calls.teamInvite.length;

  const second = await runController(...opts("converge", api, { env }));
  assert.equal(calls.createLearner.length, createsAfterFirst, "second converge creates NO new learners");
  // The PIN is the exception to "durable state is reused": its verification
  // reads PRESENCE, not the stored value, so reuse cannot establish that the
  // learner's PIN is still the configured secret. Every converge rewrites it.
  assert.equal(calls.pinSet.length, pinsAfterFirst + 2, "second converge rewrites both canonical learner PINs to the configured secret");
  // Durable relationship/entitlement/readiness state is REUSED, not re-written.
  assert.equal(calls.learnerReadiness.length, readinessAfterFirst, "second converge re-reads (not re-writes) readiness");
  assert.equal(calls.proEntitlement.length, entitlementAfterFirst, "second converge reuses the live Pro entitlement");
  assert.equal(calls.acceptInvite.length, acceptAfterFirst, "second converge reuses the ACCEPTED caregiver grant");
  assert.equal(calls.teamInvite.length, teamAfterFirst, "second converge reuses the therapist caseload link");
  // Invitation reset behavior (acceptance #8): every converge re-leases.
  assert.equal(calls.createCollab.filter((c) => c.email === COLLAB_EMAIL).length, collabAfterFirst + 1, "second converge rotates the collaboration invite");
  assert.equal(calls.mintInvite.length, identityAfterFirst + 1, "second converge mints a fresh identity invite");
  assert.equal(entryOf(second.manifest, "learner.alpha").action, "reused");
  assert.equal(entryOf(second.manifest, "invite.collaboration_existing_account").action, "renewed");
  assert.deepEqual(second.blockingFailures, []);
});

test("converge REPAIRS a learner PIN that has drifted from the configured secret", async () => {
  // Regression, mobile-e2e run #222: seed-preflight died on "learner PIN mints
  // a session — HTTP 401 — server said: Invalid PIN" while the controller had
  // reported learner.pin verified. The write was gated on the PIN being ABSENT,
  // and the verification is a presence probe that cannot see WHICH pin is
  // stored — so a drifted PIN read as healthy and no converge could ever heal
  // it. Presence must no longer suppress the write.
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });

  const first = await runController(...opts("converge", api, { env }));
  assert.equal(entryOf(first.manifest, "learner.pin").action, "created");
  assert.equal(calls.pinSet.length, 2, "first converge provisions canonical and baseline-handoff PINs");

  // Second converge: the PIN is already present (the fake api's `configured`
  // read answers true), which is exactly the state that used to skip the write.
  const second = await runController(...opts("converge", api, { env }));
  assert.equal(calls.pinSet.length, 4, "PINs already present are STILL rewritten — presence is not proof of value");
  assert.equal(entryOf(second.manifest, "learner.pin").action, "repaired");
  assert.equal(entryOf(second.manifest, "learner.pin").verification.status, "verified");
  // Both writes carry the same configured secret, for the same learner: the
  // rewrite converges the value, it does not rotate it.
  assert.equal(calls.pinSet[2].pin, calls.pinSet[0].pin, "the rewrite uses the configured PIN, not a new one");
  assert.equal(calls.pinSet[2].learnerId, calls.pinSet[0].learnerId, "the rewrite targets the same learner");
});

test("converge from empty state FAILS honestly when the entitlement cannot converge (therapist seat cause named)", async () => {
  // Same empty staging, but the pro-entitlement ops answer 404 (test mode
  // off for those routes only): billing.pro_upgrade_subject must fail with
  // the staging-test-mode class, and therapist.primary must fail naming the
  // seat gate — never a silent pass, never a fabricated caseload.
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  api.fixtures.proEntitlement = async () => { throw new FixtureRouteDarkError("family-svc"); };
  api.fixtures.proEntitlementLocal = async () => { throw new FixtureRouteDarkError("web"); };
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("converge", api, { env }));
  const billing = entryOf(result.manifest, "billing.pro_upgrade_subject");
  assert.equal(billing.verification.status, "failed");
  assert.match(billing.verification.detail, /^staging-test-mode: family-svc/);
  const therapist = entryOf(result.manifest, "therapist.primary");
  assert.equal(therapist.verification.status, "failed");
  assert.match(therapist.verification.detail, /seat|therapist seats/i, "the therapist failure names the seat gate");
  assert.ok(result.blockingFailures.some((f) => f.alias === "billing.pro_upgrade_subject"));
  assert.ok(result.blockingFailures.some((f) => f.alias === "therapist.primary"));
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

test("reset FAILS quiz.assigned_unsubmitted when the fixture route reports the learner cannot open the quiz", async () => {
  // Mobile E2E run 43769604940: the fixture teacher's account is in another
  // tenant than learner.alpha. The route converged link + quiz and the
  // controller reported READY 27/27; the learner's take then answered 404 at
  // the health gate. The route now reports availableToLearner=false and the
  // alias is a blocking failure naming the cause, never a verified entry.
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alpha = await api.family.createLearner(session, { firstName: "Alpha E2E", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "Beta E2E", gradeBand: "k2" });
  api.fixtures.quizFixture = async (input) => {
    calls.quizFixture.push({ ...input });
    return { quizId: "quiz-other-tenant", linked: true, published: true, questionCount: 2, submissionsCleared: true, availableToLearner: false, unavailableReason: "quiz_in_another_tenant" };
  };

  const result = await runController(...opts("reset", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }));
  assert.deepEqual(calls.quizFixture, [{ teacherEmail: TEACHER_EMAIL, learnerId: alpha.id }]);
  const entry = entryOf(result.manifest, "quiz.assigned_unsubmitted");
  assert.equal(entry.verification.status, "failed", "a quiz the learner cannot open is never a verified fixture");
  assert.match(entry.verification.detail, /learner\.alpha cannot open the quiz \(quiz_in_another_tenant\)/);
  assert.match(entry.verification.detail, /take answers 404/);
  assert.equal(entry.resolvedIds.quizId, "quiz-other-tenant", "the converged quiz id is still recorded for diagnosis");
  assert.ok(
    result.blockingFailures.some((f) => f.alias === "quiz.assigned_unsubmitted"),
    "the unavailable quiz FAILS the verb before a device boots",
  );
  assert.equal(result.manifest.resolvedEnv?.MAESTRO_QUIZ_ID, undefined, "an unverified quiz id is never bridged to the device flows");
  // The other content fixture is unaffected.
  assert.equal(entryOf(result.manifest, "homework.ready").verification.status, "verified");
});

test("a quiz fixture route that reports availableToLearner=true, or does not report it, verifies as before", async () => {
  for (const reported of [{ availableToLearner: true }, { availableToLearner: null }]) {
    const { api } = makeFakeApi({ capabilities: { fixtures: true } });
    await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
    const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
    await api.family.createLearner(session, { firstName: "Alpha E2E", gradeBand: "g35" });
    await api.family.createLearner(session, { firstName: "Beta E2E", gradeBand: "k2" });
    api.fixtures.quizFixture = async () => ({ quizId: "quiz-ok", linked: true, published: true, questionCount: 2, submissionsCleared: true, ...reported });
    const result = await runController(...opts("reset", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }));
    const entry = entryOf(result.manifest, "quiz.assigned_unsubmitted");
    assert.equal(entry.verification.status, "verified", JSON.stringify(reported));
    assert.equal(entry.resolvedIds.quizId, "quiz-ok");
  }
});

test("the staging shape after the 2026-11-15 decision: a linked fixture teacher of another tenant reports availableToLearner=true, the alias verifies and the quiz id is bridged", async () => {
  // The fixture teacher registered themself, so their account and the quiz
  // are in another tenant than learner.alpha. The accepted link is the
  // authorization, so family-svc reports the quiz as available and the
  // controller must hand it to the device flows. The unavailable answer of
  // the same route, for the same learner, still fails the alias.
  const run = async (reported) => {
    const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
    await api.family.register(PARENT_EMAIL, PARENT_PW, "E2E Parent", "PARENT");
    const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
    const alpha = await api.family.createLearner(session, { firstName: "Alpha E2E", gradeBand: "g35" });
    await api.family.createLearner(session, { firstName: "Beta E2E", gradeBand: "k2" });
    api.fixtures.quizFixture = async (input) => {
      calls.quizFixture.push({ ...input });
      return { quizId: "quiz-of-a-linked-teacher-in-another-tenant", linked: true, published: true, questionCount: 2, submissionsCleared: true, ...reported };
    };
    const result = await runController(...opts("reset", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }));
    assert.deepEqual(calls.quizFixture, [{ teacherEmail: TEACHER_EMAIL, learnerId: alpha.id }]);
    return result;
  };

  const available = await run({ availableToLearner: true });
  const entry = entryOf(available.manifest, "quiz.assigned_unsubmitted");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.resolvedIds.quizId, "quiz-of-a-linked-teacher-in-another-tenant");
  assert.equal(available.manifest.resolvedEnv?.MAESTRO_QUIZ_ID, "quiz-of-a-linked-teacher-in-another-tenant", "the verified quiz id reaches the device flows");
  assert.ok(!available.blockingFailures.some((f) => f.alias === "quiz.assigned_unsubmitted"), "nothing blocks the verb");

  // Fail closed for a quiz the learner genuinely cannot open, with the
  // reason the current route reports.
  const unavailable = await run({ availableToLearner: false, unavailableReason: "not_available_to_learner" });
  const failed = entryOf(unavailable.manifest, "quiz.assigned_unsubmitted");
  assert.equal(failed.verification.status, "failed");
  assert.match(failed.verification.detail, /learner\.alpha cannot open the quiz \(not_available_to_learner\)/);
  assert.doesNotMatch(failed.verification.detail, /another tenant/, "the tenant explanation belongs to the older build's reason only");
  assert.ok(unavailable.blockingFailures.some((f) => f.alias === "quiz.assigned_unsubmitted"));
  assert.equal(unavailable.manifest.resolvedEnv?.MAESTRO_QUIZ_ID, undefined, "an unverified quiz id is never bridged");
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

test("a canonical roster row outside the E2E namespace fails closed", () => {
  // Such a row could never be resolved (the roster search only considers
  // E2E-managed learners) nor repaired, so every run would fail with a
  // confusing "missing alias" instead of naming the real problem: the contract.
  const broken = REQUIRED_STATE.replace("        name: Beta E2E", "        name: Beta");
  assert.notEqual(broken, REQUIRED_STATE, "the contract fixture was actually edited");
  assert.throws(
    () => parseRequiredState(broken),
    /does not end in the namespace marker "E2E"/,
  );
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

  assert.deepEqual(scanForSecretLeaks(result.serializedManifest, env), [], "no planted secret may appear in the manifest");
  // Through the scanner primitive (token-boundary semantics): a raw substring
  // assertion here flaked whenever an epoch-ms expiry or hex hash happened to
  // contain the digits.
  assert.deepEqual(
    scanForSecretLeaks(result.serializedManifest, { MAESTRO_LEARNER_PIN: "4321" }),
    [],
    "the assembled 4-digit PIN must not appear in the manifest",
  );
  // Fingerprints are present INSTEAD of values, in the sealed format.
  const parent = entryOf(result.manifest, "parent.primary");
  assert.match(parent.fingerprints.MAESTRO_PARENT_PASSWORD, /^sha256:[0-9a-f]{12}$/);
  assert.equal(parent.fingerprints.MAESTRO_PARENT_PASSWORD, fingerprint(env.MAESTRO_PARENT_PASSWORD));
});

test("a poisoned API response embedding a secret is refused (self-check)", async () => {
  const { api } = makeFakeApi({ capabilities: { poisonInvites: true, fixtures: true } });
  await assert.rejects(runController(...opts("provision", api)), /SECRET LEAK REFUSAL/);
  // And the scanner primitive itself:
  const leaks = scanForSecretLeaks(`{"x":"${PARENT_PW}"}`, plantedEnv());
  assert.deepEqual(leaks.sort(), ["E2E_STAGING_PARENT_PASSWORD"]);
  assert.deepEqual(scanForSecretLeaks('{"x":"clean"}', plantedEnv()), []);
});

test("a short digit PIN inside a longer digit or hex run is the surrounding value, not a leak", () => {
  const env = { MAESTRO_LEARNER_PIN: "4321" };
  // Epoch-ms expiries and hex hashes coincidentally contain any 4-digit PIN
  // about once per few hundred values — the mobile-e2e plan flake (runs
  // 33465331045 / 33466053615) where UNRELATED manifest tests failed whenever
  // the wall clock cooperated. Embedded in a longer alphanumeric run, the
  // digits belong to the surrounding value:
  assert.deepEqual(scanForSecretLeaks('{"expiresAtMs":1756694321123}', env), []);
  assert.deepEqual(scanForSecretLeaks('{"hash":"sha256:9f4321ab"}', env), []);
  // A v4 uuid's third group always starts with "4": a whole hyphen-delimited
  // group equal to the PIN is the uuid's own randomness, never the PIN
  // (plan-job refusal on run 33472355742's leaseId).
  assert.deepEqual(scanForSecretLeaks('{"leaseId":"708a6ff4-c281-4321-883b-75035eba5381"}', env), []);
  // The SAME digits standing alone are still a refused leak, wherever they sit:
  assert.deepEqual(scanForSecretLeaks('{"pin":"4321"}', env), ["MAESTRO_LEARNER_PIN"]);
  assert.deepEqual(scanForSecretLeaks('{"note":"PIN=4321"}', env), ["MAESTRO_LEARNER_PIN"]);
  assert.deepEqual(scanForSecretLeaks('{"owner":"learner-4321-lane"}', env), ["MAESTRO_LEARNER_PIN"]);
  // Non-digit secrets keep raw substring semantics — embedded mid-token still leaks:
  assert.deepEqual(
    scanForSecretLeaks('{"x":"prefixSw0rdfish!suffix"}', { E2E_STAGING_PARENT_PASSWORD: "Sw0rdfish!" }),
    ["E2E_STAGING_PARENT_PASSWORD"],
  );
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
    if (entry.verification.status === "not-selected") {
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
  // Readiness for the two ready-state learners is a fixture op too (gap A).
  "learner.alpha",
  "learner.beta",
  "quiz.assigned_unsubmitted",
  "homework.ready",
  "lesson_run.beta_not_started",
  "invite.identity_new_account",
  "caregiver.primary",
  "therapist.primary",
  // The Pro entitlement is a fixture op as well (gap C).
  "billing.pro_upgrade_subject",
];

test("fixtures capability absent (no FIXTURE_AUTH_TOKEN) fails the fixture-backed aliases with the fixture-auth class", async () => {
  const { api } = makeFakeApi(); // mirrors bootstrap-mode live: no fixtures group wired
  const result = await runController(...opts("provision", api)); // plantedEnv has no FIXTURE_AUTH_TOKEN
  for (const alias of FIXTURE_ALIAS_LIST) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "failed", `${alias} must be failed, never unverified`);
    assert.equal(entry.verification.detail, FIXTURE_AUTH_MISSING_DETAIL, `${alias} carries the machine-readable fixture-auth class`);
    assert.ok(result.blockingFailures.some((f) => f.alias === alias), `${alias} blocks provision`);
  }
  // The setup-incomplete learner needs NO fixture op on a fresh create (it is
  // BORN pre-Setup) — it verifies even with the fixture routes dark.
  assert.equal(entryOf(result.manifest, "learner.setup_incomplete").verification.status, "verified");
  // caregiver.restricted is blocked BY caregiver.primary and says so.
  const restricted = entryOf(result.manifest, "caregiver.restricted");
  assert.equal(restricted.verification.status, "failed");
  assert.match(restricted.verification.detail, /blocked by caregiver\.primary/);
});

test("a dark /api/__test__ route (404) fails with the staging-test-mode class naming the surface flag", async () => {
  const { api } = makeFakeApi({ capabilities: { darkFixtures: true } });
  const result = await runController(...opts("provision", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }));
  const expectations = [
    ["learner.alpha", "web", "WEB_TEST_MODE"],
    ["learner.beta", "web", "WEB_TEST_MODE"],
    ["quiz.assigned_unsubmitted", "family-svc", "FAMILY_TEST_MODE"],
    ["homework.ready", "tutor-svc", "TUTOR_TEST_MODE"],
    ["lesson_run.beta_not_started", "learning-svc", "LEARNING_TEST_MODE"],
    ["invite.identity_new_account", "identity-svc", "IDENTITY_TEST_MODE"],
    ["caregiver.primary", "identity-svc", "IDENTITY_TEST_MODE"],
    ["therapist.primary", "identity-svc", "IDENTITY_TEST_MODE"],
    // The canonical entitlement op (family-svc) is attempted first.
    ["billing.pro_upgrade_subject", "family-svc", "FAMILY_TEST_MODE"],
  ];
  for (const [alias, svc, flag] of expectations) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "failed", `${alias} must be failed`);
    assert.equal(entry.verification.detail, stagingTestModeDetail(svc), `${alias} carries the staging-test-mode class verbatim`);
    assert.match(entry.verification.detail, new RegExp(`enable ${flag}=1 and FIXTURE_AUTH_TOKEN`), `${alias} names the exact flag`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures capability present — full convergence with the exact bodies
// ─────────────────────────────────────────────────────────────────────────────

test("provision with the fixtures capability converges every alias with the contract bodies", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("provision", api, { env }));

  const alphaId = entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId;
  const betaId = entryOf(result.manifest, "learner.beta").resolvedIds.learnerId;
  const parentTenant = state.accounts.get(PARENT_EMAIL).tenantId;
  const collaborationId = entryOf(result.manifest, "learner.collaboration").resolvedIds.learnerId;

  // Exact op bodies per the fixed route contracts.
  assert.deepEqual(calls.quizFixture, [{ teacherEmail: TEACHER_EMAIL, learnerId: alphaId }]);
  assert.deepEqual(calls.homeworkAssignment, [{ learnerId: alphaId }]);
  assert.deepEqual(calls.lessonSession, [{ learnerId: betaId, tenantId: parentTenant }], "the lesson op carries the parent tenant (fresh learner ⇒ nothing to infer from)");
  assert.deepEqual(calls.learnerReadiness, [
    { learnerId: alphaId, direction: "ready" },
    { learnerId: betaId, direction: "ready" },
    { learnerId: collaborationId, direction: "ready" },
  ]);
  assert.deepEqual(calls.proEntitlement, [
    { learnerId: collaborationId, planId: "pro" },
    { learnerId: alphaId, planId: "pro" },
    { learnerId: betaId, planId: "premium" },
  ]);
  assert.deepEqual(calls.proEntitlementLocal, [
    { learnerId: collaborationId, planId: "pro" },
    { learnerId: alphaId, planId: "pro" },
    { learnerId: betaId, planId: "premium" },
  ]);
  assert.deepEqual(calls.focusEntitlement, [{ learnerId: alphaId }]);
  assert.equal(entryOf(result.manifest, "focus.entitlement").verification.status, "verified");
  assert.equal(calls.mintInvite.length, 1);
  assert.match(calls.mintInvite[0].email, /^e2e-parent\+new-\d+@example\.com$/, "fresh derived recipient per mint");
  assert.equal(calls.mintInvite[0].ttlMinutes, 90, "ttl comes from required-state.yaml leases.inviteTtlMinutes");
  assert.deepEqual(
    calls.seedAccount.map((c) => ({ email: c.email, role: c.role })).sort((a, b) => a.role.localeCompare(b.role)),
    [
      { email: derive(PARENT_EMAIL, "e2e-caregiver"), role: "CAREGIVER" },
      { email: derive(PARENT_EMAIL, "e2e-therapist"), role: "THERAPIST" },
    ],
  );
  assert.equal(calls.previewInvite.length, 1, "the minted identity invite is verified via the real preview route");
  // The caregiver GRANT converges through the real invite + accept routes,
  // addressed to the caregiver account (distinct from the collab lease).
  assert.equal(calls.createCollab.filter((c) => c.email === derive(PARENT_EMAIL, "e2e-caregiver")).length, 1);
  assert.equal(calls.acceptInvite.length, 1);
  assert.equal(calls.teamInvite.length, 1, "the therapist caseload link converges via the learner-team invite");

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
  // controller actually converged. NAME vars carry the TILE-FACING first name
  // (the split wire's firstName) — the string "Hi {name}!" actually renders.
  const renv = result.manifest.resolvedEnv;
  assert.ok(renv, "a fully-converged provision manifest carries resolvedEnv");
  assert.equal(renv.MAESTRO_LEARNER_ID, alphaId);
  assert.equal(renv.MAESTRO_LEARNER2_ID, betaId);
  assert.equal(renv.MAESTRO_LEARNER_NAME, "Alpha");
  assert.equal(renv.MAESTRO_LEARNER_A_NAME, "Alpha");
  assert.equal(renv.MAESTRO_LEARNER_B_NAME, "Beta");
  // The web strict-Focus journey picks its sign-in tile from this id.
  assert.equal(entryOf(result.manifest, "learner.alpha").resolvedIds.learnerName, "Alpha");
  assert.equal(renv.MAESTRO_SETUP_LEARNER_ID, entryOf(result.manifest, "learner.setup_incomplete").resolvedIds.learnerId);
  assert.equal(renv.MAESTRO_SETUP_LEARNER_NAME, "Setup");
  assert.equal(renv.MAESTRO_FOREIGN_LEARNER_ID, entryOf(result.manifest, "learner.foreign").resolvedIds.learnerId);
  assert.equal(renv.MAESTRO_FOREIGN_LEARNER_NAME, "Foreign");
  assert.equal(renv.MAESTRO_QUIZ_ID, entryOf(result.manifest, "quiz.assigned_unsubmitted").resolvedIds.quizId);
  assert.equal(renv.MAESTRO_ASSIGNMENT_ID, entryOf(result.manifest, "homework.ready").resolvedIds.assignmentId);
  assert.ok(renv.MAESTRO_RESOURCE_SLUG, "resource slug resolved");
  assert.equal(renv.MAESTRO_PRO_SUBJECT, "Science", "the pro subject resolves to the DISPLAY NAME the flow taps");
  assert.ok(renv.MAESTRO_CAREGIVER_UNGRANTED_SECTION, "withheld section resolved");
  for (const key of Object.keys(renv)) {
    assert.ok(!isSecretEnvName(key), `resolvedEnv must never carry a secret-named var (${key})`);
    assert.match(key, /^MAESTRO_[A-Z0-9_]+$/);
  }
  for (const raw of Object.values(result.leasedSecrets)) {
    assert.ok(!Object.values(renv).includes(raw), "no leased token value may appear in resolvedEnv");
  }
});

test("Focus entitlement verification fails when the ordinary parent read is denied", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  api.family.focusEntitlement = async () => {
    throw new Error("Focus entitlement read failed: HTTP 403");
  };
  const result = await runController(
    ...opts("provision", api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }) }),
  );
  const entry = entryOf(result.manifest, "focus.entitlement");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /Focus entitlement read failed: HTTP 403/);
  assert.ok(result.blockingFailures.some((failure) => failure.alias === "focus.entitlement"));
});

test("resolvedEnv carries only VERIFIED aliases — a dark run resolves nothing content-bound", async () => {
  const { api } = makeFakeApi(); // no fixtures capability, no FIXTURE_AUTH_TOKEN
  const result = await runController(...opts("provision", api));
  const renv = result.manifest.resolvedEnv ?? {};
  // Readiness cannot converge on a dark run, so the ready-state learner ids
  // must be absent too — a stale id for a setup-incomplete learner is worse
  // than no id.
  for (const key of ["MAESTRO_QUIZ_ID", "MAESTRO_ASSIGNMENT_ID", "MAESTRO_LEARNER_ID", "MAESTRO_LEARNER2_ID", "MAESTRO_PRO_SUBJECT"]) {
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
    learnerReadiness: calls.learnerReadiness.length,
    proEntitlement: calls.proEntitlement.length,
    proEntitlementLocal: calls.proEntitlementLocal.length,
    acceptInvite: calls.acceptInvite.length,
    teamInvite: calls.teamInvite.length,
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
  assert.equal(calls.learnerReadiness.length, baseline.learnerReadiness, "--only renew never touches readiness evidence");
  assert.equal(calls.proEntitlement.length, baseline.proEntitlement, "--only renew never touches the entitlement");
  assert.equal(calls.proEntitlementLocal.length, baseline.proEntitlementLocal);
  assert.equal(calls.acceptInvite.length, baseline.acceptInvite, "--only renew never converges relationships");
  assert.equal(calls.teamInvite.length, baseline.teamInvite);

  for (const alias of only) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "verified", `${alias} renewed`);
    assert.equal(entry.action, "renewed");
  }
  const excluded = result.manifest.entries.filter((e) => !only.includes(e.alias));
  assert.equal(excluded.length, result.manifest.entries.length - 2);
  for (const entry of excluded) {
    assert.equal(entry.verification.status, "not-selected", `${entry.alias} is not selected: neither silently passed nor failed`);
    assert.match(entry.verification.reason, /^not selected: --only restricted renew to /);
  }
  assert.deepEqual(result.blockingFailures, [], "excluded aliases never block");
  // Readiness: ready on exactly the two required aliases; the rest are listed as not selected.
  assert.equal(result.manifest.readiness.status, "ready");
  assert.deepEqual([...result.manifest.readiness.required].sort(), [...only].sort());
  assert.equal(result.manifest.readiness.notSelected.length, excluded.length);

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

test("buildFixturesApi carries the quiz fixture's availability report and its reason", async () => {
  const body = { quizId: "q-1", linked: true, published: true, questionCount: 2, submissionsCleared: 0 };
  const answer = (extra) => async () => new Response(JSON.stringify({ ...body, ...extra }), { status: 200 });
  const input = { teacherEmail: "t@example.com", learnerId: "l-1" };

  const unavailable = await buildFixturesApi(BASE, FIXTURE_TOKEN, answer({ availableToLearner: false, unavailableReason: "quiz_in_another_tenant" })).quizFixture(input);
  assert.equal(unavailable.availableToLearner, false);
  assert.equal(unavailable.unavailableReason, "quiz_in_another_tenant");
  assert.equal(unavailable.linked, true, "the rows did converge; only the availability is refused");

  const available = await buildFixturesApi(BASE, FIXTURE_TOKEN, answer({ availableToLearner: true })).quizFixture(input);
  assert.equal(available.availableToLearner, true);
  assert.equal("unavailableReason" in available, false);

  // Anything but a literal boolean is "not reported".
  const garbled = await buildFixturesApi(BASE, FIXTURE_TOKEN, answer({ availableToLearner: "false" })).quizFixture(input);
  assert.equal(garbled.availableToLearner, null);
});

test("buildFixturesApi calls the exact BFF /api/__test__ routes with x-fixture-auth and maps 404 to staging-test-mode", async () => {
  const seen = [];
  const answers = {
    "mint-invite": { status: 201, body: { token: "tok-live-1", publicRef: "ref-1", expiresAt: "2026-08-20T12:00:00Z", kind: "identity" } },
    "seed-account": { status: 201, body: { userId: "u-1", created: true } },
    "quiz-fixture": { status: 200, body: { quizId: "q-1", linked: true, published: true, questionCount: 4, submissionsCleared: 1 } },
    "homework-assignment": { status: 201, body: { assignmentId: "hw-1", status: "READY", problemCount: 2 } },
    "lesson-session": { status: 201, body: { sessionId: "ls-1", status: "CONTENT_READY" } },
    "learner-readiness": { status: 200, body: { status: "active", assessed: true, baselined: true } },
    "pro-entitlement": { status: 200, body: { planId: "pro", status: "active" } },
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
  const quiz = await fx.quizFixture({ teacherEmail: "t@example.com", learnerId: "l-1" });
  assert.equal(quiz.submissionsCleared, true, "the live route reports a CLEARED COUNT — a number is a converged state, not a failure");
  assert.equal(quiz.availableToLearner, null, "a family-svc build that does not report availability is unknown, never false");
  await fx.homeworkAssignment({ learnerId: "l-1", replaceExisting: true });
  await fx.lessonSession({ learnerId: "l-2", tenantId: "t-1" });
  const readiness = await fx.learnerReadiness({ learnerId: "l-1", direction: "ready" });
  assert.deepEqual(readiness, { status: "active", assessed: true, baselined: true });
  await fx.proEntitlement({ learnerId: "l-1", planId: "pro" });
  await fx.proEntitlementLocal({ learnerId: "l-1", planId: "pro" });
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
      // The web app IS the BFF — its own fixture routes are direct, no proxy hop.
      `${BASE}/api/__test__/learner-readiness`,
      `${BASE}/api/bff/family/api/__test__/pro-entitlement`,
      `${BASE}/api/__test__/pro-entitlement`,
    ],
    "each op hits exactly its contract route (BFF for the four services, direct for the web surface)",
  );
  for (const s of posts) {
    assert.equal(s.headers["x-fixture-auth"], FIXTURE_TOKEN, `${s.url} sends the shared-secret header`);
    assert.equal(s.headers["content-type"], "application/json");
  }
  assert.deepEqual(posts[0].body, { email: "a@example.com", ttlMinutes: 30 });
  assert.deepEqual(posts[1].body, { email: "c@example.com", password: "pw-secret-1", role: "CAREGIVER", name: "E2E Caregiver" });
  assert.deepEqual(posts[2].body, { teacherEmail: "t@example.com", learnerId: "l-1" });
  assert.deepEqual(posts[3].body, { learnerId: "l-1", replaceExisting: true });
  assert.deepEqual(posts[4].body, { learnerId: "l-2", tenantId: "t-1" });
  assert.deepEqual(posts[5].body, { learnerId: "l-1", direction: "ready" });
  assert.deepEqual(posts[6].body, { learnerId: "l-1", planId: "pro" });
  assert.deepEqual(posts[7].body, { learnerId: "l-1", planId: "pro" });

  // The preview goes to the REAL product route — token in the path, NO fixture
  // header — through the BFF proxy: the web origin serves no /api/auth/invite
  // route of its own (Next.js 404s it), identity-svc does.
  const preview = seen.find((s) => s.url.includes("/api/auth/invite/"));
  assert.equal(preview.url, `${BASE}/api/bff/identity/api/auth/invite/tok-live-1`);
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
  // The web surface maps 404 to its OWN flag + overlay location.
  await assert.rejects(fx404.learnerReadiness({ learnerId: "l-1", direction: "ready" }), (err) => {
    assert.ok(err instanceof FixtureRouteDarkError);
    assert.equal(err.svc, "web");
    assert.equal(err.message, stagingTestModeDetail("web"));
    assert.match(err.message, /WEB_TEST_MODE=1/);
    assert.match(err.message, /infra\/k8s\/web\/overlays\/staging/);
    return true;
  });
});

test("the lease route retries transient 502/503/504 with backoff; other fixture routes fail fast (Deploy-Staging #581)", async () => {
  // Run 35807434495 #581: ONE 502 from the staging BFF during pod rollout
  // killed the entire seed-preflight at fixture-lease. The lease route is a
  // single database compare-and-set, so a replay is reconciled by version —
  // it is the only route allowed to retry.
  const noSleep = async () => {};

  // 502-then-200: the lease call recovers.
  let leaseCalls = 0;
  const flaky = buildFixturesApi(
    BASE,
    FIXTURE_TOKEN,
    async () =>
      ++leaseCalls === 1
        ? new Response("bad gateway", { status: 502 })
        : new Response(JSON.stringify({ ok: true, version: "v1" }), { status: 200 }),
    noSleep,
  );
  const got = await flaky.lease("cas", { resource: "device:pixel-8" });
  assert.deepEqual(got, { ok: true, version: "v1" });
  assert.equal(leaseCalls, 2, "exactly one retry consumed the transient 502");

  // Persistent 502: bounded — 4 attempts, then the SAME error class as before,
  // still never echoing the request body.
  let stuckCalls = 0;
  const stuck = buildFixturesApi(BASE, FIXTURE_TOKEN, async () => {
    stuckCalls++;
    return new Response("bad gateway", { status: 502 });
  }, noSleep);
  await assert.rejects(stuck.lease("read", { resource: "device:pixel-8" }), (err) => {
    assert.match(err.message, /^family-svc \/api\/__test__\/fixture-lease failed: HTTP 502/);
    assert.ok(!err.message.includes("pixel-8"), "request bodies never leak into errors");
    return true;
  });
  assert.equal(stuckCalls, 4, "retries are bounded, not infinite");

  // 404 on the lease route is NOT transient — test mode off fails immediately.
  let darkCalls = 0;
  const dark = buildFixturesApi(BASE, FIXTURE_TOKEN, async () => {
    darkCalls++;
    return new Response("not found", { status: 404 });
  }, noSleep);
  await assert.rejects(dark.lease("read", { resource: "device:pixel-8" }), (err) => err instanceof FixtureRouteDarkError);
  assert.equal(darkCalls, 1, "a dark route is a configuration fact, not a hiccup");

  // Non-lease routes keep failing fast on 502: their mutations are NOT
  // replay-safe, so a blind retry could double-apply.
  let hwCalls = 0;
  const hw = buildFixturesApi(BASE, FIXTURE_TOKEN, async () => {
    hwCalls++;
    return new Response("bad gateway", { status: 502 });
  }, noSleep);
  await assert.rejects(hw.homeworkAssignment({ learnerId: "l-1" }), /tutor-svc \/api\/__test__\/homework-assignment failed: HTTP 502/);
  assert.equal(hwCalls, 1, "non-idempotent routes never retry");
});

// ─────────────────────────────────────────────────────────────────────────────
// 429 RECOVERY (Mobile E2E #588, #595)
//
// #588 and #595 both died on "therapist caseload read failed: HTTP 429"; #588
// also lost a grants read and all eight lease releases. The retry policy
// itself is unit-tested in http-retry-policy.test.mjs; these tests pin how the
// controller's LIVE wiring uses it: which requests replay, which never do,
// that semantic and auth failures stay failures, and that nothing secret
// reaches a diagnostic line.
// ─────────────────────────────────────────────────────────────────────────────

/** A fake clock + scripted fetch for the controller's transport. */
function fakeTransport(script, { signal } = {}) {
  let now = Date.parse("2026-09-24T17:13:00Z");
  const sent = [];
  const logs = [];
  let i = 0;
  const transport = createHttpTransport({
    fetchImpl: async (url, init) => {
      sent.push({
        url: String(url),
        method: init?.method ?? "GET",
        body: init?.body ?? null,
        requestId: new Headers(init?.headers).get("x-request-id"),
        idempotencyKey: new Headers(init?.headers).get("idempotency-key"),
      });
      const step = script[Math.min(i++, script.length - 1)];
      now += 150;
      return typeof step === "function" ? step(String(url), init) : step.clone();
    },
    deps: {
      now: () => now,
      random: () => 0,
      sleep: async (ms, sig) => {
        if (sig?.aborted) throw new Error("aborted");
        now += ms;
      },
    },
    log: (line) => logs.push(line),
    ...(signal ? { signal } : {}),
  });
  return { transport, sent, logs, elapsed: () => now - Date.parse("2026-09-24T17:13:00Z") };
}
const json200 = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** What family-svc's @fastify/rate-limit sends on a 429, as the BFF now relays it. */
const limiter429 = (retryAfter) =>
  new Response(JSON.stringify({ statusCode: 429, error: "Too Many Requests", message: "Rate limit exceeded, retry in 1 minute" }), {
    status: 429,
    headers: { "retry-after": retryAfter, "x-ratelimit-limit": "120", "x-ratelimit-remaining": "0", "x-ratelimit-reset": retryAfter, "x-request-id": "upstream-rid-1" },
  });
/** A 429 WITHOUT the limiter signature (ingress, a handler, anything else). */
const bare429 = (retryAfter = "5") => new Response("slow down", { status: 429, headers: { "retry-after": retryAfter } });
const THERAPIST_SESSION = { userId: "th-1", tenantId: "t-1", accessToken: "therapist-bearer-SECRET" };
const PARENT_SESSION = { userId: "p-1", tenantId: "t-1", cookie: "aivo_session=parent-cookie-SECRET" };
const LEARNER_UUID = "e50facc4-06d4-4837-9d45-4c6862310ded";

test("device invite profile must identify this authenticated user and its verified address", async () => {
  const session = { userId: "fixture-1", accessToken: "synthetic-token" };
  const email = "device@example.test";
  for (const [id, address, verified, expected] of [
    ["fixture-1", email.toUpperCase(), true, true],
    ["other-id", email, true, false],
    ["fixture-1", "other@example.test", true, false],
    ["fixture-1", email, false, false],
  ]) {
    const t = fakeTransport([(url, init) => {
      assert.equal(new URL(url).pathname, "/api/bff/identity/api/users/me/profile");
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer synthetic-token");
      return json200({ profile: { id, email: address, emailVerified: verified } });
    }]);
    assert.equal(await buildLiveApi(BASE, {}, t.transport).family.verifiedInvitationRecipient(session, email), expected);
  }
});

test("adaptive domains transport preserves fresh and completed projections without defaulting missing fields", async () => {
  for (const entryCheck of [
    { available: true, status: null, sessionId: null },
    { available: true, status: "completed", sessionId: "old-session" },
  ]) {
    const domains = [{ tutorSlug: "cadence", entryCheck }];
    const t = fakeTransport([json200({ domains })]);
    const result = await buildLiveApi(BASE, {}, t.transport).learning.adaptiveDomains(PARENT_SESSION, LEARNER_UUID);
    assert.deepEqual(result, { domains });
    assert.equal(t.sent[0].url, `${BASE}/api/bff/learning/api/learning/learners/${LEARNER_UUID}/adaptive/domains`);
  }
  for (const domain of [
    null,
    { entryCheck: { available: true, status: null, sessionId: null } },
    { tutorSlug: "cadence", entryCheck: { available: true } },
    { tutorSlug: "cadence", entryCheck: { available: true, status: null, sessionId: 42 } },
  ]) {
    const t = fakeTransport([json200({ domains: [domain] })]);
    await assert.rejects(
      buildLiveApi(BASE, {}, t.transport).learning.adaptiveDomains(PARENT_SESSION, LEARNER_UUID),
      /adaptive domains read returned/,
    );
  }
});

// Mobile E2E run 43668927185: curriculum.version_publishable failed with only
// "teacher curriculum upload failed: HTTP 500 Internal Server Error" — the
// cause family-svc put in `message` never reached the log.
test("teacher curriculum upload failure carries the server's message and code, bounded and token-free", async () => {
  const TEACHER_SESSION = { userId: "teacher-1", tenantId: "t-1", accessToken: "teacher-bearer-SECRET" };
  const input = { filename: "plan.txt", contentType: "text/plain", contentBase64: Buffer.from("UPLOAD-BODY-SECRET ".repeat(8)).toString("base64") };
  const rofs = "EROFS: read-only file system, mkdir '/data/syllabi/curriculum/consumer/0f6c3c52-3b7e-4f5e-9d0c-1f2e3d4c5b6a'";
  const t = fakeTransport([json200({ statusCode: 500, code: "EROFS", error: "Internal Server Error", message: rofs }, 500)]);
  const err = await buildLiveApi(BASE, {}, t.transport).teacherCurriculum.uploadDocument(TEACHER_SESSION, input).then(
    () => assert.fail("a 500 must reject"),
    (e) => e,
  );
  assert.equal(err.message, `teacher curriculum upload failed: HTTP 500 Internal Server Error: ${rofs} (code EROFS)`);
  assert.equal(t.sent.length, 1, "a 500 is never replayed (the alias still requires a 201)");
  assert.equal(t.sent[0].url, `${BASE}/api/bff/family/api/teacher/curriculum/documents`);
  assert.doesNotMatch(err.message, /SECRET|UPLOAD-BODY/);

  // The BFF envelope shape, a long message and planted token-shaped runs.
  const planted = `upstream said Bearer abc.def.ghi and key ${"A1b2C3d4".repeat(8)} ${"then a long tail ".repeat(30)}`;
  const t2 = fakeTransport([json200({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: planted } }, 502)]);
  const err2 = await buildLiveApi(BASE, {}, t2.transport).teacherCurriculum.uploadDocument(TEACHER_SESSION, input).then(
    () => assert.fail("a 502 must reject"),
    (e) => e,
  );
  assert.match(err2.message, /^teacher curriculum upload failed: HTTP 502 upstream said Bearer \[redacted\] and key \[redacted\] /);
  assert.match(err2.message, /… \(code SERVICE_UNREACHABLE\)$/);
  assert.doesNotMatch(err2.message, /abc\.def\.ghi|A1b2C3d4A1b2/);
  assert.ok(err2.message.length < 320, `bounded line, got ${err2.message.length} chars`);

  // Non-string fields and a non-JSON body add nothing; the status still names the failure.
  const t3 = fakeTransport([json200({ error: 42, message: { nested: true }, code: null }, 500)]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t3.transport).teacherCurriculum.uploadDocument(TEACHER_SESSION, input),
    (e) => e.message === "teacher curriculum upload failed: HTTP 500",
  );
  const t4 = fakeTransport([new Response("<html>bad gateway</html>", { status: 502 })]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t4.transport).teacherCurriculum.uploadDocument(TEACHER_SESSION, input),
    (e) => e.message === "teacher curriculum upload failed: HTTP 502",
  );
});

test("teacher curriculum archive (D13 prune) calls the teacher's own archive route as the teacher and fails on anything but {archived:true}", async () => {
  const TEACHER_SESSION = { userId: "teacher-1", tenantId: "t-1", accessToken: "teacher-bearer-SECRET" };
  const t = fakeTransport([json200({ archived: true })]);
  await buildLiveApi(BASE, {}, t.transport).teacherCurriculum.archiveVersion(TEACHER_SESSION, "v/1");
  assert.equal(t.sent.length, 1);
  assert.equal(t.sent[0].url, `${BASE}/api/bff/family/api/teacher/curriculum/versions/v%2F1/archive`);
  assert.equal(t.sent[0].method, "POST");
  const t2 = fakeTransport([json200({ error: "Cannot archive a ARCHIVED version" }, 409)]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t2.transport).teacherCurriculum.archiveVersion(TEACHER_SESSION, "v1"),
    (e) => /^teacher curriculum archive failed: HTTP 409 .*Cannot archive a ARCHIVED version/.test(e.message),
  );
  assert.equal(t2.sent.length, 1, "a 409 is never replayed");
});

test("canonical roster probe (D10) counts the parent's owned learners, never a co-parent seat", async () => {
  const t = fakeTransport([
    json200({
      activities: [],
      learners: [
        { id: "owned-1", name: "A", relationship: "owner" },
        { id: "legacy-1", name: "B" },
        { id: "seat-1", name: "C", relationship: "co_parent", permissions: [] },
        { id: "other-1", name: "D", relationship: "something_new" },
      ],
    }),
  ]);
  const ids = await buildLiveApi(BASE, {}, t.transport).family.canonicalLearnerIds(PARENT_SESSION);
  assert.deepEqual([...ids].sort(), ["legacy-1", "owned-1"]);
  assert.equal(t.sent[0].url, `${BASE}/api/bff/family/api/family/activity-feed/${PARENT_SESSION.userId}`);
});

test("describeUpstreamError keeps the plain error string when the body carries only that", () => {
  assert.equal(describeUpstreamError({ error: "Teacher role required" }), "Teacher role required");
  assert.equal(describeUpstreamError({ error: "File rejected: magic_mismatch", code: "magic_mismatch" }), "File rejected: magic_mismatch (code magic_mismatch)");
  assert.equal(describeUpstreamError({ message: "only a message" }), "only a message");
  // A JWT or a base64url key echoed without a Bearer prefix never survives,
  // even though "-" and "_" split it into short runs; a uuid path does.
  const jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ0ZWFjaGVyLTEi_LCJ0aWQiOiJ0LTEifQ.c2ln-bmF0dXJl_c2VjcmV0";
  const urlKey = `sk_live_${"Ab9-_x".repeat(8)}`;
  const leaked = describeUpstreamError({ error: "Unauthorized", message: `token ${jwt} key ${urlKey} at /data/syllabi/0f6c3c52-3b7e-4f5e-9d0c-1f2e3d4c5b6a` });
  assert.equal(leaked, "Unauthorized: token [redacted] key [redacted] at /data/syllabi/0f6c3c52-3b7e-4f5e-9d0c-1f2e3d4c5b6a");
  assert.equal(describeUpstreamError(null), "");
  assert.equal(describeUpstreamError("text"), "");
});

test("baseline readiness reads the canonical assessment BFF endpoint", async () => {
  const t = fakeTransport([json200({ status: "ready", canStart: true, blockers: [] })]);
  const api = buildLiveApi(BASE, {}, t.transport);

  assert.deepEqual(await api.family.baselineReadiness(PARENT_SESSION, LEARNER_UUID), {
    status: "ready",
    canStart: true,
    blockerCodes: [],
  });
  assert.deepEqual(
    t.sent.map(({ method, url }) => ({ method, url })),
    [{
      method: "GET",
      url: `${BASE}/api/bff/assessment/api/assessments/baseline/${encodeURIComponent(LEARNER_UUID)}/readiness`,
    }],
    "exactly one GET uses the canonical readiness BFF route",
  );
});

test("baseline readiness preserves only blocker codes from direct and enveloped projections", async () => {
  const projection = {
    status: "waiting_for_required_inputs", canStart: false,
    blockers: [{ code: "required_guardian_consent", member: { displayName: "Not for diagnostics" } }],
  };
  for (const body of [projection, { status: "success", data: projection }]) {
    const t = fakeTransport([json200(body)]);
    assert.deepEqual(await buildLiveApi(BASE, {}, t.transport).family.baselineReadiness(PARENT_SESSION, LEARNER_UUID), {
      status: "waiting_for_required_inputs", canStart: false, blockerCodes: ["required_guardian_consent"],
    });
  }
});

test("baseline readiness rejects missing or malformed blockers instead of dropping them", async () => {
  for (const blockers of [undefined, null, {}, [null], [{}], [{ code: 42 }], [{ code: "" }]]) {
    const t = fakeTransport([json200({ status: "ready", canStart: true, blockers })]);
    await assert.rejects(
      buildLiveApi(BASE, {}, t.transport).family.baselineReadiness(PARENT_SESSION, LEARNER_UUID),
      /canonical baseline readiness/,
    );
  }
});

test("baseline guardian consent uses the ordinary scoped parent route with synthetic evidence", async () => {
  const t = fakeTransport([(_url, init) => {
    assert.equal(new Headers(init.headers).get("cookie"), PARENT_SESSION.cookie);
    return json200({ status: "success", data: { id: "consent-1", status: "active" } });
  }]);
  await buildLiveApi(BASE, {}, t.transport).family.grantGuardianConsent(PARENT_SESSION, LEARNER_UUID, "e2e-fixture:android-1-1:baseline-handoff");
  assert.equal(t.sent.length, 1);
  assert.equal(t.sent[0].method, "POST");
  assert.equal(t.sent[0].url, `${BASE}/api/compliance/consent`);
  assert.deepEqual(JSON.parse(t.sent[0].body), {
    action: "grant",
    learnerId: LEARNER_UUID,
    method: "in_app_attestation",
    scope: "ai_tutoring,data_processing,third_party_ai",
    evidenceRef: "e2e-fixture:android-1-1:baseline-handoff",
  });
});

test("baseline guardian consent rejects errors and incomplete success responses", async () => {
  for (const response of [
    json200({ status: "error", error: { code: "FORBIDDEN" } }, 403),
    json200({ status: "success" }),
    json200({ status: "success", data: { status: "active" } }),
    json200({ status: "success", data: { id: "consent-1", status: "revoked" } }),
  ]) {
    const t = fakeTransport([response]);
    await assert.rejects(
      buildLiveApi(BASE, {}, t.transport).family.grantGuardianConsent(PARENT_SESSION, LEARNER_UUID, "e2e-fixture:android-1-1:baseline-handoff"),
      /guardian consent grant failed: HTTP/,
    );
  }
});

test("guardian consent read uses the ordinary scoped parent route and returns the web-ledger state", async () => {
  for (const active of [true, false]) {
    const t = fakeTransport([(_url, init) => {
      assert.equal(new Headers(init.headers).get("cookie"), PARENT_SESSION.cookie);
      return json200({ status: "success", data: { learnerId: LEARNER_UUID, active, thirdPartyAi: false } });
    }]);
    assert.equal(await buildLiveApi(BASE, {}, t.transport).family.guardianConsentActive(PARENT_SESSION, LEARNER_UUID), active);
    assert.equal(t.sent.length, 1);
    assert.equal(t.sent[0].method, "GET");
    assert.equal(t.sent[0].url, `${BASE}/api/compliance/consent?learnerId=${encodeURIComponent(LEARNER_UUID)}`);
  }
});

test("guardian consent read rejects errors and responses without a boolean active flag", async () => {
  for (const response of [
    json200({ status: "error", error: { code: "FORBIDDEN" } }, 403),
    json200({ status: "success" }),
    json200({ status: "success", data: { active: "true" } }),
  ]) {
    const t = fakeTransport([response]);
    await assert.rejects(
      buildLiveApi(BASE, {}, t.transport).family.guardianConsentActive(PARENT_SESSION, LEARNER_UUID),
      /guardian consent read failed: HTTP/,
    );
  }
});

test("parent assessment submit returns canonical sync status and posts the parent relationship", async () => {
  const t = fakeTransport([
    json200({ status: "success", data: { syncStatus: "sync_failed", syncError: "status_400" } }),
  ]);
  const api = buildLiveApi(BASE, {}, t.transport);

  assert.deepEqual(await api.family.submitAssessment(PARENT_SESSION, LEARNER_UUID), {
    syncStatus: "sync_failed",
    syncError: "status_400",
  });
  assert.equal(t.sent.length, 1);
  assert.equal(t.sent[0].method, "POST");
  assert.equal(t.sent[0].url, `${BASE}/api/assessments/${encodeURIComponent(LEARNER_UUID)}/submit`);
  assert.deepEqual(JSON.parse(t.sent[0].body), { relationship: "parent" });
});

test("parent assessment submit rejects a missing sync status with a TypeError", async () => {
  const t = fakeTransport([json200({ status: "success", data: { syncError: null } })]);
  const api = buildLiveApi(BASE, {}, t.transport);

  await assert.rejects(
    api.family.submitAssessment(PARENT_SESSION, LEARNER_UUID),
    { name: "TypeError", message: /syncStatus must be a string/ },
  );
});

test("#595: the therapist caseload read waits out Retry-After 45 then 60 and returns the caseload", async () => {
  const t = fakeTransport([limiter429("45"), limiter429("60"), json200([{ id: "alpha-1", name: "E2E Alpha" }])]);
  const api = buildLiveApi(BASE, {}, t.transport);
  const rows = await t.transport.withAlias("therapist.primary", () => api.family.therapistCaseload(THERAPIST_SESSION));
  assert.deepEqual(rows, [{ id: "alpha-1", name: "E2E Alpha" }]);
  assert.equal(t.sent.length, 3);
  assert.ok(t.elapsed() >= 105_000, "both server delays were waited in full — never clamped to 30 s");
  assert.equal(t.logs.length, 2, "one diagnostic line per replay");
  assert.match(
    t.logs[0],
    /^\[http-retry\] GET \/api\/bff\/family\/api\/family\/therapist\/caseload alias=therapist\.primary status=429 attempt=1 reason=rate-limited retry-after=45 s \(delta-seconds\) wait=45\.0s elapsed=\d+\.\ds x-request-id=fxc-[a-z0-9]+-\d+ upstream-request-id=upstream-rid-1$/,
  );
  const totals = t.transport.ledger.totals();
  assert.deepEqual(totals, { requests: 1, attempts: 3, rateLimited: 2, waitMs: 105_000, failures: 0 });
  assert.match(formatRequestLedger(t.transport.ledger)[1], /1× GET \/api\/bff\/family\/api\/family\/therapist\/caseload \(3 attempts\) 429×2 waited 105\.0s/);
});

test("a persistent 429 fails the caseload read with rate-limit-budget-exhausted, inside the elapsed budget", async () => {
  const t = fakeTransport([limiter429("60")]);
  const api = buildLiveApi(BASE, {}, t.transport);
  await assert.rejects(api.family.therapistCaseload(THERAPIST_SESSION), (err) => {
    assert.match(err.message, /^rate-limit-budget-exhausted: GET \/api\/bff\/family\/api\/family\/therapist\/caseload — 429 asks for a 60 s/);
    return true;
  });
  assert.ok(t.elapsed() < 180_000, "never exceeds the 180 s budget");
  assert.equal(t.sent.length, 3);
  assert.equal(t.transport.ledger.totals().failures, 1);
});

test("auth, policy and shape failures stay failures: never replayed, never turned into an empty caseload", async () => {
  for (const [res, pattern] of [
    [json200({ error: "unauthorized" }, 401), /therapist caseload read failed: HTTP 401/],
    [json200({ error: "Access denied" }, 403), /therapist caseload read failed: HTTP 403/],
    [json200({ clients: [] }), /therapist caseload read failed: HTTP 200/],
    [new Response("<html>", { status: 200 }), /therapist caseload read failed: HTTP 200/],
  ]) {
    const t = fakeTransport([res, json200([])]);
    const api = buildLiveApi(BASE, {}, t.transport);
    await assert.rejects(api.family.therapistCaseload(THERAPIST_SESSION), pattern);
    assert.equal(t.sent.length, 1, "exactly one request");
  }
});

test("reads the controller used to send with a bare fetch now recover a 429 too (canonical roster probe, invite preview)", async () => {
  const t = fakeTransport([limiter429("2"), json200({ learners: [{ id: "a" }, { id: "b" }] })]);
  const api = buildLiveApi(BASE, {}, t.transport);
  assert.deepEqual([...(await api.family.canonicalLearnerIds(PARENT_SESSION))], ["a", "b"]);
  assert.equal(t.sent.length, 2);

  const t2 = fakeTransport([bare429("3"), json200({ ok: true })]);
  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, fetch, undefined, t2.transport);
  assert.deepEqual(await fx.previewInvite("raw-invite-token-SECRET"), { ok: true, detail: "HTTP 200" });
  assert.equal(t2.sent.length, 2);
  assert.ok(t2.logs.every((l) => !l.includes("raw-invite-token")), "the invite token never reaches a log line");
  assert.match(t2.logs[0], /GET \/api\/bff\/identity\/api\/auth\/invite\/:id/);
});

test("an add-learner save carries the operation reference the BFF requires (428 IDEMPOTENCY_KEY_REQUIRED without one)", async () => {
  // The validator this must satisfy, read from the route so the two cannot drift.
  const route = readFileSync(path.resolve(HERE, "../../apps/web/src/app/api/parent/learners/route.ts"), "utf8");
  const validator = "/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/";
  assert.ok(
    route.includes(`if (!${validator}.test(idemKey)) return fail("IDEMPOTENCY_KEY_REQUIRED"`),
    "POST /api/parent/learners still refuses a save without a well-formed Idempotency-Key",
  );
  const wellFormed = /^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/;

  const created = () => json200({ status: "success", data: { id: "l-1", firstName: "Alpha" } }, 201);
  const t = fakeTransport([created(), created()]);
  const api = buildLiveApi(BASE, {}, t.transport);
  await api.family.createLearner(PARENT_SESSION, { firstName: "Alpha", gradeBand: "g35" });
  await api.family.createLearner(PARENT_SESSION, { firstName: "Beta", gradeBand: "k2" });
  assert.equal(t.sent.length, 2);
  for (const s of t.sent) {
    assert.equal(s.method, "POST");
    assert.ok(s.url.endsWith("/api/parent/learners"));
    assert.match(s.idempotencyKey ?? "", wellFormed, "the save carries a well-formed operation reference");
  }
  assert.notEqual(t.sent[0].idempotencyKey, t.sent[1].idempotencyKey, "one reference per attempt, never reused across saves");
  assert.match(learnerOperationKey(), wellFormed);

  // The older self-contained provisioner posts to the same route.
  const provisioner = readFileSync(path.resolve(HERE, "../ops/provision-staging-e2e-fixtures.mts"), "utf8");
  assert.ok(
    /\/api\/parent\/learners`,[\s\S]{0,400}"idempotency-key": learnerOperationKey\(\)/.test(provisioner),
    "provision-staging-e2e-fixtures.mts sends the operation reference too",
  );
});

test("writes replay a 429 only with declared idempotency or the pre-handler limiter signature", async () => {
  // idempotent (register answers 409 EMAIL_TAKEN on a replay after success): replayed even on a bare 429
  let t = fakeTransport([bare429(), json200({ status: "success", data: { userId: "u" } }, 201)]);
  assert.equal(await buildLiveApi(BASE, {}, t.transport).family.register("e@x.test", "pw", "E2E", "PARENT"), "created");
  assert.equal(t.sent.length, 2);

  // unsafe (a learner is created per call): NEVER replayed, even with the limiter signature
  t = fakeTransport([limiter429("2"), json200({ status: "success", data: { id: "l-2", firstName: "Beta" } }, 201)]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t.transport).family.createLearner(PARENT_SESSION, { firstName: "Beta", gradeBand: "3-5" }),
    /rate-limited-write-not-replayed: POST \/api\/parent\/learners — 429 on a write with no verified idempotency/,
  );
  assert.equal(t.sent.length, 1, "no duplicate learner");

  // pre-handler-429 (a caregiver invite is minted per call): replayed only with the signature
  t = fakeTransport([limiter429("2"), json200({ id: "inv-1", token: "tok", publicRef: "r", expiresAt: "x" }, 201)]);
  const inv = await buildLiveApi(BASE, {}, t.transport).family.createCaregiverInvite(PARENT_SESSION, LEARNER_UUID, "cg@x.test");
  assert.equal(inv.id, "inv-1");
  assert.equal(t.sent.length, 2);
  t = fakeTransport([bare429(), json200({ id: "inv-2", token: "tok" }, 201)]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t.transport).family.createCaregiverInvite(PARENT_SESSION, LEARNER_UUID, "cg@x.test"),
    /rate-limited-write-not-replayed: POST \/api\/bff\/family\/api\/access\/learner\/:id\/invite\/caregiver — 429 without the pre-handler limiter signature/,
  );
  assert.equal(t.sent.length, 1, "no second invite minted on an unproven 429");

  // fixture routes: the same rule, per FIXTURE_ROUTE_REPLAY
  assert.equal(FIXTURE_ROUTE_REPLAY["homework-assignment"], "pre-handler-429");
  assert.equal(FIXTURE_ROUTE_REPLAY["fixture-lease"], "idempotent");
  t = fakeTransport([bare429(), json200({ assignmentId: "a-1", status: "READY", problemCount: 3 }, 201)]);
  await assert.rejects(
    buildFixturesApi(BASE, FIXTURE_TOKEN, fetch, undefined, t.transport).homeworkAssignment({ learnerId: "l-1" }),
    /rate-limited-write-not-replayed: POST \/api\/bff\/tutor\/api\/__test__\/homework-assignment/,
  );
  assert.equal(t.sent.length, 1);
  t = fakeTransport([limiter429("2"), json200({ assignmentId: "a-1", status: "READY", problemCount: 3 }, 201)]);
  const hw = await buildFixturesApi(BASE, FIXTURE_TOKEN, fetch, undefined, t.transport).homeworkAssignment({ learnerId: "l-1" });
  assert.equal(hw.assignmentId, "a-1");
  assert.equal(t.sent.length, 2, "a limiter-signed 429 proves the create never ran");
});

test("#588: a lease release refused with 429 waits out Retry-After 60 instead of stranding the lease", async () => {
  const t = fakeTransport([limiter429("60"), json200({ ok: true, version: "v2" })]);
  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, fetch, undefined, t.transport);
  assert.deepEqual(await fx.lease("cas", { resource: "parent.roster", expectedVersion: "v1", record: null }), { ok: true, version: "v2" });
  assert.equal(t.sent.length, 2);
  assert.ok(t.elapsed() >= 60_000);
});

test("cancellation stops reads and rate-limit waits, but a lease release still goes out", async () => {
  const ac = new AbortController();
  ac.abort(new Error("SIGTERM received"));
  const t = fakeTransport([json200({ ok: true, version: "v2" })], { signal: ac.signal });
  const api = buildLiveApi(BASE, { FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN }, t.transport);
  await assert.rejects(api.family.therapistCaseload(THERAPIST_SESSION), /cancelled: GET \/api\/bff\/family\/api\/family\/therapist\/caseload/);
  assert.equal(t.sent.length, 0, "a cancelled read is never sent");
  assert.deepEqual(await api.fixtures.lease("cas", { resource: "parent.roster", expectedVersion: "v1", record: null }), { ok: true, version: "v2" });
  assert.equal(t.sent.length, 1, "the release is not cancelled with the run");
});

test("the subjects fallback never hides an exhausted rate-limit budget behind the web-local read", async () => {
  // 600 s cannot fit the 180 s budget (a 120 s wait would: server delays up to the budget are honoured).
  const t = fakeTransport([limiter429("600"), json200({ status: "success", data: { planId: "free" } })]);
  const api = buildLiveApi(BASE, {}, t.transport);
  await assert.rejects(api.billing.subjects(PARENT_SESSION, "l-1"), /rate-limit-budget-exhausted: GET \/api\/bff\/billing/);
  assert.equal(t.sent.length, 1, "the web-local route was not consulted");
});

test("no diagnostic line or error carries cookies, bearer tokens, passwords or emails", async () => {
  const t = fakeTransport([limiter429("1"), limiter429("1"), limiter429("1"), limiter429("1"), limiter429("1"), limiter429("1")]);
  const api = buildLiveApi(BASE, {}, t.transport);
  let message = "";
  await api.family.login("e2e.parent+secret@example.test", "hunter2-PASSWORD").catch((err) => { message = err.message; });
  const everything = message + t.logs.join("\n") + JSON.stringify(t.transport.ledger.rows());
  for (const needle of ["hunter2", "PASSWORD", "e2e.parent", "SECRET", "Rate limit exceeded"]) {
    assert.ok(!everything.includes(needle), `leaked ${needle}`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// EXACT E2E-NAMESPACE CONVERGENCE
//
// The original defect: verification asked "are the required learners PRESENT?"
// — a SUBSET test that passed happily with stale E2E learners still on the
// roster, so a device flow could greet, tap, or hand off to a learner no
// contract described. These prove the question is now an EQUALITY, and that the
// equality's blast radius stops exactly at the E2E namespace.
// ─────────────────────────────────────────────────────────────────────────────

/** Converge an empty staging to the canonical state and return the fake + ids. */
async function convergedFixture(extra = {}) {
  const made = makeFakeApi({ capabilities: { fixtures: true, ...(extra.capabilities ?? {}) } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const first = await runController(...opts("converge", made.api, { env, ...extra.opts }));
  return { ...made, env, first };
}

const parentLearners = (state) => state.accounts.get(PARENT_EMAIL).learners;
const pcOf = (result, name) => result.postconditions.find((pc) => pc.name === name);

test("Arabic uiLocale residue on parent.primary is HEALED by converge (run 33321090261's poison)", async () => {
  // A language flow died between committing العربية and restoring English —
  // the stored row survives clearState and every later sign-in re-applies it,
  // so 30 flows across five shards failed English copy asserts on «مرحبًا بعودتك».
  // The device reconciles under the NATIVE transport, so that is where the
  // poison lives.
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { uiLocaleNative: "ar" } } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  const result = await runController(...opts("converge", api, { env }));

  assert.deepEqual(calls.languageSet, [{ transport: "native", uiLocale: "en" }], "exactly one PATCH, under the native transport, to the contract locale");
  assert.equal(state.uiLocaleNative, "en", "the native-store row now carries the contract locale");
  const pc = pcOf(result, "parent.uiLocale");
  assert.equal(pc.status, "pass");
  assert.match(pc.detail, /native\(bearer→web-local store\): healed ar → en/);

  // Idempotence: a clean row is read, never re-written.
  const second = await runController(...opts("converge", api, { env }));
  assert.equal(calls.languageSet.length, 1, "no second write for an already-clean row");
  assert.equal(pcOf(second, "parent.uiLocale").status, "pass");
  assert.match(pcOf(second, "parent.uiLocale").detail, /as required/);
});

test("SPLIT-BRAIN poison: native store Arabic while the web store is clean is still healed (run 33355540887's miss)", async () => {
  // The cookie-session read answered "no stored row" while the device kept
  // rendering Arabic — the row lived in the web-local twin keyed by the
  // Bearer actor. A cookie-only heal MUST NOT pass this fixture.
  const { api, calls, state } = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { state: { uiLocaleNative: "ar", uiLocaleWeb: "en" } },
  });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  const result = await runController(...opts("converge", api, { env }));

  assert.deepEqual(calls.languageSet, [{ transport: "native", uiLocale: "en" }], "the heal reaches the native store the device reads");
  assert.equal(state.uiLocaleNative, "en");
  assert.equal(state.uiLocaleWeb, "en", "the clean web store is untouched");
  const pc = pcOf(result, "parent.uiLocale");
  assert.equal(pc.status, "pass");
  assert.match(pc.detail, /native\(bearer→web-local store\): healed ar → en/);
  assert.match(pc.detail, /web\(cookie→identity store\): uiLocale=en as required/);
});

test("no stored language row is CLEAN, not drift — nothing is written", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  const result = await runController(...opts("converge", api, { env }));

  assert.deepEqual(calls.languageSet, [], "an unstored preference is never seeded by the controller");
  const pc = pcOf(result, "parent.uiLocale");
  assert.equal(pc.status, "pass");
  assert.match(pc.detail, /native\(bearer→web-local store\): no stored row · web\(cookie→identity store\): no stored row/);
});

test("a long refused lease refreshes the parent session before language reads and avoids a 401", async () => {
  const { api, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const events = [];
  const originalLogin = api.family.login.bind(api.family);
  const originalLanguageRead = api.language.read.bind(api.language);
  let loginEpoch = 0;
  let targetRun = false;
  let targetInitialLoginEpoch = null;
  let waitMs = 0;
  let longWaitCompleted = false;
  let nowMs = Date.now();

  api.family.login = async (...args) => {
    const session = await originalLogin(...args);
    loginEpoch += 1;
    if (targetRun && targetInitialLoginEpoch === null) targetInitialLoginEpoch = loginEpoch;
    events.push({ type: "login", epoch: loginEpoch });
    return { ...session, authEpoch: loginEpoch };
  };
  api.language.read = async (session) => {
    const transport = session?.cookie ? "cookie" : "bearer";
    events.push({ type: "language-read", transport, epoch: session?.authEpoch });
    if (
      longWaitCompleted &&
      session?.cookie &&
      session.authEpoch === targetInitialLoginEpoch
    ) {
      throw new Error("language-preferences read failed: HTTP 401 UNAUTHENTICATED");
    }
    return originalLanguageRead(session);
  };

  const holder = await runController(...opts("preflight", api, {
    env,
    leaseStore,
    lane: "locale-holder",
    only: ["parent.primary"],
    leaseResources: ["parent.language-preferences"],
  }));
  assert.equal(holder.blockingFailures.length, 0);
  events.length = 0;
  targetRun = true;
  const [targetOpts, targetDeps] = opts("preflight", api, {
    env,
    leaseStore,
    lane: "locale-reader",
    only: ["parent.primary"],
    leaseSharedResources: ["parent.language-preferences"],
    leaseWaitSeconds: 125,
    now: () => new Date(nowMs),
  });
  const target = await runController(targetOpts, {
    ...targetDeps,
    sleep: async (milliseconds) => {
      waitMs += milliseconds;
      nowMs += milliseconds;
      longWaitCompleted = waitMs > 120_000;
    },
  });

  assert.ok(waitMs > 120_000, `the simulated refused wait exceeded 120s (${waitMs}ms)`);
  assert.equal(target.leases.find((lease) => lease.resource === "parent.language-preferences")?.status, "refused");
  const refreshedLogin = events.findIndex(
    (event, index) => event.type === "login" && index > 0,
  );
  const cookieRead = events.findIndex((event) => event.type === "language-read" && event.transport === "cookie");
  assert.ok(refreshedLogin >= 0 && refreshedLogin < cookieRead, JSON.stringify(events));
  assert.equal(pcOf(target, "parent.uiLocale").status, "pass");
  assert.doesNotMatch(pcOf(target, "parent.uiLocale").detail, /401/);
});

test("a drifted uiLocale with NO language capability wired fails honestly, never silently", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { uiLocaleNative: "ar" } } });
  delete api.language;
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  const result = await runController(...opts("converge", api, { env }));

  const pc = pcOf(result, "parent.uiLocale");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /capability-absent/);
  assert.ok(result.blockingFailures.length > 0, "an unhealable contract requirement BLOCKS the run");
});

test("an EXTRA E2E-managed learner is converged away (exactly, and only inside the namespace)", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  // Drift: a previous buggy converge minted an orphan inside the E2E namespace.
  const orphan = await api.family.createLearner(session, { firstName: "Ghost E2E", gradeBand: "g35" });
  assert.equal(parentLearners(state).length, 6, "staging now carries one learner too many");
  calls.removeLearner.length = 0;

  const result = await runController(...opts("converge", api, { env }));

  assert.equal(result.blockingFailures.length, 0, "convergence repairs the drift rather than failing");
  assert.deepEqual(
    calls.removeLearner.map((c) => c.expectedName),
    ["Ghost E2E"],
    "ONLY the unexpected E2E-managed learner is removed",
  );
  assert.equal(parentLearners(state).length, 5, "the roster is exact again, with the baseline-handoff transient preserved");
  assert.equal(result.manifest.roster.actualCount, 4);
  assert.equal(result.manifest.roster.expectedCount, 4);
  assert.equal(result.manifest.roster.extraRemoved, 1);
  assert.deepEqual(result.manifest.roster.extraFound, ["Ghost E2E"], "the manifest names what it removed");
  assert.equal(result.manifest.roster.exact, true);
  assert.equal(pcOf(result, "roster.no-extra-e2e-managed").status, "pass");
  assert.equal(result.audit.rosterExtrasRemoved, 1);
  assert.ok(!parentLearners(state).some((l) => l.id === orphan.id));
});

test("an extra E2E-managed learner FAILS the preflight when it cannot be converged away", async () => {
  // Same drift, on a deployment WITHOUT the roster-repair route: the extra must
  // stop the lane, never be tolerated the way the old subset check tolerated it.
  const { api, state, env } = await convergedFixture({ capabilities: { roster: false } });
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await api.family.createLearner(session, { firstName: "Ghost E2E", gradeBand: "g35" });

  const result = await runController(...opts("converge", api, { env }));

  assert.ok(result.blockingFailures.length > 0, "an unexpected E2E learner BLOCKS — it is never tolerated");
  const pc = pcOf(result, "roster.no-extra-e2e-managed");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /Ghost E2E/);
  assert.match(pc.detail, /no roster-repair capability is wired/);
  assert.equal(result.manifest.roster.exact, false);
  assert.equal(entryOf(result.manifest, "parent.primary").verification.status, "failed");
  assert.equal(parentLearners(state).length, 6, "nothing was deleted on the deployment that cannot repair");
});

test("a DUPLICATE canonical learner is repaired down to exactly one, deterministically", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const before = parentLearners(state).find((l) => l.firstName === "Alpha E2E");
  // Drift: a retried converge minted a SECOND "Alpha E2E".
  const dup = await api.family.createLearner(session, { firstName: "Alpha E2E", gradeBand: "g35" });
  state.readiness.set(dup.id, true);
  assert.equal(parentLearners(state).filter((l) => l.firstName === "Alpha E2E").length, 2);
  calls.removeLearner.length = 0;

  const result = await runController(...opts("converge", api, { env }));

  assert.equal(result.blockingFailures.length, 0);
  assert.equal(parentLearners(state).filter((l) => l.firstName === "Alpha E2E").length, 1, "exactly one alpha remains");
  assert.equal(result.manifest.roster.duplicatesRepaired, 1);
  assert.equal(pcOf(result, "roster.no-duplicates").status, "pass");
  // Deterministic survivor (smallest id): every lane repairs in the SAME
  // direction, so two lanes can never fight over which copy to keep.
  const survivor = parentLearners(state).find((l) => l.firstName === "Alpha E2E");
  assert.equal(survivor.id, [before.id, dup.id].sort()[0]);
  assert.equal(entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId, survivor.id);
});

test("a duplicate ACCEPTED caregiver grant is repaired to the exact grant count", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const original = state.grants.filter((g) => g.relationship === "caregiver" && g.status === "ACCEPTED");
  assert.equal(original.length, 1);
  // Drift: a retried acceptance left a second ACCEPTED grant for the same holder.
  state.grants.push({ ...original[0], id: "grant-duplicate-zzz" });
  calls.revokeGrant.length = 0;

  const result = await runController(...opts("converge", api, { env }));

  assert.deepEqual(calls.revokeGrant, ["grant-duplicate-zzz"], "the surplus grant is revoked, the survivor kept");
  assert.equal(result.manifest.grants.actualCount, 1);
  assert.equal(result.manifest.grants.expectedCount, 1);
  assert.equal(result.manifest.grants.duplicatesRepaired, 1);
  assert.equal(result.manifest.grants.exact, true);
  assert.equal(pcOf(result, "grants.exact").status, "pass");
  assert.equal(result.blockingFailures.length, 0);
});

test("a web-local GHOST duplicate never survives at the expense of the real learner", async () => {
  // The roster read is the WEB app's and can list rows family-svc has never
  // seen. Picking the duplicate survivor purely by smallest id could keep such
  // a ghost and delete the REAL learner — with its plan assignment, quiz
  // submissions and teacher link — after which the alias stops resolving.
  const { api, calls, state, env } = await convergedFixture();
  const real = parentLearners(state).find((l) => l.firstName === "Alpha E2E");
  // A ghost with a LEXICOGRAPHICALLY SMALLER id than the real learner.
  parentLearners(state).push({
    id: "00000000-0000-4000-8000-000000000001",
    firstName: "Alpha E2E",
    gradeBand: "g35",
    canonical: false,
  });
  state.readiness.set("00000000-0000-4000-8000-000000000001", true);
  calls.removeLearner.length = 0;

  const result = await runController(...opts("converge", api, { env }));

  // The GHOST is the one offered for removal — never the real learner.
  assert.deepEqual(
    calls.removeLearner.map((c) => c.learnerId),
    ["00000000-0000-4000-8000-000000000001"],
    "only the ghost is offered for removal, whatever its id sorts as",
  );
  assert.ok(
    parentLearners(state).some((l) => l.id === real.id),
    "the REAL family-svc learner survives, with its plan assignment and content intact",
  );
  assert.equal(entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId, real.id, "the alias still resolves to it");

  // family-svc cannot delete a row it never had, so the ghost stays on the web
  // roster — and the run says so instead of claiming an exactness it did not
  // reach. Failing here is the point: a ghost duplicate needs the web-local
  // store repaired, which is not this controller's to do.
  assert.equal(result.manifest.roster.duplicatesRepaired, 0, "nothing is claimed repaired");
  assert.equal(pcOf(result, "roster.no-duplicates").status, "fail");
  assert.match(pcOf(result, "roster.no-duplicates").detail, /learner\.alpha×2/);
  assert.ok(result.blockingFailures.length > 0, "an unrepairable duplicate blocks the lane");
});

test("a ghost the removal route cannot see is NOT counted as removed", async () => {
  // family-svc answers `already_absent` (a success) for a row it has never
  // seen, while the web roster still lists it. Trusting that boolean counted
  // the ghost as removed AND still present — a doubled `extraFound` and a
  // failure message blaming the route. The counts are measured instead.
  const { api, state, env } = await convergedFixture();
  parentLearners(state).push({
    id: "00000000-0000-4000-8000-0000000000ff",
    firstName: "Ghost E2E",
    gradeBand: "g35",
    canonical: false,
  });

  const result = await runController(...opts("converge", api, { env }));

  assert.deepEqual(result.manifest.roster.extraFound, ["Ghost E2E"], "counted once, not twice");
  assert.equal(result.manifest.roster.extraRemoved, 0, "nothing actually went away, so nothing is claimed removed");
  assert.equal(result.manifest.roster.exact, false);
  assert.equal(result.manifest.roster.actualCount, 5, "the web roster still lists it, and the count says so");
  const pc = pcOf(result, "roster.no-extra-e2e-managed");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /Ghost E2E/);
  assert.ok(result.blockingFailures.length > 0, "an extra that cannot be converged away still blocks");
});

test("NON-E2E data is never deleted, never counted, and never even offered to the removal route", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  // A real family shares the fixture parent. None of these are E2E-managed:
  // a single-token name, a name that merely CONTAINS the marker, and a name
  // whose marker is not the LAST token.
  const bystanders = [];
  for (const name of ["Mia", "E2E Notes", "Sam e2e-kid", "Priya Sharma"]) {
    bystanders.push(await api.family.createLearner(session, { firstName: name, gradeBand: "k2" }));
  }
  calls.removeLearner.length = 0;

  const result = await runController(...opts("converge", api, { env }));

  assert.deepEqual(calls.removeLearner, [], "the removal route is never called for anything outside the namespace");
  for (const b of bystanders) {
    assert.ok(parentLearners(state).some((l) => l.id === b.id), `bystander "${b.firstName}" survives untouched`);
  }
  assert.equal(result.manifest.roster.actualCount, 4, "bystanders are not counted against the exact roster");
  assert.equal(result.manifest.roster.nonE2ePreserved, 4, "they are reported as deliberately preserved");
  assert.equal(result.manifest.roster.exact, true);
  assert.equal(pcOf(result, "roster.non-e2e-preserved").status, "pass");
  assert.equal(result.blockingFailures.length, 0, "real data on the fixture parent does not fail the contract");

  // And the guard holds even if a caller asks directly for a non-E2E learner.
  const refused = await api.roster.removeLearner(session, {
    learnerId: bystanders[0].id,
    expectedName: "Mia",
    nameMarker: "E2E",
  });
  assert.equal(refused.removed, false);
  assert.match(refused.detail, /not_in_e2e_namespace/);
});

// ─────────────────────────────────────────────────────────────────────────────
// MUTABLE STATE: Android must never contaminate iOS
// ─────────────────────────────────────────────────────────────────────────────

test("Android changes the subject selection; the iOS preflight restores the required initial state", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, state, env } = await convergedFixture();
  const androidLane = { env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES };
  const iosLane = { env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES };

  // 1. Android's preflight: holds the lease and starts from the canonical state.
  const androidPreflight = await runController(...opts("preflight", api, androidLane));
  assert.equal(androidPreflight.blockingFailures.length, 0);
  assert.equal(androidPreflight.manifest.subjectSelection.targetUnselected, true);
  assert.deepEqual(androidPreflight.manifest.subjectSelection.selected, ["Music"], "the flow starts on the canonical selection");

  // 2. The Android device flow SAVES a subject and dies before its revert step
  //    — exactly the run that used to poison every later consumer.
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  await api.billing.putSubjects(session, alphaId, ["science"]);
  assert.deepEqual((await api.billing.subjects(session, alphaId)).selected.map((o) => o.name), ["Science"]);

  // 3. Android's lane releases its lease when the job ends.
  await runController(...opts("cleanup", api, androidLane));

  // 4. iOS's preflight reconverges: the contaminated selection is re-armed.
  const iosPreflight = await runController(...opts("preflight", api, iosLane));
  assert.equal(iosPreflight.blockingFailures.length, 0, "iOS starts clean instead of inheriting Android's write");
  assert.equal(iosPreflight.manifest.subjectSelection.reset, true, "the manifest records that it re-armed the state");
  assert.deepEqual(iosPreflight.manifest.subjectSelection.selected, ["Music"], "back to the exact canonical set");
  assert.equal(iosPreflight.manifest.subjectSelection.targetUnselected, true);
  assert.equal(iosPreflight.manifest.subjectSelection.targetSubject, "Science");
  assert.equal(pcOf(iosPreflight, "subject-selection.exact").status, "pass");
  assert.equal(pcOf(iosPreflight, "subject-selection.target-unselected").status, "pass");
  assert.equal(iosPreflight.audit.subjectSelectionReset, true);
  // The live state agrees with the manifest — this is a real write, not a claim.
  assert.deepEqual((await api.billing.subjects(session, alphaId)).selected, [{ id: "music", name: "Music" }]);
});

test("the staging web workflow restores subjects left selected by a mobile lane", async () => {
  const workflow = readFileSync(path.resolve(HERE, "../../.github/workflows/deploy-staging.yml"), "utf8");
  const aliases = workflow.match(/--only (parent\.primary,[^\s]+)/)?.[1];
  assert.ok(aliases, "the staging workflow declares its convergence alias subset");
  const { api, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  const canonical = (await api.billing.subjects(session, alphaId)).selected;
  await api.billing.putSubjects(session, alphaId, ["science"]);

  const result = await runController(...opts("converge", api, {
    env,
    platform: "web",
    lane: "web",
    only: aliases.split(","),
    leaseStore: new InMemoryLeaseStore(),
  }));
  assert.equal(result.blockingFailures.length, 0, JSON.stringify(result.blockingFailures));
  assert.equal(pcOf(result, "subject-selection.exact").status, "pass");
  assert.equal(result.audit.subjectSelectionReset, true);
  assert.deepEqual((await api.billing.subjects(session, alphaId)).selected, canonical);
});

test("the manual fixture workflow forwards the care-team invite secret to the controller", () => {
  const workflow = readFileSync(path.resolve(HERE, "../../.github/workflows/provision-staging-e2e-fixtures.yml"), "utf8");
  const controller = workflow.split("- name: Run the controller with the repo's own secrets")[1]?.split("\n        run:")[0];
  assert.ok(controller, "the controller step has an explicit environment");
  assert.match(controller, /MAESTRO_CARE_TEAM_INVITE_EMAIL: \$\{\{ secrets\.MAESTRO_CARE_TEAM_INVITE_EMAIL \}\}/);
});

test("the manual fixture workflow hands the care-team invite address to the controller env ONLY — never argv, never a log line", () => {
  const workflow = readFileSync(path.resolve(HERE, "../../.github/workflows/provision-staging-e2e-fixtures.yml"), "utf8");
  const mentions = workflow.split("\n").filter((line) => line.includes("MAESTRO_CARE_TEAM_INVITE_EMAIL"));
  // Exactly the one env mapping: no echo, no step summary, no --flag, no other job.
  assert.deepEqual(
    mentions.map((line) => line.trim()),
    ["MAESTRO_CARE_TEAM_INVITE_EMAIL: ${{ secrets.MAESTRO_CARE_TEAM_INVITE_EMAIL }}"],
  );
  // ...and it reaches the same step that runs the controller, like mobile-e2e.yml's lanes.
  const step = workflow.split("- name: Run the controller with the repo's own secrets")[1]?.split("\n      - name:")[0] ?? "";
  assert.match(step, /MAESTRO_CARE_TEAM_INVITE_EMAIL: \$\{\{ secrets\.MAESTRO_CARE_TEAM_INVITE_EMAIL \}\}/);
  assert.match(step, /scripts\/ops\/staging-fixture-controller\.mts "\$\{VERB\}"/);
});

test("the target-unselected postcondition is FALSIFIABLE: a selected configured subject fails the lane", async () => {
  // Regression: `target` was drawn from the unselected candidates, so
  // "target is unselected" was true by construction and could never catch the
  // very contamination it existed to catch. Worse, when the configured subject
  // was selected the code silently retargeted a different one — publishing a
  // subject into resolvedEnv that was not the one the flow taps.
  const leaseStore = new InMemoryLeaseStore();
  const { api, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  await api.billing.putSubjects(session, alphaId, ["science"]); // the configured subject, selected

  // A verb that does NOT re-arm mutable state must now report this honestly.
  const readOnly = await runController(...opts("verify", api, { env, leaseStore, only: ["billing.pro_upgrade_subject"] }));
  const pc = pcOf(readOnly, "subject-selection.target-unselected");
  assert.equal(pc.status, "fail", "an inherited selection is caught, not papered over");
  assert.match(pc.detail, /"Science" is already SELECTED/);
  assert.match(pc.detail, /previous platform's mutation inherited/);
  assert.equal(readOnly.manifest.subjectSelection.targetSubject, "Science", "and it never retargets a different subject");
  assert.equal(entryOf(readOnly.manifest, "billing.pro_upgrade_subject").verification.status, "failed");

  // A preflight, which DOES re-arm, repairs it and passes.
  const preflight = await runController(
    ...opts("preflight", api, { env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES }),
  );
  assert.equal(pcOf(preflight, "subject-selection.target-unselected").status, "pass");
  assert.equal(preflight.manifest.subjectSelection.targetSubject, "Science");
  assert.equal(preflight.manifest.subjectSelection.reset, true);
});

test("a configured subject missing from the deploy's catalogue fails instead of retargeting", async () => {
  const { api, env: base } = await convergedFixture();
  const env = { ...base, MAESTRO_PRO_SUBJECT: "Astrophysics" };
  const result = await runController(...opts("converge", api, { env }));
  const pc = pcOf(result, "subject-selection.target-unselected");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /not in this deploy's eligible catalogue/);
  assert.match(pc.detail, /Science, Coding/);
  assert.ok(result.blockingFailures.length > 0, "the flow would tap a chip that does not render — stop first");
  // resolvedEnv must not publish a substitute the flow was never told about.
  assert.equal(result.manifest.resolvedEnv?.MAESTRO_PRO_SUBJECT, undefined);
});

test("a lane that does NOT hold the lease writes nothing and fails before Maestro", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, calls, env } = await convergedFixture();
  const common = { env, leaseStore, only: PREFLIGHT_ALIASES };

  const android = await runController(
    ...opts("preflight", api, { ...common, lane: "android-shard1", platform: "android" }),
  );
  assert.equal(android.blockingFailures.length, 0);
  calls.putSubjects.length = 0;

  // A second lane races in while Android still holds the identity.
  const ios = await runController(...opts("preflight", api, { ...common, lane: "ios-shard1", platform: "ios" }));

  assert.ok(ios.blockingFailures.length > 0, "the lane stops BEFORE Maestro rather than mutating a leased identity");
  assert.match(ios.blockingFailures[0].detail, /lease\.exclusive FAILED/);
  assert.match(pcOf(ios, "lease.exclusive").detail, /is held by .*#android-shard1/);
  assert.deepEqual(calls.putSubjects, [], "a lane without the lease writes NOTHING");
  assert.equal(ios.manifest.lease.mutable[0].status, "refused");
  assert.equal(android.manifest.lease.mutable[0].status, "held");
  assert.equal(android.manifest.lease.lane, "android-shard1");
  assert.match(android.manifest.lease.leaseOwner, /#android-shard1$/);
});

test("two parallel mutable consumers cannot lease the same identity (controller level)", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const lane = (name, platform) =>
    opts("preflight", api, { env, leaseStore, lane: name, platform, only: PREFLIGHT_ALIASES });

  const [a, b] = await Promise.all([
    runController(...lane("android-shard1", "android")),
    runController(...lane("android-shard2", "android")),
  ]);
  const held = [a, b].filter((r) => r.leases.every((l) => l.status === "held"));
  const refused = [a, b].filter((r) => r.leases.some((l) => l.status === "refused"));
  assert.equal(held.length, 1, "exactly one shard may hold the mutable identity");
  assert.equal(refused.length, 1);
  assert.equal(held[0].blockingFailures.length, 0);
  assert.ok(refused[0].blockingFailures.length > 0, "the loser fails loudly instead of racing the winner");
});

test("the shared converge RELEASES its lease, so the lane preflights that follow can acquire", async () => {
  // Regression: converge acquired the mutable lease and never released it. The
  // seeding job finishes long before the lane jobs start, so every lane
  // preflight was refused until the 20-minute TTL ran out — a green plane going
  // red on nothing but how long the app build took.
  const leaseStore = new InMemoryLeaseStore();
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  const converge = await runController(...opts("converge", made.api, { env, leaseStore, lane: "seed" }));
  assert.equal(converge.blockingFailures.length, 0);
  assert.equal(converge.leases[0].status, "released", "it held the lease across its writes, then gave it back");
  assert.match(converge.leases[0].detail, /then released for the lanes that follow/);
  assert.deepEqual(converge.audit.leasesHeld, [], "nothing is still held when converge returns");
  // Every contract resource, acquired (and so reported) in the ONE global
  // order every lane uses — sorted by name, across exclusive and shared
  // modes — so two lanes can never deadlock on an ordering inversion.
  assert.deepEqual(converge.audit.leasesReleased, [
    "invite.collaboration",
    "learner.alpha.care-team",
    "learner.alpha.entry_check",
    "learner.alpha.focus",
    "learner.alpha.progress",
    "learner.baseline_handoff.baseline",
    "learner.beta.care-team",
    "learner.iep_canonical.iep",
    "lesson_run.beta",
    "parent.billing",
    "parent.language-preferences",
    "parent.notifications.read-state",
    "parent.roster",
    "parent.school-affiliation",
    "subjects:learner.alpha",
    "teacher.curriculum.version",
    "tenant.entitlements",
  ]);
  assert.equal(
    (await leaseStore.read("subjects:learner.alpha")).record,
    null,
    "and the lease is gone by the time converge returns",
  );

  // The lane preflight that follows acquires cleanly — no TTL wait.
  const preflight = await runController(
    ...opts("preflight", made.api, { env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES }),
  );
  assert.equal(preflight.blockingFailures.length, 0, "the lane is not blocked by the seeding pass");
  assert.equal(preflight.leases[0].status, "held");
  assert.equal(preflight.leases[0].acquisition, "fresh", "a released lease is a FREE slot, not a stale takeover");

  // preflight, by contrast, KEEPS its lease for the device flow that follows.
  assert.equal(
    (await leaseStore.read("subjects:learner.alpha")).record.owner.endsWith("#android-shard1"),
    true,
  );
});

test("an ABANDONED lease is recovered by the next lane once it expires", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  // required-state.yaml: mutableLeases.ttlMinutes = 135 (a lease must outlast a device shard window;
  // e2e-plan.mjs refuses any shard whose lease window does not end inside it).
  const at = (iso) => () => new Date(iso);
  const dead = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES,
      now: at("2026-08-28T10:00:00.000Z"),
    }),
  );
  assert.equal(dead.leases[0].status, "held");
  assert.equal(dead.leases[0].expiresAt, "2026-08-28T12:15:00.000Z");

  // The lane dies without releasing. Inside the TTL the identity stays locked.
  const tooEarly = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES,
      now: at("2026-08-28T12:14:00.000Z"),
    }),
  );
  assert.equal(tooEarly.leases[0].status, "refused", "a live lease is honored right up to its expiry");

  // Past the expiry the next lane recovers it — recorded as a takeover, and the
  // lane converges normally, so an interrupted run never wedges the plane.
  const recovered = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES,
      now: at("2026-08-28T12:16:00.000Z"),
    }),
  );
  assert.equal(recovered.leases[0].status, "held");
  assert.equal(recovered.leases[0].acquisition, "stale-takeover");
  assert.equal(recovered.blockingFailures.length, 0);
  assert.equal(pcOf(recovered, "lease.exclusive").status, "pass");
});

test("release is idempotent and never drops another lane's lease", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const androidLane = { env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES };

  await runController(...opts("preflight", api, androidLane));
  const firstRelease = await runController(...opts("cleanup", api, androidLane));
  assert.equal(firstRelease.leases[0].status, "released", "a lease this lane gave back is `released`, never `refused`");
  assert.match(firstRelease.leases[0].detail, /released by this lane/);
  // Releasing again is a no-op success, not an error.
  const secondRelease = await runController(...opts("cleanup", api, androidLane));
  assert.match(secondRelease.leases[0].detail, /nothing to release/);
  assert.equal(secondRelease.blockingFailures.length, 0);

  // iOS takes the freed identity; Android's cleanup must now leave it alone.
  await runController(...opts("preflight", api, { env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES }));
  const intruding = await runController(...opts("cleanup", api, androidLane));
  assert.match(intruding.leases[0].detail, /left alone: held by .*#ios-shard1/);
  assert.equal((await leaseStore.read("subjects:learner.alpha")).record.owner.endsWith("#ios-shard1"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// IDEMPOTENCE: the same contract, the same hash, every time
// ─────────────────────────────────────────────────────────────────────────────

test("repeated convergence produces the SAME canonical hash and the same converged state", async () => {
  const { api, env, first } = await convergedFixture();
  const second = await runController(...opts("converge", api, { env }));
  const third = await runController(...opts("converge", api, { env }));

  for (const r of [first, second, third]) {
    assert.equal(r.manifest.stateHashes.converged, true, "every pass ends at the intended canonical state");
    assert.equal(r.manifest.stateHashes.after, r.manifest.stateHashes.canonical);
  }
  assert.equal(second.manifest.stateHashes.canonical, first.manifest.stateHashes.canonical, "the intended state is contract-derived and stable");
  assert.equal(second.manifest.stateHashes.after, first.manifest.stateHashes.after, "convergence is idempotent");
  assert.equal(third.manifest.stateHashes.after, second.manifest.stateHashes.after);
  // An already-converged run observes the canonical state going IN, not just coming out.
  assert.equal(second.manifest.stateHashes.before, second.manifest.stateHashes.canonical);
  assert.equal(third.manifest.stateHashes.before, third.manifest.stateHashes.canonical);
  assert.equal(pcOf(third, "state.converged").status, "pass");
});

test("the BEFORE hash is taken ahead of this run's writes, for every component the run changes", async () => {
  const { api, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;

  // Drift each mutable component the controller repairs.
  await api.billing.putSubjects(session, alphaId, ["science"]);          // subject selection
  const accepted = state.grants.find((g) => g.status === "ACCEPTED");
  state.grants.push({ ...accepted, id: "grant-dup-for-before" });        // duplicate grant
  await api.family.createLearner(session, { firstName: "Ghost E2E", gradeBand: "g35" }); // extra learner

  const result = await runController(...opts("converge", api, { env }));

  // Everything was repaired, so AFTER is canonical…
  assert.equal(result.manifest.stateHashes.after, result.manifest.stateHashes.canonical);
  // …and BEFORE is not, because it was captured ahead of the repairs.
  assert.notEqual(
    result.manifest.stateHashes.before,
    result.manifest.stateHashes.canonical,
    "the BEFORE hash must show the drift the run found, not the state it left behind",
  );
  assert.equal(result.manifest.roster.extraRemoved, 1);
  assert.equal(result.manifest.grants.duplicatesRepaired, 1);
  assert.equal(result.manifest.subjectSelection.reset, true);
});

test("the roles component carries only roles a real sign-in PROVED", async () => {
  // Regression: the projection used to fall back to the contract's own
  // expectation for an alias nobody signed in as, so the component equalled
  // canonical by construction and could not contradict anything.
  const { api, state, env } = await convergedFixture();

  // An identity whose ACTUAL role differs from the contract must be caught.
  const teacherEmail = derive(PARENT_EMAIL, "e2e-teacher");
  state.accounts.get(teacherEmail).role = "PARENT";
  const wrong = await runController(...opts("converge", api, { env }));
  assert.equal(pcOf(wrong, "roles.exact").status, "fail");
  assert.match(pcOf(wrong, "roles.exact").detail, /teacher\.primary expected TEACHER, signed in as PARENT/);
  assert.equal(
    wrong.manifest.stateHashes.converged,
    false,
    "a proven-wrong role moves the observed state away from canonical",
  );
  assert.ok(wrong.blockingFailures.length > 0);

  // And a scope that proves NO role says so, rather than claiming agreement.
  state.accounts.get(teacherEmail).role = "TEACHER";
  const scoped = await runController(...opts("converge", api, { env, only: ["resource.article"] }));
  assert.equal(pcOf(scoped, "roles.exact").status, "pass");
  assert.match(pcOf(scoped, "roles.exact").detail, /no role membership was exercised/);
});

test("the web's lowercase role dialect satisfies roles.exact — same fact, different dialect (run 33234254612)", async () => {
  // The live /api/auth/token answers `role=parent` (apps/web ROLE_MAP maps
  // identity-svc's UPPERCASE enum to the frontend's lowercase union). The
  // contract speaks identity-svc; the dialect difference is not a mismatch.
  const { api, env } = await convergedFixture();
  const native = api.family.tokenSignIn.bind(api.family);
  api.family.tokenSignIn = async (email, password) => {
    const r = await native(email, password);
    return r.ok ? { ...r, role: String(r.role).toLowerCase(), detail: `role=${String(r.role).toLowerCase()}` } : r;
  };

  const result = await runController(...opts("converge", api, { env }));

  assert.equal(pcOf(result, "roles.exact").status, "pass");
  assert.match(pcOf(result, "roles.exact").detail, /parent\.primary=PARENT/, "the projection speaks the contract dialect");
  assert.equal(pcOf(result, "state.converged").status, "pass", "a dialect is never a divergence");
  assert.deepEqual(result.blockingFailures, []);

  // A REAL mismatch still fails through the normalization — dialect handling
  // must never launder a genuinely wrong role.
  api.family.tokenSignIn = async (email, password) => {
    const r = await native(email, password);
    if (!r.ok) return r;
    const role = email === TEACHER_EMAIL ? "parent" : String(r.role).toLowerCase();
    return { ...r, role, detail: `role=${role}` };
  };
  const wrong = await runController(...opts("converge", api, { env }));
  assert.equal(pcOf(wrong, "roles.exact").status, "fail");
  assert.match(pcOf(wrong, "roles.exact").detail, /teacher\.primary expected TEACHER, signed in as PARENT/);
});

test("the roster's display grade-band dialect satisfies state.converged — same fact, different dialect (run 33267345304)", async () => {
  // The live /api/parent/learners serves the web's DISPLAY bands ("3-5",
  // "K-2" from learner-dto gradeBand()) while the contract speaks AddLearner
  // tokens (g35, k2). Same fact, two spellings — the hashed projection must
  // normalize, not diverge.
  const DISPLAY = { g35: "3-5", k2: "K-2", g68: "6-8", g912: "9-12", preK: "Pre-K" };
  const { api, env } = await convergedFixture();
  const native = api.family.listLearners.bind(api.family);
  api.family.listLearners = async (session) =>
    (await native(session)).map((l) => ({ ...l, gradeBand: DISPLAY[l.gradeBand] ?? l.gradeBand }));

  const result = await runController(...opts("converge", api, { env }));
  assert.equal(pcOf(result, "state.converged").status, "pass", "a dialect is never a divergence");
  assert.deepEqual(result.blockingFailures, []);

  // A genuinely different band still fails through the normalization — the
  // dialect map must never launder real grade drift.
  api.family.listLearners = async (session) =>
    (await native(session)).map((l) => ({
      ...l,
      gradeBand: String(l.firstName).startsWith("Alpha") ? "6-8" : (DISPLAY[l.gradeBand] ?? l.gradeBand),
    }));
  const drifted = await runController(...opts("converge", api, { env }));
  assert.equal(pcOf(drifted, "state.converged").status, "fail");
  assert.match(pcOf(drifted, "state.converged").detail, /roster/);
});

test("a freshly created k2 learner reads band \"K\" on the roster and still satisfies state.converged (run 44320983324)", async () => {
  // Why the wire says "K": the k2 token is stored at the band's lowest grade,
  // and the roster DTO returns a digit-less grade verbatim. Both read from
  // source, so this test fails if either stops being true.
  const grades = readFileSync(path.resolve(HERE, "../../packages/grade-placement/src/grades.ts"), "utf8");
  assert.ok(grades.includes('k2: ["K", "1", "2"],'), "K is the lowest grade of the k2 band");
  const placement = readFileSync(path.resolve(HERE, "../../packages/grade-placement/src/placement.ts"), "utf8");
  assert.ok(placement.includes("GRADES_IN_LEGACY_BAND[gradeInput.band][0]"), "a band token resolves to the band's lowest grade");
  const dto = readFileSync(path.resolve(HERE, "../../apps/web/src/server/services/family/learner-dto.ts"), "utf8");
  assert.ok(/export function gradeBand\(grade: string\): string \{\n\s+const n = Number\(.*\);\n\s+if \(!n\) return grade;/.test(dto), "the roster DTO returns a digit-less grade verbatim");

  const { api, env } = await convergedFixture();
  const native = api.family.listLearners.bind(api.family);
  // The split ios family on its first converge: k2 learners read "K", g35 learners read "3-5".
  const FRESH = { g35: "3-5", k2: "K" };
  api.family.listLearners = async (session) =>
    (await native(session)).map((l) => ({ ...l, gradeBand: FRESH[l.gradeBand] ?? l.gradeBand }));
  const result = await runController(...opts("converge", api, { env }));
  assert.equal(pcOf(result, "state.converged").status, "pass", "Kindergarten is in the K-2 band, not a divergence");
  assert.deepEqual(result.blockingFailures, []);

  // "K" is laundered only INTO k2: a g35 learner that reads "K" is real drift.
  api.family.listLearners = async (session) =>
    (await native(session)).map((l) => ({
      ...l,
      gradeBand: String(l.firstName).startsWith("Alpha") ? "K" : (FRESH[l.gradeBand] ?? l.gradeBand),
    }));
  const drifted = await runController(...opts("converge", api, { env }));
  assert.equal(pcOf(drifted, "state.converged").status, "fail");
  assert.match(pcOf(drifted, "state.converged").detail, /roster/);
});

test("a --only that excludes a contract learner still converges the namespace to exactness (run 33234254612)", async () => {
  // roster.exact is namespace-wide by design — a lane restricted to the
  // aliases its flows read must still find (and leave) the WHOLE E2E
  // namespace exact. So a converge that owns the roster may create a contract
  // learner its --only never named; otherwise the invariant is unsatisfiable
  // for scoped runs against drifted staging (the seed-preflight deadlock).
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const only = ["parent.primary", "learner.alpha", "learner.beta", "billing.pro_upgrade_subject"];

  const result = await runController(...opts("converge", api, { env, only }));

  assert.ok(
    calls.createLearner.some((c) => c.firstName === "Setup E2E"),
    "the unselected contract learner is created — namespace repair is not scoped by --only",
  );
  assert.equal(pcOf(result, "roster.exact").status, "pass");
  assert.equal(result.manifest.roster.actualCount, 4);
  assert.equal(pcOf(result, "state.converged").status, "pass");
  assert.deepEqual(result.blockingFailures, []);

  // The alias itself stays EXCLUDED in the manifest — the namespace claim
  // lives in the postconditions, not in a verification the flows never ran.
  const excluded = entryOf(result.manifest, "learner.setup_incomplete");
  assert.equal(excluded.verification.status, "not-selected");
  assert.match(excluded.verification.reason, /^not selected: --only restricted /);
  assert.ok(result.manifest.readiness.notSelected.includes("learner.setup_incomplete"));
  assert.ok(!result.manifest.readiness.required.includes("learner.setup_incomplete"));
});

test("the canonical hash MOVES when the contract moves, and drift shows up as a before/after split", async () => {
  const { api, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await api.family.createLearner(session, { firstName: "Ghost E2E", gradeBand: "g35" });

  const repair = await runController(...opts("converge", api, { env }));
  assert.notEqual(repair.manifest.stateHashes.before, repair.manifest.stateHashes.canonical, "the drift is visible in the BEFORE hash");
  assert.equal(repair.manifest.stateHashes.after, repair.manifest.stateHashes.canonical, "and gone from the AFTER hash");
  assert.equal(repair.audit.beforeStateHash, repair.manifest.stateHashes.before);
  assert.equal(repair.audit.afterStateHash, repair.manifest.stateHashes.after);

  // A contract change moves the intended hash — evidence produced against the
  // old contract can never masquerade as satisfying the new one.
  const bumped = REQUIRED_STATE.replace("      - alias: learner.beta\n        name: Beta E2E", "      - alias: learner.beta\n        name: Beta Renamed E2E");
  assert.notEqual(bumped, REQUIRED_STATE, "the contract fixture was actually edited");
  const other = await runController(
    { verb: "verify", base: BASE, namespace: "shared-424242-1", platform: "shared", requiredStateText: bumped, env },
    { api },
  );
  assert.notEqual(other.manifest.stateHashes.canonical, repair.manifest.stateHashes.canonical);
});

// ─────────────────────────────────────────────────────────────────────────────
// MANIFEST hygiene for the new fields
// ─────────────────────────────────────────────────────────────────────────────

test("the manifest reports lease owner, exact counts and postconditions — and still carries no credential", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const result = await runController(
    ...opts("preflight", api, { env, leaseStore, lane: "android-shard2", platform: "android", only: PREFLIGHT_ALIASES }),
  );
  const m = result.manifest;

  assert.doesNotThrow(() => assertValidManifest(m));
  assert.equal(m.lease.lane, "android-shard2");
  assert.match(m.lease.leaseOwner, /^artpromedia\/aivo_learning\/424242\/1#android-shard2$/);
  assert.equal(m.roster.expectedCount, 4);
  assert.equal(m.roster.actualCount, 4);
  assert.equal(typeof m.subjectSelection.targetUnselected, "boolean");
  assert.ok(m.postconditions.length > 0);
  assert.ok(m.postconditions.every((pc) => pc.name && pc.detail && ["pass", "warn", "fail"].includes(pc.status)));
  assert.match(m.stateHashes.canonical, /^sha256:[0-9a-f]{16}$/);

  // Sanitized aliases, never credentials: no SECRET-named planted value and no
  // address of any kind appears anywhere in the serialized manifest. (The repo
  // slug is deliberately present — it is half of the lease owner, and it is not
  // a secret.)
  const serialized = result.serializedManifest;
  assert.deepEqual(scanForSecretLeaks(serialized, plantedEnv()), [], "the manifest must not contain any planted secret");
  assert.ok(!serialized.includes("@"), "no address (parent, caregiver, or derived) may appear in a manifest");
});

test("a subsystem this run never read is ABSENT from the manifest, not reported as 0 of N", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const result = await runController(
    ...opts("preflight", api, { env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES }),
  );
  // The lane preflight reads the roster and the mutable selection, but is not
  // asked about the caregiver grant — so there is no grants report to
  // misread as "0 of 1 grants missing".
  assert.ok(result.manifest.roster, "the roster IS this lane's business");
  assert.ok(result.manifest.subjectSelection, "so is the mutable selection");
  assert.equal(result.manifest.grants, undefined, "the un-read grant subsystem is absent, not reported as failing");
  assert.ok(!result.postconditions.some((pc) => pc.name === "grants.exact"));

  // The full converge, which IS asked about grants, reports them.
  const full = await runController(...opts("converge", api, { env }));
  assert.equal(full.manifest.grants.actualCount, 1);
});

test("a manifest may not claim a convergence its own hashes contradict", () => {
  const base = {
    schemaVersion: 1,
    fixtureRevision: "r2026-08-28.1",
    environment: "staging",
    lease: { namespace: "n", platform: "shared", createdAt: "2026-08-28T10:00:00.000Z", expiresAt: "2026-08-28T12:00:00.000Z" },
    owner: "local:test",
    generatedAt: "2026-08-28T10:00:00.000Z",
    entries: [{ alias: "parent.primary", resolvedIds: {}, expectedState: {}, fingerprints: {}, verification: { status: "verified", detail: "ok" }, action: "reused" }],
    cleanup: { status: "not-required" },
  };
  assert.throws(
    () =>
      assertValidManifest({
        ...base,
        stateHashes: { before: "sha256:aaaaaaaaaaaaaaaa", canonical: "sha256:bbbbbbbbbbbbbbbb", after: "sha256:cccccccccccccccc", converged: true },
      }),
    /converged must equal/,
  );
  assert.throws(
    () => assertValidManifest({ ...base, lease: { ...base.lease, leaseOwner: "parent+e2e@example.com" } }),
    /looks like an address or a credential/,
  );
  assert.throws(
    () => assertValidManifest({ ...base, roster: { expectedCount: 3, actualCount: 4, aliasesResolved: [], extraFound: ["Ghost E2E"], extraRemoved: 0, duplicatesRepaired: 0, nonE2ePreserved: 0, exact: true } }),
    /roster.exact must equal/,
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// v2 LEASE AUTHORITY: releaseSha / generation / identity / checksums /
// scoped lease resources (mobile E2E security response)
// ─────────────────────────────────────────────────────────────────────────────

test("the manifest binds to the exact release SHA, a unique generation, and a run-lease identity", async () => {
  const sha = "74f74879fb77de2316f9446d614751b0090b1cbd";
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const r = await runController(...opts("converge", api, { env, releaseSha: sha }));
  const m = r.manifest;
  assert.equal(m.schemaVersion, 3);
  assert.equal(m.releaseSha, sha);
  assert.ok(Number.isFinite(m.generation) && m.generation > 0, "generation is a positive number");
  assert.match(m.lease.leaseId, /^[0-9a-f-]{8,64}$/i, "lease carries a unique leaseId");
  assert.equal(m.lease.issuedAt, m.lease.createdAt);
  // Two runs never share a lease identity.
  const again = await runController(...opts("converge", api, { env, releaseSha: sha }));
  assert.notEqual(again.manifest.lease.leaseId, m.lease.leaseId);
});

test("a run WITHOUT a resolved release carries the all-zeros SHA — never adoptable in CI", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const r = await runController(...opts("converge", api, { env }));
  assert.equal(r.manifest.releaseSha, "0".repeat(40));
});

test("the identity block carries tenant/actor/learner IDs only", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const r = await runController(...opts("converge", api, { env }));
  const id = r.manifest.identity;
  assert.ok(id?.tenantId, "tenantId present");
  assert.ok(id?.parentUserId, "parentUserId present");
  assert.ok(id?.learnerIds?.["learner.alpha"], "alpha learner id present");
  assert.ok(id?.learnerIds?.["learner.beta"], "beta learner id present");
  for (const v of [id.tenantId, id.parentUserId, ...Object.values(id.learnerIds ?? {})]) {
    assert.ok(!String(v).includes("@"), "identity values are IDs, never addresses");
  }
});

test("checksums bind the manifest to its contract text and resolvedEnv content", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const r = await runController(...opts("converge", api, { env }));
  const m = r.manifest;
  assert.match(m.checksums.requiredState, /^sha256:[0-9a-f]{16}$/);
  assert.match(m.checksums.resolvedEnv, /^sha256:[0-9a-f]{16}$/);
  // A consumer re-deriving the resolvedEnv checksum gets the same value; a
  // tampered env bridge is detected before a single value is exported.
  const { resolvedEnvChecksum } = await import("../../e2e/fixtures/schema.ts");
  assert.equal(m.checksums.resolvedEnv, resolvedEnvChecksum(m.resolvedEnv));
  assert.throws(
    () => assertValidManifest({ ...m, resolvedEnv: { ...m.resolvedEnv, MAESTRO_LEARNER_ID: "tampered" } }),
    /checksums.resolvedEnv does not match/,
  );
});

test("the manifest resolves the exact lesson-run id and the contract's lesson tutor slug", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const r = await runController(...opts("converge", api, { env }));
  assert.ok(r.manifest.resolvedEnv.MAESTRO_LESSON_RUN_ID, "exact not-started lesson-run id published");
  assert.equal(
    r.manifest.resolvedEnv.MAESTRO_LESSON_RUN_ID,
    entryOf(r.manifest, "lesson_run.beta_not_started").resolvedIds.sessionId,
  );
  assert.equal(r.manifest.resolvedEnv.MAESTRO_LESSON_TUTOR_SLUG, "nova", "contract-selected tutor slug published");
});

test("--lease-resources scopes a lane preflight to exactly its shard's resources", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const r = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["learner.alpha.progress", "parent.billing", "subjects:learner.alpha"],
    }),
  );
  assert.equal(r.blockingFailures.length, 0);
  assert.deepEqual(
    r.leases.map((l) => l.resource).sort(),
    ["learner.alpha.progress", "parent.billing", "subjects:learner.alpha"],
    "exactly the named resources are leased",
  );
  // A resource outside the scope stays free for another lane.
  assert.equal((await leaseStore.read("lesson_run.beta")).record, null);
  // Unknown resource names fail before any API call.
  await assert.rejects(
    runController(...opts("preflight", api, { env, leaseStore, lane: "x", only: PREFLIGHT_ALIASES, leaseResources: ["not-a-resource"] })),
    /outside required-state.yaml mutableLeases.resources/,
  );
});

test("two concurrent runs cannot both hold a scoped resource; the loser is told who holds it", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const laneA = opts("preflight", api, {
    env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
    leaseResources: ["learner.alpha.progress"],
    namespace: "android-1-1",
  });
  const laneB = opts("preflight", api, {
    env: plantedEnv({ ...env, GITHUB_RUN_ID: "525252" }),
    leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
    leaseResources: ["learner.alpha.progress"],
    namespace: "android-2-1",
  });
  const [a, b] = await Promise.all([runController(...laneA), runController(...laneB)]);
  const winners = [a, b].filter((r) => r.leases.every((l) => l.status === "held"));
  const losers = [a, b].filter((r) => r.leases.some((l) => l.status === "refused"));
  assert.equal(winners.length, 1, "exactly one run holds the consumable lesson resource");
  assert.equal(losers.length, 1);
  assert.match(losers[0].leases.find((l) => l.status === "refused").detail, /held by .*#android-shard3/);
  assert.ok(losers[0].blockingFailures.length > 0, "the loser fails before Maestro instead of consuming the winner's state");
});

test("lease backoff releases an earlier resource before retrying a later held resource", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const earlier = "learner.alpha.progress";
  const later = "parent.billing";
  const holder = await runController(...opts("preflight", api, {
    env,
    leaseStore,
    lane: "android-holder",
    platform: "android",
    only: ["parent.primary"],
    leaseResources: [later],
  }));
  assert.equal(holder.blockingFailures.length, 0);

  let polls = 0;
  const [candidateOpts, candidateDeps] = opts("preflight", api, {
    env,
    leaseStore,
    lane: "android-waiter",
    platform: "android",
    only: ["parent.primary"],
    leaseResources: [earlier, later],
    leaseWaitSeconds: 10,
  });
  const candidate = await runController(candidateOpts, {
    ...candidateDeps,
    sleep: async () => {
      polls++;
      assert.equal((await leaseStore.read(earlier)).record, null, "a retry never leaves the earlier resource held");
      if (polls === 2) {
        const released = await runController(...opts("cleanup", api, {
          env,
          leaseStore,
          lane: "android-holder",
          platform: "android",
          only: ["parent.primary"],
          leaseResources: [later],
        }));
        assert.equal(released.blockingFailures.length, 0);
      }
    },
  });

  assert.equal(candidate.blockingFailures.length, 0);
  assert.equal(polls, 2);
  assert.equal((await leaseStore.read(earlier)).record.owner.endsWith("#android-waiter"), true);
  assert.equal((await leaseStore.read(later)).record.owner.endsWith("#android-waiter"), true);
  assert.equal(pcOf(candidate, "lease.exclusive").status, "pass");
});

test("lease backoff releases every acquired resource when its deadline is reached", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const earlier = "learner.alpha.progress";
  const later = "parent.billing";
  const holder = await runController(...opts("preflight", api, {
    env,
    leaseStore,
    lane: "android-deadline-holder",
    platform: "android",
    only: ["parent.primary"],
    leaseResources: [later],
  }));
  assert.equal(holder.blockingFailures.length, 0);

  let nowMs = Date.parse("2026-09-29T05:00:00Z");
  const [candidateOpts, candidateDeps] = opts("preflight", api, {
    env,
    leaseStore,
    lane: "android-deadline-waiter",
    platform: "android",
    only: ["parent.primary"],
    leaseResources: [earlier, later],
    leaseWaitSeconds: 30,
    now: () => new Date(nowMs),
  });
  const candidate = await runController(candidateOpts, {
    ...candidateDeps,
    sleep: async () => {
      nowMs += 15_000;
    },
  });

  assert.ok(candidate.blockingFailures.length > 0);
  assert.equal(pcOf(candidate, "lease.exclusive").status, "fail");
  assert.equal(candidate.leases.find((l) => l.resource === earlier).status, "released");
  assert.equal(candidate.leases.find((l) => l.resource === later).status, "refused");
  assert.equal((await leaseStore.read(earlier)).record, null, "the deadline loser owns no earlier resource");
  assert.equal((await leaseStore.read(later)).record.owner.endsWith("#android-deadline-holder"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// READERS participate in the lock; the locale is restored on release; the
// roster stays bounded (mobile E2E P06 · nightly 35815707186)
// ─────────────────────────────────────────────────────────────────────────────

const LOCALE = "parent.language-preferences";

test("a READER lane holds the locale SHARED; another lane's writer is refused until the reader releases", async () => {
  // deeplink-parent-curriculum-tab (shard 3) asserted English while shard 2's
  // language flows had saved Arabic: the reader leased nothing. It now holds
  // the locale shared, so the writer cannot start under it.
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const reader = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["lesson_run.beta"], leaseSharedResources: [LOCALE],
    }),
  );
  assert.equal(reader.blockingFailures.length, 0);
  const shared = reader.leases.find((l) => l.resource === LOCALE);
  assert.equal(shared.mode, "shared");
  assert.equal(shared.status, "held");
  assert.deepEqual(
    reader.leases.filter((l) => l.mode === "exclusive").map((l) => l.resource),
    ["lesson_run.beta"],
    "a reader of the locale holds only its own mutation domain exclusively",
  );
  assert.doesNotThrow(() => assertValidManifest(reader.manifest), "the shared-mode lease entry is a valid manifest");
  assert.throws(
    () => assertValidManifest({ ...reader.manifest, lease: { ...reader.manifest.lease, mutable: [{ ...shared, mode: "upgradable" }] } }),
    /mode must be exclusive\|shared/,
    "an unknown lease mode is refused",
  );

  calls.languageSet.length = 0;
  const writer = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard2", platform: "android", only: ["parent.primary"],
      leaseResources: [LOCALE], leaseWaitSeconds: 0,
    }),
  );
  assert.ok(writer.blockingFailures.length > 0, "the writer lane stops before Maestro instead of flipping the reader's locale");
  const refused = writer.leases.find((l) => l.resource === LOCALE);
  assert.equal(refused.status, "refused");
  assert.match(refused.detail, /live reader\(s\) of another lane still consume it .*android-shard3/);
  assert.deepEqual(calls.languageSet, [], "a refused writer writes nothing");
  assert.equal((await leaseStore.read(LOCALE)).record, null, "and a refused writer leaves no intent behind");

  // The reader's lane ends; its cleanup releases the shared lease; the writer now proceeds.
  const cleaned = await runController(
    ...opts("cleanup", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: ["parent.primary"],
      leaseResources: ["lesson_run.beta"], leaseSharedResources: [LOCALE],
    }),
  );
  assert.deepEqual(
    cleaned.leases.map((l) => `${l.resource}|${l.mode}|${l.status}`).sort(),
    ["lesson_run.beta|exclusive|released", `${LOCALE}|shared|released`],
  );
  const writer2 = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard2", platform: "android", only: ["parent.primary"],
      leaseResources: [LOCALE], leaseWaitSeconds: 0,
    }),
  );
  assert.equal(writer2.blockingFailures.length, 0);
  assert.equal(writer2.leases.find((l) => l.resource === LOCALE).status, "held");
  assert.equal(state.uiLocaleNative ?? "en", "en");
});

test("a lane holding NO lease on the locale never writes it — a writer may own it right now", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  state.uiLocaleNative = "ar"; // a legitimate writer's mid-flow value, as far as this lane can know
  calls.languageSet.length = 0;
  const billing = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["parent.billing"],
    }),
  );
  assert.deepEqual(calls.languageSet, [], "no write without the lease");
  assert.equal(state.uiLocaleNative, "ar");
  const pc = pcOf(billing, "parent.uiLocale");
  assert.equal(pc.status, "pass", "a lane that does not consume the locale is not failed by it");
  assert.match(pc.detail, /holds no lease on parent\.language-preferences/);
});

test("a READER refuses non-canonical shared domain by name (D19 M2: domain, field, expected, found) and releases its shared lease", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  state.uiLocaleNative = "ar"; // a dead writer's leftover
  calls.languageSet.length = 0;
  const reader = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "ios-shard2", platform: "ios", only: PREFLIGHT_ALIASES,
      leaseResources: ["lesson_run.beta"], leaseSharedResources: [LOCALE],
    }),
  );
  assert.ok(reader.blockingFailures.length > 0, "reader must refuse non-canonical shared domain");
  const pc = pcOf(reader, "parent.uiLocale");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /domain=parent\.language-preferences/);
  assert.match(pc.detail, /field=uiLocale/);
  assert.match(pc.detail, /expected=en/);
  assert.match(pc.detail, /found=ar/);
  assert.deepEqual(calls.languageSet, [], "shared reader must not mutate the domain");
  assert.equal(state.uiLocaleNative, "ar");
});

test("RESTORE ON RELEASE: the writer's cleanup returns the account canonical before it lets readers in", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const gate = await runController(
    ...opts("preflight", api, { env, leaseStore, lane: "android-shard2", platform: "android", only: ["parent.primary"], leaseResources: [LOCALE] }),
  );
  assert.equal(gate.blockingFailures.length, 0);
  // The writer flow died after saving Arabic (a timeout kill skips onFlowComplete).
  state.uiLocaleNative = "ar";
  calls.languageSet.length = 0;
  const released = await runController(
    ...opts("cleanup", api, { env, leaseStore, lane: "android-shard2", platform: "android", only: ["parent.primary"], leaseResources: [LOCALE] }),
  );
  assert.equal(state.uiLocaleNative, "en", "restored before release");
  assert.deepEqual(calls.languageSet, [{ transport: "native", uiLocale: "en" }]);
  assert.equal(pcOf(released, "parent.uiLocale.restored-on-release").status, "pass");
  assert.equal((await leaseStore.read(LOCALE)).record, null, "then released");
});

test("GATE-SHARD cleanup when the gate never ran releases the lane's READER slot too (no 120-minute leak)", async () => {
  // The workflow's gate-shard cleanup names the segment domain in BOTH lists
  // (EXCL = leaseResources + exclusiveResources; the main phase read it
  // shared). The runner died before its gate (emulator/app install failure,
  // cancellation): only the reader slot exists. Releasing just the exclusive
  // record left that slot standing for the lease TTL, and every later writer
  // of the domain — the other platform's gate shard, the next run — was
  // refused with "readers" (P06 review, reproduced exactly).
  const { api, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const pre = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"],
      leaseResources: ["parent.billing"], leaseSharedResources: [LOCALE],
    }),
  );
  assert.equal(pre.blockingFailures.length, 0);
  assert.equal(pre.leases.find((l) => l.resource === LOCALE).mode, "shared");

  const cleaned = await runController(
    ...opts("cleanup", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"],
      leaseResources: ["parent.billing", LOCALE], leaseSharedResources: [LOCALE],
    }),
  );
  assert.deepEqual(
    cleaned.leases.map((l) => `${l.resource}|${l.mode}|${l.status}`).sort(),
    ["parent.billing|exclusive|released", `${LOCALE}|exclusive|refused`, `${LOCALE}|shared|released`],
    "the gate's exclusive record was never taken (nothing to release); the READER slot is given back",
  );
  assert.equal(pcOf(cleaned, "lease.released").status, "pass");
  for (let i = 0; i < 12; i++) {
    const slot = (await leaseStore.read(readerSlotResource(LOCALE, i))).record;
    assert.equal(slot, null, `reader slot ${i} is empty after cleanup`);
  }
  // The other platform's gate shard can now take the domain at once.
  const writer = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "ios-shard1", platform: "ios", only: ["parent.primary"],
      leaseResources: [LOCALE], leaseWaitSeconds: 0,
    }),
  );
  assert.equal(writer.blockingFailures.length, 0, "no leaked reader refuses the next writer");
  assert.equal(writer.leases.find((l) => l.resource === LOCALE).status, "held");
});

test("DEVICE lanes: the gate refuses a device write while a shard (or a peer device lane) holds it, and re-acquires the reader slot", async () => {
  // P06 review: the device-matrix smoke lanes wrote learner alpha's progress
  // and read tenant.entitlements with NO lease, beside the iOS shard holding
  // both exclusively. Their writers now run behind the exclusive gate
  // (e2e-exclusive-gate: preflight --lease-resources <writes>
  // --lease-shared-resources <reads>), under the same lane owner as their
  // reader preflight.
  const { api, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const WRITES = ["learner.alpha.progress", "tenant.entitlements"];
  const t0 = Date.parse("2026-09-23T05:02:00Z");
  const at = (min) => () => new Date(t0 + min * 60_000);
  const lane = (label, extra) =>
    opts(extra.verb, api, { env, leaseStore, lane: `android-device-${label}`, platform: "android", only: ["parent.primary"], leaseWaitSeconds: 0, ...extra });

  // The iOS shard carrying the learner-work unit holds the writes.
  const shard = await runController(...opts("preflight", api, {
    env, leaseStore, lane: "ios-shard1", platform: "ios", only: ["parent.primary"], leaseResources: [...WRITES, "parent.billing"], now: at(0),
  }));
  assert.equal(shard.blockingFailures.length, 0);

  // Device lane reader preflight (main phase: reads only).
  const reader = await runController(...lane("small-phone-api30", { verb: "preflight", leaseSharedResources: [LOCALE], now: at(1) }));
  assert.equal(reader.blockingFailures.length, 0);
  const slotBefore = reader.leases.find((l) => l.resource === LOCALE).expiresAt;

  // Its gate is REFUSED while the shard holds the writes — nothing runs unguarded.
  const refused = await runController(...lane("small-phone-api30", { verb: "preflight", leaseResources: WRITES, leaseSharedResources: [LOCALE], now: at(30) }));
  assert.ok(refused.blockingFailures.length > 0, "the device gate must not acquire under the shard");
  assert.match(refused.leases.find((l) => l.resource === "learner.alpha.progress").detail, /held by .*#ios-shard1/);

  await runController(...opts("cleanup", api, {
    env, leaseStore, lane: "ios-shard1", platform: "ios", only: ["parent.primary"], leaseResources: [...WRITES, "parent.billing"], now: at(40),
  }));

  // Now the gate takes the writes AND re-enters the reader slot with a fresh expiry.
  const gate = await runController(...lane("small-phone-api30", { verb: "preflight", leaseResources: WRITES, leaseSharedResources: [LOCALE], now: at(50) }));
  assert.equal(gate.blockingFailures.length, 0);
  assert.deepEqual(
    gate.leases.filter((l) => l.status === "held").map((l) => `${l.resource}|${l.mode}`).sort(),
    ["learner.alpha.progress|exclusive", `${LOCALE}|shared`, "tenant.entitlements|exclusive"],
  );
  const slotAfter = gate.leases.find((l) => l.resource === LOCALE).expiresAt;
  assert.ok(Date.parse(slotAfter) > Date.parse(slotBefore), `the reader slot's expiry restarts at the gate (${slotBefore} → ${slotAfter})`);
  assert.equal(Date.parse(slotAfter) - (t0 + 50 * 60_000), 135 * 60_000);

  // A PEER device lane's gate is refused while this lane's segment runs.
  await runController(...lane("tablet-api36", { verb: "preflight", leaseSharedResources: [LOCALE], now: at(51) }));
  const peer = await runController(...lane("tablet-api36", { verb: "preflight", leaseResources: WRITES, leaseSharedResources: [LOCALE], now: at(52) }));
  assert.ok(peer.blockingFailures.length > 0, "two device lanes never write learner alpha at once");

  // Gate release (cleanup --lease-resources <writes>) hands the writes on; the lane cleanup gives the reader back.
  await runController(...lane("small-phone-api30", { verb: "cleanup", leaseResources: WRITES, now: at(60) }));
  const peer2 = await runController(...lane("tablet-api36", { verb: "preflight", leaseResources: WRITES, leaseSharedResources: [LOCALE], now: at(61) }));
  assert.equal(peer2.blockingFailures.length, 0);
  const done = await runController(...lane("small-phone-api30", { verb: "cleanup", leaseResources: WRITES, leaseSharedResources: [LOCALE], now: at(62) }));
  assert.equal(done.leases.find((l) => l.resource === LOCALE && l.mode === "shared").status, "released");
});

test("a cleanup that does NOT hold the writer lease never touches the locale", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  await runController(
    ...opts("preflight", api, { env, leaseStore, lane: "android-shard2", platform: "android", only: ["parent.primary"], leaseResources: [LOCALE] }),
  );
  state.uiLocaleNative = "ar"; // the holder's flow is mid-switch
  calls.languageSet.length = 0;
  const other = await runController(
    ...opts("cleanup", api, { env, leaseStore, lane: "android-shard9", platform: "android", only: ["parent.primary"], leaseResources: [LOCALE] }),
  );
  assert.deepEqual(calls.languageSet, [], "another lane's in-flight language is left alone");
  assert.equal(pcOf(other, "parent.uiLocale.restored-on-release"), undefined);
  assert.match((await leaseStore.read(LOCALE)).record.owner, /#android-shard2$/, "and so is its lease");
});

test("TRANSIENT onboarding learners never block another lane, and only the parent.roster holder reaps them", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  // Mid-run: the onboarding shard's flows just added their per-run learners.
  await api.family.createLearner(session, { firstName: "Ext582s1 E2E", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "Ctl582s1 E2E", gradeBand: "g35" });
  const leaseStore = new InMemoryLeaseStore();
  calls.removeLearner.length = 0;

  const other = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["lesson_run.beta"],
    }),
  );
  assert.equal(other.blockingFailures.length, 0, "another lane is never blocked by in-flight transients");
  assert.deepEqual(calls.removeLearner, [], "and never deletes the onboarding lane's learner mid-flow");
  assert.equal(other.manifest.roster.exact, true, "transients are not counted against the exact roster");
  assert.match(pcOf(other, "roster.transient-bounded").detail, /2 transient learner\(s\) resident \(bound 6/);

  const holder = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["parent.roster", "tenant.entitlements"],
    }),
  );
  assert.equal(holder.blockingFailures.length, 0);
  assert.deepEqual(calls.removeLearner.map((c) => c.expectedName).sort(), ["Ctl582s1 E2E", "Ext582s1 E2E"]);
  assert.equal(parentLearners(state).length, 5, "the roster is back to the canonical four plus baseline-handoff");
  assert.match(pcOf(holder, "roster.transient-bounded").detail, /reaped 2 transient learner\(s\); none remain/);
});

test("a server-refused transient reap within the bound warns without blocking the holder", async () => {
  const { api, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const refused = await api.family.createLearner(session, { firstName: "Ctl598s1 E2E", gradeBand: "g35" });
  parentLearners(state).find((learner) => learner.id === refused.id).undeletable = true;

  const holder = await runController(
    ...opts("preflight", api, {
      env,
      leaseStore: new InMemoryLeaseStore(),
      lane: "android-shard1",
      platform: "android",
      only: PREFLIGHT_ALIASES,
      leaseResources: ["parent.roster", "tenant.entitlements"],
    }),
  );

  const pc = pcOf(holder, "roster.transient-bounded");
  assert.equal(pc.status, "warn");
  assert.equal(holder.blockingFailures.length, 0);
  assert.equal(holder.manifest.readiness.status, "ready");
  assert.match(pc.detail, /REFUSED removal/);
  assert.match(pc.detail, /Ctl598s1 E2E/);
});

test("server-refused transients above the contract bound still fail the holder", async () => {
  const { api, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  for (let run = 598; run < 605; run++) {
    const refused = await api.family.createLearner(session, { firstName: `Ctl${run}s1 E2E`, gradeBand: "g35" });
    parentLearners(state).find((learner) => learner.id === refused.id).undeletable = true;
  }

  const holder = await runController(
    ...opts("preflight", api, {
      env,
      leaseStore: new InMemoryLeaseStore(),
      lane: "android-shard1",
      platform: "android",
      only: PREFLIGHT_ALIASES,
      leaseResources: ["parent.roster", "tenant.entitlements"],
    }),
  );

  const pc = pcOf(holder, "roster.transient-bounded");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /survived the roster-lease holder's reaping/);
  assert.ok(holder.blockingFailures.length > 0);
});

test("transients above the contract bound FAIL a non-holder loudly (a reaper that stopped working)", async () => {
  const { api, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  for (let run = 580; run < 587; run++) {
    await api.family.createLearner(session, { firstName: `Ext${run}s1 E2E`, gradeBand: "g35" });
  }
  const leaseStore = new InMemoryLeaseStore();
  const other = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["lesson_run.beta"],
    }),
  );
  const pc = pcOf(other, "roster.transient-bounded");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /7 transient learner\(s\) resident, above the contract bound 6/);
  assert.ok(other.blockingFailures.length > 0, "unbounded growth stops the lane instead of accreting chips");
});

test("legacy debris names are narrowly classified outside the E2E namespace", () => {
  const legacy = parseRequiredState(REQUIRED_STATE).canonical.legacyDebris;
  for (const name of ["Ext472i2", "Ctl489s3", "E2E Alpha"]) {
    assert.equal(isLegacyDebrisName(name, "E2E", legacy), true, name);
  }
  for (const name of ["Alpha E2E", "Mia", "E2E Notes Kid", "my-e2e-kid", "Ext472i2 E2E"]) {
    assert.equal(isLegacyDebrisName(name, "E2E", legacy), false, name);
  }
});

test("the roster lease holder removes declared legacy debris but preserves non-E2E names", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await api.family.createLearner(session, { firstName: "Ext451s1", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "E2E Alpha", gradeBand: "g35" });
  await api.family.createLearner(session, { firstName: "Mia", gradeBand: "g35" });
  calls.removeLearner.length = 0;
  const leaseStore = new InMemoryLeaseStore();
  const holder = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["parent.roster", "tenant.entitlements"],
    }),
  );
  assert.deepEqual(
    calls.removeLearner.map((c) => c.expectedName).sort(),
    ["E2E Alpha", "Ext451s1"],
    "only declared legacy debris is offered to the removal route",
  );
  assert.ok(parentLearners(state).some((l) => l.firstName === "Mia"));
  assert.match(pcOf(holder, "roster.transient-bounded").detail, /reaped 2 legacy pre-namespace learner\(s\)/);
  assert.equal(holder.manifest.roster.nonE2ePreserved, 1, "legacy debris is excluded from preserved count");
});

test("a non-holder leaves legacy debris resident and reports the holder responsibility", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await api.family.createLearner(session, { firstName: "Ext451s1", gradeBand: "g35" });
  calls.removeLearner.length = 0;
  const leaseStore = new InMemoryLeaseStore();
  const other = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["lesson_run.beta"],
    }),
  );
  assert.deepEqual(calls.removeLearner, [], "a non-holder never removes legacy debris");
  assert.ok(parentLearners(state).some((l) => l.firstName === "Ext451s1"));
  assert.match(
    pcOf(other, "roster.transient-bounded").detail,
    /1 legacy pre-namespace learner\(s\) resident \(reaped by the parent\.roster lease holder\)/,
  );
});

test("a preflight that does NOT hold subjects:learner.alpha never re-arms the selection another shard is toggling", async () => {
  // parent-pro-subject-selection (billing shard) toggles Science on, saves,
  // then reverts. Before P06 EVERY shard's preflight reset the selection, so
  // a late-starting parent-navigation shard could undo the billing flow's
  // save between its write and its server-confirmed assertion.
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  await api.billing.putSubjects(session, alphaId, ["science"]); // the billing flow, mid-toggle
  calls.putSubjects.length = 0;
  const other = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android", only: PREFLIGHT_ALIASES,
      leaseResources: ["lesson_run.beta"],
    }),
  );
  assert.deepEqual(calls.putSubjects, [], "no subjects write without the subject lease");
  assert.deepEqual((await api.billing.subjects(session, alphaId)).selected.map((o) => o.name), ["Science"]);
  assert.match(pcOf(other, "subject-selection.exact").detail, /does not hold the subject lease/);
});

test("a lane that did NOT select billing.pro_upgrade_subject evaluates no subject-selection postconditions", async () => {
  // Mobile E2E 39088466606 android-shard2: the lane's --only excluded the
  // alias, main's lane had legitimately reset the selection to [], and the
  // subject-selection postconditions still gated a lane on mutable state it
  // neither consumed nor leased. Only selecting lanes may check it.
  const { api, calls, state, env } = await convergedFixture();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  await api.billing.putSubjects(session, alphaId, []); // live [] ≠ contract ["music"]
  calls.putSubjects.length = 0;
  const result = await runController(
    ...opts("preflight", api, {
      env,
      leaseStore: new InMemoryLeaseStore(),
      lane: "android-shard2",
      platform: "android",
      only: ["parent.primary", "learner.alpha", "learner.beta", "learner.setup_incomplete", "teacher.primary", "classroom.teacher_primary"],
    }),
  );
  assert.equal(result.blockingFailures.length, 0, JSON.stringify(result.blockingFailures));
  assert.equal(
    result.postconditions.filter((pc) => pc.name.startsWith("subject-selection.")).length,
    0,
    "no subject-selection postcondition runs on a lane that did not select the alias",
  );
  assert.deepEqual(calls.putSubjects, [], "a non-selecting lane writes nothing");
  assert.equal(
    entryOf(result.manifest, "billing.pro_upgrade_subject").verification.status,
    "not-selected",
    "the alias reports its normal not-selected state",
  );
  assert.equal(result.manifest.subjectSelection, undefined, "no evaluated report is claimed");
});

test("a lane selecting billing.pro_upgrade_subject WITH the subjects lease re-arms the contract selection", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  await api.billing.putSubjects(session, alphaId, []); // live [] ≠ contract ["music"]
  calls.putSubjects.length = 0;
  const result = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES,
    }),
  );
  assert.equal(result.blockingFailures.length, 0, JSON.stringify(result.blockingFailures));
  assert.deepEqual(calls.putSubjects, [{ learnerId: alphaId, subjects: ["music"] }], "one write, to the contract ids");
  const pc = pcOf(result, "subject-selection.exact");
  assert.equal(pc.status, "pass");
  assert.match(pc.detail, /re-armed this run/);
});

// ─────────────────────────────────────────────────────────────────────────────
// learner.alpha.entry_check re-arm. A completed music entry check hides the
// cadence offer forever and an abandoned open session resumes instead of
// offering (run 39122462025), so the lane holding the lease resets to NONE.
// ─────────────────────────────────────────────────────────────────────────────

const ENTRY_CHECK_ONLY = [...PREFLIGHT_ALIASES, "learner.alpha.entry_check"];
const ENTRY_CHECK_LEASES = ["subjects:learner.alpha", "parent.billing", "learner.alpha.entry_check"];

async function entryCheckFixture({ entryCheck } = {}) {
  const { api, calls, state, env } = await convergedFixture();
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  if (entryCheck) state.entryChecks.set(alphaId, { status: entryCheck, sessionId: `ec-seeded-${alphaId}` });
  calls.entryCheckReset.length = 0;
  return { api, calls, state, env, alphaId };
}

test("verify observes entry-check readiness without acquiring a mutation lease or resetting sessions", async () => {
  for (const status of [undefined, "completed", "offered"]) {
    const { api, calls, state, env, alphaId } = await entryCheckFixture({ entryCheck: status });
    const before = state.entryChecks.get(alphaId);
    const result = await runController(...opts("verify", api, { env, only: ENTRY_CHECK_ONLY }));
    const entry = entryOf(result.manifest, "learner.alpha.entry_check");
    assert.equal(entry.verification.status, status ? "failed" : "verified");
    assert.equal(pcOf(result, "entry-check.offerable").status, status ? "fail" : "pass");
    assert.doesNotMatch(entry.verification.detail, /internal gap/);
    assert.deepEqual(calls.entryCheckReset, []);
    assert.deepEqual(state.entryChecks.get(alphaId), before);
  }
});

test("a selected entry-check lane without its lease fails explicitly without reading or resetting", async () => {
  const { api, calls, env } = await entryCheckFixture({ entryCheck: "completed" });
  let reads = 0;
  api.learning.adaptiveDomains = async () => {
    reads += 1;
    throw new Error("a non-holder must not evaluate a mutating lane");
  };
  const result = await runController(...opts("preflight", api, {
    env, leaseStore: new InMemoryLeaseStore(), lane: "unleased-entry-check",
    only: ENTRY_CHECK_ONLY, leaseResources: ["subjects:learner.alpha", "parent.billing"],
  }));
  const entry = entryOf(result.manifest, "learner.alpha.entry_check");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /exclusive lease is required/);
  assert.equal(reads, 0);
  assert.deepEqual(calls.entryCheckReset, []);
});

test("every lane-mutating verb that selects the entry check WITHOUT its lease is blocked by name — no read, no reset, no internal gap", async () => {
  // The four verbs whose blocking scope contains the alias. Before the lease
  // gate reported itself, each of them left the alias with no entry at all and
  // manifest assembly filled in the generic "internal gap" failure.
  for (const verb of ["provision", "converge", "reset", "preflight"]) {
    const { api, calls, state, env, alphaId } = await entryCheckFixture({ entryCheck: "completed" });
    let reads = 0;
    const adaptiveDomains = api.learning.adaptiveDomains;
    api.learning.adaptiveDomains = async (...args) => {
      reads += 1;
      return adaptiveDomains(...args);
    };
    const result = await runController(...opts(verb, api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: `unleased-${verb}`,
      only: ENTRY_CHECK_ONLY, leaseResources: ["subjects:learner.alpha", "parent.billing"],
    }));
    const entry = entryOf(result.manifest, "learner.alpha.entry_check");
    assert.equal(entry.verification.status, "failed", `verb=${verb}`);
    assert.equal(
      entry.verification.detail,
      "blocked: learner.alpha.entry_check exclusive lease is required to evaluate or re-arm this lane",
      `verb=${verb} names the missing lease`,
    );
    assert.equal(reads, 0, `verb=${verb} performs no entry-check read without the lease`);
    assert.deepEqual(calls.entryCheckReset, [], `verb=${verb} resets nothing`);
    assert.deepEqual(state.entryChecks.get(alphaId), { status: "completed", sessionId: `ec-seeded-${alphaId}` }, `verb=${verb} leaves the session`);
    assert.equal(pcOf(result, "entry-check.offerable"), undefined, `verb=${verb} evaluates no entry-check postcondition`);
    assert.ok(
      result.blockingFailures.some((f) => f.alias === "learner.alpha.entry_check"),
      `verb=${verb}: the unleased lane fails closed instead of running on an unevaluated check`,
    );
  }
});

test("renew and cleanup do not judge the entry check either: no read, no reset, the lease named — and outside their blocking scope", async () => {
  // Neither verb can hold the lease (renew acquires none, cleanup only
  // releases), so neither may evaluate a check another lane could be consuming.
  // On main both left the alias with no entry: the generic "internal gap".
  const { api, calls, state, env, alphaId } = await entryCheckFixture({ entryCheck: "completed" });
  let reads = 0;
  const adaptiveDomains = api.learning.adaptiveDomains;
  api.learning.adaptiveDomains = async (...args) => {
    reads += 1;
    return adaptiveDomains(...args);
  };
  for (const verb of ["renew", "cleanup"]) {
    const result = await runController(...opts(verb, api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: `entry-check-${verb}`,
      only: ENTRY_CHECK_ONLY, leaseResources: ["learner.alpha.entry_check"],
    }));
    const entry = entryOf(result.manifest, "learner.alpha.entry_check");
    assert.equal(entry.verification.status, "failed", `verb=${verb}`);
    assert.equal(
      entry.verification.detail,
      "blocked: learner.alpha.entry_check exclusive lease is required to evaluate or re-arm this lane",
      `verb=${verb} names the lease, not an internal gap`,
    );
    assert.equal(reads, 0, `verb=${verb} performs no entry-check read`);
    assert.deepEqual(calls.entryCheckReset, [], `verb=${verb} resets nothing`);
    assert.deepEqual(state.entryChecks.get(alphaId), { status: "completed", sessionId: `ec-seeded-${alphaId}` }, `verb=${verb} leaves the session`);
    assert.equal(pcOf(result, "entry-check.offerable"), undefined, `verb=${verb} evaluates no entry-check postcondition`);
    assert.equal(
      result.blockingFailures.some((f) => f.alias === "learner.alpha.entry_check"),
      false,
      `verb=${verb}: the alias is reported, never blocking, for a verb that cannot re-arm it`,
    );
  }
});

test("the entry-check holder resets a COMPLETED music session and re-verifies the offer is fresh", async () => {
  const { api, calls, state, env, alphaId } = await entryCheckFixture({ entryCheck: "completed" });
  const result = await runController(
    ...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard1", platform: "android",
      only: ENTRY_CHECK_ONLY, leaseResources: ENTRY_CHECK_LEASES,
    }),
  );
  assert.equal(result.blockingFailures.length, 0, JSON.stringify(result.blockingFailures));
  assert.deepEqual(
    calls.entryCheckReset.map((c) => ({ learnerId: c.learnerId, domain: c.domain })),
    [{ learnerId: alphaId, domain: "music" }],
    "exactly one reset for the contract domain",
  );
  assert.equal(state.entryChecks.has(alphaId), false, "the re-read observes the session gone");
  assert.equal(pcOf(result, "entry-check.offerable").status, "pass");
  assert.equal(entryOf(result.manifest, "learner.alpha.entry_check").verification.status, "verified");
});

test("the entry-check holder resets an OPEN leftover session (offered) too — a lane always starts fresh", async () => {
  const { api, calls, env } = await entryCheckFixture({ entryCheck: "offered" });
  const result = await runController(
    ...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard1", platform: "android",
      only: ENTRY_CHECK_ONLY, leaseResources: ENTRY_CHECK_LEASES,
    }),
  );
  assert.equal(result.blockingFailures.length, 0, JSON.stringify(result.blockingFailures));
  assert.equal(calls.entryCheckReset.length, 1, "an open session is drift, not a resumable offer");
  assert.equal(pcOf(result, "entry-check.offerable").status, "pass");
});

test("the entry-check holder with NO session makes no reset call", async () => {
  const { api, calls, env } = await entryCheckFixture();
  const result = await runController(
    ...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard1", platform: "android",
      only: ENTRY_CHECK_ONLY, leaseResources: ENTRY_CHECK_LEASES,
    }),
  );
  assert.equal(result.blockingFailures.length, 0, JSON.stringify(result.blockingFailures));
  assert.deepEqual(calls.entryCheckReset, [], "nothing to reset — no fixture write");
  assert.equal(pcOf(result, "entry-check.offerable").status, "pass");
});

test("entry-check readiness rejects missing, unavailable, and inconsistent Cadence projections", async () => {
  const projections = [
    null,
    { available: false, status: null, sessionId: null },
    { available: true, status: "completed", sessionId: null },
    { available: true },
  ];
  for (const entryCheck of projections) {
    const { api, calls, env } = await entryCheckFixture();
    api.learning.adaptiveDomains = async () => ({
      domains: entryCheck ? [{ tutorSlug: "cadence", entryCheck }] : [],
    });
    const result = await runController(...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard1", platform: "android",
      only: ENTRY_CHECK_ONLY, leaseResources: ENTRY_CHECK_LEASES,
    }));
    assert.equal(entryOf(result.manifest, "learner.alpha.entry_check").verification.status, "failed", JSON.stringify(entryCheck));
    assert.ok(result.blockingFailures.length > 0);
    assert.equal(result.manifest.readiness.status, "not-ready");
    assert.ok(result.manifest.readiness.required.includes("learner.alpha.entry_check"));
    assert.deepEqual(calls.entryCheckReset, [], "an invalid projection cannot authorize a reset");
  }
});

test("entry-check readiness rejects a reset whose ordinary re-read is missing or unchanged", async () => {
  for (const missing of [false, true]) {
    const { api, env } = await entryCheckFixture({ entryCheck: "completed" });
    api.fixtures.entryCheckReset = async () => {
      if (missing) api.learning.adaptiveDomains = async () => ({ domains: [] });
      return { deletedSessions: 1 };
    };
    const result = await runController(...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard1", platform: "android",
      only: ENTRY_CHECK_ONLY, leaseResources: ENTRY_CHECK_LEASES,
    }));
    assert.equal(entryOf(result.manifest, "learner.alpha.entry_check").verification.status, "failed");
    assert.ok(result.blockingFailures.length > 0, "the reset response is not readiness evidence");
  }
});

test("a lane that does NOT hold learner.alpha.entry_check evaluates no entry-check postcondition and writes nothing", async () => {
  const { api, calls, env } = await entryCheckFixture({ entryCheck: "completed" });
  const result = await runController(
    ...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard3", platform: "android",
      only: PREFLIGHT_ALIASES, leaseResources: ["lesson_run.beta"],
    }),
  );
  assert.equal(
    result.postconditions.filter((pc) => pc.name.startsWith("entry-check.")).length,
    0,
    "no entry-check postcondition runs off the lease",
  );
  assert.deepEqual(calls.entryCheckReset, [], "a non-holder never resets");
});

test("a 404 on the entry-check reset route fails the lane with the not-deployed detail", async () => {
  const { api, calls, state, env } = await convergedFixture({ capabilities: { darkFixtures: true } });
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  state.entryChecks.set(alphaId, { status: "completed", sessionId: `ec-seeded-${alphaId}` });
  const result = await runController(
    ...opts("preflight", api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: "android-shard1", platform: "android",
      only: ENTRY_CHECK_ONLY, leaseResources: ENTRY_CHECK_LEASES,
    }),
  );
  const entry = entryOf(result.manifest, "learner.alpha.entry_check");
  assert.match(
    entry.verification.detail,
    /fixture route POST \/api\/__test__\/entry-check-reset not deployed on staging/,
  );
  assert.ok(result.blockingFailures.some((failure) => failure.alias === "learner.alpha.entry_check"));
  assert.equal(result.manifest.readiness.status, "not-ready");
});

// ─────────────────────────────────────────────────────────────────────────────
// REARMED_RESOURCES guard: every leaseable mutable domain a journey group's
// `mutates` can hand a lane MUST have a re-arm in the controller — a mutable
// domain without one can only ever satisfy a flow once (entry_check taught
// this; canonical IEP's persistent plan/draft re-taught it — the map is the
// anti-regression).
// ─────────────────────────────────────────────────────────────────────────────

test("every lease resource a journey group mutates is re-armed OR repeatable — never neither, never both", async () => {
  const { JOURNEY_GROUPS } = await import("../../apps/mobile/scripts/e2e-journey-groups.mjs");
  const contract = parseYamlSubset(REQUIRED_STATE);
  const resources = new Set(
    (contract.mutableLeases?.resources ?? []).map(String),
  );
  const mutated = new Set();
  for (const def of Object.values(JOURNEY_GROUPS)) {
    for (const domain of def.mutates ?? []) mutated.add(domain);
  }
  const unclassified = [...mutated].filter(
    (d) => resources.has(d) && !(d in REARMED_RESOURCES) && !(d in REPEATABLE_LEASE_RESOURCES),
  );
  const doubled = [...mutated].filter(
    (d) => resources.has(d) && d in REARMED_RESOURCES && d in REPEATABLE_LEASE_RESOURCES,
  );
  assert.deepEqual(unclassified, [], `mutable lease resources with no re-arm story: ${unclassified.join(", ")}`);
  assert.deepEqual(doubled, [], `mutable lease resources classified both ways: ${doubled.join(", ")}`);
});

// ─────────────────────────────────────────────────────────────────────────────
// curriculum.version_publishable — the teacher.curriculum.version re-arm, ONE
// draft PER teacher-curriculum flow and platform. The flows conflicted on a
// shared draft in every order (revision-publish PUBLISHES its draft — a
// published version is immutable, family-svc 409 "Version is already
// published" — and web-handoff SAVES the text the others type), and both
// device platforms run the group against the same shared manifest. The
// controller converges fresh drafts through the teacher's own upload + parse
// routes whenever a draft is no longer publishable — never by writing around
// the publish authority — and only for the drafts that need it.
// ─────────────────────────────────────────────────────────────────────────────

const CURRICULUM_ALIAS = "curriculum.version_publishable";
const CURRICULUM_LEASE = "teacher.curriculum.version";
const CURRICULUM_ONLY = ["parent.primary", "teacher.primary", CURRICULUM_ALIAS];
const CURRICULUM_SLOTS = [
  { slot: "dirty", env: "MAESTRO_CURRICULUM_DIRTY_VERSION_ID" },
  { slot: "publish", env: "MAESTRO_CURRICULUM_PUBLISH_VERSION_ID" },
  { slot: "handoff", env: "MAESTRO_CURRICULUM_HANDOFF_VERSION_ID" },
];
const CURRICULUM_PLATFORMS = ["android", "ios"];
/** Every (slot, platform) draft the shared converge arms, with its manifest names and title. */
const CURRICULUM_DRAFTS = CURRICULUM_PLATFORMS.flatMap((platform) =>
  CURRICULUM_SLOTS.map(({ slot, env }) => ({
    slot,
    platform,
    plainEnv: env,
    env: `${env}_${platform.toUpperCase()}`,
    idKey: `${slot}${platform === "ios" ? "Ios" : "Android"}VersionId`,
    title: `E2E shared-424242-1 curriculum ${slot} ${platform}`, // opts()' default namespace
  })),
);
const draftOf = (slot, platform) => CURRICULUM_DRAFTS.find((d) => d.slot === slot && d.platform === platform);
const fixtureVersions = (state) => state.curriculumVersions.filter((v) => v.title.startsWith("E2E shared-424242-1 curriculum "));
const curriculumIds = (manifest) => Object.fromEntries(CURRICULUM_DRAFTS.map((d) => [d.idKey, entryOf(manifest, CURRICULUM_ALIAS).resolvedIds[d.idKey]]));
const curriculumEnvOf = (manifest) =>
  Object.fromEntries(Object.entries(manifest.resolvedEnv ?? {}).filter(([k]) => k.startsWith("MAESTRO_CURRICULUM_")));

test("curriculum: converge on a teacher with no fixture drafts uploads ONE per flow and platform through the teacher's own route and bridges each id", async () => {
  const { calls, state, first } = await convergedFixture();
  const entry = entryOf(first.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.action, "created");
  assert.equal(calls.curriculumUpload.length, CURRICULUM_DRAFTS.length, "exactly one pasted-text upload per draft");
  assert.deepEqual(calls.curriculumUpload.map((u) => u.title).sort(), CURRICULUM_DRAFTS.map((d) => d.title).sort());
  for (const upload of calls.curriculumUpload) {
    const isHandoff = / curriculum handoff /.test(upload.title);
    assert.equal(
      upload.contentType,
      isHandoff ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain",
    );
    const source = Buffer.from(upload.contentBase64, "base64").toString("utf8");
    assert.doesNotMatch(source, /Compare fractions using fraction strips\./, "objective 1-1 must differ from the text the flows type");
  }
  // Each uploaded document became its own draft through the parse pipeline; the controller wrote no version itself.
  const ids = curriculumIds(first.manifest);
  assert.equal(new Set(Object.values(ids)).size, CURRICULUM_DRAFTS.length, "every flow and platform has a DISTINCT draft");
  for (const d of CURRICULUM_DRAFTS) {
    const version = state.curriculumVersions.find((v) => v.id === ids[d.idKey]);
    assert.equal(version.title, d.title);
    assert.equal(version.status, "NEEDS_REVIEW");
    assert.equal(version.ownerUserId, state.accounts.get(TEACHER_EMAIL).userId, "owned by the fixture teacher");
    if (d.slot === "handoff") assert.equal(version.omittedCount, 1, "handoff slot carries an omitted embedded image for WebHandoffCard");
    assert.equal(first.manifest.resolvedEnv[d.env], ids[d.idKey], `${d.env} bridges the ${d.slot} ${d.platform} draft`);
    assert.equal(first.manifest.resolvedEnv[d.plainEnv], undefined, "the plain name is the adopting lane's, never the manifest's");
  }
  assert.equal(first.manifest.resolvedEnv.MAESTRO_CURRICULUM_VERSION_ID, undefined, "the shared draft name is retired");
  assert.equal(pcOf(first, "curriculum-version.publishable").status, "pass");
  assert.equal(pcOf(first, "curriculum-version.one-draft-per-flow").status, "pass");
});

test("curriculum: a handoff draft with 0 omitted sections and 0 skills to confirm is re-armed as DOCX so WebHandoffCard renders", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const target = draftOf("handoff", "android");
  const staleVersion = state.curriculumVersions.find((v) => v.id === ids[target.idKey]);
  staleVersion.omittedCount = 0;
  staleVersion.skillsToConfirm = 0;
  calls.curriculumUpload.length = 0;

  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.action, "reset");
  assert.equal(calls.curriculumUpload.length, 1);
  assert.equal(calls.curriculumUpload[0].title, target.title);
  assert.equal(calls.curriculumUpload[0].contentType, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  const after = curriculumIds(result.manifest);
  assert.notEqual(after[target.idKey], ids[target.idKey]);
  assert.equal(state.curriculumVersions.find((v) => v.id === after[target.idKey]).omittedCount, 1);
});

test("curriculum: already-publishable fixture drafts are reused by converge with NO write", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  calls.curriculumUpload.length = 0;
  const writes = armWriteTripwire(api, { recordOnly: true });
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.action, "reused");
  assert.deepEqual(curriculumIds(result.manifest), ids);
  assert.deepEqual(curriculumEnvOf(result.manifest), curriculumEnvOf(first.manifest));
  assert.deepEqual(calls.curriculumUpload, [], "no upload for drafts that are already publishable");
  assert.deepEqual(writes.filter((w) => w.startsWith("teacherCurriculum.")), [], "no curriculum write at all");
  assert.equal(fixtureVersions(state).length, CURRICULUM_DRAFTS.length);
});

test("curriculum: the draft revision-publish PUBLISHED is re-armed by converge with a fresh draft — only that one, the published one left exactly as it was", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const target = draftOf("publish", "android");
  const publishedId = ids[target.idKey];
  const published = state.curriculumVersions.find((v) => v.id === publishedId);
  published.status = "PUBLISHED"; // teacher-curriculum-revision-publish ran on android
  const before = structuredClone(published);
  calls.curriculumUpload.length = 0;
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.action, "reset");
  assert.match(entry.verification.detail, /re-armed publish android: the previous fixture version was no longer a publishable draft/);
  assert.deepEqual(calls.curriculumUpload.map((u) => u.title), [target.title], "ONE upload, for the consumed draft only");
  const after = curriculumIds(result.manifest);
  assert.notEqual(after[target.idKey], publishedId, "a NEW version id — the published one can never be published again");
  for (const d of CURRICULUM_DRAFTS) {
    if (d !== target) assert.equal(after[d.idKey], ids[d.idKey], `${d.slot} ${d.platform} is reused untouched`);
  }
  assert.equal(result.manifest.resolvedEnv[target.env], after[target.idKey]);
  assert.deepEqual(state.curriculumVersions.find((v) => v.id === publishedId), before, "the publication evidence is untouched");
  assert.equal(state.curriculumVersions.find((v) => v.id === after[target.idKey]).status, "NEEDS_REVIEW");
});

test("curriculum (D13): a re-arm ARCHIVES the teacher's older generated fixture drafts through the archive route — never a published version, a young draft, a non-fixture draft or one this run resolved", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const teacherId = state.accounts.get(TEACHER_EMAIL).userId;
  const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
  const add = (id, title, status, createdAt, extra = {}) =>
    state.curriculumVersions.push({ id, ownerUserId: teacherId, title, status, createdAt, units: [{ objectives: [{ id: `${id}-o`, text: "x", sourceAnchor: { label: "line 1", page: null } }] }], ...extra });
  // Generated by earlier runs (other namespaces), old enough to prune.
  add("old-dirty-android", "E2E mobile-111-1 curriculum dirty android", "NEEDS_REVIEW", ago(48));
  add("old-handoff-ios", "E2E mobile-111-1 curriculum handoff ios", "APPROVED", ago(30));
  // Kept: an assigned publication (archiving it would end its assignments,
  // which are evidence — family-svc refuses it under onlyIfUnassigned), an
  // already-archived row, a draft a live run may still adopt, a row whose age
  // is unknown, and the teacher's own non-fixture work. (D13, owner accepted
  // the recommended default on 2026-11-15: an UNASSIGNED superseded
  // publication is now archived — see the next test — so this case's
  // publication carries an assignment to stay the evidence it pinned.)
  add("old-published", "E2E mobile-111-1 curriculum publish android", "PUBLISHED", ago(48), { assigned: true });
  add("old-archived", "E2E mobile-100-1 curriculum publish ios", "ARCHIVED", ago(72));
  add("young-dirty", "E2E mobile-222-1 curriculum dirty ios", "NEEDS_REVIEW", ago(2));
  add("undated", "E2E mobile-333-1 curriculum dirty android", "NEEDS_REVIEW", null);
  add("teacher-own", "Grade 3 fractions (my syllabus)", "NEEDS_REVIEW", ago(96));
  const publishedEvidence = structuredClone(state.curriculumVersions.find((v) => v.id === "old-published"));

  // No stale slot → no re-arm → nothing is pruned (pruning rides the re-arm only).
  await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  assert.deepEqual(calls.curriculumArchive, [], "a converge that re-arms nothing archives nothing");

  // revision-publish consumed this run's android publish draft → re-arm.
  const target = draftOf("publish", "android");
  state.curriculumVersions.find((v) => v.id === ids[target.idKey]).status = "PUBLISHED";
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.curriculumArchive.sort(), ["old-dirty-android", "old-handoff-ios"], "exactly the old generated unpublished drafts");
  assert.deepEqual(calls.curriculumArchiveUnassigned, ["old-published"], "the superseded publication is offered only to the unassigned-only archive");
  assert.match(entry.verification.detail, /0 superseded fixture publication\(s\) archived \(unassigned only\); 1 kept because they have assignments \(evidence\): old-published/);
  assert.match(entry.verification.detail, /2 older generated fixture draft\(s\) archived through the teacher archive route/);
  const statusOf = (id) => state.curriculumVersions.find((v) => v.id === id).status;
  assert.equal(statusOf("old-dirty-android"), "ARCHIVED");
  assert.equal(statusOf("old-handoff-ios"), "ARCHIVED");
  assert.deepEqual(state.curriculumVersions.find((v) => v.id === "old-published"), publishedEvidence, "a published version is never touched");
  assert.equal(statusOf(ids[target.idKey]), "PUBLISHED", "this run's consumed publication is left as evidence");
  for (const id of ["young-dirty", "undated", "teacher-own"]) assert.equal(statusOf(id), "NEEDS_REVIEW", `${id} is kept`);
  for (const d of CURRICULUM_DRAFTS) assert.equal(statusOf(curriculumIds(result.manifest)[d.idKey]), "NEEDS_REVIEW", `${d.slot} ${d.platform} stays armed`);
});

test("curriculum (D13): an archive the route refuses is reported on the entry, never thrown over the re-armed drafts", async () => {
  const { api, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const teacherId = state.accounts.get(TEACHER_EMAIL).userId;
  state.curriculumVersions.push({ id: "old-refused", ownerUserId: teacherId, title: "E2E mobile-111-1 curriculum dirty ios", status: "NEEDS_REVIEW", createdAt: new Date(Date.now() - 48 * 3_600_000).toISOString(), units: [] });
  api.teacherCurriculum.archiveVersion = async () => { throw new Error("teacher curriculum archive failed: HTTP 503"); };
  state.curriculumVersions.find((v) => v.id === ids[draftOf("dirty", "ios").idKey]).status = "PUBLISHED";
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.match(entry.verification.detail, /0 older generated fixture draft\(s\) archived .*1 could not be archived: old-refused \(teacher curriculum archive failed: HTTP 503\)/);
});

// D13 document cleanup: the archive prune leaves every uploaded document (and
// its stored file) behind toward the 100-row documents list; on a re-arm the
// controller deletes its own older uploads through the teacher's delete route.
function addFixtureDocument(state, { id, title, status = "NEEDS_REVIEW", hoursAgo, fileName = CURRICULUM_FIXTURE_FILENAME }) {
  const teacherId = state.accounts.get(TEACHER_EMAIL).userId;
  const versionId = `${id}-v`;
  state.curriculumVersions.push({ id: versionId, ownerUserId: teacherId, title, status, createdAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(), units: [] });
  state.curriculumDocuments.push({
    id,
    ownerUserId: teacherId,
    title,
    text: "",
    fileName,
    uploadedAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
    pollsLeft: 0,
    parseJob: { status: "succeeded", resultVersionId: versionId, lastError: null },
  });
  return versionId;
}

test("curriculum (D13): a re-arm DELETES the controller's older fixture documents through the teacher delete route, keeping the newest per flow and platform", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  // Older uploads of earlier runs (any namespace), old enough to delete.
  addFixtureDocument(state, { id: "doc-old-dirty-android-1", title: "E2E mobile-100-1 curriculum dirty android", hoursAgo: 72 });
  addFixtureDocument(state, { id: "doc-old-dirty-android-2", title: "E2E mobile-111-1 curriculum dirty android", status: "ARCHIVED", hoursAgo: 48 });
  addFixtureDocument(state, { id: "doc-old-handoff-ios", title: "E2E mobile-111-1 curriculum handoff ios", status: "APPROVED", hoursAgo: 30 });
  // Kept: a published version's document (evidence), a young upload, the
  // teacher's own file, a fixture file whose draft is not a fixture title.
  addFixtureDocument(state, { id: "doc-old-published", title: "E2E mobile-111-1 curriculum publish android", status: "PUBLISHED", hoursAgo: 48 });
  addFixtureDocument(state, { id: "doc-young", title: "E2E mobile-222-1 curriculum dirty ios", hoursAgo: 2 });
  addFixtureDocument(state, { id: "doc-teacher-own", title: "E2E mobile-111-1 curriculum dirty ios", hoursAgo: 96, fileName: "my-syllabus.pdf" });
  addFixtureDocument(state, { id: "doc-foreign-title", title: "Grade 3 fractions", hoursAgo: 96 });

  // No stale slot → no re-arm → nothing is deleted.
  await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  assert.deepEqual(calls.curriculumDelete, [], "a converge that re-arms nothing deletes nothing");

  state.curriculumVersions.find((v) => v.id === ids[draftOf("publish", "android").idKey]).status = "PUBLISHED";
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.curriculumDelete, ["doc-old-dirty-android-1", "doc-old-dirty-android-2", "doc-old-handoff-ios"], "oldest first, only the controller's own older uploads");
  assert.match(entry.verification.detail, /3 older fixture document\(s\) deleted through the teacher delete route/);
  const docIds = new Set(state.curriculumDocuments.map((d) => d.id));
  for (const id of ["doc-old-published", "doc-young", "doc-teacher-own", "doc-foreign-title"]) assert.ok(docIds.has(id), `${id} is kept`);
  for (const d of CURRICULUM_DRAFTS) {
    const versionId = curriculumIds(result.manifest)[d.idKey];
    assert.ok(state.curriculumVersions.some((v) => v.id === versionId && v.status === "NEEDS_REVIEW"), `${d.slot} ${d.platform} stays armed`);
  }
  assert.equal(pcOf(result, "curriculum-documents.cleaned"), undefined, "a clean cleanup raises no warning");
  assert.equal(result.blockingFailures.length, 0);
});

test("curriculum (D13): a document delete the route refuses or fails is a WARNING on the result, never a failed arm", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const plan = [
    ["doc-in-use", { status: 409, code: "document_in_use" }],
    ["doc-published", { status: 409, code: "document_has_published_version" }],
    ["doc-parsing", { status: 409, code: "document_parse_in_progress" }],
    ["doc-audit", { status: 503, code: "audit_unavailable" }],
    ["doc-broken", { status: 500, code: "document_delete_failed" }],
    ["doc-file-left", { status: 200, deleted: true, storedObjectRemoved: false }],
    ["doc-gone", { status: 404, code: "document_not_found" }],
  ];
  plan.forEach(([id, answer], i) => {
    addFixtureDocument(state, { id, title: `E2E mobile-1${i}0-1 curriculum dirty ios`, hoursAgo: 100 - i });
    state.curriculumDeleteAnswers.set(id, answer);
  });
  state.curriculumVersions.find((v) => v.id === ids[draftOf("dirty", "ios").idKey]).status = "PUBLISHED";
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.curriculumDelete, plan.map(([id]) => id), "every candidate is tried; one failure does not stop the rest");
  assert.match(entry.verification.detail, /1 older fixture document\(s\) deleted .*, 1 already gone, 1 stored file\(s\) left behind; 2 kept \(published or in use\); 2 left for the next re-arm; 1 failed/);
  assert.match(entry.verification.detail, /doc-broken failed \(HTTP 500 document_delete_failed\)/);
  const warning = pcOf(result, "curriculum-documents.cleaned");
  assert.equal(warning?.status, "warn", "the result carries a warning");
  assert.equal(result.blockingFailures.length, 0, "and the arm still succeeds");
  assert.equal(result.manifest.readiness.status, "ready");
});

test("curriculum (D13): at most CURRICULUM_DOCUMENT_DELETE_LIMIT documents are deleted per re-arm, oldest first", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  for (let i = 0; i < CURRICULUM_DOCUMENT_DELETE_LIMIT + 5; i++) {
    addFixtureDocument(state, { id: `doc-bulk-${String(i).padStart(2, "0")}`, title: `E2E mobile-${i}-1 curriculum handoff android`, hoursAgo: 200 - i });
  }
  state.curriculumVersions.find((v) => v.id === ids[draftOf("handoff", "android").idKey]).status = "PUBLISHED";
  await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  assert.equal(calls.curriculumDelete.length, CURRICULUM_DOCUMENT_DELETE_LIMIT);
  assert.equal(calls.curriculumDelete[0], "doc-bulk-00", "the oldest goes first");
});

test("curriculum (D13): a read-only verb, or a converge without the curriculum lease, deletes no document", async () => {
  const { api, calls, state, env } = await convergedFixture();
  addFixtureDocument(state, { id: "doc-old", title: "E2E mobile-100-1 curriculum dirty android", hoursAgo: 72 });
  for (const verb of ["verify", "renew", "reset", "preflight", "cleanup"]) {
    await runController(...opts(verb, api, { env, only: CURRICULUM_ONLY, leaseStore: new InMemoryLeaseStore(), lane: `doc-${verb}` }));
  }
  await runController(...opts("converge", api, {
    env, only: CURRICULUM_ONLY, leaseStore: new InMemoryLeaseStore(), lane: "no-curriculum-lease",
    leaseResources: ALL_LEASE_RESOURCES.filter((r) => r !== CURRICULUM_LEASE),
  }));
  assert.deepEqual(calls.curriculumDelete, []);
});

test("curriculum (D13): every delete answer maps to its outcome", () => {
  const cases = [
    [200, { deleted: true, storedObjectRemoved: true }, "deleted", true],
    [200, { deleted: true, storedObjectRemoved: false }, "deleted", false],
    [404, { code: "document_not_found" }, "gone"],
    [409, { code: "document_has_published_version" }, "kept"],
    [409, { code: "document_in_use" }, "kept"],
    [409, { code: "document_parse_in_progress" }, "retry"],
    [503, { code: "audit_unavailable" }, "retry"],
    [500, { code: "document_delete_failed" }, "failed"],
    [409, { code: "something_new" }, "failed"],
    [403, null, "failed"],
  ];
  for (const [status, body, outcome, removed] of cases) {
    const r = curriculumDocumentDeleteOutcome(status, body);
    assert.equal(r.outcome, outcome, `${status} ${body?.code ?? ""}`);
    if (removed !== undefined) assert.equal(r.storedObjectRemoved, removed);
  }
});

test("curriculum (D13): document delete candidates never include a document the controller did not upload", () => {
  const now = new Date("2026-11-15T12:00:00Z");
  const at = (h) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const versions = [
    { id: "v1", title: "E2E a curriculum dirty android", status: "NEEDS_REVIEW" },
    { id: "v2", title: "E2E b curriculum dirty android", status: "NEEDS_REVIEW" },
    { id: "v3", title: "E2E c curriculum dirty android", status: "NEEDS_REVIEW" },
  ];
  const doc = (id, versionId, h, fileName = CURRICULUM_FIXTURE_FILENAME) => ({ id, fileName, uploadedAt: at(h), parseJob: { resultVersionId: versionId } });
  assert.deepEqual(
    curriculumDocumentDeleteCandidates([doc("d1", "v1", 50), doc("d2", "v2", 40, "teacher.pdf"), doc("d3", "v3", 30)], versions, new Set(), now).map((d) => d.id),
    ["d1"],
    "the teacher's own file is never a candidate; the newest fixture upload per flow and platform stays",
  );
  assert.deepEqual(
    curriculumDocumentDeleteCandidates([doc("d1", "v1", 50), doc("d3", "v3", 30)], versions, new Set(["v1"]), now),
    [],
    "a draft this run resolved keeps its document",
  );
  assert.deepEqual(
    curriculumDocumentDeleteCandidates([{ id: "d0", fileName: CURRICULUM_FIXTURE_FILENAME, uploadedAt: null, parseJob: { resultVersionId: "v1" } }, doc("d3", "v3", 30)], versions, new Set(), now),
    [],
    "an upload time that cannot be read keeps the document",
  );
});

test("teacher curriculum document delete calls the teacher's own delete route and maps the answer, never throwing for HTTP", async () => {
  const TEACHER_SESSION = { userId: "teacher-1", tenantId: "t-1", accessToken: "teacher-bearer-SECRET" };
  const t = fakeTransport([json200({ deleted: true, documentId: "d/1", deletedVersionIds: [], storedObjectRemoved: false })]);
  const r = await buildLiveApi(BASE, {}, t.transport).teacherCurriculum.deleteDocument(TEACHER_SESSION, "d/1");
  assert.deepEqual(r, { outcome: "deleted", status: 200, code: null, storedObjectRemoved: false });
  assert.equal(t.sent[0].url, `${BASE}/api/bff/family/api/teacher/curriculum/documents/d%2F1`);
  assert.equal(t.sent[0].method, "DELETE");
  const t2 = fakeTransport([json200({ error: "x", code: "document_delete_failed" }, 500)]);
  const r2 = await buildLiveApi(BASE, {}, t2.transport).teacherCurriculum.deleteDocument(TEACHER_SESSION, "d1");
  assert.equal(r2.outcome, "failed");
  assert.equal(r2.code, "document_delete_failed");
});

test("curriculum: the draft web-handoff SAVED the flows' text into is re-armed (typing it again would never make it dirty) — the others are reused", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const target = draftOf("handoff", "android");
  state.curriculumVersions.find((v) => v.id === ids[target.idKey]).units[0].objectives[0].text = "Compare fractions using fraction strips.";
  calls.curriculumUpload.length = 0;
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.action, "reset");
  assert.deepEqual(calls.curriculumUpload.map((u) => u.title), [target.title]);
  const after = curriculumIds(result.manifest);
  assert.notEqual(after[target.idKey], ids[target.idKey]);
  assert.equal(after[draftOf("publish", "android").idKey], ids[draftOf("publish", "android").idKey]);
});

test("curriculum: read-only verbs never write and report a PUBLISHED fixture draft as not ready", async () => {
  for (const verb of ["verify", "preflight", "reset", "renew", "cleanup"]) {
    const { api, calls, state, env, first } = await convergedFixture();
    const publishedId = curriculumIds(first.manifest)[draftOf("publish", "ios").idKey];
    state.curriculumVersions.find((v) => v.id === publishedId).status = "PUBLISHED";
    const before = structuredClone(state.curriculumVersions);
    calls.curriculumUpload.length = 0;
    const writes = armWriteTripwire(api, { recordOnly: true });
    const result = await runController(...opts(verb, api, {
      env, only: CURRICULUM_ONLY, leaseStore: new InMemoryLeaseStore(), lane: `curriculum-${verb}`, leaseResources: [CURRICULUM_LEASE],
    }));
    if (verb === "cleanup") {
      // cleanup converges no alias; it must still never touch the curriculum.
      assert.deepEqual(calls.curriculumUpload, [], `verb=${verb} uploads nothing`);
      assert.deepEqual(state.curriculumVersions, before);
      continue;
    }
    const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
    assert.deepEqual(calls.curriculumUpload, [], `verb=${verb} uploads nothing`);
    assert.deepEqual(writes.filter((w) => w.startsWith("teacherCurriculum.")), [], `verb=${verb} makes no curriculum write`);
    assert.deepEqual(state.curriculumVersions, before, `verb=${verb} leaves every version as it found it`);
    assert.equal(entry.verification.status, "failed", `verb=${verb} cannot call a published version publishable`);
    assert.match(entry.verification.detail, new RegExp(`publish ios: version ${publishedId} is PUBLISHED \\(read-only\\)`));
    assert.match(entry.verification.detail, new RegExp(`verb=${verb} does not re-arm it`));
    assert.deepEqual(curriculumEnvOf(result.manifest), {}, `verb=${verb} bridges no curriculum id while any draft is unpublishable`);
    assert.equal(pcOf(result, "curriculum-version.publishable").status, "fail");
  }
});

test("curriculum: verify reports publishable fixture drafts ready, with zero writes", async () => {
  const { api, env, first } = await convergedFixture();
  const writes = armWriteTripwire(api);
  const result = await runController(...opts("verify", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.deepEqual(writes, []);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(curriculumEnvOf(result.manifest), curriculumEnvOf(first.manifest));
});

test("curriculum: a converge that does not hold teacher.curriculum.version never re-arms a draft", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const publishedId = curriculumIds(first.manifest)[draftOf("publish", "android").idKey];
  state.curriculumVersions.find((v) => v.id === publishedId).status = "PUBLISHED";
  calls.curriculumUpload.length = 0;
  const writes = armWriteTripwire(api, { recordOnly: true });
  const result = await runController(...opts("converge", api, {
    env, only: CURRICULUM_ONLY, leaseStore: new InMemoryLeaseStore(), lane: "curriculum-unleased", leaseResources: ["parent.roster"],
  }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.deepEqual(calls.curriculumUpload, [], "no upload without the alias's lease");
  assert.deepEqual(writes.filter((w) => w.startsWith("teacherCurriculum.")), []);
  assert.equal(fixtureVersions(state).length, CURRICULUM_DRAFTS.length);
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /publish android: .*teacher\.curriculum\.version lease is not held, so it is not re-armed/);
  assert.ok(result.blockingFailures.some((f) => f.alias === CURRICULUM_ALIAS));
});

test("curriculum: a platform preflight judges the PINNED drafts its flows adopted (the plain names), only its own platform's — never swapped for another draft", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  // What adopt-fixture-manifest.mts --platform android exports: the platform
  // names AND the plain names the android flows read (android values).
  const adopted = { ...env, ...curriculumEnvOf(first.manifest) };
  for (const { slot, env: plain } of CURRICULUM_SLOTS) adopted[plain] = ids[draftOf(slot, "android").idKey];
  const lane = { leaseStore: new InMemoryLeaseStore(), lane: "android-shard9", platform: "android", leaseResources: [CURRICULUM_LEASE], only: CURRICULUM_ONLY };
  const writes = armWriteTripwire(api, { recordOnly: true });
  const ready = await runController(...opts("preflight", api, { env: adopted, ...lane }));
  const readyEntry = entryOf(ready.manifest, CURRICULUM_ALIAS);
  assert.equal(readyEntry.verification.status, "verified", readyEntry.verification.detail);
  assert.deepEqual(
    Object.keys(readyEntry.resolvedIds).sort(),
    CURRICULUM_DRAFTS.filter((d) => d.platform === "android").map((d) => d.idKey).sort(),
    "an android lane judges the android drafts only",
  );
  for (const d of CURRICULUM_DRAFTS.filter((x) => x.platform === "android")) assert.equal(readyEntry.resolvedIds[d.idKey], ids[d.idKey]);

  // The iOS lane judges ITS drafts: the android publish flow consumed nothing of theirs.
  state.curriculumVersions.find((v) => v.id === ids[draftOf("publish", "android").idKey]).status = "PUBLISHED";
  const iosAdopted = { ...env, ...curriculumEnvOf(first.manifest) };
  for (const { slot, env: plain } of CURRICULUM_SLOTS) iosAdopted[plain] = ids[draftOf(slot, "ios").idKey];
  const ios = await runController(...opts("preflight", api, {
    env: iosAdopted, ...lane, leaseStore: new InMemoryLeaseStore(), lane: "ios-shard1", platform: "ios",
  }));
  assert.equal(entryOf(ios.manifest, CURRICULUM_ALIAS).verification.status, "verified", "android's publish never consumes the iOS draft");

  // The adopted android publish draft is published; a newer publishable draft with its title exists too.
  state.curriculumVersions.push({
    id: "00000000-0000-4000-8000-0000000c0ffe", ownerUserId: state.accounts.get(TEACHER_EMAIL).userId, title: draftOf("publish", "android").title,
    status: "NEEDS_REVIEW", units: [{ objectives: [{ id: "obj-newer", text: "Order fractions.", sourceAnchor: { label: "l1", page: null } }] }],
  });
  const blocked = await runController(...opts("preflight", api, { env: adopted, ...lane, leaseStore: new InMemoryLeaseStore() }));
  const entry = entryOf(blocked.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "failed", "the flows open the PINNED id — a different draft would not reach them");
  assert.equal(entry.resolvedIds[draftOf("publish", "android").idKey], ids[draftOf("publish", "android").idKey]);
  assert.deepEqual(calls.curriculumUpload.slice(CURRICULUM_DRAFTS.length), []);
  assert.deepEqual(writes.filter((w) => w.startsWith("teacherCurriculum.")), [], "preflight writes nothing");
  assert.ok(blocked.blockingFailures.some((f) => f.alias === CURRICULUM_ALIAS), "the curriculum shard's preflight blocks on it");
});

test("curriculum: two flows pinned to ONE draft is not ready — preflight reports it with zero writes, converge gives the second flow its own", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const shared = ids[draftOf("dirty", "android").idKey];
  const pinned = { ...env, ...curriculumEnvOf(first.manifest), [draftOf("publish", "android").env]: shared };
  calls.curriculumUpload.length = 0;
  const writes = armWriteTripwire(api, { recordOnly: true });
  const lane = { leaseResources: [CURRICULUM_LEASE], only: CURRICULUM_ONLY };
  const preflight = await runController(...opts("preflight", api, {
    env: pinned, ...lane, leaseStore: new InMemoryLeaseStore(), lane: "curriculum-shared-pin",
  }));
  const pre = entryOf(preflight.manifest, CURRICULUM_ALIAS);
  assert.equal(pre.verification.status, "failed");
  assert.match(pre.verification.detail, new RegExp(`publish android: version ${shared} is also the dirty android draft`));
  assert.equal(pcOf(preflight, "curriculum-version.one-draft-per-flow").status, "fail");
  assert.deepEqual(calls.curriculumUpload, []);
  assert.deepEqual(writes.filter((w) => w.startsWith("teacherCurriculum.")), [], "preflight writes nothing");

  const converge = await runController(...opts("converge", api, { env: pinned, only: CURRICULUM_ONLY }));
  const entry = entryOf(converge.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.curriculumUpload.map((u) => u.title), [draftOf("publish", "android").title], "only the second flow gets a fresh draft");
  const after = curriculumIds(converge.manifest);
  assert.equal(after[draftOf("dirty", "android").idKey], shared);
  assert.notEqual(after[draftOf("publish", "android").idKey], shared);
  assert.equal(pcOf(converge, "curriculum-version.one-draft-per-flow").status, "pass");
  assert.equal(fixtureVersions(state).length, CURRICULUM_DRAFTS.length + 1);
});

test("curriculum: converge waits for the ordinary parse jobs (one bounded window for the batch) and fails with the pipeline's reason when one dead-letters", async () => {
  // Parse lands after two documents reads: converge polls through the injected sleep, once per interval for ALL drafts.
  {
    const made = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { curriculumParsePolls: 2 } } });
    const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
    const sleeps = [];
    const [o] = opts("converge", made.api, { env, only: CURRICULUM_ONLY });
    const result = await runController(o, { api: made.api, sleep: async (ms) => { sleeps.push(ms); } });
    const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
    assert.equal(entry.verification.status, "verified", entry.verification.detail);
    assert.equal(made.calls.curriculumUpload.length, CURRICULUM_DRAFTS.length);
    assert.equal(sleeps.length, 2, "one poll interval per pending read — not one window per draft");
    assert.equal(made.calls.curriculumDocumentsRead, 3);
  }
  // A parse that dead-letters names the failure; nothing is bridged.
  {
    const made = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { curriculumParsePolls: 1 } } });
    const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
    const documents = made.api.teacherCurriculum.documents;
    made.api.teacherCurriculum.documents = async (session) => {
      const [doc] = made.state.curriculumDocuments;
      doc.parseJob = { status: "dead_letter", resultVersionId: null, lastError: "parse_no_units" };
      return documents(session);
    };
    const [o] = opts("converge", made.api, { env, only: CURRICULUM_ONLY });
    const result = await runController(o, { api: made.api, sleep: async () => {} });
    const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
    assert.equal(entry.verification.status, "failed");
    assert.match(entry.verification.detail, /ended dead_letter \(parse_no_units\)/);
    assert.deepEqual(curriculumEnvOf(result.manifest), {});
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// BOUNDED therapist caseload (P06 review). Nightly 35815707186's android
// shard 3 therapist-journey hierarchy (step 060): 17 client chips — 2 "Alpha
// E2E", "Mia", and 14 "E2E Alpha" linked by a pre-#182 converge.
// ─────────────────────────────────────────────────────────────────────────────

const THERAPIST_EMAIL = derive(PARENT_EMAIL, "e2e-therapist");

/** A converged fixture plus the accreted caseload of the nightly, in miniature. */
async function accretedCaseload() {
  const fx = await convergedFixture();
  const { api, state } = fx;
  const session = await api.family.login(PARENT_EMAIL, PARENT_PW);
  const therapistUserId = state.accounts.get(THERAPIST_EMAIL).userId;
  const link = (learnerId, email = THERAPIST_EMAIL, userId = therapistUserId) =>
    state.therapistLinks.push({ id: `link-${state.therapistLinks.length}-${learnerId}`, learnerId, email, userId, status: "ACCEPTED" });
  // Three pre-#182 retired-canon learners on THIS parent, linked to the E2E therapist.
  const retired = [];
  for (let i = 0; i < 3; i++) {
    const l = await api.family.createLearner(session, { firstName: "E2E Foreign", gradeBand: "g35" });
    retired.push(l.id);
    link(l.id);
  }
  // One of them ALSO has a real (non-E2E) therapist: that membership is not ours.
  link(retired[0], "real-therapist@example.com", null);
  // A real child on the fixture parent linked to the E2E therapist ("Mia").
  const mia = await api.family.createLearner(session, { firstName: "Mia", gradeBand: "k2" });
  link(mia.id);
  // Another fixture parent (another platform's) with its own linked "E2E Alpha".
  const otherEmail = "e2e-ios-parent@example.com";
  await api.family.register(otherEmail, "other-parent-pw", "Other", "PARENT");
  const otherSession = await api.family.login(otherEmail, "other-parent-pw");
  const foreign = await api.family.createLearner(otherSession, { firstName: "E2E Alpha", gradeBand: "g35" });
  link(foreign.id);
  fx.calls.teamRemove.length = 0;
  return { ...fx, retired, mia, foreign, therapistUserId };
}

test("THERAPIST CASELOAD: the roster-lease holder soft-revokes stale links on THIS parent's retired-canon learners — and nothing else", async () => {
  const { api, calls, state, env, retired, mia, foreign, therapistUserId } = await accretedCaseload();
  const alphaId = parentLearners(state).find((l) => l.firstName === "Alpha E2E").id;
  const before = await api.family.therapistCaseload({ userId: therapistUserId });
  assert.equal(before.length, 6, "alpha + 3 retired + Mia + the other parent's learner");

  // The seeding converge cycles every lease, parent.roster included.
  const run = await runController(...opts("converge", api, { env }));
  assert.equal(run.blockingFailures.length, 0, JSON.stringify(run.blockingFailures));
  assert.deepEqual(
    calls.teamRemove.map((c) => c.learnerId).sort(),
    [...retired].sort(),
    "exactly the E2E therapist's links on this parent's retired-canon learners",
  );
  assert.ok(calls.teamRemove.every((c) => c.email === THERAPIST_EMAIL), "never another therapist's membership");
  assert.equal(
    state.therapistLinks.find((l) => l.learnerId === retired[0] && l.email === "real-therapist@example.com").status,
    "ACCEPTED",
    "the real therapist on the same learner is untouched",
  );
  assert.ok(state.therapistLinks.filter((l) => retired.includes(l.learnerId) && l.email === THERAPIST_EMAIL).every((l) => l.status === "REVOKED"), "soft revoke: the rows (history) remain");
  assert.equal(parentLearners(state).filter((l) => l.firstName === "E2E Foreign").length, 3, "no learner is deleted");

  const after = (await api.family.therapistCaseload({ userId: therapistUserId })).map((c) => c.id).sort();
  assert.deepEqual(after, [alphaId, mia.id, foreign.id].sort(), "canonical alpha, the real child and the other parent's learner remain");
  const pc = pcOf(run, "therapist.caseload.bounded");
  assert.equal(pc.status, "pass");
  assert.match(pc.detail, /parent\.roster holder revoked 3 stale link\(s\); 0 remain/);
  assert.match(pc.detail, /1 E2E-named client\(s\) belong to OTHER parents' rosters \(reported, never touched/);
});

test("THERAPIST CASELOAD: a lane WITHOUT the roster lease revokes nothing and fails above the bound", async () => {
  const { api, calls, env } = await accretedCaseload();
  const leaseStore = new InMemoryLeaseStore();
  const lane = await runController(
    ...opts("preflight", api, {
      env, leaseStore, lane: "android-shard3", platform: "android",
      only: [...PREFLIGHT_ALIASES, "therapist.primary"], leaseResources: ["lesson_run.beta"],
    }),
  );
  assert.deepEqual(calls.teamRemove, [], "no roster lease, no revocation");
  const pc = pcOf(lane, "therapist.caseload.bounded");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /3 stale link\(s\) on this parent's learners \(bound 0; revoked by the parent\.roster lease holder\)/);
  assert.ok(lane.blockingFailures.some((f) => /therapist\.caseload\.bounded/.test(f.detail)), "unbounded growth stops the lane");
});

test("THERAPIST CASELOAD: without the team capability the holder fails honestly instead of tolerating stale links", async () => {
  const { api, calls, env } = await accretedCaseload();
  delete api.team;
  const run = await runController(...opts("converge", api, { env }));
  assert.deepEqual(calls.teamRemove, []);
  const pc = pcOf(run, "therapist.caseload.bounded");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /unimplemented-api: team capability not wired/);
});

test("Mobile E2E #596: roster-mirror learners family-svc 403s as not this parent's are reported, not counted — the owned ones are still revoked", async () => {
  const { api, calls, state, env, retired } = await accretedCaseload();
  state.webOnlyLearners = new Set([retired[1], retired[2]]);
  const run = await runController(...opts("converge", api, { env }));
  assert.deepEqual(calls.teamRemove.filter((c) => c.email === THERAPIST_EMAIL).map((c) => c.learnerId), [retired[0]]);
  const pc = pcOf(run, "therapist.caseload.bounded");
  assert.equal(pc.status, "pass", pc.detail);
  assert.match(pc.detail, /revoked 1 stale link\(s\); 0 remain/);
  assert.match(pc.detail, /2 E2E-named client\(s\) on this parent's web roster are not its learners in family-svc/);
  assert.equal(run.blockingFailures.length, 0, JSON.stringify(run.blockingFailures));
});

test("Mobile E2E #596: a 403 is NOT trusted when learner.alpha's team read fails too — the bound fails", async () => {
  const { api, calls, env } = await accretedCaseload();
  api.team.members = async (_session, learnerId) => {
    throw new LearnerTeamNotOwnerError(learnerId);
  };
  const run = await runController(...opts("converge", api, { env }));
  assert.deepEqual(calls.teamRemove, []);
  const pc = pcOf(run, "therapist.caseload.bounded");
  assert.equal(pc.status, "fail");
  assert.match(pc.detail, /3 remain/);
  assert.match(pc.detail, /control read of learner\.alpha's team failed/);
});

test("Deploy-Staging #917: Focus entitlement reads the web envelope; lesson-shell convergence goes through learning-svc and names gate states", async () => {
  const seen = [];
  const abandonRequests = [];
  const abandonStatuses = [204, 200, 500];
  const realFetch = globalThis.fetch;
  let prepareBody = { status: "ready", sessionId: "s-1" };
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    seen.push(`${init?.method ?? "GET"} ${u.slice(BASE.length)}`);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (u.endsWith("/api/bff/learning/api/learning/lesson-shell/s%2F1/abandon")) {
      abandonRequests.push({ method: init?.method, path: u.slice(BASE.length), body: JSON.parse(String(init?.body ?? "{}")) });
      const status = abandonStatuses.shift();
      return status === 204 ? new Response(null, { status }) : json({}, status);
    }
    if (u.endsWith("/api/parent/learners/l-1/focus/entitlement")) {
      return json({ status: "success", data: { resolution: { granted: true, decision: "granted", source: "contract" } } });
    }
    if (u.endsWith("/api/bff/learning/api/learning/lesson-shell/prepare")) return json(prepareBody);
    if (u.endsWith("/api/bff/learning/api/learning/lesson-shell/s-1/complete")) return json({ sessionId: "s-1", status: "COMPLETED", summary: {} });
    if (u.endsWith("/api/bff/learning/api/learning/lesson-shell/s-2/complete")) {
      return json({ error: "completion_not_saved", stage: "brain_fold", sqlstate: "23505", correlationId: "c-9" }, 500);
    }
    if (u.endsWith("/api/bff/learning/api/learning/lesson-shell/summaries/l-1")) {
      return json([{ sessionId: "s-1", tutorSlug: "nova", summary: { completed: true } }]);
    }
    // family-svc: the parent Sessions screen's list (newest first, 20 max).
    if (u.endsWith("/api/bff/family/api/family/learners/l-1/sessions")) {
      return json([{ id: "s-1", learnerId: "l-1", title: "math session", kind: "ai_lesson" }, { id: "", kind: "ai_lesson" }]);
    }
    if (u.endsWith("/api/bff/family/api/family/learners/l-1/detail")) {
      return json({ id: "l-1", firstName: "Alpha", gradeBand: "Grade 4" });
    }
    if (u.includes("/api/bff/tutor/api/tutors/nova/availability?")) {
      const q = new URL(u).searchParams;
      return json({
        tutorKey: "nova",
        gradeBand: q.get("gradeBand"),
        content: q.get("gradeBand") === "Grade 4" ? { state: "unavailable", sources: [] } : { state: "available", sources: ["default:math-k-fall-2026", 7] },
        agenticSession: { state: "disabled", reason: "x", stage: null, rolloutPercent: null },
      });
    }
    return json({ error: "unexpected" }, 500);
  };
  try {
    const live = buildLiveApi(BASE, {});
    const parent = { userId: "p", tenantId: "t", cookie: "aivo_session=abc" };
    assert.deepEqual(await live.family.focusEntitlement(parent, "l-1"), { granted: true, decision: "granted", source: "contract" });
    assert.deepEqual(await live.lessonShell.prepare(parent, { learnerId: "l-1", tutorSlug: "nova" }), { sessionId: "s-1" });
    assert.deepEqual(await live.lessonShell.complete(parent, "s-1"), { sessionId: "s-1", status: "COMPLETED" });
    assert.deepEqual(await live.lessonShell.abandon(parent, "s/1"), { ok: true });
    assert.deepEqual(await live.lessonShell.abandon(parent, "s/1"), { ok: true });
    assert.deepEqual(await live.lessonShell.abandon(parent, "s/1"), { ok: false });
    assert.deepEqual(abandonRequests, [
      { method: "POST", path: "/api/bff/learning/api/learning/lesson-shell/s%2F1/abandon", body: {} },
      { method: "POST", path: "/api/bff/learning/api/learning/lesson-shell/s%2F1/abandon", body: {} },
      { method: "POST", path: "/api/bff/learning/api/learning/lesson-shell/s%2F1/abandon", body: {} },
    ]);
    assert.equal((await live.lessonShell.summaries(parent, "l-1"))[0].sessionId, "s-1");
    prepareBody = { status: "baseline_required" };
    await assert.rejects(() => live.lessonShell.prepare(parent, { learnerId: "l-1", tutorSlug: "nova" }), /prepare failed: HTTP 200 baseline_required/);
    await assert.rejects(() => live.lessonShell.complete(parent, "s-2"), /HTTP 500 completion_not_saved stage=brain_fold sqlstate=23505 correlationId=c-9/);
    assert.ok(seen.filter((s) => s.includes("lesson-shell")).every((s) => s.includes("/api/bff/learning/api/learning/lesson-shell/")));
    // The parent-facing sessions list (family-svc) and the two tutor reads
    // behind the Tutors card's start gate, all through the BFF.
    assert.deepEqual(await live.lessonShell.parentSessions(parent, "l-1"), [{ id: "s-1", kind: "ai_lesson" }], "rows without an id are dropped");
    assert.equal(await live.tutors.learnerGradeBand(parent, "l-1"), "Grade 4");
    assert.deepEqual(await live.tutors.availability(parent, { tutorKey: "nova", learnerId: "l-1", gradeBand: "Grade 4" }), { content: { state: "unavailable", sources: [] } });
    assert.deepEqual(await live.tutors.availability(parent, { tutorKey: "nova", learnerId: "l-1", gradeBand: "K" }), { content: { state: "available", sources: ["default:math-k-fall-2026"] } });
    assert.ok(seen.includes("GET /api/bff/tutor/api/tutors/nova/availability?learnerId=l-1&gradeBand=Grade+4"), seen.join("\n"));
    await assert.rejects(() => live.tutors.availability(parent, { tutorKey: "sage", learnerId: "l-1", gradeBand: null }), /tutor availability read failed: HTTP 500/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("live wiring: the caseload keeps each client's NAME, and team reads/removals hit the parent's own learner-team routes", async () => {
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push({ method: init?.method, url: String(url), cookie: init?.headers?.cookie ?? null });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (String(url).endsWith("/api/bff/family/api/family/therapist/caseload")) {
      return json([{ id: "l-1", name: "E2E Alpha", initials: "EA" }, { id: "l-2", name: "Alpha E2E" }, { id: "l-3" }]);
    }
    if (String(url).endsWith("/api/bff/family/api/learners/l-1/team/members") && init?.method === "GET") {
      return json({ members: [{ id: "m-1", role: "therapist", email: "t@example.com", userId: "u-9", status: "ACCEPTED" }, { id: "", role: "therapist" }], seats: {} });
    }
    if (String(url).endsWith("/api/bff/family/api/family/collaboration/l-1/members") && init?.method === "GET") {
      return json({ teachers: [{ id: "care-1", teacherEmail: "teacher@example.test", teacherUserId: "u-44", status: "PENDING", source: "parent_invited" }] });
    }
    if (String(url).endsWith("/api/bff/family/api/learners/l-1/team/entitlements") && init?.method === "GET") {
      return json({ roles: { teacher: { availableCount: 1 } } });
    }
    if (String(url).endsWith("/api/bff/family/api/family/collaboration/l-1/member/care-1?memberType=teacher") && init?.method === "DELETE") {
      return json({ status: "revoked" });
    }
    if (String(url).endsWith("/api/bff/family/api/learners/l-1/team/members/m-1") && init?.method === "DELETE") {
      return json({ status: "removed" });
    }
    if (String(url).endsWith("/api/bff/family/api/learners/l-1/team/members/m-404") && init?.method === "DELETE") {
      return json({ error: "Member not found" }, 404);
    }
    if (String(url).endsWith("/api/bff/family/api/learners/l-403/team/members") && init?.method === "GET") {
      return json({ error: "Only the primary parent can manage this learner's team" }, 403);
    }
    return json({ error: "unexpected" }, 500);
  };
  try {
    const live = buildLiveApi(BASE, {});
    const parent = { userId: "p", tenantId: "t", cookie: "aivo_session=abc" };
    assert.deepEqual(await live.family.therapistCaseload({ userId: "u-9", tenantId: "t", accessToken: "tok" }), [
      { id: "l-1", name: "E2E Alpha" },
      { id: "l-2", name: "Alpha E2E" },
      { id: "l-3" },
    ]);
    assert.deepEqual(await live.team.members(parent, "l-1"), [
      { id: "m-1", role: "therapist", email: "t@example.com", userId: "u-9", status: "ACCEPTED" },
    ]);
    assert.deepEqual(await live.team.careMembers(parent, "l-1"), [
      { id: "care-1", role: "teacher", email: "teacher@example.test", userId: "u-44", status: "PENDING", source: "parent_invited" },
    ]);
    assert.deepEqual(await live.team.entitlements(parent, "l-1"), { teacherAvailableCount: 1 });
    await live.team.revokeCareMember(parent, "l-1", "care-1", "teacher");
    await live.team.removeMember(parent, "l-1", "m-1");
    await assert.rejects(() => live.team.removeMember(parent, "l-1", "m-404"), /learner-team member removal failed: HTTP 404 Member not found/);
    await assert.rejects(() => live.team.members(parent, "l-403"), (err) => err instanceof LearnerTeamNotOwnerError && /HTTP 403/.test(err.message));
    const team = seen.filter((s) => s.url.includes("/team/members"));
    assert.deepEqual(team.map((s) => s.method), ["GET", "DELETE", "DELETE", "GET"]);
    assert.ok(team.every((s) => s.cookie === "aivo_session=abc"), "the parent's own session drives the team routes");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the contract refuses a retired canon name that is not the old spelling of a canonical row", () => {
  for (const bad of ["E2E Mia", "Alpha", "E2E Alpha Beta", "e2e Alpha"]) {
    const edited = REQUIRED_STATE.replace(
      "    retiredCanonNames:\n      - E2E Alpha\n      - E2E Beta\n",
      `    retiredCanonNames:\n      - E2E Alpha\n      - ${bad}\n`,
    );
    assert.notEqual(edited, REQUIRED_STATE, "the fixture edit applied");
    assert.throws(() => parseRequiredState(edited), /retiredCanonNames entry .* must be exactly "E2E <Token>"/, bad);
  }
  const parsed = parseRequiredState(REQUIRED_STATE);
  assert.deepEqual(parsed.canonical.therapistCaseload, {
    learnerAlias: "learner.alpha",
    retiredCanonNames: ["E2E Alpha", "E2E Beta", "E2E Setup", "E2E Foreign"],
    maxStaleResident: 0,
  });
});

test("the contract refuses a transient pattern that could match a name OUTSIDE the namespace", () => {
  const unanchored = REQUIRED_STATE.replace('pattern: "^(Ext|Ctl)[0-9]+[a-z][0-9]+(?:-baseline-handoff)? E2E$"', 'pattern: "^(Ext|Ctl)[0-9]+.*$"');
  assert.notEqual(unanchored, REQUIRED_STATE, "the fixture edit applied");
  assert.throws(() => parseRequiredState(unanchored), /must be anchored .* and end with " E2E\$"/);
});

test("the contract refuses an unanchored or namespace-shaped legacy debris pattern", () => {
  const unanchored = REQUIRED_STATE.replace(
    'perRunPattern: "^(Ext|Ctl)[0-9]+[a-z][0-9]+$"',
    'perRunPattern: "(Ext|Ctl)[0-9]+[a-z][0-9]+$"',
  );
  assert.throws(() => parseRequiredState(unanchored), /canonical\.legacyDebris\.perRunPattern/);
  const namespaceShaped = REQUIRED_STATE.replace(
    'perRunPattern: "^(Ext|Ctl)[0-9]+[a-z][0-9]+$"',
    'perRunPattern: "^(Ext|Ctl)[0-9]+[a-z]+ E2E$"',
  );
  assert.throws(() => parseRequiredState(namespaceShaped), /must be anchored .* must not end/);
});

test("the contract refuses malformed marker-first legacy debris names", () => {
  for (const bad of ["E2E", "E2E Alpha Beta", "e2e Alpha", "Mia Alpha"]) {
    const edited = REQUIRED_STATE.replace("      - E2E Beta\n", `      - ${bad}\n`);
    assert.notEqual(edited, REQUIRED_STATE, "the fixture edit applied");
    assert.throws(() => parseRequiredState(edited), /legacyDebris\.markerFirstNames entry/, bad);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// READINESS (Mobile E2E #595)
//
// #595's manifest said stateHashes.converged=true and roles.exact PASS
// ("therapist.primary not exercised by this verb") while therapist.primary had
// FAILED on a 429. Component convergence and the run's readiness are
// different questions; a selected failed alias is never "not exercised".
// ─────────────────────────────────────────────────────────────────────────────

test("#595 shape: a caseload read that stays rate-limited fails the alias, roles.exact and readiness — never 'not exercised'", async () => {
  const { api, env } = await convergedFixture();
  api.family.therapistCaseload = async () => {
    throw new Error("rate-limit-budget-exhausted: GET /api/bff/family/api/family/therapist/caseload — 429 asks for a 60 s wait but only 12000 ms of the 180000 ms budget remain");
  };
  const result = await runController(...opts("converge", api, { env }));
  const th = entryOf(result.manifest, "therapist.primary");
  assert.equal(th.verification.status, "failed");
  assert.match(th.verification.detail, /therapist convergence errored: rate-limit-budget-exhausted: GET \/api\/bff\/family\/api\/family\/therapist\/caseload/);

  const roles = pcOf(result, "roles.exact");
  assert.equal(roles.status, "fail", roles.detail);
  assert.match(roles.detail, /therapist\.primary \(THERAPIST\) FAILED — role not proven/);
  assert.doesNotMatch(roles.detail, /therapist\.primary not exercised/);

  const r = result.manifest.readiness;
  assert.equal(r.status, "not-ready");
  assert.deepEqual(r.failedAliases, ["therapist.primary"]);
  assert.ok(r.failedPostconditions.includes("roles.exact"));
  assert.ok(r.required.includes("therapist.primary"));
  assert.deepEqual(r.notSelected, []);
  // Component convergence is reported on its own and cannot stand in for readiness.
  assert.equal(typeof result.manifest.stateHashes.converged, "boolean");
  assert.equal(result.audit.outcome, "failed");
  assert.ok(result.blockingFailures.some((f) => f.alias === "therapist.primary"));
});

test("a lane preflight names a failed, non-blocking therapist as FAILED — not 'not exercised', not a pass — and stays ready", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  api.family.therapistCaseload = async () => {
    throw new Error("rate-limit-budget-exhausted: GET /api/bff/family/api/family/therapist/caseload — …");
  };
  const result = await runController(
    ...opts("preflight", api, { env, leaseStore, lane: "android-shard3", platform: "android", only: [...PREFLIGHT_ALIASES, "therapist.primary"] }),
  );
  assert.equal(entryOf(result.manifest, "therapist.primary").verification.status, "failed");
  const roles = pcOf(result, "roles.exact");
  assert.equal(roles.status, "pass", "outside preflight's blocking scope the therapist does not block the lane");
  assert.match(roles.detail, /therapist\.primary \(THERAPIST\) FAILED — role not proven \(non-blocking for preflight\)/);
  assert.doesNotMatch(roles.detail, /therapist\.primary not exercised/);
  assert.equal(result.manifest.readiness.status, "ready");
  assert.ok(!result.manifest.readiness.required.includes("therapist.primary"));
  assert.deepEqual(result.blockingFailures, []);
});

test("roles.exact checks the role the therapist and caregiver sign-ins REPORT, not a constant", async () => {
  const { api, env, state } = await convergedFixture();
  for (const acc of state.accounts.values()) if (acc.role === "THERAPIST") acc.role = "PARENT";
  const result = await runController(...opts("converge", api, { env }));
  const roles = pcOf(result, "roles.exact");
  assert.equal(roles.status, "fail");
  assert.match(roles.detail, /role mismatch: therapist\.primary expected THERAPIST, signed in as PARENT/);
  assert.equal(result.manifest.readiness.status, "not-ready");
});

test("a lease-store failure during acquisition is a recorded refusal, never an escaped throw: manifest + audit still produced", async () => {
  const { api, env } = await convergedFixture();
  const inner = new InMemoryLeaseStore();
  const broken = {
    read: async (resource) => {
      if (resource === "parent.roster") throw new Error("rate-limit-budget-exhausted: POST /api/bff/family/api/__test__/fixture-lease — …");
      return inner.read(resource);
    },
    compareAndSet: (...a) => inner.compareAndSet(...a),
  };
  const result = await runController(...opts("converge", api, { env, leaseStore: broken, lane: "seed" }));
  const roster = result.manifest.lease.mutable.find((l) => l.resource === "parent.roster");
  assert.equal(roster.status, "refused");
  assert.match(roster.detail, /^store-error: rate-limit-budget-exhausted/);
  assert.equal(pcOf(result, "lease.exclusive").status, "fail");
  assert.match(pcOf(result, "lease.exclusive").detail, /lease-store-error: parent\.roster/);
  // A partial acquisition is handed straight back: nothing this run took is left held.
  assert.ok(result.manifest.lease.mutable.every((l) => l.status !== "held"), JSON.stringify(result.manifest.lease.mutable));
  assert.equal(result.manifest.readiness.status, "not-ready");
  assert.ok(result.manifest.readiness.failedPostconditions.includes("lease.exclusive"));
  assert.equal(result.audit.outcome, "failed");
});

test("a lease-store failure during cleanup is a failed, observable release — not 'held by another lane', not an escaped throw", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const lane = { env, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES };
  await runController(...opts("preflight", api, { ...lane, leaseStore }));
  const failingCas = {
    read: (r) => leaseStore.read(r),
    readMany: (rs) => Promise.all(rs.map((r) => leaseStore.read(r))),
    compareAndSet: async () => { throw new Error("rate-limit-budget-exhausted: POST /api/bff/family/api/__test__/fixture-lease — …"); },
  };
  const cleaned = await runController(...opts("cleanup", api, { ...lane, leaseStore: failingCas }));
  const released = pcOf(cleaned, "lease.released");
  assert.equal(released.status, "fail");
  const held = cleaned.leases.filter((l) => l.status === "held");
  assert.ok(held.length > 0);
  for (const l of held) assert.match(l.detail, /^RELEASE FAILED \(store-error: rate-limit-budget-exhausted/);
  assert.ok(cleaned.leases.every((l) => !/left alone: held by/.test(l.detail)));
  // Next-run recovery: the lease still stands in the real store, owned by this lane,
  // and a working cleanup releases it.
  const recovered = await runController(...opts("cleanup", api, { ...lane, leaseStore }));
  assert.equal(pcOf(recovered, "lease.released").status, "pass");
});

test("retry diagnostics carry the section the core is converging (api.diagnostics.setAlias)", async () => {
  const t = fakeTransport([limiter429("2"), json200([{ id: "alpha-1", name: "E2E Alpha" }])]);
  const api = buildLiveApi(BASE, {}, t.transport);
  assert.equal(typeof api.diagnostics?.setAlias, "function", "the live API exposes the hook the core calls");
  api.diagnostics.setAlias("therapist.primary");
  await api.family.therapistCaseload(THERAPIST_SESSION);
  assert.match(t.logs[0], / alias=therapist\.primary /);
  api.diagnostics.setAlias(null);
  const t2 = fakeTransport([limiter429("2"), json200([])]);
  await buildLiveApi(BASE, {}, t2.transport).family.therapistCaseload(THERAPIST_SESSION);
  assert.doesNotMatch(t2.logs[0], / alias=/, "no section, no alias field");
});

test("the core announces each section it converges to the diagnostics hook", async () => {
  const { api, env } = await convergedFixture();
  const seen = [];
  api.diagnostics = { setAlias: (a) => seen.push(a) };
  await runController(...opts("converge", api, { env }));
  for (const section of ["parent.primary", "learner.pin", "content-aliases", "caregiver.primary", "therapist.primary", "teacher.primary", "postconditions"]) {
    assert.ok(seen.includes(section), `${section} announced (saw ${seen.join(", ")})`);
  }
});

test("cancellation ends a lease WAIT at once (never sleeps it out, never takes the lease afterwards)", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  // Another live lane holds the roster lease: the preflight below must wait.
  await runController(...opts("preflight", api, { env, leaseStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES, leaseResources: ["parent.roster"] }));
  const ac = new AbortController();
  setTimeout(() => ac.abort(new Error("SIGINT received")), 50);
  const [o, d] = opts("preflight", api, { env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES, leaseResources: ["parent.roster"], leaseWaitSeconds: 900 });
  const started = Date.now();
  const result = await runController(o, { ...d, signal: ac.signal });
  assert.ok(Date.now() - started < 10_000, `returned after ${Date.now() - started} ms, not after the 15 s poll or the 900 s wait`);
  const roster = result.manifest.lease.mutable.find((l) => l.resource === "parent.roster");
  assert.equal(roster.status, "refused");
  assert.match(roster.detail, /cancelled while waiting/);
  assert.equal(pcOf(result, "lease.exclusive").status, "fail");
  assert.ok((await leaseStore.read("parent.roster")).record.owner.endsWith("#ios-shard1"), "the cancelled lane never took it");
});

test("an already-cancelled run acquires no lease at all", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const ac = new AbortController();
  ac.abort(new Error("SIGTERM received"));
  const [o, d] = opts("preflight", api, { env, leaseStore, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES });
  const result = await runController(o, { ...d, signal: ac.signal });
  assert.equal(pcOf(result, "lease.exclusive").status, "fail");
  assert.match(pcOf(result, "lease.exclusive").detail, /lease-cancelled/);
  assert.ok(result.manifest.lease.mutable.every((l) => l.status !== "held"));
});

for (const verb of ["converge", "preflight"]) {
  test(`${verb} releases a partial lease pass when cancelled after the first acquisition`, async () => {
    const leaseStore = new InMemoryLeaseStore();
    const { api, env } = await convergedFixture();
    const ac = new AbortController();
    const acquiredResources = [];
    const cancellingLeaseStore = {
      read: (resource) => leaseStore.read(resource),
      compareAndSet: async (resource, version, record) => {
        const acquired = await leaseStore.compareAndSet(resource, version, record);
        if (acquired && record) {
          acquiredResources.push(resource);
          if (acquiredResources.length === 1) ac.abort(new Error("SIGINT received"));
        }
        return acquired;
      },
    };
    const resources = ["learner.alpha.progress", "parent.billing"];
    const [o, d] = opts(verb, api, {
      env,
      leaseStore: cancellingLeaseStore,
      only: ["parent.primary"],
      leaseResources: resources,
    });

    const result = await runController(o, { ...d, signal: ac.signal });

    assert.deepEqual(acquiredResources, ["learner.alpha.progress"], "the abort occurs after exactly one lease was acquired");
    assert.equal(pcOf(result, "lease.exclusive").status, "fail");
    assert.match(pcOf(result, "lease.exclusive").detail, /lease-cancelled/);
    assert.equal(result.manifest.lease.leaseOwner, "artpromedia/aivo_learning/424242/1#shared");
    for (const resource of resources) {
      assert.equal((await leaseStore.read(resource)).record, null, `${resource} is not left held by the cancelled owner`);
    }
  });
}

test("cleanup WITHHOLDS the locale lease when its record cannot be read (the account was not verified canonical)", async () => {
  const leaseStore = new InMemoryLeaseStore();
  const { api, env } = await convergedFixture();
  const lane = { env, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES, leaseResources: ["parent.language-preferences"] };
  await runController(...opts("preflight", api, { ...lane, leaseStore }));
  let failOnce = true;
  const flaky = {
    compareAndSet: (...a) => leaseStore.compareAndSet(...a),
    readMany: (rs) => Promise.all(rs.map((r) => leaseStore.read(r))),
    async read(resource) {
      if (resource === "parent.language-preferences" && failOnce) {
        failOnce = false;
        throw new Error("rate-limit-budget-exhausted: POST …/fixture-lease");
      }
      return leaseStore.read(resource);
    },
  };
  const cleaned = await runController(...opts("cleanup", api, { ...lane, leaseStore: flaky }));
  const locale = cleaned.leases.find((l) => l.resource === "parent.language-preferences" && l.mode === "exclusive");
  assert.equal(locale.status, "held");
  assert.match(locale.detail, /^RELEASE WITHHELD/);
  assert.equal(pcOf(cleaned, "lease.released").status, "fail");
  assert.equal(pcOf(cleaned, "parent.uiLocale.restored-on-release").status, "fail");
  assert.ok((await leaseStore.read("parent.language-preferences")).record.owner.endsWith("#android-shard1"), "the lease still stands");
  // The next cleanup, with a working store, heals and releases it.
  const recovered = await runController(...opts("cleanup", api, { ...lane, leaseStore }));
  assert.equal(pcOf(recovered, "lease.released").status, "pass");
});

test("duplicate-grant repair calls the REAL revoke route; only the route's own 'gone' answers count as done", async () => {
  // Adversarial review: the controller sent DELETE /api/access/grants/:id, a
  // route family-svc does not have — Fastify's route-level 404 read as "already
  // revoked", so duplicates were counted repaired and never revoked.
  const grantId = "5e4b6fd1-b51d-4462-b2c3-ac5f97964142";
  const cases = [
    [json200({ status: "REVOKED" }), null],
    [json200({ error: "Grant not found" }, 404), null],
    [json200({ error: "Cannot revoke a grant in state REVOKED" }, 409), null],
    [json200({ message: "Route POST:/x not found", error: "Not Found", statusCode: 404 }, 404), /grant revoke failed: HTTP 404 Not Found/],
    [json200({ error: "Only the issuing parent may change status" }, 403), /grant revoke failed: HTTP 403/],
  ];
  for (const [response, failure] of cases) {
    const t = fakeTransport([response]);
    const api = buildLiveApi(BASE, {}, t.transport);
    const call = api.grants.revoke(PARENT_SESSION, grantId);
    if (failure) await assert.rejects(call, failure);
    else await call;
    assert.equal(t.sent[0].method, "POST");
    assert.ok(t.sent[0].url.endsWith(`/api/bff/family/api/access/grants/${grantId}/revoke`), t.sent[0].url);
  }
});

test("the invitation listing asks family-svc for one grant's invitation with ?grantId=, and for the listing without it", async () => {
  const learnerId = "0f0c5a8e-6a43-4c55-9d3b-2b4f5c1d7e90";
  const grantId = "5e4b6fd1-b51d-4462-b2c3-ac5f97964142";
  const t = fakeTransport([json200({ invitations: [{ id: "inv-1", grantId }] }), json200({ invitations: [] })]);
  const api = buildLiveApi(BASE, {}, t.transport);
  assert.deepEqual((await api.invites.list(PARENT_SESSION, learnerId, { grantId })).map((i) => i.id), ["inv-1"]);
  await api.invites.list(PARENT_SESSION, learnerId);
  assert.equal(t.sent[0].method, "GET");
  assert.ok(t.sent[0].url.endsWith(`/api/bff/family/api/access/learner/${learnerId}/invitations?grantId=${grantId}`), t.sent[0].url);
  assert.ok(t.sent[1].url.endsWith(`/api/bff/family/api/access/learner/${learnerId}/invitations`), t.sent[1].url);
});

// ─────────────────────────────────────────────────────────────────────────────
// Collaboration-lease hygiene + deterministic inbox depth
// (Deploy — Staging journey evidence follow-up)
// ─────────────────────────────────────────────────────────────────────────────

test("collaboration isolation: one Pro seat supports repeated acceptance without changing alpha's persistent caregiver", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true, enforceCaregiverSeats: true } });
  const first = await runController(...opts("provision", api));
  assert.deepEqual(first.blockingFailures, []);
  const alphaId = entryOf(first.manifest, "learner.alpha").resolvedIds.learnerId;
  const collaborationId = entryOf(first.manifest, "learner.collaboration").resolvedIds.learnerId;
  assert.notEqual(collaborationId, alphaId);
  const primary = state.grants.find((g) => g.learnerId === alphaId && g.status === "ACCEPTED");
  assert.ok(primary, "alpha's persistent caregiver uses its Pro seat");
  const primaryBefore = structuredClone(primary);
  const parent = await api.family.login(PARENT_EMAIL, PARENT_PW);
  await assert.rejects(api.family.createCaregiverInvite(parent, alphaId, COLLAB_EMAIL), /policy.denied_seat_limit/);
  const invitee = await api.family.tokenSession(COLLAB_EMAIL, state.accounts.get(COLLAB_EMAIL).password);
  const firstLease = entryOf(first.manifest, "invite.collaboration_existing_account");
  assert.equal(firstLease.resolvedIds.learnerId, collaborationId);
  await api.family.acceptAccessInvitation(invitee, firstLease.resolvedIds.invitationId, first.leasedSecrets.MAESTRO_COLLAB_INVITE_TOKEN);

  const creates = calls.createLearner.length;
  const assignments = calls.proEntitlement.length;
  const renewed = await runController(...opts("renew", api, { only: ["invite.collaboration_existing_account"] }));
  assert.deepEqual(renewed.blockingFailures, []);
  const nextLease = entryOf(renewed.manifest, "invite.collaboration_existing_account");
  assert.equal(nextLease.resolvedIds.learnerId, collaborationId);
  assert.notEqual(nextLease.resolvedIds.invitationId, firstLease.resolvedIds.invitationId);
  await api.family.acceptAccessInvitation(invitee, nextLease.resolvedIds.invitationId, renewed.leasedSecrets.MAESTRO_COLLAB_INVITE_TOKEN);
  assert.equal(state.grants.filter((g) => g.learnerId === collaborationId && g.status === "ACCEPTED").length, 1);
  await runController(...opts("cleanup", api, { only: ["invite.collaboration_existing_account"] }));
  assert.equal(state.grants.filter((g) => g.learnerId === collaborationId && g.status === "ACCEPTED").length, 0);
  assert.deepEqual(primary, primaryBefore, "neither alpha's holder nor its permissions/status changed");
  assert.equal(state.planCanonicalByLearner.get(alphaId), "pro");
  assert.equal(state.planCanonicalByLearner.get(collaborationId), "pro");
  assert.equal(calls.createLearner.length, creates, "renew/cleanup never create durable learners");
  assert.equal(calls.proEntitlement.length, assignments, "renew/cleanup never rewrite plans");
});

test("collaboration isolation: failed pending-invite cancellation refuses to mint another reservation", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true, enforceCaregiverSeats: true } });
  const first = await runController(...opts("provision", api));
  const lease = entryOf(first.manifest, "invite.collaboration_existing_account");
  const creates = calls.createCollab.length;
  api.invites.remove = async () => { throw new Error("invitation revoke failed: HTTP 503"); };
  const renewed = await runController(...opts("renew", api, { only: ["invite.collaboration_existing_account"] }));
  assert.equal(entryOf(renewed.manifest, lease.alias).verification.status, "failed");
  assert.match(entryOf(renewed.manifest, lease.alias).verification.detail, /invitation revoke failed: HTTP 503/);
  assert.equal(calls.createCollab.length, creates);
  assert.equal(state.invites.find((i) => i.id === lease.resolvedIds.invitationId).status, "PENDING");
  assert.equal(renewed.leasedSecrets.MAESTRO_COLLAB_INVITE_TOKEN, undefined);
});

test("collaboration isolation: renew fails closed on entitlement drift without using alpha or changing a plan", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true, enforceCaregiverSeats: true } });
  const first = await runController(...opts("provision", api));
  const collaborationId = entryOf(first.manifest, "learner.collaboration").resolvedIds.learnerId;
  state.planCanonicalByLearner.delete(collaborationId);
  const creates = calls.createCollab.length;
  const assignments = calls.proEntitlement.length;
  const renewed = await runController(...opts("renew", api, { only: ["invite.collaboration_existing_account"] }));
  assert.match(entryOf(renewed.manifest, "invite.collaboration_existing_account").verification.detail, /requires an active Pro entitlement/);
  assert.equal(calls.createCollab.length, creates);
  assert.equal(calls.proEntitlement.length, assignments);
  assert.equal(renewed.leasedSecrets.MAESTRO_COLLAB_INVITE_TOKEN, undefined);
});

const staleLease = (suffix, recipientEmail = COLLAB_EMAIL) => ({
  invite: {
    id: `inv-${suffix}`,
    publicRef: `ref-${suffix}`,
    status: "ACCEPTED", // an earlier lease was accepted by its recipient
    relationship: "caregiver",
    recipientEmail,
    grantId: `grant-${suffix}`,
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  },
  grant: { id: `grant-${suffix}`, relationship: "caregiver", permissions: [], status: "ACCEPTED", userId: `user-${suffix}` },
});

test("lease hygiene: renew revokes the caregiver grant an earlier lease's acceptance left — and only that grant", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  // Drift after provisioning: an earlier lease to the collaboration address
  // was accepted (its grant is still ACCEPTED, which would make the next
  // acceptance a 409 duplicate grant), and a DIFFERENT holder's accepted
  // invitation + grant exists on the same learner.
  const mine = staleLease("earlier-lease");
  const other = staleLease("other-holder", "someone-else@example.com");
  state.invites.push(mine.invite, other.invite);
  state.grants.push(mine.grant, other.grant);
  calls.revokeGrant.length = 0;
  calls.createCollab.length = 0;

  const result = await runController(...opts("renew", api));

  assert.deepEqual(calls.revokeGrant, ["grant-earlier-lease"], "exactly the earlier lease's grant is revoked");
  assert.equal(state.grants.find((g) => g.id === "grant-earlier-lease").status, "REVOKED", "live semantics: the row stays, status REVOKED");
  assert.equal(state.grants.find((g) => g.id === "grant-other-holder").status, "ACCEPTED", "another address's grant is untouched");
  assert.equal(calls.createCollab.length, 1, "a fresh lease is still minted");
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "verified");
  assert.equal(entry.action, "renewed");
  assert.match(entry.verification.detail, /1 caregiver grant\(s\) left by earlier leases released/);
});

test("lease hygiene: the grant an earlier lease left is released even when its invitation is older than the bounded listing", async () => {
  // PR 538 review: family-svc lists a learner's invitations open-first, then
  // newest-first, up to 100 rows. Every lease adds rows, so the accepted
  // invitation behind a still-active grant can fall outside that window; the
  // next acceptance would then answer 409 policy.denied_duplicate_grant.
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const first = await runController(...opts("provision", api));
  const collaborationId = entryOf(first.manifest, "learner.collaboration").resolvedIds.learnerId;
  const mine = staleLease("outside-window");
  state.invites.unshift(mine.invite); // the oldest row on the learner
  state.grants.push(mine.grant);
  for (let i = 0; i < 120; i++) {
    state.invites.push({ id: `inv-ended-${i}`, publicRef: `ref-ended-${i}`, status: "CANCELLED", relationship: "caregiver", recipientEmail: COLLAB_EMAIL });
  }
  state.inviteListLimit = 100;
  const bounded = await api.invites.list(null, collaborationId);
  assert.ok(!bounded.some((i) => i.id === mine.invite.id), "precondition: the invitation is outside the bounded listing");
  calls.revokeGrant.length = 0;
  calls.listInvites.length = 0;

  const result = await runController(...opts("renew", api));

  assert.deepEqual(calls.revokeGrant, ["grant-outside-window"], "the earlier lease's grant is revoked");
  assert.ok(
    calls.listInvites.some((c) => c.grantId === "grant-outside-window"),
    "the producing invitation is read exactly, by the grant it produced",
  );
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "verified");
  assert.match(entry.verification.detail, /1 caregiver grant\(s\) left by earlier leases released/);
});

test("lease hygiene: provision cleans the holder even when it REUSES a pending lease, and re-runs are no-ops against the REVOKED row", async () => {
  const mine = staleLease("before-provision");
  const pendingLease = {
    id: "inv-pending-reusable",
    publicRef: "ref-pending",
    status: "PENDING",
    relationship: "caregiver",
    recipientEmail: COLLAB_EMAIL,
    rawToken: "tok-pending-reusable",
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  };
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true }, seed: { invites: [pendingLease, mine.invite], state: { grants: [mine.grant] } } });

  const result = await runController(...opts("provision", api));

  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.action, "reused", "the in-TTL pending lease is reused, not re-minted");
  assert.equal(calls.createCollab.filter((c) => c.email === COLLAB_EMAIL).length, 0);
  assert.deepEqual(calls.revokeGrant, ["grant-before-provision"], "…but the earlier lease's grant is still released");
  assert.equal(state.grants.find((g) => g.id === "grant-before-provision").status, "REVOKED");
  assert.equal(entry.verification.status, "verified");
  assert.match(entry.verification.detail, /1 caregiver grant\(s\) left by earlier leases released/);

  // Second provision: the REVOKED row is still listed (live semantics) and
  // must be skipped by the active predicate — a second revoke would throw 409.
  calls.revokeGrant.length = 0;
  const again = await runController(...opts("provision", api));
  assert.deepEqual(calls.revokeGrant, [], "hygiene is idempotent against a still-listed REVOKED row");
  assert.equal(entryOf(again.manifest, "invite.collaboration_existing_account").verification.status, "verified");
});

test("lease hygiene: a grant that cannot be released fails the lease-offering verb loudly and leaves the previous pending lease intact", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  const pendingBefore = state.invites.filter((i) => i.status === "PENDING" && i.recipientEmail === COLLAB_EMAIL);
  assert.equal(pendingBefore.length, 1);
  // Drift: an earlier lease's grant the parent's revoke route refuses (e.g. a
  // co-guardian issued it → 403 "Only the issuing parent may change status").
  const locked = staleLease("locked");
  locked.grant.revokeError = "403 Only the issuing parent may change status";
  state.invites.push(locked.invite);
  state.grants.push(locked.grant);
  calls.removeInvite.length = 0;
  calls.createCollab.length = 0;

  const result = await runController(...opts("renew", api));

  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /could not be released \(grant-locked\)/);
  assert.match(entry.verification.detail, /409 policy\.denied_duplicate_grant/);
  assert.deepEqual(calls.removeInvite, [], "hygiene runs BEFORE the pending lease is cancelled");
  assert.equal(calls.createCollab.length, 0, "nothing is minted on top of a blocked holder");
  assert.equal(state.invites.filter((i) => i.status === "PENDING" && i.recipientEmail === COLLAB_EMAIL).length, 1, "the previous lease is intact");

  // cleanup REPORTS the same failure instead of blocking the release.
  const cleanup = await runController(...opts("cleanup", api, { only: ["invite.collaboration_existing_account"] }));
  const released = entryOf(cleanup.manifest, "invite.collaboration_existing_account");
  assert.equal(released.verification.status, "verified");
  assert.match(released.verification.detail, /1 could NOT be released \(grant-locked\)/);
});

test("lease hygiene: a collaboration address that aliases another fixture identity fails the alias and revokes nothing", async () => {
  const mine = staleLease("aliased", derive(PARENT_EMAIL, "e2e-caregiver"));
  const { api, calls } = makeFakeApi({ seed: { invites: [mine.invite], state: { grants: [mine.grant] } } });
  const env = plantedEnv({ E2E_STAGING_COLLAB_EMAIL: derive(PARENT_EMAIL, "e2e-caregiver") });
  const result = await runController(...opts("provision", api, { env }));
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /aliases another fixture identity/);
  assert.deepEqual(calls.revokeGrant, []);
  assert.equal(calls.createCollab.length, 0);
});

test("lease hygiene: blank collaboration credentials fall back to parent-derived values", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({
    E2E_STAGING_COLLAB_EMAIL: "",
    E2E_STAGING_COLLAB_PASSWORD: " \t ",
  });

  await runController(...opts("provision", api, { env }));

  assert.equal(calls.createCollab[0]?.email, COLLAB_EMAIL);
  assert.notEqual(calls.createCollab[0]?.email, "");
  assert.equal(state.accounts.get(COLLAB_EMAIL)?.password, `${PARENT_PW}Cb7!`);
});

test("lease hygiene: a mixed-case configured address still matches family-svc's lowercased recipientEmail", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  const mine = staleLease("mixed-case");
  state.invites.push(mine.invite); // recipientEmail stored lowercased, as family-svc does
  state.grants.push(mine.grant);
  calls.revokeGrant.length = 0;
  const env = plantedEnv({ E2E_STAGING_COLLAB_EMAIL: ` ${COLLAB_EMAIL.toUpperCase()} ` });
  await runController(...opts("renew", api, { env }));
  assert.deepEqual(calls.revokeGrant, ["grant-mixed-case"], "address comparison is case- and whitespace-insensitive");
});

test("lease hygiene: cleanup releases the grant this lease's acceptance produced", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  await runController(...opts("provision", api));
  const pending = state.invites.find((i) => i.status === "PENDING" && i.recipientEmail === COLLAB_EMAIL);
  assert.ok(pending, "provision left a pending lease");
  // The journey accepted it (as the invitee) — the fake mirrors the live
  // acceptance: invitation ACCEPTED, grant row created, grantId recorded.
  pending.status = "ACCEPTED";
  pending.grantId = "grant-this-lease";
  state.grants.push({ id: "grant-this-lease", relationship: "caregiver", permissions: [], status: "ACCEPTED", userId: "user-collab" });
  calls.revokeGrant.length = 0;

  const result = await runController(...opts("cleanup", api, { only: ["invite.collaboration_existing_account"] }));

  assert.deepEqual(calls.revokeGrant, ["grant-this-lease"], "the lease's own grant is released on cleanup");
  assert.equal(state.grants.find((g) => g.id === "grant-this-lease").status, "REVOKED", "live semantics: revoked, still listed");
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "verified");
  assert.match(entry.verification.detail, /lease released.*1 caregiver grant\(s\) this lease produced released/);
});

test("lease hygiene: read-only verbs (verify, preflight, reset) never revoke, even with drift present", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("provision", api, { env }));
  // Drift seeded AFTER provisioning, so each read-only verb genuinely has
  // something it could revoke — and must not.
  const mine = staleLease("verify-untouched");
  state.invites.push(mine.invite);
  state.grants.push(mine.grant);
  for (const verb of ["verify", "preflight", "reset"]) {
    calls.revokeGrant.length = 0;
    await runController(...opts(verb, api, { env }));
    assert.deepEqual(calls.revokeGrant, [], `${verb} must not revoke`);
    assert.equal(state.grants.find((g) => g.id === "grant-verify-untouched").status, "ACCEPTED", `${verb} leaves the grant as it found it`);
  }
});

test("caregiver.primary is HOLDER-bound: a coexisting collaboration-holder grant that sorts first is never claimed, revoked as a duplicate, or restricted", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const own = state.grants.filter((g) => g.relationship === "caregiver" && g.status === "ACCEPTED");
  assert.equal(own.length, 1);
  const ownId = own[0].id;
  const withheldKey = entryOf(first.manifest, "caregiver.restricted").resolvedIds.withheldKey;
  assert.ok(withheldKey, "converge recorded the withheld permission key");
  // The collaboration lease's recipient accepted an earlier lease: a second
  // ACCEPTED caregiver grant on learner.alpha for a DIFFERENT holder, with an
  // id that sorts BEFORE the caregiver's own — the survivor a holder-agnostic
  // pick would keep, revoking the caregiver's real grant as "the duplicate"
  // and PATCHing the restriction onto the wrong holder.
  const collabPermissions = ["caregiver.dashboard.view", withheldKey];
  const collab = { id: "0000-collab-holder", learnerId: own[0].learnerId, relationship: "caregiver", permissions: [...collabPermissions], status: "ACCEPTED", userId: "user-collab-holder" };
  assert.ok(collab.id < ownId, "the coexisting grant sorts first");
  state.grants.push(collab);
  state.invites.push({
    id: "inv-collab-holder",
    learnerId: own[0].learnerId,
    publicRef: "ref-collab-holder",
    status: "ACCEPTED",
    relationship: "caregiver",
    recipientEmail: COLLAB_EMAIL,
    grantId: collab.id,
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  });

  // preflight (a lane's exclusive lease is what lets it repair) and reset (the
  // serialized seeding lane) are the two NON-mutating verbs that still repair
  // duplicates and/or the restriction — the ones a holder-agnostic pick hurt,
  // because seedAccount never runs on them to hand over the holder id.
  const lanes = {
    preflight: { env, leaseStore: new InMemoryLeaseStore(), lane: "web-shard1" },
    reset: { env },
  };
  for (const verb of ["preflight", "reset"]) {
    // Re-grant the withheld section on the caregiver's OWN grant so the
    // restriction has work to do — a wrong target would be visible.
    own[0].permissions = [...new Set([...own[0].permissions, withheldKey])];
    calls.revokeGrant.length = 0;
    calls.patchPermissions.length = 0;

    const result = await runController(...opts(verb, api, lanes[verb]));

    assert.deepEqual(calls.revokeGrant, [], `${verb}: the coexisting holder's grant is not a duplicate of the caregiver's`);
    assert.equal(entryOf(result.manifest, "caregiver.primary").resolvedIds.grantId, ownId, `${verb}: caregiver.primary resolves its holder's own grant`);
    assert.equal(entryOf(result.manifest, "caregiver.restricted").resolvedIds.grantId, ownId, `${verb}: the restriction targets the holder's own grant`);
    assert.equal(pcOf(result, "lease.exclusive").status, "pass", `${verb}: holds the mutation lease, so the restriction may be repaired`);
    assert.deepEqual(
      calls.patchPermissions.map((p) => p.grantId),
      [ownId],
      `${verb}: exactly one restriction PATCH, on the caregiver's own grant`,
    );
    assert.ok(!own[0].permissions.includes(withheldKey), `${verb}: the caregiver's own grant is restricted`);
    assert.deepEqual(collab.permissions, collabPermissions, `${verb}: the coexisting grant's permissions are untouched`);
    assert.equal(collab.status, "ACCEPTED", `${verb}: the coexisting grant stays ACCEPTED`);
    assert.equal(result.manifest.grants.actualCount, 1, `${verb}: grant accounting counts the holder's grants only`);
    assert.equal(pcOf(result, "grants.exact").status, "pass", `${verb}: grants.exact`);
  }

  // New leases use the dedicated learner; even legacy collaboration grants
  // on alpha are outside its cleanup scope.
  calls.revokeGrant.length = 0;
  const converged = await runController(...opts("converge", api, { env }));
  assert.deepEqual(calls.revokeGrant, [], "the dedicated lease never revokes an alpha grant");
  assert.equal(converged.manifest.grants.duplicatesRepaired, 0, "never treated as a caregiver.primary duplicate");
  assert.equal(state.grants.find((g) => g.id === ownId).status, "ACCEPTED", "the caregiver's own grant survives");
  assert.equal(collab.status, "ACCEPTED");
  assert.equal(pcOf(converged, "grants.exact").status, "pass");
});

test("caregiver.primary holder binding falls back to the ACCEPTED invitation, and fails CLOSED when neither key resolves", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const own = state.grants.find((g) => g.relationship === "caregiver" && g.status === "ACCEPTED");
  const caregiverEmail = derive(PARENT_EMAIL, "e2e-caregiver");
  // Another holder's ACCEPTED caregiver grant, sorting first (see above).
  state.grants.push({ id: "0000-other-holder", relationship: "caregiver", permissions: ["caregiver.dashboard.view"], status: "ACCEPTED", userId: "user-other-holder" });
  // Non-mutating verbs learn the holder id from the caregiver's own session;
  // model that read failing (a 5xx) while the sign-in itself succeeds.
  const realTokenSession = api.family.tokenSession.bind(api.family);
  api.family.tokenSession = async (email, password) => {
    if (email === caregiverEmail) throw new Error("native token sign-in failed: HTTP 503");
    return realTokenSession(email, password);
  };

  // A leased preflight: the verb that WOULD repair duplicates and the
  // restriction, so "nothing touched" below is a real refusal, not a lease gate.
  const lane = { env, leaseStore: new InMemoryLeaseStore(), lane: "web-shard1" };

  // 1. Secondary key: the caregiver's own ACCEPTED invitation binds the grant.
  calls.revokeGrant.length = 0;
  calls.patchPermissions.length = 0;
  const viaInvitation = await runController(...opts("preflight", api, lane));
  assert.equal(pcOf(viaInvitation, "lease.exclusive").status, "pass");
  assert.equal(entryOf(viaInvitation.manifest, "caregiver.primary").verification.status, "verified");
  assert.equal(entryOf(viaInvitation.manifest, "caregiver.primary").resolvedIds.grantId, own.id, "bound through the ACCEPTED invitation's grantId");
  assert.deepEqual(calls.revokeGrant, []);
  assert.equal(viaInvitation.manifest.grants.actualCount, 1);
  assert.equal(pcOf(viaInvitation, "grants.exact").status, "pass");

  // 2. Neither key: no holder id and no invitation addressed to the caregiver.
  state.invites = state.invites.filter((i) => i.recipientEmail !== caregiverEmail);
  calls.revokeGrant.length = 0;
  calls.patchPermissions.length = 0;
  const unresolved = await runController(...opts("preflight", api, lane));
  const primary = entryOf(unresolved.manifest, "caregiver.primary");
  assert.equal(primary.verification.status, "failed");
  assert.match(primary.verification.detail, /caregiver holder unresolvable/);
  assert.equal(primary.resolvedIds.grantId, undefined, "no grant is claimed as the caregiver's");
  assert.match(entryOf(unresolved.manifest, "caregiver.restricted").verification.detail, /caregiver holder unresolvable|blocked by caregiver.primary/);
  assert.deepEqual(calls.revokeGrant, [], "nothing is revoked as a duplicate");
  assert.deepEqual(calls.patchPermissions, [], "nothing is restricted");
  const exact = pcOf(unresolved, "grants.exact");
  assert.equal(exact.status, "fail");
  assert.match(exact.detail, /caregiver holder unresolvable/);
  assert.ok(unresolved.blockingFailures.length > 0, "an unresolvable holder blocks the run instead of passing on another holder's grant");
});

test("caregiver.primary holder binding reads the grant's invitation by grantId, so an invitation older than the bounded listing still binds", async () => {
  // PR 538 review: family-svc lists a learner's invitations open-first, then
  // newest-first, up to 100 rows. Without a holder id the binding rests on the
  // caregiver's ACCEPTED invitation, which later rows can push out of that window.
  const { api, calls, state, env } = await convergedFixture();
  const own = state.grants.find((g) => g.relationship === "caregiver" && g.status === "ACCEPTED");
  const caregiverEmail = derive(PARENT_EMAIL, "e2e-caregiver");
  const realTokenSession = api.family.tokenSession.bind(api.family);
  api.family.tokenSession = async (email, password) => {
    if (email === caregiverEmail) throw new Error("native token sign-in failed: HTTP 503");
    return realTokenSession(email, password);
  };
  const producing = state.invites.find((i) => i.grantId === own.id);
  assert.ok(
    producing && producing.status === "ACCEPTED" && producing.recipientEmail.toLowerCase() === caregiverEmail.toLowerCase(),
    "precondition: the caregiver's ACCEPTED invitation produced the grant",
  );
  for (let i = 0; i < 120; i++) {
    state.invites.push({ id: `inv-alpha-ended-${i}`, publicRef: `ref-alpha-ended-${i}`, status: "CANCELLED", relationship: "caregiver", recipientEmail: COLLAB_EMAIL });
  }
  state.inviteListLimit = 100;
  const bounded = await api.invites.list(null, own.learnerId);
  assert.ok(!bounded.some((i) => i.id === producing.id), "precondition: the invitation is outside the bounded listing");
  calls.listInvites.length = 0;

  const lane = { env, leaseStore: new InMemoryLeaseStore(), lane: "web-shard1" };
  const result = await runController(...opts("preflight", api, lane));

  const primary = entryOf(result.manifest, "caregiver.primary");
  assert.equal(primary.verification.status, "verified");
  assert.equal(primary.resolvedIds.grantId, own.id, "bound through the grant's own invitation");
  assert.ok(calls.listInvites.some((c) => c.grantId === own.id), "the invitation is read exactly, by the grant it produced");
  assert.equal(pcOf(result, "grants.exact").status, "pass");
});

test("verify never calls fixture writes, including notification creation and depth top-up", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  await runController(...opts("provision", api, { env }));
  assert.equal(state.notifications.length, 12);
  // Shrink the inbox below the minimum so a regressed guard WOULD emit fillers.
  state.notifications.length = 3;
  calls.notification.length = 0;
  const writes = [];
  for (const name of Object.keys(api.fixtures)) {
    if (name === "previewInvite" || name === "lessonReserveDepth") continue; // the two fixture READS
    api.fixtures[name] = async () => {
      writes.push(name);
      throw new Error(`verify must not call ${name}`);
    };
  }
  const result = await runController(...opts("verify", api, { env }));
  assert.deepEqual(writes, [], "verify attempts no fixture writes, even if errors would be caught");
  assert.equal(calls.notification.length, 0);
  assert.equal(state.notifications.length, 3, "the existing inbox is unchanged");
  const entry = entryOf(result.manifest, "notification.destination_rows");
  assert.equal(entry.verification.status, "failed", "verify cannot claim newly minted notification evidence");
  assert.deepEqual(entry.resolvedIds, {});
  assert.match(entry.verification.detail, /verb=verify does not create them \(run provision or converge\)/);
});

test("notification creation requires ownership of the notification mutation resource", async () => {
  const { api, calls, state, env } = await convergedFixture();
  calls.notification.length = 0;
  const before = state.notifications.length;
  const result = await runController(...opts("converge", api, {
    env, leaseStore: new InMemoryLeaseStore(),
    only: ["parent.primary", "learner.alpha", "session.completed_alpha", "notification.destination_rows"],
    leaseResources: ["parent.roster"],
  }));
  const entry = entryOf(result.manifest, "notification.destination_rows");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /parent\.notifications\.read-state exclusive lease is required/);
  assert.equal(calls.notification.length, 0);
  assert.equal(state.notifications.length, before);
});

// ─────────────────────────────────────────────────────────────────────────────
// VERIFY IS READ-ONLY — fixture authority for the FULL contract. `verify` is
// the verb an operator runs to ask "is staging ready?"; the CLI documents it
// as "no mutations". The two tests above pin the notification alias; this one
// arms a tripwire on EVERY write the controller can make and runs a
// full-contract verify against converged AND deliberately drifted staging, so
// each repair branch is offered the exact drift it exists to fix.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The ControllerApi operations that only READ staging state. DENY BY DEFAULT:
 * the tripwire treats every operation that is not listed here as a write, so
 * an operation added to the API later is a write until someone classifies it.
 */
const CONTROLLER_READ_OPS = {
  // Session mints are authentication, not fixture state: verify must sign in
  // to read anything at all.
  family: [
    "login", "tokenSignIn", "tokenSession", "usersMe", "listLearners", "focusEntitlement", "baselineReadiness",
    "guardianConsentActive", "canonicalLearnerIds", "therapistCaseload", "teacherLearningContexts",
  ],
  team: ["members", "entitlements", "careMembers"],
  pin: ["configured"],
  invites: ["list"],
  notifications: ["list"],
  grants: ["list"],
  billing: ["planIds", "subjects"],
  resources: ["slugs"],
  language: ["read"],
  lessonShell: ["summaries", "parentSessions"],
  tutors: ["learnerGradeBand", "availability"],
  learning: ["adaptiveDomains"],
  // The teacher's own curriculum reads; uploadDocument (a new document + parse job) is a write.
  teacherCurriculum: ["versions", "version", "objectiveSource", "documents"],
  // openDraft is the wizard's own create-or-resume: once converge opened the
  // draft it only resumes it (200). It is the preflight postcondition
  // (learner.iep_canonical) every verb runs as the teacher.
  iep: ["authorableLearners", "openDraft"],
  // The REAL product preview route (GET /api/auth/invite/:token) — the only
  // member of the fixtures group that is not a /api/__test__ write.
  // lessonReserveDepth counts claimable and ready reserve rows (learning-svc answers counts only and writes nothing).
  fixtures: ["previewInvite", "lessonReserveDepth"],
  // The run's own best-effort audit record (POST /api/audit): it describes the
  // controller run and is not fixture state.
  audit: ["post"],
  diagnostics: ["setAlias"],
};

/**
 * Replace every operation that is not an allow-listed read with a tripwire
 * that RECORDS the call and throws. Recording (not just throwing) matters: the
 * controller catches per-alias errors, so a write attempt would otherwise
 * surface only as a failed alias — which verify reports anyway.
 */
function armWriteTripwire(api, { recordOnly = false } = {}) {
  const writes = [];
  for (const [group, ops] of Object.entries(api)) {
    if (!ops || typeof ops !== "object") continue;
    const reads = CONTROLLER_READ_OPS[group] ?? [];
    for (const op of Object.keys(ops)) {
      if (typeof ops[op] !== "function" || reads.includes(op)) continue;
      const original = ops[op].bind(ops);
      ops[op] = async (...args) => {
        writes.push(`${group}.${op}`);
        // recordOnly: the control run — the write goes through, so a mutating
        // verb can be shown to reach the very operations the tripwire guards.
        if (recordOnly) return original(...args);
        throw new Error(`write tripwire: ${group}.${op} must not be called by a read-only verb`);
      };
    }
  }
  return writes;
}

/** A lease store whose compare-and-set (the only lease WRITE) is a tripwire too. */
class WriteTripwireLeaseStore extends InMemoryLeaseStore {
  writes = [];
  async compareAndSet(resource) {
    this.writes.push(`lease.compareAndSet(${resource})`);
    throw new Error(`write tripwire: lease compare-and-set on ${resource} must not be called by a read-only verb`);
  }
}

/**
 * Every drift a mutating verb would repair, applied to an already-converged
 * staging — one scenario per group of repairs that can be offered together
 * (an absent learner blocks the aliases hanging off it, so a single "all
 * drifts" state would never reach the later branches).
 */
const VERIFY_DRIFT_SCENARIOS = {
  "converged staging": () => {},
  "every re-armable state drifted": ({ state, alphaId, betaId, setupId }) => {
    state.notifications.length = 3; // inbox below the scroll minimum (filler top-up)
    state.entryChecks.set(alphaId, { status: "completed", sessionId: `ec-drift-${alphaId}` }); // entry-check reset
    state.focusGranted.clear(); // focus-entitlement fixture
    state.selectedSubjectIds = ["science", "coding"]; // subject re-arm (PUT subjects)
    state.uiLocaleNative = "ar"; // language heal, both transports
    state.uiLocaleWeb = "ar";
    state.readiness.delete(alphaId); // learner-readiness fixture, both directions
    state.readiness.set(setupId, true);
    state.pinConfigured.clear(); // guardian PIN route (learner.pin + the baseline hand-off learner)
    state.lessonShellSessions = []; // completed lesson-shell session (prepare + complete)
    state.classrooms = []; // teacher classroom fixture
    for (const v of state.curriculumVersions) v.status = "PUBLISHED"; // the publish flow consumed the fixture draft (fresh upload)
    // The Beta teacher seat still held by the fixture invite (care-team revoke).
    state.careTeamMembers = [
      { id: "ct-drift-1", learnerId: betaId, role: "teacher", status: "accepted", email: "maestro-care-team-invite@example.test", source: "parent_invited" },
    ];
    // A stale E2E link on the therapist's caseload (caseload bound: learner-team remove).
    state.therapistLinks.push({
      id: "link-drift-stale", learnerId: betaId, email: THERAPIST_EMAIL,
      userId: state.accounts.get(THERAPIST_EMAIL).userId, status: "ACCEPTED",
    });
  },
  "roster, grants and parent evidence drifted": ({ state, alphaId, betaId }) => {
    const parent = state.accounts.get(PARENT_EMAIL);
    // learner.beta gone, an unexpected E2E-managed learner and a duplicate present (create + namespace repair).
    parent.learners = parent.learners.filter((l) => l.id !== betaId);
    parent.learners.push(
      { id: "00000000-0000-4000-8000-00000000d001", firstName: "Stray E2E", gradeBand: "g35", canonical: true },
      { id: "00000000-0000-4000-8000-00000000d002", firstName: "Alpha E2E", gradeBand: "g35", canonical: true },
    );
    // The baseline hand-off learner lost its parent evidence and consent (assessment PATCH/submit + consent grant).
    state.parentAssessmentSubmitted.clear();
    state.guardianConsent.clear();
    // The caregiver's withheld section granted again, plus a duplicate ACCEPTED grant (restrict + revoke).
    const grant = state.grants.find((g) => g.relationship === "caregiver" && g.learnerId === alphaId && g.status === "ACCEPTED");
    assert.ok(grant, "the converged staging has the caregiver grant this scenario drifts");
    grant.permissions = [...new Set([...grant.permissions, "caregiver.reports.view"])];
    state.grants.push({ ...grant, permissions: [...grant.permissions], id: "grant-drift-duplicate" });
    // The pending collaboration lease ran out (invite rotation).
    for (const invite of state.invites) if (invite.status === "PENDING") invite.expiresAt = new Date(0).toISOString();
  },
  "entitlements and relationships absent": ({ state }) => {
    // No plan anywhere (pro-entitlement fixtures, canonical + web-local, for alpha / beta / collaboration).
    state.planCanonical = null;
    state.planLocal = null;
    state.planCanonicalByLearner.clear();
    state.planLocalByLearner.clear();
    // No caregiver grant, no therapist link, no invitation (product invite + accept, learner-team invite, mint).
    state.grants = [];
    state.therapistLinks = [];
    state.invites = [];
    // The transient baseline hand-off learner and the foreign family's learner are gone (create learner).
    const parent = state.accounts.get(PARENT_EMAIL);
    parent.learners = parent.learners.filter((l) => !String(l.firstName).includes("baseline-handoff"));
    state.accounts.get(FOREIGN_EMAIL).learners = [];
  },
};

test("a full-contract verify performs ZERO writes — fixture routes, product routes and leases — against converged and drifted staging", async () => {
  for (const [scenario, drift] of Object.entries(VERIFY_DRIFT_SCENARIOS)) {
    const { api, state, env } = await convergedFixture();
    const learnerId = (name) => parentLearners(state).find((l) => l.firstName === name)?.id;
    drift({ state, alphaId: learnerId("Alpha E2E"), betaId: learnerId("Beta E2E"), setupId: learnerId("Setup E2E") });
    const before = structuredClone(state);
    const writes = armWriteTripwire(api);
    const leaseStore = new WriteTripwireLeaseStore();

    // No --only: the FULL contract, every alias selected.
    const result = await runController(...opts("verify", api, { env, leaseStore }));

    assert.deepEqual(writes, [], `${scenario}: verify attempted write(s) — each one is a fixture-authority violation`);
    assert.deepEqual(leaseStore.writes, [], `${scenario}: verify acquires and releases no lease`);
    assert.deepEqual(result.leases, [], `${scenario}: verify reports no lease it did not take`);
    assert.deepEqual(state, before, `${scenario}: staging state is exactly what it was before verify`);
    assert.equal(
      result.manifest.entries.filter((e) => e.action !== "reused").length,
      0,
      `${scenario}: verify claims no created / repaired / reset / renewed alias`,
    );
    // Every alias gets an EXPLICIT verdict — verified, or a named reason — never the generic gap.
    assert.deepEqual(result.manifest.entries.map((e) => e.alias).sort(), [...FIXTURE_ALIASES].sort(), `${scenario}: the full contract is reported`);
    for (const entry of result.manifest.entries) {
      assert.doesNotMatch(entry.verification.detail, /internal gap/, `${scenario}: ${entry.alias} has an explicit verdict`);
    }
  }
});

test("the write tripwire is live: the same drifted staging DOES draw fixture and product writes from converge", async () => {
  // Control for the test above — a tripwire that never fires proves nothing.
  const { api, state, env } = await convergedFixture();
  const learnerId = (name) => parentLearners(state).find((l) => l.firstName === name)?.id;
  VERIFY_DRIFT_SCENARIOS["every re-armable state drifted"]({
    state, alphaId: learnerId("Alpha E2E"), betaId: learnerId("Beta E2E"), setupId: learnerId("Setup E2E"),
  });
  const writes = armWriteTripwire(api, { recordOnly: true });
  await runController(...opts("converge", api, { env }));
  for (const expected of [
    "fixtures.inAppNotification", "fixtures.entryCheckReset", "fixtures.focusEntitlement", "fixtures.learnerReadiness",
    "fixtures.quizFixture", "fixtures.mintInvite", "fixtures.seedAccount", "fixtures.teacherClassroom", "fixtures.iepCaseManager",
    "billing.putSubjects", "language.set", "pin.set", "lessonShell.prepare", "team.revokeCareMember", "team.removeMember",
    "teacherCurriculum.uploadDocument",
  ]) {
    assert.ok(writes.includes(expected), `converge reaches ${expected} (recorded: ${[...new Set(writes)].join(", ")})`);
  }
});

test("the read allow-list names only operations the ControllerApi fake actually has (a stale entry would hide a renamed write)", () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  for (const [group, ops] of Object.entries(CONTROLLER_READ_OPS)) {
    if (group === "diagnostics") continue; // optional transport hook, absent from the fake
    for (const op of ops) assert.equal(typeof api[group]?.[op], "function", `${group}.${op} exists on the fake`);
  }
  // Every /api/__test__ operation the fixtures group exposes is a tripwired WRITE.
  const writes = armWriteTripwire(api);
  assert.deepEqual(writes, []);
  const tripwired = Object.keys(api.fixtures).filter((op) => !CONTROLLER_READ_OPS.fixtures.includes(op));
  assert.deepEqual(tripwired.sort(), [
    "baselineProfile", "brainState", "brainStateLocal", "entryCheckReset", "focusEntitlement", "homeworkAssignment",
    "iepCaseManager", "inAppNotification", "learnerReadiness", "lessonPinnedAlpha", "lessonSession", "mintInvite", "proEntitlement",
    "proEntitlementLocal", "quizFixture", "seedAccount", "teacherClassroom", "therapySession",
  ]);
});

// ─────────────────────────────────────────────────────────────────────────────
// O33 — A REFUSED LEASE WRITES NOTHING, AND EVERY WRITE NAMES ITS LEASE.
// The controller's contract (above mayMutateLeased): a run whose leases were
// refused continues read-only. A probe found a refused converge still
// registering accounts, setting PINs, converging six content routes, minting
// invites and seeding relationships. ALIAS_WRITE_LEASES now names the
// resource(s) every alias's writes need, and these tests prove the table is
// complete and every write site honours it.
// ─────────────────────────────────────────────────────────────────────────────

const ALL_LEASE_RESOURCES = parseRequiredState(REQUIRED_STATE).mutableLeases.resources;

/**
 * Arm the tripwire and attribute every write to the alias the controller was
 * converging when it made it (the diagnostics.setAlias hook the live
 * transport uses to tag its retry lines). Returns alias → Set(group.op).
 */
function armAttributedTripwire(api, { recordOnly = true } = {}) {
  let current = null;
  api.diagnostics = { setAlias: (alias) => { current = alias; } };
  const writes = armWriteTripwire(api, { recordOnly });
  const byAlias = new Map();
  const push = writes.push.bind(writes);
  writes.push = (op) => {
    const key = current ?? "(none)";
    if (!byAlias.has(key)) byAlias.set(key, new Set());
    byAlias.get(key).add(op);
    return push(op);
  };
  return { writes, byAlias };
}

/** Aliases (or sections) that wrote something without an ALIAS_WRITE_LEASES entry. */
function unmappedWriters(byAlias, table = ALIAS_WRITE_LEASES) {
  return [...byAlias.entries()]
    .filter(([alias, ops]) => ops.size > 0 && !(table[alias]?.length > 0))
    .map(([alias, ops]) => `${alias}: ${[...ops].sort().join(", ")}`);
}

/** Every staging state the write audit offers: drifted converged staging, and a fresh (empty) one. */
async function* writeAuditStates() {
  for (const [scenario, drift] of Object.entries(VERIFY_DRIFT_SCENARIOS)) {
    const fixture = await convergedFixture();
    const learnerId = (name) => parentLearners(fixture.state).find((l) => l.firstName === name)?.id;
    drift({ state: fixture.state, alphaId: learnerId("Alpha E2E"), betaId: learnerId("Beta E2E"), setupId: learnerId("Setup E2E") });
    yield { scenario, ...fixture };
  }
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  yield { scenario: "fresh staging", ...made, env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" }) };
}

test("O33: a converge (and a provision) whose leases are REFUSED makes ZERO writes — fixture routes and product routes — against converged, drifted and fresh staging", async () => {
  for (const verb of ["converge", "provision"]) {
    for await (const { scenario, api, state, env } of writeAuditStates()) {
      if (scenario === "fresh staging") continue; // no parent account yet: no tenant to lease (covered below)
      const leaseStore = new InMemoryLeaseStore();
      // Another lane holds every leasable resource.
      const holder = await runController(...opts("preflight", api, { env, leaseStore, lane: "holder", only: ["parent.primary"], leaseResources: ALL_LEASE_RESOURCES }));
      assert.equal(pcOf(holder, "lease.exclusive").status, "pass", `${scenario}: the holder lane holds every resource`);
      const before = structuredClone(state);
      const { writes, byAlias } = armAttributedTripwire(api, { recordOnly: false });

      const refused = await runController(...opts(verb, api, { env, leaseStore, lane: "refused", leaseWaitSeconds: 0 }));

      assert.equal(pcOf(refused, "lease.exclusive").status, "fail", `${scenario}: the ${verb} was refused`);
      assert.deepEqual(
        [...writes],
        [],
        `${verb} on ${scenario}: a refused run wrote ${[...byAlias.entries()].map(([a, o]) => `${a}: ${[...o].join(", ")}`).join("; ")}`,
      );
      assert.deepEqual(state, before, `${verb} on ${scenario}: staging is exactly what the refused run found`);
    }
  }
});

test("O33: ALIAS_WRITE_LEASES is complete — every alias that writes in any audited state has a lease resource, every resource is leasable, and required-state writes are listed", async () => {
  // The checker itself: a NEW alias that writes with no lease resource fails.
  assert.deepEqual(
    unmappedWriters(new Map([["learner.alpha", new Set(["fixtures.learnerReadiness"])], ["some.new_alias", new Set(["fixtures.newRoute"])]])),
    ["some.new_alias: fixtures.newRoute"],
  );
  assert.deepEqual(unmappedWriters(new Map([["learner.alpha", new Set(["x.y"])]]), { "learner.alpha": [] }), ["learner.alpha: x.y"]);

  for (const [alias, resources] of Object.entries(ALIAS_WRITE_LEASES)) {
    assert.ok(FIXTURE_ALIASES.includes(alias), `${alias} is a contract alias`);
    assert.ok(resources.length > 0, `${alias} names at least one resource`);
    for (const r of resources) assert.ok(ALL_LEASE_RESOURCES.includes(r), `${alias}: ${r} is a required-state mutableLeases resource`);
  }
  const declared = parseYamlSubset(REQUIRED_STATE).aliases;
  for (const [alias, spec] of Object.entries(declared)) {
    for (const r of spec?.writes ?? []) {
      assert.ok((ALIAS_WRITE_LEASES[alias] ?? []).includes(r), `required-state.yaml: ${alias} writes ${r}, so ALIAS_WRITE_LEASES lists it`);
    }
  }

  const seen = new Map();
  for (const verb of ["converge", "provision"]) {
    for await (const { scenario, api, env } of writeAuditStates()) {
      const { byAlias } = armAttributedTripwire(api);
      await runController(...opts(verb, api, { env, leaseStore: new InMemoryLeaseStore(), lane: `audit-${verb}` }));
      assert.deepEqual(unmappedWriters(byAlias), [], `${verb} on ${scenario}: every writing alias has a lease resource`);
      for (const [alias, ops] of byAlias) {
        if (!seen.has(alias)) seen.set(alias, new Set());
        for (const op of ops) seen.get(alias).add(op);
      }
    }
  }
  // The audit reaches the writes it exists to classify (a silent tripwire proves nothing).
  for (const alias of [
    "parent.primary", "learner.alpha", "learner.beta", "learner.pin", "learner.foreign", "quiz.assigned_unsubmitted", "homework.ready",
    "lesson_run.beta_not_started", "brain.approved", "baseline.completed", "learner.baseline_handoff", "session.completed_alpha",
    "notification.destination_rows", "invite.collaboration_existing_account", "invite.identity_new_account", "focus.entitlement",
    "billing.pro_upgrade_subject", "learner.alpha.entry_check", "care-team.beta.teacher-seat", "caregiver.primary", "caregiver.restricted",
    "therapist.primary", "teacher.primary", "classroom.teacher_primary", "curriculum.version_publishable",
  ]) {
    assert.ok(seen.get(alias)?.size > 0, `the audit observed a write by ${alias} (observed: ${[...seen.keys()].join(", ")})`);
  }
});

test("O33: every write site is gated — a converge that holds every resource EXCEPT an alias's own makes no write for that alias", async () => {
  // Group aliases by their resource set: withholding a set must silence every
  // alias whose resources it covers.
  const bySet = new Map();
  for (const [alias, resources] of Object.entries(ALIAS_WRITE_LEASES)) {
    const key = [...resources].sort().join("+");
    bySet.set(key, [...(bySet.get(key) ?? []), alias]);
  }
  const DRIFTED = ["every re-armable state drifted", "roster, grants and parent evidence drifted", "entitlements and relationships absent"];
  for (const [key, aliases] of bySet) {
    const withheld = key.split("+");
    for (const scenario of DRIFTED) {
      const { api, state, env } = await convergedFixture();
      const learnerId = (name) => parentLearners(state).find((l) => l.firstName === name)?.id;
      VERIFY_DRIFT_SCENARIOS[scenario]({ state, alphaId: learnerId("Alpha E2E"), betaId: learnerId("Beta E2E"), setupId: learnerId("Setup E2E") });
      const { byAlias } = armAttributedTripwire(api);
      const result = await runController(...opts("converge", api, {
        env, leaseStore: new InMemoryLeaseStore(), lane: "scoped", leaseResources: ALL_LEASE_RESOURCES.filter((r) => !withheld.includes(r)),
      }));
      assert.equal(pcOf(result, "lease.exclusive").status, "pass", `${scenario}: the scoped converge holds what it asked for`);
      for (const alias of aliases) {
        assert.deepEqual([...(byAlias.get(alias) ?? [])], [], `${scenario}: without [${withheld.join(", ")}], ${alias} must write nothing`);
      }
    }
  }
});

test("O33: the baseline-handoff PIN is written only under the learner.baseline_handoff.baseline lease, never on the verb alone", async () => {
  const { api, calls, state, env } = await convergedFixture();
  const handoff = parentLearners(state).find((l) => String(l.firstName).includes("baseline-handoff"));
  assert.ok(handoff, "the converged staging has the transient hand-off learner");
  const pinWritesFor = () => calls.pinSet.filter((c) => c.learnerId === handoff.id).length;
  const before = pinWritesFor();
  const only = ["parent.primary", "learner.baseline_handoff"];
  for (const verb of ["converge", "preflight"]) {
    const without = await runController(...opts(verb, api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: `no-baseline-${verb}`, only,
      leaseResources: ALL_LEASE_RESOURCES.filter((r) => r !== "learner.baseline_handoff.baseline"),
    }));
    assert.equal(pinWritesFor(), before, `verb=${verb}: no PIN write without the lease`);
    assert.ok(entryOf(without.manifest, "learner.baseline_handoff"), `verb=${verb} reports the alias`);
  }
  const held = await runController(...opts("converge", api, { env, leaseStore: new InMemoryLeaseStore(), lane: "baseline", only }));
  assert.equal(pinWritesFor(), before + 1, "the lease holder re-arms the PIN");
  assert.equal(entryOf(held.manifest, "learner.baseline_handoff").verification.status, "verified", entryOf(held.manifest, "learner.baseline_handoff").verification.detail);
});

test("O33: an existing parent account is signed into, never re-registered; only an account that cannot sign in is registered", async () => {
  const { api, calls, env } = await convergedFixture();
  const registersOf = (list) => list.filter((r) => r.email === PARENT_EMAIL).length;
  const before = registersOf(calls.register);
  await runController(...opts("converge", api, { env, only: ["parent.primary"] }));
  assert.equal(registersOf(calls.register), before, "a parent that signs in is not registered again");

  const fresh = makeFakeApi({ capabilities: { fixtures: true } });
  const result = await runController(...opts("provision", fresh.api, { env, only: ["parent.primary"] }));
  assert.equal(registersOf(fresh.calls.register), 1, "an absent parent is registered once");
  assert.equal(entryOf(result.manifest, "parent.primary").action, "created");
});

test("O33 under account entry v2: register answers 410 for every address, so existing collaboration, foreign and teacher accounts are signed into and never registered", async () => {
  const { api, calls, env } = await convergedFixture();
  const before = calls.register.length;
  // identity-svc under AIVO_AUTH_ENTRY_V2: a uniform 410 use_family_signup.
  api.family.register = async (email, _password, _name, role) => {
    calls.register.push({ email, role });
    throw new Error("register failed: HTTP 410 REGISTER_FAILED use_family_signup");
  };
  const only = ["parent.primary", "learner.collaboration", "invite.collaboration_existing_account", "learner.foreign", "teacher.primary"];
  const result = await runController(...opts("converge", api, { env, only }));
  assert.equal(calls.register.length, before, "no register call reaches the closed door");
  for (const alias of ["invite.collaboration_existing_account", "learner.foreign", "teacher.primary"]) {
    const entry = entryOf(result.manifest, alias);
    assert.equal(entry.verification.status, "verified", `${alias}: ${entry.verification.detail}`);
  }
});

test("S8: a shard's renew rotates the collaboration invitation ONLY while its own lane holds invite.collaboration (the lease its preflight took)", async () => {
  const COLLAB = ["invite.collaboration_existing_account"];
  const { api, calls, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const rotations = () => calls.createCollab.length;

  // Nobody holds the lease: a renew that would revoke another lane's pending invitation writes nothing.
  const writesBefore = rotations();
  const unheld = await runController(...opts("renew", api, { env, leaseStore, lane: "android-shard1", only: COLLAB }));
  assert.equal(rotations(), writesBefore, "no rotation without the lease");
  assert.equal(entryOf(unheld.manifest, COLLAB[0]).verification.status, "failed");
  assert.match(entryOf(unheld.manifest, COLLAB[0]).verification.detail, /blocked: renew rotates the collaboration invitation only while lane android-shard1 holds the invite\.collaboration lease \(not held/);

  // The shard's preflight takes the lease (the collaboration flow's scope) and keeps it.
  const pre = await runController(...opts("preflight", api, {
    env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"], leaseResources: ["invite.collaboration"],
  }));
  assert.equal(pcOf(pre, "lease.exclusive").status, "pass");

  // Another lane's renew is refused while shard 1 holds it.
  const other = await runController(...opts("renew", api, { env, leaseStore, lane: "android-shard2", only: COLLAB }));
  assert.equal(rotations(), writesBefore, "another lane's renew rotates nothing");
  assert.match(entryOf(other.manifest, COLLAB[0]).verification.detail, /\(held by .*#android-shard1\)/);

  // The holder's own renew rotates.
  const own = await runController(...opts("renew", api, { env, leaseStore, lane: "android-shard1", only: COLLAB }));
  assert.equal(rotations(), writesBefore + 1, "the lease holder's renew mints exactly one fresh invitation");
  assert.equal(entryOf(own.manifest, COLLAB[0]).verification.status, "verified", entryOf(own.manifest, COLLAB[0]).verification.detail);
  assert.equal((await leaseStore.read("invite.collaboration")).record?.owner.endsWith("#android-shard1"), true, "renew leaves the preflight's lease in place");
});

test("S8: mobile-e2e.yml runs each shard's invite renew under the SAME lane as that shard's preflight", () => {
  const wf = readFileSync(path.resolve(HERE, "../../.github/workflows/mobile-e2e.yml"), "utf8");
  for (const platform of ["android", "ios"]) {
    const preflight = new RegExp(`staging-fixture-controller\\.mts preflight \\\\\\n(?:.*\\\\\\n)*?\\s+--lane "${platform}-shard\\$\\{SHARD_ID\\}"`);
    assert.match(wf, preflight, `${platform} shard preflight lane`);
    const renew = new RegExp(`staging-fixture-controller\\.mts renew \\\\\\n(?:.*\\\\\\n)*?\\s+--platform ${platform} \\\\\\n\\s+--lane "${platform}-shard\\$\\{SHARD_ID\\}"`);
    assert.match(wf, renew, `${platform} shard renew passes the preflight's lane, so it can prove the invite.collaboration lease is its own`);
  }
});

test("S8: cleanup revokes pending collaboration invitations ONLY when it finds its own live invite.collaboration lease", async () => {
  const COLLAB = ["invite.collaboration_existing_account"];
  const { api, calls, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  calls.removeInvite.length = 0;

  // The seed converge cycles (and releases) its leases, so its failure cleanup holds none: another lane's invitation stays.
  const unheld = await runController(...opts("cleanup", api, { env, leaseStore, lane: "seed", only: COLLAB }));
  assert.deepEqual(calls.removeInvite, [], "a cleanup that holds no invite.collaboration lease revokes nothing");
  assert.match(entryOf(unheld.manifest, COLLAB[0]).verification.detail, /pending invitations left in place: this run did not hold the invite\.collaboration lease/);

  // A lane that holds it gives its invitation back on cleanup.
  await runController(...opts("preflight", api, { env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"], leaseResources: ["invite.collaboration"] }));
  await runController(...opts("cleanup", api, { env, leaseStore, lane: "android-shard1", only: COLLAB, leaseResources: ["invite.collaboration"] }));
  assert.ok(calls.removeInvite.length > 0, "the holder's cleanup revokes the pending invitation it leased");
  assert.equal((await leaseStore.read("invite.collaboration")).record, null, "and releases the lease");
});

test("S8: a renew or cleanup with NO lane (the web invitation lease, a manual renew) acts on the collaboration invitation unless ANOTHER lane holds invite.collaboration", async () => {
  // A manual renew (the provision workflow) and the seed converge's failure cleanup run with
  // FIXTURE_AUTH_TOKEN set (a lease store is wired) and no --lane; they never acquire the
  // lease. (Until round four the web Playwright invitation lease ran this way too; it now
  // holds the lease under its own lane, see the round-four tests below.) Their rotation and
  // revoke must still work while no mobile shard holds the lease, and stand down while one does.
  const COLLAB = ["invite.collaboration_existing_account"];
  const { api, calls, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const rotations = () => calls.createCollab.length;
  const web = (verb, extra = {}) => opts(verb, api, { env, leaseStore, platform: "web", namespace: "web-run-1", only: COLLAB, ...extra });

  const before = rotations();
  const unheld = await runController(...web("renew"));
  assert.equal(rotations(), before + 1, "an unheld collaboration invitation is rotated for the web lease");
  assert.equal(entryOf(unheld.manifest, COLLAB[0]).verification.status, "verified", entryOf(unheld.manifest, COLLAB[0]).verification.detail);

  calls.removeInvite.length = 0;
  const released = await runController(...web("cleanup", { leaseResources: ["invite.collaboration"] }));
  assert.ok(calls.removeInvite.length > 0, "the web revoke() (cleanup) revokes the pending invitation it leased while no lane holds the lease");
  assert.match(entryOf(released.manifest, COLLAB[0]).verification.detail, /pending per-run invitations revoked/);

  // A mobile shard takes the lease in its preflight: the lane-less renew and cleanup stand down.
  await runController(...opts("preflight", api, { env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"], leaseResources: ["invite.collaboration"] }));
  const afterHeld = rotations();
  const refused = await runController(...web("renew"));
  assert.equal(rotations(), afterHeld, "the web renew rotates nothing while a shard holds the lease");
  assert.match(entryOf(refused.manifest, COLLAB[0]).verification.detail, /blocked: renew without a lane .*\(held by .*#android-shard1\)/);
  calls.removeInvite.length = 0;
  await runController(...web("cleanup", { leaseResources: ["invite.collaboration"] }));
  assert.deepEqual(calls.removeInvite, [], "the web cleanup leaves the shard's pending invitation in place");
  assert.equal((await leaseStore.read("invite.collaboration")).record?.owner.endsWith("#android-shard1"), true, "and never releases the shard's lease");
});

test("round four: a lane-bound renew with --lease-resources invite.collaboration waits for, takes and HOLDS the lease; the same lane's cleanup releases it", async () => {
  // e2e/utils/invitation-lease.ts (web Playwright) now runs
  //   renew --platform web --lane web-inv-<hash> --lease-resources invite.collaboration --lease-wait-seconds N
  // so a web journey that overlaps a mobile invitations shard WAITS for the shard
  // instead of being refused, and holds the lease while its journey accepts the invitation.
  const COLLAB = ["invite.collaboration_existing_account"];
  const { api, calls, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const rotations = () => calls.createCollab.length;
  const WEB_LANE = "web-inv-0123456789abcdef";
  const web = (verb, extra = {}) =>
    opts(verb, api, { env, leaseStore, platform: "web", namespace: "web-run-1", lane: WEB_LANE, only: COLLAB, leaseResources: ["invite.collaboration"], ...extra });

  // Unheld: the renew takes the lease, rotates, and keeps the lease after it returns.
  const before = rotations();
  const renewed = await runController(...web("renew"));
  assert.equal(rotations(), before + 1, "the lease-holding renew mints one fresh invitation");
  assert.equal(entryOf(renewed.manifest, COLLAB[0]).verification.status, "verified", entryOf(renewed.manifest, COLLAB[0]).verification.detail);
  assert.equal(pcOf(renewed, "lease.exclusive").status, "pass", pcOf(renewed, "lease.exclusive").detail);
  assert.equal(renewed.blockingFailures.length, 0, JSON.stringify(renewed.blockingFailures));
  assert.equal((await leaseStore.read("invite.collaboration")).record?.owner.endsWith(`#${WEB_LANE}`), true, "renew holds the lease after it returns");
  assert.equal(renewed.manifest.cleanup.status, "pending");

  // While the web journey holds it, a mobile invitations shard's preflight is refused (or waits).
  const shard = await runController(...opts("preflight", api, {
    env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"], leaseResources: ["invite.collaboration"], leaseWaitSeconds: 0,
  }));
  assert.equal(pcOf(shard, "lease.exclusive").status, "fail", "the shard cannot take invite.collaboration from a live web journey");

  // The web lane's cleanup revokes its invitation and releases the lease.
  calls.removeInvite.length = 0;
  await runController(...web("cleanup"));
  assert.ok(calls.removeInvite.length > 0, "the holder's cleanup revokes the invitation it leased");
  assert.equal((await leaseStore.read("invite.collaboration")).record, null, "and releases the lease");
});

test("round four: a lease-holding renew WAITS for a shard's invite.collaboration lease, and is refused with a clear error when the bounded wait runs out", async () => {
  const COLLAB = ["invite.collaboration_existing_account"];
  const { api, calls, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const rotations = () => calls.createCollab.length;
  const shardOpts = { env, leaseStore, lane: "android-shard1", platform: "android", only: ["parent.primary"], leaseResources: ["invite.collaboration"] };
  await runController(...opts("preflight", api, shardOpts));

  // Bounded wait that runs out: nothing rotated, a lease.* blocking failure naming the holder.
  const before = rotations();
  const [refusedOpts, refusedDeps] = opts("renew", api, {
    env, leaseStore, platform: "web", namespace: "web-run-2", lane: "web-inv-aaaaaaaaaaaaaaaa", only: COLLAB, leaseResources: ["invite.collaboration"], leaseWaitSeconds: 30,
  });
  let clock = Date.parse("2026-11-15T12:00:00Z");
  const refused = await runController({ ...refusedOpts, now: () => new Date(clock) }, { ...refusedDeps, sleep: async (ms) => { clock += ms; } });
  assert.equal(rotations(), before, "a renew that could not take the lease rotates nothing");
  assert.equal(pcOf(refused, "lease.exclusive").status, "fail");
  assert.match(pcOf(refused, "lease.exclusive").detail, /lease-held: .*android-shard1/);
  assert.match(entryOf(refused.manifest, COLLAB[0]).verification.detail, /blocked: renew could not take the invite\.collaboration lease for lane web-inv-aaaaaaaaaaaaaaaa/);
  assert.ok(refused.blockingFailures.length > 0, "the renew fails");
  assert.equal((await leaseStore.read("invite.collaboration")).record?.owner.endsWith("#android-shard1"), true, "the shard keeps its lease");

  // The shard finishes during the wait: the web renew takes the lease and rotates.
  const [waitOpts, waitDeps] = opts("renew", api, {
    env, leaseStore, platform: "web", namespace: "web-run-3", lane: "web-inv-bbbbbbbbbbbbbbbb", only: COLLAB, leaseResources: ["invite.collaboration"], leaseWaitSeconds: 300,
  });
  let released = false;
  const waited = await runController(waitOpts, {
    ...waitDeps,
    sleep: async () => {
      if (!released) {
        released = true;
        await runController(...opts("cleanup", api, { ...shardOpts, only: COLLAB }));
      }
    },
  });
  assert.ok(released, "the renew waited at least once");
  assert.equal(pcOf(waited, "lease.exclusive").status, "pass", pcOf(waited, "lease.exclusive").detail);
  assert.equal(entryOf(waited.manifest, COLLAB[0]).verification.status, "verified", entryOf(waited.manifest, COLLAB[0]).verification.detail);
  assert.equal((await leaseStore.read("invite.collaboration")).record?.owner.endsWith("#web-inv-bbbbbbbbbbbbbbbb"), true);
});

test("round four: a renew that holds invite.collaboration holds only that, only exclusively, and only with a lane", async () => {
  const COLLAB = ["invite.collaboration_existing_account"];
  const { api, env } = await convergedFixture();
  const leaseStore = new InMemoryLeaseStore();
  const renew = (extra) => runController(...opts("renew", api, { env, leaseStore, platform: "web", only: COLLAB, ...extra }));
  await assert.rejects(renew({ leaseResources: ["invite.collaboration"] }), /renew --lease-resources invite\.collaboration needs --lane/);
  await assert.rejects(renew({ lane: "web-inv-x", leaseResources: ["invite.collaboration", "parent.roster"] }), /renew may hold only the invite\.collaboration lease.*refused: parent\.roster/);
  await assert.rejects(
    renew({ lane: "web-inv-x", leaseResources: ["invite.collaboration"], leaseSharedResources: ["parent.language-preferences"] }),
    /renew may hold only the invite\.collaboration lease.*parent\.language-preferences \(shared\)/,
  );
  // A list without invite.collaboration is ignored, as before: renew takes no other lease.
  const ignored = await renew({ lane: "web-inv-y", leaseResources: ["parent.roster"] });
  assert.equal(pcOf(ignored, "lease.exclusive"), undefined, "no lease taken");
  assert.equal((await leaseStore.read("parent.roster")).record, null);
  // Without a store, a renew asked to hold the lease writes nothing and fails.
  const { api: api2, calls: calls2, env: env2 } = await convergedFixture();
  const before = calls2.createCollab.length;
  const unwired = await runController(...opts("renew", api2, { env: env2, platform: "web", lane: "web-inv-x", only: COLLAB, leaseResources: ["invite.collaboration"] }));
  assert.equal(calls2.createCollab.length, before);
  assert.equal(pcOf(unwired, "lease.exclusive").status, "fail");
});

test("notification rows are created ONLY by a mutating verb that holds parent.notifications.read-state — every other verb creates nothing", async () => {
  const NOTIFICATION_ONLY = ["parent.primary", "learner.alpha", "session.completed_alpha", "notification.destination_rows"];
  const LEASE = "parent.notifications.read-state";
  // Non-mutating verbs: no row, whether or not the lane holds the lease (preflight and reset DO hold it here).
  for (const verb of ["verify", "renew", "reset", "preflight", "cleanup"]) {
    const { api, calls, state, env } = await convergedFixture();
    calls.notification.length = 0;
    state.notifications.length = 3; // a short inbox must not draw fillers either
    const result = await runController(...opts(verb, api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: `notification-${verb}`, only: NOTIFICATION_ONLY, leaseResources: [LEASE],
    }));
    const entry = entryOf(result.manifest, "notification.destination_rows");
    assert.deepEqual(calls.notification, [], `verb=${verb} creates no notification row`);
    assert.equal(state.notifications.length, 3, `verb=${verb} leaves the inbox as it found it`);
    assert.equal(entry.verification.status, "failed", `verb=${verb} cannot claim freshly minted rows`);
    assert.deepEqual(entry.resolvedIds, {}, `verb=${verb} bridges no row id`);
    assert.equal(
      entry.verification.detail,
      `fresh notification rows require a converge WRITE — verb=${verb} does not create them (run provision or converge)`,
    );
  }
  // Mutating verbs: the lease decides. Held → exactly the linked + legacy rows (plus the one-time depth top-up).
  for (const verb of ["provision", "converge"]) {
    const { api, calls, state, env } = await convergedFixture();
    calls.notification.length = 0;
    const depth = state.notifications.length;
    const refused = await runController(...opts(verb, api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: `notification-${verb}-unleased`, only: NOTIFICATION_ONLY, leaseResources: ["parent.roster"],
    }));
    assert.deepEqual(calls.notification, [], `verb=${verb} without the lease creates nothing`);
    assert.equal(
      entryOf(refused.manifest, "notification.destination_rows").verification.detail,
      "blocked: parent.notifications.read-state exclusive lease is required to create notification rows",
    );
    const held = await runController(...opts(verb, api, {
      env, leaseStore: new InMemoryLeaseStore(), lane: `notification-${verb}-leased`, only: NOTIFICATION_ONLY, leaseResources: ["parent.roster", LEASE],
    }));
    const entry = entryOf(held.manifest, "notification.destination_rows");
    assert.equal(entry.verification.status, "verified", entry.verification.detail);
    assert.equal(calls.notification.length, 2, `verb=${verb} holding the lease creates the linked and the legacy row`);
    assert.equal(state.notifications.length, depth + 2);
    assert.ok(entry.resolvedIds.sessionId && entry.resolvedIds.legacyId, "both fresh row ids are bridged");
  }
});

test("notification.destination_rows: an unmeasurable inbox is reported and the two fresh rows are kept", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  state.inboxListError = "in-app notification list failed: HTTP 503";
  const result = await runController(...opts("provision", api, { env }));
  const entry = entryOf(result.manifest, "notification.destination_rows");
  assert.equal(entry.verification.status, "verified", "the rows this run created are still evidence");
  assert.match(entry.verification.detail, /inbox depth not measured: in-app notification list failed: HTTP 503/);
  assert.equal(calls.notification.filter((n) => / filler \d+$/.test(n.title)).length, 0);
  assert.ok(entry.resolvedIds.sessionId && entry.resolvedIds.legacyId);
});

test("notification.destination_rows: without a notifications read capability the depth is reported as not measured", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  delete api.notifications;
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(...opts("provision", api, { env }));
  const entry = entryOf(result.manifest, "notification.destination_rows");
  assert.equal(entry.verification.status, "verified");
  assert.match(entry.verification.detail, /inbox depth not measured \(no notifications read capability\)/);
  assert.equal(calls.notification.length, 2);
});

test("notification.destination_rows tops a fresh inbox up to the minimum depth once, then adds only the two fresh rows", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });

  const first = await runController(...opts("provision", api, { env }));
  const entry = entryOf(first.manifest, "notification.destination_rows");
  assert.equal(entry.verification.status, "verified", entry.verification.detail ?? entry.verification.reason);
  assert.equal(state.notifications.length, 12, "a fresh inbox is filled to the minimum depth");
  const fillers = calls.notification.filter((n) => / filler \d+$/.test(n.title));
  assert.equal(fillers.length, 10, "linked + legacy + 10 fillers");
  assert.ok(fillers.every((n) => !n.link), "filler rows are informational — no destination to mistake for the linked row");
  assert.match(entry.verification.detail, /inbox depth 12 \(minimum 12, 10 filler row\(s\) added\)/);

  calls.notification.length = 0;
  const second = await runController(...opts("provision", api, { env }));
  assert.equal(calls.notification.length, 2, "a mature inbox gets only the linked + legacy rows");
  assert.equal(state.notifications.length, 14);
  assert.match(entryOf(second.manifest, "notification.destination_rows").verification.detail, /0 filler row\(s\) added/);
});

test("buildFixturesApi preserves string and PostgreSQL error diagnostics", async () => {
  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, async () =>
    new Response(
      JSON.stringify({
        error: 'insert or update on table "classrooms" violates foreign key constraint',
        detail: 'Key is not present in table "schools".',
        pgCode: "23503",
        schema: "public",
        table: "classrooms",
        column: "school_id",
        constraint: "classrooms_school_id_schools_id_fk",
      }),
      { status: 500 },
    ),
  );
  await assert.rejects(
    fx.teacherClassroom({ teacherEmail: "teacher@example.com", learnerId: "learner-1" }),
    (err) => {
      assert.equal(
        err.message,
        'family-svc /api/__test__/teacher-classroom failed: HTTP 500 insert or update on table "classrooms" violates foreign key constraint Key is not present in table "schools". pgCode=23503 schema=public table=classrooms column=school_id constraint=classrooms_school_id_schools_id_fk',
      );
      assert.doesNotMatch(err.message, /teacher@example\.com|learner-1/);
      return true;
    },
  );
});

// ── exact-release run 41819158346: the three staging fixture gaps ───────────

test("session.completed_alpha: a completed session that aged out of the parent Sessions list is re-armed, not republished", async () => {
  // The summaries route still reports the old session COMPLETED, but the
  // parent Sessions screen renders family-svc's 20 most recent sessions and
  // 25 newer lesson runs pushed it out — scrollUntilVisible sessions-row-<id>
  // could never find it. The fixture must bridge an id the screen lists.
  const { api, state, calls, env } = await convergedFixture();
  const first = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  assert.equal(first.verification.status, "verified");
  const stale = first.resolvedIds.sessionId;
  assert.ok(stale);
  const learnerId = first.resolvedIds.learnerId;
  for (let i = 0; i < 25; i++) {
    state.lessonShellSessions.push({ sessionId: `later-${i}`, learnerId, tutorSlug: "nova", completed: false });
  }
  const listedBefore = (await api.lessonShell.parentSessions(null, learnerId)).map((r) => r.id);
  assert.ok(!listedBefore.includes(stale), "precondition: the completed session is outside the 20-row window");

  // A non-mutating verb must NOT silently republish the unreachable id.
  const preflight = entryOf((await runController(...opts("preflight", api, { env }))).manifest, "session.completed_alpha");
  assert.equal(preflight.verification.status, "failed");
  assert.match(preflight.verification.detail, /none is among the 20 session\(s\) the parent Sessions screen lists/);
  assert.match(preflight.verification.detail, /verb=preflight does not re-arm it/);

  const prepares = calls.lessonShellPrepare.length;
  const converged = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  assert.equal(converged.verification.status, "verified");
  assert.equal(converged.action, "reset", "re-armed: a fresh completed session replaces the aged-out one");
  assert.equal(calls.lessonShellPrepare.length, prepares + 1, "exactly one fresh session, never one per run while a listed one exists");
  assert.notEqual(converged.resolvedIds.sessionId, stale);
  const listedAfter = (await api.lessonShell.parentSessions(null, learnerId)).map((r) => r.id);
  assert.ok(listedAfter.includes(converged.resolvedIds.sessionId), "the bridged id is one the Sessions screen renders");
  assert.match(converged.verification.detail, /listed by the parent sessions read/);

  // Idempotent while the fresh one is still listed: reused, no new session.
  const again = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  assert.equal(again.action, "reused");
  assert.equal(again.resolvedIds.sessionId, converged.resolvedIds.sessionId);
  assert.equal(calls.lessonShellPrepare.length, prepares + 1);
});

// ── run 43622204165: the reused session sat at row 20 and two newer lesson
// runs pushed it off before session-review tapped it. Converge now ends with
// the published completed session as the NEWEST row (NEWEST-ROW invariant).

/** Push `count` newer sessions for learner alpha (lesson flows of this or another lane). */
const pushNewerSessions = (state, learnerId, count, prefix) => {
  for (let i = 0; i < count; i++) {
    state.lessonShellSessions.push({ sessionId: `${prefix}-${i}`, learnerId, tutorSlug: "nova", completed: false });
  }
};

test("session.completed_alpha: a reused completed session at row 20 of the parent Sessions list is replaced on converge by the newest row", async () => {
  const { api, state, calls, env } = await convergedFixture();
  const first = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  assert.equal(first.verification.status, "verified");
  const learnerId = first.resolvedIds.learnerId;
  pushNewerSessions(state, learnerId, 19, "newer");
  const listedBefore = (await api.lessonShell.parentSessions(null, learnerId)).map((r) => r.id);
  assert.equal(listedBefore.length, 20);
  assert.equal(listedBefore.indexOf(first.resolvedIds.sessionId), 19, "precondition: still listed, but as the 20th (bottom) row");

  const prepares = calls.lessonShellPrepare.length;
  const result = await runController(...opts("converge", api, { env }));
  const converged = entryOf(result.manifest, "session.completed_alpha");
  assert.equal(converged.verification.status, "verified", converged.verification.detail);
  assert.equal(converged.action, "reset");
  assert.equal(calls.lessonShellPrepare.length, prepares + 1, "exactly one fresh completed session");
  assert.notEqual(converged.resolvedIds.sessionId, first.resolvedIds.sessionId, "the bottom-row session is NOT reused");
  const listedAfter = (await api.lessonShell.parentSessions(null, learnerId)).map((r) => r.id);
  assert.equal(listedAfter[0], converged.resolvedIds.sessionId, "the published session heads the list");
  assert.match(converged.verification.detail, /rank 1 of 20 listed, the newest row/);
  assert.match(converged.verification.detail, /re-armed: the previous completed session was not the newest row/);
  // The manifest's published-id contract is unchanged for session-review.yaml.
  assert.equal(result.manifest.resolvedEnv.MAESTRO_SESSION_ID, converged.resolvedIds.sessionId);

  // Two newer sessions (this run's lesson flow + a concurrent PR lane) can no
  // longer push it off: the window still holds it with 17 rows to spare.
  pushNewerSessions(state, learnerId, 2, "racing");
  const listedLater = (await api.lessonShell.parentSessions(null, learnerId)).map((r) => r.id);
  assert.equal(listedLater.indexOf(converged.resolvedIds.sessionId), 2);
});

test("session.completed_alpha: a completed session that is already the newest row is reused without a write", async () => {
  const { api, env } = await convergedFixture();
  const first = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  assert.equal(first.verification.status, "verified");
  const writes = armWriteTripwire(api, { recordOnly: true });
  const again = entryOf(
    (await runController(...opts("converge", api, { env, only: ["parent.primary", "learner.alpha", "session.completed_alpha"] }))).manifest,
    "session.completed_alpha",
  );
  assert.equal(again.verification.status, "verified", again.verification.detail);
  assert.equal(again.action, "reused");
  assert.equal(again.resolvedIds.sessionId, first.resolvedIds.sessionId);
  assert.ok(!writes.some((w) => w.startsWith("lessonShell.")), `no lesson-shell write (recorded: ${writes.join(", ")})`);
  assert.match(again.verification.detail, /rank 1 of \d+ listed, the newest row/);
});

test("session.completed_alpha: verify never writes and reports NOT ready while the newest completed session sits in the bottom rows", async () => {
  const { api, state, env } = await convergedFixture();
  const first = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  const learnerId = first.resolvedIds.learnerId;
  // Within the top 10: verify calls it ready (a read-only verb tolerates
  // newer rows above it) and writes nothing.
  pushNewerSessions(state, learnerId, 9, "upper");
  let writes = armWriteTripwire(api);
  let verify = entryOf((await runController(...opts("verify", api, { env }))).manifest, "session.completed_alpha");
  assert.deepEqual(writes, [], "verify performs zero writes");
  assert.equal(verify.verification.status, "verified", verify.verification.detail);
  assert.equal(verify.resolvedIds.sessionId, first.resolvedIds.sessionId);
  assert.match(verify.verification.detail, /rank 10 of \d+ listed, within the top 10/);

  // Bottom rows: listed, completed, and still NOT ready — and still no write.
  const made = await convergedFixture();
  const firstB = entryOf((await runController(...opts("converge", made.api, { env: made.env }))).manifest, "session.completed_alpha");
  pushNewerSessions(made.state, firstB.resolvedIds.learnerId, 19, "bottom");
  const prepares = made.calls.lessonShellPrepare.length;
  writes = armWriteTripwire(made.api);
  verify = entryOf((await runController(...opts("verify", made.api, { env: made.env }))).manifest, "session.completed_alpha");
  assert.deepEqual(writes, [], "verify performs zero writes");
  assert.equal(made.calls.lessonShellPrepare.length, prepares);
  assert.equal(verify.verification.status, "failed");
  assert.match(verify.verification.detail, new RegExp(`\\(${firstB.resolvedIds.sessionId}\\) sits at rank 20 of the 20 session\\(s\\)`));
  assert.match(verify.verification.detail, /below the top 10 it is 1 newer session\(s\) away from becoming untappable, so it is not ready/);
  assert.match(verify.verification.detail, /verb=verify does not re-arm it/);
});

test("session.completed_alpha: a converge that does not hold learner.alpha.progress never re-arms the session", async () => {
  const { api, state, calls, env } = await convergedFixture();
  const first = entryOf((await runController(...opts("converge", api, { env }))).manifest, "session.completed_alpha");
  pushNewerSessions(state, first.resolvedIds.learnerId, 12, "newer");
  const prepares = calls.lessonShellPrepare.length;
  const result = await runController(...opts("converge", api, { env, leaseResources: ["parent.roster"] }));
  const entry = entryOf(result.manifest, "session.completed_alpha");
  assert.equal(calls.lessonShellPrepare.length, prepares, "no lesson-shell write without the alias's lease");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /sits at rank 13 of/);
  assert.match(entry.verification.detail, /learner\.alpha\.progress lease is not held, so it is not re-armed/);
});

const WEB_LANE_ALIASES = [
  // deploy-staging.yml "Converge the journey fixture manifest (web lane)" --only set
  "parent.primary",
  "learner.alpha",
  "learner.collaboration",
  "billing.pro_upgrade_subject",
  "brain.approved",
  "session.completed_alpha",
  "lesson.servable",
  "lesson.pinned_alpha",
  "notification.destination_rows",
  "focus.entitlement",
  "invite.identity_new_account",
  "invite.collaboration_existing_account",
];

test("lesson tutor content: an unqualified tutor fails lesson_tutor.content_qualified (the alias that publishes MAESTRO_LESSON_TUTOR_SLUG) with the gap named, and leaves the entitlement alias verified", async () => {
  // tutor-svc's D02 availability for nova at the learner's band answers
  // content.state=unavailable (every seeded Nova pack is PreK–2; learner.alpha
  // is grades 3–5): the Tutors card would render "Lessons for your level are
  // still being checked" and learner-lesson-complete would die 3 minutes in.
  const { api: unqualified } = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { state: { tutorContent: { nova: { state: "unavailable", sources: [] } }, learnerGradeBand: "Grade 3" } },
  });
  const env2 = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  const result = await runController(...opts("converge", unqualified, { env: env2 }));
  const content = entryOf(result.manifest, "lesson_tutor.content_qualified");
  assert.equal(content.verification.status, "failed");
  assert.match(content.verification.detail, /tutor "nova" reports content.state=unavailable for learner.alpha at gradeBand Grade 3/);
  assert.match(content.verification.detail, /still being checked/);
  assert.equal(content.expectedState.contentQualified, false);
  const pc = pcOf(result, "lesson-tutor.content-qualified");
  assert.equal(pc.status, "fail");
  assert.equal(result.manifest.resolvedEnv.MAESTRO_LESSON_TUTOR_SLUG, undefined, "no slug is published for a tutor the learner cannot start");
  assert.ok(result.blockingFailures.some((f) => f.alias === "lesson_tutor.content_qualified"));
  // The entitlement + subject-selection contract is a different fact and stays verified.
  const billing = entryOf(result.manifest, "billing.pro_upgrade_subject");
  assert.equal(billing.verification.status, "verified");
  assert.equal(billing.expectedState.lessonTutorContentQualified, undefined);
  assert.equal(result.manifest.resolvedEnv.MAESTRO_PRO_SUBJECT, "Science");
  assert.ok(!result.blockingFailures.some((f) => f.alias === "billing.pro_upgrade_subject"));
});

test("lesson tutor content: a qualified tutor passes the content postcondition and publishes the slug (starter floor counts)", async () => {
  const { api, env, calls } = await convergedFixture();
  const result = await runController(...opts("converge", api, { env }));
  const pc = pcOf(result, "lesson-tutor.content-qualified");
  assert.equal(pc.status, "pass");
  assert.match(pc.detail, /tutor "nova" content is available for learner.alpha at gradeBand 3-5/);
  assert.equal(result.manifest.resolvedEnv.MAESTRO_LESSON_TUTOR_SLUG, "nova");
  const content = entryOf(result.manifest, "lesson_tutor.content_qualified");
  assert.equal(content.verification.status, "verified");
  assert.equal(content.expectedState.contentQualified, true);
  assert.equal(content.resolvedIds.tutorSlug, "nova");
  assert.equal(content.resolvedIds.learnerId, entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId);
  const read = calls.tutorAvailability.at(-1);
  assert.equal(read.tutorKey, "nova");
  assert.equal(read.gradeBand, "3-5", "the availability read carries the gradeBand the app sends (family learner detail)");
  assert.equal(read.learnerId, entryOf(result.manifest, "learner.alpha").resolvedIds.learnerId);

  const starter = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { state: { tutorContent: { nova: { state: "starter_floor_only", sources: ["starter"] } } } },
  });
  const starterResult = await runController(...opts("converge", starter.api, { env: plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" }) }));
  assert.equal(pcOf(starterResult, "lesson-tutor.content-qualified").status, "pass");
  assert.equal(starterResult.manifest.resolvedEnv.MAESTRO_LESSON_TUTOR_SLUG, "nova");
});

test("lesson tutor content: the deploy's web convergence subset never selects the content gate, so a content gap cannot block staging certification (Deploy #1095)", async () => {
  // Deploy — Staging #1095 (run 41894826937) failed journey-evidence at the
  // web lane's converge because the content check lived inside
  // billing.pro_upgrade_subject, which that lane selects for the Pro
  // subject-selection journey. With the same gap, the web subset must converge.
  const { api } = makeFakeApi({
    capabilities: { fixtures: true },
    seed: { state: { tutorContent: { nova: { state: "unavailable", sources: [] } }, learnerGradeBand: "Grade 4" } },
  });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-424242-1", only: WEB_LANE_ALIASES }));
  assert.deepEqual(result.blockingFailures, [], "the web lane converges despite the lesson-content gap");
  assert.equal(entryOf(result.manifest, "billing.pro_upgrade_subject").verification.status, "verified");
  assert.equal(entryOf(result.manifest, "lesson_tutor.content_qualified").verification.status, "not-selected");
  assert.equal(pcOf(result, "lesson-tutor.content-qualified"), undefined, "no content postcondition is evaluated for a lane that selects no lesson flow");
  assert.equal(result.manifest.resolvedEnv.MAESTRO_LESSON_TUTOR_SLUG, undefined);
  assert.equal(result.manifest.resolvedEnv.MAESTRO_PRO_SUBJECT, "Science");
});

test("lesson tutor content: selected without the entitlement alias it depends on, the gate is blocked (never a pass by omission)", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN });
  const result = await runController(
    ...opts("converge", api, { env, only: ["parent.primary", "learner.alpha", "brain.approved", "baseline.completed", "lesson_tutor.content_qualified"] }),
  );
  const content = entryOf(result.manifest, "lesson_tutor.content_qualified");
  assert.equal(content.verification.status, "failed");
  assert.match(content.verification.detail, /blocked: billing.pro_upgrade_subject must verify before the lesson tutor content check/);
  assert.equal(result.manifest.resolvedEnv.MAESTRO_LESSON_TUTOR_SLUG, undefined);
  assert.equal(pcOf(result, "lesson-tutor.content-qualified"), undefined);
});

// ─────────────────────────────────────────────────────────────────────────────
// Fixture families: the iOS lanes on a family of their own (parallel phases)
// ─────────────────────────────────────────────────────────────────────────────

/** The env a controller call receives when it acts as a separate family (scripts/ci/seed-fixture-families.mjs and the lane jobs). */
function familyControllerEnv(name, sharedEnv) {
  const family = resolveFamily(name, { MAESTRO_PARENT_EMAIL: sharedEnv.E2E_STAGING_PARENT_EMAIL, MAESTRO_PARENT_PASSWORD: sharedEnv.E2E_STAGING_PARENT_PASSWORD });
  assert.equal(family.ok, true);
  const { FIXTURE_FAMILY, ...identity } = controllerEnv(name, family.accounts);
  assert.equal(FIXTURE_FAMILY, name);
  return { env: { ...sharedEnv, ...identity }, accounts: family.accounts };
}
const iosFamilyEnv = (sharedEnv) => familyControllerEnv("ios", sharedEnv);

test("a second fixture family converges from credentials alone and holds its leases beside the first family's lane", async () => {
  const store = new InMemoryLeaseStore();
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const sharedEnv = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });

  // The family the Android lanes use: converged, then an Android shard HOLDS
  // its leases for its device window.
  const first = await runController(...opts("converge", made.api, { env: sharedEnv, leaseStore: store, lane: "seed" }));
  assert.equal(first.blockingFailures.length, 0);
  const androidLane = await runController(
    ...opts("preflight", made.api, { env: sharedEnv, leaseStore: store, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES }),
  );
  assert.equal(androidLane.blockingFailures.length, 0);
  assert.equal(androidLane.leases[0].status, "held");
  assert.ok((await store.read("subjects:learner.alpha")).record.owner.endsWith("#android-shard1"));

  // The iOS family: nothing exists for it on staging yet.
  const ios = iosFamilyEnv(sharedEnv);
  assert.equal(made.state.accounts.has(ios.accounts.PARENT.email), false, "the iOS parent is not provisioned by hand");
  const iosStore = scopedLeaseStore(store, "ios");
  const second = await runController(...opts("converge", made.api, { env: ios.env, leaseStore: iosStore, lane: "seed" }));
  assert.deepEqual(second.blockingFailures, [], "the iOS family converges while an Android lane holds the same logical resources");
  assert.equal(second.manifest.readiness.status, "ready");

  // It is its own family: its own parent, tenant and learners.
  const sharedParent = made.state.accounts.get(PARENT_EMAIL);
  const iosParent = made.state.accounts.get(ios.accounts.PARENT.email);
  assert.ok(iosParent, "the controller registered the iOS parent");
  assert.notEqual(iosParent.tenantId, sharedParent.tenantId);
  assert.equal(second.manifest.identity.tenantId, iosParent.tenantId);
  assert.equal(first.manifest.identity.tenantId, sharedParent.tenantId);
  const ids = (m) => [m.resolvedEnv.MAESTRO_LEARNER_ID, m.resolvedEnv.MAESTRO_LEARNER2_ID];
  for (const id of ids(second.manifest)) {
    assert.ok(id, "the iOS family resolves its own learners");
    assert.ok(!ids(first.manifest).includes(id), "no learner is shared between the families");
  }
  for (const role of ["CAREGIVER", "TEACHER", "THERAPIST"]) {
    assert.ok(made.state.accounts.has(ios.accounts[role].email), `the iOS family's ${role.toLowerCase()} exists after converge`);
  }
  // The Android lane's leases were not touched…
  assert.ok((await store.read("subjects:learner.alpha")).record.owner.endsWith("#android-shard1"));
  // …and an iOS shard holds the SAME logical resources at the same time.
  const iosLane = await runController(
    ...opts("preflight", made.api, { env: ios.env, leaseStore: iosStore, lane: "ios-shard1", platform: "ios", only: PREFLIGHT_ALIASES }),
  );
  assert.deepEqual(iosLane.blockingFailures, []);
  assert.equal(iosLane.leases[0].status, "held");
  const androidRecord = (await store.read("subjects:learner.alpha")).record;
  const iosRecord = (await store.read("ios::subjects:learner.alpha")).record;
  assert.ok(androidRecord.owner.endsWith("#android-shard1") && iosRecord.owner.endsWith("#ios-shard1"));
  assert.equal(androidRecord.tenantId, sharedParent.tenantId);
  assert.equal(iosRecord.tenantId, iosParent.tenantId);
  // A device-lane family is a third one, beside both.
  const dev = familyControllerEnv("ios-dev", sharedEnv);
  const devStore = scopedLeaseStore(store, "ios-dev");
  const third = await runController(...opts("converge", made.api, { env: dev.env, leaseStore: devStore, lane: "seed" }));
  assert.deepEqual(third.blockingFailures, []);
  const devParent = made.state.accounts.get(dev.accounts.PARENT.email);
  assert.equal(new Set([sharedParent.tenantId, iosParent.tenantId, devParent.tenantId]).size, 3);
  const devLane = await runController(
    ...opts("preflight", made.api, { env: dev.env, leaseStore: devStore, lane: "ios-device-ipad", platform: "ios", only: PREFLIGHT_ALIASES }),
  );
  assert.deepEqual(devLane.blockingFailures, []);
  assert.ok((await store.read("ios-dev::subjects:learner.alpha")).record.owner.endsWith("#ios-device-ipad"));
  // Inside the iOS family the lock still excludes: a second iOS lane is refused.
  const iosSecond = await runController(
    ...opts("preflight", made.api, { env: ios.env, leaseStore: iosStore, lane: "ios-shard2", platform: "ios", only: PREFLIGHT_ALIASES }),
  );
  assert.ok(iosSecond.blockingFailures.length > 0, "two lanes of one family never hold the same resource");
});

test("without its own lease key space a second family is refused by the first family's records", async () => {
  const store = new InMemoryLeaseStore();
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const sharedEnv = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  await runController(...opts("converge", made.api, { env: sharedEnv, leaseStore: store, lane: "seed" }));
  const held = await runController(
    ...opts("preflight", made.api, { env: sharedEnv, leaseStore: store, lane: "android-shard1", platform: "android", only: PREFLIGHT_ALIASES }),
  );
  assert.equal(held.blockingFailures.length, 0);

  const ios = iosFamilyEnv(sharedEnv);
  const refused = await runController(...opts("converge", made.api, { env: ios.env, leaseStore: store, lane: "seed" }));
  assert.ok(refused.blockingFailures.length > 0, "the bare key space is the first family's");
  assert.match(JSON.stringify(refused.leases), /DIFFERENT tenant/, "refused as cross-tenant, which no wait or expiry ever clears");
});

// D13 (owner accepted the recommended default on 2026-11-15): published
// fixture versions a re-arm superseded are archived — only through the
// unassigned-only archive, so an assigned one (evidence) is kept and named.
test("curriculum (D13): a re-arm ARCHIVES superseded unassigned fixture publications, keeps assigned ones as evidence, and never touches young, undated or non-fixture publications", async () => {
  const { api, calls, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const teacherId = state.accounts.get(TEACHER_EMAIL).userId;
  const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
  const add = (id, title, createdAt, extra = {}) =>
    state.curriculumVersions.push({ id, ownerUserId: teacherId, title, status: "PUBLISHED", createdAt, units: [], ...extra });
  add("pub-old-1", "E2E mobile-100-1 curriculum publish android", ago(72));
  add("pub-old-2", "E2E mobile-111-1 curriculum dirty ios", ago(30));
  add("pub-assigned", "E2E mobile-111-1 curriculum publish ios", ago(48), { assigned: true });
  add("pub-young", "E2E mobile-222-1 curriculum publish android", ago(2));
  add("pub-undated", "E2E mobile-333-1 curriculum publish android", null);
  add("pub-teacher-own", "Grade 3 fractions (published)", ago(96));

  state.curriculumVersions.find((v) => v.id === ids[draftOf("publish", "android").idKey]).status = "PUBLISHED";
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.curriculumArchiveUnassigned, ["pub-old-1", "pub-assigned", "pub-old-2"], "oldest first, only old generated publications");
  const statusOf = (id) => state.curriculumVersions.find((v) => v.id === id).status;
  assert.equal(statusOf("pub-old-1"), "ARCHIVED");
  assert.equal(statusOf("pub-old-2"), "ARCHIVED");
  for (const id of ["pub-assigned", "pub-young", "pub-undated", "pub-teacher-own"]) assert.equal(statusOf(id), "PUBLISHED", `${id} is kept`);
  assert.equal(statusOf(ids[draftOf("publish", "android").idKey]), "PUBLISHED", "this run's consumed publication is young: kept");
  assert.match(entry.verification.detail, /2 superseded fixture publication\(s\) archived \(unassigned only\); 1 kept because they have assignments \(evidence\): pub-assigned/);
  assert.equal(pcOf(result, "curriculum-publications.archived"), undefined, "no failure, no warning");
  assert.equal(result.blockingFailures.length, 0);
});

test("curriculum (D13): a superseded-publication archive that fails is a WARNING, never a failed arm", async () => {
  const { api, state, env, first } = await convergedFixture();
  const ids = curriculumIds(first.manifest);
  const teacherId = state.accounts.get(TEACHER_EMAIL).userId;
  state.curriculumVersions.push({ id: "pub-broken", ownerUserId: teacherId, title: "E2E mobile-111-1 curriculum handoff android", status: "PUBLISHED", createdAt: new Date(Date.now() - 48 * 3_600_000).toISOString(), units: [] });
  api.teacherCurriculum.archiveUnassignedVersion = async () => curriculumUnassignedArchiveOutcome(503, { error: "audit_unavailable", code: "audit_unavailable" });
  state.curriculumVersions.find((v) => v.id === ids[draftOf("dirty", "ios").idKey]).status = "PUBLISHED";
  const result = await runController(...opts("converge", api, { env, only: CURRICULUM_ONLY }));
  const entry = entryOf(result.manifest, CURRICULUM_ALIAS);
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.match(entry.verification.detail, /1 failed: pub-broken \(HTTP 503 audit_unavailable\)/);
  assert.equal(pcOf(result, "curriculum-publications.archived").status, "warn");
});

test("curriculum (D13): curriculumUnassignedArchiveOutcome and curriculumSupersededPublicationCandidates", () => {
  assert.deepEqual(curriculumUnassignedArchiveOutcome(200, { archived: true }), { outcome: "archived", status: 200, code: null });
  assert.equal(curriculumUnassignedArchiveOutcome(200, {}).outcome, "failed", "a 200 without archived:true is not an archive");
  assert.equal(curriculumUnassignedArchiveOutcome(409, { code: "version_has_assignments" }).outcome, "kept");
  assert.equal(curriculumUnassignedArchiveOutcome(409, { error: "Cannot archive a ARCHIVED version" }).outcome, "gone");
  assert.equal(curriculumUnassignedArchiveOutcome(404, null).outcome, "gone");
  assert.equal(curriculumUnassignedArchiveOutcome(500, null).outcome, "failed");
  const now = new Date("2026-11-15T12:00:00Z");
  const at = (h) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const rows = [
    { id: "a", title: "E2E x-1 curriculum publish android", status: "PUBLISHED", createdAt: at(30) },
    { id: "b", title: "E2E x-1 curriculum publish ios", status: "PUBLISHED", createdAt: at(50) },
    { id: "c", title: "E2E x-1 curriculum dirty ios", status: "NEEDS_REVIEW", createdAt: at(50) },
    { id: "d", title: "E2E x-1 curriculum dirty android", status: "PUBLISHED", createdAt: at(50) },
  ];
  assert.deepEqual(curriculumSupersededPublicationCandidates(rows, new Set(["d"]), now).map((v) => v.id), ["b", "a"]);
  assert.deepEqual(curriculumSupersededPublicationCandidates(rows, new Set(), now, 1).map((v) => v.id), ["b"]);
  // An archived once-published version's document is evidence: never a delete candidate.
  const docs = ["old", "older", "newest"].map((id, i) => ({
    id: `doc-${id}`, fileName: CURRICULUM_FIXTURE_FILENAME, uploadedAt: at(100 - i * 10), parseJob: { resultVersionId: `v-${id}` },
  }));
  const versions = [
    { id: "v-old", title: "E2E x-1 curriculum publish android", status: "ARCHIVED", publishedAt: at(99) },
    { id: "v-older", title: "E2E x-1 curriculum publish android", status: "ARCHIVED", publishedAt: null },
    { id: "v-newest", title: "E2E x-1 curriculum publish android", status: "NEEDS_REVIEW", publishedAt: null },
  ];
  assert.deepEqual(curriculumDocumentDeleteCandidates(docs, versions, new Set(), now).map((d) => d.id), ["doc-older"]);
});

test("teacher curriculum archiveUnassignedVersion (D13) posts onlyIfUnassigned to the teacher's archive route and maps every answer", async () => {
  const TEACHER_SESSION = { userId: "teacher-1", tenantId: "t-1", accessToken: "teacher-bearer-SECRET" };
  const t = fakeTransport([json200({ archived: true })]);
  const r = await buildLiveApi(BASE, {}, t.transport).teacherCurriculum.archiveUnassignedVersion(TEACHER_SESSION, "v/1");
  assert.equal(r.outcome, "archived");
  assert.equal(t.sent[0].url, `${BASE}/api/bff/family/api/teacher/curriculum/versions/v%2F1/archive`);
  assert.equal(t.sent[0].method, "POST");
  assert.deepEqual(JSON.parse(t.sent[0].body), { onlyIfUnassigned: true });
  const t2 = fakeTransport([json200({ error: "version_has_assignments", code: "version_has_assignments" }, 409)]);
  assert.equal((await buildLiveApi(BASE, {}, t2.transport).teacherCurriculum.archiveUnassignedVersion(TEACHER_SESSION, "v1")).outcome, "kept");
  assert.equal(t2.sent.length, 1, "a 409 is never replayed");
});

test("teacher curriculum versions (D13) reads the default list, and the archived list only when asked", async () => {
  const TEACHER_SESSION = { userId: "teacher-1", tenantId: "t-1", accessToken: "teacher-bearer-SECRET" };
  const t = fakeTransport([json200({ versions: [] }), json200({ versions: [{ id: "v1", title: "x", status: "ARCHIVED" }] })]);
  const live = buildLiveApi(BASE, {}, t.transport).teacherCurriculum;
  await live.versions(TEACHER_SESSION);
  const archived = await live.versions(TEACHER_SESSION, { status: "ARCHIVED" });
  assert.equal(t.sent[0].url, `${BASE}/api/bff/family/api/teacher/curriculum/versions`);
  assert.equal(t.sent[1].url, `${BASE}/api/bff/family/api/teacher/curriculum/versions?status=ARCHIVED`);
  assert.deepEqual(archived.map((v) => v.id), ["v1"]);
});

test("session.completed_alpha converges third_party_ai consent before calling lessonShell.prepare on mobile/shared lanes", async () => {
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const callOrder = [];
  let consentActive = false;
  made.api.family.thirdPartyAiConsentActive = async () => {
    callOrder.push("consent:read");
    return consentActive;
  };
  made.api.family.grantThirdPartyAiConsent = async (_session, _learnerId, evidenceRef) => {
    callOrder.push(`consent:grant:${evidenceRef}`);
    consentActive = true;
  };
  const origPrepare = made.api.lessonShell.prepare;
  made.api.lessonShell.prepare = async (session, input) => {
    callOrder.push(`prepare:consent=${consentActive}`);
    return origPrepare(session, input);
  };
  const res = await runController(
    ...opts("converge", made.api, {
      env,
      platform: "shared",
    }),
  );
  assert.deepEqual(res.blockingFailures, []);
  const entry = entryOf(res.manifest, "session.completed_alpha");
  assert.equal(entry.verification.status, "verified");
  assert.equal(callOrder[0], "consent:read");
  assert.match(callOrder[1], /^consent:grant:staging-fixture-controller:.*:session-completed-alpha$/);
  assert.equal(callOrder[2], "prepare:consent=true");
});

test("live lessonShell.prepare surfaces failedGates on HTTP 503 lesson_gate_failed", async () => {
  const PARENT_SESSION = { userId: "parent-1", tenantId: "t-1", accessToken: "parent-bearer-SECRET" };
  const t = fakeTransport([
    json200({ error: "lesson_gate_failed", code: "lesson_gate_failed", retryable: true, failedGates: ["redteam-review", "readability"] }, 503),
  ]);
  const live = buildLiveApi(BASE, {}, t.transport).lessonShell;
  await assert.rejects(
    live.prepare(PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    /lesson-shell prepare failed: HTTP 503 lesson_gate_failed \(failedGates: redteam-review, readability\)/,
  );
});

test("brain.approved converges third_party_ai consent on mobile/shared --only lanes that omit session.completed_alpha", async () => {
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const granted = [];
  made.api.family.thirdPartyAiConsentActive = async () => false;
  made.api.family.grantThirdPartyAiConsent = async (_session, learnerId, evidenceRef) => {
    granted.push({ learnerId, evidenceRef });
  };
  const res = await runController(
    ...opts("converge", made.api, {
      env,
      platform: "shared",
      only: ["parent.primary", "learner.alpha", "learner.beta", "brain.approved", "billing.pro_upgrade_subject"],
    }),
  );
  assert.deepEqual(res.blockingFailures, []);
  assert.equal(entryOf(res.manifest, "brain.approved").verification.status, "verified");
  assert.equal(granted.length, 2);
  assert.match(granted[0].evidenceRef, /^staging-fixture-controller:.*:brain-approved$/);
});

test("live lessonShell.prepare sends Idempotency-Key + pre-write x-request-id + acceptsStatuses: ['preparing'] and reconciles 202 via GET without replaying POST", async () => {
  const PARENT_SESSION = { userId: "parent-1", tenantId: "t-1", accessToken: "parent-bearer-SECRET" };
  let now = 1_000_000;
  const sent = [];
  let getCount = 0;
  const transport = createHttpTransport({
    deps: {
      now: () => now,
      sleep: async (ms) => { now += ms; },
    },
    fetchImpl: async (url, init) => {
      const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
      sent.push({ url: String(url), method: init.method ?? "GET", headers, body: init.body ? JSON.parse(init.body) : null });
      if ((init.method ?? "GET") === "POST") {
        return new Response(
          JSON.stringify({ status: "preparing", operationState: "pending", retryAfterMs: 1_000 }),
          { status: 202, headers: { "content-type": "application/json", "x-request-id": headers["x-request-id"] } },
        );
      }
      getCount += 1;
      if (getCount === 1) {
        return new Response(
          JSON.stringify({ status: "preparing", operationState: "pending", retryAfterMs: 1_000 }),
          { status: 202, headers: { "content-type": "application/json", "x-request-id": headers["x-request-id"] } },
        );
      }
      return new Response(
        JSON.stringify({ status: "ready", operationState: "ready", sessionId: "sess-cold-202", contentSource: "generated", replayed: true }),
        { status: 200, headers: { "content-type": "application/json", "x-request-id": "srv-req-202" } },
      );
    },
  });
  const live = buildLiveApi(BASE, {}, transport).lessonShell;
  const prepared = await live.prepare(PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" });
  assert.deepEqual(prepared, { sessionId: "sess-cold-202" });
  assert.equal(sent.filter((s) => s.method === "POST").length, 1, "POST is sent exactly once");
  assert.equal(sent.filter((s) => s.method === "GET").length, 2, "GET reconciled pending -> ready");
  const postKey = sent[0].headers["idempotency-key"];
  assert.match(postKey, /^fixture-prepare\./);
  assert.match(sent[0].headers["x-request-id"], /^fxc-prep-/);
  assert.deepEqual(sent[0].body.acceptsStatuses, ["preparing"]);
  assert.equal(sent[1].headers["idempotency-key"], postKey);
  assert.equal(sent[2].headers["idempotency-key"], postKey);
  assert.equal(transport.prepareTraces.length, 1);
  assert.equal(transport.prepareTraces[0].outcome, "ready");
  assert.equal(transport.prepareTraces[0].reconcilePolls, 2);
  assert.equal(transport.prepareTraces[0].contentSource, "generated");
  assert.equal(LESSON_SHELL_PREPARE_REQUEST_TIMEOUT_MS, 45_000);
});

test("live lessonShell.prepare reconciles a timed-out POST via GET (late success, refusal, and 404 never replays POST)", async () => {
  const PARENT_SESSION = { userId: "parent-1", tenantId: "t-1", accessToken: "parent-bearer-SECRET" };
  const hangOnceThenGet = (getResponse) => {
    let now = 2_000_000;
    const methods = [];
    const transport = createHttpTransport({
      policy: { requestTimeoutMs: 25 },
      deps: {
        now: () => now,
        sleep: async (ms) => { now += ms; },
      },
      fetchImpl: async (_url, init) => {
        methods.push(init.method ?? "GET");
        if (init.method === "POST") {
          return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }));
        }
        return getResponse();
      },
    });
    // Force short POST timeout in test without changing the module constant by wrapping transport.send.
    const origSend = transport.send.bind(transport);
    transport.send = (url, init, opts = {}) =>
      origSend(url, init, { ...opts, policy: { ...(opts.policy ?? {}), requestTimeoutMs: 25 } });
    return { transport, methods };
  };

  // Case 1: late commit recovered via GET -> returns ready session with 1 POST only
  const lateOk = hangOnceThenGet(() =>
    new Response(JSON.stringify({ status: "ready", operationState: "ready", sessionId: "sess-late-ok", replayed: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
  const resOk = await buildLiveApi(BASE, {}, lateOk.transport).lessonShell.prepare(PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" });
  assert.deepEqual(resOk, { sessionId: "sess-late-ok" });
  assert.deepEqual(lateOk.methods, ["POST", "GET"]);

  // Case 2: late refusal surfaced clearly via GET -> fails with lesson_gate_failed and failedGates
  const lateRefused = hangOnceThenGet(() =>
    new Response(
      JSON.stringify({ error: "lesson_gate_failed", code: "lesson_gate_failed", operationState: "refused", failedGates: ["redteam-review"] }),
      { status: 503, headers: { "content-type": "application/json" } },
    ),
  );
  await assert.rejects(
    buildLiveApi(BASE, {}, lateRefused.transport).lessonShell.prepare(PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    /lesson-shell prepare failed: HTTP 503 lesson_gate_failed \(failedGates: redteam-review\)/,
  );
  assert.deepEqual(lateRefused.methods, ["POST", "GET"]);
  assert.equal(lateRefused.transport.prepareTraces[0].outcome, "refused");
  assert.deepEqual(lateRefused.transport.prepareTraces[0].failedGates, ["redteam-review"]);

  // Case 3: 404 after POST timeout -> server never saw the write; NEVER replays POST, preserves request-timeout
  const neverReceived = hangOnceThenGet(() =>
    new Response(JSON.stringify({ error: "prepare_operation_not_found", operationState: "not_found" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    }),
  );
  await assert.rejects(
    buildLiveApi(BASE, {}, neverReceived.transport).lessonShell.prepare(PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    (err) => err instanceof HttpRetryError && err.code === "request-timeout",
  );
  assert.deepEqual(neverReceived.methods, ["POST", "GET"]);
});

test("live lessonShell.prepare stops reconciliation immediately when AbortSignal cancels", async () => {
  const PARENT_SESSION = { userId: "parent-1", tenantId: "t-1", accessToken: "parent-bearer-SECRET" };
  const ctrl = new AbortController();
  const methods = [];
  const transport = createHttpTransport({
    signal: ctrl.signal,
    deps: {
      sleep: async (_ms, sig) => {
        ctrl.abort(new Error("lease cancelled"));
        if (sig?.aborted) throw sig.reason;
      },
    },
    fetchImpl: async (_url, init) => {
      methods.push(init.method ?? "GET");
      return new Response(JSON.stringify({ status: "preparing", operationState: "pending", retryAfterMs: 1_000 }), {
        status: 202,
        headers: { "content-type": "application/json" },
      });
    },
  });
  await assert.rejects(
    buildLiveApi(BASE, {}, transport).lessonShell.prepare(PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    (err) => err instanceof HttpRetryError && err.code === "cancelled",
  );
  assert.deepEqual(methods, ["POST"]);
  assert.equal(transport.prepareTraces[0].outcome, "cancelled");
});

test("session.completed_alpha refused lesson produces clear primaryFailure, blocked notification dependency, zero secrets in buildSanitizedDiagnostics", async () => {
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({
    FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN,
    MAESTRO_PRO_SUBJECT: "Science",
    GITHUB_RUN_ID: "46641084255",
    GITHUB_RUN_ATTEMPT: "1",
  });
  made.api.lessonShell.prepare = async () => {
    throw new Error("lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: redteam-review)");
  };
  const res = await runController(
    ...opts("converge", made.api, {
      env,
      platform: "web",
      only: ["parent.primary", "learner.alpha", "session.completed_alpha", "notification.destination_rows"],
    }),
  );
  assert.equal(res.manifest.readiness.status, "not-ready");
  assert.equal(entryOf(res.manifest, "session.completed_alpha").verification.status, "failed");
  assert.equal(entryOf(res.manifest, "notification.destination_rows").verification.status, "failed");
  assert.match(entryOf(res.manifest, "notification.destination_rows").verification.detail, /^blocked: session\.completed_alpha/);

  // Inject an email + secret token into a cloned report detail to verify
  // buildSanitizedDiagnostics scrubs them defensively before emission.
  const tainted = structuredClone(res);
  const alphaEntry = entryOf(tainted.manifest, "session.completed_alpha");
  alphaEntry.verification.detail += ` email=${PARENT_EMAIL} Bearer ${FIXTURE_TOKEN}`;

  const transport = createHttpTransport();
  transport.prepareTraces.push({
    requestId: "fxc-prep-diag001",
    upstreamRequestId: "srv-diag001",
    operationKey: "fixture-prepare.test-op",
    tutorSlug: "nova",
    elapsedMs: 18_420,
    httpStatus: 503,
    outcome: "refused",
    reconcilePolls: 0,
    safeReasonCodes: ["lesson_gate_failed"],
    failedGates: ["redteam-review"],
    contentSource: "generated",
  });
  const diag = buildSanitizedDiagnostics({
    result: tainted,
    transport,
    env,
    verb: "converge",
    platform: "web",
    namespace: "web-46641084255-1",
  });
  assert.equal(diag.schemaVersion, "aivo.staging-fixture-diagnostics/v1");
  assert.equal(diag.readinessStatus, "not-ready");
  assert.equal(diag.runId, "46641084255");
  assert.equal(diag.runAttempt, "1");
  assert.equal(diag.primaryFailure?.alias, "session.completed_alpha");
  assert.equal(diag.primaryFailure?.safeReasonCode, "lesson_gate_failed");
  assert.equal(diag.primaryFailure?.requestId, "fxc-prep-diag001");
  assert.deepEqual(diag.primaryFailure?.failedGates, ["redteam-review"]);
  assert.equal(diag.blockedDependencies.length, 1);
  assert.equal(diag.blockedDependencies[0].alias, "notification.destination_rows");
  assert.equal(diag.blockedDependencies[0].blockedBy, "session.completed_alpha");
  const serialized = JSON.stringify(diag);
  assert.ok(!serialized.includes(PARENT_EMAIL), "email must be redacted");
  assert.ok(!serialized.includes(PARENT_PW), "password must be redacted");
  assert.ok(!serialized.includes(FIXTURE_TOKEN), "fixture token must be redacted");
});

// ── Staging 1262: the refusal names its cause, and only a retryable one is tried again ──

const GATE_PARENT_SESSION = { userId: "parent-1", tenantId: "t-1", accessToken: "parent-bearer-SECRET" };
const VERDICT_ID = "rtv_0123456789abcdef01234567";
const gateRefusal = (over = {}) => ({
  error: "lesson_gate_failed",
  code: "lesson_gate_failed",
  operationState: "refused",
  retryable: false,
  failedGates: ["redteam-review"],
  requestId: "srv-req-1",
  verdictOutcome: "rejected",
  verdictSource: "cache_hit",
  reviewFailureReasons: ["grade_fit:low_confidence", "task_stimulus_fit:low_confidence"],
  verdictId: VERDICT_ID,
  lessonDigestPrefix: "0a1b2c3d4e5f",
  contentSource: "authored",
  scriptRetired: false,
  fallbacksTried: [],
  ...over,
});
const postsOf = (sent) => sent.filter((s) => s.method === "POST");

test("a refusal marked retryable: false is sent once and the failure line carries the diagnosis", async () => {
  const t = fakeTransport([json200(gateRefusal(), 503)]);
  const live = buildLiveApi(BASE, {}, t.transport).lessonShell;
  let caught;
  await assert.rejects(live.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }), (err) => {
    caught = err;
    return true;
  });
  assert.ok(caught instanceof PrepareRefusedError);
  assert.equal(caught.code, "lesson_gate_failed");
  assert.equal(caught.diagnosis.retryable, false);
  assert.equal(postsOf(t.sent).length, 1, "a refusal the server calls final is not sent again");
  assert.match(caught.message, /HTTP 503 lesson_gate_failed \(failedGates: redteam-review\)/);
  assert.match(caught.message, /retryable: false; verdict: rejected \(cache_hit\)/);
  assert.match(caught.message, /reasons: grade_fit:low_confidence, task_stimulus_fit:low_confidence/);
  assert.match(caught.message, new RegExp(`verdictId: ${VERDICT_ID}; digest: 0a1b2c3d4e5f; content: authored`));
  assert.doesNotMatch(caught.message, /attempt \d of/);
  assert.equal(t.transport.prepareTraces.length, 1);
  assert.equal(t.transport.prepareTraces[0].attempt, 1);
  assert.equal(t.transport.prepareTraces[0].refusal.verdictId, VERDICT_ID);
});

test("a refusal without a retryable field is never retried", async () => {
  const body = gateRefusal();
  delete body.retryable;
  const t = fakeTransport([json200(body, 503)]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    /lesson_gate_failed/,
  );
  assert.equal(postsOf(t.sent).length, 1);
});

test("a refusal marked retryable: true is tried at most twice more, each under a new Idempotency-Key and request id", async () => {
  const unavailable = gateRefusal({
    retryable: true,
    verdictOutcome: "unavailable_refused",
    verdictSource: "fresh_review",
    reviewFailureReasons: ["reviewer_unavailable"],
    verdictId: null,
  });
  const t = fakeTransport([json200(unavailable, 503)]);
  const before = t.elapsed();
  await assert.rejects(
    buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    (err) => err instanceof PrepareRefusedError && /\[attempt 3 of 3\]/.test(err.message),
  );
  const posts = postsOf(t.sent);
  assert.equal(LESSON_SHELL_PREPARE_GATE_RETRIES, 2);
  assert.equal(posts.length, 3, "one attempt plus two retries, then it stops");
  assert.equal(new Set(posts.map((p) => p.idempotencyKey)).size, 3, "a retry is a new operation, never a replay");
  assert.equal(new Set(posts.map((p) => p.requestId)).size, 3);
  assert.ok(posts.every((p) => /^fixture-prepare\./.test(p.idempotencyKey)));
  assert.equal(t.sent.filter((s) => s.method === "GET").length, 0, "a definite refusal needs no reconcile read");
  const waited = LESSON_SHELL_PREPARE_GATE_RETRY_WAIT_MS.reduce((a, b) => a + b, 0);
  assert.ok(t.elapsed() - before >= waited, "it waits between attempts");
  assert.deepEqual(t.transport.prepareTraces.map((trace) => trace.attempt), [1, 2, 3]);
  assert.ok(t.transport.prepareTraces.every((trace) => trace.outcome === "refused"));
});

test("a retryable refusal followed by a served lesson converges on the second attempt", async () => {
  const t = fakeTransport([
    json200(gateRefusal({ retryable: true, scriptRetired: true, contentSource: "generated", fallbacksTried: ["authored"] }), 503),
    json200({ status: "ready", sessionId: "sess-second", contentSource: "generated" }),
  ]);
  const prepared = await buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" });
  assert.deepEqual(prepared, { sessionId: "sess-second" });
  assert.equal(postsOf(t.sent).length, 2);
  assert.deepEqual(t.transport.prepareTraces.map((trace) => trace.outcome), ["refused", "ready"]);
});

// Staging 1281: a 503 "preparing" answer stocks the subject in the background
// (learning-svc lesson-shell), so the controller asks again once it may be ready.
const preparingRefusal = (over = {}) => ({
  error: "lesson_generation_unavailable",
  code: "lesson_generation_unavailable",
  retryable: true,
  state: "preparing",
  reason: "fresh_deadline_exceeded",
  serveState: { contentSource: null },
  ...over,
});

test("a retryable 503 preparing answer is asked again after fill-sized waits and converges once the reserve serves", async () => {
  const t = fakeTransport([
    json200(preparingRefusal(), 503),
    json200({ status: "ready", sessionId: "sess-reserve", contentSource: "generated" }),
  ]);
  const before = t.elapsed();
  const prepared = await buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" });
  assert.deepEqual(prepared, { sessionId: "sess-reserve" });
  const posts = postsOf(t.sent);
  assert.equal(posts.length, 2);
  assert.equal(new Set(posts.map((p) => p.idempotencyKey)).size, 2, "a retry is a new operation, never a replay");
  assert.ok(t.elapsed() - before >= LESSON_SHELL_PREPARE_PREPARING_RETRY_WAIT_MS[0], "it waits long enough for a background fill");
  assert.deepEqual(t.transport.prepareTraces.map((trace) => trace.outcome), ["refused", "ready"]);
});

test("a preparing answer that never serves stops after the same ceiling and keeps the server's reason", async () => {
  const t = fakeTransport([json200(preparingRefusal(), 503)]);
  const before = t.elapsed();
  await assert.rejects(
    buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    (err) =>
      err instanceof PrepareRefusedError &&
      err.code === "lesson_generation_unavailable" &&
      /\[attempt 3 of 3\]/.test(err.message) &&
      /reason: fresh_deadline_exceeded/.test(err.message),
  );
  assert.equal(postsOf(t.sent).length, 1 + LESSON_SHELL_PREPARE_GATE_RETRIES);
  const waited = LESSON_SHELL_PREPARE_PREPARING_RETRY_WAIT_MS.reduce((a, b) => a + b, 0);
  assert.ok(t.elapsed() - before >= waited);
});

test("a generation refusal is final unless it is a retryable 503 that says preparing", async () => {
  for (const [body, status] of [
    [preparingRefusal({ retryable: false }), 503],
    [preparingRefusal({ state: undefined }), 503],
    [preparingRefusal(), 409],
  ]) {
    const t = fakeTransport([json200(body, status)]);
    await assert.rejects(
      buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
      /lesson_generation_unavailable/,
    );
    assert.equal(postsOf(t.sent).length, 1, JSON.stringify({ status, retryable: body.retryable, state: body.state ?? null }));
  }
});

test("only lesson_gate_failed and a 503 preparing answer are retried: a retryable-looking 409 quarantine is sent once", async () => {
  const t = fakeTransport([json200({ error: "content_quarantined", code: "content_quarantined", retryable: true }, 409)]);
  await assert.rejects(
    buildLiveApi(BASE, {}, t.transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" }),
    /HTTP 409 content_quarantined/,
  );
  assert.equal(postsOf(t.sent).length, 1);
});

test("a refusal seen through the reconcile read is retried the same way, and the timed-out POST is never replayed", async () => {
  let now = 3_000_000;
  const sent = [];
  let posts = 0;
  const transport = createHttpTransport({
    deps: { now: () => now, sleep: async (ms) => { now += ms; } },
    fetchImpl: async (_url, init) => {
      const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
      const method = init.method ?? "GET";
      sent.push({ method, key: headers["idempotency-key"] });
      if (method === "POST") {
        posts += 1;
        if (posts === 1) {
          return new Response(JSON.stringify({ status: "preparing", operationState: "pending", retryAfterMs: 500 }), {
            status: 202,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ status: "ready", sessionId: "sess-after-late-refusal" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify(gateRefusal({ retryable: true, verdictOutcome: "unavailable_refused", reviewFailureReasons: ["reviewer_unavailable"] })), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    },
  });
  const prepared = await buildLiveApi(BASE, {}, transport).lessonShell.prepare(GATE_PARENT_SESSION, { learnerId: "l-1", tutorSlug: "nova" });
  assert.deepEqual(prepared, { sessionId: "sess-after-late-refusal" });
  assert.deepEqual(sent.map((s) => s.method), ["POST", "GET", "POST"]);
  assert.equal(sent[1].key, sent[0].key, "the reconcile read belongs to the first operation");
  assert.notEqual(sent[2].key, sent[0].key, "the retry is a new operation");
});

test("parsePrepareRefusal keeps codes only: free text, oversized lists and malformed ids are dropped", () => {
  const parsed = parsePrepareRefusal({
    retryable: "yes",
    verdictOutcome: "rejected",
    verdictSource: "a sentence with spaces",
    reviewFailureReasons: ["grade_fit:low_confidence", "The learner Ada wrote 3/4", 7, ...Array.from({ length: 20 }, (_, i) => `code_${i}`)],
    verdictId: "not-a-verdict-id",
    lessonDigestPrefix: "0a1b2c3d4e5f6789",
    contentSource: "authored",
    fallbacksTried: ["authored", "<script>"],
    scriptRetired: "true",
  });
  assert.equal(parsed.retryable, null);
  assert.equal(parsed.verdictOutcome, "rejected");
  assert.equal(parsed.verdictSource, null);
  assert.equal(parsed.reviewFailureReasons.length, 8);
  assert.ok(parsed.reviewFailureReasons.every((code) => /^[A-Za-z0-9_.:-]+$/.test(code)));
  assert.equal(parsed.verdictId, null);
  assert.equal(parsed.lessonDigestPrefix, null);
  assert.deepEqual(parsed.fallbacksTried, ["authored"]);
  assert.equal(parsed.scriptRetired, null);
  assert.deepEqual(parsePrepareRefusal(null).reviewFailureReasons, []);
  assert.equal(describePrepareRefusal(parsePrepareRefusal({ retryable: true })), "", "a body from before the contract adds nothing to the line");
});

test("a lesson_generation_unavailable refusal carries the server's reason into the line and the hint", () => {
  // The 2026-12-05 seed preflight saw only "HTTP 503 lesson_generation_unavailable" with four
  // stored lessons ready; the body's reason (why fresh generation failed) was dropped.
  const body = {
    error: "lesson_generation_unavailable",
    code: "lesson_generation_unavailable",
    retryable: true,
    state: "preparing",
    reason: "fresh_deadline_exceeded",
    serveState: { contentSource: null },
  };
  const parsed = parsePrepareRefusal(body);
  assert.equal(parsed.code, "lesson_generation_unavailable");
  assert.equal(parsed.reason, "fresh_deadline_exceeded");
  assert.equal(parsed.state, "preparing");
  assert.equal(describePrepareRefusal(parsed), "retryable: true; reason: fresh_deadline_exceeded (preparing)");
  const hint = prepareRefusalHint([], parsed);
  assert.match(hint, /did not answer within LESSON_FRESH_DEADLINE_MS/);
  assert.match(hint, /no ready stored lesson matched this request/);
  assert.match(prepareRefusalHint([], parsePrepareRefusal({ ...body, reason: "ai_unreachable" })), /could not reach ai-svc/);
  assert.match(prepareRefusalHint([], parsePrepareRefusal({ ...body, reason: "grounding_gate_failed" })), /failed a deterministic check/);
  assert.match(prepareRefusalHint([], parsePrepareRefusal({ ...body, reason: "no_generated_lesson" })), /content selection ended without a generated lesson/);
  // A reason that is not code-shaped is dropped, and an unknown code is shown without a guessed hint.
  assert.equal(parsePrepareRefusal({ ...body, reason: "Ada could not be reached" }).reason, null);
  const unknown = parsePrepareRefusal({ ...body, reason: "something_new" });
  assert.match(describePrepareRefusal(unknown), /reason: something_new/);
  assert.equal(prepareRefusalHint([], unknown), null);
  // The same reason on another refusal code gets no generation hint.
  const paused = parsePrepareRefusal({ code: "lesson_generation_paused", retryable: true, state: "paused", reason: "ai_unreachable" });
  assert.equal(prepareRefusalHint([], paused), null);
});

test("prepareRefusalHint tells an operator which of the four causes this is", () => {
  const gates = ["redteam-review"];
  const hintOf = (over, g = gates) => prepareRefusalHint(g, parsePrepareRefusal(gateRefusal(over)));
  assert.match(
    hintOf({ verdictOutcome: "unavailable_refused", reviewFailureReasons: ["reviewer_unavailable"], verdictId: null }),
    /returned no verdict.*review-call/,
  );
  assert.match(hintOf({ verdictOutcome: "passed", reviewFailureReasons: ["reviewer_independence_violated"] }), /shares a model family/);
  assert.match(hintOf({}), /named no fault but answered below the confidence threshold/);
  assert.match(hintOf({ reviewFailureReasons: ["grade_fit", "task_stimulus_fit:low_confidence"] }), /named a fault in the authored lesson/);
  assert.match(
    hintOf({ reviewFailureReasons: ["grade_fit"], contentSource: "generated", scriptRetired: true, fallbacksTried: ["authored"] }),
    /named a fault in this lesson.*withdrawn.*authored fallback was tried through the same gate and refused too/,
  );
  assert.match(hintOf({ verdictOutcome: null, verdictSource: "not_invoked", reviewFailureReasons: [], verdictId: null }, ["readability"]), /gate\(s\) outside the review failed \(readability\)/);
  assert.match(prepareRefusalHint(gates, parsePrepareRefusal({ failedGates: gates, retryable: true })), /predates the refusal contract/);
  assert.equal(prepareRefusalHint(gates, undefined), null);
});

test("prepareRefusalHint names what to fix when the review threw before a verdict (staging 1265)", () => {
  const gates = ["redteam-review"];
  const thrown = (reasons) =>
    prepareRefusalHint(
      gates,
      parsePrepareRefusal(gateRefusal({ verdictOutcome: null, verdictSource: "not_invoked", verdictId: null, reviewFailureReasons: reasons })),
    );
  assert.match(thrown(["review_not_completed"]), /the review did not complete: read learning-svc logs/);
  assert.match(
    thrown(["review_not_completed", "review_error:verdict_secret_missing"]),
    /no verdict signing secret.*no retry can pass.*AIVO_REDTEAM_VERDICT_SECRET.*aivo-staging\/test-bridge/,
  );
  assert.match(thrown(["review_not_completed", "review_error:independence:same_model_family"]), /refused on independence before any review ran/);
  for (const stage of ["verdict_cache_read:42501", "verdict_cache_write", "certified_verdict_read:42P01"]) {
    assert.match(thrown(["review_not_completed", `review_error:${stage}`]), /could not read or write the verdict.*0467 and 0471/);
  }
  assert.match(thrown(["review_not_completed", "review_error:internal:TypeError"]), /threw before a verdict \(error class above\)/);
  // The class code survives the parser and the one-line description unredacted.
  const parsed = parsePrepareRefusal(
    gateRefusal({ verdictOutcome: null, verdictSource: "not_invoked", verdictId: null, reviewFailureReasons: ["review_not_completed", "review_error:independence:shared_lineage_unmitigated"] }),
  );
  assert.match(describePrepareRefusal(parsed), /reasons: review_not_completed, review_error:independence:shared_lineage_unmitigated/);
});

test("the sanitized diagnostics carry the refusal codes, the attempt count and the hint, unredacted and without secrets", async () => {
  const made = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const t = fakeTransport([json200(gateRefusal(), 503)]);
  const live = buildLiveApi(BASE, {}, t.transport).lessonShell;
  made.api.lessonShell.prepare = (session, input) => live.prepare(GATE_PARENT_SESSION, input);
  const res = await runController(
    ...opts("converge", made.api, {
      env,
      platform: "web",
      only: ["parent.primary", "learner.alpha", "session.completed_alpha", "notification.destination_rows"],
    }),
  );
  assert.equal(entryOf(res.manifest, "session.completed_alpha").verification.status, "failed");
  const diag = buildSanitizedDiagnostics({ result: res, transport: t.transport, env, verb: "converge", platform: "web", namespace: "web-1-1" });
  const pf = diag.primaryFailure;
  assert.equal(pf.alias, "session.completed_alpha");
  assert.equal(pf.safeReasonCode, "lesson_gate_failed");
  assert.deepEqual(pf.failedGates, ["redteam-review"]);
  assert.equal(pf.prepareAttempts, 1);
  assert.equal(pf.refusal.retryable, false);
  assert.equal(pf.refusal.verdictOutcome, "rejected");
  assert.equal(pf.refusal.verdictSource, "cache_hit");
  assert.equal(pf.refusal.verdictId, VERDICT_ID, "a verdict id is a code, not a token: it must survive the sanitizer");
  assert.equal(pf.refusal.lessonDigestPrefix, "0a1b2c3d4e5f");
  assert.deepEqual(pf.refusal.reviewFailureReasons, ["grade_fit:low_confidence", "task_stimulus_fit:low_confidence"]);
  assert.match(pf.hint, /below the confidence threshold/);
  // The console line is the manifest detail, printed whole; the diagnostics
  // `detail` is capped at 200 characters, which is why the codes travel in
  // the structured `refusal` field above.
  assert.ok(entryOf(res.manifest, "session.completed_alpha").verification.detail.includes(`verdictId: ${VERDICT_ID}`));
  assert.ok(pf.detail.length <= 201);
  assert.ok(!pf.detail.includes("[redacted]"), "no part of the diagnosis reads as a token to the sanitizer");
  assert.equal(diag.prepareTraces[0].refusal.verdictId, VERDICT_ID);
  const serialized = JSON.stringify(diag);
  assert.ok(!serialized.includes(FIXTURE_TOKEN));
  assert.ok(!serialized.includes(PARENT_PW));
  assert.ok(!serialized.includes("parent-bearer-SECRET"));
});

// ─────────────────────────────────────────────────────────────────────────────
// Bug 2 — learner.iep_canonical: the mobile IEP wizard writes CANONICAL IEP,
// whose draft open admits only the learner's ACTIVE case manager. Preflight
// proves the same teacher routes the flow uses (chooser + draft open) and
// fails on the refusal states the device would otherwise land on.
// ─────────────────────────────────────────────────────────────────────────────
test("learner.iep_canonical: canonical plan/draft state is RE-ARMED, never classified repeatable", () => {
  assert.ok(REARMED_RESOURCES["learner.iep_canonical.iep"], "canonical IEP plan/draft persists — the controller must re-arm it");
  assert.equal(REPEATABLE_LEASE_RESOURCES["learner.iep_canonical.iep"], undefined);
  // The legacy learner.alpha.iep domain is never re-armed; whether it is still
  // leased at all (transitional) is enforced by the exactly-one-map guard.
  assert.equal(REARMED_RESOURCES["learner.alpha.iep"], undefined);
  assert.deepEqual(ALIAS_WRITE_LEASES["learner.iep_canonical"], ["learner.iep_canonical.iep"]);
  assert.deepEqual(ALIAS_ENV_BRIDGE["learner.iep_canonical"], [{ env: "MAESTRO_IEP_LEARNER_ID", secret: false, perPlatform: true }]);
});

test("learner.iep_canonical: converge creates ONE teacher-tenant learner + case-manager plan PER PLATFORM, verifies each draft opens, and bridges MAESTRO_IEP_LEARNER_ID per platform", async () => {
  const { calls, state, first, api, env } = await convergedFixture();
  const entry = entryOf(first.manifest, "learner.iep_canonical");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.match(entry.verification.detail, /opens the canonical IEP draft for android .* \(HTTP 201\), ios .* \(HTTP 201\)/);
  const android = state.iepSchoolLearners.get("IEP Canonical E2E Android");
  const ios = state.iepSchoolLearners.get("IEP Canonical E2E iOS");
  assert.ok(android && ios);
  assert.notEqual(android.id, ios.id, "the two lanes of one run never share a plan");
  assert.equal(entry.resolvedIds.androidLearnerId, android.id);
  assert.equal(entry.resolvedIds.iosLearnerId, ios.id);
  assert.equal(first.manifest.resolvedEnv.MAESTRO_IEP_LEARNER_ID_ANDROID, android.id);
  assert.equal(first.manifest.resolvedEnv.MAESTRO_IEP_LEARNER_ID_IOS, ios.id);
  assert.equal(first.manifest.resolvedEnv.MAESTRO_IEP_LEARNER_ID, undefined, "only the platform-qualified names are in the manifest");
  assert.deepEqual(calls.iepCaseManager.map((c) => c.learnerId).sort(), [android.id, ios.id].sort());
  assert.ok(calls.teacherClassroom.filter((c) => c.schoolLearnerName && !c.learnerId).length === 2);

  // The drafts the first run opened are archived by the next converge: the
  // wizard starts from an empty plan every run, on the same learners.
  const firstPlans = [state.iepPlans.get(android.id).id, state.iepPlans.get(ios.id).id];
  const second = await runController(...opts("converge", api, { env }));
  const again = entryOf(second.manifest, "learner.iep_canonical");
  assert.equal(again.verification.status, "verified", again.verification.detail);
  assert.notEqual(state.iepPlans.get(android.id).id, firstPlans[0], "re-armed onto a fresh plan");
  assert.notEqual(state.iepPlans.get(ios.id).id, firstPlans[1], "re-armed onto a fresh plan");
  assert.equal(again.resolvedIds.androidLearnerId, android.id, "the same learner is reused");
});

test("learner.iep_canonical: a platform lane's preflight judges only its own adopted learner", async () => {
  const { api, calls, first, env } = await convergedFixture();
  const iosId = first.manifest.resolvedEnv.MAESTRO_IEP_LEARNER_ID_IOS;
  calls.iepOpenDraft.length = 0;
  const r = await runController(...opts("preflight", api, { env: { ...env, MAESTRO_IEP_LEARNER_ID: iosId }, platform: "ios" }));
  const entry = entryOf(r.manifest, "learner.iep_canonical");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.iepOpenDraft.map((c) => c.learnerId), [iosId]);
  assert.match(entry.verification.detail, /ios .* \(HTTP 200\)/, "the in-lane open resumes the converged draft");
});

for (const [status, code, detail] of [
  [403, "IEP_CAPABILITY_REQUIRED", /not the learner's active case manager/],
  [404, "no_plan_head", /no canonical plan head/],
  [409, "plan_in_force", /refusal, not an empty draft/],
  [409, "draft_under_review", /refusal, not an empty draft/],
]) {
  test(`learner.iep_canonical: a draft open answering ${status} ${code} FAILS preflight (never accepted as ready)`, async () => {
    const { api, state, env } = await convergedFixture();
    state.iepDraftRefusal = { status, code };
    const r = await runController(...opts("preflight", api, { env }));
    const entry = entryOf(r.manifest, "learner.iep_canonical");
    assert.equal(entry.verification.status, "failed");
    assert.match(entry.verification.detail, new RegExp(`HTTP ${status} ${code}`));
    assert.match(entry.verification.detail, detail);
    assert.equal(r.manifest.resolvedEnv.MAESTRO_IEP_LEARNER_ID_ANDROID, undefined, "an unverified alias bridges nothing");
    assert.equal(r.manifest.resolvedEnv.MAESTRO_IEP_LEARNER_ID_IOS, undefined, "an unverified alias bridges nothing");
  });
}

test("learner.iep_canonical: a refused draft open does NOT block the shared converge (lane-scoped), but blocks the iep lane's preflight", async () => {
  assert.equal(aliasBlocksVerb("converge", "learner.iep_canonical"), false);
  assert.equal(aliasBlocksVerb("converge", "learner.alpha"), true, "every other selected alias still blocks converge");
  assert.equal(aliasBlocksVerb("preflight", "learner.iep_canonical"), true);
  assert.equal(aliasBlocksVerb("provision", "learner.iep_canonical"), true);

  const { api, state, env } = await convergedFixture();
  state.iepDraftRefusal = { status: 403, code: "IEP_CAPABILITY_REQUIRED" };
  const shared = await runController(...opts("converge", api, { env }));
  assert.equal(entryOf(shared.manifest, "learner.iep_canonical").verification.status, "failed");
  assert.equal(
    shared.blockingFailures.filter((f) => f.alias === "learner.iep_canonical").length,
    0,
    "the shared converge reports it; it never blocks every lane of the run",
  );
  assert.ok(!shared.manifest.readiness.failedAliases.includes("learner.iep_canonical"));
  assert.ok(shared.failures.some((f) => f.alias === "learner.iep_canonical"), "still recorded honestly in the manifest");

  const lane = await runController(...opts("preflight", api, { env }));
  assert.ok(
    lane.blockingFailures.some((f) => f.alias === "learner.iep_canonical" && /IEP_CAPABILITY_REQUIRED/.test(f.detail)),
    "the lane that runs iep-lifecycle stops before Maestro",
  );
});

test("learner.iep_canonical: a chooser that does not offer the learner fails preflight", async () => {
  const { api, state, env } = await convergedFixture();
  for (const plan of state.iepPlans.values()) plan.caseManagerId = "someone-else";
  const r = await runController(...opts("preflight", api, { env }));
  const entry = entryOf(r.manifest, "learner.iep_canonical");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /chooser offers no "IEP Canonical E2E Android"/);
});

// ── D3 (Deploy — Staging #1282): the web lane's Clerk test recipient ────────
const CLERK_COLLAB_EMAIL = "e2e-clerk-collab-8fecbfa1c523e401+clerk_test@aivolearning.com";
const CLERK_COLLAB_ONLY = ["parent.primary", "learner.collaboration", "invite.collaboration_existing_account"];
const clerkCollabEnv = (extra = {}) => plantedEnv({ E2E_STAGING_COLLAB_CLERK_TEST: "1", ...extra });
/** A fake clerk-state read: the seeded account in one tenant whose door is `door`. */
function attachClerkPosture(api, calls, door, { holders = 1 } = {}) {
  api.fixtures.clerkAccountPosture = async (email) => {
    const seeded = calls.seedAccount.some((input) => input.email === email);
    const users = seeded
      ? Array.from({ length: holders }, (_, i) => ({ userId: `user-clerk-collab-${i}`, tenantId: "tenant-fixture", role: "CAREGIVER", deactivated: false }))
      : [];
    return { users, tenants: [{ id: "tenant-fixture", authProvider: door, status: "active" }] };
  };
}

test("D3: with the Clerk test recipient requested, converge seeds the +clerk_test account and verifies its tenant door", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachClerkPosture(api, calls, "dual");
  const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.resolvedIds.recipientEmail, CLERK_COLLAB_EMAIL);
  assert.equal(entry.resolvedIds.recipientClerkTestAddress, "true");
  assert.equal(entry.resolvedIds.recipientUserId, "user-clerk-collab-0");
  assert.equal(entry.resolvedIds.recipientTenantDoor, "dual");
  assert.deepEqual(
    calls.seedAccount.filter((input) => input.email === CLERK_COLLAB_EMAIL).map((input) => [input.role, input.verifyEmail]),
    [["CAREGIVER", true]],
  );
  assert.equal(calls.createCollab.at(-1).email, CLERK_COLLAB_EMAIL, "the invitation is addressed to the Clerk test recipient");
});

for (const [door, label] of [["legacy", "legacy"], [null, "unset"]]) {
  test(`D3: a recipient whose tenant door is ${label} is refused by name and no invitation is minted`, async () => {
    const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
    attachClerkPosture(api, calls, door);
    const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
    const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
    assert.equal(verification.status, "failed");
    assert.match(verification.detail, new RegExp(`collab-recipient-tenant-refuses-clerk: the recipient's tenant door is ${label}`));
    assert.equal(calls.createCollab.filter((c) => c.email === CLERK_COLLAB_EMAIL).length, 0);
  });
}

/** A fake pin: records the call and, unless `sticks` is false, moves the fake tenant's door. */
function attachDoorPin(api, calls, { startDoor, sticks = true }) {
  let door = startDoor;
  calls.pinTenantDoor = [];
  attachClerkPosture(api, calls, door);
  const read = api.fixtures.clerkAccountPosture;
  api.fixtures.clerkAccountPosture = async (email) => {
    const posture = await read(email);
    return { ...posture, tenants: posture.tenants.map((t) => ({ ...t, authProvider: door })) };
  };
  api.fixtures.pinTenantDoor = async (email, to) => {
    calls.pinTenantDoor.push({ email, to });
    if (sticks) door = to;
  };
}

test("D3 pin: converge opens a legacy recipient tenant to dual, reads the door again, and records the pin", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachDoorPin(api, calls, { startDoor: "legacy" });
  const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.deepEqual(calls.pinTenantDoor, [{ email: CLERK_COLLAB_EMAIL, to: "dual" }]);
  assert.equal(entry.resolvedIds.recipientTenantDoor, "dual");
  assert.equal(entry.resolvedIds.recipientTenantDoorOpened, "true");
});

test("D3 pin: a pin that does not take effect is still refused by name and no invitation is minted", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachDoorPin(api, calls, { startDoor: "legacy", sticks: false });
  const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(verification.status, "failed");
  assert.match(verification.detail, /collab-recipient-tenant-refuses-clerk: the recipient's tenant door is legacy/);
  assert.equal(calls.pinTenantDoor.length, 1);
  assert.equal(calls.createCollab.filter((c) => c.email === CLERK_COLLAB_EMAIL).length, 0);
});

test("D3 pin: a pin the fixture refuses is named", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachDoorPin(api, calls, { startDoor: "legacy" });
  api.fixtures.pinTenantDoor = async () => { throw new Error("HTTP 404 no such user/tenant"); };
  const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(verification.status, "failed");
  assert.match(verification.detail, /collab-recipient-tenant-pin-refused: .*HTTP 404/);
});

for (const door of ["dual", "clerk"]) {
  test(`D3 pin: a recipient tenant already on ${door} is never pinned`, async () => {
    const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
    attachDoorPin(api, calls, { startDoor: door });
    const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
    const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
    assert.equal(entry.verification.status, "verified", entry.verification.detail);
    assert.equal(calls.pinTenantDoor.length, 0);
    assert.equal(entry.resolvedIds.recipientTenantDoor, door);
    assert.equal(entry.resolvedIds.recipientTenantDoorOpened, undefined);
  });
}

test("D3 pin: a read-only verb never pins; a legacy door found at preflight is refused by name", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachDoorPin(api, calls, { startDoor: "dual" });
  await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  attachDoorPin(api, calls, { startDoor: "legacy" });
  const result = await runController(...opts("preflight", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(calls.pinTenantDoor.length, 0);
  assert.equal(verification.status, "failed");
  assert.match(verification.detail, /collab-recipient-tenant-refuses-clerk: the recipient's tenant door is legacy/);
});

test("D3: two active accounts at the recipient address are refused by name", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachClerkPosture(api, calls, "dual", { holders: 2 });
  const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  assert.match(entryOf(result.manifest, "invite.collaboration_existing_account").verification.detail, /collab-recipient-account-ambiguous/);
});

test("D3: without the clerk-state read the recipient is refused by name, never assumed", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const result = await runController(...opts("converge", api, { env: clerkCollabEnv(), only: CLERK_COLLAB_ONLY }));
  const verification = entryOf(result.manifest, "invite.collaboration_existing_account").verification;
  assert.equal(verification.status, "failed");
  assert.match(verification.detail, /collab-recipient-posture-unreadable/);
});

test("D3: a configured recipient that is not a +clerk_test address is refused by name", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachClerkPosture(api, calls, "dual");
  const env = clerkCollabEnv({ E2E_STAGING_COLLAB_EMAIL: derive(PARENT_EMAIL, "someone-else") });
  const result = await runController(...opts("converge", api, { env, only: CLERK_COLLAB_ONLY }));
  assert.match(entryOf(result.manifest, "invite.collaboration_existing_account").verification.detail, /collab-recipient-not-clerk-test-address/);
});

test("D3: without the opt-in the recipient address and behaviour are unchanged", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true } });
  attachClerkPosture(api, calls, "legacy");
  const result = await runController(...opts("converge", api, { only: CLERK_COLLAB_ONLY }));
  const entry = entryOf(result.manifest, "invite.collaboration_existing_account");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.resolvedIds.recipientEmail, COLLAB_EMAIL);
  assert.equal(entry.resolvedIds.recipientClerkTestAddress, undefined);
  assert.equal(calls.seedAccount.filter((input) => input.email.includes("+clerk_test")).length, 0);
});

// ─────────────────────────────────────────────────────────────────────────────
// lesson.servable: a reviewed lesson is stocked before a journey opens one
// ─────────────────────────────────────────────────────────────────────────────

test("lesson.servable: a stocked reserve verifies without opening a lesson and publishes the tutor slug", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 3 } } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-1", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.resolvedIds.tutorSlug, "nova");
  assert.equal(entry.action, "reused");
  assert.deepEqual(calls.lessonReserveDepth.map((c) => c.atLeast), [undefined], "one plain read, no wait");
  assert.equal(calls.lessonShellPrepare.filter((c) => c.tutorSlug === "nova").length, calls.lessonShellComplete.length, "no lesson was opened for the reserve");
  assert.deepEqual(result.blockingFailures, []);
});

test("lesson.servable: an empty reserve is refilled through one ordinary lesson start, then waited on (staging 1269 to 1286)", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 2 } } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const first = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-2", only: WEB_LANE_ALIASES }));
  const entry = entryOf(first.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.equal(entry.action, "reset");
  const waited = calls.lessonReserveDepth.at(-1);
  assert.equal(waited.atLeast, 2);
  assert.equal(waited.waitSeconds, 360);
  const opened = calls.lessonShellPrepare.at(-1);
  assert.deepEqual({ tutorSlug: opened.tutorSlug, mode: opened.mode, startFresh: opened.startFresh }, { tutorSlug: "nova", mode: "lesson", startFresh: true });
});

test("lesson.servable: abandons its prepare session before waiting for reserve depth", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 2 } } });
  const order = [];
  const abandoned = [];
  let servableStarted = false;
  const realDepth = api.fixtures.lessonReserveDepth;
  api.fixtures.lessonReserveDepth = async (input) => {
    const depth = await realDepth(input);
    if (input.atLeast === undefined) {
      servableStarted = true;
      order.push("depth-initial");
    } else {
      order.push("depth-wait");
    }
    return depth;
  };
  const realPrepare = api.lessonShell.prepare;
  api.lessonShell.prepare = async (session, input) => {
    const prepared = await realPrepare(session, input);
    if (!servableStarted) return prepared;
    order.push("prepare");
    return { ...prepared, sessionId: "servable-prepare-session" };
  };
  api.lessonShell.abandon = async (_session, sessionId) => {
    abandoned.push(sessionId);
    order.push(`abandon:${sessionId}`);
    return { ok: true };
  };
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-abandon-order", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "verified");
  assert.deepEqual(abandoned, ["servable-prepare-session"]);
  assert.equal(order.filter((event) => event.startsWith("abandon:")).length, 1);
  assert.ok(order.indexOf("abandon:servable-prepare-session") < order.indexOf("depth-wait"), order.join(" -> "));
});

test("lesson.servable: an abandon failure annotates detail without changing either verdict", async () => {
  const run = async (reserveDepthAfterRefill, abandonResult) => {
    const { api } = makeFakeApi({
      capabilities: { fixtures: true },
      seed: { state: { reserveDepth: 0, reserveDepthAfterRefill } },
    });
    api.lessonShell.abandon = async () => {
      if (abandonResult === "throw") throw new Error("abandon transport failed");
      return { ok: abandonResult };
    };
    const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
    const result = await runController(...opts("converge", api, {
      env,
      platform: "web",
      namespace: `web-515151-abandon-${reserveDepthAfterRefill}-${String(abandonResult)}`,
      only: WEB_LANE_ALIASES,
    }));
    return entryOf(result.manifest, "lesson.servable").verification;
  };

  for (const [reserveDepth, expectedStatus] of [[2, "verified"], [1, "failed"]]) {
    const abandoned = await run(reserveDepth, true);
    const notAbandoned = await run(reserveDepth, false);
    assert.equal(abandoned.status, expectedStatus);
    assert.equal(notAbandoned.status, abandoned.status);
    assert.doesNotMatch(abandoned.detail, /Prepare session NOT abandoned\./);
    assert.match(notAbandoned.detail, /Prepare session NOT abandoned\./);
  }

  const thrown = await run(2, "throw");
  assert.equal(thrown.status, "verified");
  assert.match(thrown.detail, /Prepare session NOT abandoned\./);
});

test("lesson.servable: a refused prepare has no session to abandon", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 1 } } });
  const realDepth = api.fixtures.lessonReserveDepth;
  let servableStarted = false;
  api.fixtures.lessonReserveDepth = async (input) => {
    if (input.atLeast === undefined) servableStarted = true;
    return realDepth(input);
  };
  const realPrepare = api.lessonShell.prepare;
  api.lessonShell.prepare = async (session, input) => {
    if (servableStarted) {
      throw new Error("lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: objective_drift) [requestId=req-515156]");
    }
    return realPrepare(session, input);
  };
  let abandonCalls = 0;
  api.lessonShell.abandon = async () => {
    abandonCalls += 1;
    return { ok: true };
  };
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-refused-prepare", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /last refusal: lesson_gate_failed objective_drift \[requestId=req-515156\]/);
  assert.doesNotMatch(entry.verification.detail, /Prepare session NOT abandoned\./);
  assert.equal(abandonCalls, 0);
});

test("lesson.servable: a reserve that stays below the floor fails the alias by name, with the lesson start's own refusal", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 1 } } });
  const realPrepare = api.lessonShell.prepare;
  let armed = false;
  api.lessonShell.prepare = async (session, input) => {
    // session.completed_alpha's own start succeeds; the reserve start is refused.
    if (!armed) return realPrepare(session, input);
    // The transport's real message (formatFailure in staging-fixture-controller.mts).
    throw new Error("lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: objective_drift, review_rejected) [requestId=req-515151]");
  };
  const realDepth = api.fixtures.lessonReserveDepth;
  api.fixtures.lessonReserveDepth = async (input) => {
    armed = true;
    return realDepth(input);
  };
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-3", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /for tutor "nova" \(objective 3\.NF\.d\) can claim 1 reviewed lesson\(s\), below the floor of 2/);
  assert.match(entry.verification.detail, /last refusal: lesson_gate_failed objective_drift,review_rejected \[requestId=req-515151\]/);
  assert.match(entry.verification.detail, /the lesson pipeline's outcome, not the journey's/);
  assert.ok(result.blockingFailures.some((failure) => failure.alias === "lesson.servable"));
});

test("lesson.servable: two next-objective rows and none for the current objective are not servable (staging 2026-12-11)", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 0, reserveTotal: 2 } } });
  const realPrepare = api.lessonShell.prepare;
  let armed = false;
  api.lessonShell.prepare = async (session, input) => {
    if (!armed) return realPrepare(session, input);
    const err = new Error("lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: objective_drift) [requestId=req-515155]");
    Object.assign(err, { code: "lesson_gate_failed", failedGates: ["objective_drift"] });
    throw err;
  };
  const realDepth = api.fixtures.lessonReserveDepth;
  api.fixtures.lessonReserveDepth = async (input) => {
    armed = true;
    return realDepth(input);
  };
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-5", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "failed", "the store's depth of 2 is not what the next lesson start can claim");
  assert.match(entry.verification.detail, /can claim 0 reviewed lesson\(s\), below the floor of 2 \(2 ready in the reserve, the rest for other cells\)/);
  assert.match(entry.verification.detail, /last refusal: lesson_gate_failed objective_drift \[requestId=req-515155\]/);
  assert.ok(result.blockingFailures.some((failure) => failure.alias === "lesson.servable"));
});

test("lesson.servable: two current-objective rows are servable, whatever else the reserve holds", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 2, reserveTotal: 4 } } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-6", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.match(entry.verification.detail, /^2 reviewed lesson\(s\) learner\.alpha's next lesson start for tutor "nova" \(objective 3\.NF\.d\) can claim \(floor 2; 4 ready in the reserve\)/);
  assert.deepEqual(calls.lessonReserveDepth.map((c) => c.atLeast), [undefined], "one plain read, no wait");
});

test("buildFixturesApi lessonReserveDepth reads claimable, waits on it, and refuses a route that answers only readyLessons", async () => {
  let answers = [];
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify(answers.shift()), { status: 200 });
  };
  const sleeps = [];
  let clock = 0;
  const transport = createHttpTransport({ fetchImpl: fakeFetch, log: () => {}, deps: { sleep: async () => {}, now: () => clock } });
  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, fakeFetch, async (ms) => { sleeps.push(ms); clock += ms; }, transport);
  const input = { learnerId: "l-1", tutorSlug: "nova" };

  answers = [{ claimable: 0, readyTotal: 2, readyLessons: 0, objectiveId: "3.NF.d", probe: "reserve_depth" }];
  assert.deepEqual(await fx.lessonReserveDepth(input), { claimable: 0, readyTotal: 2, objectiveId: "3.NF.d", probe: "reserve_depth", mismatch: {} });
  assert.match(seen[0].url, /\/__test__\/lesson-reserve-depth$/);
  assert.deepEqual(seen[0].body, input);

  answers = [
    { claimable: 0, readyTotal: 2 },
    { claimable: 1, readyTotal: 3 },
    { claimable: 2, readyTotal: 3 },
  ];
  const waited = await fx.lessonReserveDepth({ ...input, atLeast: 2, waitSeconds: 360 });
  assert.equal(waited.claimable, 2);
  assert.equal(sleeps.length, 2, "the wait is on claimable, not on readyTotal");

  answers = [{ readyLessons: 2 }];
  await assert.rejects(fx.lessonReserveDepth(input), /answered without claimable\/readyTotal/);
});

// ── 4.MD.B.4 supply: why the reserve refill's drafts were rejected ──

test("lesson.servable: the wait asks for the tenant's rejections since its lesson start, and the refusal names their codes", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 0 } } });
  const realDepth = api.fixtures.lessonReserveDepth;
  api.fixtures.lessonReserveDepth = async (input) => {
    const depth = await realDepth(input);
    if (!input.rejectionsSince) return depth;
    return {
      ...depth,
      recentRejections: [
        { verdictId: "rtv_2", failureReasons: ["unkeyed_order_solution"] },
        { verdictId: "rtv_1", failureReasons: ["objective_teaching_quality", "paraphrased_disclosure", "unkeyed_order_solution"] },
      ],
    };
  };
  const before = Date.now();
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const result = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-rejections", only: WEB_LANE_ALIASES }));
  const entry = entryOf(result.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "failed");
  const waited = calls.lessonReserveDepth.at(-1);
  assert.equal(waited.atLeast, 2);
  assert.ok(Date.parse(waited.rejectionsSince) >= before - 1000, "rejectionsSince is the time of this lesson start");
  assert.equal(calls.lessonReserveDepth[0].rejectionsSince, undefined, "the first, plain read asks for no rejections");
  assert.match(
    entry.verification.detail,
    /red-team rejections in the tenant since the start: 2 \(unkeyed_order_solution×2, objective_teaching_quality×1, paraphrased_disclosure×1; quotes in journey-fixture-diagnostics\.json reserveRejections\)/,
  );
});

test("buildFixturesApi lessonReserveDepth sends rejectionsSince only when asked and keeps the parsed rejections on the transport", async () => {
  let answers = [];
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify(answers.shift()), { status: 200 });
  };
  let clock = 0;
  const transport = createHttpTransport({ fetchImpl: fakeFetch, log: () => {}, deps: { sleep: async () => {}, now: () => clock } });
  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, fakeFetch, async (ms) => { clock += ms; }, transport);
  const input = { learnerId: "l-1", tutorSlug: "nova" };
  const rejection = {
    verdictId: "rtv_1",
    createdAt: "2026-12-16T21:00:00.000Z",
    failureReasons: ["unkeyed_order_solution", "bad code"],
    details: [{ dimension: "unkeyed_order_solution", quote: "Step 2 order mismatch" }],
  };

  answers = [{ claimable: 0, readyTotal: 0, recentRejections: [rejection] }];
  const plain = await fx.lessonReserveDepth(input);
  assert.deepEqual(seen.at(-1).body, input, "no rejectionsSince unless asked");
  assert.equal(plain.recentRejections, undefined);
  assert.deepEqual(transport.reserveRejections, []);

  const since = "2026-12-16T20:55:00.000Z";
  answers = [{ claimable: 0, readyTotal: 0, recentRejections: [rejection] }];
  const read = await fx.lessonReserveDepth({ ...input, rejectionsSince: since });
  assert.deepEqual(seen.at(-1).body, { ...input, rejectionsSince: since });
  const parsed = [{ ...rejection, failureReasons: ["unkeyed_order_solution"] }];
  assert.deepEqual(read.recentRejections, parsed);
  assert.deepEqual(transport.reserveRejections, parsed);
});

test("parseReserveRejections bounds entries, codes and quotes, and refuses a non-array", () => {
  assert.equal(parseReserveRejections(undefined), null);
  assert.equal(parseReserveRejections({}), null);
  const many = Array.from({ length: 9 }, (_, i) => ({
    verdictId: `rtv_${i}`,
    createdAt: "2026-12-16T21:00:00.000Z",
    failureReasons: ["ok_code", "bad code", 7],
    details: [
      { dimension: "ok_code", quote: "q\nline" },
      { dimension: "bad dimension", quote: "dropped" },
      { dimension: "ok_code", quote: "x".repeat(400) },
      { dimension: "ok_code", quote: "third" },
      { dimension: "ok_code", quote: "fourth" },
    ],
  }));
  const parsed = parseReserveRejections([null, { createdAt: "no id" }, ...many]);
  assert.equal(parsed.length, 4, "at most six raw entries are read; the two without a verdict id are skipped");
  assert.deepEqual(parsed[0].failureReasons, ["ok_code"]);
  assert.equal(parsed[0].details.length, 3);
  assert.equal(parsed[0].details[0].quote, "q line");
  assert.ok(parsed[0].details[1].quote.length <= 200);
});

test("buildSanitizedDiagnostics carries reserveRejections and a refusal's reviewer quotes, scrubbed of secrets", async () => {
  const { api } = makeFakeApi({ capabilities: { fixtures: true } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  const res = await runController(...opts("converge", api, { env, platform: "web", namespace: "web-1-1", only: ["parent.primary"] }));
  const transport = createHttpTransport();
  transport.prepareTraces.push({
    requestId: "fxc-prep-quotes",
    upstreamRequestId: null,
    operationKey: "fixture-prepare.quotes",
    tutorSlug: "nova",
    elapsedMs: 1,
    httpStatus: 503,
    outcome: "refused",
    reconcilePolls: 0,
    safeReasonCodes: ["lesson_gate_failed"],
    failedGates: ["redteam-review"],
    contentSource: "generated",
    refusal: {
      retryable: true,
      verdictOutcome: "rejected",
      verdictSource: "fresh_review",
      reviewFailureReasons: ["objective_teaching_quality"],
      reviewFailureDetails: [{ dimension: "objective_teaching_quality", quote: `No eighths. ${FIXTURE_TOKEN}` }],
      verdictId: "rtv_x",
      lessonDigestPrefix: "abc",
      contentSource: "generated",
      fallbacksTried: [],
      scriptRetired: true,
      code: "lesson_gate_failed",
      reason: null,
      state: null,
    },
  });
  transport.reserveRejections.push({
    verdictId: "rtv_1",
    createdAt: "2026-12-16T21:00:00.000Z",
    failureReasons: ["unkeyed_order_solution"],
    details: [{ dimension: "unkeyed_order_solution", quote: `Step 2 order mismatch ${PARENT_EMAIL}` }],
  });
  const diag = buildSanitizedDiagnostics({ result: res, transport, env, verb: "converge", platform: "web", namespace: "web-1-1" });
  assert.equal(diag.reserveRejections.length, 1);
  assert.equal(diag.reserveRejections[0].verdictId, "rtv_1");
  assert.match(diag.reserveRejections[0].details[0].quote, /^Step 2 order mismatch /);
  assert.match(diag.prepareTraces[0].refusal.reviewFailureDetails[0].quote, /^No eighths\. /);
  const serialized = JSON.stringify(diag);
  assert.ok(!serialized.includes(PARENT_EMAIL), "email must be redacted");
  assert.ok(!serialized.includes(FIXTURE_TOKEN), "fixture token must be redacted");
});

test("buildFixturesApi lessonPinnedAlpha reuses the mobile stage request shape and preserves refusal details", async () => {
  const answers = [
    {
      status: "reserve_pinned",
      objectiveId: "ccss-math.4.NF.B.3d",
      contentHash: "a".repeat(64),
      generationId: "generation-1",
      stocked: 2,
      reused: false,
      claimable: 2,
    },
    {
      error: "objective_drift",
      objectiveId: "ccss-math.4.G.A.1",
      mismatch: { profile_revision_changed: 3 },
    },
  ];
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify(answers.shift()), { status: seen.length === 1 ? 200 : 409 });
  };
  const transport = createHttpTransport({ fetchImpl: fakeFetch, log: () => {} });
  const fx = buildFixturesApi(BASE, FIXTURE_TOKEN, fakeFetch, async () => {}, transport);
  const input = { learnerId: "l-1", tutorSlug: "nova", expectObjectivePrefix: "ccss-math.4.NF." };
  const success = await fx.lessonPinnedAlpha(input);
  const { MOBILE_STAGE_CLIENT_CAPABILITIES, mobileStagePrepareBody } = await import("../e2e/lesson-servability.mjs");
  assert.match(seen[0].url, /\/__test__\/lesson-pinned-alpha$/);
  assert.deepEqual(seen[0].body, {
    learnerId: input.learnerId,
    tutorSlug: input.tutorSlug,
    clientCapabilities: { ...MOBILE_STAGE_CLIENT_CAPABILITIES },
    acceptsStatuses: mobileStagePrepareBody(input).acceptsStatuses,
    copies: 2,
    expectObjectivePrefix: input.expectObjectivePrefix,
  });
  assert.deepEqual(success, {
    status: "reserve_pinned",
    error: undefined,
    claimable: 2,
    objectiveId: "ccss-math.4.NF.B.3d",
    contentHash: "a".repeat(64),
    generationId: "generation-1",
    stocked: 2,
    reused: false,
    refusalCodes: [],
    mismatch: {},
  });
  const drifted = await fx.lessonPinnedAlpha(input);
  assert.equal(drifted.error, "objective_drift");
  assert.deepEqual(drifted.mismatch, { profile_revision_changed: 3 });
});

test("lesson.pinned_alpha: leased convergence verifies the planned objective and reviewed content hash", async () => {
  const { api, calls, first } = await convergedFixture();
  const entry = entryOf(first.manifest, "lesson.pinned_alpha");
  assert.equal(entry.verification.status, "verified", entry.verification.detail);
  assert.match(entry.verification.detail, /objective ccss-math\.4\.NF\.B\.3d/);
  assert.match(entry.verification.detail, /content a{12}…/);
  assert.ok(calls.lessonPinnedAlpha[0].learnerId);
  assert.equal(calls.lessonPinnedAlpha[0].tutorSlug, "nova");
  assert.equal(calls.lessonPinnedAlpha[0].expectObjectivePrefix, "ccss-math.4.NF.");
});

test("lesson.pinned_alpha: read-only verbs and missing progress lease never call the write route", async () => {
  const { api, calls, env } = await convergedFixture();
  calls.lessonPinnedAlpha.length = 0;
  calls.lessonReserveDepth.length = 0;
  const leaseStore = new InMemoryLeaseStore();
  const unleased = await runController(...opts("converge", api, {
    env,
    platform: "web",
    namespace: "web-pinned-unleased",
    lane: "web-pinned-unleased",
    leaseStore,
    leaseResources: ["parent.roster"],
    only: WEB_LANE_ALIASES,
  }));
  assert.equal(calls.lessonPinnedAlpha.length, 0);
  assert.ok(calls.lessonReserveDepth.length > 0, "unleased converge uses the read-only depth route");
  assert.equal(entryOf(unleased.manifest, "lesson.pinned_alpha").verification.status, "verified");

  calls.lessonReserveDepth.length = 0;
  const verified = await runController(...opts("verify", api, {
    env,
    platform: "web",
    namespace: "web-pinned-unleased",
    only: WEB_LANE_ALIASES,
  }));
  assert.equal(calls.lessonPinnedAlpha.length, 0);
  assert.ok(calls.lessonReserveDepth.length > 0);
  assert.equal(entryOf(verified.manifest, "lesson.pinned_alpha").verification.status, "verified");
});

test("lesson.pinned_alpha: objective drift and served-gate refusals include refusal and mismatch details", async () => {
  const { api, calls, env } = await convergedFixture();
  api.fixtures.lessonPinnedAlpha = async (input) => {
    calls.lessonPinnedAlpha.push({ ...input });
    return {
      status: "reserve_refused",
      error: "objective_drift",
      objectiveId: "ccss-math.4.G.A.1",
      stocked: 0,
      reused: false,
      claimable: 0,
      mismatch: { profile_revision_changed: 2 },
    };
  };
  const drifted = await runController(...opts("converge", api, {
    env,
    platform: "web",
    namespace: "web-pinned-drift",
    only: WEB_LANE_ALIASES,
  }));
  const driftEntry = entryOf(drifted.manifest, "lesson.pinned_alpha");
  assert.equal(driftEntry.verification.status, "failed");
  assert.match(driftEntry.verification.detail, /the pinned-alpha route refused\. objective_drift/);
  assert.match(driftEntry.verification.detail, /objective_drift \(objective ccss-math\.4\.G\.A\.1\)/);
  assert.doesNotMatch(driftEntry.verification.detail, /the learner\.alpha\.progress lease is not held/);
  assert.match(driftEntry.verification.detail, /Mismatch counts: profile_revision_changed=2/);

  api.fixtures.lessonPinnedAlpha = async (input) => {
    calls.lessonPinnedAlpha.push({ ...input });
    return {
      status: "reserve_refused",
      error: "reserve_refused",
      objectiveId: "ccss-math.4.NF.B.3d",
      stocked: 0,
      reused: true,
      claimable: 1,
      refusalCodes: ["served_lesson_gate"],
      mismatch: { learner_context_digest_changed: 1 },
    };
  };
  const refused = await runController(...opts("converge", api, {
    env,
    platform: "web",
    namespace: "web-pinned-refused",
    only: WEB_LANE_ALIASES,
  }));
  const refusedEntry = entryOf(refused.manifest, "lesson.pinned_alpha");
  assert.equal(refusedEntry.verification.status, "failed");
  assert.match(refusedEntry.verification.detail, /reserve_refused/);
  assert.match(refusedEntry.verification.detail, /refusalCodes=served_lesson_gate/);
  assert.match(refusedEntry.verification.detail, /Mismatch counts: learner_context_digest_changed=1/);
});

test("lesson.servable: a read-only verb and a mutating verb without the progress lease never open a lesson", async () => {
  const { api, calls } = makeFakeApi({ capabilities: { fixtures: true }, seed: { state: { reserveDepth: 0, reserveDepthAfterRefill: 2 } } });
  const env = plantedEnv({ FIXTURE_AUTH_TOKEN: FIXTURE_TOKEN, MAESTRO_PRO_SUBJECT: "Science" });
  await runController(...opts("converge", api, { env, platform: "web", namespace: "web-515151-4", only: WEB_LANE_ALIASES.filter((a) => a !== "lesson.servable") }));
  const before = calls.lessonShellPrepare.length;
  const verify = await runController(...opts("verify", api, { env, platform: "web", namespace: "web-515151-4", only: WEB_LANE_ALIASES }));
  const entry = entryOf(verify.manifest, "lesson.servable");
  assert.equal(entry.verification.status, "failed");
  assert.match(entry.verification.detail, /verb=verify does not request a refill/);
  assert.equal(calls.lessonShellPrepare.length, before, "verify writes nothing");
});

test("D3: the leased web recipient is eligible for the existing Clerk fixture import, and accepts only once", async (t) => {
  const { ensureClerkFixtureUser } = await import("../../e2e/utils/clerk-fixture-users.ts");
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true, enforceCaregiverSeats: true } });
  api.fixtures.clerkAccountPosture = async (email) => {
    const { userId, tenantId } = state.accounts.get(email);
    return { users: [{ userId, tenantId, deactivated: false }], tenants: [{ id: tenantId, authProvider: "dual" }] };
  };
  const env = clerkCollabEnv({ E2E_CLERK_TEST_EMAIL_DOMAIN: "example.test" });
  const origin = await runController(...opts("converge", api, { env, only: CLERK_COLLAB_ONLY }));
  const renewed = await runController(...opts("renew", api, { env, only: ["invite.collaboration_existing_account"] }));
  const alias = "invite.collaboration_existing_account";
  const ids = entryOf(renewed.manifest, alias).resolvedIds;
  assert.equal(ids.recipientEmail, entryOf(origin.manifest, alias).resolvedIds.recipientEmail);
  assert.equal(ids.recipientUserId, entryOf(origin.manifest, alias).resolvedIds.recipientUserId);
  assert.notEqual(ids.invitationId, entryOf(origin.manifest, alias).resolvedIds.invitationId);

  // The controller seeds the Aivo account. The Clerk development instance
  // may still have no such identifier. Exercise the real import guard offline.
  const methods = [];
  const previous = process.env.CLERK_SECRET_KEY;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    methods.push(init.method ?? "GET");
    assert.equal(url.pathname, "/v1/users");
    if (!init.method) {
      assert.equal(url.searchParams.get("email_address"), ids.recipientEmail);
      return Response.json([]);
    }
    assert.deepEqual(JSON.parse(init.body).email_address, [ids.recipientEmail]);
    return Response.json({}, { status: 201 });
  });
  try {
    process.env.CLERK_SECRET_KEY = "sk_test_offline_unit_only";
    assert.equal(await ensureClerkFixtureUser(ids.recipientEmail, env.E2E_CLERK_TEST_EMAIL_DOMAIN), "created");
    assert.deepEqual(methods, ["GET", "POST"]);
    assert.equal(await ensureClerkFixtureUser(derive(PARENT_EMAIL, "e2e-collab+clerk_test"), "example.com"), "not-a-fixture-address");
    assert.equal(await ensureClerkFixtureUser("e2e-clerk-boot-run+clerk_test@example.test", "example.test"), "not-a-fixture-address");
    assert.equal(methods.length, 2);
  } finally {
    if (previous === undefined) delete process.env.CLERK_SECRET_KEY;
    else process.env.CLERK_SECRET_KEY = previous;
  }

  const invitation = state.invites.find((row) => row.id === ids.invitationId);
  const token = renewed.leasedSecrets.MAESTRO_COLLAB_INVITE_TOKEN;
  const accept = (userId) => api.family.acceptAccessInvitation({ userId }, ids.invitationId, token);
  await assert.rejects(accept("other-account"), /HTTP 403/);
  assert.equal(invitation.status, "PENDING");
  assert.equal(invitation.recipientUserId, ids.recipientUserId);
  await accept(ids.recipientUserId);
  await assert.rejects(accept(ids.recipientUserId), /HTTP 409/);
  assert.equal(state.grants.filter((row) => row.id === invitation.grantId).length, 1);
});

test("D3: rotating the former derived Clerk fixture never takes another recipient's grant or invitation", async () => {
  const { api, calls, state } = makeFakeApi({ capabilities: { fixtures: true } });
  attachClerkPosture(api, calls, "dual");
  const env = clerkCollabEnv();
  const first = await runController(...opts("converge", api, { env, only: CLERK_COLLAB_ONLY }));
  const learnerId = entryOf(first.manifest, "learner.collaboration").resolvedIds.learnerId;
  const former = staleLease("prior-clerk", derive(PARENT_EMAIL, "e2e-collab+clerk_test"));
  const other = staleLease("another", "someone+e2e-collab+clerk_test@example.test");
  for (const { invite, grant } of [former, other]) {
    state.invites.push({ ...invite, learnerId }, { ...invite, id: invite.id + "-pending", learnerId, status: "PENDING", grantId: null });
    state.grants.push({ ...grant, learnerId });
  }
  const result = await runController(...opts("renew", api, { env, only: ["invite.collaboration_existing_account"] }));
  assert.equal(entryOf(result.manifest, "invite.collaboration_existing_account").verification.status, "verified");
  assert.deepEqual(calls.revokeGrant, [former.grant.id]);
  assert.ok(calls.removeInvite.includes(former.invite.id + "-pending"));
  assert.ok(!calls.removeInvite.includes(other.invite.id + "-pending"));
});

test("a lesson_generation_unavailable refusal keeps generationFailure codes and lesson.servable prints them", () => {
  // Staging run 48853854550 failed lesson.servable with only
  // "last refusal: lesson_generation_unavailable"; the 503 also carried
  // reason and generationFailure, which were dropped.
  const body = {
    code: "lesson_generation_unavailable",
    retryable: true,
    state: "preparing",
    reason: "schema_invalid",
    generationFailure: { stage: "activity", path: "steps.3.choices", gates: ["readability-heuristic", "The learner Ada", 7] },
  };
  const parsed = parsePrepareRefusal(body);
  assert.equal(parsed.generationStage, "activity");
  assert.equal(parsed.generationPath, "steps.3.choices");
  assert.deepEqual(parsed.generationGates, ["readability-heuristic"], "free text and non-strings are dropped");
  assert.match(describePrepareRefusal(parsed), /reason: schema_invalid \(preparing\); failed at: activity steps\.3\.choices; generation gates: readability-heuristic/);

  const err = new PrepareRefusedError("HTTP 503 lesson_generation_unavailable [requestId=fxc-prep-1]", {
    httpStatus: 503,
    code: "lesson_generation_unavailable",
    failedGates: [],
    diagnosis: parsed,
  });
  assert.equal(
    lessonStartRefusal(err),
    "lesson_generation_unavailable reason=schema_invalid stage=activity path=steps.3.choices gates=readability-heuristic [requestId=fxc-prep-1]",
  );

  // A body without generationFailure, and an error without a diagnosis, keep the old shape.
  const bare = parsePrepareRefusal({ code: "lesson_generation_unavailable", reason: "no_generated_lesson" });
  assert.equal(bare.generationStage, null);
  assert.deepEqual(bare.generationGates, []);
  const old = Object.assign(new Error("HTTP 503 lesson_generation_unavailable"), { code: "lesson_generation_unavailable", failedGates: ["objective_drift"] });
  assert.equal(lessonStartRefusal(old), "lesson_generation_unavailable objective_drift");
  const withReason = new PrepareRefusedError("HTTP 503 x", { httpStatus: 503, code: "lesson_generation_unavailable", failedGates: [], diagnosis: bare });
  assert.equal(lessonStartRefusal(withReason), "lesson_generation_unavailable reason=no_generated_lesson");
  assert.deepEqual(bare.generationSafety, []);

  // Staging run 48853854550: 11 ai-svc 503 safety_denied answers read as
  // ai_unreachable, with no way to see which responsible-AI rule fired.
  const denied = parsePrepareRefusal({
    code: "lesson_generation_unavailable",
    retryable: true,
    state: "preparing",
    reason: "safety_denied",
    generationFailure: { safety: ["age_inappropriate_content", "The learner Ada wrote", 9, "rai.rule:7", "age_inappropriate_content"] },
  });
  assert.deepEqual(denied.generationSafety, ["age_inappropriate_content", "rai.rule:7"], "codes only, deduplicated");
  assert.match(describePrepareRefusal(denied), /reason: safety_denied \(preparing\); safety: age_inappropriate_content, rai\.rule:7/);
  assert.match(prepareRefusalHint([], denied), /responsible-AI review refused the generated draft/);
  const deniedErr = new PrepareRefusedError("HTTP 503 x [requestId=fxc-prep-2]", {
    httpStatus: 503,
    code: "lesson_generation_unavailable",
    failedGates: [],
    diagnosis: denied,
  });
  assert.equal(
    lessonStartRefusal(deniedErr),
    "lesson_generation_unavailable reason=safety_denied safety=age_inappropriate_content,rai.rule:7 [requestId=fxc-prep-2]",
  );
  const manyCodes = parsePrepareRefusal({ reason: "safety_denied", generationFailure: { safety: Array.from({ length: 20 }, (_, i) => `r${i}`) } });
  assert.equal(manyCodes.generationSafety.length, 8, "bounded in count");
  const unavailable = parsePrepareRefusal({ code: "lesson_generation_unavailable", state: "preparing", reason: "safety_unavailable" });
  assert.deepEqual(unavailable.generationSafety, []);
  assert.match(prepareRefusalHint([], unavailable), /could not run the responsible-AI review/);
});

test("A1-Diag-1 & A1-Diag-2: parsePrepareRefusal carries bounded reviewFailureDetails and owned_model_refused reason", () => {
  const withDetails = parsePrepareRefusal({
    code: "lesson_gate_failed",
    verdictOutcome: "rejected",
    verdictSource: "fresh_review",
    reviewFailureReasons: ["objective_teaching_quality"],
    reviewFailureDetails: [
      { dimension: "objective_teaching_quality", quote: "Missing eighth tick marks\n\tand fraction subtraction." },
      { dimension: "bad dimension", quote: "ignored" },
    ],
  });
  assert.deepEqual(withDetails.reviewFailureDetails, [
    { dimension: "objective_teaching_quality", quote: "Missing eighth tick marks and fraction subtraction." },
  ]);

  const withoutDetails = parsePrepareRefusal({ code: "lesson_gate_failed", verdictOutcome: "rejected" });
  assert.equal(withoutDetails.reviewFailureDetails, undefined);

  const ownedRefused = parsePrepareRefusal({
    code: "lesson_generation_unavailable",
    reason: "owned_model_refused",
    generationFailure: { safety: ["math_check_failed"] },
  });
  assert.equal(ownedRefused.reason, "owned_model_refused");
  assert.deepEqual(ownedRefused.generationSafety, ["math_check_failed"]);
});

// ── B6.5: register closed under account entry v2 → the create-only fixture route ──
test("B6.5: a register answering 410 use_family_signup creates the account through the fixture register route", async () => {
  const closed = () => json200({ error: "use_family_signup" }, 410);
  const seen = [];
  const fixtureRoute = (answer) => (url, init) => {
    seen.push({ url, auth: new Headers(init?.headers).get("x-fixture-auth"), body: JSON.parse(String(init?.body ?? "{}")) });
    return answer.clone();
  };
  const env = { FIXTURE_AUTH_TOKEN: "fixture-secret" };

  // a new PARENT: created through the route, with the fixture header
  let t = fakeTransport([closed(), fixtureRoute(json200({ userId: "u-1", created: true }, 201))]);
  assert.equal(await buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), "created");
  assert.equal(t.sent.length, 2);
  assert.ok(t.sent[0].url.endsWith("/api/auth/register"));
  assert.equal(seen[0].url, `${BASE}/api/bff/identity/api/__test__/fixture-register`);
  assert.equal(seen[0].auth, "fixture-secret");
  assert.deepEqual(seen[0].body, { email: "p@x.test", password: "pw", name: "E2E Parent", role: "PARENT" });

  // an account that exists: the route changes nothing and answers created: false
  t = fakeTransport([closed(), fixtureRoute(json200({ userId: "u-2", created: false }, 200))]);
  assert.equal(await buildLiveApi(BASE, env, t.transport).family.register("t@x.test", "pw", "E2E Teacher", "TEACHER"), "exists");
  assert.equal(seen[1].body.role, "TEACHER");

  // another role on that email: the route's 409 is an error, never a success
  t = fakeTransport([closed(), fixtureRoute(json200({ error: "role_mismatch" }, 409))]);
  await assert.rejects(
    buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"),
    /identity-svc \/api\/__test__\/fixture-register failed: HTTP 409/,
  );

  // no fixture token: an honest fixture-auth failure, and no second request
  t = fakeTransport([closed()]);
  await assert.rejects(buildLiveApi(BASE, {}, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), /^Error: fixture-auth: register closed/);
  assert.equal(t.sent.length, 1);

  // a role the route does not serve: refused before any fixture call
  t = fakeTransport([closed()]);
  await assert.rejects(
    buildLiveApi(BASE, env, t.transport).family.register("c@x.test", "pw", "E2E Caregiver", "CAREGIVER"),
    /serves PARENT and TEACHER only, not CAREGIVER/,
  );
  assert.equal(t.sent.length, 1);
});

test("B6.5: the web route's sanitized 410 (REGISTER_FAILED, AIVO-AUTH-410) also goes to the fixture register route", async () => {
  // The shape staging answered on #608's seed-preflight: apps/web/src/app/api/auth/register keeps
  // the upstream 410 and replaces use_family_signup with its own envelope.
  const sanitized = (ref = "AIVO-AUTH-410", status = 410) =>
    json200({ status: "error", error: { code: "REGISTER_FAILED", message: "Registration failed", ref } }, status);
  const env = { FIXTURE_AUTH_TOKEN: "fixture-secret" };
  const seen = [];
  const fixtureRoute = (answer) => (url, init) => {
    seen.push({ url, body: JSON.parse(String(init?.body ?? "{}")) });
    return answer.clone();
  };
  let t = fakeTransport([sanitized(), fixtureRoute(json200({ userId: "u-1", created: true }, 201))]);
  assert.equal(await buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), "created");
  assert.equal(seen[0].url, `${BASE}/api/bff/identity/api/__test__/fixture-register`);

  // the role and fixture-auth guards still hold for the sanitized shape
  t = fakeTransport([sanitized()]);
  await assert.rejects(buildLiveApi(BASE, {}, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), /^Error: fixture-auth: register closed/);
  t = fakeTransport([sanitized()]);
  await assert.rejects(
    buildLiveApi(BASE, env, t.transport).family.register("c@x.test", "pw", "E2E Caregiver", "CAREGIVER"),
    /serves PARENT and TEACHER only, not CAREGIVER/,
  );

  // REGISTER_FAILED with any other status or ref is still an error, never a fallback
  for (const [ref, status] of [["AIVO-AUTH-400", 410], ["AIVO-AUTH-502", 502], ["AIVO-AUTH-410", 400]]) {
    t = fakeTransport([sanitized(ref, status)]);
    await assert.rejects(buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), /register failed: HTTP/);
    assert.equal(t.sent.length, 1);
  }
});

test("B6.5: a register that still works (account entry v2 off) never calls the fixture route", async () => {
  const env = { FIXTURE_AUTH_TOKEN: "fixture-secret" };
  let t = fakeTransport([json200({ status: "success", data: { userId: "u" } }, 201)]);
  assert.equal(await buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), "created");
  assert.equal(t.sent.length, 1);
  t = fakeTransport([json200({ status: "error", error: { code: "EMAIL_TAKEN" } }, 409)]);
  assert.equal(await buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), "exists");
  assert.equal(t.sent.length, 1);
  // any other refusal is still an error, not a fallback
  t = fakeTransport([json200({ status: "error", error: { code: "VALIDATION" } }, 400)]);
  await assert.rejects(buildLiveApi(BASE, env, t.transport).family.register("p@x.test", "pw", "E2E Parent", "PARENT"), /register failed: HTTP 400/);
  assert.equal(t.sent.length, 1);
});

test("B6.5: the four register sites all go through family.register, and the route is replay-safe", () => {
  const core = readFileSync(path.resolve(HERE, "../ops/staging-fixture-controller-core.mts"), "utf8");
  const sites = [...core.matchAll(/api\.family\.register\((\w+Email), \w+Password, "([^"]+)", "(PARENT|TEACHER)"\)/g)].map((m) => `${m[2]}:${m[3]}`);
  assert.deepEqual(sites.sort(), ["E2E Collab Invitee:PARENT", "E2E Foreign:PARENT", "E2E Parent:PARENT", "E2E Teacher:TEACHER"]);
  assert.equal(FIXTURE_ROUTE_REPLAY["fixture-register"], "sequential-idempotent");
});
