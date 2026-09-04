# Authority/publisher outreach packet — The Open University — OU Analyse / OULAD

Mission CC-21 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: research-institution data-owner and research-ethics channel (channel TYPE only; no addresses recorded).

## Releases / versions covered (source cards)

- ou-oulad-2017-sci-data-4-170171 (2017 Sci Data release; CC BY 4.0 on the dataset page)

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

1. Confirm the canonical download URL and MD5/sha256 of the current ZIP (the legacy analyse.kmi.open.ac.uk/open_dataset/download endpoint redirects to the OU Analyse home page).
2. Confirm that CC BY 4.0 is the operative licence for the downloaded ZIP and state any OU position on commercial machine-learning use.
3. Confirm whether any registrant in the '0-35' age band was under 18 at registration (child-data status) and the ethics approval reference for secondary commercial research use.
4. Confirm that dropping gender, region, highest_education, imd_band, age_band and disability at ingestion is acceptable and does not breach the attribution/integrity terms.
5. Note: AIVO will use OULAD ONLY as higher-education methodology evidence, never as K-12 outcome validation.

## Evidence retrieved (metadata only; see fetch-log.json)

- `cc-by-4-legalcode` — RETRIEVED 200 https://creativecommons.org/licenses/by/4.0/legalcode.txt
- `ouanalyse-robots` — RETRIEVED 200 https://research.stem.open.ac.uk/robots.txt
- `oulad-dataset-page` — RETRIEVED 200 https://research.stem.open.ac.uk/ouanalyse/dataset/
- `oulad-download-head` — RETRIEVED 200 https://research.stem.open.ac.uk/ouanalyse/
- `oulad-nature-paper` — RETRIEVED 200 https://www.nature.com/articles/sdata2017171?error=cookies_not_supported&code=eda67ed9-1fec-4724-9e2f-f98cdbc8c9c0
- `oulad-open-dataset-more` — RETRIEVED 200 https://research.stem.open.ac.uk/ouanalyse/open-dataset-more/
- `oulad-uci` — RETRIEVED 200 https://archive.ics.uci.edu/dataset/349/open+university+learning+analytics+dataset
- `uci-oulad-api` — RETRIEVED 200 https://archive.ics.uci.edu/api/dataset?id=349
