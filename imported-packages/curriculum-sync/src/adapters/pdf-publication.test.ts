import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  AeMoeConnector,
  NgNerdcConnector,
  bandFromPartKey,
  extractAeMoeStatements,
  extractNerdcStatements,
  extractPdfText,
  subjectFromPartKey,
} from "./pdf-publication.js";
import { ConnectorBlockedError, type ImmutableRawArtifact, type RawArtifactPart } from "../types.js";
import { validateCanonicalDraft } from "../normalize/gates.js";
import { testContext, verifiedDescriptor } from "../__tests__/helpers.js";
import {
  AE_MOE_DESCRIPTOR,
  NG_NERDC_DESCRIPTOR,
} from "@aivo/curriculum-source-contract/fixtures";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../fixtures");

const ngText = readFileSync(path.join(FIXTURES, "ng/SYNTHETIC-mathematics-primary-3.txt"), "utf8");
const aeText = readFileSync(path.join(FIXTURES, "ae/SYNTHETIC-mathematics-grade-3.txt"), "utf8");

describe("pinned partKey rules", () => {
  it("derives NG bands and subjects from partKey suffixes, never content", () => {
    expect(bandFromPartKey("mathematics-primary-3", "NG-BASIC")).toBe("Primary 3");
    expect(bandFromPartKey("english-jss-1", "NG-BASIC")).toBe("JSS 1");
    expect(bandFromPartKey("science-sss-2", "NG-BASIC")).toBe("SSS 2");
    expect(bandFromPartKey("mathematics-nowhere", "NG-BASIC")).toBeNull();
    expect(subjectFromPartKey("mathematics-primary-3")).toBe("math");
    expect(subjectFromPartKey("english-jss-1")).toBe("ela");
    expect(subjectFromPartKey("history-primary-3")).toBeNull();
  });

  it("derives AE bands from grade/cycle/kg suffixes", () => {
    expect(bandFromPartKey("mathematics-grade-7", "AE-CYCLE")).toBe("Grade 7");
    expect(bandFromPartKey("science-cycle-2", "AE-CYCLE")).toBe("Cycle 2");
    expect(bandFromPartKey("mathematics-kg-1", "AE-CYCLE")).toBe("KG1");
  });
});

describe("NERDC extraction rules (synthetic fixture — no official text)", () => {
  it("collects numbered performance objectives per THEME/TOPIC", () => {
    const out = extractNerdcStatements(ngText);
    expect(out.length).toBe(7);
    expect(out[0]).toMatchObject({
      unitTitle: "NUMBER AND NUMERATION — Whole Numbers",
      ordinal: 1,
      text: "count in synthetic units up to one thousand for fixture purposes",
    });
    // CONTENT/ACTIVITIES/EVALUATION sections are never collected.
    expect(out.some((s) => /must ignore/.test(s.text))).toBe(false);
    // Roman-numeral numbering is understood.
    expect(out.at(-1)!.text).toBe("add synthetic two-digit fixture numbers with renaming");
  });
});

describe("UAE MoE extraction rules (synthetic fixture — no official text)", () => {
  it("collects coded outcomes under Learning Outcomes headings", () => {
    const out = extractAeMoeStatements(aeText);
    expect(out.length).toBe(5);
    expect(out[0]).toMatchObject({
      code: "MATH.3.1.1",
      unitCode: "math-3",
      text: "count synthetic fixture objects in groups of tens and ones",
    });
    expect(out.some((s) => /must ignore/.test(s.text))).toBe(false);
  });
});

describe("PDF text extraction", () => {
  it("reads the text layer of a real (synthetic) PDF", async () => {
    const pdf = readFileSync(path.join(FIXTURES, "ng/SYNTHETIC-mathematics-primary-3.pdf"));
    const part: RawArtifactPart = {
      partKey: "mathematics-primary-3",
      url: "https://nerdc.gov.ng/x",
      sha256: createHash("sha256").update(pdf).digest("hex"),
      byteSize: pdf.length,
      mediaType: "application/pdf",
      encoding: "base64",
      body: pdf.toString("base64"),
    };
    const text = await extractPdfText(part);
    expect(text).toContain("PERFORMANCE OBJECTIVES");
    const statements = extractNerdcStatements(text);
    expect(statements.length).toBe(2);
  });

  it("rejects malformed PDFs with a typed error", async () => {
    const part: RawArtifactPart = {
      partKey: "mathematics-primary-3",
      url: "https://nerdc.gov.ng/x",
      sha256: "0".repeat(64),
      byteSize: 12,
      mediaType: "application/pdf",
      encoding: "base64",
      body: Buffer.from("not a pdf at all").toString("base64"),
    };
    await expect(extractPdfText(part)).rejects.toThrow(/not a readable PDF/);
  });
});

