/**
 * Protected-session adapter (Phase 14) contract tests. The React hook
 * itself is thin wiring; what must hold is (a) the pure engage gate —
 * protection only for policy-protected types with a granting entitlement —
 * enforced by BOTH the adapter pre-flight and the machine's readiness, and
 * (b) each screen declares the correct ProtectedSessionType with its REAL
 * lifecycle (source drift-locks, same pattern as e2e-coverage.test.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROTECTED_SESSION_TYPES } from "../focus/contract.ts";
import { shouldProtectSession } from "../focus/agentCore.ts";
import type { FocusPolicyConfig } from "../focus/contract.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCREENS = path.resolve(HERE, "../screens");

const POLICY: FocusPolicyConfig = {
  enabled: true,
  protectedSessionTypes: ["tutor_lesson", "baseline_assessment"],
  internalGuardRequired: true,
  requiredCapability: "in_app_focus_only",
  reducedProtectionAllowed: "never",
  screenPinningAllowed: true,
  iosShieldsRequired: false,
  guidedAccess: "off",
  maxSessionMinutes: 30,
  breakAllowance: { count: 1, minutes: 5 },
  releaseRoles: ["parent"],
  offlinePolicyLifetimeHours: 24,
  minAppVersion: "",
  minAivoosVersion: "",
  accessibilityAllowances: [],
  schedule: [],
  notificationBehavior: "unchanged",
};

const granted = { granted: true, reconciliationDelayed: false };

test("protection engages per session type ONLY when the policy protects it", () => {
  for (const type of PROTECTED_SESSION_TYPES) {
    const expected = POLICY.protectedSessionTypes.includes(type);
    assert.equal(
      shouldProtectSession(POLICY, granted, type),
      expected,
      `${type} should ${expected ? "" : "NOT "}be protected by this policy`,
    );
  }
});

test("no entitlement (or disabled policy) → no protection for any type", () => {
  for (const type of PROTECTED_SESSION_TYPES) {
    assert.equal(shouldProtectSession(POLICY, null, type), false);
    assert.equal(shouldProtectSession({ ...POLICY, enabled: false }, granted, type), false);
  }
});

function screenSource(name: string): string {
  return fs.readFileSync(path.join(SCREENS, name), "utf8");
}

test("each protected screen wires the adapter with its REAL session type + lifecycle", () => {
  const stage = screenSource("TutorStage.tsx");
  assert.match(stage, /"tutor_homework"\s*:\s*"tutor_lesson"/, "stage maps homework/lesson modes");
  assert.match(stage, /sessionRef:\s*session\.sessionId/, "stage uses the lesson-shell session id");
  assert.match(stage, /active:\s*session\.status === "inStep"/, "stage engages on inStep");

  const homework = screenSource("HomeworkSession.tsx");
  assert.match(homework, /sessionType:\s*"homework"/);
  assert.match(homework, /sessionRef:\s*session\?\.sessionId/, "homework uses the real session id");

  const quizzes = screenSource("Quizzes.tsx");
  assert.match(quizzes, /sessionType:\s*"quiz"/);

  const baseline = screenSource("Baseline.tsx");
  assert.match(baseline, /sessionType:\s*"baseline_assessment"/);
  assert.match(baseline, /sessionRef:\s*sessionId/, "baseline uses the adaptive session id");
});

test("list/browsing screens stay unprotected (no adapter wiring)", () => {
  for (const name of ["Homework.tsx", "Tutors.tsx", "LearnerHome.tsx", "Rewards.tsx"]) {
    const src = screenSource(name);
    assert.ok(
      !src.includes("useProtectedSession"),
      `${name} is a list/browsing surface and must not engage protection`,
    );
  }
});

test("the tutor stage keeps the Pad legacy delegate (no direct lock calls, no lost semantics)", () => {
  const adapter = fs.readFileSync(path.resolve(HERE, "../focus/useProtectedSession.ts"), "utf8");
  assert.ok(adapter.includes("useLessonLock"), "adapter delegates to the legacy Pad stack");
  assert.match(adapter, /tutor_lesson/, "legacy delegation covers tutor lessons");
  assert.match(adapter, /endSession/, "exit preserves unlockOn released/kept semantics");
});
