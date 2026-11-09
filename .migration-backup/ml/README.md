# `aivo-ml` — model-plane training pipelines

Workstream A8, gap-ledger row **GL-A8-7**. Implements the Track A and
Track B pipelines the charter names: licensed corpus, deduplication and
contamination controls, tokenizer, architecture configs, distributed
pretraining with checkpointing and recovery, and distillation.

## Status: only a TOY CPU proof artifact exists — no production model

This is the first thing to read, and it is deliberately at the top. The
machine-readable source of truth is
[`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`](../docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json),
enforced by `pnpm audit:model-program-truth`.

**No production-grade AIVO model exists.** One REAL but TOY artifact does:
`ml/artifacts/aivo-educore-v0.1.0/` — a from-scratch (track-b) decoder
trained on **CPU** on a tiny real corpus (vocab 640, ~1.6M tokens), with
signed HMAC receipts for pretrain and SFT and an honest loss history. It
proves the training/receipt/export machinery end-to-end; it proves **nothing**
about educational quality, safety, or GPU/production readiness. Its scorecard
**revision 2** (CC-04, 2026-09-01) executes all 14 evaluation categories on
CPU — 10 pass mechanically, the 4 pedagogical categories fail, 0 `not_run` —
which proves the evaluation *harness*, not the model (revision 1 had crashed
on every category; see `artifacts/aivo-educore-v0.1.0/CORRECTION.md`).
Specifically:

| Claim | Status |
| --- | --- |
| Pipeline code exists and runs | **Yes** — tests green |
| Training loop learns on a real objective | **Yes** — on toy data, on CPU |
| Recovery resumes rather than restarts | **Yes** — tested |
| Distributed harness wired for `torchrun` | **Yes** — untested above world_size 1 |
| A licensed **production-scale** corpus has been assembled | **No** — only a tiny real corpus for the toy run |
| A tokenizer has been trained on a real corpus | **Yes (toy)** — vocab 640, 3072 docs |
| A model has been pretrained | **Yes (toy CPU)** — `aivo-educore-v0.1.0`, from scratch |
| A **production-grade** model has been trained | **No** — requires real GPUs (BLOCKED_REAL_ENV) |
| The eval harness executes every category without runner errors | **Yes (toy CPU)** — scorecard `sc-aivo-educore-0.1.0-cpu-real-data-r2`: 14/14 executed, 10 passed / 4 failed / 0 `not_run`; pinned by `tests/test_eval_all_categories.py` |
| A baseline evaluation has produced real results | **No** — the toy-scale harness run above is not a baseline (local CPU process, no container image, ~1.4M params); BLOCKED_REAL_ENV until a production-grade artifact is evaluated on real GPUs |
| Anything is servable by model-serving-svc | **No** — no active traffic-stage binding |

The hosted-provider exit (GL-A8-2) depends on production-grade trained
models, so it stays open. The routing switch is in place to flip per model
as they qualify; none qualify, because no production-grade model exists.

Running the pipeline at production scale needs a licensed corpus, GPU
capacity and weeks of wall-clock. That is a program, not a commit, and this
package is the part of it that can be written and verified in advance.

## Why the gates are the interesting part

The pipeline's structure is conventional. What it adds is that **each
stage refuses to produce output it cannot justify**:

- **`corpus/manifest.py`** — a source with no license, or a license
  outside `TRAINING_LICENSE_ALLOWLIST`, is rejected. There is no "assume
  permissive" path. A `commercial-grant` must name the agreement it rests
  on. A revoked source is *tombstoned*, not deleted, because a model
  trained before the revocation was still exposed to that text.
- **`corpus/dedup.py`** and **`corpus/contamination.py`** — report, never
  delete. The caller decides, and the report is content-addressed so a
  receipt can bind to the exact control that ran. Contamination quarantines
  the *corpus* document, never the eval item: trimming the eval set instead
  would score the model on whatever it happened not to memorize.
