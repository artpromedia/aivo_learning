import { describe, expect, it } from "vitest";
import {
  MAX_ARTIFACT_BYTES_CEILING,
  isValidSourceDescriptor,
  validateSourceDescriptor,
  type CurriculumSourceDescriptor,
} from "./descriptor.js";
import { SOURCE_DESCRIPTOR_FIXTURES, US_CCSS_CSP_DESCRIPTOR } from "./fixtures.js";

function base(): CurriculumSourceDescriptor {
  return structuredClone(US_CCSS_CSP_DESCRIPTOR);
}

describe("validateSourceDescriptor", () => {
  it("accepts every shipped fixture", () => {
    for (const [id, d] of Object.entries(SOURCE_DESCRIPTOR_FIXTURES)) {
      expect(validateSourceDescriptor(d), id).toEqual([]);
      expect(isValidSourceDescriptor(d)).toBe(true);
    }
  });

  it("returns EVERY problem, not just the first", () => {
    const d = base();
    d.sourceId = "X";
    d.jurisdiction = "usa";
    d.connectorKind = "ftp" as never;
    const issues = validateSourceDescriptor(d);
    expect(issues).toContain("sourceId:invalid-format");
    expect(issues).toContain("jurisdiction:invalid-format");
    expect(issues).toContain("connectorKind:unknown:ftp");
    expect(issues.length).toBeGreaterThanOrEqual(3);
  });

  it("rejects a contract version it does not speak", () => {
    const d = base();
    d.contractVersion = "9.0.0";
    expect(validateSourceDescriptor(d)).toContain("contractVersion:unsupported:9.0.0");
  });

  it("rejects non-HTTPS source URLs", () => {
    const d = base();
    d.sourceUrl = "http://api.commonstandardsproject.com/api/v1/standard_sets";
    expect(validateSourceDescriptor(d)).toContain("sourceUrl:not-https");
  });

  it("rejects credentials embedded in the source URL", () => {
    const d = base();
    d.sourceUrl = "https://user:secret@api.commonstandardsproject.com/api/v1/standard_sets";
    expect(validateSourceDescriptor(d)).toContain("sourceUrl:credentials-forbidden");
  });

  it("rejects a source URL whose host is not allowlisted", () => {
    const d = base();
    d.sourceUrl = "https://evil.example.com/api/v1/standard_sets";
    expect(validateSourceDescriptor(d)).toContain("sourceUrl:host-not-allowlisted");
  });

  it("rejects wildcard-ish or uppercase allowlist hosts", () => {
    const d = base();
    d.sourceHostAllowlist = ["*.commonstandardsproject.com"];
    expect(
      validateSourceDescriptor(d).some((i) => i.startsWith("sourceHostAllowlist:invalid-host")),
    ).toBe(true);
    const e = base();
    e.sourceHostAllowlist = ["API.commonstandardsproject.com"];
    expect(
      validateSourceDescriptor(e).some((i) => i.startsWith("sourceHostAllowlist:")),
    ).toBe(true);
  });

  it("rejects an empty host allowlist", () => {
    const d = base();
    d.sourceHostAllowlist = [];
    expect(validateSourceDescriptor(d)).toContain("sourceHostAllowlist:empty");
  });

  it("requires the primary locale to appear in supportedLocales", () => {
    const d = base();
    d.supportedLocales = ["fr"];
    expect(validateSourceDescriptor(d)).toContain("supportedLocales:missing-primary-locale");
  });

  it("rejects duplicate and malformed subject scopes", () => {
    const d = base();
    d.subjectScope = ["math", "math"];
    expect(validateSourceDescriptor(d)).toContain("subjectScope:duplicates");
    const e = base();
    e.subjectScope = ["Mathematics!"];
    expect(validateSourceDescriptor(e).some((i) => i.startsWith("subjectScope:invalid"))).toBe(true);
  });

  it("rejects unknown media types and out-of-bounds artifact caps", () => {
    const d = base();
    d.expectedMediaTypes = ["application/zip"];
    expect(validateSourceDescriptor(d)).toContain("expectedMediaTypes:unknown:application/zip");
    const e = base();
    e.maximumArtifactBytes = 0;
    expect(validateSourceDescriptor(e)).toContain("maximumArtifactBytes:not-positive-integer");
    const f = base();
    f.maximumArtifactBytes = MAX_ARTIFACT_BYTES_CEILING + 1;
    expect(validateSourceDescriptor(f)).toContain("maximumArtifactBytes:exceeds-ceiling");
  });

  it("requires an agreement reference for proprietary agreements", () => {
    const d = base();
    d.license.licenseIdentifier = "proprietary-agreement";
    expect(validateSourceDescriptor(d)).toContain(
      "license.agreementReference:required-for-proprietary-agreement",
    );
    d.license.agreementReference = "AIVO-CONTRACT-2026-004";
    expect(validateSourceDescriptor(d)).toEqual([]);
  });

  it("rejects unknown license identifiers outright", () => {
    const d = base();
    d.license.licenseIdentifier = "WTFPL";
    expect(validateSourceDescriptor(d)).toContain("license.licenseIdentifier:unknown:WTFPL");
  });

  it("rejects an effective window that ends before it starts", () => {
    const d = base();
    d.license.licenseEffectiveUntil = "2009-01-01";
    expect(validateSourceDescriptor(d)).toContain(
      "license.licenseEffectiveUntil:not-after-effectiveFrom",
    );
  });

  it("requires a written reason when paused", () => {
    const d = base();
    d.pause = { paused: true };
    expect(validateSourceDescriptor(d)).toContain("pause.reason:required-when-paused");
  });

  it("rejects unknown verification states", () => {
    const d = base();
    d.verification = { state: "auto_verified" as never };
    expect(validateSourceDescriptor(d)).toContain("verification.state:unknown:auto_verified");
  });

  it("rejects non-string values that RegExp.test would coerce (['x'] never passes as 'x')", () => {
    const d = base();
    (d as Record<string, unknown>).sourceId = ["us-ccss-csp"];
    (d as Record<string, unknown>).jurisdiction = ["US"];
    (d as Record<string, unknown>).parserVersion = ["ccss-csp-parser/1"];
    const issues = validateSourceDescriptor(d);
    expect(issues).toContain("sourceId:invalid-format");
    expect(issues).toContain("jurisdiction:invalid-format");
    expect(issues).toContain("parserVersion:invalid-format");
  });

  it("rejects malformed parser/normalizer versions", () => {
    const d = base();
    d.parserVersion = "parser v1";
    d.normalizerVersion = "Normalizer/1";
    const issues = validateSourceDescriptor(d);
    expect(issues).toContain("parserVersion:invalid-format");
    expect(issues).toContain("normalizerVersion:invalid-format");
  });
});
