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
  FRONTEND_HOSTS,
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
