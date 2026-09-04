# Curriculum Sync + Holiday Learning — target architecture (as shipped)

This is the architecture the syllabus-sync program shipped. The legacy
curriculum upload APIs carry `Link` headers pointing here; if you landed
from one of those headers, see §6 for the migration path.

## 1. One decision plane

Every instructional runtime resolves WHICH content teaches through the
same chain; adaptation decides HOW, never WHICH.

```
publish (teacher/district)                     LMS sync (Classroom Sync)
        │                                             │ human review
        ▼                                             ▼
curriculum_sources → curriculum_versions → curriculum_assignments
        │ (PUBLISHED, immutable; supersede = new version)
        ▼
brain-svc curriculum resolver  (curriculum-resolver/2)
  tenant-bound · scope-membership-verified · source-eligibility policy
  (revoked/disputed never teach; verified required for wide scopes) ·
  effective windows in the calendar timezone · typed store errors with
  resolutionState/retryable/resolutionHash — never a silent []
        │
        ▼
learning-svc services/instructional-target.ts   ← THE shared plane
  fetchCurriculumContext + external instructional focus (approved/edited,
  never supplemental-as-replacement) + holiday item pin → one
  ResolvedTargetBundle {canonicalForPlanner, provenance, whyLesson inputs}
        │                       │
        ▼                       ▼
routes/sessions.ts        routes/lesson-shell.ts  (primary shell)
        │                       │
        ▼                       ▼
packages/pedagogy resolveCurriculumTarget — PRESERVES the canonical
target (canonicalGrade); internal graphs map/enrich, never replace
        │
        ▼
adaptive planner (two-axis: target grade never lowered; delivery level
adapts) → composition → lesson_sessions row with the full provenance pins
```

Contracts live in `@aivo/aivo-intelligence-contracts` (V1.4.0):
`ResolvedInstructionalTarget`, `WhyLessonDescriptor` (goalUnchanged is
literally `true` — a false claim is unrepresentable), `HolidayPlan`
lifecycle, all zod-validated with golden fixtures.

## 2. Publication

`publishCurriculumVersion` / `endCurriculumAssignments`
(`packages/db/src/curriculum-publication.ts`): ONE transaction, sorted
advisory locks per (tenant, scope, subject), idempotency-key replay,
lifecycle + separation-of-duty + standards gates, same-authority
supersede, **inclusive disjoint date windows** (a superseded assignment
ends the school day BEFORE the successor starts — no overlap, no gap),
outbox events + hash-chained audit inside the transaction. Teacher
(family-svc) and district (identity-svc) routes are thin wrappers.

## 3. Publication → pacing (durable events)

Outbox topics: `curriculum.assignment.published|scheduled|superseded|
ended` (audience `brain-svc`, target
`/api/brain/pacing/internal/curriculum-event`). The idempotent worker
(`curriculum_event_worker.py`, exactly-once via
`pacing_curriculum_event_log`) fans the scope out to concrete learners
(tenant-guarded), re-pins active pacing plans to the new
assignment/version and flags `rebase_required`; superseded/ended act only
on plans pinned to that assignment (order-independent); replays return
the recorded outcome. Malformed payloads 4xx → producer dead-letters;
store failures 5xx → retry with backoff. Pacing reads expose the
`curriculumSync` block — divergence is visible, never silent. Lesson
targets are unaffected by pacing staleness: they re-resolve live per
session. Resolving the flag stays an explicit human action — and that
action now exists: `POST /api/brain/pacing/{learner}/pacing/rebase`
preserves elapsed weeks byte-identical, re-lays the remaining unit-weeks
from the plan's own stored scope onto the CURRENT hierarchy calendar (no
AI call — worker-safe determinism), re-pins to the governing assignment
under the same eligibility rules as generation (or explicitly unpins),
atomically, audited (`PACING_PLAN_REBASED`). An in-sync plan is an
idempotent no-op; new plans pin the governing assignment at generation
time.

## 4. Hierarchical calendars

`school_calendars` scopes: DISTRICT | SCHOOL | CLASSROOM | LEARNER,
precedence LEARNER > CLASSROOM > SCHOOL > DISTRICT (most specific wins
outright — a family's calendar always shields them). Existing rows
migrated losslessly to LEARNER scope (0241, reversible). Scope calendars
publish via `PUT /api/brain/pacing/calendars/{scope}/{id}` (admin/service
only, audited) and flag governed plans `rebase_required` in the same
transaction, shielding learners holding a more specific calendar.
Timezone for all school-date decisions resolves through the hierarchy.
ICS/CSV import is implemented on the SAME publish plane:
`POST /api/brain/pacing/calendars/{scope}/{id}/import` parses the
district's ICS (RFC 5545 subset — folded lines, DATE/DATE-TIME,
exclusive all-day DTEND normalized) or header-driven CSV,
lossless-by-inventory (every event becomes a term, a break, or a skipped
row with its reason — a board meeting never becomes an instructional
pause), previews without writing, and commits through
`_publish_scope_calendar` so shielding/flagging/audit are identical to
manual entry; the Readiness Center hosts the admin import card.
Provider push-sync from LMS calendars remains out of scope and
unclaimed.

## 5. Holiday learning

family-svc owns the domain (`holiday_learning_*`, one live plan per
(learner, break) via partial unique index). brain-svc recommends
deterministically (`holiday-planner/1`: age caps 20/30/40/50 min by
K-3/4-5/6-8/9-12, rest/offline days preserved, prerequisite-first,
summer bridge opt-in only). Nothing activates without explicit parent
approval; replan is a NEW plan version preserving completed items
byte-identical. Learner launches go through the canonical Lesson Shell
(`prepare` with `holidayPlanItemId` — the server validates the plan is
ACTIVE, pins the item objective as the canonical target, marks start
idempotently) and completion durably marks the item BEFORE the
celebration renders.

## 6. Legacy cutover (you followed a deprecation Link header?)

The `curriculum_uploads` / legacy syllabus write APIs are deprecated
(Sunset: 2026-06-30). Replace them with the canonical teacher workspace
flow: `POST /api/teacher/curriculum/documents` (intake) → async parse →
NEEDS_REVIEW review/edit → validate standards →
`POST /api/teacher/curriculum/versions/:id/publish`. Existing legacy rows
migrate via `packages/db/scripts/curriculum-legacy-reconcile.mjs`
(`--report` then `--migrate`); migrated content is labeled
`legacy_supplemental` and can never make a published/connected claim.
The sunset has been executed: the write APIs answer a terminal 410
`legacy_curriculum_uploads_sunset` by default, and the tutor/resolver
legacy fallback tier is OFF unless a tenant still inside its
reconciliation window opts back in explicitly with
`AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK=on`. The
`curriculum-target:no-bypass` release gate fails any NEW production call
site that touches the legacy store.

## 7. Truthful UI

The shared state vocabulary (`apps/web/src/components/curriculum-truth/`,
30 codes mapping 1:1 to the state matrix) backs every surface: learner
WhyLesson panel/chip (server-assembled descriptor, Pre-Symbolic hidden,
degraded = honest card and NO goal claim), parent hub + holiday surfaces,
teacher will-teach preview (resolved through the same resolver as
lessons), district Readiness Center (12 server-computed checks, including
the program-flag activation state, plus the ICS/CSV calendar import card
whose preview lists every skipped event with its reason).
"Connected" claims derive only from resolver source vocabulary — never
from school affiliation, color, or client guesses. Feature flags gate
server-side (409 `feature_disabled` / calm absence), so kill switches
(`AIVO_KILL_*`) work for every client at once.
