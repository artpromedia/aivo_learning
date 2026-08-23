import { test, expect } from "@playwright/test";

import {
  OTP_SCREEN_WAIT_MS,
  OTP_RATE_LIMIT_RECOVERY_WAIT_MS,
  OTP_RATE_LIMIT_RECOVERIES,
  OTP_DRIVER_MAX_WAIT_MS,
  OTP_EXCHANGE_BUDGET_MS,
  OTP_JOURNEY_TEST_TIMEOUT_MS,
  EXCHANGE_DEFAULT_TIMEOUT_MS,
  PASSWORD_JOURNEY_TEST_TIMEOUT_MS,
} from "../utils/otp-budget";
import config from "../playwright.config";

/**
 * OTP timeout-budget source contract (red-team §A).
 *
 * The staging incident this pins: submitTestOtp's rate-limit recovery (20s
 * screen wait + 65s quota sleep, twice) was introduced under a global 60s
 * Playwright timeout, so the FIRST recovery was always killed mid-sleep —
 * the driver named Clerk's rate limit correctly but could never actually
 * recover from it. This spec proves, from source, that the ladder
 *
 *   driver worst case < exchange terminal budget < OTP journey test timeout
 *
 * holds AND that the project actually running the OTP journeys grants that
 * timeout — so the contradiction cannot be reintroduced by editing either
 * side alone. Runs in the `api` project: no browser, no deployment, no
 * skips.
 */
test.describe("otp timeout-budget source contract", () => {
  test("the recovery ladder is internally consistent", () => {
    // Worst case: every screen wait plus every quota sleep, exactly as the
    // driver loops (initial attempt + N recoveries).
    expect(OTP_DRIVER_MAX_WAIT_MS).toBe(
      (OTP_RATE_LIMIT_RECOVERIES + 1) * OTP_SCREEN_WAIT_MS +
        OTP_RATE_LIMIT_RECOVERIES * OTP_RATE_LIMIT_RECOVERY_WAIT_MS,
    );
    expect(OTP_DRIVER_MAX_WAIT_MS).toBeLessThan(OTP_EXCHANGE_BUDGET_MS);
    expect(OTP_EXCHANGE_BUDGET_MS).toBeLessThan(OTP_JOURNEY_TEST_TIMEOUT_MS);
  });

  test("a single recovery could never fit the old global timeout (the incident)", () => {
    // Documentation-by-assertion: one screen wait + one quota sleep already
    // exceeds the global 60s default, which is exactly why OTP journeys need
    // their own project budget rather than a bigger global timeout.
    const globalTimeout = config.timeout ?? 0;
    expect(globalTimeout).toBe(60_000);
    expect(OTP_SCREEN_WAIT_MS + OTP_RATE_LIMIT_RECOVERY_WAIT_MS).toBeGreaterThan(globalTimeout);
  });

  test("the staging-clerk project grants the OTP journeys their full budget", () => {
    const project = (config.projects ?? []).find((p) => p.name === "staging-clerk-chromium");
    expect(project, "staging-clerk-chromium project must exist").toBeTruthy();
    expect(
      project?.timeout ?? config.timeout ?? 0,
      "the OTP journey project's timeout must cover the driver's worst-case recovery + exchange",
    ).toBeGreaterThanOrEqual(OTP_JOURNEY_TEST_TIMEOUT_MS);
  });

  test("no other project silently inherits a multi-minute timeout", () => {
    // The global stays 60s so genuine page hangs in unrelated journeys still
    // fail fast; only the OTP project buys the recovery budget.
    for (const project of config.projects ?? []) {
      if (project.name === "staging-clerk-chromium") continue;
      expect(
        project.timeout ?? config.timeout ?? 0,
        `${project.name} must not inherit the OTP budget`,
      ).toBeLessThanOrEqual(60_000);
    }
  });

  test("captureExchange's default deadline fits the password-backed contract journey", () => {
    expect(EXCHANGE_DEFAULT_TIMEOUT_MS).toBeLessThan(PASSWORD_JOURNEY_TEST_TIMEOUT_MS);
  });
});
