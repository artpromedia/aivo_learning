# AIVO EduCore — Open-Weight Strategy

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companion: [BASE_MODEL_APPROVAL_PLAN.md](BASE_MODEL_APPROVAL_PLAN.md) (candidate
  lifecycle, evidence, approvers), [GAP_LEDGER.md](GAP_LEDGER.md) (EP rows cited
  below).
- This document records the program's strategy decisions. It claims **no model,
  no approval, no acquired weights** — none exist at the audited base
  (CURRENT_STATE_AUDIT §3.1–3.2). Everything here that is not cited to code is
  **planned (this program)** or **blocked-external(...)**.

## 1. Why open-weight adaptation (Track A) — against the two alternatives

Three ways to get a production model exist. The program commits to the third.

**(a) Hosted-only, forever.** This is the live state: the only operational model
path is the LiteLLM cascade `claude-opus-5 → opus-4-8 → sonnet-4-6 → haiku-4-5 →
gemini-3.0-pro → gpt-5.5` (`services/ai-svc/src/ai_svc/services/llm_gateway.py:56`,
attempted-chain receipts at `llm_gateway.py:262`). It works, and rules 26–27 keep
it (§9 below). It is rejected as the *end state* because: (i) charter invariant 13
— learner inference should not egress to vendors; the self-hosted-first router
exists precisely to measure and shrink that egress
(`services/ai-svc/src/ai_svc/services/self_hosted_route.py:1-45`); (ii) vendor
terms bar using hosted outputs to train competing models, and our own gate
independently refuses vendor-derived synthetic data without a recorded agreement
(`ml/datasets/licensed-corpus/RIGHTS_REGISTER.md`, "vendor data — REFUSED"
determination); (iii) no hosted arrangement yields an artifact AIVO controls,
versions, evaluates, or can serve under its own promotion ladder.

**(b) Track B from scratch.** Track B is real and has run: the committed
`ml/artifacts/aivo-educore-v0.1.0/` is a ~1.4 M-parameter decoder (hidden 160,
4 layers, vocab 640) trained 2026-08-12 on CPU in 84 s over the real licensed
corpus (`subsystem-audits/ml-python.md` §BEHAVIOR(3)). Per rule 30 it is a
**pipeline proof and nothing else** — its scorecard is 14/14 `not_run`
(`ml-python.md` §BEHAVIOR(6)) and it must never be presented as production
evidence. Track B at production scale is rejected: the entire rights-cleared
corpus is 3,072 documents / ~8.6 M characters (~2–3 M tokens) of children's
literature and Simple Wikipedia (`ml-python.md` §INVENTORY) — three to four
orders of magnitude short of pretraining a competent 7–8B model, and zero
curriculum sources grant training use (`subsystem-audits/docs-adr.md` §3).
Closing that by data acquisition and compute would cost more than adaptation
and still start from a worse model.

**(c) Track A: adapt an approved open-weight base — the program's path.**
A 7–8B open-weight base supplies the general language/reasoning competence AIVO
cannot affordably pretrain; AIVO's governed data, recipes, and evaluation supply
what no third-party checkpoint has: the 14-tutor action/tool vocabulary,
grade-band and functioning-level behavior, IEP-adjacent safety, and the
receipt/scorecard evidence chain. Track A exists today only as a fail-closed
config discriminator: `APPROVED_BASE_MODELS: dict[str, str] = {}`
(`ml/src/aivo_ml/training/config.py:32`), `track` derived from `base_model`
presence (`config.py:143-144`), validation rejecting every candidate against the
empty registry (`config.py:170-178`), and no code anywhere that loads external
weights (CURRENT_STATE_AUDIT §3.1). The loading machinery, HF dependency set,
and acquisition path are planned (this program) — GAP_LEDGER EP-5/EP-6/EP-7.

## 2. The derivative-artifact requirement

**The production artifact must be an AIVO-trained derivative. An unmodified
third-party checkpoint is never a production artifact**, regardless of how well
it benchmarks. Rationale and enforcement:

