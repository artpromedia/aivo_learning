import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  ONBOARDING_STEPS,
  parseStoredProgress,
  progressKeyFor,
  progressPointerKeyFor,
  revalidateStoredStep,
  stationDotStates,
  type ProgressReads,
} from "../components/onboarding/onboardingProgress.ts";
import { emptyInviteForm } from "../../../web/src/lib/onboarding/contributor-step.ts";
import {
  buildAffiliationPayload,
  confirmFailureKindFor,
} from "../../../web/src/lib/onboarding/build-affiliation-payload.ts";

/**
 * First-run onboarding — web-sequence parity (defect: mobile skipped the
 * Plan and Contributors stations), updated for the CTX non-duplication
 * mandate: the school station LEFT the sequence — the Parent Assessment's
 * education-context step owns the initial capture, and SchoolStep survives
 * as the full editor plus the assessment-embedded `collect` variant.
 *
 * Pins:
 *  (a) the 8-station order addLearner → plan → assessment → contributors →
 *      officialRecord → baseline → review → pin, in BOTH the screen's Phase
 *      union and the shared progress lib — and NO school station / no
 *      SchoolStep render inside onboarding (one mode-ask surface);
 *  (b) the plan station's three real activation rails (Free / StoreKit /
 *      Stripe Checkout);
 *  (c) the contributors station's saga contract (invite+require, therapist
 *      discipline, honest 207-partial handling);
 *  (d) SchoolStep's persisting identity-svc write (confirmAffiliation) in
 *      editor mode, and the collect variant that never writes;
 *  (e) the durable-progress lib: keyed by user AND learner, revalidated
 *      against real server reads, with pre-CTX "school" cursors migrating
 *      to "plan";
 *  (f) required-toggle default FALSE (web emptyInviteForm parity — NOT the
 *      CareTeam screen's required-by-default);
 *  (g) the education-context assessment step: closed vocabularies, embedded
 *      collect-mode SchoolStep (mode supplied — no second selector), and no
 *      canonical write from the step itself.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(HERE, rel), "utf8");

const onboardingSrc = read("../screens/Onboarding.tsx");
const schoolSrc = read("../components/onboarding/SchoolStep.tsx");
const planSrc = read("../components/onboarding/PlanStep.tsx");
const contributorsSrc = read("../components/onboarding/ContributorsStep.tsx");
const officialRecordSrc = read("../components/onboarding/OfficialRecordStep.tsx");
const progressSrc = read("../components/onboarding/onboardingProgress.ts");

// ---------------------------------------------------------------- (a) order

test("(a) the Phase union runs the full web sequence in order", () => {
  const match = /type Phase =([^;]+);/.exec(onboardingSrc);
  assert.ok(match, "Onboarding.tsx must declare its Phase union");
  const phases = [...match![1].matchAll(/"([a-zA-Z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(phases, [
    "addLearner",
    "plan",
    "assessment",
    "contributors",
    "officialRecord",
    "baseline",
    "review",
    "pin",
  ]);
  assert.ok(phases.indexOf("plan") > phases.indexOf("addLearner"));
  assert.ok(phases.indexOf("plan") < phases.indexOf("assessment"));
  assert.ok(phases.indexOf("contributors") > phases.indexOf("assessment"));
  // The official-record station sits between contributors and the baseline.
  assert.ok(phases.indexOf("officialRecord") > phases.indexOf("contributors"));
  assert.ok(phases.indexOf("officialRecord") < phases.indexOf("baseline"));
});

test("(a) CTX non-duplication: onboarding hosts NO school station or mode ask", () => {
  // The assessment's education-context step is the ONE mode-ask surface —
  // the flow must not render SchoolStep or carry a school phase.
  assert.ok(!onboardingSrc.includes("<SchoolStep"), "onboarding must not render SchoolStep");
  assert.doesNotMatch(onboardingSrc, /"school"/, "no school phase may exist");
  assert.match(onboardingSrc, /advance\("plan", res\.data\.id\)/, "addLearner must advance straight to plan");
});

test("(a) the progress lib pins the same 8 stations", () => {
  assert.deepEqual(
    [...ONBOARDING_STEPS],
    ["addLearner", "plan", "assessment", "contributors", "officialRecord", "baseline", "review", "pin"],
  );
});

test("(a) the screen renders the stations through the step components", () => {
  for (const needle of ["<PlanStep", "<ContributorsStep", "<OfficialRecordStep"]) {
    assert.ok(onboardingSrc.includes(needle), `Onboarding.tsx must render ${needle}`);
  }
});

// ------------------------------------------------------ (a2) official record

test("(a2) the official-record station is honest: no dead upload button, web hand-off, skippable", () => {
  // No native upload surface exists — the step must not pretend to have one.
  assert.doesNotMatch(officialRecordSrc, /createIepIngestion/);
  // It renders the server-truth projection status…
  assert.match(officialRecordSrc, /getAdaptiveOnboardingProjection/);
  assert.match(officialRecordSrc, /stationStateFromProjection/, "status must come from the shared station model");
  assert.match(officialRecordSrc, /statusOnFile/);
  assert.match(officialRecordSrc, /statusInReview/);
  assert.match(officialRecordSrc, /statusNone/);
  // …directs the guardian to the web for upload + claim review…
  assert.match(officialRecordSrc, /webHint/);
  // …states the never-auto-placement rule, and stays skippable.
  assert.match(officialRecordSrc, /neverAuto/);
  assert.match(officialRecordSrc, /skip/);
});

test("(a2) the assessment always hands off to the contributor station", () => {
  // Web parity: the invite step follows every parent assessment. It used to
  // be skipped whenever the baseline could start, which is the default path.
  assert.match(
    onboardingSrc,
    /<AssessmentForm[^/]*onComplete=\{\(\) => advance\("contributors", learnerId\)\}/,
    "the assessment must advance to contributors",
  );
  assert.doesNotMatch(onboardingSrc, /canStartBaseline \? "baseline"/, "the baseline gate must not skip the contributor station");
});

test("(a2) contributors hands off to the official-record station, which hands off to the baseline", () => {
  assert.match(
    onboardingSrc,
    /<ContributorsStep[^/]*onContinue=\{\(\) => advance\("officialRecord"/,
    "contributors must advance to officialRecord",
  );
  assert.match(
    onboardingSrc,
    /<OfficialRecordStep[^/]*onContinue=\{\(\) => advance\("baseline"/,
    "officialRecord must advance to baseline",
  );
});

// ---------------------------------------------------------------- (b) plan

test("(b) the plan step drives all three real activation rails", () => {
  assert.match(planSrc, /api\.activateFreePlan\(/, "Free must be a server-confirmed activation");
  assert.match(planSrc, /api\.verifyApplePurchase\(/, "iOS purchases must be server-verified");
  assert.match(planSrc, /api\.startLearnerCheckout\(/, "non-iOS paid must use real Stripe Checkout");
  // StoreKit hygiene: the native transaction is finished only after the
  // server verified it (same rail as Billing.tsx).
  assert.match(planSrc, /finishTransaction\(/);
  assert.ok(
    planSrc.indexOf("api.verifyApplePurchase") < planSrc.indexOf("finishTransaction(purchase.value)"),
    "finishTransaction must come after server verification",
  );
  // Completion is server truth: the step re-reads the learner plan.
  assert.match(planSrc, /api\.getLearnerPlan\(/);
  assert.match(planSrc, /AppState\.addEventListener/, "foregrounding must re-read the plan (awaitingPayment mirror)");
});

// ---------------------------------------------------------- (c) contributors

test("(c) the contributors step reuses the invite+require saga with discipline + partial handling", () => {
  assert.match(contributorsSrc, /api\.inviteBaselineContributor\(/);
  assert.match(contributorsSrc, /THERAPIST_DISCIPLINES/, "therapist discipline picker must exist");
  assert.match(contributorsSrc, /discipline/, "the saga payload must carry the discipline");
  assert.match(contributorsSrc, /sagaOutcome\(/, "HTTP 207 results must be classified by the shared sagaOutcome");
  assert.match(contributorsSrc, /outcome\.kind === "partial" \? t\("invitePartial"\)/, "only a true partial shows the retry copy");
  assert.match(contributorsSrc, /thub\(outcome\.denialKey\)/, "a plan/policy refusal must show the denial copy, not the partial copy");
  assert.match(
    contributorsSrc,
    /denialUpgradePrompt\(outcome\.denialKey, form\.role, outcome\.recommendedPlanId\)[\s\S]*kind: "upgrade"/,
    "a role the plan doesn't include must become the upgrade prompt, not an error",
  );
  assert.match(contributorsSrc, /resolveDeepRoute\("parent", \["billing", "upgrade"\]/, "the upgrade CTA must route to Billing's upgrade intent");
  assert.match(contributorsSrc, /onPress=\{\(\) => goUpgrade\(invite\.prompt\.plan\)\}/);
  assert.match(contributorsSrc, /buildSagaPayload/, "payload must come from the shared, unit-tested builder");
});

// ---------------------------------------------------------------- (d) school

test("(d) the school step persists through the identity-svc affiliation contract", () => {
  assert.match(schoolSrc, /api\.resolveAffiliation\(/);
  assert.match(schoolSrc, /api\.confirmAffiliation\(/);
  assert.match(schoolSrc, /schoolingMode/);
  // The PATCH body comes from the ONE shared web/mobile builder — the step
  // must never hand-assemble district fields again.
  assert.match(schoolSrc, /buildAffiliationPayload\(/, "payload must come from the shared builder");
  assert.doesNotMatch(
    schoolSrc,
    /districtId:\s*pickedCandidate\?\.districtId\s*\?\?\s*null/,
    "the null-district payload shape (the iPad 'Nothing was changed' defect) must not return",
  );
  assert.match(schoolSrc, /hasSchoolBinding\(/, "the confirm CTA gate must share the builder's binding rule");
  assert.match(schoolSrc, /onSkip/, "the step must stay skippable (standards fallback)");
});

test("(d) external-school-only confirmations OMIT district fields (no nulls on the wire)", () => {
  // The exact scenario from the device failure: candidates offered, none
  // picked, an external school typed.
  const payload = buildAffiliationPayload({
    schoolingMode: "in_school",
    schoolBound: true,
    pickedCandidate: null,
    pickedRank: -1,
    candidateCount: 3,
    externalSchoolName: "Collin Powell Elementary",
    externalSchoolType: "public",
    academicYear: "2026-2027",
    gradeLevel: "3",
    queryKind: "zip",
  });
  assert.equal("districtId" in payload, false, "districtId key must be absent, not null");
  assert.equal("districtName" in payload, false, "districtName key must be absent, not null");
  assert.equal(payload.externalSchool?.name, "Collin Powell Elementary");
  assert.equal(payload.evidence?.dataSource, "parent_external_school");
  assert.equal(payload.confirmed, true);

  // Control: a picked candidate rides as strings with the NCES source.
  const control = buildAffiliationPayload({
    schoolingMode: "in_school",
    schoolBound: true,
    pickedCandidate: { districtId: "4818300", districtName: "Mansfield ISD" },
    pickedRank: 0,
    candidateCount: 3,
    externalSchoolName: "",
    academicYear: "2026-2027",
    queryKind: "zip",
  });
  assert.equal(control.districtId, "4818300");
  assert.equal(control.evidence?.dataSource, "nces_database");
});

test("(d) confirmation failures stay typed instead of one boolean", () => {
  // The step renders code-specific recovery copy + the sanitized ref.
  assert.match(schoolSrc, /confirmFailureFrom\(/, "failures must map through the shared typed helper");
  assert.match(schoolSrc, /ConfirmErrorNotice/, "the typed failure notice must render");
  assert.doesNotMatch(
    schoolSrc,
    /confirmErr[^\n]*useState\(false\)/,
    "confirmErr must no longer be a boolean",
  );
  assert.match(
    schoolSrc,
    /useState<ConfirmFailure \| null>/,
    "confirmErr must carry the typed failure (code kind + sanitized ref)",
  );
  assert.equal(confirmFailureKindFor("SVC_403"), "notLinked");
  assert.equal(confirmFailureKindFor("SVC_503"), "unavailable");
  assert.equal(confirmFailureKindFor("SVC_400"), "validation");
});

// ------------------------------------------------------------- (e) progress

test("(e) progress is keyed by userId AND learnerId", () => {
  const key = progressKeyFor("user-1", "learner-9");
  assert.ok(key.includes("user-1") && key.includes("learner-9"), key);
  assert.equal(key, "aivo.onboarding.user-1.learner-9");
  assert.equal(progressPointerKeyFor("user-1"), "aivo.onboarding.user-1.last-learner");
});

test("(e) invalid stored JSON starts safely from the beginning", () => {
  assert.equal(parseStoredProgress("not json"), null);
  assert.equal(parseStoredProgress(JSON.stringify({ step: "warp-drive" })), null);
  assert.equal(parseStoredProgress(null), null);
  assert.equal(parseStoredProgress(JSON.stringify({ step: "plan" }))?.step, "plan");
});

test("(e) a pre-CTX cursor stored at the retired school station resumes at plan", () => {
  assert.equal(parseStoredProgress(JSON.stringify({ step: "school" }))?.step, "plan");
});

function fakeReads(overrides: Partial<Record<keyof ProgressReads, unknown>> = {}) {
  const calls: string[] = [];
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  const reads = {
    getLearner: (id: string) => {
      calls.push("getLearner");
      return ok({ id });
    },
    getLearnerPlan: () => {
      calls.push("getLearnerPlan");
      return ok({ planId: "free" });
    },
    getOrCreateParentAssessment: () => {
      calls.push("getOrCreateParentAssessment");
      return ok({ submitted: true });
    },
    getBrainCloneReadiness: () => {
      calls.push("getBrainCloneReadiness");
      return ok({ sources: [{ type: "learner_baseline", status: "complete" }] });
    },
    getBrainCloneState: () => {
      calls.push("getBrainCloneState");
      return ok({ inReview: false });
    },
    ...overrides,
  } as unknown as ProgressReads;
  return { reads, calls };
}

test("(e) revalidation consults real server reads before honoring the cursor", async () => {
  const { reads, calls } = fakeReads();
  const step = await revalidateStoredStep(
    "l1",
    { step: "pin", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "pin");
  assert.ok(calls.includes("getLearnerPlan"), "plan truth must come from api.getLearnerPlan");
  assert.ok(calls.includes("getOrCreateParentAssessment"), "assessment truth must come from api.getOrCreateParentAssessment");
  assert.ok(calls.includes("getLearner"));
});

test("(e) a free plan WITHOUT the explicit Free choice re-opens the plan step", async () => {
  const { reads } = fakeReads();
  const step = await revalidateStoredStep(
    "l1",
    { step: "contributors", freeChosen: false, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "plan");
});

test("(e) missing server truth re-opens the earliest unproven step", async () => {
  // Assessment not submitted server-side → the cursor may not skip it.
  const { reads } = fakeReads({
    getOrCreateParentAssessment: () => Promise.resolve({ status: "success", data: { submitted: false } }),
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "baseline", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "assessment");

  // Learner gone server-side → start over.
  const gone = fakeReads({ getLearner: () => Promise.resolve({ status: "error" }) });
  assert.equal(
    await revalidateStoredStep("l1", { step: "plan", freeChosen: false, entry: "full", updatedAt: "" }, gone.reads),
    "addLearner",
  );

  // Clone still in review → pin cursor falls back to review.
  const inReview = fakeReads({
    getBrainCloneState: () => Promise.resolve({ status: "success", data: { inReview: true } }),
  });
  assert.equal(
    await revalidateStoredStep("l1", { step: "pin", freeChosen: true, entry: "full", updatedAt: "" }, inReview.reads),
    "review",
  );
});

test("(e) the progress lib source names the revalidation reads", () => {
  assert.match(progressSrc, /getLearnerPlan/);
  assert.match(progressSrc, /getOrCreateParentAssessment/);
  assert.match(progressSrc, /getBrainCloneReadiness/);
  assert.match(progressSrc, /getBrainCloneState/);
});

test("(e) the canonical projection replaces the sequential reads when it answers", async () => {
  const { reads, calls } = fakeReads({
    getAdaptiveOnboardingProjection: () => {
      return Promise.resolve({
        status: "success",
        data: {
          stages: [
            { id: "add_learner", status: "complete" },
            { id: "parent_assessment", status: "complete" },
            { id: "contributors", status: "complete" },
            { id: "official_record", status: "optional" },
            { id: "baseline", status: "complete" },
            { id: "profile_review", status: "complete" },
            { id: "brain_approval", status: "complete" },
          ],
        },
      });
    },
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "pin", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "pin");
  // ONE projection read answers the projection-owned stations; only the plan
  // station keeps its client-known read.
  assert.ok(calls.includes("getLearnerPlan"), "plan keeps its client-known check");
  assert.ok(!calls.includes("getLearner"), "learner existence comes from the projection");
  assert.ok(!calls.includes("getOrCreateParentAssessment"));
  assert.ok(!calls.includes("getBrainCloneReadiness"));
  assert.ok(!calls.includes("getBrainCloneState"));
});

test("(e) an unmet projection stage re-opens its mapped station", async () => {
  const { reads } = fakeReads({
    getAdaptiveOnboardingProjection: () =>
      Promise.resolve({
        status: "success",
        data: {
          stages: [
            { id: "add_learner", status: "complete" },
            { id: "parent_assessment", status: "active" },
            { id: "baseline", status: "blocked" },
          ],
        },
      }),
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "baseline", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "assessment");
});

test("(e) a REQUIRED official-record stage re-opens the official-record station", async () => {
  const { reads } = fakeReads({
    getAdaptiveOnboardingProjection: () =>
      Promise.resolve({
        status: "success",
        data: {
          stages: [
            { id: "add_learner", status: "complete" },
            { id: "parent_assessment", status: "complete" },
            { id: "contributors", status: "complete" },
            // A policy REQUIRES the document and it is not met yet.
            { id: "official_record", status: "blocked" },
            { id: "baseline", status: "pending" },
          ],
        },
      }),
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "baseline", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "officialRecord");
});

test("(e) an OPTIONAL official-record stage never gates a resume past it", async () => {
  const { reads } = fakeReads({
    getAdaptiveOnboardingProjection: () =>
      Promise.resolve({
        status: "success",
        data: {
          stages: [
            { id: "add_learner", status: "complete" },
            { id: "parent_assessment", status: "complete" },
            { id: "contributors", status: "complete" },
            { id: "official_record", status: "optional" },
            { id: "baseline", status: "complete" },
            { id: "profile_review", status: "complete" },
            { id: "brain_approval", status: "complete" },
          ],
        },
      }),
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "review", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "review");
});

test("(e) an OPTIONAL care team (nobody required, nobody invited) never gates a resume past it", async () => {
  const { reads } = fakeReads({
    getAdaptiveOnboardingProjection: () =>
      Promise.resolve({
        status: "success",
        data: {
          stages: [
            { id: "add_learner", status: "complete" },
            { id: "parent_assessment", status: "complete" },
            // The server reports an empty care team as optional, not complete.
            { id: "contributors", status: "optional" },
            { id: "official_record", status: "optional" },
            { id: "baseline", status: "active" },
          ],
        },
      }),
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "baseline", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "baseline");
});

test("(e) an optional care team is never drawn as a completed station", () => {
  const dots = stationDotStates("baseline", [
    { id: "add_learner", status: "complete", blockers: [] },
    { id: "parent_assessment", status: "complete", blockers: [] },
    { id: "contributors", status: "optional", blockers: [] },
  ]);
  assert.equal(dots.assessment, "complete");
  assert.equal(dots.contributors, "visited");
});

test("(e) projection unavailable falls back to the sequential-read path", async () => {
  const { reads, calls } = fakeReads({
    getAdaptiveOnboardingProjection: () =>
      Promise.resolve({ status: "error" as const, data: null }),
  });
  const step = await revalidateStoredStep(
    "l1",
    { step: "pin", freeChosen: true, entry: "full", updatedAt: "" },
    reads,
  );
  assert.equal(step, "pin");
  assert.ok(calls.includes("getLearner"), "fallback must consult the original reads");
  assert.ok(calls.includes("getOrCreateParentAssessment"));
  assert.ok(calls.includes("getBrainCloneReadiness"));
  assert.ok(calls.includes("getBrainCloneState"));
});

// ------------------------------------------------------------- (f) required

test("(f) the contributors required toggle defaults to FALSE (web parity)", () => {
  // The step starts from the SHARED web form model…
  assert.match(contributorsSrc, /emptyInviteForm\(\)/, "initial state must come from emptyInviteForm()");
  // …whose one legal starting state is required:false.
  assert.equal(emptyInviteForm().required, false);
  for (const role of ["teacher", "caregiver", "therapist"] as const) {
    assert.equal(emptyInviteForm(role).required, false);
  }
  // The GUARDIAN role is the shared contract's one design exception: a
  // co-parent's own parent assessment is pre-toggled to required.
  assert.equal(emptyInviteForm("parent").required, true);
  // And nothing in the step hardcodes the toggle on — role defaults come from
  // the shared contract, never a literal.
  assert.doesNotMatch(contributorsSrc, /required:\s*true/);
  assert.doesNotMatch(contributorsSrc, /useState\(true\)/);
});

// ----------------------------------------------- (g) education-context step

const eduStepSrc = read("../components/assessment/EducationContextStep.tsx");
const assessmentFormSrc = read("../components/AssessmentForm.tsx");

test("(g) SchoolStep grows the collect variant without losing the editor", () => {
  // Collect variant: mode SUPPLIED, identity reported upward, nothing written.
  assert.match(schoolSrc, /variant = "editor"/, "editor must stay the default");
  assert.match(schoolSrc, /fixedMode/, "collect must take the supplied mode");
  assert.match(schoolSrc, /onCollect/, "collect must report the binding upward");
  assert.match(schoolSrc, /CollectedSchoolBinding/, "the collected shape must be typed");
  // The mode chips and the confirm gate are editor-only (no second mode
  // selector, no write path, inside the assessment).
  assert.match(schoolSrc, /\{!collect \? \(\s*<>\s*<Text style=\{s\.title\}/, "header+mode chips must be editor-only");
});

test("(g) the education-context step uses closed vocabularies and never writes canonically", () => {
  // Vocabularies come from the SHARED web constructs module — one source.
  assert.match(eduStepSrc, /from "@\/lib\/assessment\/constructs"/);
  assert.match(eduStepSrc, /EDUCATION_SCHOOLING_MODES/);
  assert.match(eduStepSrc, /EDUCATION_SCHEDULE_RHYTHMS/);
  // The embedded school details run in collect mode with the mode supplied.
  assert.match(eduStepSrc, /variant="collect"/);
  assert.match(eduStepSrc, /fixedMode=\{mode\}/);
  // The step itself performs NO canonical write — the ONE projection inside
  // the submit route persists the context.
  assert.doesNotMatch(eduStepSrc, /confirmAffiliation/);
  assert.doesNotMatch(eduStepSrc, /patchAssessmentSection/);
});

test("(g) the parent assessment opens with the education step and submits through the shared keys", () => {
  assert.match(assessmentFormSrc, /respondentRole === "parent"/, "the edu step must be parent-only");
  assert.match(assessmentFormSrc, /<EducationContextStep/);
  assert.match(assessmentFormSrc, /EDU_SECTION_KEY, \.\.\.SECTION_KEYS/, "step keys must lead with educationContext");
  assert.match(
    assessmentFormSrc,
    /api\.patchAssessmentSection\(learnerId, EDU_SECTION_KEY, eduBag\)/,
    "the edu step must save through the same section PATCH",
  );
  assert.match(assessmentFormSrc, /validateEduBag/, "local mode-dependent validation must mirror the server's 422");
});
