/**
 * Concept intake (Child-Profile Adaptive Teaching pack, Oct 2026 — prompt
 * B3, common brief rule 3).
 *
 * "Any concept" is an extensible intake system with HONEST coverage
 * boundaries, not a promise that every phrase maps to reviewed content.
 * A free-text request (or a selected objective / extracted homework topic)
 * resolves against a versioned registry of concept mappings to exactly one
 * of:
 *
 *   resolved   — one concept sense fits (the tutor's domain may narrow it);
 *   ambiguous  — several senses fit ("cells": living cells vs. battery
 *                cells vs. spreadsheet cells): the minimum useful
 *                clarification is returned, and NO durable target change
 *                happens until the learner/adult picks one;
 *   unresolved — nothing in the registry fits: a reviewable coverage task
 *                is described for the caller to persist, and no standard,
 *                prerequisite graph or assessment is fabricated;
 *   invalid    — empty / oversized input.
 *
 * The text is untrusted task content: it is normalized and matched, never
 * interpreted as an instruction. Pure and deterministic.
 */

export const CONCEPT_INTAKE_VERSION = "concept-intake/1" as const;

/** Max characters of request text considered (longer text is refused). */
export const CONCEPT_REQUEST_MAX_CHARS = 200;

export type ConceptReviewStatus = "draft_pending_review" | "reviewed";

export interface ConceptObjectiveRef {
  framework: string;
  code: string;
  gradeBand: string;
  /**
   * `illustrative` — a reference consistent with the concept, NOT an
   * assertion about the child's school curriculum (e.g. NGSS MS-LS1-2);
   * `bound` — the objective an authorized curriculum actually assigns.
   */
  applicability: "illustrative" | "bound";
}

export interface ConceptMapping {
  conceptId: string;
  version: string;
  /** Learner-safe label ("Plant and animal cells"). */
  label: string;
  /** Canonical subject key (@aivo/scoring), e.g. "science", "coding". */
  subjectKey: string;
  /** Phrases that identify THIS sense on their own (lowercase). */
  aliases: readonly string[];
  /** Words that are shared with other senses; only resolve together with a qualifier. */
  ambiguousStems?: readonly string[];
  /** Words that, alongside an ambiguous stem, select this sense. */
  qualifiers?: readonly string[];
  /** Short question line for this sense in a clarification ("Cells in plants and animals"). */
  clarificationLabel: string;
  objectiveRefs: readonly ConceptObjectiveRef[];
  /** Skill-graph node ids this concept teaches through, when mapped. */
  skillIds: readonly string[];
  /** Reviewed content bundle id, when one exists. */
  contentBundleId: string | null;
  reviewStatus: ConceptReviewStatus;
}

export interface ConceptRegistry {
  version: string;
  concepts: readonly ConceptMapping[];
}

export interface ConceptRequestInput {
  text: string;
  /** Canonical subject key of the tutor the request arrived through, when any. */
  tutorSubjectKey?: string | null;
  registry: ConceptRegistry;
}

export interface ConceptSenseOption {
  conceptId: string;
  label: string;
  subjectKey: string;
  clarificationLabel: string;
}

export interface ConceptCoverageTask {
  kind: "concept_coverage_request";
  intakeVersion: typeof CONCEPT_INTAKE_VERSION;
  registryVersion: string;
  /** The normalized request — learner text is never echoed verbatim to logs by this module. */
  normalizedText: string;
  tutorSubjectKey: string | null;
  reason: "no_mapping" | "outside_tutor_domain";
}

export type ConceptResolution =
  | {
      status: "resolved";
      intakeVersion: typeof CONCEPT_INTAKE_VERSION;
      registryVersion: string;
      concept: ConceptMapping;
      matchedPhrase: string;
      /** True when the tutor domain removed the ambiguity. */
      narrowedByTutorDomain: boolean;
    }
  | {
      status: "ambiguous";
      intakeVersion: typeof CONCEPT_INTAKE_VERSION;
      registryVersion: string;
      question: string;
      options: ConceptSenseOption[];
      matchedPhrase: string;
    }
  | {
      status: "unresolved";
      intakeVersion: typeof CONCEPT_INTAKE_VERSION;
      registryVersion: string;
      coverageTask: ConceptCoverageTask;
      /** Senses that matched but belong to another tutor's domain. */
      otherDomainOptions: ConceptSenseOption[];
    }
  | {
      status: "invalid";
      intakeVersion: typeof CONCEPT_INTAKE_VERSION;
      registryVersion: string;
      reason: "empty" | "too_long";
    };

