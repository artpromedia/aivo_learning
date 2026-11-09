/**
 * Workstream A3 (GL-A3-4) — keyed receipt signing.
 *
 * The signature block names algorithm, key version, signer and time — all
 * covered by the MAC, so a receipt cannot be re-attributed, re-dated or
 * altered without the key. Signing fails closed; verification reports
 * every issue.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  signAuditAnchor,
  signReceipt,
  signingKeyringFromEnv,
  verifyReceiptSignature,
  type SigningKeyring,
} from "../src/receipt-signing.js";

const KEYRING: SigningKeyring = {
  keys: { 1: "signing-key-v1", 2: "signing-key-v2" },
  activeVersion: 2,
};

const PAYLOAD = { kind: "erasure_receipt", checksum: "abc", totalErased: 12 };

describe("signReceipt / verifyReceiptSignature", () => {
  it("round-trips a valid signature", () => {
    const sig = signReceipt(PAYLOAD, KEYRING, "data-governance-svc");
    assert.equal(sig.alg, "hmac-sha256");
    assert.equal(sig.keyVersion, 2);
    assert.equal(sig.signer, "data-governance-svc");
    const verdict = verifyReceiptSignature(PAYLOAD, sig, KEYRING);
    assert.deepEqual(verdict, { valid: true, issues: [] });
  });

  it("is key-order independent (canonical payload hash)", () => {
    const sig = signReceipt({ b: 2, a: 1 }, KEYRING, "svc");
    assert.ok(verifyReceiptSignature({ a: 1, b: 2 }, sig, KEYRING).valid);
  });

  it("detects payload tampering", () => {
    const sig = signReceipt(PAYLOAD, KEYRING, "svc");
    const verdict = verifyReceiptSignature({ ...PAYLOAD, totalErased: 0 }, sig, KEYRING);
    assert.equal(verdict.valid, false);
    assert.ok(verdict.issues.includes("payload hash mismatch"));
  });

  it("detects re-attribution and re-dating — signer and time are covered", () => {
    const sig = signReceipt(PAYLOAD, KEYRING, "svc");
    assert.equal(
      verifyReceiptSignature(PAYLOAD, { ...sig, signer: "attacker-svc" }, KEYRING).valid,
      false,
    );
    assert.equal(
      verifyReceiptSignature(
        PAYLOAD,
        { ...sig, signedAt: "2020-01-01T00:00:00Z" },
        KEYRING,
      ).valid,
      false,
    );
  });

  it("verifies old-key signatures after rotation; unknown versions are an issue", () => {
    const v1: SigningKeyring = { keys: KEYRING.keys, activeVersion: 1 };
    const oldSig = signReceipt(PAYLOAD, v1, "svc");
    assert.ok(verifyReceiptSignature(PAYLOAD, oldSig, KEYRING).valid);
    const verdict = verifyReceiptSignature(PAYLOAD, { ...oldSig, keyVersion: 9 }, KEYRING);
    assert.equal(verdict.valid, false);
    assert.ok(verdict.issues.some((i) => i.includes("v9 not in keyring")));
  });

  it("fails closed without the active key", () => {
    const broken: SigningKeyring = { keys: { 1: "k" }, activeVersion: 3 };
    assert.throws(() => signReceipt(PAYLOAD, broken, "svc"), /not configured/);
    assert.throws(() => signReceipt(PAYLOAD, KEYRING, ""), /signer identity/);
  });
});

describe("signingKeyringFromEnv", () => {
  it("loads versioned keys and activates the highest; null when none", () => {
    assert.equal(signingKeyringFromEnv({}), null);
    const ring = signingKeyringFromEnv({
      AIVO_RECEIPT_SIGNING_KEY_V1: "one",
      AIVO_RECEIPT_SIGNING_KEY_V3: "three",
    });
    assert.ok(ring);
    assert.equal(ring.activeVersion, 3);
    assert.deepEqual(ring.keys, { 1: "one", 3: "three" });
  });
});

describe("signAuditAnchor", () => {
  it("anchors a chain head with signer identity", () => {
    const sig = signAuditAnchor("deadbeef".repeat(8), KEYRING, "identity-svc");
    const verdict = verifyReceiptSignature(
      { kind: "audit_chain_anchor", headHash: "deadbeef".repeat(8) },
      sig,
      KEYRING,
    );
    assert.ok(verdict.valid);
    assert.equal(sig.signer, "identity-svc");
  });
});
