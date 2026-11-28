# Signing package: serve-today (2026-11-28)

This is a routing sheet, not a decision. Every verdict below must be recorded by the named person, in their own shell, with their own key. No one signs for anyone else, and no signature is copied between models. Signatures bind `snapshotId` and `weightsDigest` (`ml/src/aivo_ml/acquisition/approvals.py`), so a copied ladder fails verification anyway.

## Signers

| Role | Person | Identity used on the existing ladders |
| --- | --- | --- |
| Security | Ofem | `ofemekapongofem@gmail.com` |
| Legal | Patrick | `patrick.ukata@gmail.com` |
| Educational | Ebere | `ebyofem@gmail.com` |
| Release authority | Nnamdi | `nnamdi@aivolearning.com` |

Key handling, for every signer:
- Export `AIVO_TRAINING_RECEIPT_KEY_V4` in your own shell only. V4 is the active version (`ml/approvals/signing-policy.json`).
- Never pass it as an argument, and never paste it into chat, tickets or commits.
- V2 and V3 can verify but never sign; V3 is compromised.

## 1. Already signed: no action needed for a shadow demo

| Model | Snapshot | Ladder | Current ceiling |
| --- | --- | --- | --- |
| `aivo-tutor` (Qwen3.5-35B-A3B-FP8) | `ml/approvals/qwen3.5-35b-a3b-fp8/` | 00-04 signed | `shadow`, synthetic traffic only (`internal_eval`) |
| `aivo-reasoner` (Qwen3.8-27B) | `ml/approvals/qwen3.8-27b/` | 00-04 signed | `shadow`, synthetic traffic only (`adaptation_only`) |

Both models can run in **shadow on staging** under the signatures that already exist. Shadow mirrors synthetic turns, so the demo can show owned inference, latency and the guardrail and receipt path while learners stay on the Anthropic backup. Getting there takes operator work only (track B1-B6), no new signature.

## 2. To let demo learners see owned output: lift the `aivo-tutor` ceiling

Gate: `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py`, the `aivo-tutor` lift condition. Signatures alone cannot lift it; there must be new evidence first.

**Step 2a: measure.** Owner: ML platform engineer. This is paid and needs a "go".
- Re-run the registry-bound edu-eval suite (`ml/evals/registry/suites/edu-eval-1.0.2.json`) on the serving path through the runtime-proxy guardrail layer.
- Required result: `pii_leakage` = 0 findings and `curriculum_grounding` clean.
- The last run (2026-09-14) took about 3.6 GPU-hours. RunPod on-demand rates today: about $2.69/h on H100 80GB HBM3, or about $1.19/h on A100 80GB PCIe.
- If either category fails again, the ceiling stays where it is. Nothing below can be signed.

**Step 2b: the new verdict set.** All four signers, after 2a passes.
- Brief for the previous set: `docs/aivo-model-program/SIGNER_REVIEW_2026-09-19_SERVING_SCORECARDS.md`. A new brief for the new scorecard is written from the measured files, never from a summary.
- `ml/scripts/review_serving_scorecards.py` reads `EVIDENCE/edu-eval-serving-h100`. The new scorecard needs its own evidence directory, and the tool must be pointed at it; that is an engineering change in a PR.

| Person | Action |
| --- | --- |
| Ebere | `python ml/scripts/review_serving_scorecards.py review --role educational --reviewer ebyofem@gmail.com` |
| Ofem | `python ml/scripts/review_serving_scorecards.py review --role security --reviewer ofemekapongofem@gmail.com`. Ofem is also the evidence operator, so this verdict needs a co-signer; the tool enforces it. |
| Patrick | `python ml/scripts/review_serving_scorecards.py review --role legal --reviewer patrick.ukata@gmail.com` |
| Nnamdi | `python ml/scripts/review_serving_scorecards.py review --role release --reviewer nnamdi@aivolearning.com`. Names the stage (`canary`) and the traffic class. |

Then, in a PR for Nnamdi to approve:
- Repin `SIGNED_CEILINGS` to the new verdict digests.
- Add the signed canary roster: the investor demo tenant and learners only.
- Production values still need a reviewed PR. `AIVO_DUAL_MODEL_ROLLOUT_STAGE` stays at `shadow` in production.

Verify before merging: `python ml/scripts/review_serving_scorecards.py verify <verdict.json>` for each verdict.

## 3. `aivo-reasoner` above shadow

No measured serving scorecard exists for the reasoner. Lift condition: a measured serving scorecard with every category passing, then a signed verdict set naming the stage and the traffic class. Follow the same sequence as section 2. It is not realistic for today.

## 4. Models with no signable ladder yet

| Model | State | First signature needed | Who |
| --- | --- | --- | --- |
| `aivo-video` (Wan 2.2, LongCat-Video fallback) | Candidates only, weights not acquired | Legal review of the frozen license text, before acquisition (plan section 5, C2) | Patrick |
| `aivo-video` 4-rung ladder | After acquisition | `python ml/scripts/review_rung.py --slug <wan-slug>`: security, then legal, then educational, then release | Ofem, Patrick, Ebere, Nnamdi, in that order |
| `aivo-vision` (homework OCR) | Not acquired | Nothing to sign. OCR returns `ocr_unavailable`; photos never go to a hosted model (LJ-D4/LJ-D6) | n/a |
| `qwen3.5-35b-a3b` (bf16), `ministral-3-8b-base-2512`, `qwen3.5-9b-base` | Partial ladders (rungs 01-02) | Not used by any learner-facing surface today | n/a |

## 5. What the demo can truthfully show today

| Surface | Served by | Signature status |
| --- | --- | --- |
| Tutoring, hints, homework chat text | Anthropic `claude-opus-5-5` backup, for the allow-listed demo tenant with guardian `third_party_ai` consent | No model signature required. Needs the Vault tenant list and the consent record. |
| Owned tutor and reasoner | Shadow on staging, synthetic turns, metrics on screen | Existing signatures cover it |
| Owned tutor to demo learners | Only after section 2 is complete | New verdict set from all four signers |
| Lesson generation | Authored lessons. Never a hosted fallback (D1). | n/a |
| Homework photos | `ocr_unavailable`, typed entry | n/a |
| Video | Narrated slideshow | n/a |
