# Owner attestation — AIVO-owned pedagogy/SFT seed sources (CC-27)

Reference: `AIVO-SFT-OWNER-ATTEST-2026-001`

## What this attestation covers

The following sources are repository-owned content (DATA_RIGHTS_PLAN §2.2 —
rights holder AIVO Learning), authored inside this repository for model-training
use. Every generated corpus item records the sha256 of the exact source bytes it
was produced from (`sourceReferences[].contentSha256`) and the sha256 of THIS
document (`rightsBasis.evidenceDigest`).

| Source id | Path | Kind |
|---|---|---|
| `aivo-pedagogy-sft-seed-bank` | `ml/datasets/tutor-agent/sft-seeds/pedagogy-seed-bank.v1.json` | pedagogy seed bank (strategies, hint ladders, misconception catalogue, scaffold templates, adult explanations, counterexample bank, extra scenarios) |
| `aivo-sft-coverage-matrix` | `ml/datasets/tutor-agent/sft-seeds/coverage-matrix.v1.json` | coverage matrix and per-slice minimums |
| `aivo-authored-trajectory-scenarios` | `ml/src/aivo_ml/corpus/trajectory_generator.py` | authored scenario banks (task prompts, expected answers, distractors) keyed to catalogue skill codes |
| `aivo-skill-catalogue` | `packages/skill-graphs/data/catalogue.generated.json` | AIVO skill catalogue: skill ids, labels, prerequisites (standards codes are identifiers, not copied standards text) |
| `aivo-curriculum-authority-graph` | `services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json` | authority ids, editions, languages, evidenced subjects |

No learner text, learner name, stable identifier, IEP/504 content, diagnosis,
voice, image or behavioural history is contained in, or was used to author, any
of these sources. No restricted textbook, third-party corpus, evaluation set or
private holdout was used.

## Attestation

An owner attestation is a **dated human act** (DATA_RIGHTS_PLAN §2.2, §5:
automation may never mint a grant or approval). It is recorded as a signed row
in `owner-attestation.signatures.jsonl` (append-only; HMAC via
`aivo_ml.acquisition.receipts.sign_document`, signer role `rights-owner`),
binding this document's digest and the digests of every source listed above.

Until such a row exists and verifies, `aivo_ml.corpus.sft_corpus.seeds.
rights_basis_status()` reports `awaiting_human_attestation` and the release-
candidate manifest is **HOLD**: generated items carry the rights-basis reference
and digest for audit, but no item may enter a released SFT manifest.

Operator action (records the attestation under your own named identity):

```
cd ml && AIVO_TRAINING_RECEIPT_KEY_V1=<key> PYTHONPATH=src \
  python3 scripts/build_sft_corpus.py attest --attested-by "<name, role>" \
  --statement "I attest that the listed sources are AIVO-owned and cleared for model training."
```
