/**
 * Model-program governance contracts (Model Training Operationalization,
 * Phases 2–4). The shared vocabulary between the training-governance domain
 * (packages/db migration 0214), the campaign service (model-serving-svc) and
 * the training runner (ml/).
 *
 * Invariants enforced by shape:
 * - A campaign names exactly one PLANNED family member — a reserved id in
 *   AIVO_MODEL_FAMILY is not buildable until MODEL_FAMILY_PLAN.md is amended
 *   and the id moves into PLANNED_MODEL_FAMILY_MEMBERS.
 * - The campaign state machine is a closed transition map; both the TS and
 *   Python enforcement restate it, and both pin the SAME canonical digest so
 *   drift on either side fails that side's own suite.
 * - Dataset manifests, reports and approvals are content-addressed; nothing
 *   here represents an approval as anything but a dated human decision.
 */

import { AIVO_MODEL_FAMILY, type AivoModelId } from "./model-plane.js";

/* ------------------------- Planned family members ---------------------- */

/**
 * The subset of AIVO_MODEL_FAMILY with an approved role, data plan and eval
 * plan (docs/aivo-model-program/MODEL_FAMILY_PLAN.md). Everything else in
 * the family tuple is a RESERVED name: campaign creation refuses it.
 */
export const PLANNED_MODEL_FAMILY_MEMBERS = [
  "aivo-educore",
  "aivo-embed",
  "aivo-kt",
  "aivo-policy",
] as const;
export type PlannedModelFamilyMember = (typeof PLANNED_MODEL_FAMILY_MEMBERS)[number];

/** Compile-time containment proof: every planned member is a family id. */
type _PlannedIsFamily = PlannedModelFamilyMember extends AivoModelId ? true : never;
const _plannedIsFamily: _PlannedIsFamily = true;
void _plannedIsFamily;
void AIVO_MODEL_FAMILY;

/* --------------------------- Training sources -------------------------- */

/**
 * Exactly one class per source; the class decides which evidence columns
 * are mandatory (docs/aivo-model-program/DATA_RIGHTS_PLAN.md §2).
 */
export const TRAINING_SOURCE_CLASSES = [
  "synchronized_curriculum",
  "repository_owned",
  "open_license",
  "commercial_grant",
  "learner_interaction",
  "synthetic",
] as const;
export type TrainingSourceClass = (typeof TRAINING_SOURCE_CLASSES)[number];

/** Reviewer states a synthetic training item may carry. */
export const SYNTHETIC_REVIEWER_STATES = ["unreviewed", "approved", "rejected"] as const;
export type SyntheticReviewerState = (typeof SYNTHETIC_REVIEWER_STATES)[number];

/** Safety verdicts a synthetic training item may carry. */
export const SYNTHETIC_SAFETY_VERDICTS = ["pass", "fail", "unreviewed"] as const;
export type SyntheticSafetyVerdict = (typeof SYNTHETIC_SAFETY_VERDICTS)[number];

/* --------------------------- Dataset manifests ------------------------- */

export const TRAINING_MANIFEST_STATUSES = [
  "draft",
  "built",
  "approved",
  "rejected",
  "superseded",
] as const;
export type TrainingManifestStatus = (typeof TRAINING_MANIFEST_STATUSES)[number];

/** Report kinds every buildable manifest version must carry. */
export const TRAINING_REPORT_KINDS = [
  "dedup",
  "contamination",
  "quality",
  "pii",
  "distribution",
] as const;
export type TrainingReportKind = (typeof TRAINING_REPORT_KINDS)[number];

export const TRAINING_REPORT_STATUSES = ["clean", "findings", "resolved", "failed"] as const;
export type TrainingReportStatus = (typeof TRAINING_REPORT_STATUSES)[number];

/* ----------------------------- Base models ----------------------------- */

export const BASE_MODEL_STATUSES = ["candidate", "evaluating", "approved", "rejected"] as const;
export type BaseModelStatus = (typeof BASE_MODEL_STATUSES)[number];

/* ------------------------------ Campaigns ------------------------------ */

export const TRAINING_CAMPAIGN_TRACKS = ["track-a", "track-b"] as const;
export type TrainingCampaignTrack = (typeof TRAINING_CAMPAIGN_TRACKS)[number];

