import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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
// Screen copy is localized through the shared catalog; billing tests assert the
// t() wiring in source AND the honest English the keys resolve to.
const billingCopy = JSON.parse(read("apps/web/messages/en.json")).mobile.pages.billing;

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
  // DDR-0001 (AIVO-DR-0021-C §02): a pending token always opens the
  // Invitation GATE, which owns the probe and every outcome — Login itself
  // never calls previewInvite any more (invite-gate-reasons.test.ts pins the
  // full gate contract).
  const login = read("apps/mobile/src/screens/Login.tsx");
  assert.match(login, /WelcomeAccept/);
  assert.match(login, /InviteGate/);
  assert.doesNotMatch(login, /previewInvite/);
  const gate = read("apps/mobile/src/screens/InviteGate.tsx");
  assert.match(gate, /previewInvite/);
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
  assert.ok(consentIdx > -1, "Onboarding must call api.grantConsent (in_app_attestation)");
  assert.ok(approveIdx > -1, "Onboarding must call api.approveBrainClone");
  assert.ok(consentIdx < approveIdx, "consent must be recorded before clone approval");
  // M06: the on-screen check is recorded with its HONEST method — an
  // authenticated in-app attestation, never mislabeled as a signed form.
  assert.match(onb, /in_app_attestation/);
  assert.doesNotMatch(onb, /"signed_form"/);
});

