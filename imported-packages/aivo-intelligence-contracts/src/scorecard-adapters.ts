/**
 * Scorecard reconciliation (Workstream A8, GL-A8-6).
 *
 * Three scorecard systems grew independently, each for a genuinely
 * different evaluation:
 *   - contracts `ModelScorecardRef` — the model-plane deployment
 *     justification (what a binding cites);
 *   - mastery `model_scorecards` (Drizzle) — KT calibration metrics
 *     (Brier/ECE/AUC) with pass/thresholds per stage;
 *   - ai-svc certification v2 — a SEALED agent behavioral certification
 *     bound to image digests + prompt versions.
 *
 * Merging them into one table would flatten three real eval types. The
 * reconciliation instead declares `ModelScorecardRef` the CANONICAL
 * interchange shape and projects the other two into it — honestly. A field
 * a source cannot supply is reported as an `unmappable` reason, never
 * invented; a source whose modelId is outside AIVO_MODEL_FAMILY does not
 * become a fake model-plane ref. The result: any consumer (the
 * deployment-binding gate, an audit) reads all three through one vocabulary
 * and sees exactly what each cannot express.
 */
import { AIVO_MODEL_FAMILY, type AivoModelId, type ModelScorecardRef } from "./model-plane.js";

export interface ScorecardProjection {
  /** The canonical ref when the source maps cleanly; null otherwise. */
  ref: ModelScorecardRef | null;
  /** Fields the source could not supply (empty when ref is non-null). */
  unmappable: string[];
  /** Provenance: which system the projection came from. */
  source: "mastery" | "agent-cert";
}

function isAivoModelId(id: string): id is AivoModelId {
  return (AIVO_MODEL_FAMILY as readonly string[]).includes(id);
}

/** Mastery `model_scorecards` row → canonical ref. */
export interface MasteryScorecardRow {
  id: string;
  modelId: string;
  modelVersion: string;
  datasetVersion?: string | null;
  dataOrigin?: string | null;
  evaluatedAt: string;
  passed: boolean;
}

export function projectMasteryScorecard(row: MasteryScorecardRow): ScorecardProjection {
  const unmappable: string[] = [];
  // Mastery scorecards name internal model ids ("mastery-bkt", "mastery-dkt")
  // that are NOT model-plane family ids — the KT calibration plane and the
  // served-model plane are distinct. Say so; do not fake a family id.
  if (!isAivoModelId(row.modelId)) {
    unmappable.push(`modelId:${row.modelId} is not an AIVO_MODEL_FAMILY id`);
  }
  // Mastery calibration is measured on real learner evidence; the column may
  // still be absent on legacy rows, which is an honest gap, not "real".
  if (!row.dataOrigin) unmappable.push("dataOrigin:not recorded");
  if (!row.datasetVersion) unmappable.push("datasetManifestIds:no datasetVersion");
  if (unmappable.length > 0) {
    return { ref: null, unmappable, source: "mastery" };
  }
  return {
    ref: {
      scorecardId: row.id,
      modelId: row.modelId as AivoModelId,
      modelVersion: row.modelVersion,
      evaluatedAt: row.evaluatedAt,
      dataOrigin: row.dataOrigin as ModelScorecardRef["dataOrigin"],
      datasetManifestIds: [row.datasetVersion as string],
    },
    unmappable: [],
    source: "mastery",
  };
}

/** ai-svc certification v2 scorecard → canonical ref. */
export interface AgentCertScorecard {
  schemaVersion: number;
  status: string;
  provider?: { name?: string; model?: string };
  gitSha?: string | null;
  createdAt?: string | null;
  corpusSha256?: string | null;
}

export function projectAgentCertScorecard(card: AgentCertScorecard): ScorecardProjection {
  const unmappable: string[] = [];
  // The agent cert binds an IMAGE + prompt behavioral eval, not a single
  // AIVO_MODEL_FAMILY artifact — provider.model is a hosted-provider id.
  const providerModel = card.provider?.model ?? "";
  if (!isAivoModelId(providerModel)) {
    unmappable.push(`modelId:agent cert provider.model "${providerModel}" is not a family id`);
  }
  // A behavioral certification has no eval-DATA origin the way a metric
  // scorecard does, and no dataset manifest — its reproducibility anchor is
  // the corpus/scenario hashes, a different provenance model.
  unmappable.push("dataOrigin:agent certification has no eval-data origin");
  unmappable.push("datasetManifestIds:agent certification uses corpus/scenario hashes");
  if (!card.gitSha) unmappable.push("provenance:gitSha absent");
  // Agent certifications never project to a model-plane ref — they certify
  // a different thing. The projection surfaces exactly WHY, so the two
  // planes stay legibly separate instead of silently divergent.
  return { ref: null, unmappable, source: "agent-cert" };
}

/**
 * A reconciliation summary over a batch of source scorecards: how many of
 * each system project cleanly to the canonical ref, and the reasons the
 * rest cannot. This is the "one view" the gap asks for — not a merged
 * table, but a single vocabulary that names every divergence.
 */
export interface ScorecardReconciliation {
  canonicalShape: "ModelScorecardRef";
  mastery: { total: number; projected: number };
  agentCert: { total: number; projected: number };
  projections: ScorecardProjection[];
}

export function reconcileScorecards(
  masteryRows: MasteryScorecardRow[],
  agentCerts: AgentCertScorecard[],
): ScorecardReconciliation {
  const projections: ScorecardProjection[] = [
    ...masteryRows.map(projectMasteryScorecard),
    ...agentCerts.map(projectAgentCertScorecard),
  ];
  const masteryProjected = projections.filter(
    (p) => p.source === "mastery" && p.ref !== null,
  ).length;
  const agentProjected = projections.filter(
    (p) => p.source === "agent-cert" && p.ref !== null,
  ).length;
  return {
    canonicalShape: "ModelScorecardRef",
    mastery: { total: masteryRows.length, projected: masteryProjected },
    agentCert: { total: agentCerts.length, projected: agentProjected },
    projections,
  };
}
