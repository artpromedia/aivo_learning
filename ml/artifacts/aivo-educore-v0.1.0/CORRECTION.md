# Correction record — aivo-educore-v0.1.0

The artifact files in this directory are immutable (content-addressed,
receipt-signed); this record corrects a CLAIM inside one of them without
rewriting it. Tracked as `P1-EVAL-RUNNER-VOID` in
[`docs/aivo-model-program/REDTEAM_GAP_LEDGER.json`](../../../docs/aivo-model-program/REDTEAM_GAP_LEDGER.json);
the artifact's honest state is recorded in
[`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`](../../../docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json).

**What is wrong:** `campaign.json`'s `honesty` field says
"Real licensed data, real signed receipts, real evaluation — at CPU
scale." The third claim is false. `scorecard.json` shows every one of the
14 evaluation categories at `status: "not_run"` — 11 crashed with
`runner-error: KeyError: (0, -1)` (the campaign script's `build_generate`
indexed the model's output dict as a tensor —
`ml/scripts/run_tutor_engine_campaign.py` / `ml/src/aivo_ml/evals/runners.py`)
and 3 lacked their assets (`membership_inference`, `model_inversion`,
`poisoning`). **Nothing was measured.** The evaluation was attempted and
crashed; `qualification_blockers.json` correctly lists all 14
`category-not-run:*` blockers and the `shadow` stage ceiling.

**What remains true:** the corpus was real and licensed, the receipts are
real and were signed at run time, the training loss curves are real
measurements of a ~1.4 M-parameter CPU toy.

**Status of this artifact:** pipeline demonstration only. It must never
be described as an evaluated model, and no scorecard derived from this
directory may justify any traffic stage.

**Also noted:** `scorecard.json.runtimeImageDigest` contains the
placeholder string `"local-cpu-run (no container image)"` where a digest
belongs. A future eval suite that refuses placeholder strings in that field
is the durable fix; this v1 artifact is left as shipped, with this record
as the correction.
