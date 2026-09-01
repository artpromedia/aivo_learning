/**
 * Immutable evidence snapshots (ADR 0010, Phase 4).
 *
 * Before AI generation, the exact evidence set is frozen: every source
 * assessment id + submission version, the learner baseline, domain scores, the
 * learning-profile version, the existing IEP version, progress history, field
 * provenance, and everything that is missing / waived / stale / conflicting.
 * The normalized snapshot is hashed (sha256) and the hash is part of the
 * generation idempotency key — an IEP is never built from mutable "latest"
 * records, and what the AI and the team reviewed is preserved verbatim.
 *
 * Conflicting evidence is RETAINED as per-field ranges (never averaged,
 * never last-write-wins) — mirroring ADR 0009's contradiction rules.
 */
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";

/** Bump when the drafting prompt contract changes — part of the idempotency key. */
export const IEP_PROMPT_VERSION = "iep-draft-v1";

export function iepModelConfig(): Record<string, unknown> {
  return {
    // Governed path: the configured AIVO family or the central choice — never a vendor model id.
    model: process.env.AI_SVC_BRAIN_MODEL_FAMILY?.trim() || "ai-svc",
    maxTokens: 4096,
    promptVersion: IEP_PROMPT_VERSION,
  };
}

/* ── snapshot payload contract ─────────────────────────────────────────────── */

export interface SnapshotAssessment {
  id: string;
  respondentId: string;
  respondentRole: string;
  respondentRelationship: string | null;
  submissionVersion: number;
  instrumentVersion: string | null;
  submittedAt: string | null;
  responses: Record<string, unknown>;
}

export interface SnapshotConflict {
  field: string;
  values: Array<{ role: string; sourceId: string; value: unknown }>;
  note: string;
}

export interface SnapshotMissing {
  evidenceType: string;
  status: string; // pending | stale | waived | not_applicable
  required: boolean;
  waiverReason?: string;
}

export interface EvidenceSnapshotPayload {
  learner: { id: string; grade: string; functioningLevel: string; schoolYear: string };
  baseline: {
    id: string;
    score: number;
    total: number;
    completedAt: string | null;
    domainScores: Record<string, { correct: number; total: number }>;
  } | null;
  assessments: SnapshotAssessment[];
  learningProfile: {
    brainStateId: string | null;
    brainVersion: number | null;
    profileCardVersion: number | null;
    masteryLevels: Record<string, number>;
    accommodations: unknown[];
  };
  existingIep: {
    profileId: string;
    versionId: string;
    versionNumber: number | null;
    lifecycleState: string;
    goals: Array<{ id: string; domain: string; text: string; baseline: string; target: string; measure: string; pct: number }>;
    accommodations: Array<{ id: string; kind: string; name: string; detail: string; enabled: boolean }>;
    services: Array<{ id: string; name: string; freq: string; setting: string; minutesPerWeek: number }>;
    plaafp: Array<{ id: string; area: string; text: string }>;
  } | null;
  progressHistory: Array<{ goalId: string; source: string; value: number; observedAt: string }>;
  /** Field-level provenance: responseKey → contributing sources. */
  provenance: Record<string, Array<{ role: string; sourceId: string }>>;
  conflicts: SnapshotConflict[];
  missingEvidence: SnapshotMissing[];
  policy: { id: string; version: number; name: string };
  promptVersion: string;
  modelConfig: Record<string, unknown>;
}

/* ── normalization + hashing ───────────────────────────────────────────────── */

/** Deterministic JSON: object keys sorted recursively so hashing is stable. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

export function hashSnapshotPayload(payload: EvidenceSnapshotPayload): string {
  return createHash("sha256").update(stableStringify(payload)).digest("hex");
}

/* ── conflict detection ────────────────────────────────────────────────────── */

const isScalar = (v: unknown): v is string | number | boolean =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean";

/**
 * Detect per-field disagreement across role assessments. Scalars that differ
 * across contributors are surfaced as a conditioned range for the team — the
 * draft must present the range, never an average (ADR 0009 contradiction rule).
 */
