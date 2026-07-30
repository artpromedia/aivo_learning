# ADR 0012 — Canonical Brain Clone ownership and the retirement of the duplicate web-local path

- Status: proposed
- Date: 2026-07-27
- Owners: assessment platform, brain platform
- Context: production-readiness deep sweep at `57a8e6a7703c8bc7573d17314d8bef5d402339ea`
- Related: ADR 0009 (evidence ledger and profile synthesis), ADR 0011 (main-brain closed loop)

## Status note

This ADR is **proposed, not accepted**. It records the ownership decision and the
migration plan the sweep concluded is necessary. The sweep implemented the
integrity fixes that stop the current topology lying (see
`docs/production-readiness/deep-sweep-gap-ledger.md`), but the consolidation
described in §4 is not implemented and must be reviewed by both service owners
before it is.

## Context

There are **two independent Brain Clone implementations**, each with its own
store, its own lifecycle, and its own idea of what "approved" means.

**1. The web-local path** (`apps/web/src/server/services/brain/*`, table
`brain_states` in the web BFF's own database):

- `cloneEvents.buildCloneIfReady` builds a clone, born `pending_parent_review`,
  gated on an active COPPA consent and the absence of an existing row.
- `clone.approveBrainClone` flips it to `approved` — the human teach gate.
- `readiness.getBrainCloneReadiness` reports pre-build readiness.

**2. `brain-svc`** (`services/brain-svc`, table `brain_states` in the shared
services database):

- `POST /api/brain/clone` builds a clone, gated on
  `assessment_attempts.type = 'discovery_adventure'` — a prerequisite from a
  retired assessment flow.
- `GET /api/brain/{learner_id}` returns `ORDER BY version DESC LIMIT 1` with **no
  `approval_status` predicate**, so it serves the latest revision, not the
  approved one.

These never meet. The web BFF has no connection to the shared services database,
and `apps/web/src/lib/services/registry.ts` did not expose a `brain` key at all —
so the BFF could not reach `brain-svc` even though `BRAIN_SVC_URL` has been
present in `aivo-svc-urls` all along. Web onboarding has therefore **never**
called `brain-svc`.

Meanwhile `learning-svc` gates lesson-session starts on a **shared-DB**
`brain_states` row existing, and gates learning-path init on
`canTeach(approval_status)`. The only production creator of a shared row is
`brain-svc POST /api/brain/clone`, which nothing calls. In the microservices
topology, learner sessions could therefore never start.

The compensation for this was
`apps/web/src/server/services/brain/approvalSync.ts`: at the moment a parent
approves in the web UI, it makes a **best-effort** `POST` through `family-svc`
to upsert a row into the shared DB. Its own header states the problem plainly —
web onboarding never calls `brain-svc`, so a sibling service fabricates the
canonical row to open the teach gate. Failures are logged and swallowed.

Net effect: the authoritative answer to "may this learner be taught, and from
which revision?" depended on which store you asked, and one of the two was
populated by a best-effort side-channel that `family-svc` — a service that owns
role relationships, not learning models — performed on its behalf.

## Decision

### 1. `brain-svc` is the canonical owner

`brain-svc` owns durable Brain Clone jobs, generated clone revisions, validation,
review state, the **active approved revision**, change history, and job events.
This matches the ownership already documented for the other domains
(`assessment-svc` owns evidence and profile revisions; `learning-svc`/`tutor-svc`
consume) and keeps the learning model with the service built for it.

### 2. `family-svc` must not create Brain Clones

`family-svc` owns role relationships and authorized family/care-team
projections. Its `brain-approval` upsert exists only because the web could not
reach `brain-svc`; it is a workaround, not an ownership claim, and it is retired
by §4.

### 3. The web BFF is presentation and orchestration only

Web and mobile call authenticated APIs. They hold no competing production write
model for clone state.

### 4. Source-of-truth matrix

| Domain | Canonical owner | Store | Retired duplicate |
| --- | --- | --- | --- |
| Evidence ledger, adaptive session, item selection/scoring | `assessment-svc` | shared services DB | client-authoritative `/api/assessments/adaptive-baseline/*` (already 410 Gone) |
| Finalized baseline, profile revisions, provenance, sufficiency | `assessment-svc` | `learner_adaptive_profiles` | — |
| Brain Clone jobs, revisions, validation, review, active approved revision | `brain-svc` | shared services DB `brain_states` + revisions | web-local `brain_states`; `family-svc` brain-approval upsert |
| Role relationships, care-team projections | `family-svc` | shared services DB | — |
| Instruction (plans, sessions, lessons, homework) | `learning-svc` / `tutor-svc` | shared services DB | — |
| Baseline item bank | `packages/item-bank` → `assessment_bank_*` | shared services DB | `web_baseline_bank` + its CronJob (**retired in this branch**) |

### 5. Retired duplicate paths

- **`web_baseline_bank` and `infra/k8s/baseline-bank-cron.yaml` — retired now.**
  The CronJob mounted a script (`scripts/generate-baseline-bank-db.mjs`) that has
  never existed on `main`, pinned the mutable tag `assessment-svc:latest`, and
  filled a table no code reads. Had it run it would have UPSERTed raw LLM output
  into a serving table with no human content review, answer-key validation,
  safety/accessibility check or version freeze. The manifest is deleted and the
  table is marked RETIRED in `packages/db/src/schema/web-standards.ts`. The table
  itself is kept (empty, unread) so the migration journal stays linear; a later
  migration may drop it once confirmed empty in every environment.

## Migration plan (not yet implemented)

Consolidation is data-bearing and must not be done in one step.

1. **Reachability (done in this branch).** Register `brain` in
   `apps/web/src/lib/services/registry.ts` so the BFF can reach `brain-svc` at
   all. This is a prerequisite for every step below and is inert on its own.
2. **Fix the `brain-svc` contract.** Replace the `discovery_adventure`
   prerequisite with the adaptive-baseline/profile tables. Add an explicit
   approved-revision selector (`?approved=true` or `GET /{learner_id}/approved`)
   filtering `approval_status IN ('approved','amended')`, returning `version` and
   `learning_profile_revision_id` as documented top-level fields so consumers can
   pin rather than scrape. Without this, no consumer can request the approved
   revision even if it wants to.
3. **Dual-write behind a flag.** Web onboarding calls `brain-svc` for build and
   approve while continuing to write the web-local row. Reconcile the two stores
   on a schedule and alert on drift. This is the step that proves the canonical
   path works before anything depends on it.
4. **Backfill.** Migrate web-local `brain_states` rows into `brain-svc` with a
   forward migration and a tested rollback, preserving version history and
   approval provenance. Learners approved through the web-local path must not
   lose their approved revision.
5. **Cut reads over.** Web readiness/state/approval read from `brain-svc`. The
   web-local table becomes read-only.
6. **Retire the workaround.** Delete `approvalSync.ts` and the `family-svc`
   `brain-approval` route once no learner depends on them.
7. **Pin consumers.** Add `profileRevisionId`/`brainRevisionId` columns to
   `tutor_sessions`, `lesson_sessions`, `homework_*` and `learning_paths`, and
   stamp them at every insert site so instruction records the exact approved
   revision it adapted from (gap-ledger `AIVO-P1-11`).

Steps 2–7 are **not** implemented in this branch.

## Consequences

- One answer to "may this learner be taught, and from which revision?".
- Approval becomes provable: it can only reference a completed, validated
  revision that `brain-svc` generated.
- Cost: a real data migration, a dual-write window, and reconciliation tooling.
  Until step 4 completes, both stores exist and drift is possible — which is why
  step 3 requires drift alerting rather than trusting best-effort propagation.
- Until this lands, the integrity fixes in this branch keep the current topology
  *honest* (approval refuses to fabricate a clone; readiness reports the evidence
  stores) but do not make it *canonical*.
