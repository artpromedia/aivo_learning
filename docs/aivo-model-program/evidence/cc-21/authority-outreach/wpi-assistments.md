# Authority/publisher outreach packet — Worcester Polytechnic Institute / The ASSISTments Foundation (ASSISTments public datasets, E-TRIALS)

Mission CC-21 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: research-institution data-request channel (E-TRIALS data request route; WPI IRB) — channel TYPE only.

## Releases / versions covered (source cards)

- wpi-assistments-2009-2010-skill-builder
- wpi-assistments-2012-2013-school-data-with-affect
- wpi-assistments-2015-skill-builder
- wpi-assistments-2017-data-mining-competition
- wpi-etrials-public-data-sets-index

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

1. State whether the WPI IRB 'Terms Of Use For Using Data' permit use inside a commercial product's research models; the E-TRIALS terms prohibit commercial use — is a data-use agreement available for that purpose?
2. Scope or waive the 'data and algorithms will be made public' clause for model weights (AIVO publishes evaluation reports, not weights).
3. Provide the column dictionaries for the 2015 and 2017 releases and confirm which columns carry free text (answer_text, actions), school/teacher identifiers, affect predictions and any demographic or special-education fields.
4. Confirm the FERPA / parental-consent basis for secondary commercial research use of minors' data and the revocation channel.
5. Confirm the current location of the 2009-2010 corrected file and the 2014-2015 skill-builder file.

## Evidence retrieved (metadata only; see fetch-log.json)

- `assistments-2009-skillbuilder` — RETRIEVED 200 https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010
- `assistments-2009-updated` — RETRIEVED 200 https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data
- `assistments-2012-13` — RETRIEVED 200 https://sites.google.com/site/assistmentsdata/datasets/2012-13-school-data-with-affect
- `assistments-2015` — RETRIEVED 200 https://sites.google.com/site/assistmentsdata/datasets/2015-assistments-skill-builder-data
- `assistments-2017-dm` — RETRIEVED 200 https://sites.google.com/view/assistmentsdatamining/dataset
- `assistments-data-home` — RETRIEVED 200 https://sites.google.com/site/assistmentsdata/
- `assistments-terms-of-use-data` — RETRIEVED 200 https://sites.google.com/site/assistmentsdata/termsofuseforusingdata
- `assistments-testbed-terms` — UNRETRIEVED  https://www.assistmentstestbed.org/the-data/termsofusefordata
- `etrials` — RETRIEVED 200 https://www.etrialstestbed.org/
- `etrials-datasets` — RETRIEVED 200 https://www.etrialstestbed.org/data-sets
- `etrials-etp-data` — RETRIEVED 200 https://www.etrialstestbed.org/run-a-study/disseminate/etp-data-files
- `etrials-irb` — RETRIEVED 200 https://www.etrialstestbed.org/resources/IRB
- `etrials-terms` — RETRIEVED 200 https://www.etrialstestbed.org/resources/terms-of-use
- `sites-google-robots` — RETRIEVED 200 https://sites.google.com/robots.txt