1. The ladder's evidence chain requires an AIVO campaign: registration requires
   verified receipts (`ml/src/aivo_ml/receipts.py:194-213`, promotion gate
   `receipts.py:332-361`), and a receipt only exists for a training run AIVO
   executed. A checkpoint that was never trained here has no receipt and is
   structurally unregistrable.
2. Track-A receipts additionally require `baseModel`/`baseModelLicense`
   (`receipts.py:260-264`) — the derivative relationship is a recorded fact,
   not an inference.
3. An unmodified checkpoint has not passed tutor SFT, tool-use SFT, or
   preference alignment against AIVO's closed vocabularies; per-tutor
   certification (suite `edu-eval/2.0.0`, planned — EP-21) is defined against
   AIVO behavior contracts a stock model cannot satisfy.
4. Serving a stock checkpoint under the `aivo-educore` id would misattribute
   provenance; attribution is stamped from the deployment binding
   (`subsystem-audits/model-serving.md` §BEHAVIOR).

Unmodified checkpoints appear in exactly two roles: as **candidates under
evaluation** in the bake-off (planned — EP-19), and as **teachers/references**
(§5). `evaluation_only` use never produces a deployable binding.

## 3. Candidate portfolio rationale

Six candidates, registered candidate-only, **never pre-approved** (see
BASE_MODEL_APPROVAL_PLAN.md for lifecycle and per-candidate review notes). All
stay `metadata_unverified` until a credentialed operator runs the acquisition
CLI against official sources — revisions and digests are never invented
(blocked-external: GAP_LEDGER EP-8/EP-X1).

| Candidate | Role | Why in the portfolio |
|---|---|---|
| Qwen/Qwen3-8B | general (educore) | Apache-2.0 family; strong multilingual coverage relevant to Lingua and multilingual learners; size fits the four-H100 finalist profile and 2×L40S quantized pilot serving |
| meta-llama/Llama-3.1-8B-Instruct | general (educore) | strong instruction-following baseline at 8B; custom license (Llama 3.1 Community License) requires dedicated legal review before any approval |
| mistralai/Mistral-7B-Instruct-v0.3 | general (educore) | Apache-2.0; smallest general candidate — cheapest to serve if it clears the hard gates; useful lower bound in the bake-off |
| Qwen/Qwen2.5-Math-7B-Instruct | specialist (aivo-math) | candidate base for the optional math specialist only; license must be verified per-repo, not assumed |
| Qwen/Qwen2.5-Coder-7B-Instruct | specialist (aivo-code) | candidate base for the optional code specialist only; license must be verified per-repo, not assumed |
| EduChat | restricted reference | education-domain reference for evaluation comparison and error analysis; **commercially blocked by default** — no training or serving use unless a commercial agreement is recorded |

Portfolio logic: three general candidates spanning two license classes
(permissive Apache-2.0 vs custom) so that a legal outcome on any one license
does not strand the program; two specialist candidates that are never on the
educore critical path; one domain reference that sharpens evaluation without
entering production. The portfolio deliberately contains no model that would
require `trust_remote_code=true` without a separate security review (security
posture in BASE_MODEL_APPROVAL_PLAN.md §4).

## 4. Single base per campaign — and the prohibited combinations

**Exactly one base checkpoint per campaign.** Every campaign row names one
`base_model_id` (`packages/db/drizzle/0214_model_training_governance.sql:186`)
and one config digest; the lineage of the resulting artifact is a single chain
back to a single base. Explicitly prohibited on the production path:

- **No cross-architecture weight merging** (no SLERP/TIES/dare-ties across
  bases; no frankenmerging). A merged artifact has no single license chain, no
  single lineage, and no meaningful base-approval to inherit.
- **No logit averaging across incompatible tokenizers.** Ensembling models
  whose token spaces differ produces unattributable outputs and untestable
  behavior.

Both prohibitions are program rules today (doc-level); validator enforcement in
the campaign/recipe machinery is planned (this program — EP-10/EP-19).

## 5. How multiple models legitimately contribute

Multiple models improve the program without ever co-owning one artifact:

