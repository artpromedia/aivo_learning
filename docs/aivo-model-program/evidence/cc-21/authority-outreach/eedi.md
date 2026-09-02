# Authority/publisher outreach packet — Eedi Ltd — NeurIPS 2020 Education Challenge data; Kaggle 2024 'Mining Misconceptions in Mathematics'

Mission CC-21 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: commercial-publisher research-partnerships channel; competition organiser contact type (no addresses recorded).

## Releases / versions covered (source cards)

- eedi-neurips-2020-education-challenge
- eedi-kaggle-2024-mining-misconceptions-in-mathematics

## Requested grant scope (identical across packets; strike what is not needed)

| Dimension | Request |
|---|---|
| Purpose | Use of the named release(s) as training and evaluation data for AIVO's knowledge-tracing (`aivo-kt`) and shadow adaptive-policy (`aivo-policy`) research models — NEVER for generative text models, embeddings or any learner-facing content generation. |
| Commercial use | Explicit permission for use inside a commercial K-12 product (AIVO), including derived model weights and evaluation reports. |
| Redistribution | None requested; AIVO keeps an immutable raw-zone copy for audit and revocation only. |
| Derived weights | Confirmation that model weights and aggregate evaluation results derived from the data are not themselves subject to open-publication, share-alike or non-commercial obligations beyond attribution. |
| De-identification | Publisher's statement of the de-identification method, residual re-identification risk, and the column list; AIVO will additionally drop every demographic/sensitive column (KT_POLICY_DATA_CONTRACT.md denylist). |
| Consent basis | Statement of the consent/legal basis under which learner data (minors where applicable) may be used for third-party commercial model research, and of any revocation channel. |
| Storage / retention | Retention of the raw-zone copy and licence snapshot for the life of any model trained on it plus 7 years; deletion on revocation. |
| Attribution | Exact citation wording and where it must appear (model card, reports). |
| Revocation | Notice channel and period; whether revocation reaches already-trained models or only future manifests. |
| Versions | The exact release(s)/versions listed below and how corrections are notified. |

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards); nothing fetched before a signed two-person decision.
- No learner-, school-, district- or tenant-specific weights; deterministic planner remains decision authority; learned policy stays shadow-only.
- No free text, identifiers or demographic attributes enter any model; k-anonymity floors and proxy audits (KT_POLICY_DATA_CONTRACT.md).
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Population caveats carried on every report (e.g., 'higher-education methodology evidence; not K-12 validation').

## Specific questions for this publisher

1. Provide the competition data terms (CodaLab 'Rules, Terms and Conditions'; Kaggle rules) and state whether use outside the competitions is licensed at all.
2. State the learner metadata columns released (age/gender/premium status are reported in the literature) — AIVO will drop all of them — and the consent basis for school pupils (UK GDPR / school contracts).
3. State the licence of question images/text and misconception descriptions (item content is excluded from AIVO's use unless separately licensed).

## Evidence retrieved (metadata only; see fetch-log.json)

- `codalab-robots` — RETRIEVED_NON_OK 404 https://competitions.codalab.org/robots.txt
- `eedi-arxiv` — RETRIEVED 200 https://arxiv.org/abs/2007.12061
- `eedi-codalab` — RETRIEVED 200 https://competitions.codalab.org/competitions/25449
- `eedi-kaggle-2024` — RETRIEVED 200 https://www.kaggle.com/competitions/eedi-mining-misconceptions-in-mathematics
- `eedi-kaggle-2024-rules` — RETRIEVED 200 https://www.kaggle.com/competitions/eedi-mining-misconceptions-in-mathematics/rules
- `eedi-msr-event` — RETRIEVED 200 https://www.microsoft.com/en-us/research/academic-program/diagnostic-questions/
- `eedi-neurips2020` — RETRIEVED_NON_OK 404 https://www.eedi.com/projects/neurips-education-challenge
- `eedi-privacy` — RETRIEVED_NON_OK 404 https://www.eedi.com/privacy
- `eedi-robots` — RETRIEVED_EMPTY_2XX 200 https://www.eedi.com/robots.txt
- `eedi-terms` — RETRIEVED_NON_OK 404 https://www.eedi.com/terms
- `kaggle-robots` — RETRIEVED_NON_OK 404 https://www.kaggle.com/robots.txt
- `microsoft-robots` — RETRIEVED 200 https://www.microsoft.com/robots.txt
