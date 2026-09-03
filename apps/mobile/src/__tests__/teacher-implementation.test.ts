import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { WEB_TO_MOBILE_ROUTE_PARITY } from "../routeParity.ts";
import { destinationContract } from "../navigation/destinationContracts.ts";

/**
 * Classroom implementation surface (design handoff 2026-09, Surface F;
 * red-team P0-05 / P0-08) — native twin of web /teacher/implementation.
 *
 *   1. Both web routes (the inbox and the per-learner view) have a parity row
 *      that lands on TeacherImplementation, and the learner view consumes the
 *      learnerId from the RouteIntent (contract + evidence).
 *   2. The screen reads ONLY the canonical teacher projection through the
 *      canonical IEP client, never the legacy composite roster/IEP reads.
 *   3. It carries no authoring / signing / transition / activation control.
 *   4. The acknowledgment is the exact receipt-not-consent statement and the
 *      escalation trigger is the exact spec copy (from the shared catalog).
 *   5. Observation entry keeps ONE stable sourceEventId per draft so a retry
 *      dedupes server-side instead of duplicating.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const screen = read("apps/mobile/src/screens/TeacherImplementation.tsx");

test("both web implementation routes land on the native TeacherImplementation screen and the learner view consumes learnerId", () => {
  const teacher = WEB_TO_MOBILE_ROUTE_PARITY.teacher;
  assert.equal(teacher.implementation?.component, "TeacherImplementation");
  assert.equal(teacher.implementation?.mobileScreen, "implementation");
  assert.equal(teacher["implementation/[learnerId]"]?.component, "TeacherImplementation");
  assert.equal(teacher["implementation/[learnerId]"]?.mobileScreen, "implementation");
  const contract = destinationContract("TeacherImplementation");
  assert.ok(contract, "a destination contract must exist");
  assert.ok(contract!.consumes.includes("learnerId"));
  for (const ev of contract!.evidence) assert.ok(screen.includes(ev), `evidence "${ev}" must appear in the screen source`);
  assert.match(screen, /useRouteIntent\("implementation"\)/);
});

test("App.tsx routes the teacher \"implementation\" screen to TeacherImplementation", () => {
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /import \{ TeacherImplementation \} from "@mobile\/screens\/TeacherImplementation"/);
  assert.match(app, /role === "teacher" && screen === "implementation" \? <TeacherImplementation/);
  // Reachable from the native caseload, exactly like the web caseload page.
  assert.match(read("apps/mobile/src/screens/TeacherIep.tsx"), /setScreen\("implementation"\)/);
});

test("the screen reads only the canonical teacher projection — never the legacy composite", () => {
  assert.match(screen, /from "@mobile\/lib\/api\/iepCanonical"/);
  for (const fn of ["getTeacherImplementation(", "getTeacherImplementationLearner(", "acknowledgeResponsibility(", "createObservation(", "raiseImplementationBlocker("]) {
    assert.ok(screen.includes(fn), `must call ${fn}`);
  }
  for (const legacy of ["api.getLivingIep(", "api.listStudentsForTeacher(", "api.getIepTeam(", "brain_states", "family-svc"]) {
    assert.ok(!screen.includes(legacy), `must not read through ${legacy}`);
  }
  // Honest states: not-enabled and revoked/denied render named states, never a blank list.
  assert.match(screen, /isCanonicalNotEnabled\(/);
  assert.match(screen, /IEP_CAPABILITY_REQUIRED/);
  assert.match(screen, /revokedTitle/);
});

test("no authoring, signing, transition, approval or activation control exists on the implementation screen", () => {
  for (const forbidden of [
    "activatePlan(", "api.activateIep(", "api.getActivationGate(", "createSignature(", "api.captureIepSignature(",
    "transitionPlan(", "api.amendIep(", "api.editIepPlaafp(", "api.addIepGoal(", "decideRecommendation(", "issueNotice(",
  ]) {
    assert.ok(!screen.includes(forbidden), `${forbidden} must not exist on the teacher implementation screen`);
  }
});

test("acknowledgment and escalation use the exact spec copy from the shared catalog", () => {
  const en = JSON.parse(read("apps/web/messages/en.json"));
  assert.equal(
    en.staffIep.implement.learner.acknowledge.statement,
    "This confirms you've received and read these responsibilities. It isn't a signature, consent, or a promise of compliance.",
  );
  assert.equal(en.staffIep.implement.learner.acknowledge.cta, "Acknowledge received");
  assert.equal(en.staffIep.implement.learner.blocker.trigger, "I can't implement this");
  assert.equal(en.staffIep.implement.learner.observation.cta, "Record observation");
  assert.match(screen, /useTranslations\("staffIep\.implement\.learner\.acknowledge"\)/);
  assert.match(screen, /t\("statement"\)/);
  assert.match(screen, /useTranslations\("staffIep\.implement\.learner\.blocker"\)/);
  assert.match(screen, /t\("trigger"\)/);
  // The receipt is rendered from the server response, never fabricated.
  assert.match(screen, /res\.data\.receipt\.id/);
});

test("observation quick entry keeps one stable sourceEventId per draft and never pretends an unsent entry was recorded", () => {
  assert.match(screen, /sourceEventId: `teacher-obs-\$\{learnerId\}-\$\{measure\.goalId\}-\$\{Date\.now\(\)\}`/);
  assert.match(screen, /sourceEventId: draft\.sourceEventId/);
  assert.match(screen, /draftOnDevice/);
  assert.match(screen, /t\("retry"\)/);
  // Date and setting are prefilled; value is the first field (keypad-first).
  assert.match(screen, /setting: "classroom"/);
  assert.match(screen, /keyboardType="decimal-pad"/);
});
