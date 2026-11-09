# Classroom screen wiring — F01–F10 completion matrix and backend contract requests

Frontend baseline: `main@0d6c415fe`. Branch: `devin/1794111535-classroom-screen-wiring`.
Only rows that were executed are marked done. "Code-verified" means read in source, not exercised in a running app.

## Completion matrix

| ID | Surface | State | Evidence |
|----|---------|-------|----------|
| F01 | Math work surface (web BFF, learning-svc, web + mobile UI) | Done | `GET /api/learn/surfaces/:id` returns `{taskId, taskVersion, problem, ticks, interaction, inputMethods}` and no `answerLabel`; POST scores against the server-resolved task and returns 409 `SURFACE_TASK_CHANGED` on a stale/mutated `taskId`/`taskVersion`. Tests: `surfaces.test.ts`, `new-learner-lifecycle.test.ts`, `surfaces-task-parity.test.ts` (BFF ↔ learning-svc bank parity). |
| F02 | Ink canvas ruler (web) | Partial | Ruler draws a straight segment snapped to whole 40px grid units (h/v snap within 8°) with a live measured label; zero-length taps are not strokes; Done is disabled until at least one non-eraser stroke exists, so a blank canvas is never submitted. Test: `LearnerSurfaces.ruler.test.ts`. **Not done:** durable stroke-geometry persistence and resume — needs contract C1. Keyboard ruler entry not added. |
| F03 | Assigned goal through tutor preview Start | Done (client) | `assignedStageHref()` forwards only an allowlisted `assignmentId` (`[A-Za-z0-9_-]{1,80}`) and positive `assignmentVersion`; objective ids and malformed values are dropped. Server-side tenant/learner/assignment validation and expired/reassigned recovery remain backend-owned (C2). Tests: `TutorPreviewClient.test.tsx`. |
| F04 | Mobile learner baseline route | Done | `baseline` mounts in `LearnerApp`. Test: `navigator-ownership.test.ts`. |
| F05 | Mobile parent/teacher learning routes | Done | Parent portfolio/support/co-learning and teacher teach/live/review mount in `AdultApp` behind role guards; a registered screen without a branch renders `LinkRecovery`, never the role home. Tests: `navigator-ownership.test.ts`. |
| F06 | Mobile baseline accommodations | Partial | Read-aloud wired (`always` auto-speaks, `onRequest` shows "Read to me", `off` never speaks). Letter-sounds (decoding) items never read aloud and say why. Speech response mode states honestly that spoken answers are not captured yet and offers tap/helper. Test: `baseline-access.test.ts`. **Not done:** on-device speech capture for baseline items — needs C3. |
| F07 | Mobile LearnerVoice | Done | Distinct loading / unavailable / denied / failed states with retry; save refreshes from the persisted card; conflict, refresh, goal and revoke failures are surfaced. Test: `learner-voice-states.test.ts`. |
| F08 | Shop `/order-status` | Done | Checkout sets an httpOnly HMAC-signed `aivo_shop_order` cookie for the order it created. The page reads the webhook-written `shop_orders` row (+ fulfilment outbox) only for that order; `?session_id` is a cross-check only. States: unverified, confirming (webhook delayed), paid (queued/released), expired, unknown/mismatched, unavailable. Tests: `tests/order-status.test.mjs`. |
| F09 | Help-center contact success | Done | Success copy and request id render only for `verified` (owner cookie `rid` matches AND persisted lookup succeeds). Missing/expired/foreign/unknown/failed lookups render a recovery state without the URL id. Test: `request-confirmation.test.ts`. |
| F10a | Parent continuity school linking (mobile) | Already fail-closed (code-verified) | `family_to_school_link` / `school_change` render `schoolLookupUnavailable`; no draft can be created. Needs C4. |
| F10b | Teacher quiz edit/reorder/duplicate (mobile) | Already fail-closed (code-verified) | No question PATCH/reorder or duplicate controls exist. Needs C5. |
| F10c | Lingua speaking (web `SpeakPanel`) | Already construct-honest (code-verified) | Live recognition only with org flag + recorded speech consent; otherwise tap-attest practice, nothing pretends to record. |

Not covered by this PR: per-tutor/domain/level instructional sequence authoring (16 domains, PreK distinct pack), real browser/emulator screenshots and traces, iOS/Android device evidence.

## Gates (run on this branch)

`subject:coverage`, `check:no-coming-soon`, `prod:no-demo`, `route:audit`, `destinations:audit`, `check:mobile-web-parity`, `mobile:parity:strict`, `route-intent:contract` — all exit 0 with 0 findings. `journeys:inventory:write` regenerated with 0 findings. Typecheck clean: `apps/web`, `apps/mobile`, `apps/shop`, `apps/help-center`. i18n audit and mobile i18n consumption: 0 findings.

## Backend contract requests

- **C1 — Ink artifact persistence (learning-svc).** `POST /surfaces/:learnerId` with `surface: "ink"` should accept `{ strokes: [{ tool: "pen"|"hi"|"erase"|"ruler", d: string }], rulerSegments: [{ units: number }], canvas: { w: 600, h: 300 }, clientRevision }` (≤ 200 strokes, path ≤ 8 KB each), persist it as a learner artifact, and return `{ artifactId, revision }`. `GET` should return the latest artifact for resume. A blank artifact must be recorded as `not_attempted`, never `incorrect` or mastered.
- **C2 — Assignment launch validation (lesson-shell prepare / assignments).** `POST /api/lesson-shell/prepare` with `{ assignmentId, assignmentVersion }` must resolve tenant, learner, tutor and objective server-side and return one of `active | expired | reassigned | withdrawn | not_found | forbidden` so the stage can show recovery instead of starting a generic lesson.
- **C3 — Baseline speech response (assessment-svc).** A respond variant `{ servedItemId, response: { mode: "speech", transcript, confidence, durationMs } }` with server-side mapping to a choice, and explicit `uncertain`, `silence`, `cancelled` and `permission_denied` outcomes that are never scored as incorrect. Items need a `constructAllowsReadAloud` flag so the client does not infer it from `area` (currently `letter_sounds` only).
- **C4 — Family → school linking (identity/continuity).** School discovery (`GET /schools?query=`), invitation creation and school-side approval endpoints with `pending | approved | declined | expired` states.
- **C5 — Teacher quiz authoring (teacher-quizzes).** `PATCH /quizzes/:id/questions/:qid`, `PUT /quizzes/:id/questions/order` (`{ questionIds, version }`, 409 on stale version) and `POST /quizzes/:id/duplicate`.
- **C6 — Shop customer ownership (optional hardening).** The order-status cookie binds a browser to its order. Cross-device lookup would need a customer identity column on `shop_orders` plus an emailed magic-link read endpoint.
