import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Shared web↔super-app contract tests (§4, §17). These assert the structural
 * invariants that keep the two clients on ONE backend + ONE API surface, without
 * needing the React Native runtime: the super-app re-exports web's `@/lib/api`
 * verbatim, the §17 endpoint surface exists in that shared layer, and the
 * mobile-specific glue (push, role switch, deep links, provisioning) is wired to
 * the real shared functions rather than reimplemented.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

test("super-app consumes web's API layer verbatim (one source of truth)", () => {
  const shared = read("apps/mobile/src/shared.ts");
  assert.match(shared, /export \* as api from ["']@\/lib\/api["']/);
});

test("web API layer exposes the §17 contract surface (functions)", () => {
  const api = read("apps/web/src/lib/api/index.ts");
  for (const fn of [
    "listLearnersForParent", // accessible learner tenants
    "getLearner", // learner tenant detail
    "submitBaseline", // complete baseline
    "provisionLearner", // create learner tenant
    "previewCurriculum", // resolve curriculum
    "inviteParent", // create invitation
    "acceptInvite", // accept invitation
    "listNotifications", // notifications
    "listTherapyGoals", // therapist assigned-learner data
  ]) {
    assert.ok(api.includes(`export const ${fn}`), `missing api.${fn}`);
  }
});

test("web API layer exposes the §17 contract surface (endpoints)", () => {
  const api = read("apps/web/src/lib/api/index.ts");
  for (const endpoint of [
    "/api/users/learners", // provision / create learner
    "/api/curriculum/lookup", // curriculum resolution preview
    "/api/family/collaboration/invite-parent", // invitation
  ]) {
    assert.ok(api.includes(endpoint), `missing endpoint ${endpoint}`);
  }
});

test("push client targets the real comms device-register backend (not a phantom route)", () => {
  const push = read("apps/mobile/src/push.ts");
  assert.match(push, /\/api\/comms\/devices/);
  assert.ok(!push.includes("/api/push/register"), "push must not target a non-existent route");
  const comms = read("services/comms-svc/src/routes/notifications.ts");
  assert.ok(comms.includes('"/api/comms/devices"'), "comms device-register route must exist");
});

test("role switching uses the active-role header the server enforces (ADR 0020)", () => {
  const auth = read("apps/mobile/src/auth.ts");
  assert.match(auth, /x-aivo-active-role/);
  const sec = read("packages/security/src/active-role.ts");
  assert.match(sec, /x-aivo-active-role/);
});

test("password-based invite acceptance (new staff/guardian onboarding) is wired", () => {
  const auth = read("apps/mobile/src/auth.ts");
  // Mobile reaches the identity invite endpoints through the BFF, no prior session.
  assert.match(auth, /previewInvite/);
  assert.match(auth, /acceptInviteWithPassword/);
  assert.match(auth, /\/api\/bff\/identity\/api\/auth\/accept-invite/);
  const welcome = read("apps/mobile/src/screens/WelcomeAccept.tsx");
  assert.match(welcome, /acceptPasswordInvite/);
  const login = read("apps/mobile/src/screens/Login.tsx");
  assert.match(login, /WelcomeAccept/);
  assert.match(login, /previewInvite/);
  // Guardian hand-off routes into onboarding (assessment) for the provisioned child.
  const ctx = read("apps/mobile/src/AppContext.tsx");
  assert.match(ctx, /onboarding\?\.learnerId/);
});

test("learner adaptive baseline uses the shared assessment-svc client (parent onboarding parity)", () => {
  const baseline = read("apps/mobile/src/screens/Baseline.tsx");
  assert.match(baseline, /@\/lib\/api\/baseline-new/);
  assert.match(baseline, /startAdaptiveBaseline/);
  assert.match(baseline, /respondAdaptiveBaseline/);
  assert.match(baseline, /finalizeAdaptiveBaseline/);
  // Onboarding runs assessment → baseline → review (the web parent flow).
  const onb = read("apps/mobile/src/screens/Onboarding.tsx");
  assert.match(onb, /"baseline"/);
  assert.match(onb, /<Baseline /);
  // The shared client targets the assessment service (one backend, both clients).
  const client = read("apps/web/src/lib/api/baseline-new.ts");
  assert.match(client, /"assessment"/);
  assert.match(client, /\/api\/baseline\//);
});

test("deep-link + provisioning glue is wired to the shared layer", () => {
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /parseDeepLink/);
  assert.match(app, /RoleSwitcher/);
  const provision = read("apps/mobile/src/screens/ProvisionLearner.tsx");
  assert.match(provision, /api\.provisionLearner/);
  assert.match(provision, /api\.previewCurriculum/);
});

/**
 * §16 full contract surface. Every endpoint the parity spec names must exist in
 * the ONE shared layer both clients consume. `export const` and
 * `export (async) function` are both accepted — the contract is the exported
 * symbol, not its declaration style.
 */
test("shared API layer exposes the complete §16 endpoint surface", () => {
  const api = read("apps/web/src/lib/api/index.ts");
  const has = (fn: string) =>
    new RegExp(`export (const ${fn}\\b|(async )?function ${fn}\\b)`).test(api);
  const surface: Record<string, string> = {
    // dashboards (parent/teacher/caregiver/therapist/learner)
    getLearnerDashboard: "parent dashboard",
    getTeacherKpis: "teacher dashboard",
    getTherapistKpis: "therapist dashboard",
    getLearnerEngagement: "caregiver + learner dashboard reads",
    // the single shared multi-rater assessment instrument: parent, teacher,
    // caregiver and therapist all read/write the SAME row set; the web route
    // keys by caller id + role server-side (index.ts '---------- assessment ----------')
    getOrCreateParentAssessment: "multi-rater assessment read",
    patchAssessmentSection: "multi-rater assessment write (all four raters)",
    // adaptive tutor lesson lifecycle
    startLessonSession: "POST start tutor lesson",
    advanceBeat: "POST submit tutor answer (beat advance)",
    tutorTurn: "POST submit tutor answer (free-form turn)",
    completeLessonStageSession: "POST complete tutor lesson",
    // homework intake
    uploadHomework: "homework intake (image/text)",
    startHomeworkSession: "homework session start",
    // IEP
    getIEPForLearner: "GET IEP/support plan",
    contributeToIep: "IEP contribution where mobile supports it",
    // invitations
    sendInvite: "create invitation (role directions)",
    inviteParent: "create invitation (staff→parent)",
    acceptInvite: "accept invitation",
    // coupons + entitlements + usage
    validateCoupon: "coupon validation",
    redeemCoupon: "coupon redemption",
    getBilling: "subscription state",
    getLearnerEntitlements: "entitlement snapshot",
    getLearnerUsage: "tutor usage limits",
    // notifications
    listNotifications: "notifications list",
    markNotificationRead: "notification read state",
  };
  for (const [fn, what] of Object.entries(surface)) {
    assert.ok(has(fn), `§16 gap: missing api.${fn} (${what})`);
  }
});

test("Pro subject selection rides ONE shared endpoint on both clients (F-34 parity)", () => {
  // The shared layer exposes the read + write, both targeting the same
  // /api/billing/learners/:learnerId/subjects surface the web BFF serves.
  const api = read("apps/web/src/lib/api/index.ts");
  assert.ok(api.includes("export const getLearnerSubjects"), "missing api.getLearnerSubjects");
  assert.ok(api.includes("export const setLearnerSubjects"), "missing api.setLearnerSubjects");
  assert.match(api, /\/api\/billing\/learners\/\$\{encodeURIComponent\(learnerId\)\}\/subjects/);
  // The backing BFF route really exists and serves BOTH verbs (the mobile app
  // reaches it through EXPO_PUBLIC_API_URL + Bearer auth like every BFF call).
  const route = read("apps/web/src/app/api/billing/learners/[learnerId]/subjects/route.ts");
  assert.match(route, /export async function GET/);
  assert.match(route, /export async function PUT/);
  // Mobile's Billing screen consumes the same wrapper pair — read to render the
  // picker, write to save — instead of reimplementing the transport.
  const billing = read("apps/mobile/src/screens/Billing.tsx");
  assert.match(billing, /\bapi\.getLearnerSubjects\s*\(/);
  assert.match(billing, /\bapi\.setLearnerSubjects\s*\(/);
  // And the web picker itself still performs the same two calls (drift guard).
  const web = read("apps/web/src/components/parent/LearnerPlanManager.tsx");
  assert.match(web, /\bapi\.getLearnerSubjects\s*\(/);
  assert.match(web, /\bapi\.setLearnerSubjects\s*\(/);
});

test("current-session read is wired (mobile auth hydrates from /api/users/me)", () => {
  const auth = read("apps/mobile/src/auth.ts");
  assert.match(auth, /\/api\/users\/me/);
});

test("mobile onboarding records verifiable COPPA consent before approving the clone", () => {
  const onb = read("apps/mobile/src/screens/Onboarding.tsx");
  const consentIdx = onb.indexOf("api.grantConsent");
  const approveIdx = onb.indexOf("api.approveBrainClone");
  assert.ok(consentIdx > -1, "Onboarding must call api.grantConsent (signed_form)");
  assert.ok(approveIdx > -1, "Onboarding must call api.approveBrainClone");
  assert.ok(consentIdx < approveIdx, "consent must be recorded before clone approval");
  assert.match(onb, /signed_form/);
});

test("signup / forgot-password / reset-password hit the real identity endpoints", () => {
  const screens = read("apps/mobile/src/screens/AuthScreens.tsx");
  assert.match(screens, /\/api\/auth\/register/);
  assert.match(screens, /\/api\/auth\/forgot-password/);
  assert.match(screens, /\/api\/auth\/reset-password/);
  // No fake-success: every submit awaits the response envelope.
  assert.match(screens, /status.*success/);
  // The web BFF routes these proxy to must exist.
  for (const route of ["register", "forgot-password", "reset-password"]) {
    const r = read(`apps/web/src/app/api/auth/${route}/route.ts`);
    assert.match(r, /export async function POST/);
  }
});

test("the dev scenario toggle can never reach a release build", () => {
  const nav = read("apps/mobile/src/components/navchrome.tsx");
  assert.match(nav, /if \(!__DEV__\) return null/);
});

test("mobile tutor stage runs the shared adaptive lesson-shell engine (not chat)", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(stage, /useBeatRunner/);
  const runner = read("apps/web/src/lib/tutor-stage/useBeatRunner.ts");
  for (const fn of ["api.startLessonSession", "api.advanceBeat", "api.tutorTurn", "api.completeLessonStageSession"]) {
    assert.ok(runner.includes(fn), `beat runner must call ${fn}`);
  }
});
