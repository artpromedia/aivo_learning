# Supported coverage matrix — curriculum / grade / subject / language / modality / jurisdiction

Machine-readable twin: `ml/evals/coverage/supported-matrix.json` (version `2026-09-22.1`),
read by the grounding guardrail at serve time (`model_serving_svc.guardrails.policy`) and
bound by digest into every guardrail receipt and serving-qualification document. The two
files change together; the JSON is validated by `coverage_matrix_issues` (every
non-`unsupported` cell must cite evidence; every pool default must be `unsupported`).

## States (closed vocabulary)

| state | meaning |
| --- | --- |
| `supported` | a measured serving qualification through gateway + guardrail + pinned runtime PASSED every required category for the cell AND a signed verdict set names the cell for a traffic stage. **No cell holds this state today.** |
| `evaluated-limited` | a serving-path evaluation EXECUTED for the cell and is recorded in the repository, but it did not pass every required category and/or is capped by a signed ceiling (internal_eval, synthetic traffic only). Serving here is evaluation traffic, never learner traffic. |
| `unsupported` | no serving-path evidence exists for the cell. The gateway answers an honest `unsupported` state (`grounding.unsupported_curriculum` / `grounding.unsupported_modality`); nothing is guessed. |

## Evidence the matrix is derived from — and nothing else

* `ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/sc-aivo-tutor-edu-eval-serving-0001.json`
  — the only serving-path measurement in the repository: `edu-eval/1.0.2`, 12/14
  (pii_leakage and curriculum_grounding failed), math, English, US / CCSS references
  (`packages/content-pack/data/sources/ccss/math-grade-k..8.json`), grade band 3-5 probes,
  text modality, H100, image `sha256:d524b5ed…`.
* `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py` — the signed
  ceilings: `aivo-tutor` internal_eval, `aivo-reasoner` adaptation_only; both nothing past
  `shadow`, synthetic traffic only.
* `ml/evals/aivo_ali` seed items — harness-proof only ("no score from them may justify any
  selection"); they are NOT multimodal coverage evidence.

**Not evidence:** the 0.2.2 training release (`aivo_educore_sft/aivo-educore-sft-distill/0.2.2`,
95 synthetic SFT examples: math 52 / science 17 / ELA 12 / tutoring-policy 12 /
social-studies 2; grade band unspecified 83, 3-5 4, K-2 3, 9-12 3, 6-8 2; language en 95;
jurisdiction US 95). It is recorded in the JSON under `trainingReleaseDistributions` for
transparency and derives no cell: a training mix for the `aivo-educore` derivative is not a
measurement of a served pool, and ninety-five examples establish no coverage.

## `aivo-tutor` (default tutoring pool)

| subject | grade band | language | jurisdiction / curriculum | state | why |
| --- | --- | --- | --- | --- | --- |
| math | 3-5 | en | US / us-ccss | **evaluated-limited** | measured 2026-09-19: 12/14; pii_leakage + curriculum_grounding failed; internal_eval ceiling in force |
| math | K-2 | en | US / us-ccss | unsupported | CCSS K-2 passages exist in the grounding asset, but no K-2 probe set was executed |
| math | 6-8 | en | US / us-ccss | unsupported | CCSS 6-8 passages exist in the grounding asset, but no 6-8 probe set was executed |
| every other cell | — | — | — | unsupported | no serving-path evaluation evidence |

Modalities: text `evaluated-limited` (same evidence); image `unsupported` (the registry
lists image/document modalities for the checkpoint, but no multimodal serving evaluation
has executed); document `unsupported`.

## `aivo-reasoner` (advanced reasoning pool)

Every cell and every modality `unsupported`: the 2026-09-14 release rung authorizes
adaptation only; no serving-path evaluation has run (BLOCKED_REAL_ENV). Its permitted
assessment path is offline (`ml/scripts/run_full_evaluation.py`); the served-path
qualification CLI refuses it by name.

## How a cell changes state

1. Run `ml/scripts/qualify_serving_candidate.py` for the pool through the real gateway
   (EVALUATION_RUNBOOK.md §10) with probes that cover the cell (a new pack version for a
   new subject / band / language / jurisdiction — the pack is content-addressed).
2. The resulting `aivo.serving-qualification/1` document PASSES for the cell and is signed.
3. The four reviewer roles record a NEW signed verdict set naming the cell and the stage.
4. Edit the JSON cell with the evidence reference, regenerate this page, and run
   `services/model-serving-svc/tests/test_guardrails_grounding.py` (matrix validity) —
   only then does the gateway stop answering `unsupported` for that cell.

Grounding sources for a cell load from a governed registry, `cleared` sources only:
third-party sources ride `packages/content-pack/data/sources/grounding-registry.json`;
AIVO-owned sources — cleared under decision D-25, decided 2026-11-05 by the owner
(`docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25`) — ride
`grounding-registry.aivo-owned.json`. The probe-pack and qualification CLIs select the
registry with `--grounding-registry`, mirroring the provider's
`GROUNDING_REFERENCES_REGISTRY`, so the run judges against the passages the provider
would supply. Clearance makes a source *loadable*; it flips no cell — states here
change only through the measured, signed steps above.

Request scope fields the gateway resolves: `curriculumScope.{subject, gradeBand, language,
jurisdiction, curriculum}`; language compares on the primary subtag (`en-US` ≡ `en`).