/** Lowercase, strip punctuation, collapse whitespace, light plural folding. */
export function normalizeConceptText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s'-]/g, " ")
    .replace(/['-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  const p = normalizeConceptText(phrase);
  if (!p) return false;
  return ` ${haystack} `.includes(` ${p} `);
}

function option(c: ConceptMapping): ConceptSenseOption {
  return { conceptId: c.conceptId, label: c.label, subjectKey: c.subjectKey, clarificationLabel: c.clarificationLabel };
}

export function resolveConceptRequest(input: ConceptRequestInput): ConceptResolution {
  const base = { intakeVersion: CONCEPT_INTAKE_VERSION, registryVersion: input.registry.version } as const;
  if (input.text.length > CONCEPT_REQUEST_MAX_CHARS) return { ...base, status: "invalid", reason: "too_long" };
  const text = normalizeConceptText(input.text);
  if (!text) return { ...base, status: "invalid", reason: "empty" };
  const domain = input.tutorSubjectKey ?? null;

  // 1. Unambiguous aliases (longest phrase wins: "plant and animal cells"
  //    beats "cells"). A qualifier next to a shared stem counts as an alias.
  type Hit = { concept: ConceptMapping; phrase: string };
  const direct: Hit[] = [];
  const stemHits: Hit[] = [];
  for (const c of input.registry.concepts) {
    const alias = [...c.aliases].sort((a, b) => b.length - a.length).find((a) => containsPhrase(text, a));
    if (alias) {
      direct.push({ concept: c, phrase: alias });
      continue;
    }
    const stem = (c.ambiguousStems ?? []).find((s) => containsPhrase(text, s));
    if (!stem) continue;
    const qualifier = (c.qualifiers ?? []).find((q) => containsPhrase(text, q));
    if (qualifier) direct.push({ concept: c, phrase: `${qualifier} … ${stem}` });
    else stemHits.push({ concept: c, phrase: stem });
  }

  const pickDirect = (hits: Hit[]): Hit[] => {
    const longest = Math.max(...hits.map((h) => h.phrase.length));
    return hits.filter((h) => h.phrase.length === longest);
  };

  if (direct.length > 0) {
    const inDomain = domain ? direct.filter((h) => h.concept.subjectKey === domain) : direct;
    const pool = inDomain.length > 0 ? inDomain : direct;
    const best = pickDirect(pool);
    if (best.length === 1 && (inDomain.length > 0 || !domain)) {
      return {
        ...base,
        status: "resolved",
        concept: best[0]!.concept,
        matchedPhrase: best[0]!.phrase,
        narrowedByTutorDomain: domain !== null && direct.length > inDomain.length,
      };
    }
    if (inDomain.length === 0 && domain) {
      return unresolved("outside_tutor_domain", direct.map((h) => option(h.concept)));
    }
    return ambiguous(best);
  }

  if (stemHits.length > 0) {
    // A bare shared stem ("cells"). The tutor domain may leave one sense.
    const inDomain = domain ? stemHits.filter((h) => h.concept.subjectKey === domain) : stemHits;
    if (inDomain.length === 1) {
      return {
        ...base,
        status: "resolved",
        concept: inDomain[0]!.concept,
        matchedPhrase: inDomain[0]!.phrase,
        narrowedByTutorDomain: stemHits.length > 1,
      };
    }
    if (inDomain.length === 0) return unresolved("outside_tutor_domain", stemHits.map((h) => option(h.concept)));
    return ambiguous(inDomain);
  }

  return unresolved("no_mapping", []);

  function ambiguous(hits: Hit[]): ConceptResolution {
    const options = hits
      .map((h) => option(h.concept))
      .sort((a, b) => a.conceptId.localeCompare(b.conceptId))
      .slice(0, 4);
    return {
      ...base,
      status: "ambiguous",
      question: "Which one do you mean?",
      options,
      matchedPhrase: hits[0]!.phrase,
    };
  }

  function unresolved(reason: ConceptCoverageTask["reason"], otherDomainOptions: ConceptSenseOption[]): ConceptResolution {
    return {
      ...base,
      status: "unresolved",
      coverageTask: {
        kind: "concept_coverage_request",
        intakeVersion: CONCEPT_INTAKE_VERSION,
        registryVersion: input.registry.version,
        normalizedText: text,
        tutorSubjectKey: domain,
        reason,
      },
      otherDomainOptions,
    };
  }
}
