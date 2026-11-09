# Copy deck (next-intl keys · sentence case · English source)

Existing keys under `parent.learningProfile.*` are reused unchanged (headerTitle, revisionChip, effectiveAt, enrolledGrade, targetCurriculumGrade, placementsTitle, targetGrade, currentIndependentLevel, bandChip, bandLevel, bandExplainer, levelUnknown, notSet, ackTitle, ackBody, ackApprove, ackRequestChanges, noteLabel, noteHint, requestChangesNeedsNote, newerPendingBanner, emptyTitle, emptyBody, unavailableTitle, unavailableBody, guardianStatus.*, professionalStatus.*, approvalKinds.*, subjects.*). `assessmentBand` is no longer rendered (key may stay).

## New keys — `parent.learningProfile.fourAreas.*`
| Key | English |
|---|---|
| `title` | Four areas, measured four ways |
| `subtitle` | Math and ELA use academic scales · Speech and SEL use their own measures — no grade equivalents |
| `coverageFact` | Discovery coverage |
| `coverageValue` | {count} of 4 areas |
| `coverageHint` | Areas with usable evidence right now |
| `enrolledHint` | Where {name} is enrolled at school |
| `targetFact` | Curriculum target |
| `targetHint` | The standards every lesson aims for |
| `assessedAt` | Discovery evidence collected {range} |
| `governing` | Approved · governs lessons |
| `withTutor` | with {tutor} |
| `curriculumTarget` | Curriculum target |
| `independent` | Independent performance |
| `supported` | With supports |
| `start` | Instructional starting point |
| `evidence` | Evidence |
| `assessed` | Assessed {date} |
| `insideEla` | Inside ELA — measured separately |
| `seeEvidence` | See evidence and precision › |
| `howUsed` | How Aivo uses this |
| `precision.point` | Point · calibrated scale |
| `precision.pointTestOnly` | Point · calibrated scale (test-only contract) |
| `precision.band` | Range · provisional band |
| `precision.none` | Not yet measured |
| `precision.pointNote` | {value} is a point on Aivo's calibrated {subject} scale. It is not half a school year, and not mastery of every Grade {grade} standard. |
| `precision.bandNote` | A working range, not an exact grade. More evidence can narrow it; it is not a ceiling and not a confidence interval. |
| `precision.elaNote` | Reading and writing are measured separately — ELA is never just reading. |
| `stale` | This evidence is {months} months old. Lessons still use it, cautiously — a Discovery refresh is suggested before relying on it. |
| `staleCta` | Refresh {subject} in Discovery |
| `coverage.not_started` … `coverage.deferred` | Not started · Assessing · Sufficient evidence · Provisional · Not enough evidence · Inaccessible on device · Unsupported · Deferred |
| `coverage.stale` | Stale evidence |
| `sourcesDiffer` | Sources differ |

## `parent.learningProfile.discovery.*`
| Key | English |
|---|---|
| `title` | Discovery Adventure · one bundle, four areas |
| `body` | Short adaptive sections with optional breaks. {name} can pause and resume anytime — finished sections are never redone, and nothing is scored twice. |
| `status.complete` | Complete · {count} of 4 areas |
| `status.paused` | Paused after section {n} |
| `status.refresh` | Complete · {subject} refresh suggested |
| `resume` | Resume Discovery |
| `resumeOffline` | Resume Discovery — available online |
| `footer.complete` | Finished in {sections} short sections over {days} days · {breaks} breaks taken · skipped items were not scored |
| `footer.paused` | Paused {date} · finished sections are saved · nothing is scored twice on resume |

## `parent.learningProfile.speech.*`
| Key | English |
|---|---|
| `title` | Speech & language |
| `badge` | Communication profile · no grade equivalent |
| `accessMode` | Access mode |
| `note` | Measured with a communication measure, not the academic scale. Access needs never lower {name}'s academic estimates. |
| `deferredTitle` | Deferred — audio unsupported on this device |
| `deferredBody` | Nothing has been measured, so nothing is shown. {name}'s academic results are unaffected, and this is never counted as a wrong answer. |
| `nextLabel` | What happens next: |
| `deferredNext` | Resume with the picture-based (AAC) path on any device, or an SLP can add an observation. Either way the area stays visibly pending until real evidence exists. |
| `resumeAac` | Resume with the picture-based path |

