/**
 * E4 offline manifest signature: the fixed cross-platform test vector.
 *
 * `tests/fixtures/offline-manifest-signature-vector.json` is the contract a
 * device verifier (mobile, web) checks itself against: exact signing input
 * (sorted keys, no `signature`, UTF-8) and an Ed25519 signature verifiable
 * from the RAW 32-byte public key alone. This suite locks the server side of
 * that contract so a canonicalization change can never silently break every
 * downloaded lesson on devices.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPublicKey, verify } from "node:crypto";
import { canonicalJson, publishedManifestKeys, rawEd25519PublicKey, verifyManifestSignature } from "../src/services/offline/signing.js";

const vector = JSON.parse(readFileSync(new URL("./fixtures/offline-manifest-signature-vector.json", import.meta.url), "utf8"));
const keys = [{ keyId: vector.keyId, publicKeyPem: vector.publicKeyPem }];

/** What a device does: Ed25519 verify with only the raw 32-byte key. */
function verifyWithRawKey(rawB64: string, message: string, signatureB64: string): boolean {
  const raw = Buffer.from(rawB64, "base64");
  assert.equal(raw.length, 32);
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), raw]);
  return verify(null, Buffer.from(message, "utf8"), createPublicKey({ key: spki, format: "der", type: "spki" }), Buffer.from(signatureB64, "base64"));
}

test("the server verifier accepts the vector and reproduces its signing input exactly", () => {
  assert.equal(verifyManifestSignature(vector.manifest, keys), true);
  const { signature: _omit, ...unsigned } = vector.manifest;
  assert.equal(canonicalJson(unsigned), vector.signingInput);
  assert.match(vector.signingInput, /Células vegetales/, "non-ASCII is signed as UTF-8, not escaped");
});

test("the raw public key alone verifies the vector (no PEM/ASN.1 on the device)", () => {
  assert.equal(rawEd25519PublicKey(vector.publicKeyPem), vector.publicKeyRaw);
  const [alg, keyId, b64] = String(vector.manifest.signature).split(":");
  assert.equal(alg, "ed25519");
  assert.equal(keyId, vector.keyId);
  assert.equal(verifyWithRawKey(vector.publicKeyRaw, vector.signingInput, b64!), true);
});

test("any tampered field, reordered-but-equal JSON aside, fails verification", () => {
  const m = vector.manifest;
  assert.equal(verifyManifestSignature({ ...m, notAfter: "2027-10-27T12:00:00.000Z" }, keys), false);
  assert.equal(verifyManifestSignature({ ...m, policy: { ...m.policy, maxOfflineHours: 720 } }, keys), false);
  assert.equal(verifyManifestSignature({ ...m, assets: m.assets.slice(1) }, keys), false);
  assert.equal(verifyManifestSignature({ ...m, signature: m.signature.replace(vector.keyId, "other-key") }, keys), false);
  // Key order is not part of the signature: a re-serialized manifest still verifies.
  const reordered = Object.fromEntries(Object.entries(m).reverse());
  assert.equal(verifyManifestSignature(reordered, keys), true);
});

test("published keys carry the raw key next to the PEM", () => {
  const [current] = publishedManifestKeys();
  assert.ok(current, "a dev signer is published outside production");
  assert.equal(current.publicKeyRaw, rawEd25519PublicKey(current.publicKeyPem));
  assert.equal(Buffer.from(current.publicKeyRaw, "base64").length, 32);
});
