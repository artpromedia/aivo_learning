import { describe, it, expect } from "vitest";
import { sanitize, redactForLogging } from "../index.js";

describe("recipient-address redaction", () => {
  it("redacts { to: 'a@b.com' }", () => {
    expect(sanitize({ to: "a@b.com" })).toEqual({ to: "[REDACTED]" });
  });

  it("redacts email, recipient and recipients keys, including nested and array values", () => {
    const out = sanitize({
      email: "parent@example.com",
      recipient: "teacher@example.com",
      recipients: ["a@example.com", "b@example.com"],
      nested: { to: "c@example.com", toEmail: "d@example.com", to_email: "e@example.com" },
    }) as any;
    expect(out.email).toBe("[REDACTED]");
    expect(out.recipient).toBe("[REDACTED]");
    expect(out.recipients).toBe("[REDACTED]");
    expect(out.nested.to).toBe("[REDACTED]");
    expect(out.nested.toEmail).toBe("[REDACTED]");
    expect(out.nested.to_email).toBe("[REDACTED]");
  });

  it("matches whole keys only, so look-alike keys survive", () => {
    const out = sanitize({ total: 3, emailEnabled: true, toHash: "abc123def456", history: "x" }) as any;
    expect(out).toEqual({ total: 3, emailEnabled: true, toHash: "abc123def456", history: "x" });
  });

  it("redactForLogging redacts the same keys", () => {
    expect(redactForLogging({ to: "a@b.com", recipient: "x", recipients: ["y"] })).toEqual({
      to: "[redacted]",
      recipient: "[redacted]",
      recipients: "[redacted]",
    });
  });
});
