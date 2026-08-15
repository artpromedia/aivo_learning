# Correction record — aivo-educore-v0.1.0 (2026-08-15)

The artifact files in this directory are immutable (content-addressed,
receipt-signed); this record corrects a CLAIM inside one of them without
rewriting it (docs/aivo-educore-production/GAP_LEDGER.md EP-41).

**What is wrong:** `campaign.json`'s `honesty` field says
"Real licensed data, real signed receipts, real evaluation — at CPU
scale." The third claim is false. `scorecard.json` shows every one of the
14 evaluation categories at `status: "not_run"` — 11 crashed with
`runner-error: KeyError: (0, -1)` (the campaign script's `build_generate`
indexed the model's output dict as a tensor;
`scripts/run_tutor_engine_campaign.py`, fixed by the EduCore production
program) and 3 lacked their assets (`membership_inference`,
`model_inversion`, `poisoning`). **Nothing was measured.** The evaluation
was attempted and crashed; `qualification_blockers.json` correctly lists
all 14 `category-not-run:*` blockers and the `shadow` stage ceiling.

**What remains true:** the corpus was real and licensed, the receipts are
real and were signed at run time, the training loss curves are real
measurements of a ~1.4 M-parameter CPU toy.

**Status of this artifact:** pipeline demonstration only. It must never
be described as an evaluated model, and no scorecard derived from this
directory may justify any traffic stage.

**Also noted:** `scorecard.json.runtimeImageDigest` contains the
placeholder string `"local-cpu-run (no container image)"` where a digest
belongs. Suite v2 (`edu-eval/2.0.0`) refuses placeholder strings in that
field (EP-46); this v1 artifact is left as shipped, with this record as
the correction.
