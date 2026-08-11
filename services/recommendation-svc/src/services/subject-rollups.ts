/**
 * Full SubjectRollup population (GL-A6-4 remainder).
 *
 * The observed-state checkpoint documented `SubjectRollup` as an
 * eight-field contract, but the monitor only ever filled the four counter
 * fields — `weightedMastery`, `standardCoverage`, `meanUncertainty` and
 * `evidenceAgeDays` were silently absent from every checkpoint. This
 * module computes ALL of them, under one honesty rule: every value is
 * derived from actual skill states and the learner's actually-assigned
 * published curriculum, and anything that cannot be derived is `null` —
 * never a fabricated 0 or 1.
 *
 *   - A subject appears in the rollup ONLY when at least one of its
 *     skills was observed. Unobserved subjects are absent, not zeroed.
 *   - `meanUncertainty` averages the posterior widths the model actually
 *     reported; when no skill carries one it is null.
 *   - `evidenceAgeDays` is the age of the NEWEST evidence for the
 *     subject; null when no evidence timestamp exists.
 *   - `weightedMastery` / `standardCoverage` need a curriculum target
 *     set: the learner's active PUBLISHED curriculum version for the
 *     subject (validated standards + their skill refs). Without one both
 *     stay null and `curriculumVersionId` says so — the checkpoint never
 *     invents a standards frame the learner was not assigned.
 *
 * The curriculum loader reads the same `curriculum_assignments` →
 * `curriculum_versions` → units → objectives → validated standards chain
 * the platform admin surfaces write (ADR 0016 lineage). Scope precedence
 * mirrors the canonical resolver's ordering for the tiers visible to this
 * service: LEARNER > SCHOOL > DISTRICT, then the row `precedence` column.
 * (CLASSROOM assignments need roster membership this service does not
 * hold; a classroom-scoped-only subject simply keeps null weighted
 * fields rather than guessing membership.)
 */
import { and, eq, inArray, or } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  curriculumAssignments,
  curriculumObjectiveStandards,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  type SubjectRollup,
} from "@aivo/db";
import { canonicalSubjectKey } from "@aivo/scoring";
import type { MonitorClassification, SkillWindow } from "./monitor-rules.js";

/** Curriculum target frame for one subject: version pin + standard→skills. */
export interface CurriculumStandardTargets {
  curriculumVersionId: string;
  /** VALIDATED standard code → skill ids its objectives reference. */
  standardSkills: Map<string, Set<string>>;
}

const MS_PER_DAY = 86_400_000;

/**
 * Pure rollup computation over the monitor's skill windows. Deterministic
 * and side-effect free; the DB never appears here.
 */
export function buildSubjectRollups(args: {
  windows: readonly SkillWindow[];
  classifications: ReadonlyMap<string, MonitorClassification>;
  /** Canonical subject key → curriculum targets (absent ⇒ null weighted fields). */
  targetsBySubject: ReadonlyMap<string, CurriculumStandardTargets>;
  now: Date;
}): Record<string, SubjectRollup> {
  const bySubject = new Map<string, SkillWindow[]>();
  for (const w of args.windows) {
    const list = bySubject.get(w.subjectKey) ?? [];
    list.push(w);
    bySubject.set(w.subjectKey, list);
  }

  const rollups: Record<string, SubjectRollup> = {};
  for (const [subjectKey, windows] of bySubject) {
    let independentMastered = 0;
    let supportedMastered = 0;
    let prerequisiteGaps = 0;
    let observations = 0;
    const uncertainties: number[] = [];
    let newestEvidence: Date | null = null;
    for (const w of windows) {
      const cls = args.classifications.get(w.skillId);
      if (cls === "mastered_independent") independentMastered += 1;
      if (cls === "mastered_with_support") supportedMastered += 1;
      if (cls === "prerequisite_gap") prerequisiteGaps += 1;
      observations += w.nObs;
      if (typeof w.uncertainty === "number") uncertainties.push(w.uncertainty);
      if (w.lastEvidenceAt && (!newestEvidence || w.lastEvidenceAt > newestEvidence)) {
        newestEvidence = w.lastEvidenceAt;
      }
    }

    const meanUncertainty =
      uncertainties.length > 0
        ? uncertainties.reduce((sum, u) => sum + u, 0) / uncertainties.length
        : null;
    const evidenceAgeDays = newestEvidence
      ? Math.max(0, (args.now.getTime() - newestEvidence.getTime()) / MS_PER_DAY)
      : null;

    // Standards-weighted fields — only against a real assigned target set.
    const canonical = canonicalSubjectKey(subjectKey) ?? subjectKey;
    const targets = args.targetsBySubject.get(canonical);
    let weightedMastery: number | null = null;
    let standardCoverage: number | null = null;
    if (targets && targets.standardSkills.size > 0) {
      const observedSkills = new Map(windows.map((w) => [w.skillId, w]));
      let covered = 0;
      let masteredCovered = 0;
      for (const skillIds of targets.standardSkills.values()) {
        const observed = [...skillIds].filter((id) => {
          const w = observedSkills.get(id);
          return w !== undefined && w.nObs > 0;
        });
        if (observed.length === 0) continue; // no evidence — not covered
        covered += 1;
        // Conservative mastery: EVERY observed skill under the standard is
        // independently mastered. Support-dependent or gapped skills keep
        // the standard un-mastered — fail-closed, never optimistic.
        const allMastered = observed.every(
          (id) => args.classifications.get(id) === "mastered_independent",
        );
        if (allMastered) masteredCovered += 1;
      }
      standardCoverage = covered / targets.standardSkills.size;
      weightedMastery = covered > 0 ? masteredCovered / covered : null;
    }

    rollups[subjectKey] = {
      weightedMastery,
      standardCoverage,
      independentMastered,
      supportedMastered,
      prerequisiteGaps,
      meanUncertainty,
      evidenceAgeDays,
      observations,
      curriculumVersionId: targets?.curriculumVersionId ?? null,
    };
  }
  return rollups;
}

