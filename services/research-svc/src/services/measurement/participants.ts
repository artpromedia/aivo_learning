/**
 * F4 — participant funnel ledger (docs/product-success/feature-contracts.md#f4).
 *
 *   * the whole funnel is kept per participant: eligible → invited →
 *     consented → enrolled → activated → assessed → retained; stages only
 *     move forward (a backward move is ILLEGAL_TRANSITION);
 *   * an exit (withdrawn | excluded | lost_to_follow_up) keeps the stage
 *     reached, so attrition is attributable to a stage;
 *   * an unknown invitation denominator is reported as the literal string
 *     "unknown", never as 0;
 *   * exposure is computed from `lesson_sessions` counts (owned by
 *     learning-svc, read only) plus the participant's independent
 *     observations; participants below the definition are COUNTED, never
 *     dropped;
 *   * pseudonyms are minted server-side with the same keyed derivation the
 *     anonymized export uses (`research-export:<tenant>` scope).
 */
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  MEASUREMENT_PARTICIPANT_EXITS,
  MEASUREMENT_PARTICIPANT_STAGES,
  lessonSessions,
  measurementObservations,
  measurementParticipants,
} from "@aivo/db";
import { pseudonymFor, type PseudonymKeyring } from "@aivo/security";
import { MeasurementConflict, UUID_RE, invalid, notFound } from "./errors.js";
import type { ProtocolRow } from "./protocols.js";

export type ParticipantRow = typeof measurementParticipants.$inferSelect;
export type ParticipantStage = (typeof MEASUREMENT_PARTICIPANT_STAGES)[number];
export type ParticipantExit = (typeof MEASUREMENT_PARTICIPANT_EXITS)[number];

export const STAGE_INDEX: Record<ParticipantStage, number> = Object.fromEntries(
  MEASUREMENT_PARTICIPANT_STAGES.map((s, i) => [s, i]),
) as Record<ParticipantStage, number>;

export function pseudonymScope(tenantId: string): string {
  return `research-export:${tenantId}`;
}

export function isStage(v: unknown): v is ParticipantStage {
  return typeof v === "string" && (MEASUREMENT_PARTICIPANT_STAGES as readonly string[]).includes(v);
}
export function isExit(v: unknown): v is ParticipantExit {
  return typeof v === "string" && (MEASUREMENT_PARTICIPANT_EXITS as readonly string[]).includes(v);
}

/** Stage reached or passed: `stage` is at or beyond `target`. */
export function reached(stage: string, target: ParticipantStage): boolean {
  const idx = STAGE_INDEX[stage as ParticipantStage];
  return idx !== undefined && idx >= STAGE_INDEX[target];
}

