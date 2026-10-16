/**
 * F4 — minimized, provenance-bearing analysis-input export
 * (docs/product-success/feature-contracts.md#f4).
 *
 * `buildExport` is PURE: given the protocol, the participant ledger and the
 * observation ledger it produces the same export (and digest) every time.
 *
 * What it reports — and what it refuses to:
 *   * results by measure × window × evidenceClass with `n` (distinct
 *     participants with a value); `mean`/`sd` only where n ≥ k AND
 *     n ≥ minimumObservations, otherwise the literal "suppressed";
 *   * denominators for the whole funnel with unknowns preserved ("unknown"
 *     when the invitation denominator was declared unknown — never 0);
 *   * completeness: attrition per stage, insufficient exposure (counted,
 *     never dropped), missingness per measure and window;
 *   * the correction history (superseded observations) without values;
 *   * claimEligibility: efficacy-metrics is WITHDRAWN in the public-claims
 *     registry and requires an external_report — nothing here changes it.
 *
 * It computes NO effect sizes, NO improvement percentages, NO equivalence
 * and NO per-learner values. The learner-private data policy forbids the
 * `research` purpose for per-learner records, so the export carries only
 * aggregates and (where needed) keyed pseudonym scope — never a learner id.
 *
 * k-suppression mirrors `@aivo/learning-analytics` cohorts.ts
 * (`K_ANONYMITY_MIN = 10`, suppression decided on DISTINCT PARTICIPANTS,
 * never on observation counts); that package is not a dependency of this
 * service, so the constant is pinned here with the same value.
 */
import { createHash } from "node:crypto";
import { MEASUREMENT_EVIDENCE_CLASSES, MEASUREMENT_PARTICIPANT_STAGES, MEASUREMENT_WINDOWS } from "@aivo/db";
import { canonicalize } from "@aivo/security";
import { STAGE_INDEX, reached, type ParticipantStage } from "./participants.js";
import { protocolMeasures, type ProtocolRow } from "./protocols.js";

/** Mirrors packages/learning-analytics/src/cohorts.ts K_ANONYMITY_MIN. */
export const K_ANONYMITY_MIN = 10;
/** M20 "≥8 independent observations" gate (packages/learning-analytics/src/metrics.ts). */
export const DEFAULT_MINIMUM_OBSERVATIONS = 8;
export const SUPPRESSED = "suppressed" as const;
export const EXPORT_ENGINE_VERSION = "measurement-export/1";

export interface ExportParticipant {
  id: string;
  pseudonym: string;
  stage: string;
  exit: string | null;
  exposure: unknown;
}

export interface ExportObservation {
  id: string;
  participantId: string;
  measureId: string;
  window: string;
  evidenceClass: string;
  value: number | null;
  missingReason: string | null;
  accommodations: unknown;
  supersededById: string | null;
  correctionIncidentKey: string | null;
  source: unknown;
  observedAt: Date | string;
  createdAt: Date | string;
}

export interface ExportInput {
  protocol: Pick<ProtocolRow, "id" | "version" | "measures" | "exposureDefinition" | "analysisPlan" | "invitationDenominatorKnown" | "activatedDigest">;
  participants: ExportParticipant[];
  observations: ExportObservation[];
  exportVersion: number;
  /** Requested k; never below K_ANONYMITY_MIN. */
  k?: number;
  minimumObservations?: number;
  pseudonymScope: string;
  generatedAt: string;
}

export type Denominators = {
  eligible: number;
  invited: number | "unknown";
  consented: number;
  enrolled: number;
  activated: number;
  assessed: number;
  retained: number;
  withdrawn: number;
  excluded: number;
  lostToFollowUp: number;
};

export interface ResultCell {
  measureId: string;
  window: string;
  evidenceClass: string;
  /** Distinct participants contributing a value. */
  n: number;
  /** Current (non-superseded) observations in the cell, with or without a value. */
  observations: number;
  missing: number;
  mean: number | typeof SUPPRESSED;
  sd: number | null | typeof SUPPRESSED;
  suppressed: boolean;
  suppressionReason: null | "below_k" | "below_minimum_observations";
  /** Participants in this cell below the declared exposure definition — counted, not dropped. */
  insufficientExposure: number;
  /** Participants in this cell who exited the protocol. */
  attrition: number;
  withAccommodations: number;
}

