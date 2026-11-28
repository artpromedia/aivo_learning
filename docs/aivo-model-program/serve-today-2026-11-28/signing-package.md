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

Both models can run in **shadow on staging** under the signatures that already exist. As of 2026-11-28 they are parked for hosted-only testing (section 5).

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

## 5. What staging serves today (hosted-only testing)

Decision for 2026-11-28: test the product end to end on hosted vendors and park the self-hosted models. Guardrails get tightened again once the system is verified. Production joins the test through 2026-12-05 only (section 6).

Staging settings (`infra/helm/aivo-service/values-staging-ai-svc.yaml`, Vault `secret/aivo-staging/ai`):
- `AIVO_SELF_HOSTED_FIRST: "off"`. Owned inference is skipped and text goes straight to the Anthropic test bridge.
- `AIVO_TEST_BRIDGE_TENANTS=*`, in Vault. Every staging tenant is admitted.
- `SPEECH_BUDDY_TTS_PROVIDER: "openai"`. Speech Buddy voice is served by OpenAI TTS.
- `SPEECH_BUDDY_STT_PROVIDER: "whisper"`. Speech Buddy transcription is served by OpenAI Whisper.

The per-learner guardian `third_party_ai` consent is still required; there is no bypass. A learner without it is refused. Grant it from the parent app's AI processing toggle or the onboarding AI opt-in.

| Surface | Served by on staging | Signature status |
| --- | --- | --- |
| Tutoring, hints, homework chat text | Anthropic `claude-opus-5-5` via the test bridge, any staging tenant, with guardian `third_party_ai` consent | None required |
| Lesson generation | Anthropic via the test bridge (`lesson_generation` role) | None required |
| Speech Buddy voice and transcription | OpenAI TTS and Whisper, with guardian `third_party_ai` consent | None required |
| Owned tutor and reasoner | Parked (`AIVO_SELF_HOSTED_FIRST=off`). Set it back to `"on"` to resume shadow under the existing signatures. | Existing signatures cover shadow |
| Owned tutor to learners | Only after section 2 is complete | New verdict set from all four signers |
| Homework photos | `ocr_unavailable`, typed entry. Never sent to a hosted model. | n/a |
| Video | Narrated slideshow | n/a |

Consent records written for testing are tagged `evidence_ref = 'staging-operator-test:user-authorized-2026-11-28'` in `aivo_web_staging.consents`. To revoke them, run in one transaction:

```sql
UPDATE consents SET status = 'revoked', revoked_at = now()
WHERE evidence_ref = 'staging-operator-test:user-authorized-2026-11-28' AND status = 'active';
```

## 6. Production hosted-vendor window (2026-11-28 to 2026-12-05)

Decision for 2026-11-28: production runs the same hosted-vendor test for about a week, then reverts to self-hosted models. The window is enforced in code (`services/ai-svc/src/ai_svc/services/hosted_vendor_window.py`):
- `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL` (YYYY-MM-DD, inclusive, at most 14 days ahead) is required. Without it, or with a date more than 14 days out, production refuses to boot the test bridge or OpenAI speech.
- After the date passes, the bridge stops serving at runtime, hosted speech returns `owned_media_unavailable`, and a restart refuses to boot with the hosted settings.

Production settings (`values-production-ai-svc.yaml`, `values-production-learning-svc.yaml`, Vault `secret/aivo-prod/ai`):
- ai-svc: `AIVO_TEST_BRIDGE_ENABLED: "true"`, `AIVO_TEST_BRIDGE_MODEL: "claude-opus-5-5"`, `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-05"`, `SPEECH_BUDDY_TTS_PROVIDER: "openai"`, `SPEECH_BUDDY_STT_PROVIDER: "whisper"`. `AIVO_SELF_HOSTED_FIRST` stays `"on"`.
- learning-svc: `AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"`, `AIVO_TEST_BRIDGE_ENABLED: "true"`, `AIVO_FEATURE_GENERATED_LESSONS: "true"`.
- Vault: `AIVO_TEST_BRIDGE_TENANTS=*`.
- Red-team same-family overrides stay refused in production, so unified envelope gates remain off there.

Guardian `third_party_ai` consent is required for every learner before hosted text or speech is served. Operators do not write production consents.

Compliance: `docs/compliance/DRAFT-subprocessor-register-update-2026-11-27.md` records that production hosted processing needs an executed DPA, counsel sign-off and a 30-day district notice. Those were deferred by owner decision for this window.

Revert (by 2026-12-05):
1. ai-svc production values: remove the five keys above.
2. learning-svc production values: set `AIVO_LESSON_SCRIPT_MODE` back to `"authored_only"`, and remove `AIVO_TEST_BRIDGE_ENABLED` and `AIVO_FEATURE_GENERATED_LESSONS`.
3. Vault: remove `AIVO_TEST_BRIDGE_TENANTS` from `secret/aivo-prod/ai`.
4. Revert the matching tests and regenerate the release records: `node scripts/release/adaptive-runtime-policy.mjs`, `generated-lesson-promotion.mjs`, `adaptive-learning-scope.mjs --write`, `unserved-coverage-cells.mjs --write`, `teaching-scope-registry.mjs --write`.