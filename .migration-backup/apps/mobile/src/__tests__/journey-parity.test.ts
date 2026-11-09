import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  ONBOARDING_STEPS,
  stationDotStates,
} from "../components/onboarding/onboardingProgress.ts";
import {
  JOURNEY_ROLES,
  ROLE_GLYPH,
  isGuardianRole,
  journeyRoleFor,
} from "../../../web/src/lib/journey/roles.ts";
import {
  JOURNEY_STATUSES,
  STATUS_GLYPH,
  statusForReadinessEntry,
  statusForStage,
} from "../../../web/src/lib/journey/status-grammar.ts";
import {
  INVITE_FAILURE_STATES,
  INVITE_RECOVERY,
  INVITE_STATES,
  INVITE_STATUS,
  inviteStateFor,
} from "../../../web/src/lib/journey/invite-states.ts";

/**
 * Web ↔ native parity for the family adaptive-learning journey design system
 * (design_handoff_family_journey).
 *
 * The handoff's rule is that both platforms use the SAME server-derived truth
 * and the SAME grammar — "do not maintain separate web and mobile state
 * machines with different truth rules". This suite is what makes that
 * checkable rather than aspirational: it imports the *actual web modules*
 * (reachable from native through the `@/` alias at build time and through a
 * relative path here) and exercises them under the native test runner, so a
 * divergence is a failing native test, not a design review finding.
 *
 * It also pins the one place native used to invent progress: the station bar.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(HERE, rel), "utf8");
const onboardingSrc = read("../screens/Onboarding.tsx");
const themeSrc = read("../theme.ts");

// ------------------------------------------------- shared grammar, one source

test("native runs the same six-role identity system as web", () => {
  assert.deepEqual([...JOURNEY_ROLES], ["parent", "teacher", "caregiver", "therapist", "learner", "school"]);
  for (const role of JOURNEY_ROLES) assert.ok(ROLE_GLYPH[role], `${role} needs a glyph`);
  // The structural rule the whole station exists for.
  for (const spelling of ["co_parent", "legal_guardian", "step_parent", "grandparent", "guardian"]) {
    assert.equal(journeyRoleFor(spelling), "parent", spelling);
    assert.equal(isGuardianRole(spelling), true, spelling);
  }
  assert.equal(journeyRoleFor("caregiver"), "caregiver");
  assert.equal(isGuardianRole("caregiver"), false);
});

test("native runs the same ten-state status grammar as web", () => {
  assert.equal(JOURNEY_STATUSES.length, 10);
  for (const status of JOURNEY_STATUSES) {
    assert.equal(typeof STATUS_GLYPH[status], "string", status);
  }
  const entry = {
    assessmentStatus: "invited",
    syncStatus: "none" as const,
    completionStatus: "pending" as const,
    source: "parent",
    relationshipStatus: "active",
  };
  assert.equal(statusForReadinessEntry({ ...entry, completionStatus: "completed" }), "complete");
  assert.equal(statusForReadinessEntry({ ...entry, assessmentStatus: "submitted_sync_failed" }), "failure");
  assert.equal(statusForReadinessEntry({ ...entry, assessmentStatus: "declined" }), "decision");
  assert.equal(statusForReadinessEntry(entry), "waiting");
  assert.equal(statusForStage({ id: "baseline", status: "blocked", blockers: [] }), "blocked");
});

test("native resolves the same fifteen invite states, each with a recovery", () => {
  assert.equal(INVITE_STATES.length, 15);
  for (const state of INVITE_FAILURE_STATES) {
    assert.ok(INVITE_RECOVERY[state].length > 0, `${state} must name a recovery`);
  }
  assert.equal(inviteStateFor({ duplicatePrincipal: true }), "duplicate");
  assert.equal(inviteStateFor({ inviteStatus: "ACCEPTED", relationshipStatus: "suspended" }), "suspended");
  assert.equal(
    inviteStateFor({ inviteStatus: "ACCEPTED", relationshipStatus: "active", assessmentStatus: "completed" }),
    "submitted_confirming",
  );
  assert.equal(INVITE_STATUS.delivery_failed, "failure");
});

// -------------------------------------------- the station bar projects truth

test("station dots claim COMPLETE only where the projection says complete", () => {
  const stages = [
    { id: "add_learner", status: "complete" as const, blockers: [] },
    { id: "parent_assessment", status: "active" as const, blockers: [] },
    { id: "contributors", status: "pending" as const, blockers: [] },
    { id: "official_record", status: "optional" as const, blockers: [] },
    { id: "baseline", status: "blocked" as const, blockers: [] },
    { id: "brain_approval", status: "pending" as const, blockers: [] },
  ];
  const dots = stationDotStates("contributors", stages);
  assert.equal(dots.addLearner, "complete");
  assert.equal(dots.contributors, "current");
  // `assessment` is ACTIVE on the server, and this device has moved past it:
  // honest "visited", never a ✓.
  assert.equal(dots.assessment, "visited");
  // `official_record` is optional, not complete — still not a ✓.
  assert.equal(dots.officialRecord, "todo");
  assert.equal(dots.baseline, "todo");
});

test("with no projection the bar claims nothing complete", () => {
  const dots = stationDotStates("baseline", null);
  assert.equal(dots.current, undefined, "sanity: keys are station ids");
  for (const step of ONBOARDING_STEPS) {
    assert.notEqual(dots[step], "complete", `${step} must not claim completion without server truth`);
  }
  assert.equal(dots.baseline, "current");
  assert.equal(dots.addLearner, "visited");
  assert.equal(dots.pin, "todo");
});

test("plan and pin are never claimed complete — the projection does not model them", () => {
  const stages = ONBOARDING_STEPS.map((s) => ({ id: s, status: "complete" as const, blockers: [] }));
  const dots = stationDotStates("pin", stages);
  assert.notEqual(dots.plan, "complete");
});

// ------------------------------------------------------------ wiring pins

test("the Onboarding screen paints dots from stationDotStates, not the step index", () => {
  assert.match(onboardingSrc, /stationDotStates\(phase, stages\)/);
  assert.match(onboardingSrc, /dots\[step\] === "complete" && s\.stationDotDone/);
  // The old index arithmetic must be gone from the bar.
  assert.doesNotMatch(onboardingSrc, /i < current && s\.stationDotDone/);
  // and the bar must receive the canonical stages, never derive them.
  assert.match(onboardingSrc, /getAdaptiveOnboardingProjection\(learnerId\)/);
});

test("native paints journey chips from the shared token group, not local hexes", () => {
  assert.match(themeSrc, /export const JOURNEY = T\.journey;/);
  assert.match(onboardingSrc, /JOURNEY\.statusCompleteFg/);
});
