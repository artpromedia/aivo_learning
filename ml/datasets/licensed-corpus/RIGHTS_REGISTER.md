# Licensed Corpus — Rights Register

> Corpus: `aivo-licensed-corpus` v1.0.0
> Manifest digest: `sha256:b871d93d0b88101b3540262b0e89e580ecadd772929d50335046eea0d8486cac`
> Acquired: 2026-08-12 by `ml/scripts/acquire_licensed_corpus.py` (35 sources:
> 21 Project Gutenberg works + 14 Simple English Wikipedia topic groups;
> 3,072 documents; 8,636,797 characters). Machine-readable source records:
> `training_sources.json`. Per-source license, provenance URL, and fetch
> evidence live on the manifest itself; skipped/refused fetches in `SKIPPED.md`.

## License basis

| Class | Sources | Basis |
|---|---|---|
| public-domain | 21 Gutenberg works | US copyright expired; PG boilerplate stripped at fetch time so the ingested text is the public-domain work itself, not Project Gutenberg's trademarked packaging |
| CC-BY-SA-4.0 | 14 Simple English Wikipedia topic groups | Wikipedia's license (4.0 since June 2023); legalcode snapshot in `license-evidence/CC-BY-SA-4.0.txt`; per-article attribution on every document and in `ATTRIBUTION.md`. **Share-alike obligation recorded**: redistribution of derivative *text* must remain BY-SA — a release decision must consult this row |

## Human approval (training use)

- **Decision**: APPROVED for model-training use in the aivo-educore Track-B
  program, per the operator's session-directed instruction of 2026-08-12.
- **Approver of record**: platform-operator (session-directed approval,
  2026-08-12).
- **Honest capacity note**: this approval is operator-only. Independent
  legal review of the license determinations (especially the CC-BY-SA
  share-alike scope as applied to model weights, an unsettled question) and
  SME review of content suitability remain OPEN program needs and are
  tracked as rollout conditions, not assumed away.

## Determination: vendor data (Anthropic / Google / OpenAI) — REFUSED for now

Asked and answered 2026-08-12:
1. None of the three publishes its training corpora — nothing to acquire.
2. Their model OUTPUTS are barred as training data for competing models by
   each vendor's standard terms, and our own gate independently refuses
   them: every source class is grant-required, so vendor-derived synthetic
   data cannot enter a manifest without a recorded agreement.
3. The lawful routes, if wanted later: (a) a negotiated commercial
   data/distillation license → register as `commercial-grant` with the
   agreement named in `license_ref`; (b) Track A adaptation of an
   open-weight base — `gpt-oss` (Apache-2.0, allowlisted license) is a
   real candidate pending terms review + benchmark + an
   `APPROVED_BASE_MODELS` entry; Gemma's custom license needs legal review
   before it could qualify. Both require GPU compute this environment does
   not have.

## Deliberately excluded (fails the allowlist — do not "just add")

Khan Academy (CC-BY-**NC**-SA), MIT OCW (CC-BY-**NC**-SA), CK-12 (custom
license), Common Core standards text (custom public license), Common Crawl
derivatives (C4/FineWeb — packaging licenses do not clear the underlying
page copyrights; ingesting them would be the assume-permissive path the
gate exists to forbid).
