/**
 * F4 — outcome observations (docs/product-success/feature-contracts.md#f4).
 *
 *   * idempotent on `observationKey`;
 *   * the evidence class is kept (independent | supported | barrier |
 *     unassessed); accommodations are stored and NEVER invalidate a measure;
 *   * values are nullable with a `missingReason`;
 *   * a correction never edits a row: it inserts a NEW observation and sets
 *     `supersededById` on the old one, carrying the correction incident key
 *     so the export's correction history is reproducible.
 *
 * Mapping from the mastery ledger (`mastery_observations`): an answer with
 * `access_barrier` is `barrier`, one with `supported` is `supported`, the
 * rest are `independent`. A model grading its own teaching is never
 * promoted to independent verification by this module — the class the
 * owner ledger recorded is the class kept.
 */
import { and, asc, eq } from "drizzle-orm";
import { MEASUREMENT_EVIDENCE_CLASSES, MEASUREMENT_WINDOWS, measurementObservations } from "@aivo/db";
import { KEY_RE, MeasurementConflict, UUID_RE, invalid, notFound } from "./errors.js";
import { getParticipant } from "./participants.js";
import { protocolMeasures, type ProtocolRow } from "./protocols.js";

export type ObservationRow = typeof measurementObservations.$inferSelect;
export type EvidenceClass = (typeof MEASUREMENT_EVIDENCE_CLASSES)[number];
export type MeasurementWindow = (typeof MEASUREMENT_WINDOWS)[number];

export const OBSERVATION_SOURCE_KINDS = ["mastery_observation", "probe", "external"] as const;

export function isEvidenceClass(v: unknown): v is EvidenceClass {
  return typeof v === "string" && (MEASUREMENT_EVIDENCE_CLASSES as readonly string[]).includes(v);
}
export function isWindow(v: unknown): v is MeasurementWindow {
  return typeof v === "string" && (MEASUREMENT_WINDOWS as readonly string[]).includes(v);
}

/** mastery_observations.{supported, access_barrier} → evidence class. */
export function evidenceClassFromMasteryObservation(o: { supported?: boolean | null; accessBarrier?: boolean | null }): EvidenceClass {
  if (o.accessBarrier) return "barrier";
  if (o.supported) return "supported";
  return "independent";
}

