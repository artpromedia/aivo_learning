/**
 * Campaign-builder wizard — pure, isomorphic draft model + blocker logic
 * (EduCore Production design handoff, spec 07 — the 10-step flow).
 *
 * Everything here is client-safe and unit-testable without a DOM. The wizard
 * island (components/model-ops/CampaignWizard.tsx) renders this; the server
 * enforces every rule again regardless.
 *
 * Honesty rules enforced by shape:
 *   · GPU estimates exist ONLY when measured from suite history — this module
 *     carries no invented numbers, and the blocker that compares the cost cap
 *     against a measured maximum simply does not fire when no measurement
 *     exists ("no measured estimate — the backend supplies one at queue
 *     time"; NEVER an invented completion time).
 *   · candidate / manifest / suite options come from live reads — the only
 *     static vocabularies here are closed contract lists (recipes, GPU
 *     profiles, checkpoint/artifact policies), which are configuration, not
 *     signals.
 */

// ---------------------------------------------------------------------------
// Step rail (spec 07 — free navigation, validation surfaces at Review)
// ---------------------------------------------------------------------------

export const WIZARD_STEP_LABELS = [
  "Purpose & model family",
  "Base-model candidate",
  "Training recipe",
  "Dataset manifests",
  "Evaluation suite",
  "GPU profile",
  "Checkpoint policy",
  "Artifact & storage",
  "Cost guardrails",
  "Review & approval",
] as const;

export const WIZARD_STEP_BLURBS = [
  "What this campaign is for, and which AIVO model family it produces. The purpose line lands on the audit event.",
  "Only AIVO-approved bases are selectable. A blocked or rejected candidate stays visible with its reason — never silently hidden.",
  "One recipe per campaign. The recipe pins the stage plan the run detail will report against.",
  "Only dataset_approved manifests are selectable. Each pin records the manifest digest; a later revocation names this campaign in its impact.",
  "The suite, its corpus digest, runtime image and code SHA are pinned at launch — scorecards cite exactly these.",
  "Estimates shown are measured from suite history. Where no measurement exists, none is shown.",
  "Checkpoints are the rollback + retry currency of a run.",
  "What the campaign exports on completion, and where it lives.",
  "The campaign auto-cancels at the cap — checkpoint retained, approver notified, cost recorded as failed-job spend.",
  "Everything below is what the two approvers sign. Unresolved blockers keep Launch disabled here and refused server-side.",
] as const;

// ---------------------------------------------------------------------------
// Step 1 — model family (spec 07: educore | educore·iep | specialist-math)
// ---------------------------------------------------------------------------

export const WIZARD_FAMILY_OPTIONS = [
  {
    id: "educore",
    label: "AIVO EduCore (shared)",
    meta: "family: educore",
    desc: "The primary shared generative model behind all 14 tutors. One artifact, one lineage.",
  },
  {
    id: "iep",
    label: "AIVO EduCore · IEP Agent",
    meta: "requires SpEd review",
    desc: "Derivative for IEP drafting — separate, stricter certification before any traffic.",
  },
  {
    id: "specialist-math",
    label: "Specialist — AIVO Math (optional)",
    meta: "optional route",
    desc: "Optional Nova-scoped specialist. EduCore stays primary in routing.",
  },
] as const;
export type WizardFamilyId = (typeof WIZARD_FAMILY_OPTIONS)[number]["id"];

// ---------------------------------------------------------------------------
// Step 3 — training recipes (the design's 8 names over the program's 9 ids)
// ---------------------------------------------------------------------------

/**
 * The design lists EIGHT recipes (spec 07 step 3); the model-program contract
 * (packages/aivo-intelligence-contracts/src/educore-production.ts
 * TRAINING_RECIPE_IDS) defines NINE recipe ids. The design's names map onto
 * the program ids as follows — documented here because the wizard renders
 * the design vocabulary while the submission body carries the program ids:
 *
 *   design `supervised_fine_tuning` → program `tutor_sft` + `tool_use_sft`
 *     (the design folds both SFT recipes under one card, per the handoff);
 *   design `preference_training`   → program `preference_dpo`;
 *   every other design name        → the identical program id.
 */
export const WIZARD_RECIPES = [
  { id: "candidate_qlora_screen", desc: "Cheap LoRA screen across candidates — feeds a bake-off." },
  { id: "continued_pretraining", desc: "Domain-corpus absorption on the approved base." },
  { id: "supervised_fine_tuning", desc: "Instruction tuning on approved SFT manifests." },
  { id: "preference_training", desc: "DPO on preference + safety pairs." },
  { id: "distillation", desc: "Teacher → smaller student artifact." },
  { id: "full_parameter_finalist", desc: "Full-parameter run on the selected finalist." },
  { id: "quantization", desc: "AWQ / GPTQ export from an existing artifact, re-evaluated post-quant." },
  { id: "evaluation_only", desc: "Scorecard run — no weights change." },
] as const;
export type WizardRecipeId = (typeof WIZARD_RECIPES)[number]["id"];

