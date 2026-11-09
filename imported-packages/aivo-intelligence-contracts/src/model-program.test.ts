import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AIVO_MODEL_FAMILY } from "./model-plane.js";
import {
  CAMPAIGN_TERMINAL_STATES,
  CARD_GATED_SOURCE_CLASSES,
  PLANNED_MODEL_FAMILY_MEMBERS,
  SOURCE_CARD_CLASSIFICATIONS,
  SOURCE_CARD_CLASSIFICATIONS_DIGEST,
  TRAINING_CAMPAIGN_STATES,
  TRAINING_CAMPAIGN_TRANSITIONS,
  TRAINING_CAMPAIGN_TRANSITIONS_DIGEST,
  TRAINING_SOURCE_CLASSES,
  isCampaignTransitionAllowed,
} from "./model-program.js";
import {
  trainingCampaignRecordSchema,
  trainingDatasetManifestRecordSchema,
  trainingSourceRecordSchema,
} from "./schema.js";

describe("planned family members", () => {
  it("every planned member is a family id, and reserved ids exist", () => {
    for (const member of PLANNED_MODEL_FAMILY_MEMBERS) {
      expect(AIVO_MODEL_FAMILY).toContain(member);
    }
    const reserved = AIVO_MODEL_FAMILY.filter(
      (m) => !(PLANNED_MODEL_FAMILY_MEMBERS as readonly string[]).includes(m),
    );
    // The reserved set is intentionally non-empty: a name is not a mandate.
    expect(reserved.length).toBeGreaterThan(0);
    expect(reserved).toContain("aivo-safety");
  });

  it("a reserved family id is rejected by the campaign record schema", () => {
    const record = {
      campaignId: "tc_1",
      campaignName: "educore-proof",
      familyMember: "aivo-safety",
      modelVersion: "0.1.0",
      track: "track-b",
      status: "draft",
      configDigest: `sha256:${"a".repeat(64)}`,
      evalSuiteVersion: "edu-eval/1.0.0",
      codeSha: "b".repeat(40),
    };
    expect(trainingCampaignRecordSchema.safeParse(record).success).toBe(false);
    expect(
      trainingCampaignRecordSchema.safeParse({ ...record, familyMember: "aivo-educore" }).success,
    ).toBe(true);
  });

  it("track-a requires a base model ref and track-b forbids it", () => {
    const base = {
      campaignId: "tc_1",
      campaignName: "educore-proof",
      familyMember: "aivo-educore",
      modelVersion: "0.1.0",
      status: "draft",
      configDigest: `sha256:${"a".repeat(64)}`,
      evalSuiteVersion: "edu-eval/1.0.0",
      codeSha: "b".repeat(40),
    };
    expect(
      trainingCampaignRecordSchema.safeParse({ ...base, track: "track-a" }).success,
    ).toBe(false);
    expect(
      trainingCampaignRecordSchema.safeParse({
        ...base,
        track: "track-b",
        baseModelRef: "hf:org/model@rev",
      }).success,
    ).toBe(false);
  });
});

describe("campaign state machine", () => {
  it("the transition map is total over the state vocabulary and closed", () => {
    expect(Object.keys(TRAINING_CAMPAIGN_TRANSITIONS).sort()).toEqual(
      [...TRAINING_CAMPAIGN_STATES].sort(),
    );
    for (const targets of Object.values(TRAINING_CAMPAIGN_TRANSITIONS)) {
      for (const target of targets) {
        expect(TRAINING_CAMPAIGN_STATES).toContain(target);
      }
    }
  });

  it("terminal states have no exits", () => {
    for (const state of CAMPAIGN_TERMINAL_STATES) {
      expect(TRAINING_CAMPAIGN_TRANSITIONS[state]).toEqual([]);
    }
  });

  it("no state may jump straight to a traffic stage", () => {
    expect(isCampaignTransitionAllowed("draft", "production")).toBe(false);
    expect(isCampaignTransitionAllowed("qualified", "canary")).toBe(false);
    expect(isCampaignTransitionAllowed("registered", "production")).toBe(false);
    // The only way in is the ladder.
    expect(isCampaignTransitionAllowed("staging", "canary")).toBe(true);
    expect(isCampaignTransitionAllowed("canary", "production")).toBe(true);
    // And the halt path demotes, never deletes.
    expect(isCampaignTransitionAllowed("canary", "staging")).toBe(true);
    expect(isCampaignTransitionAllowed("production", "canary")).toBe(true);
  });

  it("matches the pinned twin-literal digest (Python restates the same machine)", () => {
    const canonical: Record<string, string[]> = {};
    for (const [state, targets] of Object.entries(TRAINING_CAMPAIGN_TRANSITIONS)) {
      canonical[state] = [...targets].sort();
    }
    const body = JSON.stringify(
      Object.fromEntries(Object.entries(canonical).sort(([a], [b]) => (a < b ? -1 : 1))),
    );
    const digest = `sha256:${createHash("sha256").update(body).digest("hex")}`;
    expect(digest).toBe(TRAINING_CAMPAIGN_TRANSITIONS_DIGEST);
  });
});

