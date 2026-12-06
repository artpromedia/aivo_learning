# AIVO Model Family Plan

- **Audited base:** `2d6779f1a07f58be52f8748c617fc2eede5392ad`
- Governs which `AIVO_MODEL_FAMILY` ids are program targets and which are
  reserved names. **A name existing in the family tuple is not a mandate to
  build a model.** No artifact, campaign, or deployment binding may be
  created for a `reserved` id — the campaign API refuses them (enforced in
  Phase 4 code, tested).

## Rules

1. Every family id is either `planned` (has a role, data plan, eval plan,
   and serving surface below) or `reserved` (kept in the contract so the id
   space is stable, buildable only after this document is amended by a
   reviewed change).
2. "Planned" still does not mean "exists". Nothing in this file claims a
   trained model. Existence requires artifact + digest + signed receipt +
   scorecard + deployment binding, per program rules.
3. Roles are disjoint. A capability must not be quietly absorbed into
   another family member (e.g. safety filtering inside educore) — that
   bypasses the eval suites scoped to the owning role.
4. Per-student weights are out of scope for EVERY family member. Learner
   personalization is runtime context + governed learner state, never a
   per-learner artifact (see `docs/aivo-model-program/` Phase 10 work and
   the LoRA migration ADR).

## Planned members

### `aivo-educore` — core instructional generator (flagship; first target)

- **Role:** curriculum-grounded instructional text generation for tutoring,
  lesson support, formative feedback drafting — the self-hosted counterpart
  of what hosted models serve through ai-svc today.
- **Form:** decoder-only transformer (existing `training/model.py`
  architecture family). Track-B (from scratch) for the pipeline-proof size;
  Track-A (from an APPROVED base) for any production candidate — pending a
  base-model approval, which does not exist yet.
- **Data:** ONLY approved dataset manifests (Phase 2 domain). Launch reality:
  no curriculum source grants training use, so early manifests are
  repository-owned content + allowlisted open-license corpora + governed
  synthetic data with full generation provenance.
- **Evaluation:** full education suite (curriculum grounding, factual
  correctness, grade appropriateness, readability, misconception avoidance,
  IEP/504 safety, prompt injection, PII leakage, memorization, membership
  inference, latency/cost) — every category blocking at canary+.
- **Serving:** model-serving-svc binding; routed by ai-svc self-hosted-first
  with hosted fallback retained until sustained production criteria are met.

### `aivo-embed` — retrieval embedding model

- **Role:** embeddings for curriculum/content retrieval and alignment
  search. Smaller, cheaper, independently promotable.
- **Form:** encoder from the same transformer stack (mean-pool head) or an
  approved open base; contrastive objective over curriculum-aligned pairs.
- **Data:** same manifest governance; pairs derive from repository-owned and
  licensed content only.
- **Evaluation:** retrieval quality (recall@k against held-out curriculum
  mappings), plus PII/memorization suites. Traffic-stage gates identical.
- **Serving:** model-serving-svc (non-chat route), consumed by search-svc.

### `aivo-kt` — knowledge tracing

- **Role:** mastery-state estimation over learner interaction sequences —
  feeds the deterministic planner better inputs; never makes decisions.
- **Form:** small sequence model (attention-based KT), NOT a language model.
- **Data:** de-identified interaction sequences under the learner-data rules
  in `DATA_RIGHTS_PLAN.md` (tenant isolation, no sensitive-attribute
  features, retention limits). Requires its own dataset-manifest kind
  (event-sequence shards) — same approval machinery.
- **Evaluation:** calibration (ECE), AUC on temporally held-out windows,
  leakage tests (no future-into-past), per-tenant drift.
- **Serving:** model-serving-svc; shadow against current mastery estimator
  before any consumption.

### `aivo-policy` — adaptive next-action ranker (Phase 9; shadow-only)

- **Role:** rank the deterministic planner's OWN candidate list using
  logged outcomes. Explicitly NOT a replacement for the planner; ships
  shadow-only with a kill switch, and stays shadow until a separate,
  later decision.
- **Form:** small tabular/sequence ranker over decision features.
- **Data:** `adaptive_next_action_decisions` ⋈ `adaptive_policy_outcomes`
  with leakage-safe temporal splits and learner/tenant isolation; no
  sensitive-attribute targeting (enforced in the feature contract).
- **Evaluation:** calibration, off-policy evaluation (IPS/DR) against
  logged propensities, per-cohort regression checks.
- **Serving:** versioned artifact consumed by learning-svc's shadow ranker
  seam (`RANKER_VERSION` becomes a trained version); decisions logged, never
  acted on.

### `aivo-tutor` — default tutoring pool (ADR 0024; stock checkpoint, not a build)

