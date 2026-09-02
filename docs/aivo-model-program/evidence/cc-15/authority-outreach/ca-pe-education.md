# Authority outreach packet — Prince Edward Island Department of Education and Early Years

Mission CC-15 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- `ca-pe-education-curriculum-en` — version `unretrieved-2026-09-01` — en-CA — suggested HOLD_RIGHTS_UNCLEAR — Prince Edward Island — Curriculum topic page (princeedwardisland.ca/en/topic/curriculum) — NOT retrieved: HTTP 200 body is a Radware 'Verifying your browser' in
- `ca-pe-education-curriculum-fr` — version `unretrieved-2026-09-01` — fr-CA — suggested HOLD_RIGHTS_UNCLEAR — Île-du-Prince-Édouard — Programmes d'études (princeedwardisland.ca/fr/sujet/programmes-detudes) — NON récupéré: interstitiel Radware (HTTP 200)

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

1. Provide access to the curriculum pages and copyright terms (Radware bot verification blocked automated retrieval) or supply the documents and terms directly.
2. Licence for commercial generative-model training over the English and French curriculum documents.

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions (English/French; te reo Māori; Indigenous languages) kept distinct; no machine translation presented as authoritative.
- robots.txt and Content-Signal directives respected; content obtained only through the channel the authority designates.
