# Authority outreach packet — Education Services Australia — Scootle, Mathematics Hub, MRAC host

Mission CC-15 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- `au-esa-scootle` — version `unretrieved-2026-09-01` — en-AU — suggested HOLD_RIGHTS_UNCLEAR — Scootle (scootle.edu.au) — ESA-run national digital-resource aggregator for the Australian Curriculum — NOT retrieved (HTTP 403 Cloudflare challenge on / and /e
- `au-esa-mathematics-hub` — version `site-2026-09-01` — en-AU — suggested HOLD_RIGHTS_UNCLEAR — Mathematics Hub (mathematicshub.edu.au) — 'Maths in Schools' resources funded by the Australian Government Department of Education, managed by ESA; '© Commonwea
- `au-acara-machine-readable-australian-curriculum-v9-0` — version `mrac-files-updated-2024-06-07` — en-AU — suggested HOLD_RIGHTS_UNCLEAR — Machine-readable Australian Curriculum (MRAC) Version 9.0 — RDF/XML, JSON-LD and SPARQL files ('Files updated 7 June 2024') hosted at scootle.edu.au/ec/p/mrac_d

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

1. Provide Scootle terms and per-item licences (site blocked); provide the Mathematics Hub Acknowledgements list of third-party material; confirm host terms for the MRAC files.

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions (English/French; te reo Māori; Indigenous languages) kept distinct; no machine translation presented as authoritative.
- robots.txt and Content-Signal directives respected; content obtained only through the channel the authority designates.
