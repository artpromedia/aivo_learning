/**
 * OTP timeout budgets — ONE internally consistent ladder (red-team §A).
 *
 * The previous shape was a deterministic contradiction: submitTestOtp could
 * wait 20s for the verify screen and then sleep 65s through a Clerk quota
 * window (twice), inside a Playwright test capped globally at 60s — so the
 * first recovery was ALWAYS killed mid-sleep ("Test timeout of 60000ms
 * exceeded" at waitForTimeout(65000)), and the rate limit was named but never
 * actually recovered from. These constants make the whole ladder explicit and
 * provable:
 *
 *   driver worst case < exchange terminal budget < OTP journey test timeout
 *
 * Dependency-free on purpose: playwright.config.ts (the staging-clerk project
 * timeout), the sign-in drivers (utils/clerk-journey.ts), and the source
 * contract spec (tests/otp-budget-contract.spec.ts) all import the SAME
 * numbers, so the ladder cannot drift apart silently. The relationship is
 * asserted at module load here, per journey against the enclosing test's real
 * timeout in the drivers, and in CI by the contract spec.
 */

/** How long the driver waits for the verify screen to mount per attempt. */
export const OTP_SCREEN_WAIT_MS = 20_000;

/** How long the driver sleeps out a Clerk shared-instance quota window. */
export const OTP_RATE_LIMIT_RECOVERY_WAIT_MS = 65_000;

/** Bounded quota recoveries (initial attempt + this many wait-and-resends). */
export const OTP_RATE_LIMIT_RECOVERIES = 2;

/** Worst-case wall clock submitTestOtp can hold the page (3×20s + 2×65s = 190s). */
export const OTP_DRIVER_MAX_WAIT_MS =
  (OTP_RATE_LIMIT_RECOVERIES + 1) * OTP_SCREEN_WAIT_MS +
  OTP_RATE_LIMIT_RECOVERIES * OTP_RATE_LIMIT_RECOVERY_WAIT_MS;

/** captureExchange deadline for OTP journeys — covers the driver plus the exchange. */
export const OTP_EXCHANGE_BUDGET_MS = 200_000;

/** The Playwright timeout an OTP-driving test (or its project) must grant. */
export const OTP_JOURNEY_TEST_TIMEOUT_MS = 240_000;

/** captureExchange's DEFAULT terminal deadline (non-OTP drivers: password). */
export const EXCHANGE_DEFAULT_TIMEOUT_MS = 120_000;

/**
 * The password-backed live-contract journey (history-scrub): no OTP waits,
 * but a real Clerk password verification + exchange + history assertions.
 * captureExchange's default deadline must fit inside it.
 */
export const PASSWORD_JOURNEY_TEST_TIMEOUT_MS = 180_000;

if (!(EXCHANGE_DEFAULT_TIMEOUT_MS < PASSWORD_JOURNEY_TEST_TIMEOUT_MS)) {
  throw new Error(
    `otp-budget: captureExchange's default deadline ${EXCHANGE_DEFAULT_TIMEOUT_MS}ms must be ` +
      `< the password-journey test timeout ${PASSWORD_JOURNEY_TEST_TIMEOUT_MS}ms`,
  );
}

// Source contract: the ladder must hold or no OTP journey can ever finish its
// own recovery path. Throwing at module load turns a bad edit into an
// immediate, named failure in every lane that imports the budgets.
if (
  !(
    OTP_DRIVER_MAX_WAIT_MS < OTP_EXCHANGE_BUDGET_MS &&
    OTP_EXCHANGE_BUDGET_MS < OTP_JOURNEY_TEST_TIMEOUT_MS
  )
) {
  throw new Error(
    `otp-budget: inconsistent timeout ladder — driver worst case ${OTP_DRIVER_MAX_WAIT_MS}ms ` +
      `must be < exchange budget ${OTP_EXCHANGE_BUDGET_MS}ms < OTP journey test timeout ` +
      `${OTP_JOURNEY_TEST_TIMEOUT_MS}ms`,
  );
}
