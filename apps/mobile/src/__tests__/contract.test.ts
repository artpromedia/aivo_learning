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

test("current-session read is wired (mobile auth hydrates from /api/users/me)", () => {
  const auth = read("apps/mobile/src/auth.ts");
  assert.match(auth, /\/api\/users\/me/);
});

test("mobile token refresh: native header is sent and honored end-to-end", () => {
  const auth = read("apps/mobile/src/auth.ts");
  // Every auth exchange self-identifies as the cookieless native app…
  assert.match(auth, /x-aivo-client/);
  assert.match(auth, /"native"/);
  assert.match(auth, /NATIVE_CLIENT_HEADER/);
  // …identity-svc gates the body-refresh-token return on exactly that header…
  const idAuth = read("services/identity-svc/src/routes/auth.ts");
  assert.match(idAuth, /x-aivo-client/);
  assert.match(idAuth, /isNativeClient/);
  // …and the web BFF login route forwards it + passes the token through.
  const tokenRoute = read("apps/web/src/app/api/auth/token/route.ts");
  assert.match(tokenRoute, /x-aivo-client/);
  assert.match(tokenRoute, /refreshToken/);
});

test("mobile token refresh: endpoint, storage key, single-flight, fail-closed", () => {
  const auth = read("apps/mobile/src/auth.ts");
  // Refresh reaches identity-svc POST /api/auth/refresh via the BFF
  // passthrough (the same unauthenticated transport as pin-login/verify-mfa),
  // and the server side accepts the body variant of the cookie.
  assert.match(auth, /\/api\/bff\/identity\/api\/auth\/refresh/);
  const idAuth = read("services/identity-svc/src/routes/auth.ts");
  assert.match(idAuth, /bodyToken/);
  // The refresh token lives under its own SecureStore key.
  assert.match(auth, /aivo\.refreshToken/);
  // Concurrent callers must share ONE in-flight refresh (single-flight guard).
  assert.match(auth, /refreshInFlight/);
  // Fail closed: a terminally rejected refresh clears the whole session
  // (signOut semantics) — and signOut itself deletes the refresh token.
  assert.match(auth, /await signOut\(\)/);
  assert.match(auth, /deleteItemAsync\(REFRESH_TOKEN_KEY\)/);
  // restoreSession never rehydrates a dead session: expiry is decoded and a
  // refresh is attempted before any user is returned.
  assert.match(auth, /decodeJwtPayload/);
  assert.match(auth, /ensureFreshToken/);
});

test("app shell refreshes on foreground and drops to Login on terminal expiry", () => {
  const ctx = read("apps/mobile/src/AppContext.tsx");
  // AppState 'active' transitions proactively re-validate the token…
  assert.match(ctx, /AppState\.addEventListener/);
  assert.match(ctx, /ensureFreshToken/);
  // …and a terminal ("signed-out") result clears the auth state so the app
  // returns to Login instead of silently failing writes.
  assert.match(ctx, /signed-out/);
  assert.match(ctx, /setAuthRole\(null\)/);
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

test("mobile tutor stage runs the CANONICAL adaptive lesson-shell runtime (not the legacy beat runner)", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // The one client machine web uses — same prepare/answer/event/pause/complete
  // protocol, same durable lesson_sessions evidence.
  assert.match(stage, /useLessonSession/);
  assert.match(stage, /@\/lib\/lesson-shell\/useLessonSession/);
  // The legacy beat runner is retired from this route.
  assert.doesNotMatch(stage, /useBeatRunner/);
  // No demo identity fallback: the stage fails closed without a real session.
  assert.doesNotMatch(stage, /\?\? "liam"/);
  // Completion celebrates ONLY after the server-confirmed write (status
  // "complete" carries the durable summary); a failed save has honest retry.
  assert.match(stage, /completeError/);
  assert.match(stage, /retryCompletion/);
  // The shared hook drives the SAME transport web uses (dual BFF/local route).
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  for (const fn of ["prepareLessonShell", "answerLessonShellStep", "completeLessonShellSession", "pauseLessonShellSession", "sendLessonShellEvent"]) {
    assert.ok(hook.includes(fn), `lesson-shell hook must call ${fn}`);
  }
});

/**
 * Billing truthfulness: a FREE tenant has no subscription for billing-svc's
 * plan-change endpoint to act on (it 404s: "No active subscription to change.
 * Use POST /api/billing/checkout/session."), so mobile's free→paid path MUST
 * be the real Stripe Checkout hand-off — opened in the device browser,
 * confirmed by webhook, re-read when the app foregrounds — never an
 * unconditional changePlan that surfaces a misleading "couldn't switch" error.
 */
test("mobile billing: free→paid goes through real Stripe checkout, not plan-change", () => {
  const billing = read("apps/mobile/src/screens/Billing.tsx");
  // The shared checkout client — the same one web's LearnerPlanManager uses.
  assert.match(billing, /api\.startLearnerCheckout\(/);
  // The checkout URL opens in the device browser (sso.ts pattern) …
  assert.match(billing, /Linking\.openURL\(/);
  // … and returning to the app re-reads webhook-confirmed subscription state.
  assert.match(billing, /AppState\.addEventListener\("change"/);
  // changePlan is reserved for tenants WITH a live subscription: the apply flow
  // must branch to checkout BEFORE the changePlan call can ever be reached.
  assert.match(billing, /if \(needsCheckout\)/, "free tenants need an explicit checkout branch");
  const checkoutBranch = billing.indexOf("if (needsCheckout)");
  const planChange = billing.indexOf("api.changePlan(");
  assert.ok(planChange > -1, "the live pro⇄premium switch must remain");
  assert.ok(
    checkoutBranch > -1 && checkoutBranch < planChange,
    "free tenants must be routed to checkout before changePlan (no unconditional plan-change)",
  );
  // Consent is a REAL checkbox affordance whose state is passed through —
  // checkout must never hardcode termsAccepted.
  assert.match(billing, /accessibilityRole="checkbox"/);
  assert.match(billing, /Terms & Conditions/);
  assert.match(billing, /termsAccepted: termsAgreed/);
  // Paid tenants get the real Stripe Billing Portal ("Manage billing").
  assert.match(billing, /api\.openBillingPortal\(/);
  // The learner the subscription maps to comes from the parent's real roster.
  assert.match(billing, /api\.listLearnersForParent\(/);
});

/**
 * Store-policy honesty: without Apple's External Purchase Link entitlement an
 * iOS build may not steer users to an outside payment flow. The gate must be
 * platform-keyed, the CTA must respect it, and iOS must get an honest
 * "start on the web" state — not a fake purchase UI, not a silent deep link.
 */
test("mobile billing: iOS never silently deep-links an external purchase", () => {
  const billing = read("apps/mobile/src/screens/Billing.tsx");
  assert.match(billing, /EXTERNAL_CHECKOUT_ENABLED = Platform\.OS !== "ios"/);
  assert.match(billing, /if \(!EXTERNAL_CHECKOUT_ENABLED\) return/);
  assert.match(billing, /Start your plan from aivo on the web/);
});
