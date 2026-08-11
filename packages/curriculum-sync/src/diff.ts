/**
 * Semantic diff between two normalized canonical drafts (previous → next).
 *
 * The diff DOCUMENT carries every individual change with before/after
 * detail (immutable, content-addressed in object storage); the COUNTS
 * summarize it for the review queue and the diff row. Objectives are
 * matched on their stable upstream identifiers — never on position — so a
 * re-ordered publication with identical statements diffs as unchanged.
 */
import type {
  CanonicalCurriculumDraft,
  CanonicalObjectiveDraft,
  CanonicalSubjectDraft,
} from "./types.js";

export interface ObjectiveChange {
  upstreamId: string;
  officialCode?: string;
  subject: string;
  /** Which facets changed for a `changed` entry. */
  facets?: Array<
    | "official_text"
    | "grade_mapping"
    | "subject_mapping"
    | "prerequisites"
    | "requirement"
    | "standard_codes"
  >;
  before?: Partial<CanonicalObjectiveDraft> & { subject?: string };
  after?: Partial<CanonicalObjectiveDraft> & { subject?: string };
}

export interface SemanticDiffDocument {
  diffVersion: 1;
  sourceId: string;
  previous: {
    upstreamVersion?: string;
    parserVersion: string;
    normalizerVersion: string;
    retrievedAt: string;
  } | null;
  candidate: {
    upstreamVersion?: string;
    parserVersion: string;
    normalizerVersion: string;
    retrievedAt: string;
  };
  standardsAdded: ObjectiveChange[];
  standardsRemoved: ObjectiveChange[];
  statementsChanged: ObjectiveChange[];
  gradeMappingsChanged: ObjectiveChange[];
  subjectMappingsChanged: ObjectiveChange[];
  prerequisitesChanged: ObjectiveChange[];
  coursesAdded: string[];
  coursesRemoved: string[];
  unitsAdded: Array<{ subject: string; unitKey: string; title: string }>;
  unitsRemoved: Array<{ subject: string; unitKey: string; title: string }>;
  effectiveDatesChanged: Array<{
    subject: string;
    before: { effectiveFrom?: string; effectiveTo?: string };
    after: { effectiveFrom?: string; effectiveTo?: string };
  }>;
  licenseChanged: boolean;
  attributionChanged: boolean;
  licenseBefore?: CanonicalCurriculumDraft["license"];
  licenseAfter: CanonicalCurriculumDraft["license"];
  /** content | parser_only | normalization_only */
  changeOrigin: "content" | "parser_only" | "normalization_only";
}

/** Aggregate counts persisted on curriculum_source_diffs.change_counts. */
export interface SemanticDiffCounts {
  standardsAdded: number;
  standardsRemoved: number;
  statementsChanged: number;
  gradeMappingsChanged: number;
  subjectMappingsChanged: number;
  prerequisitesChanged: number;
  coursesAdded: number;
  coursesRemoved: number;
  unitsAdded: number;
  unitsRemoved: number;
  objectivesAdded: number;
  objectivesRemoved: number;
  objectivesChanged: number;
  effectiveDatesChanged: number;
  licenseChanged: number;
  attributionChanged: number;
}

interface IndexedObjective {
  objective: CanonicalObjectiveDraft;
  subject: string;
  unitKey: string;
}

function indexObjectives(draft: CanonicalCurriculumDraft): Map<string, IndexedObjective> {
  const out = new Map<string, IndexedObjective>();
  for (const s of draft.subjects) {
    for (const u of s.units) {
      for (const o of u.objectives) {
        out.set(o.upstreamId, { objective: o, subject: s.subject, unitKey: u.unitKey });
      }
    }
  }
  return out;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sb = new Set(b);
  return a.every((x) => sb.has(x));
}

function unitIndex(draft: CanonicalCurriculumDraft): Map<string, { subject: string; title: string }> {
  const out = new Map<string, { subject: string; title: string }>();
  for (const s of draft.subjects) {
    for (const u of s.units) out.set(`${s.subject}/${u.unitKey}`, { subject: s.subject, title: u.title });
  }
  return out;
}

function subjectByName(
  draft: CanonicalCurriculumDraft,
): Map<string, CanonicalSubjectDraft> {
  return new Map(draft.subjects.map((s) => [s.subject, s]));
}

