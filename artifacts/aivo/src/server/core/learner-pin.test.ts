import { describe, it, expect } from "vitest";
import { normalizePin, hashPin, verifyPin } from "./learner-pin";

describe("normalizePin", () => {
  // Shared learner-PIN contract (@aivo/security/learner-pin-policy): 4–6 digits,
  // identical on the web BFF and identity-svc pin-login surfaces.
  it("accepts 4–6 digits", () => {
    expect(normalizePin("1234")).toBe("1234");
    expect(normalizePin("0000")).toBe("0000");
    expect(normalizePin("12345")).toBe("12345");
    expect(normalizePin("123456")).toBe("123456");
  });

  it("trims surrounding whitespace", () => {
    expect(normalizePin("  4321 ")).toBe("4321");
  });

  it("rejects anything that is not 4–6 digits", () => {
    expect(normalizePin("123")).toBeNull();
    expect(normalizePin("1234567")).toBeNull();
    expect(normalizePin("12a4")).toBeNull();
    expect(normalizePin("12 4")).toBeNull();
    expect(normalizePin("")).toBeNull();
  });

  it("rejects non-string input", () => {
    expect(normalizePin(null)).toBeNull();
    expect(normalizePin(undefined)).toBeNull();
    expect(normalizePin(1234)).toBeNull();
    expect(normalizePin({})).toBeNull();
  });
});

describe("hashPin + verifyPin", () => {
  it("round-trips the correct PIN", async () => {
    const stored = await hashPin("1234");
    expect(stored.startsWith("scrypt$")).toBe(true);
    const parts = stored.split("$");
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("scrypt");
    expect(parts[1]).toMatch(/^[0-9a-f]{32}$/);
    expect(parts[2]).toMatch(/^[0-9a-f]{64}$/);
    expect(parts).not.toContain("1234");
    expect(await verifyPin("1234", stored)).toBe(true);
  });

  it("rejects an incorrect PIN", async () => {
    const stored = await hashPin("1234");
    expect(await verifyPin("0000", stored)).toBe(false);
    expect(await verifyPin("4321", stored)).toBe(false);
  });

  it("is salted: hashing the same PIN twice yields different stored values that both verify", async () => {
    const a = await hashPin("2468");
    const b = await hashPin("2468");
    expect(a).not.toBe(b);
    expect(await verifyPin("2468", a)).toBe(true);
    expect(await verifyPin("2468", b)).toBe(true);
  });

  it("regenerating a PIN invalidates the old one (acceptance test)", async () => {
    const regenerated = await hashPin("5678"); // parent regenerates from 1234 -> 5678
    expect(await verifyPin("1234", regenerated)).toBe(false);
    expect(await verifyPin("5678", regenerated)).toBe(true);
  });

  it("returns false for missing or malformed stored hashes", async () => {
    expect(await verifyPin("1234", null)).toBe(false);
    expect(await verifyPin("1234", undefined)).toBe(false);
    expect(await verifyPin("1234", "")).toBe(false);
    expect(await verifyPin("1234", "plaintext")).toBe(false);
    expect(await verifyPin("1234", "bcrypt$salt$hash")).toBe(false);
    expect(await verifyPin("1234", "scrypt$$")).toBe(false);
  });
});
