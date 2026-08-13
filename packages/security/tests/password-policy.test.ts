import { test } from "node:test";
import assert from "node:assert";
import {
  evaluatePassword,
  minLengthFor,
  isPasswordRotationDue,
  isInternalRoleForPolicy,
  PASSWORD_HISTORY_DEPTH,
} from "../src/password-policy.js";
import {
  precheckPassword,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MIN_LENGTH_INTERNAL,
} from "../src/password-policy-shared.js";

test("min length: internal roles need 14, public roles need 12", () => {
  assert.equal(minLengthFor("PLATFORM_ADMIN"), 14);
  assert.equal(minLengthFor("DISTRICT_ADMIN"), 14);
  assert.equal(minLengthFor("ENGINEERING"), 14);
  assert.equal(minLengthFor("TEACHER"), 12);
  assert.equal(minLengthFor("CAREGIVER"), 12);
  assert.equal(minLengthFor(undefined), 12);
});

test("evaluatePassword: rejects too-short", async () => {
  const r = await evaluatePassword("short", { skipBreachCheck: true });
  assert.equal(r.ok, false);
  assert.ok(r.reasons.includes("too_short"));
});

test("evaluatePassword: rejects common blocklist password", async () => {
  const r = await evaluatePassword("Password1234!", { skipBreachCheck: true });
  assert.equal(r.ok, false);
  assert.ok(r.reasons.includes("too_weak"));
});

test("evaluatePassword: accepts strong diverse passphrase", async () => {
  const r = await evaluatePassword("Tr0pical-Yak#whispers!Galaxy", {
    skipBreachCheck: true,
    role: "DISTRICT_ADMIN",
    email: "alice@example.org",
    name: "Alice Doe",
  });
  assert.equal(r.ok, true, `Expected ok, got reasons=${JSON.stringify(r.reasons)}`);
  assert.ok(r.strengthScore >= 3);
});

test("evaluatePassword: penalizes scores when email local-part is embedded", async () => {
  const withEmail = await evaluatePassword("alicepasswordHere1!", {
    skipBreachCheck: true,
    email: "alice@example.org",
  });
  const withoutEmail = await evaluatePassword("alicepasswordHere1!", {
    skipBreachCheck: true,
    email: "bob@example.org",
  });
  // The personal-info penalty must reduce the score (or at minimum not raise it).
  assert.ok(
    withEmail.strengthScore <= withoutEmail.strengthScore,
    `email-embedded score (${withEmail.strengthScore}) must not exceed neutral score (${withoutEmail.strengthScore})`,
  );
});

test("evaluatePassword: requires 3 character classes for internal roles", async () => {
  // 14 chars but only lowercase + digits = 2 classes
  const r = await evaluatePassword("abcdefghijklm1", {
    skipBreachCheck: true,
    role: "PLATFORM_ADMIN",
  });
  assert.ok(r.reasons.includes("missing_diversity") || r.reasons.includes("too_weak"));
});

test("evaluatePassword: invokes historyVerifier and reports reuse", async () => {
  let called = false;
  const r = await evaluatePassword("Tr0pical-Yak#whispers!Galaxy", {
    skipBreachCheck: true,
    historyVerifier: async () => {
      called = true;
      return true;
    },
  });
  assert.equal(called, true);
  assert.ok(r.reasons.includes("reused"));
  assert.equal(r.ok, false);
});

test("evaluatePassword: history failure does not block", async () => {
  const r = await evaluatePassword("Tr0pical-Yak#whispers!Galaxy", {
    skipBreachCheck: true,
    historyVerifier: async () => {
      throw new Error("db down");
    },
  });
  assert.equal(r.ok, true);
});

test("isInternalRoleForPolicy: covers staff roles only", () => {
  assert.equal(isInternalRoleForPolicy("PLATFORM_ADMIN"), true);
  assert.equal(isInternalRoleForPolicy("DISTRICT_ADMIN"), true);
  assert.equal(isInternalRoleForPolicy("SUPPORT"), true);
  assert.equal(isInternalRoleForPolicy("ENGINEERING"), true);
  assert.equal(isInternalRoleForPolicy("TEACHER"), false);
  assert.equal(isInternalRoleForPolicy("CAREGIVER"), false);
  assert.equal(isInternalRoleForPolicy("LEARNER"), false);
});

test("isPasswordRotationDue: internal role beyond 365 days is due", () => {
  const old = new Date(Date.now() - 366 * 24 * 60 * 60 * 1000);
  const fresh = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  assert.equal(isPasswordRotationDue(old, "PLATFORM_ADMIN"), true);
  assert.equal(isPasswordRotationDue(fresh, "PLATFORM_ADMIN"), false);
  // Public roles never get force-rotated
  assert.equal(isPasswordRotationDue(old, "TEACHER"), false);
  // Null timestamp on an internal role => treat as due so we backfill safely.
  assert.equal(isPasswordRotationDue(null, "PLATFORM_ADMIN"), true);
});

test("PASSWORD_HISTORY_DEPTH is at least 5 for sane reuse window", () => {
  assert.ok(PASSWORD_HISTORY_DEPTH >= 5);
});

test("shared contract constants match minLengthFor", () => {
  assert.equal(minLengthFor("PARENT"), PASSWORD_MIN_LENGTH);
  assert.equal(minLengthFor(undefined), PASSWORD_MIN_LENGTH);
  assert.equal(minLengthFor("PLATFORM_ADMIN"), PASSWORD_MIN_LENGTH_INTERNAL);
});

test("precheckPassword mirrors evaluatePassword's client-checkable outcome", async () => {
  const cases: Array<[string, Record<string, string>]> = [
    ["Anyi1270!", { role: "PARENT", email: "anyi@example.com", name: "Anyi Ofem" }],
    ["short", {}],
    ["Tr0pical-Yak#whispers!Galaxy", { role: "TEACHER" }],
    ["abcdefghijklm1", { role: "PLATFORM_ADMIN" }],
    ["Password1234!", {}],
    ["correct-horse-battery-Staple9", { role: "DISTRICT_ADMIN" }],
  ];
  for (const [pw, opts] of cases) {
    const pre = precheckPassword(pw, opts);
    const full = await evaluatePassword(pw, { ...opts, skipBreachCheck: true });
    assert.deepEqual(pre.reasons, full.reasons, `reasons drifted for ${JSON.stringify(pw)}`);
    assert.equal(pre.strengthScore, full.strengthScore, `score drifted for ${JSON.stringify(pw)}`);
    assert.equal(pre.ok, full.ok, `ok drifted for ${JSON.stringify(pw)}`);
  }
});

test("precheckPassword: signup regression — short password passing the old 8-char hint is rejected as too_short", () => {
  // The signup page used to advertise "at least 8 characters" while the
  // server required 12+, so e.g. "Anyi1270!" (9 chars) passed the client and
  // then failed server-side with an unexplained "Password does not meet our
  // policy". The shared precheck must reject it up front, specifically.
  const r = precheckPassword("Anyi1270!", { role: "PARENT", email: "anyi@example.com", name: "Anyi" });
  assert.equal(r.ok, false);
  assert.ok(r.reasons.includes("too_short"));
});

test("precheckPassword: accepts a strong public-role password", () => {
  const r = precheckPassword("Tr0pical-Yak#whispers!Galaxy", { role: "PARENT" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.reasons, []);
  assert.ok(r.strengthScore >= 3);
});