test("mobile onboarding review records the ONE enrollment consent, AI disclosed above the check", () => {
  // Owner decision 2026-12-03: the review step's consent covers AI, so its
  // grant records exactly ai_tutoring,data_processing,third_party_ai with an
  // evidenceRef naming the surface and the disclosure text version, and the
  // AI-use disclosure renders above the consent check.
  const onb = read("apps/mobile/src/screens/Onboarding.tsx");
  const shared = read("apps/web/src/lib/consent/enrollment-ai-consent.ts");
  assert.match(shared, /export const ENROLLMENT_CONSENT_SCOPE = "ai_tutoring,data_processing,third_party_ai";/);
  const grant = onb.slice(onb.indexOf("api.grantConsent"), onb.indexOf("api.approveBrainClone"));
  assert.match(grant, /scope: ENROLLMENT_CONSENT_SCOPE,/);
  assert.match(grant, /evidenceRef: aiDisclosureEvidenceRef\("mobile\/onboarding#consent"\)/);
  const disclosureIdx = onb.indexOf('testID="onboarding-ai-disclosure"');
  const checkIdx = onb.indexOf('t("consentText", { who })');
  assert.ok(disclosureIdx > -1, "the review step must render the AI-use disclosure");
  assert.ok(disclosureIdx < checkIdx, "the disclosure must come before the consent check");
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
  for (const fn of ["prepareLessonShell", "answerLessonShellStep", "completeLessonShellSession", "pauseForReturn", "sendLessonShellEvent"]) {
    assert.ok(hook.includes(fn), `lesson-shell hook must call ${fn}`);
  }
  const engagementRecord = read("apps/web/src/lib/lesson-shell/redteamD03/engagementRecord.ts");
  assert.match(engagementRecord, /await pauseLessonShellSession\(sessionId\)/);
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
  // Consent copy is localized; the row references the catalog consent keys whose
  // English mentions the Terms & Conditions the parent explicitly agrees to.
  assert.match(billing, /t\("consent(Trial|NoTrial|Default)"/);
  assert.match(billingCopy.consentDefault, /Terms & Conditions/);
  assert.match(billing, /termsAccepted: termsAgreed/);
  // Paid tenants get the real Stripe Billing Portal ("Manage billing").
  assert.match(billing, /api\.openBillingPortal\(/);
  // The learner the subscription maps to comes from the parent's real roster.
  assert.match(billing, /api\.listLearnersForParent\(/);
});

/**
 * Store-policy honesty: without Apple's External Purchase Link entitlement an
 * iOS build may not steer users to an outside payment flow, and a
 * Play-distributed Android build may not either (Play Payments policy,
 * G-09/AC-14). The gate lives in lib/distribution.ts (iOS always false,
 * Android only "direct", default "play" fail-closed), the CTA must respect
 * it, and store builds get an honest "start on the web" state — not a fake
 * purchase UI, not a silent deep link.
 */
test("mobile billing: store builds never silently deep-link an external purchase", () => {
  const billing = read("apps/mobile/src/screens/Billing.tsx");
  const planStep = read("apps/mobile/src/components/onboarding/PlanStep.tsx");
  const distribution = read("apps/mobile/src/lib/distribution.ts");
  const policy = read("apps/mobile/src/lib/distributionPolicy.ts");
  // BOTH billing surfaces consume the distribution-aware gate — the old
  // Platform.OS !== "ios" constant (which exposed Stripe to Play builds) is
  // retired everywhere.
  for (const src of [billing, planStep]) {
    assert.match(src, /EXTERNAL_CHECKOUT_ENABLED = isExternalCheckoutEnabled\(\)/);
    assert.doesNotMatch(src, /EXTERNAL_CHECKOUT_ENABLED = Platform\.OS !== "ios"/);
    assert.match(src, /if \(!EXTERNAL_CHECKOUT_ENABLED\) return/);
    // Honest "start on the web" state, localized via the catalog.
    assert.match(src, /t(?:b)?\("startPlanWeb"\)/);
  }
  assert.match(billingCopy.startPlanWeb, /Start your plan from aivo on the web/);
  // The wrapper reads the EAS-stamped flag; the pure policy fails CLOSED to
  // "play" so a store build missing the env var can never expose checkout.
  assert.match(distribution, /process\.env\.EXPO_PUBLIC_DISTRIBUTION/);
  assert.match(policy, /raw === "direct" \? "direct" : "play"/);
  assert.match(policy, /if \(platform === "ios"\) return false;/);
});

/**
 * Fail-closed identity: no mobile screen may fall back to a hardcoded persona
 * id. Identity comes from useSessionUserId() (throws outside an authenticated
 * session — surfaced by the app-level ErrorBoundary) or an explicit
 * detail/grant selection with an honest empty state.
 */
test("no hardcoded persona fallback identities in any screen", () => {
  const dir = path.join(repo, "apps/mobile/src/screens");
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".tsx")) continue;
    const src = read(path.join("apps/mobile/src/screens", f));
    assert.doesNotMatch(src, /\?\? "(liam|sarah|maya)"/, `${f} must not fall back to a persona id`);
  }
  const ctx = read("apps/mobile/src/AppContext.tsx");
  assert.match(ctx, /export function useSessionUserId\(\): string/);
  assert.match(ctx, /throw new Error\("useSessionUserId used outside an authenticated session"\)/);
  // RS-P1-04: a fail-closed tenant hook exists and throws outside a tenant session.
  assert.match(ctx, /export function useSessionTenantId\(\): string/);
  assert.match(ctx, /throw new Error\("useSessionTenantId used outside an authenticated tenant session"\)/);
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /<ErrorBoundary>/);
});

/**
 * RS-P1-04: the screens the re-sweep flagged for synthetic identity/tenant
 * fallbacks now derive identity from the authenticated session and fail closed —
 * no `?? "family"`, `?? role`, or empty-string identity feeding backend calls.
 */
test("flagged screens use fail-closed session identity (no synthetic tenant/role)", () => {
  // Tenant-scoped screens require a real tenant via useSessionTenantId().
  for (const f of ["Billing", "TherapistHome", "TherapistCalendar", "TherapistGoals", "TherapistSessions"]) {
    const src = read(`apps/mobile/src/screens/${f}.tsx`);
    assert.match(src, /useSessionTenantId\(\)/, `${f} must require a real tenant`);
    assert.doesNotMatch(src, /\?\?\s*"family"/, `${f} must not fabricate a "family" tenant`);
  }
  // Settings is shared with tenant-less roles: no fabrication, tenant reads gated.
  const settings = read("apps/mobile/src/screens/Settings.tsx");
  assert.match(settings, /useSessionUserId\(\)/);
  assert.doesNotMatch(settings, /\?\?\s*"family"/);
  assert.doesNotMatch(settings, /\?\?\s*role\b/);
  assert.match(settings, /canBilling/, "Settings must gate billing reads on a real tenant");
  // RoleReports: real user id, tenant gated (not fabricated).
  const roleReports = read("apps/mobile/src/screens/RoleReports.tsx");
  assert.match(roleReports, /useSessionUserId\(\)/);
  assert.doesNotMatch(roleReports, /\?\?\s*"family"/);
});