/** Scope tiers this service can resolve, strongest first. */
const SCOPE_RANK: Record<string, number> = { LEARNER: 3, SCHOOL: 2, DISTRICT: 1 };

/**
 * Load the per-subject curriculum target frames for a learner: the
 * highest-precedence ACTIVE assignment per canonical subject whose version
 * is PUBLISHED, expanded to its validated standards and their skill refs.
 *
 * Read-only and best-effort by contract: any inability to resolve (no
 * assignment, unpublished version, no validated standards) yields an
 * absent entry — the rollup then reports null weighted fields, which is
 * the honest state, so callers should treat failures as "no frame", not
 * as an error to retry.
 */
export async function loadCurriculumStandardTargets(
  db: Database,
  learner: { id: string; schoolId?: string | null; districtId?: string | null },
  now: Date,
): Promise<Map<string, CurriculumStandardTargets>> {
  const today = now.toISOString().slice(0, 10);
  const scopeConditions = [
    and(eq(curriculumAssignments.scopeType, "LEARNER"), eq(curriculumAssignments.scopeId, learner.id)),
  ];
  if (learner.schoolId) {
    scopeConditions.push(
      and(eq(curriculumAssignments.scopeType, "SCHOOL"), eq(curriculumAssignments.scopeId, learner.schoolId)),
    );
  }
  if (learner.districtId) {
    scopeConditions.push(
      and(eq(curriculumAssignments.scopeType, "DISTRICT"), eq(curriculumAssignments.scopeId, learner.districtId)),
    );
  }
  const rows = await db
    .select({
      versionId: curriculumAssignments.curriculumVersionId,
      subject: curriculumAssignments.subject,
      scopeType: curriculumAssignments.scopeType,
      precedence: curriculumAssignments.precedence,
      effectiveFrom: curriculumAssignments.effectiveFrom,
      effectiveTo: curriculumAssignments.effectiveTo,
      status: curriculumAssignments.status,
    })
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.status, "active"),
        scopeConditions.length === 1 ? scopeConditions[0] : or(...scopeConditions),
      ),
    );

  // Effective-dated + strongest-scope winner per canonical subject.
  const bestBySubject = new Map<string, { versionId: string; rank: number; precedence: number }>();
  for (const row of rows) {
    if (row.effectiveFrom && String(row.effectiveFrom) > today) continue;
    if (row.effectiveTo && String(row.effectiveTo) < today) continue;
    const subject = canonicalSubjectKey(row.subject) ?? row.subject;
    const rank = SCOPE_RANK[row.scopeType] ?? 0;
    if (rank === 0) continue; // CLASSROOM et al — membership unknown here
    const current = bestBySubject.get(subject);
    if (
      !current ||
      rank > current.rank ||
      (rank === current.rank && row.precedence > current.precedence)
    ) {
      bestBySubject.set(subject, { versionId: row.versionId, rank, precedence: row.precedence });
    }
  }
  if (bestBySubject.size === 0) return new Map();

  // Only PUBLISHED versions may anchor a standards frame (immutability pin).
  const versionIds = [...new Set([...bestBySubject.values()].map((b) => b.versionId))];
  const published = await db
    .select({ id: curriculumVersions.id })
    .from(curriculumVersions)
    .where(and(inArray(curriculumVersions.id, versionIds), eq(curriculumVersions.status, "PUBLISHED")));
  const publishedIds = new Set(published.map((v) => v.id));

  const out = new Map<string, CurriculumStandardTargets>();
  for (const [subject, best] of bestBySubject) {
    if (!publishedIds.has(best.versionId)) continue;
    const units = await db
      .select({ id: curriculumVersionUnits.id })
      .from(curriculumVersionUnits)
      .where(eq(curriculumVersionUnits.versionId, best.versionId));
    if (units.length === 0) continue;
    const objectives = await db
      .select({
        id: curriculumUnitObjectives.id,
        skillRefs: curriculumUnitObjectives.skillRefs,
      })
      .from(curriculumUnitObjectives)
      .where(inArray(curriculumUnitObjectives.unitId, units.map((u) => u.id)));
    if (objectives.length === 0) continue;
    const standards = await db
      .select({
        objectiveId: curriculumObjectiveStandards.objectiveId,
        standardCode: curriculumObjectiveStandards.standardCode,
      })
      .from(curriculumObjectiveStandards)
      .where(
        and(
          inArray(curriculumObjectiveStandards.objectiveId, objectives.map((o) => o.id)),
          eq(curriculumObjectiveStandards.validationStatus, "valid"),
        ),
      );
    if (standards.length === 0) continue;

    const skillsByObjective = new Map<string, string[]>();
    for (const obj of objectives) {
      const refs = Array.isArray(obj.skillRefs) ? (obj.skillRefs as Array<{ skillId?: string }>) : [];
      skillsByObjective.set(
        obj.id,
        refs.map((r) => r?.skillId).filter((s): s is string => typeof s === "string" && s.length > 0),
      );
    }
    const standardSkills = new Map<string, Set<string>>();
    for (const std of standards) {
      const set = standardSkills.get(std.standardCode) ?? new Set<string>();
      for (const skillId of skillsByObjective.get(std.objectiveId) ?? []) set.add(skillId);
      standardSkills.set(std.standardCode, set);
    }
    out.set(subject, { curriculumVersionId: best.versionId, standardSkills });
  }
  return out;
}
