/** GL-A5-5 — the one version-pin grammar. */
import { describe, expect, it } from "vitest";
import {
  classifyVersionPin,
  contentDigestHex,
  isContentDigest,
  isCurriculumVersion,
  isSnapshotFingerprint,
  normalizeContentDigest,
  normalizeSnapshotFingerprint,
  snapshotFingerprintsEqual,
} from "./pins.js";

const HEX64 = "a".repeat(64);

describe("content digests", () => {
  it("normalizes bare hex and marked forms to sha256:<hex64>", () => {
    expect(normalizeContentDigest(HEX64)).toBe(`sha256:${HEX64}`);
    expect(normalizeContentDigest(`sha256:${HEX64}`)).toBe(`sha256:${HEX64}`);
    expect(normalizeContentDigest(` SHA256:${HEX64.toUpperCase()} `)).toBe(`sha256:${HEX64}`);
    expect(contentDigestHex(`sha256:${HEX64}`)).toBe(HEX64);
  });

  it("fails closed on anything that is not a sha-256 digest", () => {
    expect(() => normalizeContentDigest("deadbeefdeadbeef")).toThrow(/not a content digest/);
    expect(() => normalizeContentDigest("md5:" + HEX64)).toThrow();
    expect(isContentDigest("fnv1a64-deadbeefdeadbeef")).toBe(false);
  });
});

describe("snapshot fingerprints", () => {
  it("normalizes legacy bare hex16 to the marked form", () => {
    expect(normalizeSnapshotFingerprint("deadbeefdeadbeef")).toBe("fnv1a64-deadbeefdeadbeef");
    expect(normalizeSnapshotFingerprint("fnv1a64-deadbeefdeadbeef")).toBe(
      "fnv1a64-deadbeefdeadbeef",
    );
  });

  it("compares marked and legacy forms as equal", () => {
    expect(snapshotFingerprintsEqual("deadbeefdeadbeef", "fnv1a64-deadbeefdeadbeef")).toBe(true);
    expect(snapshotFingerprintsEqual("deadbeefdeadbeef", "fnv1a64-0000000000000000")).toBe(false);
  });

  it("a fingerprint can never pass as a content digest", () => {
    expect(isContentDigest(normalizeSnapshotFingerprint("deadbeefdeadbeef"))).toBe(false);
    expect(isSnapshotFingerprint(`sha256:${HEX64}`)).toBe(false);
  });
});

describe("classification", () => {
  it("classifies each marked grammar", () => {
    expect(classifyVersionPin(`sha256:${HEX64}`)).toBe("content-digest");
    expect(classifyVersionPin(HEX64)).toBe("content-digest");
    expect(classifyVersionPin("fnv1a64-deadbeefdeadbeef")).toBe("snapshot-fingerprint");
    expect(classifyVersionPin("cv-0123456789abcdef")).toBe("curriculum-version");
    expect(isCurriculumVersion("cv-0123456789abcdef")).toBe(true);
  });

  it("bare hex16 stays ambiguous — unknown, never guessed", () => {
    expect(classifyVersionPin("deadbeefdeadbeef")).toBe("unknown");
    expect(classifyVersionPin("v1.2.3")).toBe("unknown");
  });
});