## `parent.learningProfile.sel.*`
| Key | English |
|---|---|
| `title` | Social-emotional learning |
| `badge` | Strengths, skills and supports · described, not scored |
| `strengths` | Strengths |
| `skills` | Skills |
| `sources` | Sources & context |
| `supports` | Supports that help |
| `notDescribed` | Not yet described |
| `pendingObservations` | Caregiver and teacher observations are pending — invitations sent {date}. Skills stay "not yet described" until they arrive. |
| `note` | Described, not scored: no grade, emotional age, IQ or diagnosis comes from this. |
| `conflictNote` | Caregiver and teacher reports differ — both kept, never averaged |

## `parent.learningProfile.approvalKinds.professionalBody` (revised)
Separate statuses with their own reviewers. Formal IEP changes stay with the IEP team; neither implies the other.

## `parent.learningProfile.ack.*` additions
`bodyV2`: Acknowledging version {version} records that you have seen it. It does not change any measured level — and you can never type a new one here. · `noteFootnote`: A note is required to request changes. Requests go to the review team — they never edit measured levels directly. · `superseded`: A newer profile version exists — we reloaded it for you.

## States — `parent.learningProfile.states.*`
`offline`: Offline. Showing the profile last synced {time}. Your acknowledgement will send when you're back online — it stays pinned to revision {version}. · `wrongLearnerTitle`: This link is for a learner you don't have access to · `wrongLearnerBody`: The learning profile opens only for learners linked to your account. Nothing from this link was loaded. · `wrongLearnerCta`: Go to my learners · `revokedTitle`: Your access to {name}'s profile has ended · `revokedBody`: The family or school changed this grant. Anything saved on this device from the profile has been cleared. · `revokedCta`: Ask the family to re-share · `retry`: Try again · `startDiscovery`: Start Discovery Adventure · `emptyBodyV2`: {name}'s profile appears after the first Discovery section. It is included in the Free plan.

## Care team — `careTeam.placementSummary.*`
`title`: Subject placement summary · `readOnly`: Read-only · `approved`: Approved v{version} · {date} · columns `area` / `classTarget` / `startAt` / `supports` / `evidence` · `noGrade`: — no grade · `communicationProfile`: — communication profile · `skillsSupports`: — skills & supports · `teacherFooter`: Independent vs. supported scores, guardian notes and evidence provenance are not part of the teacher projection — the server omits them, the UI never hides them. · `therapistFooter`: Your observations attach to communication facts with your role as source. They never overwrite measured academic placement. · `caregiverLocked`: Shared with parents and teachers, not caregivers · `caregiverFooter`: Your notes are labeled "caregiver · home" and never change a measured level. · `notInGrant`: Not part of your grant · `addInput`: Add your input → · `addNotice`: Add what you notice →

## Learner — `learner.discovery.*`
`title`: Your Discovery Adventure · `progress`: {done} of 4 parts done. Take a break whenever you like — your progress is saved. · areas `numbers` Numbers · `readingWriting` Reading & writing · `talkingListening` Talking & listening · `feelingsFriends` Feelings & friends · `done` Done · with {tutor} · `paused` Paused — pick up anytime · with {tutor} · `keepGoing` Keep going · `takeBreak` Take a break · `aacHint` You can use pictures or your talker for the talking part.

## Localization notes
Grade ranges and fractional values are formatted server-side as display strings; catalogs must explain the scale meaning without implying fixed intelligence or mastered-all-content. Arabic (RTL): chips and `dl` rows mirror; numerals stay Latin per platform convention. All ten locales need every new key before the surface is certified (`pnpm i18n:audit:strict`).
