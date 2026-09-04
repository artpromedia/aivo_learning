# Authority/publisher outreach packet — Carnegie Mellon University — PSLC DataShop (KDD Cup 2010 / Carnegie Learning; OLI Statics 2011; Junyi dataset 1198)

Mission CC-21 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: research-institution data-owner channel (DataShop 'contact us' route; dataset PIs via DataShop) — channel TYPE only.

## Releases / versions covered (source cards)

- cmu-datashop-kddcup-2010 (+ algebra-i-2008-2009, bridge-to-algebra-2008-2009)
- cmu-datashop-507-oli-engineering-statics-fall-2011
- cmu-datashop-1198-junyi-math-practicing-log-to-2015-01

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

1. The DataShop Terms of Use state 'Data is for research purposes, not commercial purposes' and 'You will not distribute data' — is a written exception available for KT/policy research inside a commercial product, and from whom (DataShop, Carnegie Learning, OLI, Junyi Academy)?
2. Provide the per-dataset additional terms of use, 'Preferred Citation for Secondary Analysis' and de-identification statements (login-gated pages).
3. Confirm the population (grades/ages) and consent basis for the KDD Cup Cognitive Tutor logs.

## Evidence retrieved (metadata only; see fetch-log.json)

- `datashop-junyi` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/DatasetInfo?datasetId=1198
- `datashop-robots` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/robots.txt
- `datashop-statics2011` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/DatasetInfo?datasetId=507
- `datashop-terms` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/Terms
- `kddcup-downloads` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/KDDCup/downloads.jsp
- `kddcup-landing` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/KDDCup/
- `kddcup-rules` — RETRIEVED 200 https://pslcdatashop.web.cmu.edu/KDDCup/rules.jsp