export interface ObservationInput {
  participantId: string;
  measureId: string;
  window: MeasurementWindow;
  observationKey: string;
  evidenceClass: EvidenceClass;
  assessmentVersion?: string | null;
  value?: number | null;
  missingReason?: string | null;
  accommodations?: string[];
  source: { kind: string; ref?: string; [k: string]: unknown };
  observedAt: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function validateObservationInput(o: unknown, i: number, measureIds: Set<string>): string[] {
  const f: string[] = [];
  const at = (k: string) => `observations[${i}].${k}`;
  if (!isPlainObject(o)) return [`observations[${i}]`];
  if (typeof o.participantId !== "string" || !UUID_RE.test(o.participantId)) f.push(at("participantId"));
  if (typeof o.measureId !== "string" || !measureIds.has(o.measureId)) f.push(at("measureId"));
  if (!isWindow(o.window)) f.push(at("window"));
  if (typeof o.observationKey !== "string" || !KEY_RE.test(o.observationKey)) f.push(at("observationKey"));
  if (!isEvidenceClass(o.evidenceClass)) f.push(at("evidenceClass"));
  if (o.assessmentVersion !== undefined && o.assessmentVersion !== null && typeof o.assessmentVersion !== "string") f.push(at("assessmentVersion"));
  const hasValue = typeof o.value === "number" && Number.isFinite(o.value);
  if (o.value !== undefined && o.value !== null && !hasValue) f.push(at("value"));
  if (!hasValue && (typeof o.missingReason !== "string" || !o.missingReason.trim())) f.push(at("missingReason"));
  if (o.accommodations !== undefined && (!Array.isArray(o.accommodations) || o.accommodations.some((a) => typeof a !== "string"))) {
    f.push(at("accommodations"));
  }
  if (!isPlainObject(o.source) || typeof o.source.kind !== "string" || !o.source.kind) f.push(at("source"));
  if (typeof o.observedAt !== "string" || Number.isNaN(Date.parse(o.observedAt))) f.push(at("observedAt"));
  return f;
}

/**
 * Record a batch; replays (same observationKey) are counted as duplicates.
 * Every participant must belong to the protocol (otherwise the batch is
 * refused as a whole — no partial writes across a bad reference).
 */
export async function recordObservations(
  db: any,
  protocol: ProtocolRow,
  inputs: ObservationInput[],
  recordedBy: string,
): Promise<{ recorded: number; duplicates: number; observations: Array<{ observationId: string; observationKey: string; replayed: boolean }> }> {
  if (!Array.isArray(inputs) || inputs.length === 0) throw invalid("observations[] is required", ["observations"]);
  const measureIds = new Set(protocolMeasures(protocol).map((m) => m.measureId));
  const fields = inputs.flatMap((o, i) => validateObservationInput(o, i, measureIds));
  if (fields.length) throw invalid("observations are invalid", fields);
  const participantIds = [...new Set(inputs.map((o) => o.participantId))];
  for (const pid of participantIds) {
    const p = await getParticipant(db, protocol.id, pid);
    if (!p) throw notFound("PARTICIPANT_NOT_FOUND", `participant ${pid} is not in this protocol`);
  }
  let recorded = 0;
  let duplicates = 0;
  const out: Array<{ observationId: string; observationKey: string; replayed: boolean }> = [];
  for (const o of inputs) {
    const hasValue = typeof o.value === "number" && Number.isFinite(o.value);
    const inserted = await db
      .insert(measurementObservations)
      .values({
        protocolId: protocol.id,
        participantId: o.participantId,
        measureId: o.measureId,
        window: o.window,
        observationKey: o.observationKey,
        evidenceClass: o.evidenceClass,
        assessmentVersion: o.assessmentVersion ?? null,
        value: hasValue ? o.value : null,
        missingReason: hasValue ? null : (o.missingReason ?? null),
        accommodations: o.accommodations ?? [],
        source: { ...o.source, recordedBy },
        observedAt: new Date(o.observedAt),
      })
      .onConflictDoNothing({ target: measurementObservations.observationKey })
      .returning();
    if (inserted[0]) {
      recorded += 1;
      out.push({ observationId: inserted[0].id, observationKey: o.observationKey, replayed: false });
    } else {
      duplicates += 1;
      const [existing] = await db
        .select({ id: measurementObservations.id })
        .from(measurementObservations)
        .where(eq(measurementObservations.observationKey, o.observationKey))
        .limit(1);
      out.push({ observationId: existing?.id ?? "", observationKey: o.observationKey, replayed: true });
    }
  }
  return { recorded, duplicates, observations: out };
}

export async function getObservation(db: any, protocolId: string, observationId: string): Promise<ObservationRow | null> {
  if (!UUID_RE.test(observationId)) return null;
  const [row] = await db
    .select()
    .from(measurementObservations)
    .where(and(eq(measurementObservations.protocolId, protocolId), eq(measurementObservations.id, observationId)))
    .limit(1);
  return row ?? null;
}

export async function listObservations(db: any, protocolId: string): Promise<ObservationRow[]> {
  return db
    .select()
    .from(measurementObservations)
    .where(eq(measurementObservations.protocolId, protocolId))
    .orderBy(asc(measurementObservations.createdAt), asc(measurementObservations.id));
}

export interface CorrectionInput {
  value?: number | null;
  missingReason?: string | null;
  incidentKey: string;
  reason: string;
}

/**
 * Correct by supersession: a NEW row (lineage via `supersededById` on the
 * old one, `correctionIncidentKey` on the new one). Idempotent on the
 * incident key for the same observation.
 */
export async function correctObservation(
  db: any,
  protocol: ProtocolRow,
  observationId: string,
  input: CorrectionInput,
  actorId: string,
): Promise<{ superseded: ObservationRow; observation: ObservationRow; replayed: boolean }> {
  const fields: string[] = [];
  if (typeof input.incidentKey !== "string" || !KEY_RE.test(input.incidentKey)) fields.push("incidentKey");
  if (typeof input.reason !== "string" || !input.reason.trim()) fields.push("reason");
  const hasValue = typeof input.value === "number" && Number.isFinite(input.value);
  if (input.value !== undefined && input.value !== null && !hasValue) fields.push("value");
  if (!hasValue && (typeof input.missingReason !== "string" || !input.missingReason.trim())) fields.push("missingReason");
  if (fields.length) throw invalid("correction is invalid", fields);

  const old = await getObservation(db, protocol.id, observationId);
  if (!old) throw notFound("OBSERVATION_NOT_FOUND", "observation not found");
  if (old.supersededById) {
    const [replay] = await db
      .select()
      .from(measurementObservations)
      .where(eq(measurementObservations.id, old.supersededById))
      .limit(1);
    if (replay && replay.correctionIncidentKey === input.incidentKey) {
      return { superseded: old, observation: replay, replayed: true };
    }
    throw new MeasurementConflict("OBSERVATION_SUPERSEDED", `observation already superseded by ${old.supersededById}`);
  }
  const now = new Date();
  const source = isPlainObject(old.source) ? old.source : {};
  return db.transaction(async (tx: any) => {
    const [created] = await tx
      .insert(measurementObservations)
      .values({
        protocolId: old.protocolId,
        participantId: old.participantId,
        measureId: old.measureId,
        window: old.window,
        observationKey: `${old.observationKey}#corr:${input.incidentKey}`,
        evidenceClass: old.evidenceClass,
        assessmentVersion: old.assessmentVersion,
        value: hasValue ? input.value : null,
        missingReason: hasValue ? null : (input.missingReason ?? null),
        accommodations: old.accommodations,
        source: {
          ...source,
          correction: { supersedes: old.id, incidentKey: input.incidentKey, reason: input.reason.trim(), actorId, correctedAt: now.toISOString() },
        },
        observedAt: old.observedAt,
        correctionIncidentKey: input.incidentKey,
      })
      .onConflictDoNothing({ target: measurementObservations.observationKey })
      .returning();
    if (!created) {
      throw new MeasurementConflict("OBSERVATION_SUPERSEDED", "a correction with this incidentKey already exists for this observation");
    }
    const [superseded] = await tx
      .update(measurementObservations)
      .set({ supersededById: created.id })
      .where(and(eq(measurementObservations.id, old.id), eq(measurementObservations.supersededById, old.supersededById ?? null) as any))
      .returning();
    if (!superseded) throw new MeasurementConflict("OBSERVATION_SUPERSEDED", "observation changed concurrently");
    return { superseded, observation: created, replayed: false };
  });
}
