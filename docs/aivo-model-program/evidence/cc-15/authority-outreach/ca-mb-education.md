# Authority outreach packet — Manitoba Education and Early Childhood Learning — K-12 curriculum (OpenMB)

Mission CC-15 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- `ca-mb-education-curriculum-en` — version `site-2026-09-01` — en-CA — suggested HOLD_RIGHTS_UNCLEAR — Manitoba K-12 Curriculum (edu.gov.mb.ca/k12/cur, English) — subject areas (Arts Education, Career Development, ELA, EAL, French (English Program), Indigenous Ed
- `ca-mb-education-curriculum-fr` — version `site-2026-09-01` — fr-CA — suggested HOLD_RIGHTS_UNCLEAR — Programmes d'études, maternelle à la 12e année (edu.gov.mb.ca/m12/progetu, français — Français et Immersion française; Bureau de l'éducation française)
- `ca-mb-education-framework-for-learning-overview-pdf` — version `site-2026-09-01` — en-CA — suggested HOLD_RIGHTS_UNCLEAR — Manitoba Framework for Learning — Overview (edu.gov.mb.ca/k12/framework/docs/overview.pdf, 1 page, 2,036,379 bytes); no in-document copyright notice found (pypd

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

1. Confirm in writing that the curriculum documents on edu.gov.mb.ca/k12/cur and /m12/progetu are 'publicly available Crown-copyright material' covered by the OpenMB Information and Data Use Licence.
2. Confirm that 'otherwise use the Information ... for any lawful purpose' under OpenMB covers commercial generative-model training, and identify any third-party material inside curriculum documents that is not licensable.
3. Provide the OpenMB licence version/date (the PDF carries none).

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions (English/French; te reo Māori; Indigenous languages) kept distinct; no machine translation presented as authoritative.
- robots.txt and Content-Signal directives respected; content obtained only through the channel the authority designates.
