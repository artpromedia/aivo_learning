# Claude Code backend dependencies (from the 23 Sep review prompts P01–P05, P07)

| # | Frontend need | Backend prompt | Until it lands, the UI must… |
|---|---|---|---|
| 1 | `discovery` bundle with exactly four areas, per-area/subdomain coverage states, pause/resume facts | **P01** | render `DiscoveryBundleProgress` from `academicPlacements` presence only (Math/ELA), Speech and SEL tiles as `not_started` with copy "Not part of this Discovery yet" — never "complete". |
| 2 | `estimate.uncertainty`, `calibration.artifactId/scope`, independent/supported evidence counts, estimator lineage | **P02** | keep `PlacementPrecisionLabel` at band/unknown; never render a point from `exactGradeEquivalent` alone. |
| 3 | Typed `communicationProfile` and `selProfile` sections; `assessment.assessedAt` separate from revision date; governing-revision resolution fix; legacy-band projection fix | **P03** | show Speech/SEL cards in `not_started`/pending body; use `effectiveAt` only, labeled as revision date, not assessment date. |
| 4 | Same profile revision consumed by lessons/chat/homework (so "How Aivo uses this" is true) | **P04** | keep "How Aivo uses this" copy limited to the lesson path that already honors per-subject bands; do not claim homework/chat parity until P04 ships. |
| 5 | Role-scoped `care-team-view` DTO with `omitted[]`, current action/expiry authorization, secondary guardians | **P05** | do not mount `RoleScopedPlacementSummary`; keep `TeamBrainSection` degraded copy. Cache invalidation on grant change is a P05 contract. |
| 6 | Journey certification cases (legacy low placement, >10 newer revisions, offline/retry, role matrix) | **P07** | frontend adds render/interaction tests only; production-complete claims wait for P07 evidence. |

Nothing in this handoff simulates missing backend data: fixtures live only in tests (`*.test.tsx`) and in the design file, and the point-calibrated fixture is labeled *test-only contract* on screen.