export interface ComputeDiffOptions {
  /**
   * What drove this run. When the raw artifact content is identical to the
   * previous sync's, a re-run under a new parser/normalizer version is a
   * parser_only / normalization_only diff — reviewers see that no authority
   * content moved.
   */
  changeOrigin?: SemanticDiffDocument["changeOrigin"];
}

export function computeSemanticDiff(
  previous: CanonicalCurriculumDraft | null,
  candidate: CanonicalCurriculumDraft,
  opts: ComputeDiffOptions = {},
): { document: SemanticDiffDocument; counts: SemanticDiffCounts } {
  const prevIdx = previous ? indexObjectives(previous) : new Map<string, IndexedObjective>();
  const nextIdx = indexObjectives(candidate);

  const doc: SemanticDiffDocument = {
    diffVersion: 1,
    sourceId: candidate.sourceId,
    previous: previous
      ? {
          upstreamVersion: previous.upstreamVersion,
          parserVersion: previous.parserVersion,
          normalizerVersion: previous.normalizerVersion,
          retrievedAt: previous.retrievedAt,
        }
      : null,
    candidate: {
      upstreamVersion: candidate.upstreamVersion,
      parserVersion: candidate.parserVersion,
      normalizerVersion: candidate.normalizerVersion,
      retrievedAt: candidate.retrievedAt,
    },
    standardsAdded: [],
    standardsRemoved: [],
    statementsChanged: [],
    gradeMappingsChanged: [],
    subjectMappingsChanged: [],
    prerequisitesChanged: [],
    coursesAdded: [],
    coursesRemoved: [],
    unitsAdded: [],
    unitsRemoved: [],
    effectiveDatesChanged: [],
    licenseChanged: false,
    attributionChanged: false,
    licenseAfter: candidate.license,
    changeOrigin: opts.changeOrigin ?? "content",
  };

  // --- Objectives / standards ----------------------------------------------
  let objectivesAdded = 0;
  let objectivesRemoved = 0;
  const changedIds = new Set<string>();

  for (const [id, next] of nextIdx) {
    const prev = prevIdx.get(id);
    if (prev === undefined) {
      objectivesAdded += 1;
      doc.standardsAdded.push({
        upstreamId: id,
        officialCode: next.objective.officialCode,
        subject: next.subject,
        after: { officialText: next.objective.officialText, subject: next.subject },
      });
      continue;
    }

    const facets: NonNullable<ObjectiveChange["facets"]> = [];
    if (prev.objective.officialText !== next.objective.officialText) facets.push("official_text");
    if (
      !sameSet(prev.objective.nativeGradeBands, next.objective.nativeGradeBands) ||
      !sameSet(prev.objective.normalizedGradeBands, next.objective.normalizedGradeBands)
    ) {
      facets.push("grade_mapping");
    }
    if (prev.subject !== next.subject) facets.push("subject_mapping");
    if (!sameSet(prev.objective.prerequisiteKeys, next.objective.prerequisiteKeys)) {
      facets.push("prerequisites");
    }
    if (prev.objective.requirement !== next.objective.requirement) facets.push("requirement");
    if (!sameSet(prev.objective.standardCodes, next.objective.standardCodes)) {
      facets.push("standard_codes");
    }
    if (facets.length === 0) continue;

    changedIds.add(id);
    const change: ObjectiveChange = {
      upstreamId: id,
      officialCode: next.objective.officialCode,
      subject: next.subject,
      facets,
      before: {
        officialText: prev.objective.officialText,
        nativeGradeBands: prev.objective.nativeGradeBands,
        normalizedGradeBands: prev.objective.normalizedGradeBands,
        prerequisiteKeys: prev.objective.prerequisiteKeys,
        requirement: prev.objective.requirement,
        standardCodes: prev.objective.standardCodes,
        subject: prev.subject,
      },
      after: {
        officialText: next.objective.officialText,
        nativeGradeBands: next.objective.nativeGradeBands,
        normalizedGradeBands: next.objective.normalizedGradeBands,
        prerequisiteKeys: next.objective.prerequisiteKeys,
        requirement: next.objective.requirement,
        standardCodes: next.objective.standardCodes,
        subject: next.subject,
      },
    };
    if (facets.includes("official_text")) doc.statementsChanged.push(change);
    if (facets.includes("grade_mapping")) doc.gradeMappingsChanged.push(change);
    if (facets.includes("subject_mapping")) doc.subjectMappingsChanged.push(change);
    if (facets.includes("prerequisites")) doc.prerequisitesChanged.push(change);
  }

  for (const [id, prev] of prevIdx) {
    if (nextIdx.has(id)) continue;
    objectivesRemoved += 1;
    doc.standardsRemoved.push({
      upstreamId: id,
      officialCode: prev.objective.officialCode,
      subject: prev.subject,
      before: { officialText: prev.objective.officialText, subject: prev.subject },
    });
  }

  // --- Courses (subject drafts) + units ------------------------------------
  const prevSubjects = previous ? subjectByName(previous) : new Map<string, CanonicalSubjectDraft>();
  const nextSubjects = subjectByName(candidate);
  for (const name of nextSubjects.keys()) {
    if (!prevSubjects.has(name)) doc.coursesAdded.push(name);
  }
  for (const name of prevSubjects.keys()) {
    if (!nextSubjects.has(name)) doc.coursesRemoved.push(name);
  }

  const prevUnits = previous ? unitIndex(previous) : new Map<string, { subject: string; title: string }>();
  const nextUnits = unitIndex(candidate);
  for (const [key, u] of nextUnits) {
    if (!prevUnits.has(key)) {
      doc.unitsAdded.push({ subject: u.subject, unitKey: key.split("/").slice(1).join("/"), title: u.title });
    }
  }
  for (const [key, u] of prevUnits) {
    if (!nextUnits.has(key)) {
      doc.unitsRemoved.push({ subject: u.subject, unitKey: key.split("/").slice(1).join("/"), title: u.title });
    }
  }

  // --- Effective dates ------------------------------------------------------
  for (const [name, next] of nextSubjects) {
    const prev = prevSubjects.get(name);
    if (!prev) continue;
    if (prev.effectiveFrom !== next.effectiveFrom || prev.effectiveTo !== next.effectiveTo) {
      doc.effectiveDatesChanged.push({
        subject: name,
        before: { effectiveFrom: prev.effectiveFrom, effectiveTo: prev.effectiveTo },
        after: { effectiveFrom: next.effectiveFrom, effectiveTo: next.effectiveTo },
      });
    }
  }

  // --- License / attribution ------------------------------------------------
  if (previous) {
    doc.licenseBefore = previous.license;
    const pl = previous.license;
    const nl = candidate.license;
    doc.attributionChanged = pl.attribution !== nl.attribution;
    doc.licenseChanged =
      pl.licenseIdentifier !== nl.licenseIdentifier ||
      pl.rightsHolder !== nl.rightsHolder ||
      pl.instructionalUseAllowed !== nl.instructionalUseAllowed ||
      pl.redistributionAllowed !== nl.redistributionAllowed ||
      pl.modelTrainingUseAllowed !== nl.modelTrainingUseAllowed ||
      pl.commercialUseAllowed !== nl.commercialUseAllowed ||
      pl.licenseEffectiveFrom !== nl.licenseEffectiveFrom ||
      pl.licenseEffectiveUntil !== nl.licenseEffectiveUntil;
  }

  const counts: SemanticDiffCounts = {
    standardsAdded: doc.standardsAdded.filter((c) => c.officialCode !== undefined).length,
    standardsRemoved: doc.standardsRemoved.filter((c) => c.officialCode !== undefined).length,
    statementsChanged: doc.statementsChanged.length,
    gradeMappingsChanged: doc.gradeMappingsChanged.length,
    subjectMappingsChanged: doc.subjectMappingsChanged.length,
    prerequisitesChanged: doc.prerequisitesChanged.length,
    coursesAdded: doc.coursesAdded.length,
    coursesRemoved: doc.coursesRemoved.length,
    unitsAdded: doc.unitsAdded.length,
    unitsRemoved: doc.unitsRemoved.length,
    objectivesAdded,
    objectivesRemoved,
    objectivesChanged: changedIds.size,
    effectiveDatesChanged: doc.effectiveDatesChanged.length,
    licenseChanged: doc.licenseChanged ? 1 : 0,
    attributionChanged: doc.attributionChanged ? 1 : 0,
  };

  return { document: doc, counts };
}

/** Is there ANY semantic change? (Used to decide whether a draft is owed.) */
export function hasSemanticChanges(counts: SemanticDiffCounts): boolean {
  return Object.values(counts).some((n) => n > 0);
}
