import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base32Decode, hotp, msUntilUsableStep, totp, totpCounter } from "./totp.ts";

// RFC 4226 appendix D and RFC 6238 appendix B use the ASCII key
// "12345678901234567890"; this is its base32 form.
const RFC_KEY_ASCII = "12345678901234567890";
const RFC_KEY_BASE32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("base32 setup keys", () => {
  it("decodes the RFC test key", () => {
    assert.equal(base32Decode(RFC_KEY_BASE32).toString("ascii"), RFC_KEY_ASCII);
  });

  it("ignores case, spaces, hyphens and padding", () => {
    assert.equal(base32Decode("gezd gnbv-gy3t qojq gezd gnbv gy3t qojq====").toString("ascii"), RFC_KEY_ASCII);
  });

  it("refuses a key that is not base32 without echoing the key", () => {
    assert.throws(() => base32Decode("GEZD1NBV"), (err: Error) => {
      assert.match(err.message, /not base32 \(position 5\)/);
      assert.doesNotMatch(err.message, /GEZD/);
      return true;
    });
    assert.throws(() => base32Decode("  "), /empty/);
  });
});

describe("HOTP (RFC 4226 appendix D)", () => {
  it("matches the published values for counters 0 to 9", () => {
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    const key = Buffer.from(RFC_KEY_ASCII, "ascii");
    expected.forEach((code, counter) => assert.equal(hotp(key, counter), code, `counter ${counter}`));
  });
});

describe("TOTP (RFC 6238 appendix B, SHA-1)", () => {
  it("matches the published 8-digit values", () => {
    const vectors: Array<[number, string]> = [
      [59, "94287082"],
      [1111111109, "07081804"],
      [1111111111, "14050471"],
      [1234567890, "89005924"],
      [2000000000, "69279037"],
      [20000000000, "65353130"],
    ];
    for (const [seconds, code] of vectors) {
      assert.equal(totp(RFC_KEY_BASE32, seconds * 1000, 8), code, `T=${seconds}`);
    }
  });

  it("gives the 6-digit code an authenticator app shows", () => {
    assert.equal(totp(RFC_KEY_BASE32, 59_000), "287082");
    assert.equal(totp(RFC_KEY_BASE32, 59_999), "287082");
    assert.equal(totp(RFC_KEY_BASE32, 60_000), "359152");
  });
});

describe("when a code may be typed", () => {
  it("types at once inside a step with time to spare", () => {
    assert.equal(msUntilUsableStep(31_000), 0);
  });

  it("waits for the next step when the current one is about to end", () => {
    assert.equal(msUntilUsableStep(58_500), 1_500);
  });

  it("waits for a later step than one already used, then keeps the margin", () => {
    const used = totpCounter(31_000);
    assert.equal(msUntilUsableStep(45_000, { afterCounter: used }), 15_000);
    assert.equal(msUntilUsableStep(61_000, { afterCounter: used }), 0);
  });
});
