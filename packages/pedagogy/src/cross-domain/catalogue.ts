/**
 * The shipped cross-domain relation catalogue (cross-domain-relation/v1).
 *
 * Contents are exactly the three source-ID-grounded proposals from the
 * 2026-11-09 teaching-first evidence package
 * (Scope_Evidence/proposed_cross_domain_bridges.csv, curriculum pin
 * 96894810), mapped onto canonical catalogue ids that exist in
 * `@aivo/skill-graphs` data/catalogue.generated.json.
 *
 * Version 2 (2026-11-09) adds DRAFT learner-facing bridge copy and a
 * subject-specific try-it tool to each, applies the amendments from the AI
 * pre-review (docs/learning-experience/cross-domain-relation-pre-review.md):
 * trigger wording that says what the runtime actually checks, and
 * XD-ELA-SCI-001 re-scoped from a reasoning strategy to a vocabulary
 * relation. The pre-review is NOT a review: every relation stays
 * `proposed`, so the planner never serves them (`relationIsServable`).
 * Promoting one requires the qualified human reviews recorded through the
 * content-review queue against THIS version's digest (bridge copy and tool
 * included) — never an edit that only flips the status.
 *
 * The catalogue's own `prerequisites` field has ZERO cross-subject edges
 * (audit: 5,748 edges, all intra-subject); none are invented here.
 */
import { CROSS_DOMAIN_RELATION_SCHEMA, type CrossDomainRelation } from "./relations.js";

const PIN = "96894810696f2a34e34b0f313d42f9a16fffb808";

/**
 * What the v1 runtime checks before offering ANY of these bridges (the
 * planner, not the prose): cross-domain support permitted for the learner
 * (consent, no decline), fresh non-conflicting source evidence meeting
 * `sourceRequirement`, and every support passing the target-construct check.
 * The intended trigger beyond that is stated for the reviewer and is NOT
 * machine-checked — a bridge is a short unscored teach step, so a learner
 * who did not need it sees one extra model, never a changed target task.
 */
const RUNTIME_GATE = "Runtime gate (checked): permitted, fresh non-conflicting source evidence, supports pass the target-construct check.";

const proposal = (r: Omit<CrossDomainRelation, "schema" | "version" | "creditPolicy" | "blocking" | "review">): CrossDomainRelation => ({
  schema: CROSS_DOMAIN_RELATION_SCHEMA,
  version: 2,
  creditPolicy: "none",
  blocking: false,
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
      triggerEvidence: `${RUNTIME_GATE} Intended, not machine-checked: observed trouble interpreting task wording while a language-reduced check suggests relevant equal-group knowledge.`,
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
    bridge: {
      title: "Find what the question asks",
      learnerCue: "In reading, you find the exact words that answer a question. In a math story, first find the exact words that say what we need to find.",
      modelChunks: [
        "In reading, you point to the sentence that answers the question.",
        "In a math story, point to the sentence that asks the question. It tells what we need to find.",
        "Then find what the story tells us. Some sentences are not needed.",
        "Knowing what is asked comes first. You choose how to solve it after that.",
      ],
      tool: {
        kind: "given_unknown_sorter",
        instruction: "Sort each sentence: something we know, what we are asked, or not needed.",
        statements: [
          { text: "Maya has 4 flower pots.", role: "given" },
          { text: "The pots are painted blue.", role: "extra" },
          { text: "She plants 6 seeds in each pot.", role: "given" },
          { text: "How many seeds does Maya plant?", role: "asked" },
        ],
        explanation:
          "The question sentence tells what we need to find: how many seeds Maya plants. The number of pots and the seeds in each pot are what we know. The color of the pots does not change the answer. Deciding how to solve it is your next step.",
      },
    },
  }),
  proposal({
    id: "XD-ELA-SCI-001",
    kind: "vocabulary_relation",
    source: { skillId: "ccss.ela.3.l.4a", subject: "reading" },
    target: { skillId: "aivo.science.3.frame-testable-question", subject: "science" },
    rationale:
      "In a science test, \"change\" names the one thing deliberately made different and \"observe\"/\"check\" names the result that is seen or measured. Reuse the learner's demonstrated context-clue routine to find those science meanings from the sentence, kept distinct from scientific testability, which the target lesson still teaches and checks.",
    provenance: { origin: "evidence_package_proposal", reference: "PROPOSED-ELA-SCIENCE-001", sourceCommit: PIN },
    applicability: {
      triggerEvidence: `${RUNTIME_GATE} Intended, not machine-checked: the learner misreads change/observe/question terms or task wording; no conclusion about scientific inquiry mastery.`,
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
    bridge: {
      title: "What \"change\" means in a science test",
      learnerCue: "In reading, the sentences around a word help you find what it means. In science, they show what \"change\" and \"observe\" mean in a test.",
      modelChunks: [
        "In reading, a clue in the sentence tells you which meaning a word has.",
        "In a science test, \"change\" means the one thing we make different on purpose.",
        "\"Observe\" or \"check\" means the result we see, count or measure.",
        "Look for the sentence that tells what was made different. That is the clue.",
      ],
      tool: {
        kind: "evidence_highlighter",
        instruction: "Tap the sentence that shows what the class changes.",
        claim: "In this test, the class changes how much air is in the ball.",
        sentences: [
          "Kai's class drops two balls from the same height.",
          "One ball is pumped full of air, and the other is only half full.",
          "They measure how high each ball bounces.",
          "Kai's favorite ball is red.",
        ],
        supportingIndexes: [1],
        explanation:
          "The second sentence is the clue: it tells what the class made different on purpose, the air in the ball. The third sentence tells what they observe: how high each ball bounces. The height they drop from stays the same. Using the sentence around a word to find its meaning is the clue routine you use in reading.",
      },
    },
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
      triggerEvidence: `${RUNTIME_GATE} Intended, not machine-checked: an observed mismatch between a science claim and investigation data.`,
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
    bridge: {
      title: "Point to the proof in the data",
      learnerCue: "In reading, you point to the sentence that proves an answer. In science, you point to the recorded observation that proves a claim.",
      modelChunks: [
        "In reading, the proof is a sentence in the text.",
        "In science, the proof is what we observed and wrote down.",
        "A claim is supported only when a recorded observation matches it.",
        "Some rows in a table do not back the claim. Check each row.",
      ],
      tool: {
        kind: "observation_table",
        instruction: "Choose the recorded row that backs the claim.",
        claim: "The ice cube on the metal plate melted the fastest.",
        columns: ["Plate the ice cube sat on", "Minutes until fully melted"],
        rows: [
          ["Plastic", "15"],
          ["Metal", "8"],
          ["Wood", "17"],
        ],
        supportingRowIndex: 1,
        explanation:
          "The metal row is the proof: 8 minutes is the shortest melting time in the table, so it is the observation that backs the claim. The plastic and wood rows show slower melting; they are what the metal row is compared with, not the proof itself. In reading the proof is a sentence; here it is a recorded observation.",
      },
    },
  }),
];
