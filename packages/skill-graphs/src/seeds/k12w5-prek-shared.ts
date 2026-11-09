import type { FrameworkId, Skill, SkillGraph, Subject } from "../types.js";

/**
 * K12-5 PreK repair — shared authoring helper.
 *
 * Provenance: ai_drafted. Authored draft on 2026-11-08; promoted draft →
 * reviewed the same day at the project owner's direction ("pre-k is
 * approved"), the same posture the K12-2 graphs took on 2026-11-06. The
 * promotion flips the serving gate (`isServableGraph`) and records the
 * owner's approval in GRAPH_ATTESTATIONS (attestations.ts); it does not
 * claim an independent early-childhood specialist review — that remains
 * the specialist's own record to add, and the review sheet
 * (docs/curriculum/k12-5/sme-review-prek.md) stays the place to add it.
 *
 * Why a dedicated PreK layer: the 199 PreK universe entries had NO
 * catalogue skill referencing them (the universe/layer report counted
 * every one as a full gap), while the K-12-4 ledger counted PRE_K as
 * "covered" because K-2 packs resolve for it. These graphs give every PreK
 * entry its own canonical skill with `universeRefs`, a sub-domain, graph-
 * local prerequisites (or an explicit entry point) and evidence statements
 * written for OBSERVATION, not for a quiz.
 *
 * PreK evidence is recorded against the observation ladder below. A skill
 * is "demonstrated" only at `independent`; the other states are
 * instructional facts, not partial credit. "Not observed" (no opportunity,
 * no engagement, learner declined) is a distinct state from an incorrect
 * attempt and must never be scored as failure. No PreK evidence statement
 * carries a speed or endurance criterion, and every one admits pointing,
 * reaching, eye gaze, gesture, sign, AAC or object exchange as a valid
 * response form.
 */
export const PREK_OBSERVATION_LEVELS = [
  "independent",
  "prompted",
  "partner_assisted",
  "not_observed",
] as const;
export type PreKObservationLevel = (typeof PREK_OBSERVATION_LEVELS)[number];

export const PREK_OBSERVATION_LEVEL_DEFINITIONS: Readonly<Record<PreKObservationLevel, string>> = {
  independent:
    "The learner performs the observable behaviour after the ordinary presentation of the task, with no added gesture, model, verbal cue or physical help. Only this level counts as the skill demonstrated.",
  prompted:
    "The learner performs the behaviour after one additional cue named in the evidence statement (a point, a repeated word, a partial model). Recorded as instructional information; it never counts as demonstrated.",
  partner_assisted:
    "The learner completes the behaviour with hand-under-hand or other physical guidance, or a partner carries part of the action. Recorded for planning the next support fade.",
  not_observed:
    "No opportunity arose, the learner did not engage, or the learner declined. Distinct from an incorrect attempt; never scored and never interpreted as inability.",
};

/** Universe subject token (file name under data/k12-universe) → graph Subject and framework label. */
export const PREK_SUBJECT_MAP: Readonly<Record<string, { subject: Subject; framework: FrameworkId }>> = {
  math: { subject: "math", framework: "CCSS-Math" },
  reading: { subject: "ela", framework: "CCSS-ELA" },
  writing: { subject: "writing", framework: "CCSS-ELA" },
  science: { subject: "science", framework: "NGSS" },
  "social-studies": { subject: "social_studies", framework: "C3" },
  social: { subject: "sel", framework: "CASEL" },
  coding: { subject: "coding", framework: "CSTA" },
  speech: { subject: "speech", framework: "ASHA" },
  geography: { subject: "geography", framework: "NCGE" },
  music: { subject: "music", framework: "NCAS" },
  "physical-education": { subject: "pe_health", framework: "SHAPE" },
  "world-languages": { subject: "world_languages", framework: "ACTFL" },
  engineering: { subject: "stem_engineering", framework: "NGSS-Engineering" },
  "executive-function": { subject: "executive_function", framework: "CEC-LS" },
  life: { subject: "life_skills", framework: "CEC-LS" },
  art: { subject: "creative_arts", framework: "NCAS" },
};

/** Compact authoring record; `preKGraph` expands it into a `Skill`. */
export interface PreKSkillDraft {
  /** Slug after `aivo.<subject>.prek.` — by convention the universe entry's final segment. */
  slug: string;
  title: string;
  /** Learner/caregiver-facing "I can …" sentence, Aivo-written. */
  description: string;
  subDomain: string;
  /** Universe entry ids this skill covers (the PreK entry, exactly). */
  universeRefs: string[];
  /** Slugs of in-graph prerequisites. Empty only with `entryPoint: true`. */
  prerequisites?: string[];
  entryPoint?: boolean;
  /** 1–3 observable evidence statements naming the independent criterion and the permitted cue for `prompted`. */
  evidence: string[];
}

export function preKSkillId(universeSubject: string, slug: string): string {
  return `aivo.${universeSubject}.prek.${slug}`;
}

export function preKGraph(input: {
  universeSubject: string;
  title: string;
  skills: PreKSkillDraft[];
}): SkillGraph {
  const map = PREK_SUBJECT_MAP[input.universeSubject];
  if (!map) throw new Error(`k12w5-prek: unknown universe subject "${input.universeSubject}"`);
  const slugs = new Set(input.skills.map((s) => s.slug));
  const skills: Skill[] = input.skills.map((draft) => {
    const prerequisites = (draft.prerequisites ?? []).map((slug) => {
      if (!slugs.has(slug)) throw new Error(`k12w5-prek ${input.universeSubject}: prerequisite slug "${slug}" is not in this graph`);
      return preKSkillId(input.universeSubject, slug);
    });
    if (prerequisites.length === 0 && draft.entryPoint !== true) {
      throw new Error(`k12w5-prek ${input.universeSubject}: "${draft.slug}" has no prerequisites and is not marked entryPoint`);
    }
    if (draft.evidence.length === 0) throw new Error(`k12w5-prek ${input.universeSubject}: "${draft.slug}" has no evidence statements`);
    return {
      id: preKSkillId(input.universeSubject, draft.slug),
      title: draft.title,
      description: draft.description,
      subject: map.subject,
      gradeBand: "PRE_K",
      frameworkRefs: [],
      prerequisites,
      subDomain: draft.subDomain,
      universeRefs: [...draft.universeRefs].sort(),
      evidenceStatements: [...draft.evidence],
      ...(draft.entryPoint ? { entryPoint: true } : {}),
    };
  });
  return {
    id: `k12w5-prek-${input.universeSubject}`,
    title: input.title,
    version: "1.0.0",
    // Promoted draft → reviewed on 2026-11-08 at the project owner's
    // direction ("pre-k is approved"); see the file header and attestations.ts.
    status: "reviewed",
    source: `K12-5 PreK repair — authored against data/k12-universe/${input.universeSubject}.json PreK entries; ai_drafted, owner-approved 2026-11-08`,
    framework: map.framework,
    subject: map.subject,
    gradeBand: "PRE_K",
    skills,
  };
}
