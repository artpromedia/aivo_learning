#!/usr/bin/env node
/**
 * Mandatory-journey coverage register (Prompt 4, "MANDATORY JOURNEYS" 1–26).
 *
 * Every mandatory journey is either MAPPED to the Maestro flows that
 * exercise it, or carries an explicit EXCEPTION with the reason it cannot
 * run deterministically in the CI device lanes, the compensating evidence
 * that exists instead, and the concrete re-enable condition. The
 * certification manifest embeds this register verbatim, so a release's
 * evidence names its own gaps instead of hiding them (Prompt 4 WS6: the
 * manifest must be honest about what was and was not certified).
 *
 * RULES (asserted by src/__tests__/e2e-journey-coverage.test.ts):
 *  - every journey has flows OR an exception, never neither, never both;
 *  - every referenced flow exists on disk;
 *  - exceptions carry reason + compensatingEvidence + reEnable (no bare
 *    "skipped" — an exception without a path back is a deletion).
 */
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FLOWS_DIR = join(ROOT, ".maestro", "flows");

export const MANDATORY_JOURNEYS = {
  "01-fresh-adult-email-signup": {
    exception: {
      reason:
        "Fresh account creation against the staging Clerk instance mints a durable identity per run; without a disposable-identity pool the fixture set grows unbounded (the 21-orphan pile-up class).",
      compensatingEvidence:
        "clerk-start-methods.yaml proves the signup door renders and routes; activation-v2 signup UI is covered by jest (ActivationWelcome) against the live Login component.",
      reEnable:
        "Provision a Clerk test-instance identity pool with automatic expiry, then add signup-fresh-adult.yaml using +clerk_test addresses.",
    },
  },
  "02-apple-login-ios": {
    exception: {
      reason:
        "Sign in with Apple runs in ASAuthorizationController system UI that Maestro cannot drive on an unsigned simulator build, and Apple test accounts require interactive 2FA.",
      compensatingEvidence:
        "clerk-identity-review.yaml asserts the Apple provider row renders with its honest 'Not linked' state.",
      reEnable: "Device-lab run with a signed build and a managed Apple test account (real-device tag).",
    },
  },
  "03-google-login": {
    exception: {
      reason:
        "Google blocks automated WebView/browser sign-ins by policy (automation is detected and refused), so a deterministic CI assertion on the Google OAuth screen is impossible by design.",
      compensatingEvidence:
        "clerk-identity-review.yaml asserts the Google provider row and its linkage state; the OAuth return path is covered by the deep-link return flows (deeplink-held-through-signin.yaml).",
      reEnable: "Device-lab run with a managed Google Workspace test account exempted from bot checks.",
    },
  },
  "04-microsoft-login": {
    exception: {
      reason: "Same automated-sign-in refusal class as Google (Entra ID conditional access + bot detection).",
      compensatingEvidence: "clerk-identity-review.yaml asserts the Microsoft Entra ID provider row and linkage state.",
      reEnable: "Device-lab run with an Entra test tenant that allows programmatic sign-in.",
    },
  },
  "05-sms-authentication": {
    exception: {
      reason:
        "No deterministic SMS receipt path exists in CI; the product's SMS sign-up pivot deliberately steers to the e-mail door (see the auth pivot dead-end fix on main).",
      compensatingEvidence: "clerk-start-methods.yaml asserts the SMS door's steer-to-email behavior.",
      reEnable: "A test-mode SMS provider number with API-readable inbox, then sms-auth.yaml.",
    },
  },
  "06-browser-captcha-return": {
    exception: {
      reason:
        "CAPTCHA is anti-automation by definition — a flow that passes it deterministically would prove the CAPTCHA broken, not the app working.",
      compensatingEvidence:
        "deeplink-held-through-signin.yaml and deeplink-held-through-relaunch.yaml prove the app-side contract: context held across an external auth round-trip and restored on return.",
      reEnable: "Clerk test-mode bypass token for staging (never production), then browser-captcha-return.yaml.",
    },
  },
  "07-legacy-identity-user": { flows: ["login-parent.yaml", "login-learner.yaml"] },
  "08-invite-acceptance": { flows: ["push-deeplink-open.yaml"] },
  "09-parent-activation-first-value": { flows: ["activation-happy-path.yaml"] },
  "10-free-selection": { flows: ["activation-plan-free-one-tap.yaml"] },
  "11-pro-test-purchase": { flows: ["billing-play-lifecycle.yaml", "billing-play-no-stripe.yaml"] },
  "12-premium-test-purchase": {
    exception: {
      reason:
        "Completing a real store purchase requires a signed build and a store sandbox tester signed into the device — CI emulators run unsigned/sideloaded builds outside the store sandbox.",
      compensatingEvidence:
        "billing-play-lifecycle.yaml drives the Premium tile to the Play sheet boundary; catalog pricing is store-sourced and unit-asserted (PlanScreen/plan tests).",
      reEnable: "Device-lab run with a Play licensed-tester / TestFlight sandbox account (real-device tag).",
    },
  },
  "13-restore-purchase": { flows: ["billing-restore-empty.yaml"] },
  "14-learner-pin": { flows: ["login-learner.yaml"] },
  "15-same-device-learner-handoff": { flows: ["parent-learner-switch.yaml", "deeplink-multichild-pin-handoff.yaml"] },
  "16-parent-return-gate": { flows: ["rbac-learner-denied-parent-billing.yaml"] },
  "17-caregiver-journey": { flows: ["caregiver-journey.yaml", "caregiver-restricted-section.yaml"] },
  "18-teacher-journey": { flows: ["teacher-journey.yaml", "iep-lifecycle.yaml"] },
  "19-therapist-journey": { flows: ["therapist-journey.yaml"] },
  "20-iep-upload": {
    exception: {
      reason:
        "Document upload from an emulator requires a seeded file-picker payload and a staging IEP-document fixture that the fixture controller does not yet provision (uploads are durable learner records — the reset story must exist first).",
      compensatingEvidence:
        "teacher-journey.yaml asserts the IEP workspace surface; the IEP upload API path is covered by apps/web service tests.",
      reEnable:
        "Fixture-controller support for provisioning + resetting an IEP document on learner.alpha, then iep-upload.yaml with adb push of the fixture PDF.",
    },
  },
  "21-baseline-completion": { flows: ["activation-happy-path.yaml"] },
  "22-interrupted-baseline-recovery": { flows: ["activation-resume-after-kill.yaml"] },
  "23-deep-links": {
    flows: [
      "deeplink-back-restores-context.yaml",
      "deeplink-billing-upgrade-context.yaml",
      "deeplink-held-through-relaunch.yaml",
      "deeplink-held-through-signin.yaml",
      "deeplink-homework-assignment-scheme.yaml",
      "deeplink-homework-assignment.yaml",
      "deeplink-learner-quiz-cold-scheme.yaml",
      "deeplink-learner-quiz-cold.yaml",
      "deeplink-learner-quiz-warm.yaml",
      "deeplink-multichild-pin-handoff.yaml",
      "deeplink-parent-curriculum-tab.yaml",
      "deeplink-parent-edit-form.yaml",
      "deeplink-parent-edit-form-scheme.yaml",
      "deeplink-resource-slug.yaml",
      "deeplink-resource-slug-scheme.yaml",
      "deeplink-stage-homework-mode.yaml",
      "deeplink-wrong-role-recovery.yaml",
      "deeplink-wrong-role-recovery-scheme.yaml",
      "push-deeplink-open.yaml",
    ],
  },
  // P04: learner-lesson-complete-recovery — a lesson's completion claim lost
  // to an airplane-mode drop, retried offline, carried across a kill and
  // relaunch, and reconciled with the server on reconnect.
  "24-offline-server-error-recovery": { flows: ["offline-resume.yaml", "learner-lesson-complete-recovery.yaml"] },
  "25-account-deletion-request-and-cancel": {
    exception: {
      reason:
        "Account deletion is a web-surface flow (parent privacy settings); the mobile app links out to it. Automating it from the device would drive the browser, not the app under test.",
      compensatingEvidence:
        "apps/web accountDeletion service tests cover request, cancel, and the analytics de-link propagation (product-analytics.test.ts + accountDeletion audit rows).",
      reEnable: "If deletion ever ships as a native mobile surface, add account-deletion.yaml the same release.",
    },
  },
  "26-dynamic-type-screen-reader-smoke": {
    flows: ["login-parent.yaml", "login-learner.yaml", "learner-lesson-complete.yaml"],
    note:
      "Certified via the device-matrix a11y lane: the smoke suite re-runs with font_scale 1.3 + animations off (reduced motion) on small-phone-api30 — see deviceMatrix() in e2e-plan.mjs. Screen-reader (TalkBack/VoiceOver) driving is not automatable through Maestro; the flows assert accessibility-tree visibility of every target, which is the machine-checkable proxy.",
  },
};

