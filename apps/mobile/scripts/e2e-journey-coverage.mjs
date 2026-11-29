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
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basename, join, resolve } from "node:path";
import { loadManifest, MANIFEST_RELPATH, PLATFORM_EVIDENCE_KEY } from "../../../scripts/ci/journey-manifest-lib.mjs";
import { releaseBindingProblems } from "../../../scripts/ci/verify-e2e-certification.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FLOWS_DIR = join(ROOT, ".maestro", "flows");
const JOURNEY_MANIFEST = resolve(ROOT, "..", "..", MANIFEST_RELPATH);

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
export function validateJourneyCoverage(definitions = MANDATORY_JOURNEYS) {
  const onDisk = new Set(readdirSync(FLOWS_DIR).filter((f) => f.endsWith(".yaml")));
  const problems = [];
  for (const [journey, def] of Object.entries(definitions)) {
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

const COMMIT = /^[a-f0-9]{40}$/i;
const RECEIPT_ID = /^[a-z0-9][a-z0-9._:@/+-]{0,159}$/i;

function recordsForJourney(journey, platform, evidence, documents) {
  if (typeof evidence !== "string") return [];
  return documents.flatMap((record) => {
    if (!COMMIT.test(record?.sha ?? "") || record.platform !== platform) return [];
    if (record.schema === "aivo.e2e-closure-journey-receipt/1" &&
        record.journeyId === journey && record.evidence === evidence) {
      return [{
        endedAt: Date.parse(record.finishedAt),
        receiptId: record.receiptId,
        outcome: record.outcome,
        commit: record.sha,
      }];
    }
    if (platform === "web" || record.e2eCertificationVersion !== 1 ||
        record.workflow !== "mobile-e2e.yml" ||
        !/^[a-f0-9]{64}$/i.test(record.artifact?.sha256 ?? "") ||
        !/^\d+$/.test(record.runId) || !/^\d+$/.test(record.runAttempt) || !Array.isArray(record.flows)) return [];
    if (releaseBindingProblems(record, { sha: record.sha }).length) return [];
    const flows = record.flows.filter((flow) => flow?.flow === basename(evidence));
    if (flows.length !== 1) return [];
    const [flow] = flows;
    return [{
      endedAt: Date.parse(flow.finishedAt),
      receiptId: `${record.runId}.${record.runAttempt}/${flow.flow}`,
      outcome: flow.ledgerCheck && flow.ledgerCheck !== "passed" ? "failed" : flow.status,
      commit: record.sha,
    }];
  }).filter((receipt) =>
    Number.isFinite(receipt.endedAt) && RECEIPT_ID.test(receipt.receiptId ?? "") &&
    ["passed", "failed", "held", "unavailable"].includes(receipt.outcome),
  );
}

/** Latest closure receipt for each required journey/platform pair. */
export function coverageLedger(journeys, documents = []) {
  return journeys.map(({ id, requiredPlatforms, evidence }) => ({
    id,
    requiredPlatforms,
    lastReceipts: Object.fromEntries(
      requiredPlatforms.map((platform) => {
        const records = recordsForJourney(id, platform, evidence[PLATFORM_EVIDENCE_KEY[platform]], documents);
        records.sort((a, b) => b.endedAt - a.endedAt || b.receiptId.localeCompare(a.receiptId));
        return [platform, records[0] ?? null];
      }),
    ),
  }));
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const problems = validateJourneyCoverage();
  if (problems.length) {
    for (const p of problems) console.error(`::error title=journey coverage::${p}`);
    process.exit(1);
  }
  if (process.argv[2] === "--ledger") {
    // Optional directory of lead-recorded closure receipts and mobile CI
    // certification JSON files. See docs/e2e-closure/README.md.
    const directory = process.argv[3];
    const receipts = directory
      ? readdirSync(directory).filter((name) => name.endsWith(".json"))
        .map((name) => JSON.parse(readFileSync(join(directory, name), "utf8")))
      : [];
    const manifest = loadManifest(JOURNEY_MANIFEST);
    console.log("# Journey coverage ledger\n");
    console.log(`Manifest \`${manifest.revision}\`. Generated with \`node apps/mobile/scripts/e2e-journey-coverage.mjs --ledger [receipt-directory]\`. Each matching receipt records an outcome for one candidate and platform.\n`);
    console.log("| Journey | Required platforms | Last candidate receipt |\n| --- | --- | --- |");
    for (const { id, requiredPlatforms, lastReceipts } of coverageLedger(manifest.journeys, receipts)) {
      const last = requiredPlatforms.map((platform) => {
        const receipt = lastReceipts[platform];
        return receipt
          ? `${platform} \`${receipt.receiptId}\` (${receipt.outcome}, \`${receipt.commit.slice(0, 8)}\`)`
          : `${platform} pending`;
      }).join("<br>");
      console.log(`| \`${id}\` | ${requiredPlatforms.join(", ")} | ${last} |`);
    }
  } else {
    const mapped = Object.values(MANDATORY_JOURNEYS).filter((d) => d.flows).length;
    console.log(
      `journey coverage OK: ${mapped} journeys flow-mapped, ${Object.keys(MANDATORY_JOURNEYS).length - mapped} documented exceptions`,
    );
  }
}