1. **Candidate comparison** — the bake-off (stage-A QLoRA screen, stage-B
   finalists, hard gates, human selection; planned — EP-19) is the sanctioned
   way several bases compete. One wins per campaign.
2. **Specialist routing** — distinct qualified artifacts served side-by-side
   and selected per task class by routing policy (§6; planned — EP-27).
3. **Teacher data** — a model whose terms permit output-training may generate
   candidate training data; every such item enters through the existing
   provenance/manifest gates (`ml/src/aivo_ml/corpus/provenance.py`,
   grant-required source classes) and never bypasses review.
4. **Reviewed preference pairs** — outputs from several models may be ranked by
   human reviewers into DPO pairs (recipe `preference_dpo`, planned — EP-10);
   the reviewed pair, not the source model, is the training input.
5. **Distillation** — `ml/src/aivo_ml/training/distill.py` implements the KL
   loss but has no teacher loader (`ml-python.md` §BEHAVIOR(1)); a governed
   teacher path is planned (this program) and is subject to the teacher's
   output-training terms.

What multiple models never do: contribute weights to one artifact, or serve
under one model id.

## 6. Specialist strategy

- `aivo-educore` is the **one shared primary**: it serves all 14 tutors. There
  is no per-tutor model and — standing retirement — no per-student or
  per-tenant weights, ever (`docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md`;
  gate at `apps/web/src/server/services/brain/personalization.ts:281`).
- `aivo-math` (Nova hard-math, Forge quantitative sub-tasks) and `aivo-code`
  (Pixel) are **reserved family ids**: optional, separately qualified through
  their own full lifecycle, and **never required** — every tutor must pass
  certification on educore alone. Note the current family tuple
  (`packages/aivo-intelligence-contracts/src/model-plane.ts:17-28`) does not
  yet contain `aivo-math`/`aivo-code`; adding them as `reserved` is planned
  (this program) and follows the family-plan amendment rule
  (`docs/aivo-model-program/MODEL_FAMILY_PLAN.md` Rules 1–2: a reserved id
  authorizes no build; campaign creation for unplanned ids fails).
- **The IEP Agent never routes to math/code specialists.** Its serving path is
  educore (once qualified against the separate IEP hard-fail suite, planned —
  EP-21) with the existing deterministic and hosted fallbacks; specialist
  routing policies must be unable to name the IEP task class (validator planned
  — EP-27).

## 7. Permanent lineage obligation

The chosen base remains in the artifact's legal and technical lineage **forever**.
Every downstream stage receipt, model card, scorecard, and deployment binding
must carry the base identity (id, immutable revision, weights digest, license
identifier + license-text digest) transitively — an SFT-of-an-SFT still names
the original base. Consequences the program accepts up front:

- A base-approval **revocation** flags every downstream campaign and artifact
  (BASE_MODEL_APPROVAL_PLAN.md §6); lineage is what makes that flagging
  mechanical rather than archaeological.
- License obligations (attribution, naming, AUP) attach to the artifact for its
  entire life, including quantized and distilled descendants derived from it.
- Lineage records are append-only and survive artifact retirement.

Current state: receipts bind data/config/tokenizer digests
(`ml/src/aivo_ml/receipts.py`, `ml-python.md` §BEHAVIOR(5)) and Track-A receipt
fields exist as strings (`receipts.py:260-264`); the full `AivoModelLineage`
contract and registry columns are planned (this program — EP-1/EP-2/EP-22).

## 8. Naming and attribution obligations

- Externally-required names are honored verbatim: if a base's license requires
  derivative naming (e.g. the Llama 3.1 Community License's requirement to
  include "Llama" in the name of a distributed derivative model and display
  "Built with Llama" — obligations to be verified by counsel against the
  captured license text, BASE_MODEL_APPROVAL_PLAN.md §7), that requirement is
  recorded as a typed term at approval time and enforced in the export bundle's
  NOTICE and model card. Apache-2.0 bases require NOTICE-file attribution
  preservation.
