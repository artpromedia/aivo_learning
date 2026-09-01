import { describe, expect, it } from "vitest";
import { CONTRACT_SCHEMAS, CurriculumSourceDescriptorSchema } from "./schema.js";
import { SOURCE_DESCRIPTOR_FIXTURES, US_CCSS_CSP_DESCRIPTOR } from "./fixtures.js";
import { validateSourceDescriptor } from "./descriptor.js";

describe("Zod schema ↔ issue-list validator agreement", () => {
  it("every fixture passes BOTH validators", () => {
    for (const [id, d] of Object.entries(SOURCE_DESCRIPTOR_FIXTURES)) {
      expect(validateSourceDescriptor(d), id).toEqual([]);
      const parsed = CurriculumSourceDescriptorSchema.safeParse(d);
      expect(parsed.success, `${id}: ${JSON.stringify(parsed.success ? "" : parsed.error.issues)}`).toBe(true);
    }
  });

  it("the Zod schema is strict — unknown fields are rejected, never stored", () => {
    const d = { ...structuredClone(US_CCSS_CSP_DESCRIPTOR), scrapeAnything: true };
    expect(CurriculumSourceDescriptorSchema.safeParse(d).success).toBe(false);
  });

  it("agrees with the issue-list validator on representative failures", () => {
    const bad = structuredClone(US_CCSS_CSP_DESCRIPTOR);
    bad.connectorKind = "ftp" as never;
    bad.sourceHostAllowlist = [];
    expect(validateSourceDescriptor(bad).length).toBeGreaterThan(0);
    expect(CurriculumSourceDescriptorSchema.safeParse(bad).success).toBe(false);
  });

  it("registers every contract schema for artifact generation", () => {
    expect(Object.keys(CONTRACT_SCHEMAS).sort()).toEqual([
      "CurriculumSourceDescriptor",
      "SourceCardDecisionEvent",
      "SourceLicense",
      "SourcePause",
      "SourceVerification",
      "TrainingSourceCard",
    ]);
  });
});