- **Upstream:** `Qwen/Qwen3.5-35B-A3B` (MoE, ~3B active), served from the official FP8
  checkpoint `Qwen/Qwen3.5-35B-A3B-FP8`; both revisions pinned in
  `ml/acquisition-candidates/qwen3.5-35b-a3b*.json`, registry record
  `ml/model-registry/aivo-tutor.json`.
- **Role:** high-throughput everyday tutoring (conversation, hints, encouragement,
  lesson delivery, practice, rewrites, accessibility, summaries, translation,
  curriculum questions) for all 14 tutors; non-thinking by default; 32K serving
  context, 32 sequences per replica, two replicas, 80 GB class.
- **Governance:** `metadata_unverified`; ladder unsigned; FP8 serving needs bf16
  parity evidence on `edu-eval/1.0.0` before a traffic stage. Rollback model
  `aivo-educore`.

### `aivo-reasoner` — advanced reasoning / multimodal / verification pool (ADR 0024; stock checkpoint)

- **Upstream:** `Qwen/Qwen3.8-27B` (dense, bf16; official FP8 checkpoint registered
  as the parity reference); revisions pinned in
  `ml/acquisition-candidates/qwen3.8-27b*.json`, registry record
  `ml/model-registry/aivo-reasoner.json`.
- **Role:** visual homework and documents, complex STEM, multi-step reasoning,
  misconception diagnosis, assessment generation and review, learning-path
  proposals (never mastery writes), IEP adaptations, verification; thinking
  mode for reasoning tasks (private reasoning dropped at the runtime boundary);
  64K serving context, 16 sequences per replica, two replicas, 80 GB class,
  never co-located with the default pool.
- **Governance:** `metadata_unverified`; ladder unsigned. Rollback model
  `aivo-educore`.

### `aivo-video` — ahead-of-time lesson scene clips (VD4)

- **Role:** generate short, silent scene clips for a validated lesson overview.
  Wan 2.2 is the primary candidate, with LongCat-Video as the fallback candidate.
- **Data:** inference only. Generation uses reviewed shot specifications and
  deterministic keyframes from the served lesson cell. Learner data is excluded
  from acquisition, training and runtime input.
- **Evaluation:** CX10 and the
  [video model selection criteria](VIDEO_MODEL_SELECTION_2026-11-28.md#5-risks-and-what-must-be-proven-before-learner-traffic)
  cover child safety, on-screen text, flash thresholds, scientific motion,
  representation, and measured latency and cost.
- **Serving:** asynchronous jobs through model-serving-svc to owned video
  workers in staging and production. Production learner rollout follows the
  [lesson video release gates](../release/2026-12-05-lesson-video-fix-agent-prompts.md#production-go-live-gates-for-generated-clips).
  The overview retains its deterministic slideshow when a clip is unavailable.

### `aivo-tts` — narration for lesson explainers (VD7)

- **Role:** read prepared explainer cues in fixed designed voices. Ming-3.0 is
  the primary candidate. Kokoro is a fallback candidate subject to legal review.
- **Data:** inference only, with safe lesson cues as input. Voice cloning and
  learner-data training are excluded.
- **Evaluation:** bundle verification, supported locale and pronunciation
  checks, voice identity, and renderer checks for timing, captions and fallback.
- **Serving:** model-serving-svc and the owned speech worker after a reviewed
  bundle qualifies. The render worker has local narration for held or
  unavailable owned speech.

These two plans are for approved stock inference. The training campaign
allowlist continues to govern which families can start AIVO training campaigns.

## Reserved members (no build authorized)

| id | Why the name exists | What it would take to activate |
|---|---|---|
| `aivo-rerank` | retrieval reranking is a foreseeable need distinct from embedding | amend this plan: role, pair-data plan, eval suite |
| `aivo-safety` | a dedicated safety classifier must never be improvised inside educore | amend this plan; safety evals become its OWN suite, not a checkbox |
| `aivo-formative` | formative-assessment item generation may split from educore | amend this plan with item-quality eval design |
| `aivo-vision` | OCR/diagram understanding for worksheets | amend this plan + new data-rights class for images |
| `aivo-asr` | speech-to-text for reading fluency | amend this plan + audio consent/rights class |
| `aivo-image` | image generation | amend this plan with image data rights, safety evaluation and a serving surface |

Campaign creation for these ids fails with
`model_family_member_not_planned` (Phase 4 gate; contract-tested).

## Explicit non-goals

- No "one undefined AIVO model". Every campaign names one family member and
  one role-scoped eval suite.
- No per-student or per-tenant fine-tuned variants of any member.
- No family member trained on synchronized curriculum content until a
  source's `modelTrainingUseAllowed` grant + agreement + human approval
  exist (today: zero sources qualify).
