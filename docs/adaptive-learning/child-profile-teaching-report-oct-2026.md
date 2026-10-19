# Child-profile adaptive teaching (Oct 2026) — backend & routing report (Prompts B / R)

Scope: findings **A01–A08** and shared journeys **J1–J12** of the child-profile
adaptive-teaching pack, backend (Prompt B) and routing (Prompt R) only. The
frontend (Prompt F) is owned by Devin; the wire contract it consumes is
[child-profile-teaching-wire-contract.md](./child-profile-teaching-wire-contract.md).
The follow-up red-team pack (PF01–PF08) is reported separately in
[platform-promise-followup-oct-2026.md](./platform-promise-followup-oct-2026.md).

Branch `claude/zen-curie-rxuemn`, commits `4d4998b5` … `752b3668`. Synthetic
learners only; nothing deployed. Status words are kept separate:
**implemented** · **local-tested** (this container, local Postgres 16) · **CI**
· **staging** · **browser/native journey** · **serving-qualified** ·
**learner outcome measured**. Only the first two were run here.

---

## 1. Source-to-route inventory

Traced from source on this branch (file:line references; nothing executed
end-to-end in a browser or on a device). Web stage:
`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx`; native stage:
`apps/mobile/src/screens/TutorStage.tsx` (imports the web hook through the
`@/*` alias). Both call `useLessonSession` →
`prepareLessonShell` (`apps/web/src/lib/api/lesson-shell.ts:271`) → `dual()`:
first the BFF proxy `/api/bff/learning/api/learning/lesson-shell/prepare`
(`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`) → learning-svc
`POST /api/learning/lesson-shell/prepare` (`services/learning-svc/src/routes/lesson-shell.ts`);
on `SERVICE_UNCONFIGURED` / `SERVICE_UNREACHABLE` / 502 / 503 the web-local
mirror `/api/lesson-shell/prepare` (`apps/web/src/server/services/lesson-shell/store.ts`).

| Entry | UI → client call | Backend | Governed prepare path? |
|---|---|---|---|
| Direct tutor start | Stages/TutorPreview (web), Tutors/TutorPreview/LearnerHome (native) → `dual` prepare | learning-svc prepare | **Yes** |
| Today Plan | `TodayScreen` → web-local `/api/learn/plan/today/items/:id/start` → `/learner/stage/<slug>` | learning-svc prepare (review items go to `/learner/review/:id`) | **Yes** (plan composition itself is web-local) |
| Teacher assignment deep link | `AssignedToYou`, `AssignmentChangedBanner` (web); `Homework`, `LearnerHome`, `TutorStage` (native) → prepare with `entrySource=teacher_assigned`, `assignmentId`, `assignmentVersion` | learning-svc prepare → `resolveAssignmentEntry` | **Yes** |
| Homework upload (confirmed intake) | `HomeworkIntakeClient` / native `Homework` → intake, confirm → prepare `entrySource=homework_upload` | learning-svc intake/confirm/prepare (homework mode) | **Yes** |
| Homework helper (photo/OCR chat) | `HomeworkIntakeClient` → `/learner/homework/:id` (`HomeworkSessionClient`) → BFF tutor `uploadHomework` / `startHomeworkSession` / `sendHomeworkMessage` | tutor-svc `routes/homework.ts` | **No** — separate tutor-svc homework path (no prepare contract, no agent plan) |
| Free-form concept request | **No UI caller**; `prepareLessonShell` has no `conceptId` field | learning-svc `concepts/resolve` + prepare `conceptId` (tests only) | Backend ready; frontend not wired (Prompt F) |
| In-lesson chat | `ChatDrawer` (web), `LessonChat` (native) → web-local `/api/brain/:id/turn`; a `chat_message` event goes to learning-svc | web-local brain turn | **No** — web-local; tutor-svc `/api/tutor/session/start` has no UI caller |
| Supplemental practice | **No UI caller** (`supplemental` only read server-side) | learning-svc prepare | Server-only flag |
| Holiday plan | `HolidayTodayCard` → prepare with `holidayPlanItemId` | learning-svc prepare (404/409 checks) | **Yes** |
| Pause / resume | pause via `dual` → learning-svc pause; resume = prepare with `resumeSessionId` | learning-svc | **Yes** (resume reconciles the governing revision). `MissionCard` builds `?resume=` that no stage screen reads (frontend) |
| Offline answer replay | `pendingAttemptStore` / outbox → `dual` answer, completion, explainer events | learning-svc answer/complete/events (idempotent attempt keys) | Answer route, not prepare |
| Web-local mirror fallback | hidden behind every `dual()` call | `store.ts` prepare; refused for production learners unless `AIVO_WEB_LOCAL_LESSON_SHELL=true` | **Was a bypass**: its schema stripped `entrySource`/`assignmentId`/`assignmentVersion`/`intakeId`/`holidayPlanItemId`/`conceptId`, so a pinned entry became an ordinary lesson. **Fixed** in this change: a pinned entry is refused as a recoverable `tutor_unavailable` (`reason: entry_requires_learning_service`), no session written (`apps/web/src/server/__tests__/q13-mirror-pinned-entry.test.ts`; 4/5 cases fail on the old code) |
| Legacy beat-runner | `TutorStageClient` → `/api/learning/sessions` | learning-svc `routes/sessions.ts` | **No**, but no page renders it (unused) |

