import { test } from "node:test";
import assert from "node:assert/strict";
import { recoveryPhoneNumber, validAdultEmail } from "../accountEntry.ts";

test("formatted international recovery contacts normalize only after the user supplies a country code", () => {
  assert.equal(recoveryPhoneNumber(" +1 (202) 555-0108 "), "+12025550108");
  for (const invalid of ["2025550108", "+0 12345678", "user@example.com", "+1-202-555-0108 ext 9"]) assert.equal(recoveryPhoneNumber(invalid), null);
  assert.equal(validAdultEmail("+1 (202) 555-0108"), false);
});
