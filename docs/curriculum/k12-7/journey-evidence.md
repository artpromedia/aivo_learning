# Journey evidence: receipts, verification and learning measures

The [coverage ledger](grade-learner-coverage.md) lists 672 signed-in journeys: 14 grades × 16 subjects × web, iOS and Android. All 672 are `untested`. No journey has been run, and nothing on this page changes that.

This page describes how a journey run becomes evidence: what the client harness records, what the importer checks, how cells are counted, and how the learning measures are calculated.

## Command

```bash
pnpm --filter @aivo/lesson-shell build     # once; the importer rebuilds the ledger from source

export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=...   # the key the server-evidence export was signed with
node scripts/curriculum/grade-learner-coverage.mjs \
  --receipts-dir <receipts dir> \
  --candidate <candidate.json> \
  --server-evidence <signed export.json> \
  --evidence-out <output dir> \
  [--as-of <ISO time>] [--strict] [--require-all-clients-certified]
```

The importer writes `journey-evidence.json` and `journey-evidence.md` to `--evidence-out`. It never writes the committed source ledger, so `node scripts/curriculum/grade-learner-coverage.mjs --check` stays valid after an evidence run.

- `--as-of` fixes the verification time, so a run can be reproduced. It defaults to now.
- `--strict` ends with exit code 1 when any receipt was refused or rejected. The report is still written.
- `--require-all-clients-certified` ends with exit code 1 unless all 224 cells passed on each client.
- `--evidence-out` must be outside `--receipts-dir`.

A receipts file holds one receipt or an array of receipts. Files are read in path order.

To try the command without a candidate, use the [synthetic sample](journey-evidence-synthetic-sample/README.md). It awards no pass.

## The three documents

| Document | Written by | Holds |
| --- | --- | --- |
| `aivo.client-journey-receipt/2` | the client journey harness, one per attempt at one cell on one platform | the UI actions a signed-in learner performed and the server identifier each one produced |
| `aivo.journey-candidate/1` | the release operator | the candidate the receipts must be bound to |
| `aivo.journey-server-evidence/1` | an export from the candidate's own services, HMAC-signed | the attempts and completions the server issued |

A receipt is a claim. It counts only when it matches the candidate and every identifier it cites appears in the signed export. The older `aivo.client-journey-receipt/1` has no candidate binding and no server evidence, so the importer reads it and rejects it.

### Receipt

