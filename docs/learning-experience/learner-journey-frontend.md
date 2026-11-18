# Learner journey frontend: status and backend requests

Frontend slice of the learner journey prompt (G1–G9), built on main `bd1552a71`.
Shared contract: `@aivo/tutor-surface-protocol` Today v1 (`schemaVersion: 1`) and
`@aivo/aivo-intelligence-contracts` `learning-experience.ts` (offline manifest v1).
No contract version changes. Every new state fails closed when the service has
not served the field.

## What changed

| Goal | Web | Native | Source of truth |
| --- | --- | --- | --- |
| G1 Discovery exit | `LearnerBaselineClient` sends every exit (complete, paused, declined, unavailable) to Today, never an adult surface | `LearnerBaseline` sends every outcome to Today (was the tutor shelf on completion) | Today re-reads readiness; Discovery/Resume tasks come from the plan |
| G2 Day disposition | `TodayTasks` shows a finished state (completed tasks as pictures + text) or a rest state | Same, via the same runtime function | `todayDayDisposition` / `todayCompletedTasks` in `@aivo/stage-runtime/learner/today` read only served task states; cached hints are `stale`, partial reads are `unavailable` |
| G3 Path | Band trail state `mastered` renamed `earlier` ("Earlier level"); no mastery claim from placement bands | Same; check mark removed | Mastery stays a per-skill server decision (`MasteryCeremony` receipt) |
| G6 Access | Picture-first Today keeps Break and Help directly operable (64 px minimum), no longer behind More | Picture-first keeps Work/Break direct; Today preferences now use the learner profile theme, tier band and reduced-motion instead of hard-coded light/middle | `useLearnerProfile` |
| G7 Pen eraser | — | Android `TOOL_TYPE_ERASER` no longer commits a stroke; the eraser path removes touched strokes (`eraseInk`), and Spatial workspace undo restores them | Native pointer bridge `eraser` flag |
| G8 Offline | Unchanged (web states downloads are app-only) | Verified, authorized on-device packages stay listed when the catalog read fails | `offlinePackageStore` + `checkOfflinePackageValidity` |

## Backend requests (owner: services)

1. **Day disposition on the Today read.** Add `day: { disposition: "work_remaining" | "finished" | "empty" | "deferred", completedCount, remainingCount, estimatedMinutes? }` to the Today/mission envelope so the client stops deriving it from task states. Client today: derives from `state: "completed"` only on a `live` plan.
2. **Per-skill path state.** A learner-safe read of `{ skillId, title, state: "practised" | "ready_to_revisit" | "mastered" | "pending" }` per subject, so the path can label skills, not bands. Client today: band trail with no mastery claim.
3. **First launchable task after Discovery.** A readiness field on the Today read (`discovery: "completed" | "paused" | "declined" | "pending"`) so Today can say which outcome it is serving. Client today: re-reads Today only.
4. **Teaching sequence (G4).** Served `goal → worked example → guided try → independent check → reteach` segments for `ccss-math.3.NF.A.3a` (`fraction_ops`, Nova) and `ccss-ela.1.RF.4c` (`phrase_reader`, Sage), with `evidence: "supported" | "independent"` confirmed by the scorer.
5. **Released review item (G5).** Session-review payload with an equivalent new practice item and a worked example flag, never a future test item.
6. **Offline open/resume (G8).** A route from a verified manifest (`lessonSessionId`, `contentVersion`) to a supported offline lesson player. Client today: lists verified packages; no Open action until the player route exists.
7. **Optional practice after finishing (G9).** Mark eligible optional tasks (`optional: true`) on a finished plan so they can be offered under Done without counting as assigned progress.

## Pending (not claimed)

- Service-backed journeys with seeded identities on both clients (all bands, Pre-K observer, AAC, Grade 7 science bridge, high school, new profile, shared device).
- Installed Maestro runs (`learner-stage-today`, `learner-stage-v1`, `learner-lesson-complete-recovery`, `session-review`, `offline-resume`).
- Physical pen hardware (palm rest, pen/finger alternation, Android eraser end).
- Screen reader, switch, 200 % zoom and 390/834 px hit checks of Break/Help.
- G4, G5, G9 and Help on native picture-first Today depend on the requests above.
