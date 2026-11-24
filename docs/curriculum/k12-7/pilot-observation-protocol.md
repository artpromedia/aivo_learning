# Pilot observation protocol

How an authorized educator, researcher or caregiver observes a learner during a scoped pilot, what they record, and what the record may never hold. Work order C21.

**Status: not run.** No observation has taken place. No research protocol, ethics approval or `research_participation` consent was available to this work, and no live system was inspected. The only reports that exist are the [synthetic rehearsal](pilot-outcome-synthetic-rehearsal/README.md) and a [report on the committed evidence](../../release/2026-11-24-pilot-outcome-report.md) in which human outcomes are unmeasured.

## What observation is for

The journey measures in the [pilot outcome report](pilot-outcome-report.md) say what the server scored. They cannot say what a learner experienced. Observation answers four questions the measures cannot:

1. Where does a learner stall?
2. Can the learner explain a decision they made?
3. Does the learner revise after one cue?
4. Does the learner return to the task successfully with an access aid?

It answers nothing else. It does not rate a learner, and nothing in it is a judgement of ability.

## Before any observation

All of these must hold. The reporting tool cannot check them; it reports the references it is given.

| Requirement | Where it comes from |
| --- | --- |
| A verified release candidate | The candidate manifest and verified journey receipts ([journey evidence](journey-evidence.md)). |
| An approved cohort | A cohort in the pilot's `aivo.pilot-cohorts/1` manifest with `approval.status: "approved"` and the reference of the approval: the research protocol's ethics approval reference, as research-svc already requires for a research export. |
| Consent for each learner | An effective `research_participation` consent on the canonical `consents` table, granted through the consent ledger by a person its authorizer allows. The record carries only the consent's reference. |
| An authorized observer | A person who already has access to that learner in their ordinary role. The pilot grants no new access. |

Existing policy applies unchanged: the consent ledger and its authorizer (data-governance-svc), role-based learner access, the research export's consent and audit rules (research-svc), the record export contract (`docs/compliance/b07-export-homework-support-contracts.md`) and the analytics privacy inventory (`docs/privacy/learning-analytics-privacy-inventory.md`). Where two rules differ, the stricter one wins. If consent is withdrawn, that learner's observation records are removed from the pilot's input and the report is generated again.

## What the observer does

- Observes an ordinary session, on the learner's usual device, started from the ordinary entry point.
- Does not teach, prompt or hint. The only cue that counts is the one the product gives.
- Does not time the learner and does not count taps.
- Asks at most one question, after the work is finished: how the learner decided. The learner answers in whatever mode they use: speech, AAC, a switch, pointing, a partner. The observer does not ask if the learner is tired, upset or has said no.
- Stops at once if the learner or caregiver asks, or if the learner is distressed. A stopped session is recorded with `not_observed` values, or not recorded.

## The record

One `aivo.pilot-observation/1` record per observed session. Every field is a code from a fixed list. There is no free-text field.

| Field | Values | How to decide |
| --- | --- | --- |
| `observationId` | a token | Unique per record. |
| `sourceClass` | `authorized_observation`, `synthetic` | `synthetic` only for rehearsal files. |
| `candidateId`, `cohortId` | tokens | The candidate and the approved cohort. |
| `cellId`, `platform` | a ledger cell such as `math:5`; `web`, `ios`, `android` | What the learner was working on, and where. |
| `observerRole` | `educator`, `researcher`, `caregiver` | The observer's ordinary role. Never a name. |
| `authorizationRef`, `consentRef` | tokens | The reference of the observer's authorization and of the learner's consent record. |
| `observedOn` | a date | The day, not a time. |
| `stalledAt` | `entry`, `today`, `launch`, `work`, `feedback`, `revision`, `transfer`, `recap`, `resume`, `none`, `not_observed` | The first stage where the learner stopped making progress on their own. `none` if they did not. |
| `explainedDecision` | `yes`, `partly`, `no`, `not_asked`, `not_observed` | Whether the learner, asked once in their own mode, explained a decision. |
| `revisedAfterOneCue` | `yes`, `no`, `no_cue_given`, `not_observed` | Whether the learner changed their work after exactly one product cue. |
| `accessAid` | `aac`, `switch`, `partner`, `look`, `none`, `not_observed` | The access route in use, if any. |
| `returnedWithAccessAid` | `yes`, `no`, `not_applicable`, `not_observed` | Whether the learner came back to the task with that aid and carried on successfully. `not_applicable` when no aid was used. |
| `setAside` | any of `personal_reflection_skipped`, `slow_response`, `device_failure` | Things that happened and must not be read as a result. |

## Rules for reading the record

- **Assistive input is not an instructional hint.** A learner who answers with AAC, a switch, a partner or eye gaze answered independently. An access aid never moves a result into the helped column.
- **A skipped personal reflection is not a wrong answer.** A learner may decline to share something personal. It is set aside.
- **A slow response is not a weak one.** Time is not recorded and pace is not a measure.
- **A device failure is not the learner's.** A denied microphone, a dropped connection or a frozen screen is set aside, and what the learner did next is recorded as access recovery.
- **A stall is a finding about the design.** It marks where the product lost the learner.
- **Not asked and not observed are not "no".** They are counted apart and enter no rate.

## What must never be recorded

A learner's name or any identifier other than the consent reference. What the learner said, typed, selected, drew or signed. A quote, a note or a description. A photograph, a recording or a screenshot. A diagnosis, an IEP goal or an accommodation. How long anything took.

The record has no field for any of these, and the reporting tool refuses a record that carries any field outside the list above. If an observer sees something that matters and cannot be coded, they raise it with the pilot lead through the channel their role already uses. It does not go into the record.

## From records to the report

```bash
node scripts/curriculum/pilot-outcome-report.mjs \
  --candidate <candidate.json> --receipts-dir <receipts dir> --server-evidence <signed export.json> \
  --cohorts <cohorts.json> --observations-dir <observations dir> \
  --out-json <report.json> --out-md <report.md>
```

The report counts each code per approved cohort, beside that cohort's journey measures. A rate is shown with its numerator and denominator, and is `unavailable` when nothing was asked or observed. A record is refused, and listed with its reason, when it is malformed, repeats an `observationId`, names an unknown or unapproved cohort, falls outside its cohort's scope, or names another candidate. A record marked `synthetic` is never counted as a human outcome.

With no observation records the report says human outcomes are unmeasured. It does not fill the gap from journey data.

## What the owner must supply before a pilot

- The approving body and its approval reference for each cohort.
- Confirmation that `research_participation` is the consent that covers in-person observation, or the consent type that does.
- How long observation records are kept, and who may read them.
- Which observer roles the pilot uses.
