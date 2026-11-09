# Authority outreach packet — Oak National Academy (proposed graph id gb-eng-oak; OER publisher aligned to gb-eng-dfe)

Mission CC-14 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- oak-national-academy-collection-2-post-2022 (OGL v3 except where otherwise stated; T&Cs 2026-08-20)
- oak-curriculum-api / oak-curriculum-api-bulk-download-json (API T&Cs 2026-07-31; 1000 RPH)
- oak-national-academy-collection-1-pre-2022 (non-commercial — separate grant required; embedded third-party content likely not grantable by Oak alone)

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

1. Provide a machine-readable per-asset licence manifest (asset id, licence, attribution, share-alike flag) for Collection 2 and the API, so third-party assets can be excluded at item level.
2. Confirm the OGL v3 grant extends to generative-model training and derived weights; confirm the attribution wording for models (not lessons).
3. Confirm exclusion handling for sign-in-gated rightsholder content and KS4 exam-board-keyed units; agree a brand-asset stripping procedure (registered trade marks).
4. State the usage-data expectations attached to API keys and whether they are compatible with AIVO's no-learner-data invariants.
5. For Collection 1: state whether any commercial model-training licence is obtainable at all.

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions kept distinct; no machine translation presented as authoritative.