export interface MeasurementExport {
  exportVersion: number;
  denominators: Denominators;
  results: ResultCell[];
  completeness: {
    attrition: {
      total: number;
      byStage: Record<string, { reached: number; exitedAtStage: number }>;
      byExit: { withdrawn: number; excluded: number; lostToFollowUp: number };
    };
    insufficientExposure: {
      count: number;
      undetermined: number;
      definition: unknown;
    };
    missingness: Record<
      string,
      {
        observed: number;
        missing: number;
        participantsObserved: number;
        participantsWithoutObservation: number;
        missingReasons: Record<string, number>;
        byWindow: Record<string, { observed: number; missing: number }>;
      }
    >;
  };
  correctionHistory: Array<{
    observationId: string;
    supersededById: string;
    correctionIncidentKey: string | null;
    measureId: string;
    window: string;
    evidenceClass: string;
    correctedAt: string;
    reason: string | null;
  }>;
  claimEligibility: {
    efficacyMetrics: { status: "withdrawn"; requires: "external_report"; registry: "packages/public-claims-registry" };
  };
  provenance: {
    protocolVersion: number;
    protocolDigest: string | null;
    exportVersion: number;
    engineVersion: typeof EXPORT_ENGINE_VERSION;
    k: number;
    minimumObservations: number;
    pseudonymScope: string;
    generatedAt: string;
    minimization: string[];
  };
  digest: string;
}

