# `aivo-ml` — model-plane training pipelines

Workstream A8, gap-ledger row **GL-A8-7**. Implements the Track A and
Track B pipelines the charter names: licensed corpus, deduplication and
contamination controls, tokenizer, architecture configs, distributed
pretraining with checkpointing and recovery, and distillation.

## Status: one CPU-scale demonstration artifact; no production model

This is the first thing to read, and it is deliberately at the top.
(Corrected 2026-08-15 by the EduCore production audit — the previous
version of this section predated the 2026-08-12 CPU campaign and
understated the state; see docs/aivo-educore-production/GAP_LEDGER.md
EP-40.)

**No production-scale model has been trained.** What exists is the
pipeline — real, runnable, tested code — plus ONE toy-scale proof
artifact: `artifacts/aivo-educore-v0.1.0/` (~1.4 M parameters, trained
2026-08-12 in 84 s on CPU from the real licensed corpus, track-b, signed
receipts). It is a pipeline demonstration, hard-ceilinged at `shadow`,
and its evaluation NEVER produced a measured verdict (all categories
`not_run` — a runner crash the EduCore production program repairs; the
artifact record's own "real evaluation" wording overstates and is
corrected in `artifacts/aivo-educore-v0.1.0/CORRECTION.md`).

| Claim | Status |
| --- | --- |
| Pipeline code exists and runs | **Yes** — full suite on CPU (see CI `ml-validate` for the current count) |
| Training loop learns on a real objective | **Yes** — on toy data, on CPU |
| Recovery resumes rather than restarts | **Yes** — tested |
| Distributed harness wired for `torchrun` | **Yes** — untested above world_size 1 |
| A licensed corpus has been assembled | **Yes** — 35 sources, ~8.6 M chars; approvals are DELEGATED pending independent review |
| A tokenizer has been trained on real corpus | **Yes** — toy vocab (640), proof only |
| A model has been pretrained | **Toy scale only** — the artifact above; never at production scale |
| A model has been distilled | **No** |
| Anything is servable by model-serving-svc | **Mechanically yes (pipeline proof); nothing is deployed and nothing qualifies** |
| Any evaluation category measured against an artifact | **No** — repaired in this branch; a measured scorecard requires a real run |
| Track A can load approved base weights | **Machinery lands in this branch; no base is approved, so nothing loads** |

The hosted-provider exit (GL-A8-2) depends on trained models, so it stays
open. The routing switch is in place to flip per model as they qualify;
none qualify, because none exist at production scale.

Running the pipeline at scale needs approved base models, ratified
training data, GPU capacity and weeks of wall-clock. That is a program,
not a commit (docs/aivo-educore-production/), and this package is the
part of it that can be written and verified in advance.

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