- The serving name (`aivo-educore-<version>`) never hides the base: model cards
  and bindings disclose the base identity; response attribution is stamped from
  the binding (`subsystem-audits/model-serving.md`), with the digest cross-check
  planned (EP-25).
- No AIVO artifact may imply endorsement by a base vendor; no base vendor's
  trademark is used beyond what its license requires or permits.

## 9. Doctrine: open weight ≠ approved; downloadable ≠ commercially eligible

The ability to `git clone` a checkpoint conveys **nothing**. The program's
standing doctrine:

1. "Open weight" describes distribution, not permission. Every candidate —
   including Apache-2.0 ones — requires AIVO human approval (two-person,
   `services/model-serving-svc/src/model_serving_svc/routes/model_program.py:948`)
   before any training use.
2. Downloadable ≠ commercially eligible: EduChat is fully downloadable and
   commercially blocked by default; Llama 3.1 is downloadable and carries a
   custom license with conditional grants; some Qwen2.5 repos carry non-Apache
   licenses. Eligibility is a per-repo, per-revision legal fact, verified from
   captured license text — never assumed from the hosting platform.
3. Nothing ships pre-approved: the empty `APPROVED_BASE_MODELS`
   (`ml/src/aivo_ml/training/config.py:32`) is the honest default and the
   template for the registry — rows enter as `candidate` and stay
   `metadata_unverified` until an operator run captures official metadata
   (blocked-external — EP-8/EP-X1).
4. Approval is scoped and expiring (BASE_MODEL_APPROVAL_PLAN.md §5) — it is
   permission to run campaigns against one pinned revision, not a blanket
   endorsement of a vendor or family.

## 10. Relationship to the hosted fallback (rules 26–27)

Open-weight production **adds** a serving path; it removes nothing. Rules 26–27
stand:

- The hosted cascade stays configured after `aivo-educore` reaches production.
  It is operational today (`llm_gateway.py:56`; safety circuit breaker, budget
  caps, routing receipts — CURRENT_STATE_AUDIT §2.8) and the self-hosted-first
  router already treats hosted as the measured fallback with a one-switch
  rollback (`self_hosted_route.py:21`, `AIVO_SELF_HOSTED_FIRST=off`). Removing
  the hosted fallback is a **separate future decision** with its own evidence
  bar; this program does not make it.
- The deterministic fallback is always operational and is not an LLM concern at
  all: `planSession` remains the authoritative planner and the ladder degrades
  sticky to deterministic (`subsystem-audits/tutor-stack.md` §BEHAVIOR).
- The egress fence is unaffected: AIVO family ids never reach vendor SDKs
  (`llm_gateway.py:310-319` skips AIVO ids rather than forwarding them; hosted
  suffix denylist + default-deny NetworkPolicy per CURRENT_STATE_AUDIT §2.5).

## 11. CC-BY-SA vs model weights — blocked-external(counsel)

The licensed corpus contains 14 CC-BY-SA-4.0 Simple-Wikipedia source groups,
and the rights register itself records the open question: share-alike
redistribution obligations are settled for derivative *text*, but "the CC-BY-SA
share-alike scope as applied to model weights" is explicitly flagged as "an
unsettled question" requiring independent legal review
(`ml/datasets/licensed-corpus/RIGHTS_REGISTER.md`, License-basis table
CC-BY-SA row and Human-approval note). For an **open-weight** program this is
directly load-bearing (`subsystem-audits/docs-adr.md` §3): if counsel concludes
weights trained on BY-SA text are adaptations subject to share-alike, any
external weight distribution — and possibly the license posture of internal
artifacts — changes.

Program stance until resolved:

- Status: **blocked-external(counsel)** — GAP_LEDGER EP-X11. No software change
  closes it.
- No AIVO artifact trained on CC-BY-SA material is distributed outside AIVO's
  own serving plane before counsel's determination is recorded against the
  rights register.
- Production campaign planning must include a corpus variant excluding BY-SA
  sources, so an adverse determination changes data mix, not program viability.
- The existing per-article attribution (`ATTRIBUTION.md`) and license-evidence
  snapshots are retained regardless of outcome.
