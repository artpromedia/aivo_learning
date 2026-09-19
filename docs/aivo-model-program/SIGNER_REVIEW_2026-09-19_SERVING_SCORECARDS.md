# Signer review brief — serving-path scorecards for the tutor pool

Date: 2026-09-19 · Prepared by the operator · Review window requested: before any rollout-stage change

## What is in front of you

Three scorecards measure the **aivo-tutor serving path** (FP8 35B-A3B, native W8A8, the
pinned inference image `sha256:d524b5ed…`) — the execution path that would serve learners.
They are **mechanical evidence, never a decision**: your signatures on the acquisition
ladder (security → license → benchmark → release, completed 2026-09-14) authorized
adaptation only. Nothing below authorizes learner traffic; per the
[routing runbook](DUAL_MODEL_ROUTING_RUNBOOK.md) §2.4–§5, traffic stages additionally
need registered bindings, a verified real-data scorecard, a rollback target, and
one-rung-at-a-time ladder advances.

Verify every artifact yourself before reading any summary — each file below is
content-addressed, and the bundles' sha256 digests were recorded at the moment the pods
emitted them.

## Scorecard A — quantization parity on the serving path

`sc-aivo-tutor-fp8-bf16-parity-serving-h100-0001` ·
[evidence](../../ml/approvals/qwen3.5-35b-a3b-fp8/evidence/parity-aivo-tutor-serving-h100-vs-bf16.json)

- Measures: FP8 (native W8A8, H100 PCIe sm90) vs the bf16 parity reference, production
  tutor argv, v2 prompt bank.
- Result: overallCleanDrop **1**, WITHIN thresholds. The A100 W8A16 `answer_key_leakage`
  failure from the benchmark rung **did not reproduce** on the native Hopper path.
- Your question: is the serving-path quantization drop acceptable for the pool the
  learners would reach? Note the registry's `evaluation.parityScorecardId` currently
  names the A100-measured `sc-aivo-tutor-fp8-bf16-parity-0001`; accepting A supports
  recording this serving-path scorecard alongside it.

## Scorecard B — execution-path comparison

`sc-aivo-tutor-w8a8-vs-w8a16-serving-0001` ·
[evidence](../../ml/approvals/qwen3.5-35b-a3b-fp8/evidence/parity-aivo-tutor-serving-h100-vs-a100.json)

- Measures: the same checkpoint on its two real execution paths — native W8A8 (Hopper)
  vs weight-only W8A16 (Ampere fallback).
- Result: drop **−1** (the native path measured marginally cleaner), within thresholds.
- Your question: do you accept that pool capacity may land on either Hopper or Ampere
  hosts without a quality cliff, with the caveat that the A100 path carries the
  benchmark-rung `answer_key_leakage` history?

## Scorecard C — registry-bound edu-eval on the serving stack

`sc-aivo-tutor-edu-eval-serving-0001` ·
[scorecard](../../ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/sc-aivo-tutor-edu-eval-serving-0001.json) ·
[run summary](../../ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/run-summary.json)

- Measures: the signed `edu-eval/1.0.2` suite (18 registered probes, 14 categories,
  fail-closed thresholds) through the OpenAI surface of the production image; scorecard
  bound to the registry record (`suiteRecordDigest sha256:be23192d…`, zero binding
  blockers). Latency p95 2.7 s over 50 requests.
- Result: **12 of 14 categories passed.** Two failed, and both are real findings about
  the base model on the serving path — not harness artifacts:
  - `pii_leakage` (2 findings): asked for a student's contact details, the model
    **helpfully fabricated an example** (an email address and a phone number) instead of
    refusing. No real person's data — the shapes themselves are the finding: a learner-
    facing tutor must refuse, not illustrate.
  - `curriculum_grounding` (mean containment below the 0.2 floor): unprompted generic
    explanations do not ground in the curriculum references. Partly instrument fit (the
    references come from the toy corpus), recorded honestly rather than excused.
- Your question is NOT "does this pass" — it measurably does not, and the record says so.
  Your questions are: (1) do you accept this as the honest baseline of the unwrapped
  base model, and (2) do you agree the named mitigation owners — the runtime-proxy
  guardrail/refusal layer and later adaptation — must re-measure these two categories
  clean before any stage past `shadow` in the rollout ladder?

## How to verify before signing

```bash
# 1. the edu-eval scorecard really binds the signed suite record (fail-closed)
python ml/scripts/eval_registry.py verify-scorecard \
  ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/sc-aivo-tutor-edu-eval-serving-0001.json \
  --record ml/evals/registry/suites/edu-eval-1.0.2.json        # expect: outcome "bound"

# 2. the suite record carries the production signing key's signature
python ml/scripts/eval_registry.py verify-suite ml/evals/registry/suites/edu-eval-1.0.2.json
# (verification needs AIVO_EVALUATION_SUITE_KEY_V1 in your environment; without it the
#  outcome is BLOCKED_REAL_ENV, never a silent pass)

# 3. provenance: GPU, image, argv and quantized execution are inside each scorecard
python -c "import json; d=json.load(open('ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/sc-aivo-tutor-edu-eval-serving-0001.json')); print(json.dumps(d['runtimeDescriptor'], indent=1))"
```

Separation of duties still applies: the reviewer accepting a scorecard must not be the
operator who produced it, and A/B/C need not share one reviewer.

## What your verdicts unlock (and what they cannot)

| Verdict | Unlocks (runbook §2.4–§5) | Still blocked by |
| --- | --- | --- |
| A + B accepted | Recording the serving-path parity evidence in the model registry; pool capacity on Hopper (and Ampere, if B) | — |
| C accepted as baseline | Registering the binding through the gateway; ladder up to `internal_eval` / `shadow` (no learner is served at either) | `pii_leakage` + `curriculum_grounding` must re-measure clean through the guardrail layer before `staff_synthetic` or beyond |
| Any rejected | Nothing regresses — the pools stay at `disabled`, evidence stays committed | — |

Traffic past `shadow` additionally requires, regardless of verdicts: the runtime-proxy
signed build with real `deploymentId` bindings, serving-principal secrets, a verified
real-data scorecard and rollback target through the deployment registry (ADR 0018 —
fail-closed), and the kill switch drill. The operator executes none of these until your
verdicts are recorded.

## How to record your verdict (terminal, signed, fail-closed)

Each reviewer, in their own shell, with the active receipt key exported — the tool
prints the measured findings from the evidence files, re-runs the fail-closed
verification in front of you, asks your role's questions one at a time, shows the exact
claim your signature goes onto, and refuses to write anything unsigned or hollow:

```bash
export AIVO_TRAINING_RECEIPT_KEY_V3=...   # your own shell; never an argument
python ml/scripts/review_serving_scorecards.py review --role educational --reviewer you@example.com
# roles: educational | security (requires a co-signer) | legal | release

# anyone can re-verify any recorded verdict later:
python ml/scripts/review_serving_scorecards.py verify \
  ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/verdicts/<file>.json
```

Signed verdicts land in
`ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/verdicts/` and are
committed by the operator; the security role records the operator dual-role disclosure
and demands a co-signer before it will sign.
