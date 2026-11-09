# Authority outreach packet — Tasmania DECYP and TASC

Mission CC-15 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- `au-tas-decyp-curriculum` — version `page-published-2026-06-04` — en-AU — suggested TRAINING_CANDIDATE — Tasmania DECYP — Curriculum page (decyp.tas.gov.au/learning/primary-school-to-year-12/curriculum, 'Published June 4, 2026'): four frameworks — EYLF (Birth-Year 
- `au-tas-tasc-senior-secondary-courses` — version `copyright-page-2026-09-01` — en-AU — suggested HOLD_RIGHTS_UNCLEAR — TASC (tasc.tas.gov.au) — senior secondary accredited course documents and certification (Years 11-12); Copyright and Disclaimer page: CC BY 4.0 unless indicated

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

1. Confirm CC BY 4.0 covers commercial generative-model training for DECYP and TASC course documents; provide the effective date of the TASC terms and a list of Excluded Material and exam-paper third-party parts.
2. Confirm the effective date of the current DECYP Copyright and Disclaimer wording (the page's JSON-LD dateModified is 2026-07-13T00:18:57+00:00; no HTTP Last-Modified header) and confirm that the curriculum page at /learning/primary-school-to-year-12/curriculum/ contains no Excluded Material other than the Tasmanian Government logos.

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions (English/French; te reo Māori; Indigenous languages) kept distinct; no machine translation presented as authoritative.
- robots.txt and Content-Signal directives respected; content obtained only through the channel the authority designates.
