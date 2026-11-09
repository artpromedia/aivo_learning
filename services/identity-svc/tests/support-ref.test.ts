/**
 * Support reference derivation (design contract 03). Pure hash — no DB, no
 * network; runs everywhere.
 *
 * The web bridge (apps/web/src/lib/auth/support-ref.ts) carries a byte-
 * identical implementation so one ref resolves both tiers' logs; the shared
 * cross-tier test vector below ("test-request-id" → "AIVO-QVAB") is asserted
 * on BOTH sides — a drift in either copy fails one suite.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { supportRefFromRequestId } from "../src/lib/support-ref.js";

/** Crockford base32: no I/L/O/U, so refs are unambiguous when read aloud. */
const CROCKFORD_REF_RE = /^AIVO-[0-9A-HJKMNP-TV-Z]{4}$/;

test('shared cross-tier vector: "test-request-id" → "AIVO-QVAB"', () => {
  assert.equal(supportRefFromRequestId("test-request-id"), "AIVO-QVAB");
});

test("deterministic: the same request id always yields the same ref", () => {
  const id = "018f2c1e-9d4a-7b31-b6c2-000000000000";
  assert.equal(supportRefFromRequestId(id), supportRefFromRequestId(id));
  // Distinct fixed inputs yield distinct refs (sha256 is stable across runs,
  // so these are constants — not a probabilistic assertion).
  assert.notEqual(supportRefFromRequestId("test-request-id"), supportRefFromRequestId(id));
});

test("Crockford alphabet only — never I, L, O, or U, whatever the input", () => {
  const inputs = [
    "",
    "test-request-id",
    "abc-12345-def",
    ...Array.from({ length: 256 }, () => crypto.randomUUID()),
  ];
  for (const id of inputs) {
    const ref = supportRefFromRequestId(id);
    assert.match(ref, CROCKFORD_REF_RE, `ref for ${JSON.stringify(id)} was ${ref}`);
  }
});
