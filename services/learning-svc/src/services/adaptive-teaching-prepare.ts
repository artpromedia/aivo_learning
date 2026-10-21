/**
 * Prepare-time helpers for the child-profile adaptive teaching loop
 * (Oct 2026 pack — A02/A05/B3/B4). The lesson-shell prepare route calls
 * these; each one reads or writes exactly one owner's data:
 *
 *   - entry-check evidence (learning-svc, entry_check_evidence) → the walk's
 *     per-skill evidence, through the policy's construct→skill map and its
 *     versioned evidence rule. Provisional, never "measured";
 *   - the persisted prerequisite frontier (learner_prerequisite_frontiers)
 *     → the prior walk's spent budgets, and the optimistic-locked write of
 *     the new frontier (a concurrent writer is reported, never overwritten);
 *   - a resolved concept → the planner's ConceptTargetInput;
 *   - the serving coverage cell (@aivo/serving-coverage) for the contract's
 *     qualification block — read verbatim, never upgraded here.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  entryCheckEvidence,
  entryCheckSessions,
  learnerPrerequisiteFrontiers,
} from "@aivo/db";
import { PROGRESSION_POLICY, type PrerequisiteEvidenceStatus, type PrerequisiteWalkResult, type PriorWalkState } from "@aivo/pedagogy";
import { coverageCellFor, type CoverageCellDecision } from "@aivo/serving-coverage";
import { canonicalSubjectKey } from "@aivo/scoring";
import { entryCheckPolicyFor } from "./entry-check/policy.js";
import { SCIENCE_CELLS_ITEMS_PER_CONSTRUCT, scienceCellsConstructState } from "./entry-check/science-cells.js";
import { graphsForSubject } from "./skill-sequencer.js";
import type { ConceptTargetInput } from "./adaptive-lesson-planner.js";
import type { ConceptCatalogEntry } from "./concepts/types.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/**
 * Walk evidence from the learner's most recent finished concept entry check.
 * A met construct older than the freshness horizon reads as stale; a skipped
 * check contributes only unknowns (nothing is inferred from skipping).
 */
export async function loadEntryCheckPrerequisiteEvidence(
  db: DbLike,
  scope: { tenantId: string; learnerId: string; domain: string; conceptId: string; now: Date },
): Promise<Map<string, PrerequisiteEvidenceStatus>> {
  const out = new Map<string, PrerequisiteEvidenceStatus>();
  const policy = entryCheckPolicyFor(scope.domain, scope.conceptId);
  if (!policy) return out;
  const [session] = await db
    .select({ id: entryCheckSessions.id, completedAt: entryCheckSessions.completedAt })
    .from(entryCheckSessions)
    .where(
      and(
        eq(entryCheckSessions.tenantId, scope.tenantId),
        eq(entryCheckSessions.learnerId, scope.learnerId),
        eq(entryCheckSessions.domain, scope.domain),
        eq(entryCheckSessions.conceptId, scope.conceptId),
        inArray(entryCheckSessions.status, ["completed", "skipped"]),
      ),
    )
    .orderBy(desc(entryCheckSessions.completedAt))
    .limit(1);
  if (!session) return out;
  const rows = await db.select().from(entryCheckEvidence).where(eq(entryCheckEvidence.sessionId, session.id));
  const ageDays = session.completedAt
    ? Math.floor((scope.now.getTime() - new Date(session.completedAt).getTime()) / 86_400_000)
    : null;
  const stale = ageDays !== null && ageDays > PROGRESSION_POLICY.masteryFreshnessDays;
  for (const r of rows as Array<{ constructId: string; evidenceClass: string; validCount: number; correctCount: number }>) {
    const skillId = policy.constructs.find((c) => c.constructId === r.constructId)?.skillId;
    if (!skillId) continue;
    const st = r.evidenceClass === "provisional"
      ? scienceCellsConstructState({ validCount: r.validCount, correctCount: r.correctCount, itemsPerConstruct: SCIENCE_CELLS_ITEMS_PER_CONSTRUCT })
      : "unknown";
    out.set(skillId, st === "met" && stale ? "stale" : st);
  }
  return out;
}

export interface PriorFrontierRow {
  id: string;
  version: number;
  probesUsed: number;
  sessionsUsed: number;
}

export async function loadPriorWalk(
  db: DbLike,
  scope: { tenantId: string; learnerId: string; subjectKey: string; targetSkillId: string },
): Promise<{ row: PriorFrontierRow | null; prior: PriorWalkState | null }> {
  const [row] = await db
    .select({
      id: learnerPrerequisiteFrontiers.id,
      version: learnerPrerequisiteFrontiers.version,
      probesUsed: learnerPrerequisiteFrontiers.probesUsed,
      sessionsUsed: learnerPrerequisiteFrontiers.sessionsUsed,
    })
    .from(learnerPrerequisiteFrontiers)
    .where(
      and(
        eq(learnerPrerequisiteFrontiers.tenantId, scope.tenantId),
        eq(learnerPrerequisiteFrontiers.learnerId, scope.learnerId),
        eq(learnerPrerequisiteFrontiers.subjectKey, scope.subjectKey),
        eq(learnerPrerequisiteFrontiers.targetSkillId, scope.targetSkillId),
      ),
    )
    .limit(1);
  if (!row) return { row: null, prior: null };
  return {
    row: row as PriorFrontierRow,
    prior: { targetSkillId: scope.targetSkillId, probesUsed: row.probesUsed, sessionsUsed: row.sessionsUsed },
  };
}

