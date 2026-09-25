# Information architecture

## Where the four-area profile lives (no new products, no new routes for parents)
| Surface | Route (existing) | Change |
|---|---|---|
| Parent web — Learning profile tab | `/parent/learners/[learnerId]/learning-profile` (`LearnerTabs` key `learningProfile`) | `FamilyLearningProfileView` gains `DiscoveryBundleProgress`, `SubjectPlacementOverview` (2 academic cards + `CommunicationProfileCard` + `SELProfileCard`), `SubjectEvidenceDrawer`, `ProfileRevisionBanner`. Header facts: enrolled grade · curriculum target · Discovery coverage (aggregate assessment band retired). Existing `ApprovalKindsExplainer` and acknowledgement section preserved. |
| Native — Learning profile detail | New screen `LearningProfile` in `apps/mobile/src/screens/`; deep link `aivo://learners/{learnerId}/learning-profile` (+ web `/parent/learners/[learnerId]/learning-profile`) | Replaces the explicit parity-collapse to `LearnerDetail` in `routeParity.ts` once the screen exists. Same governing revision as web (`revisionId`). |
| Teacher | `/teacher/students/[learnerId]/adaptive` | Add `RoleScopedPlacementSummary role="teacher"` above `TeamBrainSection` (same Card primitive). |
| Therapist | `/therapist/clients/[learnerId]/adaptive` | Add `RoleScopedPlacementSummary role="therapist"` with discipline scope (SLP shown; other disciplines receive their permitted slice from the server). |
| Caregiver | `/caregiver/adaptive` (`CareAdaptiveOverviewCard`) | Add `RoleScopedPlacementSummary role="caregiver"` — supports/strengths/coverage only. |
| Learner | Discovery Adventure progress (existing baseline flow) | Progress tile per area with friendly names; no grades. |

## Page anatomy — parent web (top → bottom)
1. `ProfileRevisionBanner` (only when `newerPendingRevision`, superseded, changes requested, offline, service degraded).
2. Header card — title, `Version n`, governance chip, effective date + assessment date range, three facts.
3. `DiscoveryBundleProgress` — one bundle, four sections, per-area coverage state, break/resume footer.
4. `SubjectPlacementOverview` — 2×2 grid: `SubjectPlacementCard` (Math), `SubjectPlacementCard` (ELA, with reading/writing rows), `CommunicationProfileCard`, `SELProfileCard`. Each card: coverage chip, `PlacementPrecisionLabel` (academic only), facts, evidence + date, precision note, "How Aivo uses this" (+ optional field anchors), link to drawer.
5. `ApprovalKindsExplainer` (existing; third row copy extended to name IEP authority).
6. Guardian acknowledgement (existing behavior; pinned to revision).

## Native anatomy
Back · title + state line (existing `stateLineSegments`) · learner chip · Discovery Adventure card · four collapsible area cards (ELA expanded shows reading/writing) · "How Aivo uses this" · acknowledge / request changes (48dp targets). Offline banner and outbox promise reuse `OfflineBanner` / `SyncPendingBadge` from `StateKit`.

## What is deliberately absent
- Science / social studies rows in progress, coverage, or completion.
- Any parent-editable level, any client-side grade computation, any confidence percentage.
- Trend charts or history invented from a single revision (no fake trends).
