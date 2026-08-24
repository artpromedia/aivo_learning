/**
 * Pure-logic tests for the pre-deploy Clerk capability gate: committed-flag
 * scraping, environment-document verdicts, and the gate decision (the exact
 * spec/07 stranding postures the gate exists to block).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readCommittedFlags,
  methodVerdicts,
  gateFailures,
  skipBreakGlassFailures,
  hostCoherenceFailures,
  hostCoherenceWarnings,
  isRealUtcDate,
  FRONTEND_HOSTS,
  UNPROVISIONED_HOST_POLICY,
} from "../clerk-capability-gate.mjs";

const FULL_DOC = {
  user_settings: {
    attributes: {
      email_address: { enabled: true, used_for_first_factor: true, verifications: ["email_code"] },
      phone_number: { enabled: true, used_for_first_factor: true, verifications: ["phone_code"] },
      password: { enabled: true },
    },
    social: {
      oauth_google: { enabled: true, authenticatable: true },
      oauth_apple: { enabled: true },
      oauth_microsoft: { enabled: false },
    },
  },
};

const NO_PHONE_DOC = {
  user_settings: {
    attributes: {
      email_address: { enabled: true, used_for_first_factor: true },
      phone_number: { enabled: false, used_for_first_factor: false },
      password: { enabled: true },
    },
    social: {},
  },
};

test("frontend hosts are the committed custom domains", () => {
  assert.equal(FRONTEND_HOSTS.staging, "clerk.staging.aivolearning.com");
  assert.equal(FRONTEND_HOSTS.production, "clerk.aivolearning.com");
});

test("readCommittedFlags scrapes helm values with comments and quotes", () => {
  const flags = readCommittedFlags(`
  AUTH_PROVIDER: "dual" # cutover step 5
  CLERK_SMS_ENABLED: "true"  # dated note
  CLERK_SOCIAL_ENABLED: "true"
`);
  assert.deepEqual(flags, { authProvider: "dual", smsEnabled: true, socialEnabled: true });
});

test("absent flags default safe: legacy mode, SMS dark, social on", () => {
  assert.deepEqual(readCommittedFlags(""), {
    authProvider: "legacy",
    smsEnabled: false,
    socialEnabled: true,
  });
});

test("verdicts mirror the ops verifier: factors + per-provider certification", () => {
  const v = methodVerdicts(FULL_DOC);
  assert.equal(v.email_code, "ok");
  assert.equal(v.phone_code, "ok");
  assert.equal(v.password, "ok");
  assert.equal(v.google, "ok");
  assert.equal(v.apple, "ok"); // authenticatable defaults true
  assert.equal(v.microsoft, "failed"); // disabled = not certified
});

test("the legacy sms_code verification name also certifies phone", () => {
  const doc = structuredClone(FULL_DOC);
  doc.user_settings.attributes.phone_number.verifications = ["sms_code"];
  assert.equal(methodVerdicts(doc).phone_code, "ok");
});

test("an unreadable document certifies nothing", () => {
  const v = methodVerdicts({});
  assert.equal(v.email_code, "unknown");
  assert.equal(v.google, "failed");
});

test("legacy mode passes unconditionally — the surface is dark", () => {
  const flags = { authProvider: "legacy", smsEnabled: true, socialEnabled: true };
  assert.deepEqual(gateFailures(flags, methodVerdicts(NO_PHONE_DOC)), []);
});

test("the spec/07 stranding posture fails: SMS flag on, no phone_code factor", () => {
  const flags = { authProvider: "dual", smsEnabled: true, socialEnabled: false };
  const failures = gateFailures(flags, methodVerdicts(NO_PHONE_DOC));
  assert.equal(failures.length, 1);
  assert.match(failures[0], /phone_code/);
});

test("SMS flag off tolerates a phone-less instance", () => {
  const flags = { authProvider: "dual", smsEnabled: false, socialEnabled: false };
  assert.deepEqual(gateFailures(flags, methodVerdicts(NO_PHONE_DOC)), []);
});

test("social on with every provider broken fails; one working provider passes", () => {
  const flags = { authProvider: "clerk", smsEnabled: false, socialEnabled: true };
  const allBroken = gateFailures(flags, methodVerdicts(NO_PHONE_DOC));
  assert.equal(allBroken.length, 1);
  assert.match(allBroken[0], /provider/);
  assert.deepEqual(gateFailures(flags, methodVerdicts(FULL_DOC)), []);
});

test("a missing required method blocks the deploy in clerk modes", () => {
  const doc = structuredClone(FULL_DOC);
  doc.user_settings.attributes.password = { enabled: false };
  const flags = { authProvider: "dual", smsEnabled: false, socialEnabled: false };
  const failures = gateFailures(flags, methodVerdicts(doc));
  assert.equal(failures.length, 1);
  assert.match(failures[0], /password/);
});

// ── passwordless account-creation policy (red-team: `missing: password`) ─────

test("passwordlessCreationBlockers names required fields the wizard never collects", async () => {
  const { passwordlessCreationBlockers } = await import("../clerk-capability-gate.mjs");
  const doc = {
    user_settings: {
      attributes: {
        email_address: { enabled: true, used_for_first_factor: true, required: true },
        phone_number: { enabled: true, required: false },
        password: { enabled: true, required: true },
        username: { enabled: true, required: true },
        first_name: { enabled: true, required: false },
      },
    },
  };
  assert.deepEqual(passwordlessCreationBlockers(doc), ["password", "username"]);
});

test("passwordlessCreationBlockers is empty when password is optional", async () => {
  const { passwordlessCreationBlockers } = await import("../clerk-capability-gate.mjs");
  const doc = {
    user_settings: {
      attributes: {
        email_address: { enabled: true, required: true },
        password: { enabled: true, required: false },
      },
    },
  };
  assert.deepEqual(passwordlessCreationBlockers(doc), []);
  assert.deepEqual(passwordlessCreationBlockers({}), []);
});

test("gate fails with the typed clerk-instance-config error when password is required", () => {
  const flags = { authProvider: "dual", smsEnabled: false, socialEnabled: false };
  const verdicts = methodVerdicts(FULL_DOC);
  const failures = gateFailures(flags, verdicts, ["password"]);
  assert.equal(failures.length, 1);
  assert.match(failures[0], /clerk-instance-config: the instance REQUIRES password/);
  assert.match(failures[0], /Not required/);
});

// ── fail-closed production certification (red-team 2026-08) ─────────────────
// A production deployment must never promote when capability certification
// did not actually execute: NXDOMAIN is a failure there, and the skip
// break-glass needs a time-bound incident approval.

test("an unresolvable host FAILS production and stays PENDING in staging", () => {
  assert.equal(UNPROVISIONED_HOST_POLICY.production, "fail");
  assert.equal(UNPROVISIONED_HOST_POLICY.staging, "pending");
});

test("staging break-glass skip needs no approval evidence", () => {
  assert.deepEqual(skipBreakGlassFailures("staging", {}, "2026-08-24"), []);
});

test("production break-glass skip without ticket AND expiry is refused, each named", () => {
  const failures = skipBreakGlassFailures("production", {}, "2026-08-24");
  assert.equal(failures.length, 2);
  assert.match(failures[0], /AIVO_CLERK_GATE_SKIP_TICKET/);
  assert.match(failures[1], /AIVO_CLERK_GATE_SKIP_EXPIRY/);
});

test("production break-glass skip refuses a blank ticket and a malformed expiry", () => {
  const failures = skipBreakGlassFailures(
    "production",
    { AIVO_CLERK_GATE_SKIP_TICKET: "   ", AIVO_CLERK_GATE_SKIP_EXPIRY: "tomorrow" },
    "2026-08-24",
  );
  assert.equal(failures.length, 2);
});

test("production break-glass skip refuses an expired approval", () => {
  const failures = skipBreakGlassFailures(
    "production",
    { AIVO_CLERK_GATE_SKIP_TICKET: "INC-1234", AIVO_CLERK_GATE_SKIP_EXPIRY: "2026-08-23" },
    "2026-08-24",
  );
  assert.equal(failures.length, 1);
  assert.match(failures[0], /lapsed/);
});

test("production break-glass skip passes with a ticket and an unexpired UTC expiry", () => {
  const env = { AIVO_CLERK_GATE_SKIP_TICKET: "INC-1234", AIVO_CLERK_GATE_SKIP_EXPIRY: "2026-08-25" };
  assert.deepEqual(skipBreakGlassFailures("production", env, "2026-08-24"), []);
  // Expiry day itself is still valid (string compare: equal, not greater).
  assert.deepEqual(skipBreakGlassFailures("production", env, "2026-08-25"), []);
});

test("regex-shaped but calendar-invalid expiries are refused — the skip stays time-bound", () => {
  // 9999-99-99 sorts after every real date, so the lexicographic lapse
  // compare alone would NEVER expire it (red-team verify round).
  for (const expiry of ["9999-99-99", "2026-08-32", "2026-02-30", "2026-13-01"]) {
    const failures = skipBreakGlassFailures(
      "production",
      { AIVO_CLERK_GATE_SKIP_TICKET: "INC-1234", AIVO_CLERK_GATE_SKIP_EXPIRY: expiry },
      "2026-08-24",
    );
    assert.equal(failures.length, 1, expiry);
    assert.match(failures[0], /real UTC calendar date/);
  }
  assert.equal(isRealUtcDate("2026-08-24"), true);
  assert.equal(isRealUtcDate("2024-02-29"), true); // leap day is a real date
  assert.equal(isRealUtcDate("2026-02-29"), false); // not in a common year
});

// ── production instance-coherence (red-team P1) ─────────────────────────────
// The certified host must BE the instance the seeded publishable key names;
// a missing seeded identity (seeding never executed / manifest expired) or a
// mismatched repo-variable host blocks the promotion.

test("staging never enforces host coherence", () => {
  assert.deepEqual(hostCoherenceFailures("staging", "any.host", ""), []);
  assert.deepEqual(hostCoherenceFailures("staging", "a.example", "b.example"), []);
  assert.deepEqual(hostCoherenceWarnings("staging", ""), []);
});

test("production without a seeded identity WARNS loudly (Vault is not runner-reachable yet) and names the gap", () => {
  for (const missing of ["", "   ", undefined]) {
    assert.deepEqual(hostCoherenceFailures("production", "rare-beagle-802.clerk.accounts.dev", missing), []);
    const warnings = hostCoherenceWarnings("production", missing);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /seed-clerk-vault\.yml/);
    assert.match(warnings[0], /UNPROVEN/);
    assert.match(warnings[0], /runner-reachable/);
  }
  // A present manifest silences the warning.
  assert.deepEqual(hostCoherenceWarnings("production", "clerk.aivolearning.com"), []);
});

test("production host/seeded-instance mismatch fails and names both hosts", () => {
  const failures = hostCoherenceFailures(
    "production",
    "clerk.aivolearning.com",
    "rare-beagle-802.clerk.accounts.dev",
  );
  assert.equal(failures.length, 1);
  assert.match(failures[0], /clerk\.aivolearning\.com/);
  assert.match(failures[0], /rare-beagle-802\.clerk\.accounts\.dev/);
});

test("production coherence passes on a match, case- and whitespace-insensitively", () => {
  assert.deepEqual(
    hostCoherenceFailures("production", "Clerk.Aivolearning.com", " clerk.aivolearning.com \n"),
    [],
  );
});

test("gate stays quiet on the creation policy under legacy mode and with no blockers", () => {
  const verdicts = methodVerdicts(FULL_DOC);
  assert.deepEqual(
    gateFailures({ authProvider: "legacy", smsEnabled: false, socialEnabled: false }, verdicts, ["password"]),
    [],
  );
  assert.deepEqual(
    gateFailures({ authProvider: "dual", smsEnabled: false, socialEnabled: true }, verdicts, []).filter((f) =>
      f.includes("clerk-instance-config"),
    ),
    [],
  );
});
