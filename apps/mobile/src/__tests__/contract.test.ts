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