- **`tokenizer/bpe.py`** — byte-level, so it cannot fail on a learner's
  real input (notation, emoji, diacritics, a mojibake paste). The merge
  list is never padded to hit a requested vocabulary size.
- **`training/config.py`** — `APPROVED_BASE_MODELS` is **empty**. Track A
  will not adapt a base whose terms nobody has read.
- **`training/pretrain.py`** — every exit writes a receipt. A crash writes
  `failed` with the exception; only a loop that reached `max_steps` writes
  `completed`.
- **`receipts.py`** — signing **fails closed** (no key, no signature) and
  **refuses to sign a run that did not complete**. `evaluate_promotion`
  blocks staging and above for a non-real corpus (invariant 19) and blocks
  traffic stages with no contamination scan.

The corpus, tokenizer and receipt modules have **no third-party
dependencies** and are importable without torch — the gates that decide
what may be trained at all do not depend on the ability to train.

## Layout

```
src/aivo_ml/
  corpus/manifest.py        licensed, content-addressed corpus manifest
  corpus/dedup.py           exact + MinHash/LSH near-duplicate detection
  corpus/contamination.py   n-gram containment against a held-out eval set
  corpus/shards.py          content-addressed token shards + mmap dataset
  corpus/provenance.py      synthetic item provenance gate (MTO-15)
  tokenizer/bpe.py          byte-level BPE trainer + encoder
  training/config.py        architecture / optimizer / run configs
  training/model.py         decoder-only transformer LM (torch)
  training/pretrain.py      DDP loop, checkpointing, recovery, receipts
  training/distill.py       KL distillation (Track A compression)
  training/sft.py           supervised fine-tuning (prompt-masked loss)
  training/dpo.py           preference post-training (frozen-ref DPO)
  training/quantize.py      dynamic int8 + measured cost report
  tokenizer/manifest_tokenizer.py  tokenizer↔manifest digest binding
  evals/                    versioned edu eval suites + scorecards
  evals/generation.py       typed forward-output adapter + bounded greedy
                            generation (CC-04; the eval runner's ONLY model path)
  evals/assets.py           content-addressed eval-asset supply (fail-closed)
  export.py                 content-addressed, tamper-refusing bundles
  runtime.py                minimal HTTP runtime (version-attributed)
  campaign.py               training-campaign runner (claims from
                            model-serving-svc; K8s Job / operator host)
  receipts.py               signed training receipts + the promotion gate
```

## Development

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q
.venv/bin/ruff check src tests
.venv/bin/mypy src
```

Tests that need torch use `pytest.importorskip`, so the corpus, tokenizer
and receipt suites run in an environment without it.

## Known remainders

These are the honest gaps, named so they are trackable rather than
discovered later:

1. **No licensed corpus.** Sourcing and licensing is a procurement
   program. The manifest format and gate are ready for it.
2. **`APPROVED_BASE_MODELS` is empty.** Track A cannot start until bases
   are benchmarked and their licenses recorded.
3. **Distributed execution is unexercised above world_size 1.** The
   `torchrun` wiring is present and the single-process path runs the same
   code, but multi-node behaviour, gradient sync at scale and failure
   recovery mid-run have not been observed.
4. ~~`TokenDataset` holds the whole token stream in memory.~~ **Closed**:
   `corpus/shards.py` provides content-addressed immutable token shards
   and `MemmapTokenDataset`, equivalence-pinned against `TokenDataset` by
   test; the campaign runner trains through it.
5. ~~The promotion gate is not yet wired into model-serving-svc.~~
   **Closed**: `POST /internal/deployments` now requires the signed
   receipt and consults `evaluate_promotion` fail-closed; pre-gate rows
   are explicit `unverified_legacy` and cannot justify promotions
   (ADR 0018, migration 0215).
6. ~~No quantization.~~ **Closed**: `training/quantize.py` (dynamic int8
   with a measured size/loss report and a safe state-dict loader).
7. ~~No preference post-training.~~ **Closed**: `training/sft.py`
   (prompt-masked supervision) and `training/dpo.py` (frozen-reference
   DPO), both writing honest receipts on every exit.
