import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { US_CCSS_CSP_DESCRIPTOR } from "@aivo/curriculum-source-contract/fixtures";
import type { CurriculumSourceDescriptor } from "@aivo/curriculum-source-contract";
import {
  STATE_STANDARDS_PARSER_VERSION,
  StateStandardsConnector,
  US_TX_TEA,
  US_ZZ_FIXTURE,
  extractStateStatements,
  loadSourceCardRegistry,
  stateTermsVerdict,
  type SourceCardRegistryDocument,
} from "./us-state-standards.js";
import { ConnectorBlockedError, type ConnectorContext, type ImmutableRawArtifact } from "../types.js";
import { validateCanonicalDraft } from "../normalize/gates.js";
import { testContext, verifiedDescriptor } from "../__tests__/helpers.js";
import type { SafeFetchResult } from "../net/safe-fetch.js";

/**
 * BX10 — the state-standards adapter. The loaded-state path is proven ONLY
 * on the SYNTHETIC US-ZZ fixture (ISO user-assigned code; every code and
 * statement invented). Texas is exercised against the REAL CC-23 registry,
 * where its card is awaiting review — and must be refused.
 */
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../fixtures/us-zz");
const DOC_PATH = path.join(FIXTURES, "SYNTHETIC-us-zz-mathematics.txt");
const DOC = readFileSync(DOC_PATH);
const DOC_TEXT = DOC.toString("utf8");
const DOC_SHA = createHash("sha256").update(DOC).digest("hex");
const PART_KEY = "mathematics-grades-1-2";
const DOC_URL = "https://standards.us-zz.invalid/mathematics";
const FIXTURE_REGISTRY = JSON.parse(
  readFileSync(path.join(FIXTURES, "source-card-registry.fixture.json"), "utf8"),
) as SourceCardRegistryDocument;

function fixtureDescriptor(patch: Partial<CurriculumSourceDescriptor> = {}): CurriculumSourceDescriptor {
  return verifiedDescriptor(US_CCSS_CSP_DESCRIPTOR, {
    sourceId: "us-zz-fixture",
    region: "ZZ",
    authorityType: "state_education_agency",
    authorityName: "SYNTHETIC fixture state agency (US-ZZ)",
    frameworkCode: "US-ZZ-FIXTURE",
    sourceUrl: DOC_URL,
    sourceHostAllowlist: ["standards.us-zz.invalid"],
    connectorKind: "pdf_publication",
    subjectScope: ["math"],
    parserVersion: STATE_STANDARDS_PARSER_VERSION,
    expectedMediaTypes: ["application/pdf"],
    license: {
      licenseIdentifier: "proprietary-agreement",
      rightsHolder: "SYNTHETIC fixture (no rights holder)",
      attribution: "SYNTHETIC fixture text — not any state's standards.",
      instructionalUseAllowed: true,
      redistributionAllowed: true,
      modelTrainingUseAllowed: false,
      commercialUseAllowed: true,
      agreementReference: "SYNTHETIC-FIXTURE",
      licenseEffectiveFrom: "2026-01-01",
    },
    pinnedPublications: [{ partKey: PART_KEY, url: DOC_URL, mediaType: "application/pdf" }],
    ...patch,
  });
}

function fixtureBundle(body: Buffer = DOC, declaredSha: string = DOC_SHA): ImmutableRawArtifact {
  return {
    bundleVersion: 1,
    sourceId: "us-zz-fixture",
    retrievedAt: "2026-10-25T00:00:00.000Z",
    parts: [
      {
        partKey: PART_KEY,
        url: DOC_URL,
        sha256: declaredSha,
        byteSize: body.length,
        mediaType: "text/plain" as never,
        encoding: "base64",
        body: body.toString("base64"),
      },
    ],
  };
}

const fixtureConnector = () =>
  new StateStandardsConnector(US_ZZ_FIXTURE, { registry: () => FIXTURE_REGISTRY, allowSynthetic: true });

function expectTermsRefusal(e: unknown, reason: string): true {
  expect(e).toBeInstanceOf(ConnectorBlockedError);
  expect((e as ConnectorBlockedError).reason).toBe("source_terms_not_cleared");
  expect((e as ConnectorBlockedError).requirement).toContain(reason);
  return true;
}

