# Complete Learning Experience (E1–E5) — frontend delta ledger & journey map

Branch base: `devin/1792460956-next-stage-frontend` (PR #251 → #250 codex N1–N6 → #249 claude → `main`).
Ownership: **Devin = frontend** (web + Expo UX, navigation, accessibility, local recovery, client
integration). **Claude Code = backend/integration** (schemas, migrations, service routes,
authorization, routing, sync, package validation, evidence). Contract: [frontend-consumer-contract.md](./frontend-consumer-contract.md).

Status vocabulary: designed · implemented · integrated · device-verified · pilot-validated.
Nothing below is integrated until the backend publishes the contract routes; the client fails
closed (unavailable state, no fixtures) until then.

## Delta ledger (verified on the base branch)

| ID | Area | Current product (evidence) | Frontend delta |
|---|---|---|---|
| E1-1 | Co-learning | `POST /api/tutor/session/:sessionId/co-learn` accepts body `parentId`, sets `sessionType=co-learning`; no invitation, coach view, observation or debrief (services/tutor-svc/src/routes/chat.ts). No parent coach UI. | Parent coach (phone), learner co-learning status + help request, pairing code, shared-device handoff, debrief. Backend must replace trust-the-body parentId. |
| E1-2 | Lesson shell | Break/support/end-early/attempt-sync primitives exist (apps/web/src/components/learner/lesson-shell). | Reuse; add co-learning banner without answer-bearing content. |
| E2-1 | Projects/portfolio | No project workspace, portfolio or share model found in web/mobile/services. | New learner project workspace, portfolio, adult shared view. |
| E3-1 | Teacher | TeacherHomeV2: roster only, no multi-class read, no class switcher, no schedule (apps/web/src/components/teacher/TeacherHomeV2.tsx). `classroom-sync.ts` = external LMS sync, not live teaching. | Class picker, prepare (groups/previews), live teach board with freshness, command results, review. |
| E4-1 | Offline | Account-scoped durable stores + outboxes + purge on sign-out (apps/mobile/src/lib/offline.ts); web LessonCache TTL 7d (apps/web/src/lib/offline/lessonCache.ts). No package manifest/download manager. | Native package manager (download/verify/resume/remove/storage/expiry), offline session pending state, reconcile; honest web capability state. |
| E5-1 | Learner voice | Family goal routes are adult/IEP-owned (services/family-svc/src/routes/family-goals.ts); learner preferences + accommodation requests exist (apps/web/src/lib/api/learner-preferences.ts). No learner-owned goals, reflections or support card. | Learner goals, optional reflection, support card with preview/share/revoke, adult acknowledgement. |

## Journey map (entry → destination → return)

- Learner Today / My work → **Projects** `/learner/projects` → workspace `/learner/projects/[projectId]` → portfolio `/learner/portfolio`.
- Learner Today / lesson complete → **My goals & voice** `/learner/voice` (goal, reflection, support card) → back to origin.
- Lesson shell → "Ask a grown-up to help" → pairing code / help request → lesson continues.
- Parent home → **Help my child** `/parent/co-learning` (join by code) → coach `/parent/co-learning/[coLearningId]` → debrief → parent home.
- Parent home → shared work `/parent/portfolio`, support requests `/parent/support-requests`.
- Teacher home → **Teach** `/teacher/teach` (class → prepare → live → review).
- Learner (native) → **Downloads** → offline lesson → reconnect sync summary.

Every new route is capability-gated by `GET …/experience-capabilities` and registered in
`apps/mobile/src/routeParity.ts`.

## Frontend status (this branch)

| Experience | Web | Native | State |
|---|---|---|---|
| E1 co-learning | learner panel in lesson shell, parent join/confirm/coach/observe/debrief/leave | same + TutorStage panel | implemented, not integrated |
| E2 projects/portfolio | list, workspace (drafts, conflicts, history, suggestions, feedback, upload, finish), portfolio share/revoke, adult shared view | same; photo capture shows unsupported when no picker | implemented, not integrated |
| E3 teach | class/objective, prepare, groups, live board, commands, review; learner banner | same | implemented, not integrated |
| E4 offline | honest web state | package store/state machine, validity, purge on sign-out, reconcile adapter; Downloads shows unavailable (no native file SHA-256 dependency) | partial: no lesson playback, no op enqueueing |
| E5 voice | goals, reflection/skip, support card preview/share/revoke, adult acknowledgement | same | implemented, not integrated |

Not done: device verification, visual/screen-reader/RTL verification, real-service integration, pilot validation.
