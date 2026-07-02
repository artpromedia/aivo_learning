import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * MFA recovery-code entry (mobile). identity-svc POST /api/auth/verify-mfa
 * accepts email OTPs, TOTP codes, AND recovery codes through the same
 * {mfaToken, code} body; recovery codes canonicalize to exactly 12 uppercase
 * alphanumerics (displayed XXXX-XXXX-XXXX). These source-scan tests (same
 * style as read-parity.test.ts — react-native isn't installed here) lock in:
 *
 *   1. MfaVerify offers a recovery-code mode that submits through the SAME
 *      onVerify(code) path as the 6-digit view (one endpoint, one call site).
 *   2. The recovery input never runs the numeric-only filter (recovery codes
 *      are alphanumeric) and mirrors the server's canonical format.
 *   3. The dishonest webauthn copy ("6-digit backup code" — recovery codes
 *      are NOT 6 digits) is gone, replaced by honest no-passkey-support copy,
 *      and webauthn challenges start in recovery mode.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const authScreens = readFileSync(
  path.join(repo, "apps/mobile/src/screens/AuthScreens.tsx"),
  "utf8",
);

// The MfaVerify component body (up to the next exported screen).
const start = authScreens.indexOf("export function MfaVerify");
const end = authScreens.indexOf("export function", start + 1);
assert.ok(start >= 0 && end > start, "AuthScreens.tsx must export MfaVerify");
const mfaSrc = authScreens.slice(start, end);

test("MfaVerify offers a recovery-code toggle wired to the same onVerify path", () => {
  // Both directions of the toggle are present…
  assert.match(mfaSrc, /Use a recovery code instead/);
  assert.match(mfaSrc, /Use a verification code instead/);

  // …and the toggle is an accessible, easy-to-hit Pressable.
  const toggleAt = mfaSrc.indexOf("Use a recovery code instead");
  const around = mfaSrc.slice(Math.max(0, toggleAt - 400), toggleAt);
  assert.match(around, /accessibilityRole="button"/, "toggle must be an accessible button");
  assert.match(around, /hitSlop/, "toggle must have hitSlop");

  // Exactly ONE onVerify call site: recovery and 6-digit modes both funnel
  // through the same submit → onVerify(code), matching the single verify-mfa
  // endpoint. (More than one call site would mean a forked verification path.)
  const callSites = mfaSrc.match(/await onVerify\(/g) ?? [];
  assert.equal(callSites.length, 1, "recovery and OTP must share one onVerify call site");

  // The recovery value actually reaches that shared submit path.
  assert.match(mfaSrc, /submit\(recovery/, "recovery input must submit through submit(...)");
});

test("recovery input accepts the server's recovery-code format, no numeric filtering", () => {
  // Free-form input: no autocapitalize/autocorrect mangling of codes.
  assert.match(mfaSrc, /onChangeText={setRecovery}/, "recovery input must set state unfiltered");
  assert.match(mfaSrc, /autoCapitalize="none"/);
  assert.match(mfaSrc, /autoCorrect={false}/);

  // Mirrors identity-svc canonicalization: uppercase + strip non-alphanumerics,
  // ready exactly when the canonical form reaches 12 characters.
  assert.match(authScreens, /\[\^A-Z0-9\]/, "must canonicalize like the server (strip non-alphanumerics)");
  assert.match(mfaSrc, /canonicalRecoveryCode\(/, "component must use the shared canonicalizer");
  assert.match(mfaSrc, /RECOVERY_CANONICAL_LENGTH/, "readiness must key off the 12-char canonical length");
  assert.match(authScreens, /RECOVERY_CANONICAL_LENGTH = 12/);

  // maxLength fits the displayed XXXX-XXXX-XXXX shape (12 chars + 2 dashes).
  assert.match(authScreens, /RECOVERY_INPUT_MAX_LENGTH = 14/);

  // The digits-only filter stays scoped to the 6-digit OTP handler — it must
  // never appear on a line that touches the recovery value.
  const numericFilterLines = mfaSrc.split("\n").filter((l) => l.includes("[^0-9]"));
  assert.ok(numericFilterLines.length > 0, "6-digit path keeps its numeric filter");
  for (const line of numericFilterLines) {
    assert.doesNotMatch(line, /recovery/i, `numeric filter must not touch recovery input: ${line.trim()}`);
  }
});

test("webauthn challenges get honest copy and start in recovery mode", () => {
  // The old lie — recovery codes are not 6-digit — must be gone everywhere.
  assert.doesNotMatch(authScreens, /6-digit backup code/i);

  // Honest replacement: passkeys aren't supported on mobile; use a recovery code.
  assert.match(mfaSrc, /Passkeys aren't supported/);

  // webauthn defaults straight into recovery entry (no fake passkey button).
  assert.match(mfaSrc, /method === "webauthn" \? "recovery" : "otp"/);
});