export function detectConflicts(assessments: SnapshotAssessment[]): SnapshotConflict[] {
  const byField = new Map<string, Array<{ role: string; sourceId: string; value: unknown }>>();
  for (const a of assessments) {
    for (const [field, value] of Object.entries(a.responses ?? {})) {
      if (!isScalar(value)) continue;
      const list = byField.get(field) ?? [];
      list.push({ role: a.respondentRole, sourceId: a.id, value });
      byField.set(field, list);
    }
  }
  const conflicts: SnapshotConflict[] = [];
  for (const [field, values] of byField) {
    const distinct = new Set(values.map((v) => JSON.stringify(v.value)));
    if (values.length > 1 && distinct.size > 1) {
      conflicts.push({
        field,
        values: values.sort((a, b) => (a.role < b.role ? -1 : 1)),
        note: "Sources disagree — present as a conditioned range for team discussion; never average.",
      });
    }
  }
  return conflicts.sort((a, b) => (a.field < b.field ? -1 : 1));
}

/* ── builder ───────────────────────────────────────────────────────────────── */

export interface BuildSnapshotInput {
  tenantId: string;
  learnerId: string;
  profileId: string;
  policy: { id: string; version: number; name: string };
  missingEvidence: SnapshotMissing[];
}

/**
 * Assemble the normalized snapshot payload from the persisted evidence. Pure
 * reads only — persistence happens in `persistEvidenceSnapshot`.
 */
