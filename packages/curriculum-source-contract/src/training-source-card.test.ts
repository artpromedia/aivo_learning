/**
 * TrainingSourceCard contract tests (CC-11). The synthetic fixture cards
 * live under ml/tests/fixtures/source-cards/ and are SHARED with the
 * Python restatement; expected.json is the parity anchor produced by THIS
 * implementation, and the Python suite must reproduce it.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SOURCE_CARD_CLASSIFICATIONS,
  SOURCE_CARD_CLASSIFICATIONS_DIGEST,
  SOURCE_CARD_ISSUE_CODES,
} from "./vocabulary.js";
import {
  canonicalCardPayload,
  canonicalEvidencePayload,
  cardIssues,
  decisionBlockers,
  derivedCardState,
  effectiveRights,
  hierarchyBlockers,
  suggestClassification,
  trainingInclusionBlockers,
  validateTrainingSourceCard,
  type SourceCardDecisionEvent,
  type TrainingSourceCard,
} from "./training-source-card.js";
import { SourceCardDecisionEventSchema, TrainingSourceCardSchema } from "./schema.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, "..", "..", "..", "ml", "tests", "fixtures", "source-cards");
const EXPECTED = JSON.parse(readFileSync(join(FIXTURES, "expected.json"), "utf8")) as {
  nowIso: string;
  cards: Record<string, { valid: boolean; suggestedClassification?: string; issues?: string[]; cardDigest?: string; evidenceDigest?: string; validationIssues?: string[] }>;
};
const NOW = EXPECTED.nowIso;
const sha = (s: string) => `sha256:${createHash("sha256").update(s).digest("hex")}`;

function fixture(name: string): TrainingSourceCard {
  return JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as TrainingSourceCard;
}

function signedEvent(
  card: TrainingSourceCard,
  overrides: Partial<SourceCardDecisionEvent> & { decidedBy: string; decidedByRole: string },
): SourceCardDecisionEvent {
  return {
    eventId: `evt-${overrides.decidedBy}-${Math.random().toString(36).slice(2, 8)}`,
    kind: "classify",
    sourceId: card.sourceId,
    version: card.version,
    cardDigest: sha(canonicalCardPayload(card)),
    classification: "TRAINING_CANDIDATE",
    decidedAtUtc: "2026-08-31T12:00:00Z",
    rationale: "Reviewed the verbatim OGL v3 snapshot and the Crown-copyright notice.",
    // Shape-valid signature block; verification happens where the keyring
    // lives (ml/source_cards.py + model-serving-svc), never in this package.
    signature: {
      alg: "hmac-sha256",
      keyVersion: 1,
      signer: overrides.decidedBy,
      signedAt: "2026-08-31T12:00:01Z",
      payloadSha256: `sha256:${"a".repeat(64)}`,
      signature: "b".repeat(64),
    },
    ...overrides,
  };
}

describe("closed vocabularies", () => {
  it("the classification vocabulary is exactly the six prompt values and pins its twin digest", () => {
    expect([...SOURCE_CARD_CLASSIFICATIONS]).toEqual([
      "TRAINING_CANDIDATE",
      "REFERENCE_OR_RAG_ONLY",
      "KT_POLICY_RESEARCH_CANDIDATE",
      "EVALUATION_ONLY",
      "HOLD_RIGHTS_UNCLEAR",
      "REJECTED",
    ]);
    expect(sha(JSON.stringify(SOURCE_CARD_CLASSIFICATIONS))).toBe(SOURCE_CARD_CLASSIFICATIONS_DIGEST);
  });

  it("every issue code the suggester can raise is in the closed vocabulary", () => {
    for (const name of Object.keys(EXPECTED.cards)) {
      const card = fixture(name);
      if (validateTrainingSourceCard(card).length > 0) continue;
      for (const code of cardIssues(card, NOW)) expect(SOURCE_CARD_ISSUE_CODES).toContain(code);
    }
  });

  it("every code in the closed vocabulary is EMITTED by cardIssues from single-card evidence (no dead codes)", () => {
    // A code nobody can derive from evidence is a code an extractor could
    // hand-write and a validator could never check. Hierarchy problems are
    // gate blockers, not issue codes.
    const emitted = new Set<string>();
    const base = fixture("gb-nc-2014-collection");
    const variants: Array<(c: TrainingSourceCard) => void> = [
      (c) => { c.retrievalEvidence.contentSha256 = "nothex"; },
      (c) => { c.retrievalEvidence.httpStatus = 404; },
      (c) => { c.licence.snapshot.sha256 = "nothex"; },
      (c) => { c.licence.identifier = "custom-terms"; },
      (c) => { c.licence.identifier = "rights-not-established"; },
      (c) => { c.licence.modelTraining = "prohibited"; },
      (c) => { c.licence.modelTraining = "unclear"; },
      (c) => { c.licence.commercialUse = "prohibited"; },
      (c) => { c.licence.commercialUse = "unclear"; },
      (c) => { c.licence.redistribution = "prohibited"; },
      (c) => { c.licence.redistribution = "unclear"; },
      (c) => { c.licence.noDerivatives = "applies"; },
      (c) => { c.licence.shareAlike = "applies"; },
      (c) => { c.licence.trademarkRestrictions = "applies"; },
      (c) => { c.licence.trademarkRestrictions = "unclear"; },
      (c) => { c.licence.attribution = "unclear"; },
      (c) => { c.licence.termsEffectiveFrom = "2099-01-01"; },
      (c) => { delete c.licence.termsEffectiveFrom; },
      (c) => { c.licence.termsEffectiveUntil = "2020-01-01"; },
      (c) => { c.licence.robotsOrApiTerms.status = "applies"; },
      (c) => { c.licence.robotsOrApiTerms.status = "unclear"; },
      (c) => { c.privacy.childData = "present"; },
      (c) => { c.privacy.childData = "possible"; },
      (c) => { c.privacy.personalData = "present"; },
      (c) => { c.privacy.personalData = "possible"; },
      (c) => { c.thirdPartyExclusions = [{ description: "x", status: "unresolved" }]; },
      (c) => { c.thirdPartyExclusions = [{ description: "x", status: "excluded" }]; },
    ];
    for (const mutate of variants) {
      const card = JSON.parse(JSON.stringify(base)) as TrainingSourceCard;
      mutate(card);
      for (const code of cardIssues(card, NOW)) emitted.add(code);
    }
    for (const code of SOURCE_CARD_ISSUE_CODES) expect(emitted, code).toContain(code);
    expect(SOURCE_CARD_ISSUE_CODES.some((c) => c.startsWith("hierarchy."))).toBe(false);
  });
});

describe("shared fixtures — parity anchor", () => {
  it("every fixture on disk is covered by expected.json", () => {
    const files = readdirSync(FIXTURES).filter((f) => f.endsWith(".json") && f !== "expected.json");
    expect(files.map((f) => f.replace(/\.json$/, "")).sort()).toEqual(Object.keys(EXPECTED.cards).sort());
  });

  for (const [name, exp] of Object.entries(EXPECTED.cards)) {
    it(`${name}: validator, suggestion, issues and digests match expected.json`, () => {
      const card = fixture(name);
      const issues = validateTrainingSourceCard(card);
      if (!exp.valid) {
        expect(issues).toEqual(exp.validationIssues);
        expect(TrainingSourceCardSchema.safeParse(card).success).toBe(false);
        return;
      }
      expect(issues).toEqual([]);
      expect(TrainingSourceCardSchema.safeParse(card).success).toBe(true);
      expect(suggestClassification(card, NOW)).toBe(exp.suggestedClassification);
      expect(cardIssues(card, NOW)).toEqual(exp.issues);
      expect(sha(canonicalCardPayload(card))).toBe(exp.cardDigest);
      expect(sha(canonicalEvidencePayload(card))).toBe(exp.evidenceDigest);
      // The recorded automation block must never overstate the evidence.
      expect(card.automation.suggestedClassification).toBe(exp.suggestedClassification);
    });
  }
});

describe("validation — precise, every problem at once", () => {
  it("missing evidence is reported by path (test_missing_evidence)", () => {
    const card = fixture("gb-nc-2014-collection");
    delete (card as Partial<TrainingSourceCard>).retrievalEvidence;
    expect(validateTrainingSourceCard(card)).toContain("retrievalEvidence:required");
    const noSnapshot = fixture("gb-nc-2014-collection");
    delete (noSnapshot.licence as Partial<TrainingSourceCard["licence"]>).snapshot;
    expect(validateTrainingSourceCard(noSnapshot)).toContain(
      "licence.snapshot:required (verbatim licence text digest + object ref)",
    );
  });

  it("an exclusion may name the descendant card it is about (sourceId), validated as a source id", () => {
    const card = fixture("gb-nc-2014-collection");
    card.thirdPartyExclusions = [
      { description: "Borrowed passage", scope: "section:Borrowed passage", licenceIdentifier: "custom-terms", status: "excluded", sourceId: "gb-nc-2014-collection:borrowed-passage" },
    ];
    expect(validateTrainingSourceCard(card).some((i) => i.startsWith("thirdPartyExclusions[0]"))).toBe(false);
    expect(TrainingSourceCardSchema.safeParse(card).success).toBe(true);
    card.thirdPartyExclusions[0].sourceId = "Not A Source Id";
    expect(validateTrainingSourceCard(card)).toContain("thirdPartyExclusions[0].sourceId:invalid-format");
    expect(TrainingSourceCardSchema.safeParse(card).success).toBe(false);
  });

  it("evidence refs are object-store references, never bytes or credentials", () => {
    const card = fixture("gb-nc-2014-collection");
    card.retrievalEvidence.evidenceObjectRef.uri = "data:text/html;base64,PGh0bWw+";
    expect(validateTrainingSourceCard(card).some((i) => i.startsWith("retrievalEvidence.evidenceObjectRef.uri:"))).toBe(true);
    card.retrievalEvidence.evidenceObjectRef.uri = "s3://user:secret@bucket/key";
    expect(validateTrainingSourceCard(card).some((i) => i.startsWith("retrievalEvidence.evidenceObjectRef.uri:"))).toBe(true);
    card.retrievalEvidence.evidenceObjectRef.uri = "https://bucket.example/key?token=abc";
    expect(validateTrainingSourceCard(card).some((i) => i.startsWith("retrievalEvidence.evidenceObjectRef.uri:"))).toBe(true);
  });

  it("an NC licence cannot be typed as permitting commercial model training (test_noncommercial)", () => {
    const card = fixture("oak-pre-2022-lesson");
    card.licence.modelTraining = "permitted";
    expect(validateTrainingSourceCard(card)).toContain(
      "licence:contradiction:CC-BY-NC-4.0-cannot-permit-commercial-use-or-model-training",
    );
  });

  it("an ND licence must carry noDerivatives=applies and cannot permit training (test_no_derivatives)", () => {
    const card = fixture("im-nd-edition");
    card.licence.noDerivatives = "does_not_apply";
    card.licence.modelTraining = "permitted";
    const issues = validateTrainingSourceCard(card);
    expect(issues).toContain("licence:contradiction:CC-BY-ND-4.0-requires-noDerivatives-applies");
    expect(issues).toContain("licence:contradiction:CC-BY-ND-4.0-cannot-permit-model-training");
  });

  it("automation may only raise closed issue codes and only suggest; unknown codes fail", () => {
    const card = fixture("gb-nc-2014-collection");
    card.automation.issues = ["licence.looks_fine_to_me" as never];
    expect(validateTrainingSourceCard(card)).toContain("automation.issues:unknown-code:licence.looks_fine_to_me");
  });

  it("the Zod schema and the issue-list validator agree on every fixture and on representative failures", () => {
    const card = fixture("gb-nc-2014-collection");
    (card as Record<string, unknown>).scrapedEverything = true;
    expect(TrainingSourceCardSchema.safeParse(card).success).toBe(false);
    const good = fixture("gb-nc-2014-collection");
    good.decisions = [signedEvent(good, { decidedBy: "u-legal-1", decidedByRole: "legal-compliance" })];
    expect(validateTrainingSourceCard(good)).toEqual([]);
    expect(TrainingSourceCardSchema.safeParse(good).success).toBe(true);
    expect(SourceCardDecisionEventSchema.safeParse(good.decisions[0]).success).toBe(true);
  });
});

describe("automation suggestion — closed, evidence-derived, never a grant", () => {
  it("ambiguous licence ⇒ HOLD_RIGHTS_UNCLEAR (test_ambiguous_licence)", () => {
    expect(suggestClassification(fixture("ccss-terms-ambiguous"), NOW)).toBe("HOLD_RIGHTS_UNCLEAR");
  });
  it("expired terms ⇒ never TRAINING_CANDIDATE (test_expired_terms)", () => {
    const card = fixture("expired-commercial-grant");
    expect(cardIssues(card, NOW)).toContain("terms.expired");
    expect(suggestClassification(card, NOW)).not.toBe("TRAINING_CANDIDATE");
    // Inside the window the SAME evidence is a candidate: dates are evaluated, not typed.
    expect(cardIssues(card, "2025-06-01T00:00:00Z")).not.toContain("terms.expired");
  });
  it("noncommercial and no-derivatives ⇒ REJECTED", () => {
    expect(suggestClassification(fixture("oak-pre-2022-lesson"), NOW)).toBe("REJECTED");
    expect(suggestClassification(fixture("im-nd-edition"), NOW)).toBe("REJECTED");
  });
  it("trademark-only restriction ⇒ HOLD, never training-eligible by automation (test_trademark_only)", () => {
    const card = fixture("ngss-trademark-only");
    expect(cardIssues(card, NOW)).toEqual(["licence.attribution_required", "licence.trademark_restricted"]);
    expect(suggestClassification(card, NOW)).toBe("HOLD_RIGHTS_UNCLEAR");
  });
  it("unresolved third-party material ⇒ HOLD (test_third_party_exclusions)", () => {
    expect(suggestClassification(fixture("third-party-unresolved"), NOW)).toBe("HOLD_RIGHTS_UNCLEAR");
    expect(suggestClassification(fixture("gb-nc-2014-maths-ks1"), NOW)).toBe("TRAINING_CANDIDATE");
  });
  it("automation never suggests the purpose-only classifications", () => {
    for (const name of Object.keys(EXPECTED.cards)) {
      const card = fixture(name);
      if (validateTrainingSourceCard(card).length > 0) continue;
      expect(["REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY", "KT_POLICY_RESEARCH_CANDIDATE"]).not.toContain(
        suggestClassification(card, NOW),
      );
    }
  });
});

describe("decisions — signed, attributable, two-person, narrowing only", () => {
  const collection = () => fixture("gb-nc-2014-collection");
  const digest = (c: TrainingSourceCard) => sha(canonicalCardPayload(c));

  it("a card with no decision is awaiting review and not eligible", () => {
    const d = derivedCardState(collection(), NOW);
    expect(d.state).toBe("awaiting_review");
    expect(d.trainingEligible).toBe(false);
  });

  it("one authorized approval is pending; two DISTINCT authorized approvals grant (test_two_approvals)", () => {
    const card = collection();
    card.decisions = [signedEvent(card, { decidedBy: "u-legal-1", decidedByRole: "legal-compliance" })];
    let d = derivedCardState(card, NOW, digest(card));
    expect(d.state).toBe("pending_second_approval");
    expect(d.trainingEligible).toBe(false);
    card.decisions.push(signedEvent(card, { decidedBy: "u-legal-1", decidedByRole: "legal-compliance", decidedAtUtc: "2026-08-31T13:00:00Z" }));
    d = derivedCardState(card, NOW, digest(card));
    expect(d.state).toBe("pending_second_approval"); // same person twice is one approval
    card.decisions.push(signedEvent(card, { decidedBy: "u-admin-2", decidedByRole: "platform-admin", decidedAtUtc: "2026-08-31T14:00:00Z" }));
    d = derivedCardState(card, NOW, digest(card));
    expect(d.state).toBe("decided");
    expect(d.trainingEligible).toBe(true);
    expect(d.approvers.sort()).toEqual(["u-admin-2", "u-legal-1"]);
  });

  it("an unauthorized role's approval never counts toward a training grant", () => {
    const card = collection();
    card.decisions = [
      signedEvent(card, { decidedBy: "u-auditor", decidedByRole: "auditor" }),
      signedEvent(card, { decidedBy: "u-reviewer", decidedByRole: "curriculum-reviewer", decidedAtUtc: "2026-08-31T13:00:00Z" }),
    ];
    expect(derivedCardState(card, NOW, digest(card)).trainingEligible).toBe(false);
    expect(
      decisionBlockers(card, { classification: "TRAINING_CANDIDATE", decidedBy: "u-auditor", decidedByRole: "auditor", cardDigestSeen: digest(card), nowIso: NOW }, digest(card)),
    ).toContain("role-not-authorized-for-training-grant:auditor");
  });

  it("self-approval is refused: the discoverer or importer cannot decide (test_self_approval_refused)", () => {
    const card = collection();
    const blockers = decisionBlockers(
      card,
      { classification: "TRAINING_CANDIDATE", decidedBy: card.automation.discoveredBy, decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW },
      digest(card),
    );
    expect(blockers).toContain("self-approval-refused:discoverer-or-importer-cannot-decide");
    const importer = decisionBlockers(
      card,
      { classification: "REJECTED", decidedBy: "u-importer", decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW, conflictedActors: ["u-importer"] },
      digest(card),
    );
    expect(importer).toContain("self-approval-refused:discoverer-or-importer-cannot-decide");
  });

  it("a decision binds to the digest the decider saw; changed terms or bytes make it stale (test_changed_terms)", () => {
    const card = collection();
    card.decisions = [
      signedEvent(card, { decidedBy: "u-legal-1", decidedByRole: "legal-compliance" }),
      signedEvent(card, { decidedBy: "u-admin-2", decidedByRole: "platform-admin", decidedAtUtc: "2026-08-31T14:00:00Z" }),
    ];
    expect(derivedCardState(card, NOW, digest(card)).trainingEligible).toBe(true);
    const before = sha(canonicalEvidencePayload(card));
    // New terms: the licence snapshot changed.
    card.licence.snapshot.sha256 = "f".repeat(64);
    expect(sha(canonicalEvidencePayload(card))).not.toBe(before);
    const after = derivedCardState(card, NOW, digest(card));
    expect(after.state).toBe("awaiting_review");
    expect(after.trainingEligible).toBe(false);
    expect(decisionBlockers(card, { classification: "TRAINING_CANDIDATE", decidedBy: "u-legal-3", decidedByRole: "legal-compliance", cardDigestSeen: before, nowIso: NOW }, digest(card))).toContain(
      "card-digest-seen-mismatch",
    );
  });

  it("an expired decision stops being effective (review expiry)", () => {
    const card = collection();
    card.decisions = [
      signedEvent(card, { decidedBy: "u-legal-1", decidedByRole: "legal-compliance", expiresAtUtc: "2026-08-31T23:59:59Z" }),
      signedEvent(card, { decidedBy: "u-admin-2", decidedByRole: "platform-admin", decidedAtUtc: "2026-08-31T14:00:00Z" }),
    ];
    expect(derivedCardState(card, "2026-08-31T15:00:00Z", digest(card)).trainingEligible).toBe(true);
    expect(derivedCardState(card, NOW, digest(card)).state).toBe("pending_second_approval");
  });

  it("a decision can only narrow: TRAINING_CANDIDATE is refused while the evidence is unclear or blocked", () => {
    for (const [name, code] of [
      ["ccss-terms-ambiguous", "decision-contradicts-evidence:licence.model_training_unclear"],
      ["oak-pre-2022-lesson", "decision-contradicts-evidence:licence.noncommercial"],
      ["im-nd-edition", "decision-contradicts-evidence:licence.no_derivatives"],
      ["expired-commercial-grant", "decision-contradicts-evidence:terms.expired"],
      ["ngss-trademark-only", "decision-contradicts-evidence:licence.trademark_restricted"],
      ["third-party-unresolved", "decision-contradicts-evidence:third_party.unresolved"],
    ] as const) {
      const card = fixture(name);
      const blockers = decisionBlockers(card, { classification: "TRAINING_CANDIDATE", decidedBy: "u-legal-1", decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW }, digest(card));
      expect(blockers, name).toContain(code);
      // Narrowing decisions on the same evidence are always allowed.
      expect(decisionBlockers(card, { classification: "REJECTED", decidedBy: "u-legal-1", decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW }, digest(card))).toEqual([]);
    }
  });

  it("a KT research grant may cover de-identified child data but not personal data", () => {
    const card = fixture("kt-research-dataset");
    expect(decisionBlockers(card, { classification: "KT_POLICY_RESEARCH_CANDIDATE", decidedBy: "u-legal-1", decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW }, digest(card))).toEqual([]);
    expect(decisionBlockers(card, { classification: "TRAINING_CANDIDATE", decidedBy: "u-legal-1", decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW }, digest(card))).toContain(
      "decision-contradicts-evidence:privacy.child_data_possible",
    );
    card.privacy.personalData = "present";
    expect(decisionBlockers(card, { classification: "KT_POLICY_RESEARCH_CANDIDATE", decidedBy: "u-legal-1", decidedByRole: "legal-compliance", cardDigestSeen: digest(card), nowIso: NOW }, digest(card))).toContain(
      "decision-contradicts-evidence:privacy.personal_data_present",
    );
  });
});

describe("hierarchy — narrowest wins; a wrapper never launders an item", () => {
  function decided(card: TrainingSourceCard, classification: SourceCardDecisionEvent["classification"] = "TRAINING_CANDIDATE") {
    card.decisions = [
      signedEvent(card, { decidedBy: "u-legal-1", decidedByRole: "legal-compliance", classification }),
      signedEvent(card, { decidedBy: "u-admin-2", decidedByRole: "platform-admin", classification, decidedAtUtc: "2026-08-31T14:00:00Z" }),
    ];
    return card;
  }

  it("a decided collection is eligible; its undecided document is not (no inheritance of eligibility)", () => {
    const collection = decided(fixture("gb-nc-2014-collection"));
    expect(trainingInclusionBlockers(collection, { nowIso: NOW })).toEqual([]);
    const doc = fixture("gb-nc-2014-maths-ks1");
    expect(trainingInclusionBlockers(doc, { nowIso: NOW, ancestors: [collection] })).toContain("self:no-decision");
  });

  it("an item's own restrictive licence wins over the OGL wrapper (test_conflicting_child_item_licence)", () => {
    const collection = decided(fixture("gb-nc-2014-collection"));
    const doc = decided(fixture("gb-nc-2014-maths-ks1"));
    const figure = fixture("gb-nc-2014-maths-ks1-figure");
    const eff = effectiveRights(figure, [doc, collection], NOW);
    expect(eff.modelTraining).toBe("prohibited");
    expect(eff.commercialUse).toBe("prohibited");
    expect(eff.noDerivatives).toBe("applies");
    expect(eff.chain).toEqual(["gb-dfe-nc-2014-maths-ks1-fig2", "gb-dfe-nc-2014-maths-ks1", "gb-dfe-nc-2014"]);
    const blockers = trainingInclusionBlockers(figure, { nowIso: NOW, ancestors: [doc, collection] });
    expect(blockers).toContain("self:licence.model_training_prohibited");
    expect(blockers).toContain("effective:model-training-prohibited");
    // Even a (wrong) TRAINING_CANDIDATE decision on the figure cannot pass: the evidence wins.
    const forced = decided(fixture("gb-nc-2014-maths-ks1-figure"));
    expect(trainingInclusionBlockers(forced, { nowIso: NOW, ancestors: [doc, collection] })).toContain("effective:model-training-prohibited");
  });

  it("an ancestor's restriction narrows every descendant (parent narrower)", () => {
    const collection = decided(fixture("gb-nc-2014-collection"));
    collection.licence.modelTraining = "unclear";
    const doc = decided(fixture("gb-nc-2014-maths-ks1"));
    expect(effectiveRights(doc, [collection], NOW).modelTraining).toBe("unclear");
    expect(trainingInclusionBlockers(doc, { nowIso: NOW, ancestors: [collection] })).toContain("effective:model-training-unclear");
  });

  it("collection-level permission cannot launder an ineligible item unless it is excluded by id (test_collection_laundering)", () => {
    const collection = decided(fixture("gb-nc-2014-collection"));
    const doc = decided(fixture("gb-nc-2014-maths-ks1"));
    const figure = fixture("gb-nc-2014-maths-ks1-figure");
    const blocked = trainingInclusionBlockers(collection, { nowIso: NOW, descendants: [doc, figure] });
    expect(blocked.some((b) => b.startsWith("descendant-ineligible-not-excluded:gb-dfe-nc-2014-maths-ks1-fig2:"))).toBe(true);
    const excluded = trainingInclusionBlockers(collection, {
      nowIso: NOW,
      descendants: [doc, figure],
      excludedSourceIds: ["gb-dfe-nc-2014-maths-ks1-fig2"],
    });
    expect(excluded).toEqual([]);
  });

  it("REFERENCE_OR_RAG_ONLY and EVALUATION_ONLY never pass the training gate; purposes are honoured", () => {
    for (const cls of ["REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY", "HOLD_RIGHTS_UNCLEAR", "REJECTED"] as const) {
      const card = decided(fixture("gb-nc-2014-collection"), cls);
      for (const purpose of ["generative_training", "kt_policy_research"] as const) {
        expect(trainingInclusionBlockers(card, { nowIso: NOW, purpose })).toContain(
          `self:classification-never-passes-training-gate:${cls}`,
        );
      }
    }
    const kt = decided(fixture("kt-research-dataset"), "KT_POLICY_RESEARCH_CANDIDATE");
    expect(trainingInclusionBlockers(kt, { nowIso: NOW, purpose: "generative_training" })).toContain(
      "self:classification-never-passes-training-gate:KT_POLICY_RESEARCH_CANDIDATE",
    );
    expect(trainingInclusionBlockers(kt, { nowIso: NOW, purpose: "kt_policy_research" })).toEqual([]);
  });

  it("revocation propagates: a revoked ancestor makes every descendant ineligible (test_revocation_propagation)", () => {
    const collection = decided(fixture("gb-nc-2014-collection"));
    const doc = decided(fixture("gb-nc-2014-maths-ks1"));
    expect(trainingInclusionBlockers(doc, { nowIso: NOW, ancestors: [collection] })).toEqual([]);
    collection.decisions.push(
      signedEvent(collection, { kind: "revoke", classification: undefined, decidedBy: "u-legal-1", decidedByRole: "legal-compliance", decidedAtUtc: "2026-09-01T00:00:00Z", rationale: "Rights holder withdrew permission." }),
    );
    expect(derivedCardState(collection, NOW).state).toBe("revoked");
    expect(effectiveRights(doc, [collection], NOW).revoked).toBe(true);
    expect(trainingInclusionBlockers(doc, { nowIso: NOW, ancestors: [collection] })).toContain("ancestor:gb-dfe-nc-2014:revoked");
  });

  it("a card naming a parent that is not supplied is blocked (hierarchy is mandatory)", () => {
    const doc = decided(fixture("gb-nc-2014-maths-ks1"));
    expect(trainingInclusionBlockers(doc, { nowIso: NOW })).toContain("hierarchy:parent-missing:gb-dfe-nc-2014");
  });

  it("a grant-like decision on a card whose parent is unresolved is refused; narrowing is not (hierarchy at decision time)", () => {
    const doc = fixture("gb-nc-2014-maths-ks1");
    const digest = sha(canonicalCardPayload(doc));
    const proposal = (classification: SourceCardDecisionEvent["classification"], ancestors?: TrainingSourceCard[]) => ({
      classification: classification as NonNullable<SourceCardDecisionEvent["classification"]>,
      decidedBy: "u-legal-1",
      decidedByRole: "legal-compliance",
      cardDigestSeen: digest,
      nowIso: NOW,
      ancestors,
    });
    // No ancestors supplied: the parent was never imported.
    expect(hierarchyBlockers(doc, [])).toEqual(["hierarchy:parent-missing:gb-dfe-nc-2014"]);
    expect(decisionBlockers(doc, proposal("TRAINING_CANDIDATE"), digest)).toContain("hierarchy:parent-missing:gb-dfe-nc-2014");
    expect(decisionBlockers(doc, proposal("KT_POLICY_RESEARCH_CANDIDATE"), digest)).toContain("hierarchy:parent-missing:gb-dfe-nc-2014");
    // A different source or a different edition of the parent does not resolve it.
    const other = fixture("ccss-terms-ambiguous");
    expect(hierarchyBlockers(doc, [other])).toEqual(["hierarchy:parent-missing:gb-dfe-nc-2014"]);
    const wrongEdition = fixture("gb-nc-2014-collection");
    wrongEdition.version = "2020-01-01";
    expect(hierarchyBlockers(doc, [wrongEdition])).toEqual(["hierarchy:parent-version-mismatch:gb-dfe-nc-2014@2014-09-01"]);
    expect(decisionBlockers(doc, proposal("TRAINING_CANDIDATE", [wrongEdition]), digest)).toContain(
      "hierarchy:parent-version-mismatch:gb-dfe-nc-2014@2014-09-01",
    );
    // The resolved parent (decided) lifts the hierarchy blocker.
    const parent = decided(fixture("gb-nc-2014-collection"));
    expect(hierarchyBlockers(doc, [parent])).toEqual([]);
    expect(decisionBlockers(doc, proposal("TRAINING_CANDIDATE", [parent]), digest)).toEqual([]);
    // Narrowing never needs the parent.
    for (const cls of ["REJECTED", "HOLD_RIGHTS_UNCLEAR", "REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY"] as const) {
      expect(decisionBlockers(doc, proposal(cls), digest)).toEqual([]);
    }
    // A root card has no hierarchy to resolve.
    expect(hierarchyBlockers(fixture("gb-nc-2014-collection"), [])).toEqual([]);
  });
});