/** Design recipe id → program recipe ids (TRAINING_RECIPE_IDS mirror). */
export const DESIGN_RECIPE_TO_PROGRAM: Record<WizardRecipeId, readonly string[]> = {
  candidate_qlora_screen: ["candidate_qlora_screen"],
  continued_pretraining: ["continued_pretraining"],
  supervised_fine_tuning: ["tutor_sft", "tool_use_sft"],
  preference_training: ["preference_dpo"],
  distillation: ["distillation"],
  full_parameter_finalist: ["full_parameter_finalist"],
  quantization: ["quantization"],
  evaluation_only: ["evaluation_only"],
};

// ---------------------------------------------------------------------------
// Step 6 — GPU profiles (the design's 6 over GPU_PROFILE_IDS)
// ---------------------------------------------------------------------------

/**
 * The design's SIX profiles (spec 07 step 6), keyed by the contract's
 * GPU_PROFILE_IDS. (The contract also defines `single-h200-qlora`, which the
 * design does not surface in the wizard — it stays reachable through the
 * backend only.) `facts` are configuration descriptors from the profile
 * contract, not measurements. NO estimate ships client-side: an estimate
 * renders only when the backend supplies a measured one from suite history.
 */
export const WIZARD_GPU_PROFILES = [
  { id: "cpu-proof", label: "CPU proof", facts: "Pipeline smoke validation. No training value.", blockedReason: null },
  {
    id: "single-h100-qlora",
    label: "Single GPU QLoRA (1× H100)",
    facts: "nf4 · single device · activation checkpointing",
    blockedReason: null,
  },
  {
    id: "single-gpu-eval",
    label: "Single GPU evaluation (1× H100)",
    facts: "Inference-only scorecard runs.",
    blockedReason: null,
  },
  {
    id: "four-h100-sxm-80gb",
    label: "Four H100 full training",
    facts: "bf16 · FSDP full-shard · nvlink",
    blockedReason: null,
  },
  {
    id: "four-h200-141gb",
    label: "Four H200 full training",
    facts: "bf16 · FSDP full-shard · headroom for longer context",
    blockedReason: null,
  },
  {
    id: "custom-reviewed",
    label: "Custom reviewed profile",
    facts: "Any other topology.",
    blockedReason: "requires SRE review before it can be selected",
  },
] as const;
export type WizardGpuProfileId = (typeof WIZARD_GPU_PROFILES)[number]["id"];

// ---------------------------------------------------------------------------
// Steps 7–8 — checkpoint + artifact policies (closed design vocabularies)
// ---------------------------------------------------------------------------

export const WIZARD_CHECKPOINT_OPTIONS = [
  {
    id: "every-15-min",
    label: "Every 15 minutes (default)",
    desc: "Retention: last 6 + stage boundaries · kept 30 days post-campaign.",
    meta: "default",
  },
  { id: "every-30-min", label: "Every 30 minutes", desc: "Halves checkpoint storage; doubles worst-case replay.", meta: null },
  { id: "every-1000-steps", label: "Every 1,000 steps", desc: "Step-locked cadence for reproducible ablations.", meta: null },
] as const;
export type WizardCheckpointId = (typeof WIZARD_CHECKPOINT_OPTIONS)[number]["id"];

/** Storage is FIXED — the wizard displays it, nobody chooses it. */
export const WIZARD_ARTIFACT_STORAGE_URI = "s3://aivo-models/educore/";

export const WIZARD_ARTIFACT_OPTIONS = [
  {
    id: "bf16-plus-awq-int4",
    label: "bf16 source + AWQ int4 deployment artifact (default)",
    desc: `int4 is re-evaluated post-quant before registry. Storage: ${WIZARD_ARTIFACT_STORAGE_URI}`,
    meta: "default",
  },
  { id: "bf16-only", label: "bf16 source only", desc: "Quantization can run later as its own campaign.", meta: null },
  {
    id: "int4-only",
    label: "AWQ int4 only",
    desc: "No source artifact retained — restricts future recipes.",
    meta: "caution",
  },
] as const;
export type WizardArtifactPolicyId = (typeof WIZARD_ARTIFACT_OPTIONS)[number]["id"];

// ---------------------------------------------------------------------------
// Draft state + the 4 client blocker mirrors (server enforces regardless)
// ---------------------------------------------------------------------------

