import { describe, it, expect } from "vitest";
import { supportRequestSchema, validateAttachment } from "../support";

const valid = {
  name: "Jordan Lee",
  email: "jordan@example.com",
  role: "parent",
  topic: "getting-started",
  subject: "Help adding a learner",
  description: "I can't find where to add my second child.",
  consent: true as const,
};

describe("support request validation", () => {
  it("accepts a valid request", () => {
    expect(supportRequestSchema.safeParse(valid).success).toBe(true);
  });

  it("requires a name", () => {
    const r = supportRequestSchema.safeParse({ ...valid, name: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.flatten().fieldErrors.name).toBeTruthy();
  });

  it("rejects an invalid email", () => {
    expect(supportRequestSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
  });

  it("requires consent", () => {
    expect(supportRequestSchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    const { consent, ...without } = valid;
    void consent;
    expect(supportRequestSchema.safeParse(without).success).toBe(false);
  });

  it("rejects an unknown role or topic", () => {
    expect(supportRequestSchema.safeParse({ ...valid, role: "hacker" }).success).toBe(false);
    expect(supportRequestSchema.safeParse({ ...valid, topic: "nope" }).success).toBe(false);
  });

  it("accepts a filled honeypot at the schema level (route drops it)", () => {
    expect(supportRequestSchema.safeParse({ ...valid, company: "spam co" }).success).toBe(true);
  });
});

describe("attachment validation", () => {
  it("allows no attachment", () => {
    expect(validateAttachment(null).ok).toBe(true);
  });
  it("allows a small image/pdf", () => {
    expect(validateAttachment({ name: "screenshot.png", size: 1024, type: "image/png" }).ok).toBe(true);
    expect(validateAttachment({ name: "invoice.pdf", size: 2048, type: "application/pdf" }).ok).toBe(true);
  });
  it("rejects oversized files", () => {
    expect(validateAttachment({ name: "big.png", size: 20 * 1024 * 1024, type: "image/png" }).ok).toBe(false);
  });
  it("rejects unsupported / executable types", () => {
    expect(validateAttachment({ name: "x.exe", size: 10, type: "application/octet-stream" }).ok).toBe(false);
    expect(validateAttachment({ name: "evil.js", size: 10, type: "text/plain" }).ok).toBe(false);
  });
});