**Agent session reachability (enabled on the owner's instruction).** The
tutor-svc agent session — where the objective-bound plan, replan and outcome
pipeline of the follow-up pack runs — is opened by the client only when
prepare returns `agentic.sessionRoute` (server-authoritative discovery;
absent = unavailable, `packages/lesson-shell/src/types.ts`). Previously only
the web-local mirror set it, so on the primary path no agent session opened.
Now learning-svc's prepare asks the same `GET /api/tutor/agent/availability`
(`services/learning-svc/src/services/agentic-discovery.ts`, 1.5 s budget,
started in parallel with the gate chain, never throws) and returns `agentic`
on fresh, resumed and assignment-replayed lessons. tutor-svc still decides:
the rollout flag, the live-model evidence gate and the per-tutor gate must
all pass, and `/open` re-checks them. `TUTOR_SVC_URL` reaches learning-svc in
staging/production through the shared `aivo-svc-urls` ConfigMap; unset means
`{ available: false }` and the deterministic lesson is unchanged.

The agent plan is bound to **the lesson run's own objective**: tutor-svc
reads learning-svc's persisted plan row for that run (`adaptive_lesson_plans`
— the instruction contract's target skill, else the mastery-evidence plan's
skill; tenant + learner scoped) and plans only that skill
(`services/tutor-svc/src/lib/lesson-run-objective.ts`). A client-sent
objective is ignored for a lesson-bound session; a run with no plan row, no
target skill, a skill outside the tutor's graphs, or another learner's run
gets **no plan** (`objective_unmapped`, recorded on the open audit as
`planBinding`), never a substitute goal. Tests:
`services/learning-svc/tests/agentic-discovery.test.ts` (3),
`…/agentic-prepare.integration.test.ts` (3, real Postgres + stand-in
tutor-svc), `services/tutor-svc/tests/pf-evidence-lifecycle.db.test.ts`
(Q13 binding, 2), `…/agent-session-route.test.ts` (plan-at-open, 2).

---

## 2. Versioned schemas and policies introduced or bumped

| Identifier | Owner (source) | What it versions |
|---|---|---|
| `prerequisite-walk/1`, policy `prerequisite-walk-policy/1` (maxDepth 6, nodes 40, in-lesson bridges 2, probes 8, sessions before adult review 6) | `packages/pedagogy/src/adaptive/prerequisite-walk.ts` | Bounded, evidence-driven drill-down; cycles and unresolved references are reported, never treated as met |
| `adaptive-action-policy/1`, limits `adaptive-action-limits/1` | `packages/pedagogy/src/adaptive/adaptive-action-policy.ts` | Learner signal → ONE typed action, support class (access vs instructional), hint charge, answer exposure, evidence effect |
| `concept-intake/1`; registry `concept-registry/2026-10-19.1` | `packages/pedagogy/src/adaptive/concept-intake.ts`; `services/learning-svc/src/services/concepts/registry.ts` | Free-text concept request → resolved / ambiguous / unresolved (coverage task) / invalid |
| `skill-sequencer/3` | `services/learning-svc/src/services/skill-sequencer.ts` | Tri-state prerequisites (met / gap / unresolved; below-floor = assumed_provisional) |
| `adaptive-planner/2` | `services/learning-svc/src/services/adaptive-lesson-planner.ts` | Walk-driven bridges, concept targets, homework support plan |
| `lesson-instruction-contract/1` | `packages/pedagogy/src/adaptive/instruction-contract.ts` | Contract now carries the concept objective text and coverage cell |
| `EC-SCI-CELLS@v1` | `services/learning-svc/src/services/entry-check/science-cells.ts` | Concept-scoped science entry check (6 items, "not sure yet" is valid) |
| Migration `0320_adaptive_teaching_loop` | `packages/db/drizzle` | `learner_prerequisite_frontiers` (optimistic `version`), `lesson_shell_plan_revisions` (idempotent per session + request), `concept_coverage_requests` (tenant-scoped, no learner id), `entry_check_sessions.concept_id` |
| `PrepareLessonResponse` fields `servingQualification`, `profileStatus`, `concept`, `reconciliation`, `planVersion`; `AdaptiveShellLedger`; event `adaptive_action_applied` | `packages/lesson-shell/src/types.ts` | Wire contract for Prompt F |

