import { describe, it, expect } from "vitest";
import { supportRequestSchema } from "../support";
import { validateAttachmentContent, validateAttachmentCount } from "../attachments/validate";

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

describe("attachment content validation (bytes, not just metadata)", () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(64)]);

  it("accepts a real PNG and a real PDF", () => {
    expect(validateAttachmentContent("screenshot.png", "image/png", PNG).ok).toBe(true);
    expect(validateAttachmentContent("invoice.pdf", "application/pdf", PDF).ok).toBe(true);
  });
  it("rejects oversized files", () => {
    const big = Buffer.alloc(10 * 1024 * 1024 + 1);
    expect(validateAttachmentContent("big.png", "image/png", big)).toMatchObject({ ok: false, code: "too_large" });
  });
  it("rejects empty files", () => {
    expect(validateAttachmentContent("empty.png", "image/png", Buffer.alloc(0))).toMatchObject({ ok: false, code: "empty_file" });
  });
  it("rejects unsupported / executable extensions", () => {
    expect(validateAttachmentContent("x.exe", "application/octet-stream", PNG)).toMatchObject({ ok: false, code: "executable_ext" });
    expect(validateAttachmentContent("evil.js", "text/plain", PNG)).toMatchObject({ ok: false, code: "executable_ext" });
    expect(validateAttachmentContent("notes.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", PNG)).toMatchObject({ ok: false, code: "unsupported_type" });
  });
  it("rejects an .exe renamed to .png — magic bytes are the real gate", () => {
    const mz = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(64)]);
    expect(validateAttachmentContent("totally-a-picture.png", "image/png", mz)).toMatchObject({ ok: false, code: "magic_mismatch" });
  });
  it("rejects a declared-MIME mismatch", () => {
    expect(validateAttachmentContent("a.png", "application/pdf", PNG)).toMatchObject({ ok: false, code: "mime_mismatch" });
  });
  it("rejects binary bytes renamed .txt", () => {
    const binary = Buffer.concat([Buffer.from("hello"), Buffer.from([0x00, 0x01]), Buffer.alloc(16)]);
    expect(validateAttachmentContent("log.txt", "text/plain", binary)).toMatchObject({ ok: false, code: "magic_mismatch" });
  });
  it("caps the per-request file count at 3", () => {
    expect(validateAttachmentCount(3).ok).toBe(true);
    expect(validateAttachmentCount(4)).toMatchObject({ ok: false, code: "too_many_files" });
  });
});