/**
 * Persist the walk for the next session. Optimistic lock: an existing row is
 * updated only WHERE version = the version this prepare read; a concurrent
 * writer makes this a reported conflict (the newer frontier stands).
 */
export async function persistPrerequisiteFrontier(
  db: DbLike,
  args: {
    tenantId: string;
    learnerId: string;
    subjectKey: string;
    walk: PrerequisiteWalkResult;
    objectiveId: string | null;
    lessonSessionId: string;
    prior: PriorFrontierRow | null;
  },
): Promise<{ persisted: boolean; conflict: boolean; version: number | null }> {
  const probesPlanned = args.walk.inLessonBridge.filter((f) => f.action === "probe").length;
  const values = {
    objectiveId: args.objectiveId,
    walkVersion: args.walk.walkVersion,
    policyVersion: args.walk.policyVersion,
    status: args.walk.status,
    frontier: args.walk.frontier,
    visited: args.walk.visited,
    unresolvedReferences: args.walk.unresolvedReferences,
    cyclesDetected: args.walk.cyclesDetected,
    probesUsed: (args.prior?.probesUsed ?? 0) + probesPlanned,
    // Only sessions spent teaching an ESTABLISHED gap consume the session
    // budget; an unresolved probe-only frontier never trips adult review.
    sessionsUsed: (args.prior?.sessionsUsed ?? 0) + (args.walk.frontier.some((f) => f.action === "teach") ? 1 : 0),
    lastLessonSessionId: args.lessonSessionId,
    updatedAt: new Date(),
  };
  if (!args.prior) {
    const inserted = await db
      .insert(learnerPrerequisiteFrontiers)
      .values({
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        subjectKey: args.subjectKey,
        targetSkillId: args.walk.targetSkillId,
        ...values,
      })
      .onConflictDoNothing()
      .returning({ version: learnerPrerequisiteFrontiers.version });
    return inserted.length > 0 ? { persisted: true, conflict: false, version: inserted[0].version } : { persisted: false, conflict: true, version: null };
  }
  const updated = await db
    .update(learnerPrerequisiteFrontiers)
    .set({ ...values, version: args.prior.version + 1 })
    .where(and(eq(learnerPrerequisiteFrontiers.id, args.prior.id), eq(learnerPrerequisiteFrontiers.version, args.prior.version)))
    .returning({ version: learnerPrerequisiteFrontiers.version });
  return updated.length > 0 ? { persisted: true, conflict: false, version: updated[0].version } : { persisted: false, conflict: true, version: null };
}

/**
 * The planner input for a resolved concept: the bundle's target node and
 * overlay, or — for a concept mapped onto an existing graph skill with no
 * bundle — that graph skill. Null when the concept has neither (the caller
 * answers honestly; nothing is fabricated).
 */
export function conceptTargetFrom(entry: ConceptCatalogEntry, subject: string): ConceptTargetInput | null {
  const { mapping, bundle } = entry;
  if (bundle) {
    const node = bundle.overlayNodes.find((n) => n.id === bundle.targetSkillId);
    if (!node) return null;
    return {
      conceptId: mapping.conceptId,
      label: mapping.label,
      bundleId: bundle.bundleId,
      skill: { id: node.id, title: node.title, gradeBand: node.gradeBand, prerequisites: node.prerequisites, standardCode: node.standardCode ?? null },
      overlayNodes: bundle.overlayNodes,
      overlayEdges: bundle.overlayEdges,
    };
  }
  const graphSkills = new Map(graphsForSubject(subject).flatMap((g) => g.skills.map((sk) => [sk.id, sk] as const)));
  const mapped = mapping.skillIds.map((id) => graphSkills.get(id)).find((sk) => sk !== undefined);
  if (!mapped) return null;
  return {
    conceptId: mapping.conceptId,
    label: mapping.label,
    bundleId: null,
    skill: {
      id: mapped.id,
      title: mapped.title,
      gradeBand: mapped.gradeBand,
      prerequisites: [...(mapped.prerequisites ?? [])],
      standardCode: mapped.frameworkRefs?.[0]?.code ?? null,
    },
    overlayNodes: [],
    overlayEdges: {},
  };
}

/** Curriculum framework id on a governing revision → coverage-matrix jurisdiction/curriculum, when known. */
function matrixCurriculumOf(framework: string | null | undefined): { jurisdiction: string | null; curriculum: string | null } {
  const f = (framework ?? "").trim().toLowerCase();
  if (f === "us-ccss" || f === "ccss" || f === "common_core") return { jurisdiction: "US", curriculum: "us-ccss" };
  return { jurisdiction: null, curriculum: null };
}

/** The serving coverage cell for this lesson's scope (verbatim; never upgraded here). */
export function servingCellFor(args: {
  subject: string;
  targetGrade: string;
  servedLocale: string;
  curriculumFramework: string | null | undefined;
}): CoverageCellDecision {
  const { jurisdiction, curriculum } = matrixCurriculumOf(args.curriculumFramework);
  return coverageCellFor({
    pool: "aivo-tutor",
    subjectKey: canonicalSubjectKey(args.subject),
    targetGrade: args.targetGrade,
    language: args.servedLocale.split("-")[0]!.toLowerCase(),
    modality: "text",
    jurisdiction,
    curriculum,
  });
}

