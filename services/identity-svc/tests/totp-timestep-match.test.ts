/**
 * matchTotpCode clock-boundary regression (red-team round 8).
 *
 * ONE captured timestamp drives both the otpauth validation and the
 * matched-timestep computation, so the returned step is ALWAYS the step
 * the code was generated for — never off by one when the call lands next
 * to a 30-second boundary. The global replay ledger depends on this: a
 * drifted step would let one code occupy two ledger keys.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const PERIOD_MS = 30_000;

async function makeSecret(): Promise<string> {
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  return generateTotpSecret("timestep-boundary-test").base32Secret;
}

async function codeAt(secret: string, timestamp: number): Promise<string> {
  const { Secret, TOTP } = await import("otpauth");
  const totp = new TOTP({
    issuer: process.env.TOTP_ISSUER || "AIVO Learning",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
  return totp.generate({ timestamp });
}

test("the matched timestep equals the code's generation step at every window boundary", async () => {
  const { matchTotpCode } = await import("../src/services/mfa-totp.js");
  const secret = await makeSecret();
  // A fixed reference step, decoupled from the wall clock.
  const step = Math.floor(Date.now() / PERIOD_MS);
  const code = await codeAt(secret, step * PERIOD_MS + 15_000);

  // Validation timestamps straddling the boundaries of the ±1-step window:
  // first/last millisecond of the code's own step, and the adjacent steps
  // where the window still accepts the code.
  const probes = [
    step * PERIOD_MS, // first ms of the step
    step * PERIOD_MS + 29_999, // last ms of the step
    (step - 1) * PERIOD_MS + 1, // previous step (delta +1)
    (step + 1) * PERIOD_MS, // first ms of the next step (delta -1)
    (step + 1) * PERIOD_MS + 29_999, // last accepted ms (delta -1)
  ];
  for (const at of probes) {
    const matched = matchTotpCode(secret, code, at);
    assert.equal(
      matched,
      step,
      `at=${at} (offset ${at - step * PERIOD_MS}ms) must resolve to the generation step`,
    );
  }

  // Outside the ±1 window the code stops matching entirely.
  assert.equal(matchTotpCode(secret, code, (step + 2) * PERIOD_MS), null);
  assert.equal(matchTotpCode(secret, code, (step - 2) * PERIOD_MS + 29_999), null);
});
