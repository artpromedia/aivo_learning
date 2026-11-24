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

The signed export comes from the [server-evidence exporter](#the-server-evidence-exporter). The record of each round run against a candidate is kept under `docs/release/`; the first is [2026-11-24](../../release/2026-11-24-c12-signed-in-learner-matrix-execution-record.md), which ran nothing.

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

`candidateId`, `commit`, `environment`, `tenantRef`, `databaseRef`, `builds` (one build label per platform, or null), `flags` (the effective flags a receipt must match), `notBefore` and `maxReceiptAgeHours`. A manifest with `synthetic: true` awards nothing.

`databaseRef` names the candidate's database. It is the SHA-256 of the Postgres cluster's system identifier and the database name, and holds no host and no credential. A candidate that is not synthetic must have one: the exporter reads no other database for the manifest, and the verifier accepts no export from another one. `scripts/release/generated-lesson-candidate.mjs` takes it as `--database-ref`.

### Server-evidence export

`candidateId`, `commit`, `environment`, `tenantRef`, `databaseRef`, `exporter`, `exportedAt`, `otherDeploymentSessions` and `sessions`. Each session has `sessionId`, `learnerRef`, the delivered `objectiveId`, `contentId`, `contentVersion`, `artifactVersion` and `rubricVersion`, its `attempts` (`attemptId`, `result`, `inputMode`, `hintsUsed`, `issuedAt`) and its `completion` (`completionId`, `issuedAt`, `evidenceOutcome`) or null.

In the lesson-shell answer route the attempt ID is the attempt key, which is the `clientEventId` the client sent. The completion ID is the one the server derives for the session.

`signServerEvidence(body, key)` in `scripts/curriculum/journey-evidence.mjs` adds `integrity.sha256` and `integrity.hmac`. The key must be at least 32 bytes.

An export marked `synthetic: true` came from a test or sample database. It verifies only beside a synthetic candidate, which awards nothing, so it can never support a live pass.

## The server-evidence exporter

`scripts/release/journey-server-evidence-export.mjs` reads the candidate's database and writes the signed export. It is read-only: its connection has `default_transaction_read_only` set, and it reads inside one read-only snapshot.

```bash
export AIVO_JOURNEY_EVIDENCE_DATABASE_URL=postgres://<read-only role>@<candidate database>
export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=...

# once, when the candidate environment is created; the value goes into the manifest as --database-ref
node scripts/release/journey-server-evidence-export.mjs --print-database-ref

node scripts/release/journey-server-evidence-export.mjs \
  --candidate <candidate.json> --tenant-id <fixture tenant ID> \
  --learners-file <fixture learner IDs> \
  --out <signed export.json>
```

Sessions are named by learner (`--learners-file`, `--learner-id`: every lesson-shell session of that learner since `notBefore`) or one by one (`--sessions-file`, `--session-id`). A file holds a JSON array or one ID per line. The role needs `SELECT` on `lesson_sessions`, `lesson_shell_events`, `lesson_session_summaries` and `learners`. The connection string is read from `AIVO_JOURNEY_EVIDENCE_DATABASE_URL` only, never from `DATABASE_URL`. An existing `--out` file is not overwritten.

### What it exports

Every value comes from a row learning-svc wrote. The queries select named fields. They never select a response, a draft, a transcript, lesson text or a name.

| Field | Where the server recorded it |
| --- | --- |
| `sessionId`, `status`, `startedAt` | `lesson_sessions` |
| `learnerRef` | SHA-256 of `lesson_sessions.learner_id` |
| `objectiveId` | After a completion: the governed completion's objective, the one the completion receipt returns (`learnerRecognitionV2.receipt.objectiveId`). Before one: the objective the Today task bound the session to, or null |
| `contentId` | The lesson template the session was served (`lessonShell.templateId`) |
| `contentVersion`, `rubricVersion` | Completion facts: the completion receipt's `sourceVersion` and `policyVersion`. Null until the session completes |
| `artifactVersion` | `plan-v<n>`: the adaptive plan revision the session is at, the `planVersion` the client is sent |
| `attempts[]` | One per `response_submitted` row written under an attempt key, with the verdict row of the same transaction |
| `attempts[].result` | The recorded verdict, classified (see below). `recordedResult`, `validity` and `reasonCode` give the server's own codes |
| `attempts[].inputMode`, `hintsUsed` | As the attempt row holds them |
| `attempts[].workStatus`, `assistance`, `countsTowardMastery` | The `learner-work/v1` receipt on the verdict |
| `completion` | Only when the session is `COMPLETED` and its summary row exists. Otherwise null. None is ever made up |
| `servingDecision` | The `aivo.lesson-serving-decision/1` receipt stored with the session, flattened |
| `effectiveFlags` | The serving flags from that receipt, under the names the candidate manifest uses |
| `supportHistory` | Counts of server events by type and class |

Attempt results:

| `result` | The server recorded |
| --- | --- |
| `correct` | a `correct` verdict |
| `incorrect` | an `incorrect` verdict, or `support` (a second miss, answered by solving together) |
| `access_barrier` | a required support was unavailable, or the capture the response needed was denied |
| `not_yet` | a whole-learner "not there yet": kept, never a wrong answer |
| `withheld` | the work was kept and withheld from scoring by policy |
| `unresolved` | no verdict on correctness: an ungraded step (`accepted`), work waiting for a scorer or an adult review, or an attempt row with no verdict row |

Support history lists only event types the runtime always treats one way: `hint_requested`, `scaffold_applied` and `speak_model_revealed` are instructional; `read_aloud_requested`, `voice_fallback_used` and `response_method_changed` are assistive; `break_started`, `regulation_tool_used` and `emergency_assist_used` are regulation. `task_support_served` is classed by its own kind (an accommodation is assistive, anything else instructional). `explain_again_requested`, `another_way_requested`, `adaptive_action_applied`, `support_used` and the teaching events are not exported, because the exporter does not guess a class.

### What it refuses

The export is all or nothing. One refusal and no file is written. `REFUSALS` in the script lists every code.

- **A database that is not the candidate's.** The manifest must hold `databaseRef`, and the connected database must match it. Nothing is read otherwise. The database's time zone must be UTC.
- **A tenant that is not the candidate's.** SHA-256 of `--tenant-id` must equal the manifest's `tenantRef`, and every session and learner must belong to that tenant.
- **A session the candidate build did not serve.** Each session's serving-decision receipt must name the manifest's `candidateId` (the deployment's `AIVO_LESSON_CANDIDATE_ID`), its `commit` (`scope.buildCommit`, the image's `GIT_SHA`), its tenant and its serving flags. A session with no receipt, another label, another commit or no recorded commit is refused.
- **A session before `notBefore`**, a session that is not a lesson-shell session, and a session marked completed with no completion record.
- **A value that is not an identifier.** The field is named; the text is not printed.
- **For a candidate that is not synthetic:** a session served by a process outside `staging` and `production`, where the certification boot gate runs, and a database that holds any lesson served since `notBefore` by another build or candidate.

The manifest's `environment` is the candidate environment's name. The serving receipt's `environment` is the process's `ENV` or `NODE_ENV`, which is `staging` for a candidate deployed from the staging values. They are different things and are not compared.

### What it cannot assert

- The commit is the one the serving process reported. The exporter does not see the image.
- Whoever holds the HMAC key can sign an export. Keep the key with the export job.
- A physical copy of the cluster has the same system identifier. It is a copy of the candidate's data.
- `pg_control_system()` was checked on Postgres 16 with an unprivileged role. It was not checked on a managed Postgres service.

### Tests

`scripts/release/__tests__/journey-server-evidence-export.test.mjs` covers the builder, the classification and every refusal without a database. `services/learning-svc/tests/journey-server-evidence-export.test.ts` prepares, answers and completes sessions through the real routes in a test database, exports them, and runs the export through this verifier and through the importer command. That export is a labelled test export. It awards nothing.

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
| `provenance_unverifiable` | No signed export verifies for this candidate. The reason follows: the export is absent, changed, signed with another key, for another candidate, tenant or database (`server_evidence_database_mismatch`, `server_evidence_database_not_declared_by_candidate`, `server_evidence_database_shared`), or a test export beside a real candidate (`server_evidence_is_synthetic`). |
| `fabricated` | A cited session, attempt, completion, version, input mode, flag, support history or observation is not what the server issued. |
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
| `receiptShapeProblems`, `candidateProblems`, `serverEvidenceProblems`, `checkServerEvidence`, `signServerEvidence` | The individual checks. |

`scripts/curriculum/grade-learner-coverage.mjs` exports `ingestJourneyReceipts(ledger, receipts, context)`, `readJourneyReceipts(dir)` and `writeJourneyEvidence(ledger, options)`.

`scripts/curriculum/pilot-outcome-report.mjs` calls `computeLearningMeasures` per approved pilot cohort and passes this verifier's whole-ledger measures through unchanged (see [pilot outcome report](pilot-outcome-report.md)). `scripts/release/generated-lesson-promotion.mjs` reads this verifier's report to decide which journeys a promotion candidate has proven.

`scripts/curriculum/objective-delivery-validation.mjs` uses the same verifier: with `--receipts-dir` it now needs `--candidate`, and an objective is witnessed only where the cell's latest verified attempt passed.

## Recording receipts

`e2e/utils/journey-receipt.ts` is the recorder. A spec creates it with the candidate, platform, client and cell, records each UI action with the server identifier it produced, and writes the receipt with `writeJourneyReceipt`.

The learning-loop lane (`e2e/tests/learning-loop/learner-stage-v1.e2e.spec.ts`) writes one receipt to `e2e/learning-loop/output/learner-stage-v1/receipts/`. That lane seeds its learner and finishes its lesson through the API, against a local model double, so the receipt is labelled `fixture` and awards nothing.

For a live pass the receipt's `delivered` values must equal the export's. The [export table](#what-it-exports) says where each one comes from. On the web a spec can read all of them from the responses the page itself received, as the learning-loop lane does.

### iOS and Android: the wiring that is needed

The Maestro flows in `apps/mobile/.maestro/` write no receipts, and none were added. The work cannot be developed or checked without a device, and a flow change written blind would be a guess.

What a receipt needs and a flow cannot see today:

| Value | Where it is now |
| --- | --- |
| Session ID | In the app's state. Not on screen |
| Attempt keys | Minted inside the app for each submit (`newClientEventId` in `apps/mobile/src/screens/TutorStage.tsx`). Not on screen |
| Completion ID, objective, `sourceVersion`, `policyVersion` | In the `/complete` response. The ceremony's details panel (`ceremony-receipt`) shows the time and the outcome only |
| Plan version | In the answer responses. Not on screen |
| Client build | Known to the app. Not on screen in the learner flow |
| OS, device model, physical or simulator | Known to the host that runs Maestro |

Maestro reads the accessibility tree. It does not see the app's network traffic. So one of two things has to exist first:

1. **An evidence surface in the app (recommended; a client change, owned by the front-end developer).** In builds made for release QA, the lesson screen and the ceremony expose, as accessible text with stable test IDs, the session ID, the attempt key of the last submit, the plan version, and after completion the completion ID, objective, `sourceVersion` and `policyVersion`, plus the build label. They must be the values the app already holds from its own requests. The app must make no extra call to obtain them.
2. **A recording proxy between the device and the candidate.** It needs a build that trusts the proxy's certificate, which is then not the build a learner installs. It is not recommended for a release pass.

With the surface in place, the remaining steps are:

1. In each flow, after every submit and after the completion, copy the exposed values (Maestro `copyTextFrom`) and hand them to the host with the step's name. The repository's flows use neither `copyTextFrom` nor a host hand-off today, so the exact form has to be settled on a device with the pinned Maestro version.
2. On the host, compose the receipt with `createJourneyRecorder` from `e2e/utils/journey-receipt.ts`. It already takes `platform: "ios" | "android"` and `deviceClass: "physical" | "simulator"`. The host supplies the OS and device from the device it selected (`adb shell getprop`, `xcrun simctl` or `ideviceinfo`); the receipt must not take the device class from the app.
3. Run one flow on one simulator and one physical device per platform against a candidate, export the sessions, and verify. Only then extend the flow set.

What must not be done: reading the identifiers through the API as the fixture learner after the flow and attaching them to UI steps by time. That links nothing to a UI action. A receipt built that way is `fixture` and awards nothing.

## What is not here yet

- **No journey has been run.** The committed ledger still records 672 untested journeys.
- **The exporter has not read a candidate.** It exists and is tested against a test database. No candidate environment existed to run it against.
- **No iOS or Android recorder.** The receipt contract is platform-neutral, and the Maestro flows do not write receipts yet. [The wiring that is needed](#ios-and-android-the-wiring-that-is-needed) starts with a client change and needs devices.
- **Objective identifiers may not line up.** In a test database, an authored Grade 3 math lesson completed with the objective `3.NF.A.1`, a standard code. The ledger's `math:3` pool holds `u.math.ccss.3-nf-a-1`. A live receipt for that lesson would be rejected as `objective_not_in_cell_pool`. Whether generated lessons started from Today record the ledger's identifier has not been observed.
- **A shared-secret signature.** Whoever holds the HMAC key can sign an export. Keep the key with the export job, not with the people who record receipts.
- **Observations are recorded by the harness.** The verifier checks them against the server's verdict, input mode and hint count for each attempt. It cannot check whether a task was fresh, or whether a check was eligible; those remain the harness's statement.
- **Fixture and synthetic journeys say nothing about learners.** Only authorised observation of real learners can.
