# Authority/publisher outreach packet — Riiid Inc. — EdNet KT1-KT4

Mission CC-21 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: commercial-publisher research/partnerships channel (README names a research contact — not copied).

## Releases / versions covered (source cards)

- riiid-ednet-kt1-kt4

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

1. EdNet is CC BY-NC 4.0 'for research purposes' — is a commercial research licence available? (Low priority: adult TOEIC-preparation domain does not fit K-12; useful only as a methodology benchmark.)
2. Confirm the age screening of Santa users and the consent basis; confirm that KT4 payment/refund events may be dropped without breaching attribution/integrity terms.

## Evidence retrieved (metadata only; see fetch-log.json)

- `cc-by-nc-4-legalcode` — RETRIEVED 200 https://creativecommons.org/licenses/by-nc/4.0/legalcode.txt
- `ednet-arxiv` — RETRIEVED 200 https://arxiv.org/abs/1912.03072
- `ednet-github` — RETRIEVED_NON_OK 403 https://github.com/riiid/ednet
- `ednet-license-raw` — RETRIEVED_NON_OK 404 https://raw.githubusercontent.com/riiid/ednet/master/LICENSE
- `ednet-readme-raw` — RETRIEVED 200 https://raw.githubusercontent.com/riiid/ednet/master/README.md
