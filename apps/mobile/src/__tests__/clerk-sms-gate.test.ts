/**
 * SMS gate — mobile must honor the same posture as the web app.
 *
 * SMS is the one spend-bearing, abuse-attractive factor (SMS pumping), so it
 * ships dark and opens only on an explicit "true". The web flag
 * (CLERK_SMS_ENABLED) has always worked this way; these tests pin the mobile
 * twin to identical parse semantics so the two cannot drift.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { clerkSmsEnabled } from "../authProvider.ts";

function withFlag(value: string | undefined, fn: () => void): void {
  const prev = process.env.EXPO_PUBLIC_CLERK_SMS_ENABLED;
  if (value === undefined) delete process.env.EXPO_PUBLIC_CLERK_SMS_ENABLED;
  else process.env.EXPO_PUBLIC_CLERK_SMS_ENABLED = value;
  try {
    fn();
  } finally {
    if (prev === undefined) delete process.env.EXPO_PUBLIC_CLERK_SMS_ENABLED;
    else process.env.EXPO_PUBLIC_CLERK_SMS_ENABLED = prev;
  }
}

test("SMS is dark by default — an unset flag never opens the lane", () => {
  withFlag(undefined, () => assert.equal(clerkSmsEnabled(), false));
});

test("only the exact string true opens it (trim + case insensitive)", () => {
  withFlag("true", () => assert.equal(clerkSmsEnabled(), true));
  withFlag(" TRUE ", () => assert.equal(clerkSmsEnabled(), true));
  withFlag("True", () => assert.equal(clerkSmsEnabled(), true));
});

test("truthy-looking values stay dark — parity with the web flag", () => {
  for (const value of ["1", "yes", "on", "enabled", "false", ""]) {
    withFlag(value, () => assert.equal(clerkSmsEnabled(), false, `value: ${value}`));
  }
});
