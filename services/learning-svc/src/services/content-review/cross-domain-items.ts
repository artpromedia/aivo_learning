/**
 * Cross-domain review items for the qualified human review record
 * (`learning_content_reviews`, kinds added in migration 0389).
 *
 *   cross_domain_relation  — one typed relation from @aivo/pedagogy
 *                            CROSS_DOMAIN_RELATIONS. Required: a teacher of
 *                            the SOURCE subject, a teacher of the TARGET
 *                            subject and an access specialist. The digest
 *                            covers the relation's semantics and bridge copy
 *                            (never its code-level review flag), so an edit
 *                            returns it to pending review.
 *   cross_domain_no_bridge — a reviewer's explicit decision that a catalogue
 *                            skill has no valid cross-domain bridge in the
 *                            current relation catalogue. One item per skill,
 *                            resolved on demand (4,485 skills are never all
 *                            listed); its digest covers the skill and the
 *                            relations that currently name it, so a new
 *                            relation reopens the decision.
 */
import { CROSS_DOMAIN_RELATIONS, type CrossDomainRelation } from "@aivo/pedagogy";
import { stableDigest } from "../../lib/learning-experience.js";
import { getSkillCatalogue } from "../skill-catalogue.js";
import type { RequiredReviewGroup, ReviewableItem } from "./registry.js";

const SUBJECT_NAMES: Record<string, string> = {
  science: "science", math: "mathematics", reading: "reading", writing: "writing", art: "art",
  "social-studies": "social studies", geography: "geography", coding: "computer science", music: "music",
  engineering: "engineering", "physical-education": "physical education", "world-languages": "world languages",
  speech: "speech and language", social: "social-emotional learning", "executive-function": "executive function", life: "life skills",
};
const subjectName = (s: string) => SUBJECT_NAMES[s] ?? s;

const subjectTeacher = (id: string, subject: string): RequiredReviewGroup => ({
  id,
  subjectKey: subject,
  label: `Certified ${subjectName(subject)} teacher or curriculum specialist for the stated grade band`,
  anyOf: ["certified_teacher", "curriculum_specialist"],
  why: `Checks the ${subjectName(subject)} side of the relation is accurate and that nothing in it substitutes for ${subjectName(subject)} evidence.`,
});
const ACCESS: RequiredReviewGroup = {
  id: "access_specialist",
  label: "Special-education teacher or speech-language pathologist",
  anyOf: ["sped_specialist", "speech_language_pathologist"],
  why: "Checks the supports keep the target construct intact and work for AAC, read-aloud and non-speaking learners.",
};

export const RELATION_CHECKLIST = [
  "The relation is real for these two skills at this grade band (not a surface similarity).",
  "The relation kind is right: a strategy or access relation is never presented as a prerequisite.",
  "The permitted change and supports leave the TARGET construct intact (no quantity, relation, unit or mechanism removed or supplied).",
  "The target check is a fresh target-domain task scored by the target skill's own evidence statements.",
  "The forbidden inference is correct: no mastery, grade or prerequisite completion moves from the source subject.",
  "Bridge copy (if present) is short, accurate in both subjects, age-appropriate, and never names a difficulty or diagnosis. A relation with no bridge copy can be approved for its semantics but will not be served until copy is authored and reviewed.",
  "The try-it tool (if present) is in the target subject's own terms, its model answer is correct, and it neither reveals the target lesson's own items nor supplies what the target check asks the learner to do (e.g. the operation, the finished question, the supporting row).",
];
export const NO_BRIDGE_CHECKLIST = [
  "You looked for genuine prerequisite, representation, vocabulary, strategy, access and coordinated-goal links to other subjects for this skill.",
  "None of the relations currently naming this skill (listed) applies — or none exist — and no other valid bridge is known to you.",
  "This is a decision about the CURRENT relation catalogue; a new relation for this skill reopens it automatically.",
];

/** The reviewable payload of a relation (exactly what the digest covers). */
export function relationPayload(r: CrossDomainRelation) {
  return {
    id: r.id, version: r.version, kind: r.kind, source: r.source, target: r.target, rationale: r.rationale,
    provenance: r.provenance, applicability: r.applicability, permittedChange: r.permittedChange, supports: r.supports,
    targetCheck: r.targetCheck, forbiddenInference: r.forbiddenInference, creditPolicy: r.creditPolicy, blocking: r.blocking, bridge: r.bridge,
  };
}

let catalogueOverride: readonly CrossDomainRelation[] | null = null;
/**
 * Test seam: replace the UNREVIEWED base catalogue (the review record still
 * decides what is reviewed). Null restores the shipped catalogue.
 */
export function setRelationCatalogueForTests(relations: readonly CrossDomainRelation[] | null): void {
  catalogueOverride = relations;
}
/** The relation catalogue the review registry and the planner start from. */
export function baseRelationCatalogue(): readonly CrossDomainRelation[] {
  return catalogueOverride ?? CROSS_DOMAIN_RELATIONS;
}

function item(base: Omit<ReviewableItem, "digest">): ReviewableItem {
  return { ...base, digest: stableDigest(base.content) };
}

export function relationItems(relations: readonly CrossDomainRelation[] = baseRelationCatalogue()): ReviewableItem[] {
  return relations
    .filter((r) => r.review.status !== "retired")
    .map((r) =>
      item({
        kind: "cross_domain_relation",
        key: r.id,
        version: r.version,
        title: `${subjectName(r.source.subject)} → ${subjectName(r.target.subject)}: ${r.kind.replace(/_/g, " ")} (${r.source.skillId} → ${r.target.skillId})`,
        intendedUse:
          "When cross-domain support is enabled for a tenant, a REVIEWED relation may add a short bridge (or a construct-safe support) to the target lesson for a learner whose own source-subject evidence qualifies. It never credits, blocks or demotes; the target's fresh evidence decides whether it helped.",
        usedBy: "learning-svc lesson-shell prepare (cross-domain-support-plan/v1) — relation is servable only while this review matches",
        content: relationPayload(r),
        requiredGroups: [subjectTeacher("source_subject_teacher", r.source.subject), subjectTeacher("target_subject_teacher", r.target.subject), ACCESS],
        checklist: RELATION_CHECKLIST,
      }),
    );
}

/** The no-valid-bridge decision item for one catalogue skill, or null if the skill is unknown. */
export function noBridgeItem(skillId: string, relations: readonly CrossDomainRelation[] = baseRelationCatalogue()): ReviewableItem | null {
  const skill = getSkillCatalogue().get(skillId);
  if (!skill) return null;
  const naming = relations.filter((r) => r.source.skillId === skill.id || r.target.skillId === skill.id).map((r) => `${r.id}@${r.version}`).sort();
  return item({
    kind: "cross_domain_no_bridge",
    key: skill.id,
    version: 1,
    title: `No valid cross-domain bridge: ${skill.label} (${skill.id})`,
    intendedUse: "Records that a qualified reviewer found no valid cross-domain bridge for this skill in the current relation catalogue. Counts toward the full-topic cross-domain review ledger; changes nothing a learner sees.",
    usedBy: "GET /api/learning/cross-domain/coverage (no_valid_bridge)",
    content: { decision: "no_valid_bridge", skillId: skill.id, subject: skill.subject, gradeBand: skill.gradeBand, label: skill.label, relationsNamingSkill: naming },
    requiredGroups: [subjectTeacher("subject_teacher", skill.subject)],
    checklist: NO_BRIDGE_CHECKLIST,
  });
}