/**
 * CGV-01/03: caregiver surfaces resolve learners through the ACCEPTED
 * access-grant list (web's CaregiverScope model) and gate sections on the
 * same permission keys web's PermissionGuarded checks — never through a
 * parent-roster read.
 */
test("caregiver home uses the access-grant model, not the parent roster", () => {
  const home = read("apps/mobile/src/screens/CaregiverHome.tsx");
  assert.match(home, /listCaregiverLearners/);
  assert.match(home, /getCaregiverEffective/);
  assert.match(home, /caregiver\.progress\.view/);
  assert.match(home, /caregiver\.assignments\.view/);
  assert.match(home, /caregiver\.schedule\.view/);
  assert.match(home, /caregiver\.reports\.view/);
  assert.doesNotMatch(home, /listLearnersForParent/);
  // The IEP-goals module moved off the recomposed home (board 1k) — its
  // permission gate lives with the goals surface now.
  const extras = read("apps/mobile/src/screens/CaregiverExtras.tsx");
  assert.match(extras, /caregiver\.goals\.view/);
  const scope = read("apps/mobile/src/caregiverScope.ts");
  assert.match(scope, /listAccessibleLearners/);
  assert.match(scope, /getEffectivePermissions/);
  assert.match(scope, /status === "ACCEPTED"/);
});

/**
 * Offline durability wiring: the previously consumer-less outbox/lesson-cache
 * modules now have real consumers — a failed lesson-shell completion is
 * queued durably (idempotent by sessionId) and auto-flushed on foreground,
 * and every prepared lesson is copied into the on-device cache.
 */