/** Which role a dataset manifest plays inside one campaign. */
export const CAMPAIGN_MANIFEST_ROLES = [
  "pretrain",
  "sft",
  "preference",
  "distillation",
  "evaluation",
] as const;
export type CampaignManifestRole = (typeof CAMPAIGN_MANIFEST_ROLES)[number];

export const TRAINING_CAMPAIGN_STATES = [
  "draft",
  "approved",
  "queued",
  "running",
  "checkpointed",
  "completed",
  "failed",
  "evaluating",
  "qualified",
  "rejected",
  "registered",
  "shadow",
  "staging",
  "canary",
  "production",
  "cancelled",
] as const;
export type TrainingCampaignState = (typeof TRAINING_CAMPAIGN_STATES)[number];

/**
 * The CLOSED transition map. `canary → staging` and `production → canary`
 * are the rollback demotions the SLO halt uses; `rejected` and `cancelled`
 * are terminal; `production` can only ever demote.
 */
export const TRAINING_CAMPAIGN_TRANSITIONS: Readonly<
  Record<TrainingCampaignState, readonly TrainingCampaignState[]>
> = {
  draft: ["approved", "cancelled"],
  approved: ["queued", "cancelled"],
  queued: ["running", "cancelled"],
  running: ["checkpointed", "completed", "failed", "cancelled"],
  checkpointed: ["running", "failed", "cancelled"],
  completed: ["evaluating"],
  failed: ["queued", "cancelled"],
  evaluating: ["qualified", "rejected"],
  qualified: ["registered", "cancelled"],
  registered: ["shadow", "cancelled"],
  shadow: ["staging", "cancelled"],
  staging: ["canary", "cancelled"],
  canary: ["production", "staging", "cancelled"],
  production: ["canary"],
  rejected: [],
  cancelled: [],
} as const;

/**
 * Canonical digest of the transition map (sorted keys, sorted target
 * arrays, compact JSON). The Python enforcement pins the SAME constant, so
 * either side drifting from the shared machine fails its own tests.
 */
export const TRAINING_CAMPAIGN_TRANSITIONS_DIGEST =
  "sha256:dd7314b96b0080c51b66fbfc72ec11c48d621cf83d9f1d3e81650fbf43778abf";

export function isCampaignTransitionAllowed(
  from: TrainingCampaignState,
  to: TrainingCampaignState,
): boolean {
  return (TRAINING_CAMPAIGN_TRANSITIONS[from] ?? []).includes(to);
}

/** States a runner may hold a lease in. */
export const CAMPAIGN_RUNNER_STATES = ["running", "checkpointed"] as const;

/** Terminal states — no transition leaves them except production's demotion. */
export const CAMPAIGN_TERMINAL_STATES = ["rejected", "cancelled"] as const;

/* ------------------------------- Records ------------------------------- */

/** A training-source row as the governance APIs expose it. */
export interface TrainingSourceRecord {
  sourceKey: string;
  sourceClass: TrainingSourceClass;
  title: string;
  rightsHolder: string;
  licenseIdentifier: string;
  /** Frozen license evidence (identifier, url, retrievedAt, textSha256, …). */
  licenseSnapshot: Record<string, unknown>;
  agreementReference?: string;
  tombstoned: boolean;
}

/** A dataset-manifest version as the governance APIs expose it. */
export interface TrainingDatasetManifestRecord {
  manifestId: string;
  datasetName: string;
  version: number;
  /** `sha256:<hex>` over the canonical manifest document. */
  manifestDigest: string;
  dataOrigin: "real" | "synthetic" | "mixed";
  status: TrainingManifestStatus;
  containsRevokedSource: boolean;
}

/** A training campaign as the governance APIs expose it. */
export interface TrainingCampaignRecord {
  campaignId: string;
  campaignName: string;
  familyMember: PlannedModelFamilyMember;
  modelVersion: string;
  track: TrainingCampaignTrack;
  status: TrainingCampaignState;
  /** `sha256:<hex>` over the pinned TrainingConfig document. */
  configDigest: string;
  evalSuiteVersion: string;
  /** Git commit SHA the runner must execute. */
  codeSha: string;
  baseModelRef?: string;
}
