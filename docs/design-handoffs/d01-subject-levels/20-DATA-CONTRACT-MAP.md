# Data contract map (✱ = requires backend work from P01–P03/P05 before the field exists)

Wire today: `GET /api/assessments/learner/:learnerId/profile/family-view` → `FamilyLearningProfileView` (`apps/web/src/lib/api/family-learning-profile.ts`, `familyViewVersion "family-learning-profile/1.0"`). Proposed: bump to `family-learning-profile/2.0` with additive fields below; 1.0 clients keep working because every new field is optional and `academicPlacements` is unchanged.

## Header / revision
| UI | Field | Notes |
|---|---|---|
| `Version n` chip | `profileVersion` | existing |
| Governance chip | `professionalReviewStatus`, `guardianReviewStatus`, `newerPendingRevision` | existing |
| Effective date | `effectiveAt` | existing |
| "Discovery evidence collected …" | `assessment.assessedAt` ✱ (P03: persisted separately from revision date) | never refreshed by an adult acknowledgment |
| Enrolled grade | `exactEnrolledGrade` | existing |
| Curriculum target | `targetCurriculumGrade` (+ `curriculumFramework`) | existing |
| Discovery coverage "n of 4 areas" | count of `discovery.areas[].state ∈ {sufficient, provisional}` ✱ | never counts science/social studies |
| Retired from header | `normalizedAssessmentBand` | keep on wire for legacy consumers; not rendered |

## DiscoveryBundleProgress ✱ (P01)
`discovery: { bundleId, blueprintVersion, status: "not_started"|"in_progress"|"paused"|"complete", pausedAfterSection?: number, resumable: boolean, breaksTaken: number, areas: [{ key: "math"|"ela"|"speech"|"sel", state: CoverageState, detail?: string, subdomains?: [{ key: "reading"|"writing", state: CoverageState, itemsIndependent, itemsNeeded }] }] }` — exactly four `areas`, validated server-side.

## SubjectPlacementCard (Math, ELA) — reuses `FamilyAcademicPlacement`
| UI | Field |
|---|---|
| Coverage chip | `discovery.areas[key].state` ✱ |
| `PlacementPrecisionLabel` | `calibration` (existing) + `estimate.uncertainty` ✱ + `calibration.artifactId` ✱ (P02) |
| Curriculum target | `targetGrade` |
| Independent performance | `calibration==="point"` ? `exactGradeEquivalent` + `estimate.uncertainty` ✱ : `bandLabel`; note from `estimate.evidenceCount` ✱ |
| With supports | `currentSupportedLevel` (+ `supportedEvidence.condition` ✱, e.g. "directions read aloud") |
| Instructional starting point | `currentInstructionalLevel` (+ `prerequisiteGaps` for the "bridges" sentence) |
| Evidence line | `estimate.independentCount`, `estimate.supportedCount` ✱, `lastUpdatedAt` / `assessment.assessedAt` ✱ |
| Stale note | server flag `evidence.stale: boolean` + `evidence.staleSince` ✱ (policy lives server-side) |
| Precision note | `precisionReason` (existing) mapped through copy keys |
| Reading/writing rows | `academicPlacements` entries with `subjectKey: "reading" | "writing"` (existing alias resolution; ELA umbrella never reuses reading as writing) |
| Field anchors (optional, tweak) | literal field paths — documentation aid, hidden by default in production |

## CommunicationProfileCard ✱ (P02/P03 typed section, no academic fields)
`communicationProfile: { measure: { id, version, kind: "criterion_referenced"|"dynamic"|"norm_referenced" }, dimensions: [{ key: "receptive"|"expressive"|"classroom_demands"|"speech_sounds", level: string, note?: string, independent: boolean }], accessMode: string, supports: string[], evidence: { taskCount, sources: ["learner","slp","teacher"], assessedAt }, gradeEquivalent?: { value, measureId } }` — `gradeEquivalent` is rendered ONLY when present and its `measureId` matches an approved validated measure; the design shows none.

## SELProfileCard ✱ (P02/P03 typed section, no academic fields)
`selProfile: { strengths: string[], skills: [{ key: "emotional_awareness"|"regulation"|"social_interaction", description: string, sources: [{ role, setting, observedAt }], conflict?: { entries: [{ role, setting, description }] } }], supports: string[], observedAt }` — never a grade, emotional age, IQ or diagnosis. `conflict` renders both entries side by side (1c/1k).

## Guardian acknowledgement (existing, unchanged)
`POST …/profile/revisions/:revisionId/acknowledge` with `{ decision, note? }`; 409 `revision_superseded` → refetch; 403 → seat denied. No level travels on this wire, by construction.

## Role-scoped projections ✱ (P05)
`GET …/profile/care-team-view?role=teacher|therapist|caregiver` → `RoleScopedPlacementSummary` DTO: `{ learnerLabel, revisionId, profileVersion, approvedAt, areas: [{ key, classTarget?, instructionalStart?, supports: string[], evidence: { assessedAt, state } }], communication?: {...permitted dims}, sel?: { supports, strengths? }, omitted: string[] }` — `omitted` lists field groups the grant excluded so the UI can render the locked rows on 1i/1j truthfully. The UI never derives these from the parent payload.

## Native
Same DTOs via the shared `/api/**` handlers; `routeParity.ts` gets a real `learning-profile` destination; offline cache keyed by `learnerId + revisionId + grantVersion` and cleared on grant/account change (P05).
