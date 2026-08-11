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

- `apps/web` tests: default-off refusal of `resolveAdapter` (even with a
  ready, eval-passed adapter and configured serving), `"on"` not being a
  valid opt-in, and the audited `disabled` training refusal — plus the
  full legacy lifecycle suite running under the explicit opt-in.
- The audit trail: every refused training request writes
  `lora_train_request / disabled_by_policy` to the tenant audit log.