/** Client-side purpose floor — the same 8-char floor as guarded reasons. */
export const WIZARD_PURPOSE_MIN_CHARS = 8;

export interface CampaignWizardDraft {
  purpose: string;
  family: WizardFamilyId;
  /** Selected base candidate id; null until chosen. */
  baseCandidateId: string | null;
  /** Selected design recipe id; null until chosen. */
  recipe: WizardRecipeId | null;
  manifestIds: string[];
  /** Selected suite version; null until chosen. */
  suiteVersion: string | null;
  /** Reason recorded when a superseded suite is deliberately selected. */
  supersededSuiteReason: string;
  gpuProfileId: WizardGpuProfileId;
  checkpointPolicy: WizardCheckpointId;
  artifactPolicy: WizardArtifactPolicyId;
  /** USD cap as typed (digits only); empty = not set. */
  costCapUsd: string;
  acknowledged: boolean;
}

export function emptyWizardDraft(): CampaignWizardDraft {
  return {
    purpose: "",
    family: "educore",
    baseCandidateId: null,
    recipe: null,
    manifestIds: [],
    suiteVersion: null,
    supersededSuiteReason: "",
    gpuProfileId: "four-h100-sxm-80gb",
    checkpointPolicy: "every-15-min",
    artifactPolicy: "bf16-plus-awq-int4",
    costCapUsd: "",
    acknowledged: false,
  };
}

/**
 * Live context the blocker rules evaluate against — derived from the REAL
 * manifest/profile reads, never hardcoded ids:
 *   · `safetyManifestIds`: manifests whose role/purpose marks them as safety
 *     preference pairs (rule: preference_training requires one selected);
 *   · `approvedIepManifestIds`: manifests scoped to the IEP family AND in
 *     dataset_approved — an in-review IEP manifest can NOT satisfy the rule;
 *   · `measuredMaxUsd`: the backend's measured maximum estimate for the
 *     selected GPU profile, or null when no measurement exists (the cost-cap
 *     rule only fires against a measurement — never an invented number).
 */
export interface CampaignWizardContext {
  safetyManifestIds: string[];
  approvedIepManifestIds: string[];
  measuredMaxUsd: number | null;
}

/**
 * The spec-07 client blocker mirrors, sentence for sentence. The server
 * enforces the same rules (and more) regardless — these exist so Review
 * shows a LIVE blocker list, never so the client is the gate.
 */
export function campaignWizardBlockers(
  draft: CampaignWizardDraft,
  ctx: CampaignWizardContext,
): string[] {
  const blockers: string[] = [];
  if (draft.purpose.trim().length < WIZARD_PURPOSE_MIN_CHARS) {
    blockers.push(
      `Purpose is required (≥ ${WIZARD_PURPOSE_MIN_CHARS} characters) — recorded on the campaign and its audit event.`,
    );
  }
  if (draft.manifestIds.length === 0) {
    blockers.push("Select at least one approved dataset manifest.");
  }
  if (
    draft.recipe === "preference_training" &&
    !draft.manifestIds.some((id) => ctx.safetyManifestIds.includes(id))
  ) {
    blockers.push(
      ctx.safetyManifestIds.length > 0
        ? `preference_training requires a safety-scenario manifest (${ctx.safetyManifestIds.join(", ")}).`
        : "preference_training requires a safety-scenario manifest — none is approved in the registry.",
    );
  }
  if (
    draft.family === "iep" &&
    !draft.manifestIds.some((id) => ctx.approvedIepManifestIds.includes(id))
  ) {
    blockers.push(
      "IEP Agent family requires an APPROVED IEP manifest — an in-review manifest cannot satisfy this, so the campaign cannot launch yet.",
    );
  }
  if (ctx.measuredMaxUsd != null) {
    const cap = Number(draft.costCapUsd || 0);
    if (cap < ctx.measuredMaxUsd) {
      blockers.push(
        `Cost cap $${cap.toLocaleString("en-US")} is below the measured maximum estimate $${ctx.measuredMaxUsd.toLocaleString("en-US")} for this GPU profile.`,
      );
    }
  }
  return blockers;
}

/**
 * Whether Submit is armed: manage role + no blockers + acknowledgment.
 * Read-only roles browse the whole flow; Review shows the read-only note and
 * this stays false (the server refuses their submission independently).
 */
export function wizardCanSubmit(
  draft: CampaignWizardDraft,
  ctx: CampaignWizardContext,
  canManage: boolean,
): boolean {
  return canManage && draft.acknowledged && campaignWizardBlockers(draft, ctx).length === 0;
}
