# Complete Learning Experience (E1–E5) — integration record

Master prompt: *AIVO Complete Learning Experience E2E Master Prompt*
(19 Oct 2026). Backend, routing and integration: **Claude** (this record).
Frontend: **Devin** ([frontend-handoff.md](./frontend-handoff.md)).
Integration owner of the journey map, cross-feature contracts and the
acceptance evidence below: Claude, until a named human integration owner is
assigned.

Branch `claude/confident-turing-aa7rbp`, stacked on the open dependency PRs
[#244](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/244) →
[#249](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/249) →
[#250](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/250) →
[#251](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/251)
(integration base `da835226b0c25208b70734cdc5883ca034ed8d0f`; `main` is
`04cd8e6f…`). Nothing was deployed, no real family/classroom data was
touched, and no learner outcome is claimed anywhere in this record.

Status vocabulary (kept separate on purpose): **designed** · **implemented**
(source on the branch) · **integrated** (real routes + real Postgres +
cross-service read models in one process) · **device-verified** ·
**pilot-validated**. Only the first three were done here.

## 1. Delta ledger and reused prior-pack work

[delta-ledger.md](./delta-ledger.md) — requirement, current behaviour with
file:line evidence, classification, owner, change, acceptance check, for all
five experiences, plus defects found in existing owners.

Reused, not re-implemented: lesson-shell adaptive ledger + practice
classification (A06/C03), objective-bound plans and bound evidence
(PF01–PF06), N3 `day-workload/v1` allocator and `learner-day-context/v1`,
N4 notification tasks/dispatch, N5 learning lifecycle subscriber, F1
correction/quarantine, F5 support-case signals, the stage-plan completion
observation validator (CC-08), the assignment version ledger (D05), the
realtime bus + SSE pattern, family-svc learner-self resolver and the
accommodation-request owner.

## 2. Contracts, ownership and the connected journey

**Versioned contracts** — `@aivo/aivo-intelligence-contracts` →
`learning-experience.ts` (zero-dependency; web + Expo import it):
`co-learning/v1`, `co-learning-cues/v1`, `co-learning-debrief/v1`,
`learner-project/v1`, `learner-portfolio/v1`, `project-capability-matrix/v1`,
`classroom-live/v1`, `classroom-signals/v1`, `classroom-review/v1`,
`offline-package/v1`, `offline-manifest/v1`, `offline-reconcile/v1`,
`learner-voice/v1`. Every state machine and decision rule the clients need is
exported as a pure function with unit tests
(`learning-experience.test.ts`, 15 cases): `coLearningHelpEffect`,
`coLearningPracticeFor`, `coLearningTransition`, `resolveRevisionWrite`,
`feedbackCurrency`, `qualifyArtifactEvidence`, `effectiveClassroomState`,
`classroomCommandDisposition`, `signalFreshness`, `groupNameIsNeutral`,
`evaluatePackageReadiness`, `evaluateDeviceReadiness`,
`evaluateOfflineValidity`, `detectSupportRequestConflicts`.

**Owner map** (one authoritative owner per record; no second learner profile,
no universal context store):

| Record | Owner (API) | Lifecycle owner | Authority on every call | Concurrency |
|---|---|---|---|---|
| Co-learning session / events / follow-up | learning-svc | N5 learning subscriber | `resolveLearnerAccess` (guardian, caregiver, teacher, therapist; learner self) | `version` CAS; `clientEventId` + request digest |
| Project, milestone, artifact, revision, media, feedback, suggestion, rubric review | learning-svc | N5 | same resolver; tutor-svc as named service for feedback/suggestions | `version` CAS; `clientRevisionId`; base-revision conflict preservation |
| Portfolio entry / share | learning-svc | N5 | learner curates; audience snapshot **and** live relationship on every read | `version`; revision pinned at share time |
| Co-teacher scope | learning-svc (school-admin scope) | not learner data | `resolveSchoolAccessContext` | active-row unique index |
| Group, live session, participant, command, help request | learning-svc | N5 (learner-keyed rows) | class authority = teacher of record or active co-teacher, re-resolved per call; learner = active enrollment | `command_seq`, `clientCommandId`, session-scoped expiry |
| Offline package catalog / assets | learning-svc (content tooling service or platform admin) | not learner data | — | immutable `(package_key, version)` |
| Offline grant / reconciliation op | learning-svc | N5 | account + device hash + learner relationship | `(grant, opId)` + payload digest |
| Goal, reflection, support card, voice share, review item | family-svc | N5 (precedent: tutor-svc tables) | learner token self / linked adults (adult-assisted attribution) | `version` / `expectedRevision` CAS; client keys |

**Canonical references** are mapped into existing contracts: learner/tenant
= `learners.id`/`tenant_id`; participant role = resolver relationship;
class/enrollment = `classrooms` + `classroom_enrollments` (+ new
`classroom_co_teachers`); objective = assignment `objectiveSnapshot`,
lesson `skillCode`, project `objective_refs` (authorized sources only);
assignment/version = `teacher_lesson_assignments` + version rows; plan =
lesson-shell adaptive ledger `planVersion`; session = `lesson_sessions.id`;
project/artifact revision = new E2 ids; evidence = lesson-shell verdict
receipts → mastery intake; review schedule = existing review owner.

**Journey map (A01).** Entry → participant → objective → activity → work →
handoff → saved position → next action:

| Step | Entry point | Participant | Identity carried | Saved position | Next action |
|---|---|---|---|---|---|
| Assignment | Teacher Prepare | teacher (class authority) | assignment id + version, objective | assignment version row | start live session |
| Goal | Learner Progress → My goals | learner (or adult-assisted) | objective ref (authorized), project id | goal `version` | next step = existing milestone/assignment |
| Lesson | Today / class card → existing prepare | learner | lesson session id, assignment entry | lesson-shell state | answer / ask a grown-up |
| Co-learning | In-lesson "Ask a grown-up" / parent home "Join lesson" | adult joins by code | same lesson session id, learner id | co-learning `version`; lesson position untouched | hand back → fresh check |
| Project work | My projects | learner; tutor suggestions; adult help | project id, artifact revision id, objective | revision chain | portfolio entry |
| Portfolio share | My portfolio | learner → audience | pinned revision id | share row | adult reads, revoke |
| Teacher review | Review tab | teacher | live session id → assignment version | review read model | approve via assignment owner |
| Later check | next lesson / review | learner | objective | evidence receipts | — |

Every new session mode / project milestone contributes to the existing day
planner **once**: project work appears in `learner-day-context/v1` as
`project-milestone:<project>:<milestone>` and merges by id in the Today
composer; classroom sessions are bound to an assignment that is already the
single workload item; goals never create Today items.

## 3. Implemented flows and content status

Backend route tables: [frontend-handoff.md](./frontend-handoff.md) (E1, E3,
E4, E5) and §3.1 below (E2). Frontend flows: **not implemented here** — Devin.

### 3.1 E2 routes (all under `/api/learning`)

| Method + path | Who | Notable statuses / codes |
|---|---|---|
| GET `/projects/capabilities` | any signed-in caller | 16 subjects × 8 response methods; templates; rubrics |
| POST `/learners/:id/projects` | self, guardian, teacher | 201 / 200 replayed; 409 `idempotency_key_conflict`; 422 `capability_unsupported` (+ explanation); 503 `feature_disabled` |
| GET `/learners/:id/projects`, `/learners/:id/projects/work-items` | related adults, self | |
| GET · PATCH `/projects/:id` | read related; patch self/guardian/teacher | 409 `stale_version` (+ `currentVersion`), `illegal_transition` |
| POST `/projects/:id/milestones` · PATCH `/milestones/:id` | related | CAS |
| POST `/projects/:id/artifacts` | related | idempotent |
| POST `/artifacts/:id/revisions` | learner, or adult with declared contribution | 201; 200 duplicate; 409 `revision_conflict` (head + preserved revision, recovery `reconcile`); 409 `media_not_ready`, `artifact_archived`; 400 `adult_contribution_required` |
| POST `/artifacts/:id/reconcile` · GET `/artifacts/:id/revisions[/:a/compare/:b]` | related | 409 `stale_version` |
| POST `/projects/:id/media/intents` · PUT `/media/:id/content` · GET / DELETE `/media/:id` | related; delete self/guardian | 413, 415, 422 `media_digest_mismatch` / `media_content_mismatch`; 202 scanner hold |
| POST `/artifacts/:id/feedback`, `/artifacts/:id/suggestions` | adults or tutor-svc | work never edited |
| POST `/suggestions/:id/decision` | **learner only** | 409 `suggestion_stale` |
| GET `/projects/:id/tutor-context` | related or tutor-svc | same project/objective/revision for every tutor |
| POST `/revisions/:id/rubric-reviews` | adults (qualification decides) | always `masteryWritten: false` |
| Portfolio entries POST / GET / PATCH, `/compare` | create/patch learner; read self/guardian | removing an entry revokes its shares |
| `/portfolio/entries/:id/shares/preview`, `/shares`, `/portfolio/shares/:id/revoke` | learner; revoke self/guardian | 422 `share_audience_unauthorized` |
| `/portfolio/shared-with-me`, `/portfolio/shares/:id`, `/portfolio/shares/:id/media/:mid?token=` | audience adults with a live relationship | 404 not in audience; 410 `share_revoked`, `media_link_expired` |
| GET `/learners/:id/portfolio/export` | self, guardian | no storage locators |

### 3.2 Content, templates, rubrics, cues — review status

Every instructional asset shipped here is **`draft_pending_review`** until a
qualified person approves it: co-learning offscreen follow-up templates,
project templates and rubrics, and the generic co-learning cue policy (11
items). Cues derived from a served, already-governed lesson step mirror that
lesson's content source. While a rubric is draft, **no artifact assessed with
it can qualify as evidence** (rubric reviews return `not_eligible:
rubric_not_reviewed`). An agent cannot sign off (master prompt §9).

**Recording a review (migration `0330_learning_content_reviews`).** Shipped
code never claims `reviewed`. A review is one human reviewer's decision on one
exact content version, bound to a sha256 digest of the reviewable wording:

- `GET /api/learning/content-reviews/items` (platform admin or a named
  service): every item with version, digest, required reviewer groups,
  checklist and effective status (which groups are still missing).
- `POST /api/learning/content-reviews` (platform admin **user** token only;
  a service token gets `403 human_operator_required`): `{clientRequestId,
  contentKind, contentKey, contentVersion, contentDigest, reviewer?: {id?,
  qualification?}, decision: approved | changes_requested, notes (required
  for changes requested), reviewedAt, standardsChecked?}`.
  A stale digest gets `409 review_digest_mismatch` with the current
  version/digest; replaying a `clientRequestId` is idempotent; every
  record is audited (`CONTENT_REVIEW_RECORDED`).
- Reviewer identity (migration `0451_content_reviewer_identity`,
  2026-11-25): the reviewer IS the caller. The caller's account must be bound
  to an active `content_reviewers` entry (`user_id`) holding the
  qualification claimed (`403 reviewer_not_registered`, `reviewer_inactive`,
  `reviewer_qualification_not_held`); a `reviewer.id` naming anyone else is
  `403 reviewer_identity_mismatch`; the name and qualification detail
  recorded are the registry's. One approval per person per digest (`409
  reviewer_already_approved`; unique index
  `learning_content_reviews_one_approval_uq`), and a trigger refuses any row
  whose reviewer is not a registered, active entry holding the claimed
  qualification. Registration (`POST /api/learning/content-reviewers`) needs
  the reviewer's own `userId`; nobody registers or edits their own entry
  (`403 reviewer_self_registration`, plus a CHECK). Rows recorded before 0451
  (entered by an operator, `reviewer_user_id` NULL) are kept and never
  counted.
- Effective status: `reviewed` only when every required group (templates:
  subject teacher + access specialist; rubrics: subject teacher; follow-ups
  and cue set: teacher + family/SPED specialist) has a verified approval on
  the current digest from its own person (one person never covers two
  groups) and no reviewer's latest decision is `changes_requested`.
  Verified = recorded by the reviewer's own account, which is still bound to
  an active registry entry holding the qualification (checked on every
  read, so deactivating a reviewer stops their approvals counting).
  Editing the content changes its digest, so it returns to draft on its own.
- Applied automatically by the same record: the capability matrix, rubric
  evidence qualification (`rubricReviewStatus` on the rubric-review
  response), follow-up `reviewStatus`, and the generic cue policy.
- The educator packet `docs/learning-experience/content-review-packet.md` is
  generated from the registry (`pnpm --filter @aivo/learning-svc
  content-review:packet`; `--check` fails when it is stale), so its digests
  are exactly what the server accepts.
- Proven by `tests/lx-content-reviews.integration.test.ts` (4/4) and
  `tests/content-review-identity.integration.test.ts` (4/4).

### 3.3 Offline capability matrix (declared scope)

| Platform | Status served by the catalog | Evidence |
|---|---|---|
| iOS native | supported (design) — `pending_device_evidence` | none on device |
| Android native | supported (design) — `pending_device_evidence` | none on device |
| Web | **limited**: storage may be evicted, no background download, no guaranteed offline restart — `pending_browser_evidence` | none in browser |

Works offline: choice / tap / sequence items, saved free text and drawings,
prerecorded read-aloud, practice-only local feedback. Not offline:
open-ended generation, live speech scoring, live tutor chat, uncached media
(honest unavailable state + alternative). Assessment evidence stays
`pending_validation` until the existing completion validator accepts it.
Immediate remote revocation/erasure of a disconnected device is impossible;
it applies on next contact, and erasure **reports** unreachable copies
(`offline_device_copies_unconfirmed`).

## 4. Migrations, lifecycle, configuration, flags

| Migration | Tables | Down |
|---|---|---|
| `0325_co_learning_sessions` | co_learning_sessions, co_learning_events, co_learning_followups | drops; **roll back the learning-svc release first** (the answer route fails closed without these tables) |
| `0326_learner_projects_portfolio` | learner_projects, _milestones, _artifacts, _artifact_revisions, _media, _feedback, _suggestions, _rubric_reviews, learner_portfolio_entries, _shares, learner_media_deletion_tasks | drops; drain or export the deletion queue first (only locator for pending object deletes) |
| `0327_classroom_live_sessions` | classroom_co_teachers, instructional_groups, _members, classroom_live_sessions, classroom_session_participants, _commands, classroom_help_requests | drops; end live sessions first |
| `0328_offline_learning_packages` | offline_packages, offline_package_assets, offline_package_grants, offline_reconciliation_ops | drops; devices treat unknown grants as revoked |
| `0329_learner_voice` | learner_voice_goals, learner_reflections, learner_support_card_revisions, learner_voice_shares, learner_voice_review_items | drops |
| `0330_learning_content_reviews` | learning_content_reviews (global, not learner-keyed) | drops; every recorded human review is lost, so export the table first |

All additive, no backfill (no historical authorship, consent or assistance is
invented). Every dropped table is registered in
`drizzle/down/destructive-exports.json`. Verified locally on PostgreSQL 16:
upgrade → rollback(5) → upgrade, `db:check:down` (347 down files),
schema↔migration parity test. Lifecycle: 24 new learner-keyed classes in
`learner-lifecycle-inventory.ts` as `learning-svc/export+erase`, owned in
`LEARNING_DATA` with reviewed export projections (internal locators
excluded); erasure queues media by opaque key and discloses offline copies.

Configuration:

| Env | Service | Purpose |
|---|---|---|
| `AIVO_FEATURE_CO_LEARNING_COACH`, `AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO`, `AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS`, `AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES`, `AIVO_FEATURE_LEARNER_VOICE` | learning-svc / family-svc | default `false` in `@aivo/feature-flags` + backend ConfigMap; `AIVO_KILL_*` derived automatically; off = no new work, existing work readable/revocable/exportable |
| `AIVO_OFFLINE_MANIFEST_SIGNING_KEY` (PKCS#8 Ed25519 PEM), `AIVO_OFFLINE_MANIFEST_KEY_ID`, `AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS` | learning-svc | production without a key → grants fail closed (503) |
| `AIVO_PORTFOLIO_LINK_KEY` (≥32 chars) | learning-svc | production without it → share media links 503 |
| `PROJECT_MEDIA_S3_*` / `PROJECT_MEDIA_LOCAL_DIR`, `CLAMAV_HOST`/`CLAMAV_PORT` | learning-svc | private media store; production without a scanner holds uploads (fail closed) |
| `RECOMMENDATION_SVC_URL` | learning-svc | co-learning human-support signal; unset → honest `support_unavailable` |
| `AIVO_ASSIGNMENT_ROSTER_ENFORCEMENT=audit` | learning-svc | **temporary** escape hatch only; default enforces the teacher roster on assignment create (ignored while classroom live sessions are on) |

## 5. Acceptance matrix A01–A24

Environment for every "integrated" row: this container, Node 22.22,
PostgreSQL 16.15 (native, local), real Fastify apps via `inject`, real JWTs,
synthetic data; commit = branch head at the time of the run (recorded in the
commit that updates this table). Command pattern:
`DATABASE_URL=postgres://…/<db> AIVO_REQUIRE_DB_CERTIFICATION=1 npx tsx --test <file>`.
All suites are registered in `scripts/ci/db-certification-manifest.json`
(the CI DB-certification legs will re-run them on native Postgres).

| ID | Backend evidence (suite → cases) | Status | Remaining requirement |
|---|---|---|---|
| A01 | `lx-a01-connected-journey` (science) 1/1 | integrated (backend) | frontend + device run of the same journey; pilot |
| A02 | `lx-a01-connected-journey` (math, grade 3, AAC/selection) 1/1 | integrated (backend) | frontend + device run |
| A03 | `lx-e1-co-learning` A03 case; `co-learn-route` (tutor-svc 3/3) | integrated | device pairing UX |
| A04 | `lx-e1-co-learning` A04 case (real answer route) + cue unit tests | integrated | screen-reader leak audit of adult cues (frontend) |
| A05 | `lx-e1-co-learning` A05 case | integrated | device |
| A06 | `lx-e2-projects-portfolio` A06 | integrated (tutor-svc does not yet call feedback/suggestion routes) | tutor-svc producer wiring |
| A07 | `lx-e2-projects-portfolio` A07; offline stale-base edit via `writeArtifactRevision` | integrated | two real devices |
| A08 | `lx-e2-projects-portfolio` A08 | integrated | device media rendering |
| A09 | `lx-e2-projects-portfolio` A09 + contract unit tests | integrated | reviewed rubric content |
| A10 | `lx-e3-classroom-live` A10 | integrated | SCIM/admin-console co-teacher sync |
| A11 | `lx-e3-classroom-live` A11 | integrated | classroom device run |
| A12 | `lx-e3-classroom-live` A12 | integrated | — |
| A13 | `lx-e4-offline-packages` A13 | integrated | interrupted download on device |
| A14 | `lx-e4-offline-packages` A14 (+ existing completion route) | integrated | airplane mode + app restart on device |
| A15 | `lx-e4-offline-packages` A15 | integrated | device |
| A16 | `lx-e4-offline-packages` A16 | integrated (server side) | client purge on logout/learner switch (frontend; known gaps in delta ledger) |
| A17 | `lx-e5-learner-voice` A17 | integrated | device + accessibility |
| A18 | `lx-e5-learner-voice` A18 | integrated | IEP `sped_accommodations` not read (iep-svc owner) |
| A19 | `lx-e2` workload case; composer tests; `lx-a01` step 8 | integrated | N4 delivery of the new notification tasks not verified end-to-end |
| A20 | `lx-a20-learning-experience-lifecycle` 3/3 | integrated for the new classes | **hold (pre-existing)**: a realistic learner is not exportable/erasable until the nine `review_required` classes in §5.1 get reviewed dispositions (e.g. a redaction rule for `teacher_lesson_assignments.learner_ids`) |
| A21 | — | **not run** | iPhone / Android phone / iPad / Android tablet / desktop runs (Devin + device lab) |
| A22 | idempotent replay / duplicate submit / interrupted upload cases across suites | partially integrated | app-kill + reconnect on device |
| A23 | flag-off cases in every suite; up → down(5) → up | partially integrated | **not run**: representative class-start concurrency through the N6 shared-capacity owner; budgets need observed baselines |
| A24 | — | **not run** | authorized pilot; no observations exist and none are invented |

### 5.1 Connected journey (A01/A02) and regression

`tests/lx-a01-connected-journey.integration.test.ts` builds the REAL
learning-svc and family-svc apps on one migrated database and runs one
parameterized journey twice — **A01** grade 7 science (spark,
`science.cells.plant-animal`, MS-LS1-2; text + photo of physical work;
guardian helper) and **A02** grade 3 mathematics (nova; AAC/selection goal and
reflection; caregiver helper) — with no subject-specific branches:
roster-checked assignment → authorized goal → teacher prepare + live session →
existing assignment lesson prepare + class join → child-initiated co-learning
(cues adult-only; assisted item guided; fresh item after hand-back
independent; debrief) → project revisions + photo + revision-pinned feedback
→ portfolio share pinned while private edits continue → AAC reflection +
shared support card acknowledged → teacher signals/review → session end
(stale command refused) → one workload path in `learner-day-context/v1`.
Identity (learner, tenant, objective, lesson session, project, revision) and
attribution are asserted at every handoff. Result: 2/2, three consecutive
runs.

Lifecycle finding from the journey: for a **realistic** learner the N5 owner
refuses export/erasure today because these **pre-existing** classes are
populated and still `review_required`: `adaptive_event_outbox`,
`brain_states`, `classroom_enrollments`, `learner_caregivers`,
`learner_plan_assignments`, `learner_profiles`, `learner_teachers`,
`notification_tasks`, `teacher_lesson_assignments`. None of the new E1–E5
classes is a blocker (asserted). The new classes' export/erasure is proven in
isolation by A20.

Full-suite regression on the integrated tree (before the review fixes, fresh
databases): learning-svc **756/756**, family-svc **635 pass / 0 fail / 8
skipped** (pre-existing skips), tutor-svc **1103/1103**. After the review
fixes (fresh databases, final code `9931ce0b2`): learning-svc full suite
**760/760**; targeted re-runs E1 9/9, E1 cues 7/7, E2 11/11, E3 6/6, E4 6/6,
E4×E2 provenance 1/1, A01/A02 2/2, A20 3/3, F1 with the mastery model on 5/5,
E5 7/7, tutor-svc co-learn 3/3, schema↔migration parity 1/1, contracts 15/15.
With the content-review mechanism (`8703868df`, migration 0330, fresh
database): learning-svc full suite **764/764**; content reviews 4/4, E1 9/9,
E2 11/11, E4 6/6, E4×E2 provenance 1/1, A01/A02 2/2 (content reviews run
first, as in CI), schema↔migration parity 1/1, `db:check:down` (348 down
files), 0330 down → up verified, packages/db 168 pass / 30 skipped.
Known pre-existing failures outside this change: 2 `apps/web` composer cases
(`composes resume + review…`, `REGRESSION: the plan total…`) fail
identically on the integration base without these edits.

### 5.2 Adversarial review (independent reviewer agent) — all fixed

| # | Finding | Severity | Fix | Regression |
|---|---|---|---|---|
| 1 | Help reported with `hand_back` / `take_break` / `resume_coaching` / `request_human_support` (e.g. `showed_answer`) was stored with `itemEffect: none` (operator precedence) → the exposed item counted independent | high (false mastery) | help is always evaluated | `lx-e1` review-regressions case (would fail on the old code) |
| 2 | `/coach` served the answer key without recording anything; after a break / hand-back the same item counted independent, and answer keys kept flowing for "fresh" items | high (false mastery) | serving answer-bearing content while `active` records the item `unconfirmed` (`cues_viewed` event, idempotent per item); answer-bearing fields withheld outside `active` (`answerBearingWithheld`) | same case |
| 3 | Offline reconcile forwarded client-declared `contributions` (incl. `byUserId`), letting a device relabel an accepted AI block as learner-authored | medium (false mastery) | provenance never taken from the device; one shared `declaredAdultContribution` rule for online + offline | `lx-e4-offline-artifact-provenance` (real E2 writer) |
| 4 | A learner ending co-learning received the adult debrief | medium (adult-only exposure) | learners get the learner view on end/replay | `lx-e1` review-regressions case |
| 5 | A learner's break cleared a teacher stop; an access issue overwrote break/stop; resolving one of two access issues lifted the hold | medium (state) | three independent owners (`learner_break`, `teacher_stopped`, hold derived from open access issues) materialized into `personal_state` | `lx-e3` A11 case |

## 6. Screenshots, recordings, accessibility

None — backend-only change. Owned by the frontend (Devin) and the device lab.

## 7. Operations

**Metrics** (existing `/metrics`): `learning_experience_events_total{feature,event}`
(one per committed product transition — the outbox insert is idempotent, so
retries never double-count) and
`learning_experience_route_seconds{feature,route}` (pairing, lesson launch,
artifact save, teacher command, reconcile). Product events also flow through
the learning outbox to `jetstream:learning_experience.<feature>` without
learner identity.

**Outcome measurement definitions** (master prompt §7, §11) — numerators are
the product events above; denominators: co-learning = live lesson sessions
where a request/offer was created; projects = active projects; classroom =
live sessions; offline = issued grants; learner voice = learners with ≥1
share. Freshness: events are delivered by the existing outbox drain (60 s
cadence). Missing data is reported as missing (no imputation). Baselines,
targets, observation windows and the responsible reviewer must be declared by
the evaluation owner **before** any pilot observation — none are set here and
none are invented.

**Budgets** for pairing, lesson launch, artifact save, command propagation,
download storage and reconciliation: the series exist; thresholds must come
from observed baselines and approved SLOs (not fabricated).

**Runbook — rollback** (per feature, compatible order): (1) set the feature's
flag to `false` (or its `AIVO_KILL_*`); (2) let live co-learning / classroom
sessions end; drain `learner_media_deletion_tasks`; (3) roll back the
learning-svc / family-svc release; (4) only then run the down migration
(`migration-preflight.sh --action rollback`, which exports destructive rows
first). Rollback never deletes stored media bytes, retrieves delivered
copies, or rescores history.

**Support guidance**: co-learning `support_unavailable` means F5 was
unreachable — no case exists; offline `saved_not_scored` means the work is
kept but cannot count (recalled/expired/revoked); a learner-voice conflict is
an `accommodation_change_requests` row or a notification task the adult
decides — the support never changes silently.

## 8. Pilot findings and holds

No pilot was run; no participant observation exists. Holds that block a
"verified ready" status:

1. Device/browser evidence (A21) and production-like native builds — none.
2. Qualified content review of every `draft_pending_review` asset. The recording mechanism is built; the signed reviews are not. Packet: `content-review-packet.md`.
3. Pre-existing lifecycle hold: nine populated `review_required` classes (§5.1) block export/erasure of a realistic learner. Legal decision requested: `legal-decision-sheet-data-deletion.md`.
4. Capacity qualification at class start (A23) via the N6 owner.
5. Tutor-svc producers for project feedback/suggestions; forwarding of
   qualified artifact evidence (`pending_canonical_intake`) to mastery-svc.
6. IEP accommodations (`sped_accommodations`) not consulted by E5 conflict
   detection; co-teacher sync from SCIM / admin console; co-teachers get 404
   on the existing teacher-target-preview route.
7. The dependency PRs #244/#249/#250/#251 must merge first.

## 9. Final status

| Experience | Status |
|---|---|
| E1 co-learning | **implemented, integrated (backend)** — awaiting frontend, device evidence, content review, pilot |
| E2 projects/portfolio | **implemented, integrated (backend)** — awaiting frontend, device evidence, reviewed rubrics, tutor producers, pilot |
| E3 teacher prepare/teach/review | **implemented, integrated (backend)** — awaiting frontend, classroom device run, capacity qualification, co-teacher sync, pilot |
| E4 download for later | **implemented, integrated (backend)** — awaiting native client, device evidence (airplane mode/restart), pilot |
| E5 my learning, my voice | **implemented, integrated (backend)** — awaiting frontend, accessibility/device evidence, IEP accommodation source, pilot |
| Combined journey | **implemented, integrated (backend)**; incomplete as a product until the frontend and device/pilot holds above clear |

None of the five is "verified ready" for any scope: that requires the device,
content-review and pilot evidence listed in §8.

## Defects fixed in existing owners by this change

1. tutor-svc co-learn route trusted a body `parentId` and broke agent lessons.
2. learning-svc assignment create accepted arbitrary `learnerIds`; PATCH could race.
3. F1: the stage-plan completion route forwarded the observation batch for
   quarantined content when the mastery model was enabled (reproduced: the
   F1 lifecycle test fails with `AIVO_MASTERY_MODEL_ENABLED=true` before, passes after).