describe("dataset manifest record", () => {
  it("requires a content-addressed digest and a known status", () => {
    const record = {
      manifestId: "dsm_1",
      datasetName: "educore-bootstrap",
      version: 1,
      manifestDigest: `sha256:${"c".repeat(64)}`,
      dataOrigin: "synthetic",
      status: "built",
      containsRevokedSource: false,
    };
    expect(trainingDatasetManifestRecordSchema.safeParse(record).success).toBe(true);
    expect(
      trainingDatasetManifestRecordSchema.safeParse({ ...record, manifestDigest: "sha256:short" })
        .success,
    ).toBe(false);
    expect(
      trainingDatasetManifestRecordSchema.safeParse({ ...record, status: "published" }).success,
    ).toBe(false);
  });
});

describe("training-source cards (CC-11) — TrainingSourceRecord linkage", () => {
  const base = {
    sourceKey: "oer:gb-dfe-nc-2014",
    sourceClass: "open_license",
    title: "National curriculum in England",
    rightsHolder: "Crown copyright",
    licenseIdentifier: "public-domain",
    licenseSnapshot: { licenseIdentifier: "OGL-UK-3.0" },
    tombstoned: false,
  };

  it("the closed classification vocabulary pins the same digest as the source contract and the Python twin", () => {
    expect([...SOURCE_CARD_CLASSIFICATIONS]).toEqual([
      "TRAINING_CANDIDATE",
      "REFERENCE_OR_RAG_ONLY",
      "KT_POLICY_RESEARCH_CANDIDATE",
      "EVALUATION_ONLY",
      "HOLD_RIGHTS_UNCLEAR",
      "REJECTED",
    ]);
    const digest = `sha256:${createHash("sha256").update(JSON.stringify(SOURCE_CARD_CLASSIFICATIONS)).digest("hex")}`;
    expect(digest).toBe(SOURCE_CARD_CLASSIFICATIONS_DIGEST);
  });

  it("card-gated classes are a subset of the source classes and exclude the internal ones", () => {
    for (const cls of CARD_GATED_SOURCE_CLASSES) expect(TRAINING_SOURCE_CLASSES).toContain(cls);
    for (const internal of ["repository_owned", "synthetic", "learner_interaction"]) {
      expect(CARD_GATED_SOURCE_CLASSES as readonly string[]).not.toContain(internal);
    }
  });

  it("an external-class record must name its card; an internal-class record need not", () => {
    expect(trainingSourceRecordSchema.safeParse(base).success).toBe(false);
    expect(
      trainingSourceRecordSchema.safeParse({ ...base, sourceCardId: "gb-dfe-nc-2014", sourceCardVersion: "2014-09-01" }).success,
    ).toBe(true);
    expect(
      trainingSourceRecordSchema.safeParse({ ...base, sourceClass: "repository_owned" }).success,
    ).toBe(true);
  });

  it("trainingEligible can only be claimed for a decided TRAINING_CANDIDATE card", () => {
    const linked = { ...base, sourceCardId: "gb-dfe-nc-2014", sourceCardVersion: "2014-09-01" };
    expect(trainingSourceRecordSchema.safeParse({ ...linked, trainingEligible: true }).success).toBe(false);
    expect(
      trainingSourceRecordSchema.safeParse({
        ...linked,
        trainingEligible: true,
        sourceCardState: "decided",
        sourceCardClassification: "REFERENCE_OR_RAG_ONLY",
      }).success,
    ).toBe(false);
    expect(
      trainingSourceRecordSchema.safeParse({
        ...linked,
        trainingEligible: true,
        sourceCardState: "decided",
        sourceCardClassification: "TRAINING_CANDIDATE",
        sourceCardDigest: `sha256:${"c".repeat(64)}`,
      }).success,
    ).toBe(true);
    expect(
      trainingSourceRecordSchema.safeParse({ ...linked, sourceCardClassification: "MAYBE" }).success,
    ).toBe(false);
  });
});
