# Pilot outcome report

`scripts/curriculum/pilot-outcome-report.mjs` lays out a release candidate's learning measures for approved pilot cohorts, beside what authorized observers recorded. Work order C21.

No pilot has run. The [report on the committed evidence](../../release/2026-11-24-pilot-outcome-report.md) shows every measure as unavailable and human outcomes as unmeasured. The [synthetic rehearsal](pilot-outcome-synthetic-rehearsal/README.md) shows the layout with invented values.

## Command

```bash
export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=...   # the key the server-evidence export was signed with
node scripts/curriculum/pilot-outcome-report.mjs \
  [--candidate <candidate.json> --receipts-dir <receipts dir> [--server-evidence <signed export.json>]] \
  [--cohorts <cohorts.json>] [--observations-dir <observations dir>] \
  [--as-of <ISO time>] [--out-json <path>] [--out-md <path>]
```

Every input is optional. With none, the report describes the committed ledger: 672 untested journeys. The tool verifies the receipts itself with the [journey-evidence verifier](journey-evidence.md), so fixture, synthetic, stale and mismatched receipts are refused exactly as they are there. It reads the committed ledger and needs no build.

## Where the numbers come from

The tool calculates no learning measure of its own.

- The whole-ledger figures are the verifier's `measures`, passed through unchanged.
- A cohort's figures are `computeLearningMeasures` (from `scripts/curriculum/journey-evidence.mjs`) called on the observations of that cohort's verified receipts.
- The tool recomputes the whole-ledger figures from the receipts it was given and refuses to write a report if they do not match the verifier's.

A journey counts once: by its latest verified attempt (`resolved`) or by its first (`firstAttempt`). A retried journey is not counted twice, and a receipt supplied twice counts once.

## Measures

Each measure is shown as numerator / denominator with its rate, overall and by grade, subject, platform and response mode. Every group in scope is listed even when nothing was observed. A zero denominator is `unavailable`; it is never 0% or 100%.

| Report heading | Verifier measure | Numerator | Denominator | Deferred (not assessed) |
| --- | --- | --- | --- | --- |
| Assessable work per eligible independent check | `assessableWorkPerEligibleIndependentCheck` | Eligible checks where the learner produced work the scorer could assess | Eligible checks whose assessability was determined | Ineligible or undetermined checks |
| Targeted revision per first-cue opportunity | `correctedRevisionsPerFirstCueOpportunity` | Revisions scored correct after exactly one cue | First-cue opportunities with a scored revision | First-cue opportunities with no scored revision |
| Unassisted success per unseen transfer opportunity | `unaidedSuccessfulTransferPerFreshTransferOpportunity` | Fresh transfers completed with no instructional help | Transfers on an unseen task with a scored result | Transfers that were not fresh or have no scored result |
| Unresolved submissions | `unresolvedSubmissions` | Submissions the server never resolved | Submissions | 0 |
| False-negative scoring | `falseNegativeScoring` | Resolved submissions with a correct reference result that were scored not correct | Resolved submissions with a correct reference result | Submissions with no reference result, or unresolved |
| Access recovery after a denied input | `deniedInputRecovery` | Denied inputs after which the learner continued in another mode | Denied inputs | 0 |
| Completion after access recovery | `completionAfterModeRecovery` | Recovered denied inputs after which the work was completed | Recovered denied inputs with a known result | Recovered denied inputs with no known result |

The full definitions are in the report's JSON (`definitions.measures`) and in [journey evidence](journey-evidence.md#learning-measures).

Beside the measures, each scope shows:

- **Deferred counts** for the three learning measures. Deferred means not assessed. It does not mean failed.
- **Independent checks set aside, by reason:** practice only, early observation, access limited, instructional help given, a skipped personal reflection, a device failure, or assessability undetermined. The reasons add up to the first measure's deferred count.
- **Help received:** unaided, assistive input only, instructional help. Assistive input counts as independent.
- **Device data:** verified attempts by device class, attempts with no recorded device, and platforms with no verified attempt. Missing device data makes a measure unavailable. It is not counted as zero.

## Cohorts

A cohort manifest (`aivo.pilot-cohorts/1`) names the scopes a pilot may report on.

```json
{
  "schema": "aivo.pilot-cohorts/1",
  "candidateId": "<the candidate these cohorts belong to>",
  "cohorts": [
    {
      "cohortId": "<token>",
      "label": "<short description>",
      "approval": { "status": "approved", "reference": "<approval reference>" },
      "grades": ["5"],
      "subjects": ["math"],
      "platforms": ["web", "ios"]
    }
  ]
}
```

- A cohort is a scope of the ledger: grades × subjects × platforms. The journey evidence holds one journey per grade, subject and platform, with no learner reference, so a cohort cannot be a list of learners.
- A cohort with `approval.status: "not_approved"` is listed and nothing is reported for it.
- The tool cannot check an approval. It reports the reference it was given.
- A manifest with `"synthetic": true`, or for a synthetic candidate, produces a rehearsal: its cohorts are marked rehearsal only.
- A manifest for another candidate, or a malformed one, reports no cohort and its problems are listed.

## Learner observations

Observation records follow the [observation protocol](pilot-observation-protocol.md). Per approved cohort the report counts where learners stalled, and gives three rates with their numerators and denominators:

| Observed | Numerator | Denominator | Not counted |
| --- | --- | --- | --- |
| Explained a decision | `yes` | `yes`, `partly`, `no` | `not_asked`, `not_observed` |
| Revised after one cue | `yes` | `yes`, `no` | `no_cue_given`, `not_observed` |
| Returned successfully with an access aid | `yes` | `yes`, `no` | `not_applicable`, `not_observed` |

`setAside` flags (a skipped personal reflection, a slow response, a device failure) are counted and never enter a rate.

With no authorized record, a scope's learner observations read **Unmeasured**. Synthetic records appear only under a rehearsal heading.

## What the report never contains

A learner reference, a response, a transcript, a name, free text, session duration or tap counts. Receipts and observation records are allow-listed; a file carrying anything else is refused.

## What is not here

- **No pilot data.** No candidate, cohort approval, consent record or observation exists in this repository.
- **No check of approvals or consent.** The references are reported as given. The approving body and the consent ledger hold the truth.
- **Cohorts by scope only.** Reporting by classroom or by learner group would need journey evidence recorded per group, which the receipt contract does not hold.
- **No comparison against the incumbent.** The report describes one candidate. It makes no claim that one mode teaches better than another.
- **No significance.** Counts are shown as they are. With pilot-sized numbers a rate is a description, not a finding.