export interface ParticipantInput {
  learnerId: string;
  tenantId: string;
  stage?: ParticipantStage;
  stageTimes?: Record<string, string>;
  cohortLabel?: string | null;
  exit?: ParticipantExit | null;
  exitReason?: string | null;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function validateParticipantInput(p: unknown, i: number, protocol: ProtocolRow, tenantScope: string | null): string[] {
  const f: string[] = [];
  if (!isPlainObject(p)) return [`participants[${i}]`];
  if (typeof p.learnerId !== "string" || !UUID_RE.test(p.learnerId)) f.push(`participants[${i}].learnerId`);
  if (typeof p.tenantId !== "string" || !UUID_RE.test(p.tenantId)) f.push(`participants[${i}].tenantId`);
  else {
    if (protocol.tenantId && p.tenantId !== protocol.tenantId) f.push(`participants[${i}].tenantId`);
    else if (tenantScope && p.tenantId !== tenantScope) f.push(`participants[${i}].tenantId`);
  }
  if (p.stage !== undefined && !isStage(p.stage)) f.push(`participants[${i}].stage`);
  if (p.stageTimes !== undefined && !isPlainObject(p.stageTimes)) f.push(`participants[${i}].stageTimes`);
  if (p.cohortLabel !== undefined && p.cohortLabel !== null && typeof p.cohortLabel !== "string") f.push(`participants[${i}].cohortLabel`);
  if (p.exit !== undefined && p.exit !== null && !isExit(p.exit)) f.push(`participants[${i}].exit`);
  if (p.exitReason !== undefined && p.exitReason !== null && typeof p.exitReason !== "string") f.push(`participants[${i}].exitReason`);
  return f;
}

/** Stage times: every stage up to the one reached gets a timestamp (given or now). */
function fillStageTimes(stage: ParticipantStage, given: Record<string, unknown> | undefined, now: Date, prior: Record<string, unknown> = {}) {
  const times: Record<string, string> = {};
  for (const [k, v] of Object.entries(prior)) if (typeof v === "string") times[k] = v;
  for (const [k, v] of Object.entries(given ?? {})) if (isStage(k) && typeof v === "string") times[k] = v;
  for (const s of MEASUREMENT_PARTICIPANT_STAGES) {
    if (STAGE_INDEX[s] > STAGE_INDEX[stage]) break;
    if (!times[s]) times[s] = now.toISOString();
  }
  return times;
}

/**
 * Record a batch. Duplicates (same protocol + learner) are counted, not
 * re-inserted; the original row stays authoritative.
 */
export async function recordParticipants(
  db: any,
  protocol: ProtocolRow,
  inputs: ParticipantInput[],
  keyring: PseudonymKeyring,
  tenantScope: string | null,
): Promise<{ recorded: number; duplicates: number; participants: Array<{ participantId: string; learnerId: string; stage: string; pseudonym: string; replayed: boolean }> }> {
  if (!Array.isArray(inputs) || inputs.length === 0) throw invalid("participants[] is required", ["participants"]);
  const fields = inputs.flatMap((p, i) => validateParticipantInput(p, i, protocol, tenantScope));
  if (fields.length) throw invalid("participants are invalid", fields);
  const now = new Date();
  let recorded = 0;
  let duplicates = 0;
  const out: Array<{ participantId: string; learnerId: string; stage: string; pseudonym: string; replayed: boolean }> = [];
  const seen = new Set<string>();
  for (const p of inputs) {
    if (seen.has(p.learnerId)) {
      duplicates += 1;
      continue;
    }
    seen.add(p.learnerId);
    const stage = p.stage ?? "eligible";
    const pseudonym = pseudonymFor(p.learnerId, pseudonymScope(p.tenantId), keyring);
    const exit = p.exit ?? null;
    const inserted = await db
      .insert(measurementParticipants)
      .values({
        protocolId: protocol.id,
        tenantId: p.tenantId,
        learnerId: p.learnerId,
        pseudonym,
        stage,
        stageTimes: fillStageTimes(stage, p.stageTimes, now),
        exit,
        exitReason: exit ? (p.exitReason ?? null) : null,
        exitAt: exit ? now : null,
        cohortLabel: p.cohortLabel ?? null,
        exposure: {},
      })
      .onConflictDoNothing({ target: [measurementParticipants.protocolId, measurementParticipants.learnerId] })
      .returning();
    if (inserted[0]) {
      recorded += 1;
      out.push({ participantId: inserted[0].id, learnerId: p.learnerId, stage: inserted[0].stage, pseudonym, replayed: false });
    } else {
      duplicates += 1;
      const [existing] = await db
        .select()
        .from(measurementParticipants)
        .where(and(eq(measurementParticipants.protocolId, protocol.id), eq(measurementParticipants.learnerId, p.learnerId)))
        .limit(1);
      if (existing) out.push({ participantId: existing.id, learnerId: p.learnerId, stage: existing.stage, pseudonym: existing.pseudonym, replayed: true });
    }
  }
  return { recorded, duplicates, participants: out };
}

export async function getParticipant(db: any, protocolId: string, participantId: string): Promise<ParticipantRow | null> {
  if (!UUID_RE.test(participantId)) return null;
  const [row] = await db
    .select()
    .from(measurementParticipants)
    .where(and(eq(measurementParticipants.protocolId, protocolId), eq(measurementParticipants.id, participantId)))
    .limit(1);
  return row ?? null;
}

export async function listParticipants(db: any, protocolId: string): Promise<ParticipantRow[]> {
  return db
    .select()
    .from(measurementParticipants)
    .where(eq(measurementParticipants.protocolId, protocolId))
    .orderBy(measurementParticipants.pseudonym);
}

export interface ParticipantPatch {
  stage?: ParticipantStage;
  stageTimes?: Record<string, string>;
  exit?: ParticipantExit | null;
  exitReason?: string | null;
  /** Manual exposure note (e.g. external sessions); server counts stay authoritative. */
  exposure?: Record<string, unknown>;
}

/** Stages only move forward; an exit keeps the stage reached. */
export async function updateParticipant(
  db: any,
  protocol: ProtocolRow,
  participantId: string,
  patch: ParticipantPatch,
): Promise<ParticipantRow> {
  const current = await getParticipant(db, protocol.id, participantId);
  if (!current) throw notFound("PARTICIPANT_NOT_FOUND", "participant not found");
  const fields: string[] = [];
  if (patch.stage !== undefined && !isStage(patch.stage)) fields.push("stage");
  if (patch.exit !== undefined && patch.exit !== null && !isExit(patch.exit)) fields.push("exit");
  if (patch.exitReason !== undefined && patch.exitReason !== null && typeof patch.exitReason !== "string") fields.push("exitReason");
  if (patch.exposure !== undefined && !isPlainObject(patch.exposure)) fields.push("exposure");
  if (patch.stageTimes !== undefined && !isPlainObject(patch.stageTimes)) fields.push("stageTimes");
  if (fields.length) throw invalid("participant patch is invalid", fields);
  if (patch.stage === undefined && patch.exit === undefined && patch.exposure === undefined && patch.exitReason === undefined) {
    throw invalid("nothing to update", ["stage", "exit", "exposure"]);
  }
  const now = new Date();
  const set: Record<string, unknown> = { updatedAt: now };
  if (patch.stage !== undefined) {
    if (STAGE_INDEX[patch.stage] < STAGE_INDEX[current.stage as ParticipantStage]) {
      throw new MeasurementConflict(
        "ILLEGAL_TRANSITION",
        `stage ${current.stage} cannot move back to ${patch.stage}`,
      );
    }
    if (current.exit && STAGE_INDEX[patch.stage] > STAGE_INDEX[current.stage as ParticipantStage]) {
      throw new MeasurementConflict("ILLEGAL_TRANSITION", `an exited participant keeps the stage reached (${current.stage})`);
    }
    set.stage = patch.stage;
    set.stageTimes = fillStageTimes(patch.stage, patch.stageTimes, now, current.stageTimes as Record<string, unknown>);
  }
  if (patch.exit !== undefined) {
    if (patch.exit === null) {
      // Un-exiting is not a forward move and is refused: exits are kept.
      if (current.exit) throw new MeasurementConflict("ILLEGAL_TRANSITION", "an exit cannot be reverted");
    } else {
      if (current.exit && current.exit !== patch.exit) {
        throw new MeasurementConflict("ILLEGAL_TRANSITION", `participant already exited as ${current.exit}`);
      }
      set.exit = patch.exit;
      set.exitAt = current.exitAt ?? now;
      set.exitReason = patch.exitReason ?? current.exitReason ?? null;
    }
  } else if (patch.exitReason !== undefined && current.exit) {
    set.exitReason = patch.exitReason;
  }
  if (patch.exposure !== undefined) {
    set.exposure = { ...(current.exposure as Record<string, unknown>), manual: patch.exposure };
  }
  const [updated] = await db
    .update(measurementParticipants)
    .set(set)
    .where(eq(measurementParticipants.id, current.id))
    .returning();
  return updated;
}

export interface ExposureSummary {
  sessions: number;
  independentObservations: number;
  /** null when the protocol declares no numeric exposure thresholds. */
  meetsDefinition: boolean | null;
  computedAt: string;
}

export function exposureThresholds(protocol: Pick<ProtocolRow, "exposureDefinition">): { minSessions: number | null; minIndependentObservations: number | null } {
  const def = isPlainObject(protocol.exposureDefinition) ? protocol.exposureDefinition : {};
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  return { minSessions: num(def.minSessions), minIndependentObservations: num(def.minIndependentObservations) };
}

/** Pure decision: does a (sessions, independentObservations) pair meet the declared definition? */
export function meetsExposure(
  protocol: Pick<ProtocolRow, "exposureDefinition">,
  sessions: number,
  independentObservations: number,
): boolean | null {
  const { minSessions, minIndependentObservations } = exposureThresholds(protocol);
  if (minSessions === null && minIndependentObservations === null) return null;
  if (minSessions !== null && sessions < minSessions) return false;
  if (minIndependentObservations !== null && independentObservations < minIndependentObservations) return false;
  return true;
}

/**
 * Recompute exposure for every participant from the owners' ledgers:
 * completed `lesson_sessions` per learner and this protocol's current
 * (non-superseded) independent observations per participant. Persisted
 * on the participant row; returned keyed by participant id.
 */
export async function recomputeExposure(db: any, protocol: ProtocolRow): Promise<Map<string, ExposureSummary>> {
  const participants = await listParticipants(db, protocol.id);
  const result = new Map<string, ExposureSummary>();
  if (participants.length === 0) return result;
  const learnerIds = participants.map((p) => p.learnerId);
  const sessionRows: Array<{ learnerId: string; n: number }> = await db
    .select({ learnerId: lessonSessions.learnerId, n: count() })
    .from(lessonSessions)
    .where(and(inArray(lessonSessions.learnerId, learnerIds), eq(lessonSessions.status, "COMPLETED")))
    .groupBy(lessonSessions.learnerId);
  const sessionsByLearner = new Map(sessionRows.map((r) => [r.learnerId, Number(r.n)]));
  const obsRows: Array<{ participantId: string; n: number }> = await db
    .select({ participantId: measurementObservations.participantId, n: count() })
    .from(measurementObservations)
    .where(
      and(
        eq(measurementObservations.protocolId, protocol.id),
        eq(measurementObservations.evidenceClass, "independent"),
        isNull(measurementObservations.supersededById),
        sql`${measurementObservations.value} is not null`,
      ),
    )
    .groupBy(measurementObservations.participantId);
  const obsByParticipant = new Map(obsRows.map((r) => [r.participantId, Number(r.n)]));
  const computedAt = new Date().toISOString();
  for (const p of participants) {
    const sessions = sessionsByLearner.get(p.learnerId) ?? 0;
    const independentObservations = obsByParticipant.get(p.id) ?? 0;
    const summary: ExposureSummary = {
      sessions,
      independentObservations,
      meetsDefinition: meetsExposure(protocol, sessions, independentObservations),
      computedAt,
    };
    const prior = isPlainObject(p.exposure) ? p.exposure : {};
    await db
      .update(measurementParticipants)
      .set({ exposure: { ...prior, ...summary }, updatedAt: new Date() })
      .where(eq(measurementParticipants.id, p.id));
    result.set(p.id, summary);
  }
  return result;
}
