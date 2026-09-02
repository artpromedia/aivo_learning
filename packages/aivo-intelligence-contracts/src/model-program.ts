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

/**
 * CLOSED classification vocabulary of training-source cards (CC-11) — the
 * only vocabulary a rights decision may use. Twin literal of
 * SOURCE_CARD_CLASSIFICATIONS in @aivo/curriculum-source-contract (the
 * packages cannot import each other); both pin the same digest.
 * `TRAINING_CANDIDATE` alone passes the generative training gate;
 * `REFERENCE_OR_RAG_ONLY` and `EVALUATION_ONLY` never can.
 */
export const SOURCE_CARD_CLASSIFICATIONS = [
  "TRAINING_CANDIDATE",
  "REFERENCE_OR_RAG_ONLY",
  "KT_POLICY_RESEARCH_CANDIDATE",
  "EVALUATION_ONLY",
  "HOLD_RIGHTS_UNCLEAR",
  "REJECTED",
] as const;
export type SourceCardClassification = (typeof SOURCE_CARD_CLASSIFICATIONS)[number];

/** sha256 over JSON.stringify(SOURCE_CARD_CLASSIFICATIONS) — pinned by both packages and the Python twin. */
export const SOURCE_CARD_CLASSIFICATIONS_DIGEST =
  "sha256:82d639bc7019d6a6e6d18c59587ef2dd632abc3ab9f24bd0c24c4b38e4ec268e";

/** Registry states of one source-card revision (derived from its signed decision events). */
export const SOURCE_CARD_STATES = [
  "awaiting_review",
  "pending_second_approval",
  "decided",
  "superseded",
  "revoked",
] as const;
export type SourceCardState = (typeof SOURCE_CARD_STATES)[number];

/**
 * Source classes whose content is EXTERNALLY sourced: each must name the
 * training-source card it rests on (provenance.sourceCardId + sourceCardVersion)
 * and cannot enter a manifest unless that card chain is a decided, unrevoked
 * TRAINING_CANDIDATE (migration 0250 manifest gate). repository_owned /
 * synthetic / learner_interaction keep their existing evidence paths.
 */
export const CARD_GATED_SOURCE_CLASSES = [
  "open_license",
  "commercial_grant",
  "synchronized_curriculum",
] as const satisfies readonly TrainingSourceClass[];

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
  /**
   * The training-source card (CC-11) this row rests on — REQUIRED for
   * CARD_GATED_SOURCE_CLASSES (mirrors provenance.sourceCardId/Version and
   * the current card revision's registry state). Absent for classes that
   * rest on their own evidence (repository_owned, synthetic, learner_interaction).
   */
  sourceCardId?: string;
  sourceCardVersion?: string;
  /** `sha256:<hex>` over the card FACTS the current decisions bind to. */
  sourceCardDigest?: string;
  sourceCardState?: SourceCardState;
  /** Classification in force on the current card revision (undefined while awaiting review). */
  sourceCardClassification?: SourceCardClassification;
  /** True only for a decided, unrevoked TRAINING_CANDIDATE card chain. */
  trainingEligible?: boolean;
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

/* ---------------------- Evaluation registry (CC-22) --------------------- */

/**
 * The four content stores. Each has its OWN principal, key prefix and
 * credential names (ml/src/aivo_ml/evals/registry.py STORE_IDENTITIES;
 * ml/evals/registry/stores.json); cross-use is refused in code.
 */
export const EVALUATION_STORE_KINDS = ["training", "generation", "retrieval", "evaluation"] as const;
export type EvaluationStoreKind = (typeof EVALUATION_STORE_KINDS)[number];

/** Registry status of one frozen suite version. */
export const EVALUATION_SUITE_STATUSES = ["registered", "superseded", "revoked"] as const;
export type EvaluationSuiteStatus = (typeof EVALUATION_SUITE_STATUSES)[number];

/** Where a suite's items come from. Committed probes / synthetic seeds prove harness shape only. */
export const EVALUATION_ITEM_BANK_KINDS = [
  "committed-probes",
  "synthetic-seed",
  "public-benchmark",
  "private-holdout",
] as const;
export type EvaluationItemBankKind = (typeof EVALUATION_ITEM_BANK_KINDS)[number];

