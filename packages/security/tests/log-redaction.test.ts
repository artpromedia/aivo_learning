import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { emailLogHash } from "../src/log-redaction.js";

test("emailLogHash is a 12-hex sha256 prefix of the normalized address, never the address", () => {
  const h = emailLogHash("  Parent@Example.COM ");
  assert.match(h ?? "", /^[0-9a-f]{12}$/);
  assert.equal(h, createHash("sha256").update("parent@example.com").digest("hex").slice(0, 12));
  assert.equal(emailLogHash("parent@example.com"), h, "case/whitespace-insensitive so it correlates");
  assert.ok(!String(h).includes("@"));
});

test("emailLogHash matches comms-svc's toHash so one address correlates across services", () => {
  // services/comms-svc/src/lib/address-hash.ts hashAddress()
  const comms = (a: string) => createHash("sha256").update(a.trim().toLowerCase()).digest("hex").slice(0, 12);
  assert.equal(emailLogHash("a@b.co"), comms("a@b.co"));
});

test("emailLogHash returns null for missing or non-string input", () => {
  for (const v of [undefined, null, "", "   ", 42, {}]) assert.equal(emailLogHash(v), null);
});
