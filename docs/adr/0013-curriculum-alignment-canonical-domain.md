# ADR 0013 — GEN-ED Curriculum Alignment: canonical domain & service ownership

**Status:** Accepted · 2026-07-29
**Relates to:** `docs/curriculum-mode-e2e-audit.md` (CM-01…CM-22), design handoff
`design_handoff_curriculum_alignment/` (invariants 1–10), migration `0180`.

## Context

AIVO must assess and teach what a learner's school actually teaches — and be
honest when only standards or a grade-level fallback are available. Before
this change the repo had the *server-side spine* (canonical
`learners.schooling_mode`, the shared brain-svc resolver, delivery modes,
13-field lesson provenance) but **no curriculum content domain**:

* Three disagreeing upload stores, none with a publish lifecycle:
  `syllabus_uploads` (teacher file blob + keyword tutor-match, display-only),
  `curriculum_uploads` (learner-scoped weekly focus, consumed at lesson time),
  `term_syllabi` (+units) (whole-term scope & sequence — fully dormant: no
  writer, no reader, no UI).
* The resolver's school/district tiers were claimed from mere
  `learners.school_id` / `district_id` **presence** — violating design
  invariant 1 ("no connected claim without an active published assignment
  row") — and the teacher tier ignored subject, dates, publication state and
  relationship status.
* No affiliation confirmation: location resolution (ZIP→NCES district) was
  silently treated as a school connection; `parent_confirmed_at` did not
  exist anywhere.
* No `curriculum_requests`, no `curriculum_assignments`, no version/review/
  publication model, no source registry, no affiliation history.

## Decision 1 — one durable curriculum domain in `@aivo/db` (migration 0180)

`curriculum_sources → curriculum_documents → curriculum_parse_jobs →
curriculum_versions → curriculum_version_units → curriculum_unit_objectives →
curriculum_objective_standards → curriculum_assignments`, plus
`curriculum_requests` and `learner_affiliation_history`, plus learner
affiliation-confirmation columns (`affiliation_status`, `parent_confirmed_at`,
`affiliation_confirmed_by`, `confirmation_source`, `affiliation_evidence`,
`external_school`, `classroom_hint`).

Domain rules (enforced in the owning services, pinned by tests):

1. AI parsing creates **DRAFT** versions only; publication requires an
   authorized human (`NEEDS_REVIEW → APPROVED → PUBLISHED`).
2. PUBLISHED versions are **immutable**; corrections create a new version
   with `supersedes_version_id` lineage. Historical lesson/assessment
   provenance keeps pointing at superseded rows forever.
3. Assignments are **effective-dated** bindings of a PUBLISHED (or
   date-entered SCHEDULED) version to a DISTRICT / SCHOOL / CLASSROOM /
   LEARNER scope. One table serves all four tiers so precedence, rollover
   and rollback stay uniform.
4. A "connected" claim in any UI requires an ACTIVE published assignment row
   covering (scope, subject, date) — never id-presence, never a parsed
   draft, never a ZIP resolution.
5. Standards attached to objectives carry a per-code validation verdict from
   curriculum-svc; an `invalid` code blocks publication (no silent
   "validated" claims).

## Decision 2 — service ownership (adapted from the target boundaries)

The task brief assigns the lifecycle to curriculum-svc. We adapt: in this
architecture curriculum-svc is a **global, tenant-blind, read-mostly
catalogue** (snapshot persistence by default, a *separate* optional
`CURRICULUM_DATABASE_URL`, no main-DB access, no tenant scoping, admin roles
mismatched to real JWTs). Every capability the lifecycle needs — tenant
scoping, relationship checks, invitation rails, durable email, hash-chained
audit, seat enforcement — already lives in the TS services on the main DB.
Splitting a Python service into a second main-DB writer would duplicate all
of that for no gain. Therefore:

| Concern | Owner | Rationale |
|---|---|---|
| Global standards catalogue, jurisdiction resolve, **standards validation** | **curriculum-svc** (unchanged) | Existing authority; `/api/curriculum/validate` is the only source of "valid code" verdicts. |
| Learner location, schooling mode, **affiliation candidates + confirmation**, school changes, directory search | **identity-svc** | Owns learners + NCES tables + district hooks/RBAC/audit. |
| Parent↔teacher relationship + **curriculum_requests** lifecycle, notifications, seat checks | **family-svc** | Canonical invitation rails (`learner_teachers`, token hygiene, email outbox, 402/409/422 denial envelope). |
| **Teacher curriculum pipeline** (documents → parse jobs → draft edit → validate → publish → learner/classroom assignment) | **family-svc** | Teacher-facing rails + ACCEPTED-relationship gate live here; writes the shared domain tables. |
| **District/school library administration** (sources, review queue, publish, school/district assignments, coverage) | **identity-svc** `/api/district/*` | Existing district RBAC hook (`req.tenantId`), permission checks, dual audit. |
| Parsing assistance (term scope & sequence, confidence, warnings) | **ai-svc** (extended) | Never publication authority; never invents official standards. |
| **One deterministic runtime resolver** (precedence, pacing, degradation, provenance contract) | **brain-svc** | Reads the domain tables directly (same DB) like it already reads learners/pacing. |
| Runtime consumption (baseline, lessons, tutor, homework, recommendations) | assessment/learning/tutor/recommendation-svc | Consume the shared context; persist exact version/unit/objective ids; never re-derive precedence. |

Platform-admin ops feeds ride admin-svc's existing BFF pattern.

## Decision 3 — resolver truth conditions (implemented)

School-bound precedence stays teacher → school → district → jurisdiction →
grade fallback (home-bound unchanged), but tier availability is now:

* **teacher tier**: LEARNER/CLASSROOM-scope assignment, subject-matched
  (canonical subject seam "Mathematics"→"math"), date-in-window, PUBLISHED
  version, and — for classroom-teacher authorities — an **ACCEPTED**
  `learner_teachers` relationship at resolution time (revocation stops
  resolution on the next call, history untouched). Legacy `curriculum_uploads`
  weekly focus remains a *subject+date-filtered* compatibility fallback
  (`sourceStatus: "legacy_active_upload"`) until cutover (see rollout).
* **school/district tiers**: SCHOOL/DISTRICT-scope assignment rows only.
* **SCHEDULED** versions/assignments activate exactly at `effective_from`
  (academic-year rollover requires no writes); expired windows stop
  resolving (STALE surfaces in the hub).

The context response now carries `curriculumVersionId`, `activeUnitId`,
`objectiveDetails[{id,text,requirement,standardCodes}]`, `sourceStatus`,
`sourceAuthority`, `affiliation{districtId,districtName,schoolId,confirmed}`,
`course`, `fallbackUsed`; provenance additionally pins `assignmentId`,
`curriculumVersionId`, `unitId`, `objectiveIds`.

**Caching:** none, deliberately. Resolution is a handful of indexed queries
per lesson start; an output cache would trade correctness (stale "connected"
claims after revocation/supersede) for micro-latency. If volume ever demands
one, invalidation must key on (publish, assign, revoke, school change,
effective-date transition) — until then "no cache" is the only trivially
safe policy.

## Decision 4 — legacy convergence & rollout (the three stores)

* `syllabus_uploads` → **source-document record**. New uploads create
  `curriculum_sources` (authority `classroom_teacher`) +
  `curriculum_documents` (sha256, malware/extract/parse states). Backfill
  (migration 0181) copies existing rows into documents with
  `provenance.legacySyllabusUploadId`; the legacy table stays during
  rollout (read-adapter), is never dropped by this change.
* `term_syllabi` (+units) → **draft curriculum versions**. Backfill creates
  DRAFT versions/units/objectives with `provenance.legacyTermSyllabusId`.
  Nothing auto-publishes: legacy rows were never reviewed, so they surface
  in the teacher's "Needs review" queue instead of silently teaching.
* `curriculum_uploads` weekly focus → **short-term teacher override**,
  demoted from curriculum authority. The resolver prefers assignments; the
  legacy read stays subject/date-filtered until cutover.

Rollout / rollback:

1. 0180 is additive DDL (idempotent `IF NOT EXISTS`); down migration drops
   only the new tables/columns — pre-0180 behavior fully restored.
2. 0181 backfills are insert-only with provenance markers and re-runnable
   (`ON CONFLICT` / existence guards); no legacy row is mutated or dropped.
3. Dual-read (assignments-first, legacy-fallback) is instrumented: the
   resolver stamps `sourceStatus` so `legacy_active_upload` vs `published`
   rates are directly observable; cutover = removing the legacy branch once
   the legacy rate is ~0, in a dedicated follow-up change, not silently.
4. Rollback path: revert resolver commit (tiers return to pre-alignment
   behavior), then `db:migrate:down` for 0181/0180 if the tables must go;
   published data loss is confined to the new domain.

## Consequences

* "Connected to {district} curriculum" becomes provable from rows, and the
  10-state parent hub truth model maps 1:1 onto domain states.
* Teacher revocation, supersede, scheduling and school changes are all
  resolution-time effects — no history rewriting anywhere.
* curriculum-svc stays the single standards authority; nothing else may mint
  "valid" codes, and catalogue outage degrades visibly (codes dropped with
  reason) exactly as before.
* The seat/invitation/email/audit rails are reused, not re-implemented.