describe("us-state-standards-parser/1 layout (synthetic fixture)", () => {
  it("collects coded statements in the state's published order, ignoring prose", () => {
    const out = extractStateStatements(DOC_TEXT, US_ZZ_FIXTURE.layout!);
    expect(out.map((s) => s.code)).toEqual([
      "ZZ.M.1.1",
      "ZZ.M.1.2",
      "ZZ.M.1.3",
      "ZZ.M.2.1",
      "ZZ.M.2.2",
      "ZZ.M.2.3",
    ]);
    expect(out.map((s) => s.order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out[0]).toMatchObject({ nativeGradeBand: "Grade 1", subject: "math" });
    expect(out[3]).toMatchObject({ nativeGradeBand: "Grade 2", subject: "math" });
    expect(out.some((s) => /must ignore/.test(s.text))).toBe(false);
  });
});

describe("discover → parse → normalize on the synthetic fixture state", () => {
  it("discovers only human-pinned publications that carry a reviewed digest pin", async () => {
    const found = await fixtureConnector().discover(testContext(fixtureDescriptor()));
    expect(found).toEqual([{ partKey: PART_KEY, url: DOC_URL, upstreamVersion: undefined }]);

    const unpinned = fixtureDescriptor({
      pinnedPublications: [{ partKey: "unreviewed-doc", url: DOC_URL, mediaType: "application/pdf" }],
    });
    await expect(fixtureConnector().discover(testContext(unpinned))).rejects.toSatisfy((e: unknown) => {
      expect((e as ConnectorBlockedError).reason).toBe("descriptor_incomplete");
      expect((e as ConnectorBlockedError).requirement).toMatch(/digest pin/);
      return true;
    });
  });

  it("carries every statement VERBATIM with its state code, grade, order and crosswalk", async () => {
    const connector = fixtureConnector();
    const ctx = testContext(fixtureDescriptor());
    const parsed = await connector.parse(fixtureBundle(), ctx);
    expect(parsed.parserVersion).toBe(STATE_STANDARDS_PARSER_VERSION);
    expect(parsed.statements).toHaveLength(6);
    for (const st of parsed.statements) {
      // Verbatim: the exact "<code> <text>" line exists in the pinned bytes.
      expect(DOC_TEXT).toContain(`${st.officialCode} ${st.officialText}`);
      expect(st.stateCode).toBe("ZZ");
      expect(st.prerequisiteUpstreamIds).toEqual([]);
    }
    expect(parsed.statements.map((s) => s.stateOrder)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(parsed.statements[1]).toMatchObject({
      officialCode: "ZZ.M.1.2",
      officialText: "SYNTHETIC fixture standard: add and subtract synthetic quantities within 20 to solve story problems.",
      nativeGradeBands: ["Grade 1"],
      crosswalk: ["ccss.math.1.oa.a.1"],
    });

    const draft = await connector.normalize(parsed, ctx);
    const issues = validateCanonicalDraft(draft, {
      descriptor: ctx.descriptor,
      parsed,
      previousDraft: null,
      nowIso: "2026-10-25T00:00:00Z",
    });
    expect(issues).toEqual([]);
    const objectives = draft.subjects.flatMap((s) => s.units.flatMap((u) => u.objectives));
    expect(objectives.map((o) => [o.officialCode, o.stateOrder, o.normalizedGradeBands])).toEqual([
      ["ZZ.M.1.1", 1, ["1"]],
      ["ZZ.M.1.2", 2, ["1"]],
      ["ZZ.M.1.3", 3, ["1"]],
      ["ZZ.M.2.1", 4, ["2"]],
      ["ZZ.M.2.2", 5, ["2"]],
      ["ZZ.M.2.3", 6, ["2"]],
    ]);
    expect(objectives.every((o) => o.crosswalk && o.crosswalk.length === 1)).toBe(true);
    // Parsing is deterministic.
    expect(await connector.parse(fixtureBundle(), ctx)).toEqual(parsed);
  });

  it("refuses bytes whose digest is not the pinned digest (parse and fetch)", async () => {
    const connector = fixtureConnector();
    const ctx = testContext(fixtureDescriptor());
    const tampered = Buffer.from(DOC_TEXT.replace("to 120", "to 100"), "utf8");
    // The declared digest matches the pin but the bytes do not …
    await expect(connector.parse(fixtureBundle(tampered, DOC_SHA), ctx)).rejects.toThrow(/does not match the pinned/);
    // … and honest bytes of a changed document are refused too.
    const changedSha = createHash("sha256").update(tampered).digest("hex");
    await expect(connector.parse(fixtureBundle(tampered, changedSha), ctx)).rejects.toThrow(/does not match the pinned/);

    const fetchCtx = (body: Buffer): ConnectorContext => ({
      ...ctx,
      safeFetch: async (): Promise<SafeFetchResult> => ({
        kind: "ok",
        status: 200,
        body,
        sha256: createHash("sha256").update(body).digest("hex"),
        byteSize: body.length,
        mediaType: "application/pdf",
        finalUrl: DOC_URL,
        redirectChain: [],
      }),
    });
    const ok = await connector.fetch({ partKey: PART_KEY, url: DOC_URL }, fetchCtx(DOC));
    expect(ok.sha256).toBe(DOC_SHA);
    await expect(connector.fetch({ partKey: PART_KEY, url: DOC_URL }, fetchCtx(tampered))).rejects.toThrow(
      /digest mismatch/,
    );
  });
});

describe("the terms gate (D-30) — refusal is the default", () => {
  const REAL_REGISTRY = loadSourceCardRegistry();

  it("finds the real CC-23 registry in a source checkout", () => {
    expect(REAL_REGISTRY).not.toBeNull();
    expect(REAL_REGISTRY!.revisions.length).toBeGreaterThan(0);
  });

  it("REFUSES Texas: its TEA card is recorded but awaiting review (terms pending)", async () => {
    const verdict = stateTermsVerdict(REAL_REGISTRY, US_TX_TEA.sourceCardId);
    expect(verdict.cleared).toBe(false);
    expect(verdict.cleared === false && verdict.reason).toBe("terms_pending_review");

    const tx = new StateStandardsConnector(US_TX_TEA, { registry: () => REAL_REGISTRY });
    const txDescriptor = fixtureDescriptor({ sourceId: "us-tx-tea", region: "TX", frameworkCode: "US-TX-STANDARDS" });
    const ctx = testContext(txDescriptor);
    await expect(tx.discover(ctx)).rejects.toSatisfy((e: unknown) => expectTermsRefusal(e, "terms_pending_review"));
    await expect(tx.parse(fixtureBundle(), ctx)).rejects.toSatisfy((e: unknown) =>
      expectTermsRefusal(e, "terms_pending_review"),
    );
    const parsed = await fixtureConnector().parse(fixtureBundle(), testContext(fixtureDescriptor()));
    await expect(tx.normalize(parsed, ctx)).rejects.toSatisfy((e: unknown) =>
      expectTermsRefusal(e, "terms_pending_review"),
    );
    // Nothing about TEKS is pinned: no digests, no layout.
    expect(US_TX_TEA.layout).toBeNull();
    expect(Object.keys(US_TX_TEA.pinnedDigests)).toEqual([]);
  });

  it("REFUSES the synthetic card outside a test, and anywhere the real registry is read", async () => {
    const noSynthetic = new StateStandardsConnector(US_ZZ_FIXTURE, { registry: () => FIXTURE_REGISTRY });
    await expect(noSynthetic.discover(testContext(fixtureDescriptor()))).rejects.toSatisfy((e: unknown) =>
      expectTermsRefusal(e, "synthetic_card_refused"),
    );
    // Production registry holds no US-ZZ card at all.
    expect(stateTermsVerdict(REAL_REGISTRY, US_ZZ_FIXTURE.sourceCardId, { allowSynthetic: true })).toMatchObject({
      cleared: false,
      reason: "no_source_card",
    });
    expect(stateTermsVerdict(null, US_TX_TEA.sourceCardId)).toMatchObject({
      cleared: false,
      reason: "registry_unavailable",
    });
  });

  it("refuses every not-cleared record shape (pending, narrow, unlicensed, revoked)", () => {
    const variant = (mut: (r: SourceCardRegistryDocument["revisions"][number]) => void) => {
      const doc = structuredClone(FIXTURE_REGISTRY);
      mut(doc.revisions[0]!);
      return stateTermsVerdict(doc, US_ZZ_FIXTURE.sourceCardId, { allowSynthetic: true });
    };
    expect(variant(() => {})).toMatchObject({ cleared: true, classification: "REFERENCE_OR_RAG_ONLY" });
    expect(variant((r) => (r.registry.state = "awaiting_review"))).toMatchObject({ reason: "terms_pending_review" });
    expect(variant((r) => (r.registry.state = "pending_second_approval"))).toMatchObject({
      reason: "terms_pending_review",
    });
    expect(variant((r) => (r.registry.classification = "EVALUATION_ONLY"))).toMatchObject({
      reason: "classification_forbids_serving",
    });
    expect(variant((r) => (r.card.licence!.redistribution = "unclear"))).toMatchObject({
      reason: "licence_not_permitting",
    });
    expect(variant((r) => (r.card.licence!.commercialUse = "prohibited"))).toMatchObject({
      reason: "licence_not_permitting",
    });
    expect(variant((r) => (r.registry.state = "revoked"))).toMatchObject({ reason: "card_revoked" });
    expect(variant((r) => (r.registry.state = "superseded"))).toMatchObject({ reason: "no_source_card" });
  });
});