/** Validation used by tests and the certification generator. */
export function validateJourneyCoverage() {
  const onDisk = new Set(readdirSync(FLOWS_DIR).filter((f) => f.endsWith(".yaml")));
  const problems = [];
  for (const [journey, def] of Object.entries(MANDATORY_JOURNEYS)) {
    const hasFlows = Array.isArray(def.flows) && def.flows.length > 0;
    const hasException = def.exception != null;
    if (hasFlows === hasException) {
      problems.push(`${journey}: must have flows XOR exception`);
      continue;
    }
    if (hasFlows) {
      for (const f of def.flows) if (!onDisk.has(f)) problems.push(`${journey}: flow ${f} does not exist`);
    } else {
      for (const key of ["reason", "compensatingEvidence", "reEnable"]) {
        if (typeof def.exception[key] !== "string" || def.exception[key].length < 20) {
          problems.push(`${journey}: exception.${key} missing or too thin`);
        }
      }
    }
  }
  return problems;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const problems = validateJourneyCoverage();
  if (problems.length) {
    for (const p of problems) console.error(`::error title=journey coverage::${p}`);
    process.exit(1);
  }
  const mapped = Object.values(MANDATORY_JOURNEYS).filter((d) => d.flows).length;
  console.log(
    `journey coverage OK: ${mapped} journeys flow-mapped, ${Object.keys(MANDATORY_JOURNEYS).length - mapped} documented exceptions`,
  );
}