| Field | Meaning |
| --- | --- |
| `receiptId` | Unique per attempt. |
| `sourceClass` | `live_candidate`, `fixture` or `synthetic`. Only `live_candidate` can be awarded anything. |
| `candidate` | `candidateId`, `commit`, `environment`, `tenantRef` (SHA-256 of the tenant ID). |
| `platform`, `client` | `web`, `ios` or `android`; the client `build`, `deviceClass` (`browser`, `physical` or `simulator`), `os`, `device`. |
| `cellId` | The ledger cell, for example `math:5` or `art:PreK`. |
| `attempt` | `ordinal`, `retestOf` (the receipt this one retests), `startedAt`, `endedAt`. |
| `actor` | `signedIn`, `entryPoint`, `learnerRef` (SHA-256 of the learner ID). |
| `delivered` | `objectiveId`, `contentId`, `contentVersion`, `artifactVersion`, `rubricVersion`, and optional grade, course, mode and studio fields. |
| `effectiveFlags` | The feature flags in effect for the learner. |
| `inputMode` | One of `tap`, `type`, `pen`, `voice`, `aac`, `switch`, `partner`, `look`, `draw`, `ink`. |
| `supportHistory` | Help received: `kind`, `class` (`instructional`, `assistive` or `regulation`), `count`. |
| `uiActions` | Ordered actions: `stage`, `action`, `at`, and `serverRef` (the attempt or completion the action produced). |
| `serverEvidence` | `sessionId`, `taskId`, `attemptIds`, `completionId`. |
| `stagesReached` | A pass needs `entry`, `delivered` and `completed`. |
| `outcome`, `blocked` | `passed`, `failed`, `held` or `unavailable`. Anything but a pass names the blocked `stage` and `reasonCode`. |
| `observations` | Learning observations, described under [Learning measures](#learning-measures). |
| `evidenceLink` | Where the run's artifacts are kept. |

A blocked attempt has `completionId: null`. If nothing was served, `sessionId` is null as well and the receipt cites no attempts.

A receipt holds identifiers, versions, names, modes, booleans and counts. It never holds what the learner answered, said or drew, a name, or a raw tenant or learner ID. The verifier rejects any field outside the allow-list, and the exported report leaves out the learner reference.

### Candidate manifest

`candidateId`, `commit`, `environment`, `tenantRef`, `builds` (one build label per platform, or null), `flags` (the effective flags a receipt must match), `notBefore` and `maxReceiptAgeHours`. A manifest with `synthetic: true` awards nothing.

### Server-evidence export

`candidateId`, `commit`, `environment`, `tenantRef`, `exportedAt`, and `sessions`. Each session has `sessionId`, `learnerRef`, the delivered `objectiveId`, `contentId`, `contentVersion`, `artifactVersion` and `rubricVersion`, its `attempts` (`attemptId`, `result`, `inputMode`, `hintsUsed`, `issuedAt`) and its `completion` (`completionId`, `issuedAt`, `evidenceOutcome`) or null.

In the lesson-shell answer route the attempt ID is the attempt key, which is the `clientEventId` the client sent. The completion ID is the one the server derives for the session.

`signServerEvidence(body, key)` in `scripts/curriculum/journey-evidence.mjs` adds `integrity.sha256` and `integrity.hmac`. The key must be at least 32 bytes.

## What the verifier refuses

| Reason family | Meaning |
| --- | --- |
| `malformed`, `unexpected_field`, `unsupported_schema` | The document is not a well-formed receipt. |
| `private_learner_work` | A field would carry learner work or identity. |
| `legacy_schema_no_provenance` | A `/1` receipt. |
| `unknown_cell` | The cell and platform are not a ledger row. |
| `fixture_only` | Labelled `fixture`, or its server attempts or completion were not produced by a recorded UI action. |
| `synthetic` | Labelled `synthetic`, carries a synthetic identifier, or the candidate is synthetic. |
| `candidate_mismatch`, `environment_mismatch`, `tenant_mismatch`, `build_mismatch`, `flags_mismatch` | Not this candidate. |
| `stale` | Before the candidate, older than the candidate allows, or dated in the future. |
| `not_signed_in`, `not_ordinary_entry_point`, `objective_not_in_cell_pool` | Not an ordinary signed-in journey for this cell. |
| `provenance_unverifiable` | No signed export verifies for this candidate. |
| `fabricated` | A cited session, attempt, completion, version, input mode or observation is not what the server issued. |
| `duplicate_receipt`, `conflicting_receipt_id`, `duplicate_server_evidence`, `duplicate_attempt_ordinal` | Supplied twice, or two receipts claim the same thing. Where neither side can be preferred, both are rejected. |
| `retest_unlinked` | A retest does not name a verified earlier attempt at the same row. |

A refused or rejected receipt is listed in the report with its reasons. It changes no row and enters no measure.

## Counting

- The denominator is every platform row: 672. A row with no verified attempt keeps its ledger status.
- `passed`, `failed`, `held`, `unavailable` and `untested` are counted separately.
- A cell counts once per candidate and platform. Its verified receipts are its attempt history, ordered by `attempt.ordinal`.
- Each row has an `auditStatus` (its first verified attempt) and a `status` (its latest). The report gives both totals, as `firstAttempt` and `resolved`. A passing retest does not remove the first failure.
- Totals are broken out by platform, grade, subject, input mode, access route (`aac`, `switch`, `partner`, `look` against the rest), device class and source class.
- An attempt blocked before any server session existed cites nothing the server issued. It is accepted on its candidate binding alone, can never be a pass, and is marked `serverLinked: false`.
- A pass on a simulator is counted as a pass and reported under its device class. Whether a simulator pass is enough for release is a decision for the release owner; the importer does not make it.

## Learning measures

A receipt's `observations` name attempts and say what happened. The verifier checks each against the server's record of that attempt.

| Observation | Fields |
| --- | --- |
| `independent_check` | `attemptId`, `mode`, `eligible`, `ineligibleReason`, `assessable`, `help` |
| `first_cue_revision` | `cueAttemptId`, `revisionAttemptId`, `mode`, `corrected` |
| `fresh_transfer` | `attemptId`, `mode`, `fresh`, `help`, `successful` |
| `denied_input` | `deniedMode`, `recoveredMode`, `completedAfterRecovery` |
| `submission` | `attemptId`, `mode`, `resolved`, `referenceCorrect`, `scoredCorrect` |

`help` is `none`, `assistive` or `instructional`. Assistive input (AAC, switch, a partner, eye gaze) is not instructional help.

| Measure | Numerator | Denominator | Unassessed |
| --- | --- | --- | --- |
| Assessable work per eligible independent check | Eligible checks where the learner produced work the scorer could assess | Eligible checks whose assessability was determined | Checks that were ineligible (practice only, early observation, access limited, instructional help given, a skipped personal reflection, a device failure) or undetermined |
| Corrected revisions per first-cue opportunity | Revisions scored correct after exactly one cue | First-cue opportunities with a scored revision | First-cue opportunities with no scored revision |
| Unaided successful transfer per fresh transfer opportunity | Fresh transfers completed successfully with no instructional help | Transfers on an unseen task with a scored result | Transfers that were not fresh or have no scored result |
| Denied-input recovery | Denied inputs after which the learner continued in another mode | Denied inputs | 0 |
| Completion after mode recovery | Recovered denied inputs after which the work was completed | Recovered denied inputs with a known completion result | Recovered denied inputs with no known result |
| False-negative scoring | Resolved submissions with a correct reference result that the server scored as not correct | Resolved submissions with a correct reference result | Submissions with no reference result, or unresolved |
| Unresolved submissions | Submissions the server never resolved | Submissions | 0 |

The report also counts independent checks and transfers by help received: unaided, assistive input only, and instructional help.

Each measure is reported with its numerator, denominator and unassessed count, overall and by grade, subject, platform and mode. Every group is listed even when nothing was observed. A measure with a zero denominator has `status: "unavailable"` and `rate: null`. It is never shown as 0% or 100%.

Measures are calculated twice, each counting a cell once: from each cell's latest verified attempt (`resolved`) and from its first (`firstAttempt`).

Fixture and synthetic observations appear only under `rehearsal`, with a notice. They are never mixed into the measures.

## Reusing the calculations

`scripts/curriculum/journey-evidence.mjs` performs no I/O and has types in `journey-evidence.d.mts`.

| Export | Use |
| --- | --- |
| `verifyJourneyEvidence({ platformRows, receipts, sources, candidate, serverEvidence, serverEvidenceKey, now })` | Returns the evidence report. |
| `computeLearningMeasures(entries, dimensions?)` | `entries` is `[{ grade, subject, platform, observations }]`. Returns `overall`, `byGrade`, `bySubject`, `byPlatform`, `byMode` and `rows`. |
| `measure(numerator, denominator, unassessed)` | One measure, with the zero-denominator rule. |
| `MEASURE_DEFINITIONS` | The definitions above, as data. |
| `renderJourneyEvidenceMarkdown(report)` | The Markdown rendering. |
| `receiptShapeProblems`, `candidateProblems`, `checkServerEvidence`, `signServerEvidence` | The individual checks. |

`scripts/curriculum/grade-learner-coverage.mjs` exports `ingestJourneyReceipts(ledger, receipts, context)`, `readJourneyReceipts(dir)` and `writeJourneyEvidence(ledger, options)`.

`scripts/curriculum/pilot-outcome-report.mjs` calls `computeLearningMeasures` per approved pilot cohort and passes this verifier's whole-ledger measures through unchanged (see [pilot outcome report](pilot-outcome-report.md)). `scripts/release/generated-lesson-promotion.mjs` reads this verifier's report to decide which journeys a promotion candidate has proven.

`scripts/curriculum/objective-delivery-validation.mjs` uses the same verifier: with `--receipts-dir` it now needs `--candidate`, and an objective is witnessed only where the cell's latest verified attempt passed.

## Recording receipts

`e2e/utils/journey-receipt.ts` is the recorder. A spec creates it with the candidate, platform, client and cell, records each UI action with the server identifier it produced, and writes the receipt with `writeJourneyReceipt`.

The learning-loop lane (`e2e/tests/learning-loop/learner-stage-v1.e2e.spec.ts`) writes one receipt to `e2e/learning-loop/output/learner-stage-v1/receipts/`. That lane seeds its learner and finishes its lesson through the API, against a local model double, so the receipt is labelled `fixture` and awards nothing.

## What is not here yet

- **No journey has been run.** The committed ledger still records 672 untested journeys.
- **No server-evidence exporter.** The export's shape, signing and verification exist. The tool that reads a candidate's database and writes the export does not; it needs access to the candidate.
- **No iOS or Android recorder.** The receipt contract is platform-neutral, and the Maestro flows do not write receipts yet. That work needs devices.
- **A shared-secret signature.** Whoever holds the HMAC key can sign an export. Keep the key with the export job, not with the people who record receipts.
- **Observations are recorded by the harness.** The verifier checks them against the server's verdict, input mode and hint count for each attempt. It cannot check whether a task was fresh, or whether a check was eligible; those remain the harness's statement.
- **Fixture and synthetic journeys say nothing about learners.** Only authorised observation of real learners can.