function iso(d: Date | string): string {
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

function round(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

function exposureMeets(exposure: unknown): boolean | null {
  if (!exposure || typeof exposure !== "object") return null;
  const m = (exposure as Record<string, unknown>).meetsDefinition;
  return typeof m === "boolean" ? m : null;
}

/** Suppression is a property of the distinct-participant count, never of observation volume. */
export function suppressionReason(n: number, k: number, minimumObservations: number): ResultCell["suppressionReason"] {
  if (n < k) return "below_k";
  if (n < minimumObservations) return "below_minimum_observations";
  return null;
}

export function computeDenominators(participants: ExportParticipant[], invitationDenominatorKnown: boolean): Denominators {
  const at = (s: ParticipantStage) => participants.filter((p) => reached(p.stage, s)).length;
  // "unknown" is for invitations that happen outside the system — when at
  // least one participant is already tracked, the invited count is derivable
  // from the table regardless of the protocol flag.
  return {
    eligible: participants.length,
    invited: invitationDenominatorKnown || participants.length > 0 ? at("invited") : "unknown",
    consented: at("consented"),
    enrolled: at("enrolled"),
    activated: at("activated"),
    assessed: at("assessed"),
    retained: at("retained"),
    withdrawn: participants.filter((p) => p.exit === "withdrawn").length,
    excluded: participants.filter((p) => p.exit === "excluded").length,
    lostToFollowUp: participants.filter((p) => p.exit === "lost_to_follow_up").length,
  };
}

export function buildExport(input: ExportInput): MeasurementExport {
  const k = Math.max(K_ANONYMITY_MIN, Number.isInteger(input.k) ? (input.k as number) : K_ANONYMITY_MIN);
  const minimumObservations = Math.max(
    1,
    Number.isInteger(input.minimumObservations) ? (input.minimumObservations as number) : DEFAULT_MINIMUM_OBSERVATIONS,
  );
  const participants = [...input.participants].sort((a, b) => a.id.localeCompare(b.id));
  const byParticipant = new Map(participants.map((p) => [p.id, p]));
  const measures = protocolMeasures(input.protocol);
  const measureIds = measures.map((m) => m.measureId);

  const sorted = [...input.observations].sort((a, b) => a.id.localeCompare(b.id));
  const current = sorted.filter((o) => !o.supersededById && byParticipant.has(o.participantId));

  // ---- results: measure × window × evidenceClass ----
  const results: ResultCell[] = [];
  for (const measureId of measureIds) {
    for (const window of MEASUREMENT_WINDOWS) {
      for (const evidenceClass of MEASUREMENT_EVIDENCE_CLASSES) {
        const cell = current.filter((o) => o.measureId === measureId && o.window === window && o.evidenceClass === evidenceClass);
        if (cell.length === 0) continue;
        const valued = cell.filter((o) => typeof o.value === "number" && Number.isFinite(o.value));
        // One value per participant per cell: the latest observed (then latest recorded) wins.
        const latest = new Map<string, ExportObservation>();
        for (const o of valued) {
          const prev = latest.get(o.participantId);
          if (!prev || iso(o.observedAt) > iso(prev.observedAt) || (iso(o.observedAt) === iso(prev.observedAt) && iso(o.createdAt) > iso(prev.createdAt))) {
            latest.set(o.participantId, o);
          }
        }
        const values = [...latest.keys()].sort().map((pid) => latest.get(pid)!.value as number);
        const n = values.length;
        const reason = suppressionReason(n, k, minimumObservations);
        let mean: number | typeof SUPPRESSED = SUPPRESSED;
        let sd: number | null | typeof SUPPRESSED = SUPPRESSED;
        if (!reason) {
          const m = values.reduce((a, b) => a + b, 0) / n;
          mean = round(m);
          sd = n > 1 ? round(Math.sqrt(values.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - 1))) : null;
        }
        const cellParticipants = [...new Set(cell.map((o) => o.participantId))].map((pid) => byParticipant.get(pid)!);
        results.push({
          measureId,
          window,
          evidenceClass,
          n,
          observations: cell.length,
          missing: cell.length - valued.length,
          mean,
          sd,
          suppressed: reason !== null,
          suppressionReason: reason,
          insufficientExposure: cellParticipants.filter((p) => exposureMeets(p.exposure) === false).length,
          attrition: cellParticipants.filter((p) => !!p.exit).length,
          withAccommodations: cell.filter((o) => Array.isArray(o.accommodations) && o.accommodations.length > 0).length,
        });
      }
    }
  }

  // ---- denominators ----
  const denominators = computeDenominators(participants, !!input.protocol.invitationDenominatorKnown);

  // ---- completeness ----
  const byStage: Record<string, { reached: number; exitedAtStage: number }> = {};
  for (const s of MEASUREMENT_PARTICIPANT_STAGES) {
    byStage[s] = {
      reached: participants.filter((p) => reached(p.stage, s)).length,
      exitedAtStage: participants.filter((p) => !!p.exit && STAGE_INDEX[p.stage as ParticipantStage] === STAGE_INDEX[s]).length,
    };
  }
  const missingness: MeasurementExport["completeness"]["missingness"] = {};
  for (const measureId of measureIds) {
    const obs = current.filter((o) => o.measureId === measureId);
    const observed = obs.filter((o) => typeof o.value === "number").length;
    const missingReasons: Record<string, number> = {};
    const byWindow: Record<string, { observed: number; missing: number }> = {};
    for (const o of obs) {
      const w = (byWindow[o.window] ??= { observed: 0, missing: 0 });
      if (typeof o.value === "number") w.observed += 1;
      else {
        w.missing += 1;
        const r = o.missingReason ?? "unspecified";
        missingReasons[r] = (missingReasons[r] ?? 0) + 1;
      }
    }
    const participantsObserved = new Set(obs.filter((o) => typeof o.value === "number").map((o) => o.participantId)).size;
    const enrolledOrBeyond = participants.filter((p) => reached(p.stage, "enrolled"));
    missingness[measureId] = {
      observed,
      missing: obs.length - observed,
      participantsObserved,
      participantsWithoutObservation: enrolledOrBeyond.filter((p) => !obs.some((o) => o.participantId === p.id && typeof o.value === "number")).length,
      missingReasons: Object.fromEntries(Object.entries(missingReasons).sort(([a], [b]) => a.localeCompare(b))),
      byWindow: Object.fromEntries(Object.entries(byWindow).sort(([a], [b]) => a.localeCompare(b))),
    };
  }
  const completeness: MeasurementExport["completeness"] = {
    attrition: {
      total: participants.filter((p) => !!p.exit).length,
      byStage,
      byExit: { withdrawn: denominators.withdrawn, excluded: denominators.excluded, lostToFollowUp: denominators.lostToFollowUp },
    },
    insufficientExposure: {
      count: participants.filter((p) => exposureMeets(p.exposure) === false).length,
      undetermined: participants.filter((p) => exposureMeets(p.exposure) === null).length,
      definition: input.protocol.exposureDefinition ?? {},
    },
    missingness,
  };

  // ---- correction history (lineage only; never values) ----
  const byId = new Map(sorted.map((o) => [o.id, o]));
  const correctionHistory: MeasurementExport["correctionHistory"] = sorted
    .filter((o) => !!o.supersededById)
    .map((o) => {
      const next = byId.get(o.supersededById as string);
      const corr = next && next.source && typeof next.source === "object" ? (next.source as Record<string, any>).correction : undefined;
      return {
        observationId: o.id,
        supersededById: o.supersededById as string,
        correctionIncidentKey: next?.correctionIncidentKey ?? null,
        measureId: o.measureId,
        window: o.window,
        evidenceClass: o.evidenceClass,
        correctedAt: next ? iso(next.createdAt) : iso(o.createdAt),
        reason: corr && typeof corr.reason === "string" ? corr.reason : null,
      };
    });

  const claimEligibility: MeasurementExport["claimEligibility"] = {
    efficacyMetrics: { status: "withdrawn", requires: "external_report", registry: "packages/public-claims-registry" },
  };
  const provenance: MeasurementExport["provenance"] = {
    protocolVersion: input.protocol.version,
    protocolDigest: input.protocol.activatedDigest ?? null,
    exportVersion: input.exportVersion,
    engineVersion: EXPORT_ENGINE_VERSION,
    k,
    minimumObservations,
    pseudonymScope: input.pseudonymScope,
    generatedAt: input.generatedAt,
    minimization: [
      "aggregates only; no per-learner values",
      `cells with fewer than k=${k} distinct participants are suppressed`,
      `cells with fewer than ${minimumObservations} distinct participants are suppressed`,
      "learner ids replaced by keyed pseudonym scope; no pseudonym roster emitted",
      "no effect sizes, improvement percentages or equivalence claims computed",
    ],
  };
  const digest = createHash("sha256").update(canonicalize({ results, denominators, completeness })).digest("hex");
  return { exportVersion: input.exportVersion, denominators, results, completeness, correctionHistory, claimEligibility, provenance, digest };
}
