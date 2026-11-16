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
export async function loadEntryCheckPrerequisiteEvidenceWithMeta(
  db: DbLike,
  scope: { tenantId: string; learnerId: string; domain: string; conceptId: string; now: Date },
): Promise<{ evidence: Map<string, PrerequisiteEvidenceStatus>; completedAt: Date | null }> {
  const out = new Map<string, PrerequisiteEvidenceStatus>();
  const policy = entryCheckPolicyFor(scope.domain, scope.conceptId);
  if (!policy) return { evidence: out, completedAt: null };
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
  if (!session) return { evidence: out, completedAt: null };
  const rows = await db.select().from(entryCheckEvidence).where(eq(entryCheckEvidence.sessionId, session.id));
  const completedAt = session.completedAt ? new Date(session.completedAt) : null;
  const ageDays = completedAt
    ? Math.floor((scope.now.getTime() - completedAt.getTime()) / 86_400_000)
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
  return { evidence: out, completedAt };
}

export async function loadEntryCheckPrerequisiteEvidence(
  db: DbLike,
  scope: { tenantId: string; learnerId: string; domain: string; conceptId: string; now: Date },
): Promise<Map<string, PrerequisiteEvidenceStatus>> {
  return (await loadEntryCheckPrerequisiteEvidenceWithMeta(db, scope)).evidence;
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

/**
 * The ONE table from framework id (as a governing revision or a curriculum
 * record spells it) to the coverage-matrix (jurisdiction, curriculum) pair
 * (B24). Every curriculum the committed matrix can name MUST have a row
 * here, or no learner on that framework could ever match its cell. A
 * framework absent from this table is honestly unmappable: the scope then
 * carries null jurisdiction/curriculum and `coverageCellFor` resolves it to
 * the pool default (`unsupported`) — a typed state, never a crash and never
 * another curriculum's qualification.
 */
const MATRIX_CURRICULUM_BY_FRAMEWORK: Readonly<
  Record<string, { jurisdiction: string; curriculum: string }>
> = {
  // US Common Core (the only curriculum the matrix names today), with the
  // alias spellings found on governing revisions.
  "us-ccss": { jurisdiction: "US", curriculum: "us-ccss" },
  ccss: { jurisdiction: "US", curriculum: "us-ccss" },
  common_core: { jurisdiction: "US", curriculum: "us-ccss" },
  "common-core": { jurisdiction: "US", curriculum: "us-ccss" },
};

/**
 * Default framework per tenant jurisdiction, used when NO approved revision
 * names one: a learner is never excluded from coverage matching merely for
 * lacking a governing profile (B24; gap 6 of 09-coverage-reality.md). Only
 * US tenants exist today, so US → us-ccss is the whole table.
 */
const DEFAULT_FRAMEWORK_BY_JURISDICTION: Readonly<Record<string, string>> = {
  US: "us-ccss",
};

/** The platform operates US tenants only today (tenant rows carry no jurisdiction column). */
export const DEFAULT_TENANT_JURISDICTION = "US";

/** brain-svc's CCSS-proxy provenance: a state with no ingested standards is
 *  SERVED the CCSS catalogue (`ccss_proxy_for_<state>`, BX10). */
const CCSS_PROXY_PROVENANCE = /^ccss_proxy_for_[a-z]{2}$/;

/**
 * Curriculum framework id → coverage-matrix jurisdiction/curriculum, when known.
 *
 * BX10 phase 2 (contract E.4) widens it THROUGH this one table, by the
 * resolver's provenance for the content actually served:
 *  - `ccss_proxy_for_<st>` → `{US, us-ccss}`: the content served IS CCSS;
 *  - `state_standards` + a framework id + a state code →
 *    `{US-<ST>, <framework>}`: a real (jurisdiction, curriculum) pair that no
 *    committed matrix cell names yet, so `coverageCellFor` yields the typed
 *    `unsupported` default until a serving evaluation adds a cell (the
 *    matrix is never extended without evidence);
 *  - anything else → the table, else `{null, null}` (typed unsupported).
 */
export function matrixCurriculumOf(
  framework: string | null | undefined,
  opts: { provenance?: string | null; stateCode?: string | null } = {},
): { jurisdiction: string | null; curriculum: string | null } {
  const f = (framework ?? "").trim().toLowerCase();
  const provenance = (opts.provenance ?? "").trim().toLowerCase();
  if (provenance === "state_standards") {
    const state = (opts.stateCode ?? "").trim().toUpperCase();
    return f && /^[A-Z]{2}$/.test(state)
      ? { jurisdiction: `US-${state}`, curriculum: f }
      : { jurisdiction: null, curriculum: null };
  }
  if (CCSS_PROXY_PROVENANCE.test(provenance)) {
    return MATRIX_CURRICULUM_BY_FRAMEWORK["us-ccss"]!;
  }
  return MATRIX_CURRICULUM_BY_FRAMEWORK[f] ?? { jurisdiction: null, curriculum: null };
}

/** The framework the resolver actually SERVED (BX10 contract E.4). */
export interface ServedCurriculum {
  framework: string | null;
  provenance: string | null;
  stateCode: string | null;
}

/**
 * The served framework when brain-svc's ZIP-jurisdiction tier won — the
 * coverage cell is judged under the content served (a state pack, or the
 * CCSS proxy), not the learner's label. Null for every other tier (the
 * governing revision / tenant default then decide, unchanged).
 */
export function servedCurriculumFromContext(context: Record<string, unknown> | null): ServedCurriculum | null {
  if (!context || context.curriculumSourceTier !== "zip_jurisdiction") return null;
  const zj = context.zipJurisdiction as Record<string, unknown> | null | undefined;
  if (!zj || typeof zj !== "object" || zj.status !== "resolved") return null;
  const framework = typeof zj.framework === "string" && zj.framework ? zj.framework : null;
  if (!framework) return null;
  return {
    framework,
    provenance: typeof zj.provenance === "string" ? zj.provenance : null,
    stateCode: typeof zj.state === "string" ? zj.state : null,
  };
}

/**
 * The framework a learner's coverage scope is judged under: the approved
 * revision's framework when it names one, else the tenant jurisdiction's
 * default. A named-but-unknown framework stays as named (and resolves to
 * `unsupported` through `matrixCurriculumOf`) — it never silently inherits
 * the tenant default.
 */
export function effectiveCurriculumFramework(args: {
  curriculumFramework: string | null | undefined;
  tenantJurisdiction?: string | null;
}): string | null {
  const named = (args.curriculumFramework ?? "").trim();
  if (named) return named;
  const jurisdiction = (args.tenantJurisdiction ?? DEFAULT_TENANT_JURISDICTION)
    .trim()
    .toUpperCase();
  return DEFAULT_FRAMEWORK_BY_JURISDICTION[jurisdiction] ?? null;
}

/** The serving coverage cell for this lesson's scope (verbatim; never upgraded here). */
export function servingCellFor(args: {
  subject: string;
  targetGrade: string;
  servedLocale: string;
  curriculumFramework: string | null | undefined;
  /** Tenant jurisdiction for the no-revision default; US when not supplied. */
  tenantJurisdiction?: string | null;
  /** BX10: the resolver's served framework (ZIP tier) — wins over the label. */
  servedCurriculum?: ServedCurriculum | null;
}): CoverageCellDecision {
  const served = args.servedCurriculum?.framework ? args.servedCurriculum : null;
  const framework = served ? served.framework : effectiveCurriculumFramework(args);
  const { jurisdiction, curriculum } = matrixCurriculumOf(
    framework,
    served ? { provenance: served.provenance, stateCode: served.stateCode } : {},
  );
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