describe("blocked-source truthfulness", () => {
  it("NG/AE discover() is BLOCKED without pinned publications, naming the requirement", async () => {
    for (const [Connector, descriptor] of [
      [NgNerdcConnector, NG_NERDC_DESCRIPTOR],
      [AeMoeConnector, AE_MOE_DESCRIPTOR],
    ] as const) {
      const connector = new Connector();
      const ctx = testContext(verifiedDescriptor(descriptor));
      await expect(connector.discover(ctx)).rejects.toSatisfy((e: unknown) => {
        expect(e).toBeInstanceOf(ConnectorBlockedError);
        expect((e as ConnectorBlockedError).reason).toBe("no_pinned_publications");
        expect((e as ConnectorBlockedError).requirement).toMatch(/rights agreement/);
        return true;
      });
    }
  });

  it("a mis-keyed pinned publication is blocked, not guessed", async () => {
    const connector = new NgNerdcConnector();
    const descriptor = verifiedDescriptor(NG_NERDC_DESCRIPTOR, {
      pinnedPublications: [
        { partKey: "mystery-document", url: "https://nerdc.gov.ng/doc.pdf", mediaType: "application/pdf" },
      ],
    });
    await expect(connector.discover(testContext(descriptor))).rejects.toSatisfy((e: unknown) => {
      expect((e as ConnectorBlockedError).reason).toBe("descriptor_incomplete");
      return true;
    });
  });
});

describe("full parse→normalize over the synthetic pinned publication", () => {
  it("produces a gate-passing draft when rights + pins exist (test-only descriptor)", async () => {
    const connector = new NgNerdcConnector();
    // A test-only descriptor with a REAL license shape (what a signed
    // agreement would look like) — the shipped fixture stays blocked.
    const descriptor = verifiedDescriptor(NG_NERDC_DESCRIPTOR, {
      license: {
        licenseIdentifier: "proprietary-agreement",
        rightsHolder: "Nigerian Educational Research and Development Council (NERDC)",
        attribution: "© NERDC. Licensed to AIVO for instructional use.",
        instructionalUseAllowed: true,
        redistributionAllowed: false,
        modelTrainingUseAllowed: false,
        commercialUseAllowed: true,
        agreementReference: "TEST-AGREEMENT-REF",
        licenseEffectiveFrom: "2026-01-01",
      },
      pinnedPublications: [
        {
          partKey: "mathematics-primary-3",
          url: "https://nerdc.gov.ng/publications/mathematics-primary-3.pdf",
          mediaType: "application/pdf",
        },
      ],
    });
    const ctx = testContext(descriptor);
    const bundle: ImmutableRawArtifact = {
      bundleVersion: 1,
      sourceId: "ng-nerdc",
      retrievedAt: "2026-08-11T00:00:00.000Z",
      parts: [
        {
          partKey: "mathematics-primary-3",
          url: "https://nerdc.gov.ng/publications/mathematics-primary-3.pdf",
          sha256: createHash("sha256").update(ngText).digest("hex"),
          byteSize: Buffer.byteLength(ngText),
          mediaType: "text/plain" as never,
          encoding: "utf8",
          body: ngText,
        },
      ],
    };
    const parsed = await connector.parse(bundle, ctx);
    expect(parsed.statements.length).toBe(7);
    expect(parsed.statements[0]!.nativeGradeBands).toEqual(["Primary 3"]);

    const draft = await connector.normalize(parsed, ctx);
    const issues = validateCanonicalDraft(draft, {
      descriptor: ctx.descriptor,
      parsed,
      previousDraft: null,
      nowIso: "2026-08-11T00:00:00Z",
    });
    expect(issues).toEqual([]);
    expect(draft.subjects[0]!.normalizedGradeBands).toEqual(["3"]); // Primary 3 (age 8) age-anchors to Grade 3
  });
});
