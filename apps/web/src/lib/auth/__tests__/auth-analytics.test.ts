/**
 * Auth analytics payload allowlist (design contract §7): banned identifiers —
 * raw emails, phone numbers, OTPs, tokens, learner ids, child names — are
 * structurally stripped, and even allowlisted keys refuse identifier-shaped
 * values.
 */
import { describe, it, expect } from "vitest";
import { sanitizeAuthEvent } from "../analytics";

describe("sanitizeAuthEvent", () => {
  it("keeps only the event's allowlisted keys", () => {
    const out = sanitizeAuthEvent("auth_otp_requested", {
      channel: "email",
      resend: true,
      email: "person@example.com",
      phone: "+15551234567",
      otp: "123456",
      token: "inv_secret",
      learnerId: "3f1c9c9a",
      childName: "Maya",
      userId: "u_123",
    });
    expect(out).toEqual({ event: "auth_otp_requested", payload: { channel: "email", resend: true } });
  });

  it.each([
    ["email", "person@example.com"],
    ["phone", "+15551234567"],
    ["otp", "123456"],
    ["token", "eyJhbGciOiJIUzI1NiJ9.payload.sig"],
    ["learnerId", "learner-uuid-1234"],
    ["childName", "Maya Johnson"],
    ["invitationToken", "tok_abcdef"],
  ])("banned key %s never survives on ANY event", (key, value) => {
    const out = sanitizeAuthEvent("auth_context_exchange_failed", { retry_count: 2, [key]: value });
    expect(out.payload).toEqual({ retry_count: 2 });
    expect(JSON.stringify(out)).not.toContain(String(value));
  });

  it("refuses identifier-shaped values smuggled through an allowed key", () => {
    expect(sanitizeAuthEvent("auth_method_selected", { method: "person@example.com" }).payload).toEqual({});
    expect(sanitizeAuthEvent("auth_otp_failed", { channel: "sms", reason: "+15551234567" }).payload).toEqual({
      channel: "sms",
    });
    expect(sanitizeAuthEvent("auth_method_selected", { method: "a".repeat(64) }).payload).toEqual({});
    // long digit runs (OTP/phone shaped) are refused even in an allowed key
    expect(sanitizeAuthEvent("auth_otp_failed", { reason: "code123456" }).payload).toEqual({});
  });

  it("accepts the contract's enum-ish payloads", () => {
    expect(sanitizeAuthEvent("auth_method_selected", { method: "email" }).payload).toEqual({ method: "email" });
    expect(sanitizeAuthEvent("auth_otp_failed", { channel: "email", reason: "incorrect" }).payload).toEqual({
      channel: "email",
      reason: "incorrect",
    });
    expect(sanitizeAuthEvent("auth_social_started", { provider: "google" }).payload).toEqual({ provider: "google" });
    expect(sanitizeAuthEvent("auth_context_exchange_failed", { retry_count: 3 }).payload).toEqual({ retry_count: 3 });
    expect(sanitizeAuthEvent("auth_sso_started", { domainHash: "a1b2c3d4e5f60718" }).payload).toEqual({
      domainHash: "a1b2c3d4e5f60718",
    });
  });

  it("auth_learner_context_selected carries NO payload at all", () => {
    const out = sanitizeAuthEvent("auth_learner_context_selected", { learnerId: "l-1", anything: "x" });
    expect(out.payload).toEqual({});
  });
});
