# Authority outreach packet — ACARA — Australian Curriculum Version 9.0 / 8.4 and MRAC

Mission CC-15 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- `au-acara-australian-curriculum-v9-0` — version `9.0-endorsed-2022-05-10` — en-AU — suggested HOLD_RIGHTS_UNCLEAR (review fix 2026-09-02: inline third-party markers unobservable in client-rendered pages) — The Australian Curriculum, Version 9.0 (www.australiancurriculum.edu.au; the v9 host now redirects here) — F-10 learning areas, general capabilities, cross-curr
- `au-acara-v9-0-mathematics-foundation-year` — version `9.0-endorsed-2022-05-10` — en-AU — suggested HOLD_RIGHTS_UNCLEAR (review fix 2026-09-02: retrieved bytes are a client-rendered shell, 0 'AC9' codes) — Australian Curriculum v9.0 — Mathematics, Foundation Year (F-10 learning-area page; footer 'Copyright © 2026 ACARA' linking the CC BY terms; content description
- `au-acara-v9-0-downloads` — version `9.0-endorsed-2022-05-10` — en-AU — suggested REJECTED — Australian Curriculum v9.0 — Downloads page (Word versions per curriculum element; Excel file of the entire curriculum; v8.4 vs v9.0 comparative information) — 
- `au-acara-machine-readable-australian-curriculum-v9-0` — version `mrac-files-updated-2024-06-07` — en-AU — suggested HOLD_RIGHTS_UNCLEAR — Machine-readable Australian Curriculum (MRAC) Version 9.0 — RDF/XML, JSON-LD and SPARQL files ('Files updated 7 June 2024') hosted at scootle.edu.au/ec/p/mrac_d
- `au-acara-australian-curriculum-v8-4` — version `8.4-2018-10-26` — en-AU — suggested REJECTED — The Australian Curriculum, Version 8.4 (v8.australiancurriculum.edu.au; 26 October 2018) — archived edition; CC BY 4.0 terms identical to v9.0 BUT the v8 host's

## Requested grant scope (identical across packets; strike what is not needed)

| Dimension | Request |
|---|---|
| Commercial model training | Explicit permission to use the named editions as training data for AIVO's commercially deployed generative and embedding models (not just instructional/reference use). |
| Adaptation | Permission to segment, normalise, translate for internal alignment (never republished as authoritative), and create derived instructional items. |
| Derived weights | Confirmation that model weights derived in part from the material are owned by AIVO and are not themselves subject to the licence's attribution/share-alike obligations beyond a model-card attribution. |
| Evaluation | Permission to build private evaluation sets (held out, never published) from the material. |
| Storage / retention | Retention of the immutable raw-zone copy and licence snapshot for the life of any model trained on it plus 7 years, for audit and revocation. |
| Attribution | Exact attribution wording and where it must appear (model card, product notices, API responses). |
| Revocation | Notice channel, notice period, and whether revocation reaches already-trained models or only future manifests. |
| Jurisdiction | Governing law and whether the grant is worldwide. |
| Versions | The exact editions/versions and language editions listed below, and how new editions are notified. |
| Uses | Tutoring, lesson planning, assessment item generation, teacher tools; no learner-specific weights; deterministic planner remains decision authority. |

## Specific questions for this authority

1. Confirm that CC BY 4.0 (section 2 of the terms) covers commercial generative-model training of curriculum content and that the attribution statement in section 5 satisfies the licence for a model card.
2. Provide the MRAC files (RDF/XML, JSON-LD, SPARQL; updated 7 June 2024) or the Excel/Word downloads through a channel not subject to the robots.txt disallow on /download and *.pdf and the Scootle host block; and a machine-readable list of third-party elements and Excluded Materials.
3. State whether the v8.4 archive's Content-Signal ai-train=no is intended to reserve rights over CC BY content.
4. Confirm the effective date of the current Copyright and terms of use (page text 'Last updated: April 2021'; HTTP Last-Modified Tue, 01 Sep 2026 14:59:43 GMT) and provide a channel through which the rendered F-10 content (content descriptions, elaborations, achievement standards) can be retrieved with its per-element third-party markers, since the public pages render that content client-side.

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions (English/French; te reo Māori; Indigenous languages) kept distinct; no machine translation presented as authoritative.
- robots.txt and Content-Signal directives respected; content obtained only through the channel the authority designates.
