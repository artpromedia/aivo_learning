/**
 * The shipped cross-domain relation catalogue (cross-domain-relation/v1).
 *
 * Contents are exactly the three source-ID-grounded proposals from the
 * 2026-11-09 teaching-first evidence package
 * (Scope_Evidence/proposed_cross_domain_bridges.csv, curriculum pin
 * 96894810), mapped onto canonical catalogue ids that exist in
 * `@aivo/skill-graphs` data/catalogue.generated.json. They stay
 * `proposed`: no reviewer has decided them and no bridge copy is authored,
 * so the planner never serves them (`relationIsServable`). Promoting one
 * requires a real review record and reviewed bridge copy — never an edit
 * that only flips the status.
 *
 * The catalogue's own `prerequisites` field has ZERO cross-subject edges
 * (audit: 5,748 edges, all intra-subject); none are invented here.
 */
import { CROSS_DOMAIN_RELATION_SCHEMA, type CrossDomainRelation } from "./relations.js";

const PIN = "96894810696f2a34e34b0f313d42f9a16fffb808";

const proposal = (r: Omit<CrossDomainRelation, "schema" | "version" | "creditPolicy" | "blocking" | "bridge" | "review">): CrossDomainRelation => ({
  schema: CROSS_DOMAIN_RELATION_SCHEMA,
  version: 1,
  creditPolicy: "none",
  blocking: false,
  bridge: null,
  review: { status: "proposed", reviewer: null, reviewBy: null },
  ...r,
});

export const CROSS_DOMAIN_RELATIONS: readonly CrossDomainRelation[] = [
  proposal({
    id: "XD-ELA-MATH-001",
    kind: "reasoning_strategy",
    source: { skillId: "ccss.ela.3.ri.1", subject: "reading" },
    target: { skillId: "ccss.math.3.oa.a.3", subject: "math" },
    rationale:
      "Reuse the learner's successful way of locating what a question asks: in a fresh equal-groups story, separate what quantity is requested from how it will be modeled, without suggesting the operation.",
    provenance: { origin: "evidence_package_proposal", reference: "PROPOSED-ELA-MATH-001", sourceCommit: PIN },
    applicability: {
      triggerEvidence:
        "Observed trouble interpreting task wording while a language-reduced check suggests relevant equal-group knowledge; target evidence insufficient.",
      sourceRequirement: { minIndependentCorrect: 2, maxAgeDays: 90 },
      exclusions: ["the target assessment measures reading the problem text itself"],
    },
    permittedChange:
      "Read aloud or AAC; highlight the question separately from the givens; restate what/how in learner-approved wording; keep every quantity and the unknown.",
    supports: ["read_aloud", "aac", "graphic_organizer"],
    targetCheck: {
      description: "A new equal-groups/array story within 100: a learner-directed model or equation with an unknown, operation choice scored separately, no answer-revealing hints.",
      scoring: "The math skill's own evidence statements; supported vs independent and language support recorded separately.",
    },
    forbiddenInference: "No math mastery, grade change or prerequisite completion from reading success; reading difficulty never blocks accessible math.",
  }),
  proposal({
    id: "XD-ELA-SCI-001",
    kind: "reasoning_strategy",
    source: { skillId: "ccss.ela.3.l.4a", subject: "reading" },
    target: { skillId: "aivo.science.3.frame-testable-question", subject: "science" },
    rationale:
      "Reuse the learner's demonstrated context-clue routine for the terms in a science question, and distinguish question grammar from scientific testability.",
    provenance: { origin: "evidence_package_proposal", reference: "PROPOSED-ELA-SCIENCE-001", sourceCommit: PIN },
    applicability: {
      triggerEvidence: "The learner misreads change/observe/question terms or task wording; no conclusion about scientific inquiry mastery.",
      sourceRequirement: { minIndependentCorrect: 2, maxAgeDays: 90 },
      exclusions: ["the finished testable question would be supplied by the support"],
    },
    permittedChange:
      "Context sentence, object/picture support, read aloud, learner-selected AAC wording, one-change/one-observation organizer; never supply the finished question.",
    supports: ["read_aloud", "visual_supports", "aac", "graphic_organizer"],
    targetCheck: {
      description: "A new wondering: name one changeable factor and one observable result, then judge another question's testability.",
      scoring: "The science skill's evidence statements; cue level and scientific vs linguistic error types kept distinct.",
    },
    forbiddenInference: "No inquiry mastery from vocabulary success; no lowered scientific demand because a learner uses nonverbal access.",
  }),
  proposal({
    id: "XD-ELA-SCI-002",
    kind: "reasoning_strategy",
    source: { skillId: "ccss.ela.3.ri.1", subject: "reading" },
    target: { skillId: "aivo.science.3.claim-because-evidence", subject: "science" },
    rationale:
      "Offer the familiar point-to-the-proof strategy in a science investigation record, making explicit that text support becomes observational/data support and a claim must fit the recorded observation.",
    provenance: { origin: "evidence_package_proposal", reference: "PROPOSED-ELA-SCIENCE-002", sourceCommit: PIN },
    applicability: {
      triggerEvidence: "Reliable locating of textual support plus an observed mismatch between a science claim and investigation data.",
      sourceRequirement: { minIndependentCorrect: 2, maxAgeDays: 90 },
      exclusions: ["the support would signal the correct observation row"],
    },
    permittedChange:
      "Accessible data table, tactile/pictorial record, highlight or AAC selection, optional because-frame; observations stay fixed.",
    supports: ["visual_supports", "aac", "graphic_organizer"],
    targetCheck: {
      description: "A different investigation: produce or direct a claim and identify the recorded observation that supports it, with a plausible mismatching observation present.",
      scoring: "The science skill's claim-and-data evidence; language scaffolding marked separately; uncued target evidence required for mastery.",
    },
    forbiddenInference: "No transfer of reading mastery; a score correlation is not proof the strategy generalized.",
  }),
];