---

## 3. Findings A01–A08

| ID | Status (this owner) | What changed | Tests (local) | Remaining / owner |
|---|---|---|---|---|
| A01 contract enforcement optional | **Implemented, local-tested** | Invalid enforcement config fails CLOSED to `enforce` at runtime and refuses to boot in production/staging; a qualified coverage cell always enforces and refuses unresolved mandatory checks; every other serve is labelled `unqualified_practice` (persisted, evented, returned) | `a01-serving-qualification.test.ts` (5), `boot-env.test.ts` | Concrete deployment config diff for qualified cells — release owner (no cell is qualified today, see A08) |
| A02 grounding incomplete at prepare | **Implemented, local-tested** | Contract reads the committed coverage matrix (`@aivo/serving-coverage`, unknown curriculum/jurisdiction never matches); concept bundles pin their reviewed-source digest as a REQUIRED source and the served lesson cites it; unresolved stays unresolved | `adaptive-teaching-prepare.integration.test.ts` (A07/A02, B3/B8 cases), serving-coverage tests | Authorized curriculum retrieval for non-bundle lessons still reports unresolved equivalence (correctly) — curriculum owner |
| A03 science absent from entry-check registry | **Implemented, local-tested** | Per-policy task banks; `EC_SCI_CELLS_V1` concept-scoped check; domain-wide science stays unavailable; draft items fail closed under the production content policy; "not sure" is never a miss; skip keeps constructs unknown | `a03-science-cells-entry-check.integration.test.ts` (4) | Item bank is `draft_pending_review` — science content reviewer |
| A04 lesson vs homework guarantees | **Implemented (lesson-shell), local-tested** | Homework traverses governing profile → access plan → contract → conformance → plan row (`planHomeworkSupport`); intake confirm is pending-only; the confirming adult may state the goal in words (`title`, `objectiveText`) but subject/tutor stay the server's detection and client standard codes/skill ids never bind (an over-strict first version of this fix dropped `objectiveText` and broke the D05 contract — corrected, `d05-assignment-entry.test.ts` passes); assignment deep-link replay finds the matching session | `adaptive-teaching-prepare.integration.test.ts` (A04), `r2-entry-integrity.integration.test.ts` (2) | `learning-svc/src/routes/sessions.ts` was **not** reconciled with this contract or tutor-svc's plan system — learning-svc owner |
| A05 broad placement masks a gap | **Implemented, local-tested** | Missing graph node → `unresolved`; below-floor → `assumed_provisional` (recorded); recursive bounded walk with entry-check evidence; frontier persisted across sessions (CAS) | `a05-prerequisite-walk-planner.test.ts` (7), pedagogy `prerequisite-walk.test.ts`, prepare integration | — |
| A06 help not structural | **Implemented, local-tested** | `POST /lesson-shell/:id/adapt`: each control → one typed action via the deterministic policy; structural actions insert reviewed material under a new plan version (`replacementSteps`), idempotent per `requestId`, 409 on stale version/cursor; every decision persisted with adult explanation; legacy `/event` another-way rotates and never repeats | `a06-adaptive-actions.integration.test.ts` (6), lesson-shell `adaptive-insertion.test.ts`, pedagogy policy tests | UI wiring of every control — Prompt F |
| A07 profile read error reduces personalization | **Implemented, local-tested** | Governing profile read once, typed: approved / none_on_file / authority_withdrawn (never revived) / temporarily_unavailable (one retry → recoverable 503) | `a07-governing-profile-lookup.test.ts` (6), prepare integration (A07) | — |
| A08 fleet model qualification | **Not closable by code** | The committed matrix still has zero supported cells; the serving decision now reads it, so nothing is served as "qualified" | — | Real generated-content evaluation per claimed cell — ML eval owner |

---

## 4. Journeys J1–J12 (backend evidence only)

No journey was run from a real browser or native control, against deployed
services, or with a real model; those columns are **not run** for every row.