/** What a fingerprint describes; `canary` lives only under the isolated attack-asset class. */
export const EVALUATION_ITEM_KINDS = [
  "item",
  "answer",
  "paraphrase",
  "retrieval_document",
  "synthetic_prompt",
  "canary",
] as const;
export type EvaluationItemKind = (typeof EVALUATION_ITEM_KINDS)[number];

/** A public benchmark enters the registry only as a decided, unrevoked EVALUATION_ONLY card with a fingerprint index. */
export const BENCHMARK_ADMISSION_STATES = [
  "candidate",
  "awaiting_rights_decision",
  "admitted",
  "rejected",
] as const;
export type BenchmarkAdmissionState = (typeof BENCHMARK_ADMISSION_STATES)[number];

/** Three distinct people: educator author, a different reviewer, a release approver. */
export const HOLDOUT_AUTHOR_ROLES = ["educator", "special-education-reviewer"] as const;
export const HOLDOUT_REVIEWER_ROLES = [
  "educator",
  "special-education-reviewer",
  "curriculum-lead",
] as const;
export const HOLDOUT_APPROVER_ROLES = ["evaluation-release-approver"] as const;
export const HOLDOUT_ITEM_STATUSES = [
  "drafted",
  "reviewed",
  "approved",
  "released",
  "withdrawn",
] as const;
export type HoldoutItemStatus = (typeof HOLDOUT_ITEM_STATUSES)[number];

/** Coverage of the private-holdout SPEC; only PASS means every cell is met. */
export const HOLDOUT_COVERAGE_STATUSES = ["PASS", "HOLD", "BLOCKED_REAL_ENV"] as const;
export type HoldoutCoverageStatus = (typeof HOLDOUT_COVERAGE_STATUSES)[number];

/** What the contamination firewall screens. */
export const CONTAMINATION_CHECK_SUBJECTS = [
  "dataset_release",
  "generation_prompt",
  "retrieval_index",
] as const;
export type ContaminationCheckSubject = (typeof CONTAMINATION_CHECK_SUBJECTS)[number];

/** Every signal the firewall can raise (twin of aivo_ml.evals.firewall.HIT_KINDS). */
export const CONTAMINATION_HIT_KINDS = [
  "exact",
  "normalized",
  "ngram",
  "ngram_corpus",
  "paraphrase",
  "minhash",
  "embedding",
  "template",
  "template_family",
  "skeleton",
  "answer_only",
  "canary",
] as const;
export type ContaminationHitKind = (typeof CONTAMINATION_HIT_KINDS)[number];

/**
 * A suite version as scorecards and the registry APIs cite it. Every digest
 * is exact; `signed` is a fact about the record, never assumed.
 */
export interface EvaluationSuiteRef {
  suiteId: string;
  /** `<suiteId>/<semver>` */
  version: string;
  /** `sha256:<hex>` over probes + thresholds. */
  suiteDigest: string;
  /** `sha256:<hex>` over the probe / item set alone. */
  itemSetDigest: string;
  /** `sha256:<hex>` over the thresholds / rubrics alone. */
  rubricDigest: string;
  /** `sha256:<hex>` over the evaluator code files (AST-normalised source; see `evaluatorDigestMethod`). */
  evaluatorDigest: string;
  /** How the evaluator files were digested, e.g. `python-ast-dump/1` (formatting-invariant). */
  evaluatorDigestMethod?: string;
  itemBankKind: EvaluationItemBankKind;
  status: EvaluationSuiteStatus;
  signed: boolean;
  /** `sha256:<hex>` over the signed record payload, when known. */
  suiteRecordDigest?: string;
  /** The registered version this one replaces, when it is a successor. */
  supersedes?: string;
}

/** A private holdout SET as the registry exposes it — coverage state and digests, never items. */
export interface PrivateHoldoutRef {
  holdoutSetId: string;
  /** `<holdoutSetId>/<semver>` */
  version: string;
  /** `sha256:<hex>` over the coverage SPEC. */
  specDigest: string;
  /** `sha256:<hex>` over the released items' fingerprint index; absent until items are released. */
  fingerprintIndexDigest?: string;
  /**
   * Id (never the secret) of the key every hash in that index is keyed under
   * (`AIVO_EVALUATION_FINGERPRINT_KEY_V<N>`); required whenever an index digest
   * is present — an unkeyed index of holdout answers is brute-forceable.
   */
  fingerprintKeyId?: string;
  coverageStatus: HoldoutCoverageStatus;
  releasedItems: number;
}
