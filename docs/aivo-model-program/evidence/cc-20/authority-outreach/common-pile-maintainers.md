# Authority / publisher outreach packet — Common Pile maintainers (r-three / EleutherAI / Hugging Face org common-pile)

- Mission: CC-20 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-02T02:30:22Z
- Publisher / authority: Common Pile maintainers (r-three / EleutherAI / Hugging Face org common-pile)
- Status: **DRAFT — NOT SENT**. A human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: research consortium (GitHub issues / HF discussions) — provenance questions only).

## What AIVO has observed (evidence on file)

- `common-pile-v0.1` @ `v0.1-2025-06-06` — The Common Pile v0.1 (arXiv 2506.05209; HF org common-pile) — 8 TB of 'public domain and openly licensed text' from 30 raw source families; WRAPPER CARD: the collection asserts no licence of its own —
  - retrieved 2026-09-01T23:09:05Z HTTP 200, sha256 `951d62453eab8cd666a7fa2d881cec89140db32b9daa7f1362aa1acec8e3a357`, 259834 bytes
  - licence identifier on file: `unknown`; automation suggestion: **REJECTED** (issues: licence.ambiguous, licence.attribution_required, licence.commercial_unclear, licence.identifier_unresolved, licence.model_training_unclear, licence.redistribution_unclear, privacy.personal_data_present, terms.no_effective_from, third_party.unresolved)
- `common-pile-v0.1-libretexts` @ `v0.1-2025-06-06` — Common Pile family libretexts — LibreTexts textbook sections whose page licence statement is PD, CC BY, CC BY-SA or GFDL (NC-SA pages excluded by the pipeline); per-document licence in metadata; K-12 
  - retrieved 2026-09-01T23:11:54Z HTTP 200, sha256 `d5d9c79c1beb3e9b5ea5906a2879e985cee64031e81a54f73e6a9769fc49e9e4`, 2494 bytes
  - licence identifier on file: `CC-BY-4.0`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.ambiguous, licence.attribution_required, terms.no_effective_from, third_party.unresolved)
- `common-pile-v0.1-oercommons` @ `v0.1-2025-06-06` — Common Pile family oercommons — OER Commons items released as PD / CC BY / CC BY-SA (search-query filtered); lesson plans, worksheets, syllabi; K-12 fit HIGH; oercommons.org answered HTTP 403 to this 
  - retrieved 2026-09-01T23:11:54Z HTTP 200, sha256 `87e66143717daec8005276b48cc2a26279b75554fa7ea62fb32857ff9e57d66a`, 2554 bytes
  - licence identifier on file: `CC-BY-4.0`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.ambiguous, licence.attribution_required, privacy.personal_data_possible, terms.no_effective_from, third_party.unresolved)
- `common-pile-v0.1-pre-1929-books` @ `v0.1-2025-06-06` — Common Pile family pre_1929_books — 137,127 US books published before 1929 / 73.8 GB (HathiTrust Hathifiles catalogue; text from the Internet Archive); public domain in the USA; children's/juvenile su
  - retrieved 2026-09-01T23:11:53Z HTTP 200, sha256 `bdddeb53c66827257adae804a37ca31ce856d23971dfa290a3ac2027b28eb1af`, 2293 bytes
  - licence identifier on file: `public-domain`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: terms.no_effective_from, third_party.unresolved)
- `common-pile-v0.1-library-of-congress` @ `v0.1-2025-06-06` — Common Pile family library_of_congress — 135,500 English public-domain books / 47.8 GB from the LoC 'Selected Digitized Books' collection (OCR text via LoC APIs); README declares license: cc-by-4.0 fo
  - retrieved 2026-09-01T23:11:53Z HTTP 200, sha256 `31ed1f8ef93ec857b6df90616716324fe28bc395a06b5e81aea0ef9ce5b57db4`, 2504 bytes
  - licence identifier on file: `public-domain`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: terms.no_effective_from, third_party.unresolved)

## Summary

Every family README warns that license laundering and inaccurate metadata may assign incorrect licences; the wrapper holds no rights. Evidenced deletion/revocation routes are limited to the README "start a discussion" report route (no removal commitment, SLA or propagation statement) and the Hugging Face Terms of Service DMCA/removal route; 12 of 30 family READMEs state a per-document licence field in record metadata; origin-level opt-out is unevidenced. Volumes are on file from the README statistics tables and paper Table 4 (raw/filtered). AIVO would re-verify selected education-relevant strata at their origin and needs stable per-record origin identifiers and a documented deletion/takedown protocol.

## What we would ask the publisher to confirm or grant (exact)

1. Confirmation that every record carries a resolvable origin URL/id and the licence string as observed at collection time (and which families lack a per-document licence field).
2. A documented takedown/removal protocol (who acts, on what evidence, in what time) and how removals propagate to the *_filtered datasets and the Comma training dataset.
3. Per-family collection dates (snapshot pinning) and dedup/contamination reports (PG19 overlap).

## Questions for the publisher

- Which families were fully manually audited vs LLM-assisted (cccc)?
- Is there any data-subject (personal data) removal route beyond the regex PII redaction described in the paper?

## What AIVO will NOT do until a grant/decision exists

- No download of content into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