| Journey | Backend status | Evidence |
|---|---|---|
| J1 flagship cells | Partial | Concept intake → concept entry check → prepare with the cells bundle (draft, fails closed in production policy) → glossary for "boundary" (not a concept gap) → structural reteach → exposure-aware independent check; frontier persisted. Content is `draft_pending_review`; scheduled-review execution not run |
| J2 same topic, different needs | Not demonstrated as a journey | Planner/contract inputs differ per profile; no A/B/C journey test exists |
| J3 gap below reported band | **Covered** | `a05-…` (missing earlier block, unresolved reference, cycle), persisted multi-session frontier |
| J4 help changes instruction | **Covered** | `a06-…` J4/R4 case; read-aloud is access, no rung charged |
| J5 uncertain failure cause | Partial | Mic failure → response-method change (never wrong); unclear word → glossary; delayed/ambiguous-answer cases not tested |
| J6 goal/content integrity | Partial | Required-source pinning and unresolved mandatory checks block qualified serves; cache/version-swap invalidation not tested |
| J7 entry-route parity | Partial | Lesson, homework, concept and teacher-assigned entries share prepare's governed path (§1); chat / Today Plan / mobile not verified end-to-end |
| J8 resume/retry/concurrency | Partial | Idempotent `/adapt` and attempt keys, version conflicts, resume reconciliation of profile revision; offline replay and cross-device not run |
| J9 comprehension vs completion | **Covered (backend)** | Exposure → guided practice (`a06-…` J9); tutor-svc PF05 summary never credits supported/exposed work |
| J10 retention and transfer | Partial | PF05 summary keeps retrieval pending and novelty verified; no executed scheduled review |
| J11 unavailable teaching path | Partial | Profile read failure → recoverable 503; invalid enforcement → enforce; missing content → refusal, never a swapped lesson; unavailable model not exercised |
| J12 all 14 tutors | Partial | Planner/replan/outcome machinery passes for all 14 tutors on fixtures (`agent-k12-journey.test.ts`, 70); real-content objective coverage per [the ledger](./tutor-objective-coverage-ledger.md): 11/14 at STANDARD, Nova/Chrono/Lingua none |

---

## 5. Commands and results (this container, 2026-10-19)

| Command | Result |
|---|---|
| `cd services/learning-svc && DATABASE_URL=… npx tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts` | **712/712** pass, 0 skipped (real Postgres; includes the corrected R2 confirm contract and agentic discovery) |
| `cd packages/pedagogy && npx vitest run` | 10 files, **104/104** |
| `cd packages/lesson-shell && npx vitest run` | 36 files, **387/387** — after fixing a regression from `d338666d`: the event-vocabulary test did not list the new runtime-owned `adaptive_action_applied` event (1 failure before the fix) |
| `cd packages/serving-coverage && npx vitest run` | **6/6** |
| `cd apps/web && npx vitest run src/server/__tests__/q13-mirror-pinned-entry.test.ts` | **5/5** (4 of 5 fail against the pre-fix mirror) |
| `cd apps/web && npx vitest run src/server/__tests__/ src/server/services/lesson-shell/` ; `npx tsc --noEmit -p .` | 192 files passed, 2 skipped; 1380 tests passed, 6 skipped (DB-certification suites without `DATABASE_URL`, pre-existing); tsc clean |
| `node scripts/check-adaptive-no-bypass.mjs` | passed |
| `cd services/tutor-svc && DATABASE_URL=… npx tsx --test tests/*.test.ts` | 1100/1100 (includes the follow-up pack and lesson-run objective binding) |

## 6. Remaining blockers and owners

| Blocker | Owner |
|---|---|
| Human review of the cells bundle and EC-SCI-CELLS items (both `draft_pending_review`) | science content reviewer |
| Model/content qualification for any serving cell (A08) | ML evaluation owner |
| `learning-svc/src/routes/sessions.ts` reconciliation with the governed contract (A04) — currently unused by any page | learning-svc |
| Turning agentic tutoring on in an environment: the code now discovers it, but `TUTOR_AGENTIC_MODE` is **OFF** in `infra/k8s/base/enterprise/feature-flags-configmap.yaml` and certification-held — tutor-svc refuses to boot with it on without a sealed live-model scorecard bound to the deployed image digests (`.github/workflows/agent-certification.yml`, `docs/quality/agent-certification.md`) plus per-tutor `AGENT_ENABLED_TUTORS` | release owner |
| Homework helper (tutor-svc `homework.ts`) and in-lesson chat (web-local brain turn) bypass the governed prepare contract | tutor-svc / web owners |
| Concept intake, supplemental practice and `?resume=` have no UI caller | Prompt F (Devin) |
| Second unrelated concept per subject; objective-complete content for Nova, Chrono, Lingua and high-support levels | content owners |
| Browser/native journeys, CI, staging, deployed release identity | Prompt F (Devin) / release owner |
