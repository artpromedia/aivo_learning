# Per-Student LoRA — Retirement from the Canonical Path (MTO Phase 10)

- **Base audited:** `2d6779f` (surfaces re-verified at implementation).
- **Decision:** learner personalization is delivered through GOVERNED
  LEARNER STATE and minimized runtime context (the Phase-A "Claude +
  per-student context" path), never through per-learner model weights. No
  per-student LoRA adapter participates in the canonical generation path,
  and none may be introduced into the self-hosted gateway
  (model-serving-svc has no adapter support — verified, and kept that way).

## 1. Audited surfaces (what existed)

| Surface | What it did | Disposition |
|---|---|---|
| `apps/web/src/server/brain/llm.ts` Tier 1 | routed a learner's generation to their personal adapter when `resolveAdapter` returned one | UNCHANGED code; unreachable by default because `resolveAdapter` now refuses (single gate point) |
| `apps/web/src/server/services/brain/personalization.ts` `resolveAdapter` | acquired the per-learner adapter for serving | **Gated**: returns null unless `AIVO_PER_STUDENT_LORA=legacy-opt-in` |
| same file, `triggerLoraTraining` | exported the learner's interaction corpus and submitted a per-learner training job | **Gated**: returns an audited `disabled` result naming this document unless the legacy opt-in is set |
| same file, `loraReadiness` / `exportLoraDataset` | readiness metering + SFT JSONL export | retained (read-only measurement; export feeds nothing without the trigger) |
| `learner_adapters` table + migration 0040 (eval-before-serve) | adapter lifecycle rows | retained as data; no new rows can be created on the canonical path |
| `infra/lora/` trainer + serving scaffold | operator-run GPU hosts for per-learner adapters | retained for LEGACY tenants only; nothing in the platform calls it without the opt-in |
| `apps/web` brain orchestrator | passed the resolved adapter into `generate` | unchanged; receives null by default |

The flag is deliberately `legacy-opt-in` — not "on"/"true" — so
re-enabling requires naming what is being re-enabled. Every re-enabled
tenant is a decision with an owner.

## 2. Why (privacy impact assessment)

**Per-learner weights are personal data in their densest form.** A LoRA
adapter fine-tuned on one student's tutoring history:

1. **Embeds the learner's data irreversibly.** Redaction, retention
   windows and deletion guarantees that govern `learner_interactions`
   rows do not reach into trained weights; honoring an erasure request
   would require retraining or destroying the adapter — a per-learner
   obligation the platform would have to track forever.
2. **Creates a per-child model artifact.** Memorization/extraction risk
   concentrates on ONE child (the eval suites' membership-inference and
   inversion categories measure exactly this class of leak); a leaked
   adapter is a leaked profile of one identifiable student.
3. **Bypasses the model program's evidence chain.** Per-student adapters
   trained on operator GPU hosts have no dataset manifest, no signed
   receipt, no scorecard, no promotion gate — an entire parallel serving
   path outside every gate this program built.
4. **Equity drift.** Per-learner weights entrench each learner's past
   behavior into their model; governed state keeps personalization
   inspectable, correctable and comparable across learners.

Governed learner state achieves the personalization goal (the profile
card + minimized runtime context path is live and tested) while keeping
learner data in rows that retention, audit and deletion actually govern.

## 3. Controlled migration

1. **Now (this change):** default off; `resolveAdapter` refuses,
   `triggerLoraTraining` records an audited `disabled_by_policy` refusal.
   Serving falls to Tier 2 (Claude + governed context) transparently —
   learners see no outage, adapters simply stop being consulted.
2. **Legacy tenants (if any operate `infra/lora`):** set
   `AIVO_PER_STUDENT_LORA=legacy-opt-in` to keep their existing behavior
   while they migrate; the opt-in is environment-wide, logged, and marked
   legacy in code. No new capability is behind it — only the old one.
3. **Retirement (operator runbook, per legacy tenant):** unset the
   opt-in → confirm serving falls back cleanly → delete adapter volumes
   on the GPU hosts → `learner_adapters` rows retained as tombstoned
   lifecycle history (or deleted with the tenant's data on erasure).
4. **The permanent invariant:** any future per-learner adaptation
   proposal goes through the model program (family plan amendment, data
   rights class, eval suite) — not through a quiet re-enable. The
   canonical self-hosted gateway (model-serving-svc) accepts family-level
   artifacts only; nothing per-learner is registrable (binding contract
   has no learner dimension, receipt gate requires manifest-backed
   training).

## 4. Verification

- `apps/web` tests: a served-ready adapter row (ready + eval-passed,
  serving env configured) never reaches a tutor turn under `""`, `"on"`
  **or** `"legacy-opt-in"` (`personalization.test.ts`,
  `brain/__tests__/orchestrator-routing-receipt.test.ts`), the module
  exports no serving resolution (`lora-lifecycle.test.ts`), and the
  audited `disabled` training refusal — plus the legacy lifecycle
  bookkeeping suite running under the explicit opt-in.
- The audit trail: every refused training request writes
  `lora_train_request / disabled_by_policy` to the tenant audit log.

## 5. Retirement completion — inference side (CC-06, 2026-09-01)

**Status of the runbook in §3:** step 1 (default off) and the *serving*
half of steps 2–3 are now **complete in code**; the *operator* half of
step 3 (deleting adapter volumes on any legacy GPU host) remains an
operator action recorded as `BLOCKED_REAL_ENV` for this repository (no
host, credential, or inventory of legacy tenants is available here).

What changed at CC-06 (`P0-WEB-BRAIN-THIRD-INFERENCE-PATH`):

| Surface | Before CC-06 | After CC-06 |
|---|---|---|
| `apps/web/src/server/brain/llm.ts` Tier 1 (adapter via OpenAI-compatible runtime) | code present, unreachable by default | **deleted** — `GenerateInput` has no `adapter`; the only model path is `brain/aiSvcClient.ts` → `ai-svc POST /api/ai/brain/generate` (self-hosted-first through model-serving-svc, hosted fallback decided centrally) |
| `personalization.ts` `resolveAdapter` / `ResolvedAdapter` | gated: null unless `legacy-opt-in` | **deleted** — no inference-side resolution exists; the opt-in can no longer make an adapter serve |
| `personalization.ts` `evaluateAdapterForServing` (serving probe hitting the adapter runtime) | present | **deleted** — no model-runtime URL remains in the web app (enforced by `scripts/check-no-hosted-sdk-imports.mjs`) |
| `personalization.ts` `syncAdapterStatus` | training→ready triggered the serving probe | records the transition as **lifecycle history only**; a `ready` row is never probed and never served |
| `brain/orchestrator.ts` | called `resolveAdapter` and passed the adapter into `generate` | sends governed learner context (`getLearnerContext`) as the minimized `governed_context` prefix; stamps the central routing receipt on every decision trace |
| `triggerLoraTraining` (legacy training trigger) | audited `disabled_by_policy` refusal unless `legacy-opt-in` | **unchanged** — still refused by default; the opt-in now gates training bookkeeping only |
| `learner_adapters` rows (`evalPassedAt`, `evalDetail`) | lifecycle + serving eligibility | lifecycle history + erasure tombstones only |

**Data migration:** none required. No schema or row rewrite is needed —
existing `learner_adapters` rows are already history, and the FERPA
erasure cascade (`dataRights.ts` → `purgeAdapter`) is unchanged and still
verified against the trainer (DELETE + 404 check).

**Remaining operator action (per legacy tenant, if any):** unset
`AIVO_PER_STUDENT_LORA`; confirm `infra/lora` serving hosts receive no
traffic (the web app can no longer address them); delete adapter volumes
on those hosts; keep or erase `learner_adapters` rows with the tenant's
data. Recorded in `docs/aivo-model-program/evidence/cc-06/verification.md`
as `BLOCKED_REAL_ENV`.

**Permanent invariant, now structural:** the web app contains no code that
can resolve, probe, or call a per-learner adapter, and CI fails on any
re-introduction (`node scripts/check-no-hosted-sdk-imports.mjs`;
`apps/web/src/server/brain/__tests__/no-hosted-sdk-source-invariant.test.ts`).