test("offline outbox + lesson cache are wired into the lesson stage", () => {
  const offline = read("apps/mobile/src/lib/offline.ts");
  // P04 review round: the app's outbox is OWNER-SCOPED — every op records
  // the account that queued it and a replay sends only that account's ops.
  assert.match(offline, /new OfflineOutbox\(secureKeyValueStore, undefined, undefined, \{\s*accountScope: \(\) => durableAccount,\s*\}\)/);
  assert.match(offline, /accountId: durableAccount,/);
  assert.match(offline, /new LessonCache\(secureKeyValueStore\)/);
  assert.match(offline, /AppState\.addEventListener\("change"/);
  // …and learner data does not outlive a sign-out.
  assert.match(offline, /outbox\.purgeAccount\(accountId\)/);
  assert.match(read("apps/mobile/src/AppContext.tsx"), /void beginSignOutTeardown\(\);\s*setDurableAccount\(null\);[\s\S]{0,200}?void resetPushRegistration\(\)\.then\(\(\) => authSignOut\(\)\)/);
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // P04: the completion is queued WRITE-AHEAD — by the shared hook, through
  // the stage's durable intent store, before the request leaves — read back
  // before any device claim, and dropped once the server confirmed.
  assert.match(stage, /queueLessonShellCompletion\(outbox, sessionId, owner/);
  assert.match(stage, /\(await outbox\.list\(\)\)\.some\(\(op\) => op\.id === id\)/);
  assert.match(stage, /outbox\.remove\(lessonShellCompletionOpId\(sessionId\)\)/);
  assert.match(stage, /pendingLessonShellCompletion\(outbox, owner\)/);
  // The learner's way out sets the intent ASIDE (it keeps replaying).
  assert.match(stage, /setAsideLessonShellCompletion\(outbox, sessionId\)/);
  assert.match(stage, /completionIntentStore,/);
  assert.match(stage, /lessonCache\s*[\r\n]*\s*\.put\(/);
  assert.match(stage, /startOutboxAutoFlush\(\)/);
  // …and the replay does not wait for a lesson screen: a signed-in session
  // arms it, so a completion queued before an app kill syncs on relaunch.
  assert.match(
    read("apps/mobile/src/AppContext.tsx"),
    /setDurableAccount\(currentUser\?\.userId \?\? null\);\s*if \(!currentUser\?\.userId\) return;\s*startOutboxAutoFlush\(\);\s*void flushAccountDurableQueues\(\);\s*const replay = setInterval\(\(\) => void flushAccountDurableQueues\(\), OUTBOX_REPLAY_INTERVAL_MS\);/,
  );
  // P04 review round 3: the offline assessment-submit and profile-correction
  // queues are owner-scoped too, replay with the account's queues, and a
  // sign-out KEEPS their undelivered entries (the UI promised to send them)
  // instead of clearing them.
  assert.match(offline, /new AssessmentSubmitOutbox\(secureKeyValueStore, undefined, undefined, \{\s*accountScope: \(\) => durableAccount,\s*\}\)/);
  assert.match(offline, /new BrainCorrectionOutbox\(secureKeyValueStore, undefined, undefined, \{\s*accountScope: \(\) => durableAccount,\s*\}\)/);
  assert.match(offline, /assessmentSubmitOutbox\.purgeForSignOut\(accountId\)/);
  assert.match(offline, /brainCorrectionOutbox\.purgeForSignOut\(accountId\)/);
  assert.doesNotMatch(offline, /assessmentSubmitOutbox\.clear\(\)|brainCorrectionOutbox\.clear\(\)/);
  assert.match(offline, /export async function flushAccountDurableQueues\(\)[\s\S]{0,200}flushOutbox\(\), flushAssessmentSubmits\(\), flushBrainCorrections\(\)/);
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(hook, /store\.record\(sid\)/);
  const builders = read("apps/web/src/lib/offline/offlineOutbox.ts");
  assert.match(builders, /lessonshell-complete:/);
  // The drifted legacy builder (payload no longer matching any live endpoint)
  // must stay gone.
  assert.doesNotMatch(builders, /queueSessionComplete/);
});

/** CGV-01/03 continued: the shared caregiver screens + access surfaces. */
test("caregiver extras + access screens are grant-scoped with real invite controls", () => {
  const extras = read("apps/mobile/src/screens/CaregiverExtras.tsx");
  // Grant scoping now flows through the canonical resolver (which itself
  // resolves caregivers via listCaregiverLearners) with an explicit switcher.
  assert.match(extras, /useGuardianLearners\(/);
  assert.match(extras, /<LearnerSwitcher/);
  assert.doesNotMatch(extras, /listLearnersForParent/);
  const access = read("apps/mobile/src/screens/AccessScope.tsx");
  assert.match(access, /listMyInvitations/);
  assert.match(access, /acceptInvitation\(inv\.id\)/);
  assert.match(access, /declineInvitation\(inv\.id\)/);
  // A failed invitation load must not render as "no pending invitations".
  assert.match(access, /setFailed\(true\)/);
});

/**
 * Parent multi-learner selection: every guardian per-learner surface uses the
 * shared AppContext-backed picker — no screen pins the first roster entry.
 */
test("guardian surfaces share the multi-learner picker (no first-child pinning)", () => {
  for (const f of ["GuardianProgress", "ParentSessions", "ParentCalendar", "ParentReports", "ParentNotifications", "LearnerWork"]) {
    const src = read(`apps/mobile/src/screens/${f}.tsx`);
    // The shared picker is now role-aware and may take a domain-permission arg
    // (e.g. useGuardianLearners({ permission: "caregiver.schedule.view" })).
    assert.match(src, /useGuardianLearners\(/, `${f} must use the shared picker`);
    assert.match(src, /<LearnerSwitcher/, `${f} must render the switcher`);
    assert.doesNotMatch(src, /learners\.data\?\.\[0\]/, `${f} must not pin the first learner`);
  }
  const ctx = read("apps/mobile/src/AppContext.tsx");
  assert.match(ctx, /activeLearnerId/);
});

/**
 * RS-P0-01: the guardian surfaces that are ALSO routed for caregivers resolve
 * learners from the caregiver's ACCEPTED access grants (never the parent
 * roster) and gate each per-domain read on the caregiver's real permission for
 * the active learner — the same permission keys web's PermissionGuarded checks.
 */
test("caregiver-routed guardian surfaces are grant-scoped and permission-gated", () => {
  // The role-aware resolver: caregivers resolve via grants, and the parent
  // roster read is only ever reached on the non-caregiver branch.
  const picker = read("apps/mobile/src/components/LearnerPicker.tsx");
  assert.match(picker, /listCaregiverLearners/, "resolver must have a caregiver grant branch");
  assert.match(picker, /getCaregiverEffective/, "resolver must load effective permissions for caregivers");
  assert.match(picker, /isCaregiver\s*\?[\s\S]{0,80}?:\s*api\.listLearnersForParent/, "parent roster must be gated behind isCaregiver");
  assert.match(picker, /export function ScopeGate/, "resolver must export the caregiver authority gate");
  // mustChoose: a caregiver with >1 grant and no explicit pick must NOT silently
  // fall to the first learner.
  assert.match(picker, /mustChoose/);

  // Each caregiver-routed surface passes its domain permission and renders the gate.
  const domain = {
    ParentSessions: "caregiver.schedule.view",
    ParentCalendar: "caregiver.schedule.view",
    ParentNotifications: "caregiver.notifications.receive",
    GuardianProgress: "caregiver.progress.view",
    CaregiverExtras: "caregiver.assignments.view",
  };
  for (const [f, key] of Object.entries(domain)) {
    const src = read(`apps/mobile/src/screens/${f}.tsx`);
    assert.match(src, new RegExp(`useGuardianLearners\\(\\{[^}]*permission:\\s*"${key.replace(/\./g, "\\.")}"`), `${f} must request its domain permission`);
    assert.match(src, /<ScopeGate/, `${f} must render the caregiver authority gate`);
  }

  // Resources + RoleReports resolve caregivers via grants, never the parent roster.
  for (const f of ["Resources", "RoleReports"]) {
    const src = read(`apps/mobile/src/screens/${f}.tsx`);
    assert.doesNotMatch(src, /listLearnersForParent/, `${f} must not read the parent roster for caregivers`);
  }
  const roleReports = read("apps/mobile/src/screens/RoleReports.tsx");
  assert.match(roleReports, /useGuardianLearners/, "RoleReports caregiver branch must use the canonical grants resolver");
  assert.match(roleReports, /caregiver\.reports\.view/, "RoleReports must gate caregiver reads on reports.view");
  assert.match(roleReports, /<LearnerSwitcher/, "RoleReports must render the explicit multi-grant learner switcher");
  assert.match(roleReports, /<ScopeGate/, "RoleReports must render the caregiver authority gate");
  // PR3-P1-07: no silent first-grant pin — caregiver selection comes from the
  // resolver. (The teacher branch's first-REPORT read is unrelated and fine.)
  assert.doesNotMatch(roleReports, /[gG]rants[^\n]*\[0\]/, "RoleReports must not silently pin the first accepted grant");
});

/**
 * A11-02: mobile accessibility settings ride the CANONICAL contract + backend
 * (assessment-svc accessibility-preferences), so a setting made on any device
 * follows the learner; the switch-scan interval is the contract's clamped,
 * learner-tunable value — not a hardcoded constant.
 */
test("accessibility preferences sync through the canonical contract", () => {
  const profile = read("apps/mobile/src/learnerProfile.tsx");
  assert.match(profile, /@aivo\/accessibility-contract/);
  assert.match(profile, /accessibility-preferences/);
  assert.match(profile, /clampScanDelayMs/);
  const scan = read("apps/mobile/src/components/SwitchScan.tsx");
  assert.match(scan, /scanDelayMs/);
  assert.doesNotMatch(scan, /SCAN_INTERVAL = 1700/);
});
