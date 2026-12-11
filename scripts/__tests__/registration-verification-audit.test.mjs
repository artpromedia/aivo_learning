import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { registrationQueuesVerification } from "../registration-verification-audit.mjs";

const auth = readFileSync(new URL("../../services/identity-svc/src/routes/auth.ts", import.meta.url), "utf8");
test("registration connects the token and outbox writes to the delivery helper", () => {
  assert.equal(registrationQueuesVerification(auth), true);
});
for (const [label, from, to] of [
  ["queue invocation", "await queueEmailVerification(tx, user)", "null"],
  ["durable outbox write", ".insert(emailOutbox)", ".insert(otherTable)"],
  ["token creation", "tx.insert(emailVerificationTokens)", "tx.insert(otherTable)"],
  ["verification template", 'templateAlias: "verify_email"', 'templateAlias: "other"'],
  ["dispatch invocation", "await dispatchEmailVerification(db, created, 400)", "void created"],
  ["delivery endpoint", "/api/comms/internal/verify-email", "/api/comms/internal/other"],
]) {
  test(`the gate detects a missing ${label} even with the other routes intact`, () => {
    assert.ok(auth.includes(from));
    assert.equal(registrationQueuesVerification(auth.replace(from, to)), false);
  });
}
