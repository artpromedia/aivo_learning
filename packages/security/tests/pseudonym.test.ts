/**
 * Workstream A3 (GL-A3-5) — keyed rotatable pseudonymization.
 *
 * The properties under test are the ones research exports depend on:
 * stability (longitudinal joins work), cross-scope unlinkability (a research
 * pseudonym cannot be joined to a telemetry pseudonym), rotation (key
 * versions are carried in the emitted form), and fail-closed behavior (no
 * key ⇒ error, never an unkeyed fallback).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  keyringFromEnv,
  pseudonymFor,
  pseudonymKeyVersion,
  type PseudonymKeyring,
} from "../src/pseudonym.js";

const KEYRING: PseudonymKeyring = {
  keys: { 1: "test-key-v1-material", 2: "test-key-v2-material" },
  activeVersion: 2,
};

describe("pseudonymFor", () => {
  it("is stable for the same (subject, scope, key version)", () => {
    const a = pseudonymFor("learner-123", "research-export:tenant-a", KEYRING);
    const b = pseudonymFor("learner-123", "research-export:tenant-a", KEYRING);
    assert.equal(a, b);
  });

  it("emits the versioned p<version>_<hex16> form", () => {
    const p = pseudonymFor("learner-123", "research-export:tenant-a", KEYRING);
    assert.match(p, /^p2_[0-9a-f]{16}$/);
  });

  it("distinguishes subjects within a scope", () => {
    const a = pseudonymFor("learner-123", "research-export:tenant-a", KEYRING);
    const b = pseudonymFor("learner-456", "research-export:tenant-a", KEYRING);
    assert.notEqual(a, b);
  });

  it("is unlinkable across scopes for the same subject", () => {
    const research = pseudonymFor("learner-123", "research-export:tenant-a", KEYRING);
    const telemetry = pseudonymFor("learner-123", "telemetry:tenant-a", KEYRING);
    assert.notEqual(research, telemetry);
  });

  it("resists scope/subject concatenation ambiguity", () => {
    // Under a plain-space separator, scope "a b" + subject "c" and scope "a"
    // + subject "b c" would both HMAC the same bytes. The NUL separator keeps
    // the pair unambiguous, and NUL itself is rejected in inputs.
    const a = pseudonymFor("c", "a b", KEYRING);
    const b = pseudonymFor("b c", "a", KEYRING);
    assert.notEqual(a, b);
    assert.throws(() => pseudonymFor("a\u0000b", "scope", KEYRING), /NUL/);
    assert.throws(() => pseudonymFor("subject", "a\u0000b", KEYRING), /NUL/);
  });

  it("changes under a rotated key version", () => {
    const v1: PseudonymKeyring = { keys: KEYRING.keys, activeVersion: 1 };
    const oldP = pseudonymFor("learner-123", "research-export:tenant-a", v1);
    const newP = pseudonymFor("learner-123", "research-export:tenant-a", KEYRING);
    assert.notEqual(oldP.slice(3), newP.slice(3));
    assert.equal(pseudonymKeyVersion(oldP), 1);
    assert.equal(pseudonymKeyVersion(newP), 2);
  });

  it("fails closed when the active key is missing", () => {
    const broken: PseudonymKeyring = { keys: { 1: "only-v1" }, activeVersion: 3 };
    assert.throws(() => pseudonymFor("learner-123", "scope", broken), /not configured/);
  });

  it("rejects empty subject or scope", () => {
    assert.throws(() => pseudonymFor("", "scope", KEYRING));
    assert.throws(() => pseudonymFor("learner-123", "", KEYRING));
  });
});

describe("keyringFromEnv", () => {
  it("returns null when no keys are configured (fail closed upstream)", () => {
    assert.equal(keyringFromEnv({}), null);
    assert.equal(keyringFromEnv({ AIVO_PSEUDONYM_KEY_V1: "" }), null);
  });

  it("loads versioned keys and activates the highest", () => {
    const ring = keyringFromEnv({
      AIVO_PSEUDONYM_KEY_V1: "one",
      AIVO_PSEUDONYM_KEY_V2: "two",
      UNRELATED: "x",
    });
    assert.ok(ring);
    assert.equal(ring.activeVersion, 2);
    assert.deepEqual(ring.keys, { 1: "one", 2: "two" });
  });

  it("ignores malformed variable names", () => {
    const ring = keyringFromEnv({
      AIVO_PSEUDONYM_KEY_V1: "one",
      AIVO_PSEUDONYM_KEY_VX: "nope",
      AIVO_PSEUDONYM_KEY: "nope",
    });
    assert.ok(ring);
    assert.deepEqual(ring.keys, { 1: "one" });
  });
});

describe("pseudonymKeyVersion", () => {
  it("parses the minted version", () => {
    const p = pseudonymFor("learner-123", "scope", KEYRING);
    assert.equal(pseudonymKeyVersion(p), 2);
  });

  it("returns null for non-pseudonyms", () => {
    assert.equal(pseudonymKeyVersion("P0001"), null);
    assert.equal(pseudonymKeyVersion("p1_XYZ"), null);
    assert.equal(pseudonymKeyVersion("p1_ABCDEF0123456789"), null);
    assert.equal(pseudonymKeyVersion("p1_abcd"), null);
    assert.equal(pseudonymKeyVersion(""), null);
  });
});