export async function buildSnapshotPayload(db: Db, input: BuildSnapshotInput): Promise<EvidenceSnapshotPayload> {
  const { tenantId, learnerId } = input;

  const [learner] = await db
    .select()
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  if (!learner) throw new Error("learner_not_found");

  const [baseline] = await db
    .select()
    .from(s.learnerBaselines)
    .where(and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)));

  const assessmentRows = await db
    .select()
    .from(s.learnerAssessments)
    .where(and(eq(s.learnerAssessments.tenantId, tenantId), eq(s.learnerAssessments.learnerId, learnerId)));
  const assessments: SnapshotAssessment[] = assessmentRows
    .filter((a) => a.submitted)
    .map((a) => ({
      id: a.id,
      respondentId: a.respondentId,
      respondentRole: a.respondentRole,
      respondentRelationship: a.respondentRelationship,
      submissionVersion: a.submissionVersion,
      instrumentVersion: a.instrumentVersion,
      submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
      responses: (a.responses ?? {}) as Record<string, unknown>,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : 1));

  // Baseline domain scores from the persisted responses (subject → correct/total).
  const domainScores: Record<string, { correct: number; total: number }> = {};
  if (baseline) {
    const responses = Array.isArray(baseline.responses) ? (baseline.responses as Array<Record<string, unknown>>) : [];
    for (const r of responses) {
      const subject = typeof r.subject === "string" ? r.subject : "general";
      const correct = r.correct === true ? 1 : 0;
      const cur = domainScores[subject] ?? { correct: 0, total: 0 };
      domainScores[subject] = { correct: cur.correct + correct, total: cur.total + 1 };
    }
  }

  const [brainState] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)))
    .orderBy(desc(s.brainStates.version));
  const [profileCard] = await db
    .select()
    .from(s.learnerProfiles)
    .where(and(eq(s.learnerProfiles.tenantId, tenantId), eq(s.learnerProfiles.learnerId, learnerId)));

  // Existing IEP context: the learner's ACTIVE profile (if any) other than the workflow head.
  const profiles = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.learnerId, learnerId)));
  const existingProfile =
    profiles.find((p) => p.lifecycleState === "active" || p.status === "active") ??
    profiles.find((p) => p.id !== input.profileId && p.status !== "archived");

  let existingIep: EvidenceSnapshotPayload["existingIep"] = null;
  let progressHistory: EvidenceSnapshotPayload["progressHistory"] = [];
  if (existingProfile) {
    const [goals, accoms, services, plaafp, currentVersion] = await Promise.all([
      db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, existingProfile.id)),
      db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, existingProfile.id)),
      db.select().from(s.iepServices).where(eq(s.iepServices.profileId, existingProfile.id)),
      db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, existingProfile.id)),
      existingProfile.currentVersionId
        ? db.select().from(s.iepVersions).where(eq(s.iepVersions.id, existingProfile.currentVersionId))
        : Promise.resolve([]),
    ]);
    existingIep = {
      profileId: existingProfile.id,
      versionId: existingProfile.currentVersionId,
      versionNumber: currentVersion[0]?.versionNumber ?? null,
      lifecycleState: existingProfile.lifecycleState,
      goals: goals
        .map((g) => ({ id: g.id, domain: g.domain, text: g.text, baseline: g.baseline, target: g.target, measure: g.measure, pct: g.pct }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
      accommodations: accoms
        .map((a) => ({ id: a.id, kind: a.kind, name: a.name, detail: a.detail, enabled: a.enabled }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
      services: services
        .map((x) => ({ id: x.id, name: x.name, freq: x.freq, setting: x.setting, minutesPerWeek: x.minutesPerWeek }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
      plaafp: plaafp.map((p) => ({ id: p.id, area: p.area, text: p.text })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    };
    const progress = await db
      .select()
      .from(s.iepGoalProgress)
      .where(and(eq(s.iepGoalProgress.tenantId, tenantId), eq(s.iepGoalProgress.learnerId, learnerId)));
    progressHistory = progress
      .map((p) => ({ goalId: p.goalId, source: p.source, value: p.value, observedAt: p.observedAt.toISOString() }))
      .sort((a, b) => (a.observedAt < b.observedAt ? -1 : 1));
  }

  // Field-level provenance: which sources contributed each response field.
  const provenance: Record<string, Array<{ role: string; sourceId: string }>> = {};
  for (const a of assessments) {
    for (const field of Object.keys(a.responses ?? {})) {
      const list = provenance[field] ?? [];
      list.push({ role: a.respondentRole, sourceId: a.id });
      provenance[field] = list;
    }
  }
  for (const field of Object.keys(provenance)) {
    provenance[field].sort((a, b) => (a.sourceId < b.sourceId ? -1 : 1));
  }

  return {
    learner: {
      id: learner.id,
      grade: learner.grade,
      functioningLevel: learner.functioningLevel,
      schoolYear: learner.schoolYear,
    },
    baseline: baseline
      ? {
          id: baseline.id,
          score: baseline.score,
          total: baseline.total,
          completedAt: baseline.completedAt ? baseline.completedAt.toISOString() : null,
          domainScores,
        }
      : null,
    assessments,
    learningProfile: {
      brainStateId: brainState?.id ?? null,
      brainVersion: brainState?.version ?? null,
      profileCardVersion: profileCard?.version ?? null,
      masteryLevels: (brainState?.masteryLevels ?? {}) as Record<string, number>,
      accommodations: (brainState?.accommodations ?? []) as unknown[],
    },
    existingIep,
    progressHistory,
    provenance,
    conflicts: detectConflicts(assessments),
    missingEvidence: [...input.missingEvidence].sort((a, b) => (a.evidenceType < b.evidenceType ? -1 : 1)),
    policy: input.policy,
    promptVersion: IEP_PROMPT_VERSION,
    modelConfig: iepModelConfig(),
  };
}

/**
 * Persist an immutable snapshot. Idempotent on content: when the latest
 * snapshot for the learner already carries the same hash, it is returned
 * unchanged (no version bump, no duplicate) — a re-evaluated identical
 * evidence set can never re-trigger generation.
 */
export async function persistEvidenceSnapshot(
  db: Db,
  input: BuildSnapshotInput,
): Promise<{ snapshot: s.IepEvidenceSnapshotRow; created: boolean; hash: string }> {
  const payload = await buildSnapshotPayload(db, input);
  const hash = hashSnapshotPayload(payload);

  const existing = await db
    .select()
    .from(s.iepEvidenceSnapshots)
    .where(and(eq(s.iepEvidenceSnapshots.tenantId, input.tenantId), eq(s.iepEvidenceSnapshots.learnerId, input.learnerId)))
    .orderBy(desc(s.iepEvidenceSnapshots.evidenceSetVersion));
  const latest = existing[0];
  if (latest && latest.contentHash === hash) return { snapshot: latest, created: false, hash };

  const nextVersion = (latest?.evidenceSetVersion ?? 0) + 1;
  const [snapshot] = await db
    .insert(s.iepEvidenceSnapshots)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      profileId: input.profileId,
      evidenceSetVersion: nextVersion,
      contentHash: hash,
      policyId: input.policy.id,
      policyVersion: input.policy.version,
      promptVersion: IEP_PROMPT_VERSION,
      modelConfig: iepModelConfig(),
      payload: payload as unknown as Record<string, unknown>,
      missingEvidence: payload.missingEvidence,
      conflicts: payload.conflicts,
      learningProfileVersion: payload.learningProfile.brainVersion,
      existingIepVersionId: payload.existingIep?.versionId ?? "",
    })
    .returning();
  return { snapshot, created: true, hash };
}
