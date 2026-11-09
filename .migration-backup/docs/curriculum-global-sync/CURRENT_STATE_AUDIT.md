# Global Curriculum Authority Synchronization — Current-State Audit

- **Audited base:** `39a0a5ba0ddac93b5ae9182c9fdfa19bc053c01e` (origin/main)
- **Audit date:** 2026-08-11
- **Method:** ten parallel read-only subsystem audits (object storage,
  scheduling/locks, audit/events, existing-sync search, DB migrations,
  identity platform APIs, family parse pipeline, runtime consumption,
  security/networking, CI conventions) plus direct reads of every file the
  task brief names. This document records what was REAL at the base SHA;
  the companion `GAP_LEDGER.md` records what was verified missing.

## 1. Verdict of the existing-sync search

**No curriculum source-synchronization engine existed anywhere in the
repository.** Grep sweeps for sync/refresh/fetch/connector/ingest/crawler
across `services/*/src` and `packages/*/src` found: integration-svc's
OneRoster/SIS **people rostering** (not curriculum), identity-svc's
`curriculum-lookup.ts` (one internal fetch to curriculum-svc, never
external authorities), and the deterministic **manual** CCSS vendoring
path (below). Nothing scheduled, fetched, or diffed external curriculum
authorities.

## 2. Curriculum entities that already exist (do not reimplement)

Two curriculum systems coexist by design:

**A. The global catalogue (curriculum-svc, tenant-blind, snapshot-served).**
- `services/curriculum-svc` — read-only FastAPI over a deterministically
  compiled snapshot; `build_snapshot.py --check` gates drift in CI;
  `curriculumVersion` pin `cv-<hex16>` (GL-A4-1); jurisdiction registry in
  `frameworks.py` (19 countries; framework + grade_band_scheme codes);
  grade-band resolution against `@aivo/scoring`'s authored scheme table
  (GL-A4-3, fail-closed compiler).
- CCSS ingestion is **manual vendoring**: officials sets fetched once from
  the Common Standards Project API into
  `packages/content-pack/data/sources/ccss/*.json` (CC BY 3.0 US, license
  recorded per file), transformed deterministically by
  `scripts/import_ccss.py` (never invents standards, ADR 0041), refreshed
  by hand ("re-fetch, re-run, review the diff, commit" —
  `data/sources/README.md`).

**B. The canonical curriculum-alignment domain (main DB, ADR 0013,
migration 0180).**
`curriculum_sources → curriculum_documents → curriculum_parse_jobs →
curriculum_versions → curriculum_version_units → curriculum_unit_objectives
→ curriculum_objective_standards → curriculum_assignments` in
`packages/db/src/schema/curriculum-alignment.ts`. Truth rules already
enforced: AI parsing creates drafts that land `NEEDS_REVIEW`; PUBLISHED
versions are immutable with `supersedes_version_id` lineage; assignments
are effective-dated bindings at DISTRICT/SCHOOL/CLASSROOM/LEARNER scope; a
"connected" claim requires an ACTIVE published assignment row.
`curriculum_parse_jobs` specifically represents **uploaded-document
parsing** (teacher/district uploads via family-svc) — the task brief's
instruction not to overload it matches how the code actually uses it.

## 3. Who owns source verification

`curriculum_sources.verification_status` (`unverified|verified|disputed|
revoked`) is a **dated human decision**: identity-svc
`routes/platform-curriculum-sources.ts` (PLATFORM_ADMIN-gated
`PATCH /api/platform/curriculum-sources/:id/verification`) stamps
`verified_at`/`verified_by` from the authenticated operator; dispute and
revoke require a written note; revoking a source with live assignments is
refused (409) unless the operator ends them in the same decision. There is
no code path that flips verification without an actor. Licensing metadata
is maintained on the same surface, field-validated.

## 4. How published versions become active assignments

identity-svc `routes/district-curriculum-library.ts`: review queue
(`NEEDS_REVIEW → APPROVED/REJECTED`), a two-person publish gate (the
approver may not silently self-publish), a standards gate (invalid codes
block; pending codes need an explicit acknowledgement), publication
creates effective-dated `curriculum_assignments` rows and supersedes prior
live assignments for the same (scope, subject); end/rollback end-dates
assignments with `ended_by`/`ended_reason`. family-svc's teacher workspace
mirrors the same rules at classroom/learner scope and emits a durable
`CURRICULUM_VERSION_PUBLISHED` audit event through `appendAudit` into
`audit_events`.

## 5. How brain-svc and learning-svc consume curriculum

`services/brain-svc/src/brain_svc/services/curriculum_resolver.py` is the
ONE runtime decider. Assignment tiers resolve ONLY through
`curriculum_assignments JOIN curriculum_versions` with the truth condition
`assignment.status IN ('active','scheduled') × version.status IN
('PUBLISHED','SCHEDULED') × canonical subject × effective window` (plus
the ACCEPTED learner_teachers guard on the teacher tier). Deliberately
**no cache** (ADR 0013 Decision 3) — publication/revocation are visible on
the next resolution, so "reload the read model" is inherently safe.
learning-svc/tutor-svc/homework-svc stamp `curriculum_version_id`,
`curriculum_unit_id`, `curriculum_objective_ids` (+ provenance jsonb) on
`lesson_sessions`/`tutor_sessions`/`homework_sessions`/`assessment_attempts`
(migrations 0132/0182) — the exact-version pins the E2E must preserve.

## 6. Object storage

No shared storage package exists; each service embeds a small
`@aws-sdk/client-s3` module (MinIO-compatible, `forcePathStyle`). The
direct precedent is family-svc `lib/curriculum-storage.ts`
(SYLLABUS_S3_* env family, `curriculum/` prefix, sha256 integrity, clamd
malware scan contract, **no public URLs ever**); identity-svc already
reads the same env contract cross-service by convention
(district-curriculum-library.ts). reports-svc `report-artifact-store.ts`
is the most complete artifact-store template (SSE, ChecksumSHA256,
fail-closed prod config).

## 7. Scheduling and advisory locks

`@aivo/scheduling` is the fleet-safe trio every TS service wires:
`startSafeCron` (every replica ticks, advisory-lock leader election,
ledger `daily_job_runs`/`periodic_job_runs`, `triggerOnce()` for admin
run-now) + `createDrizzleAdvisoryLock` (FNV-1a job-name hash →
`pg_try_advisory_lock`) + `createDrizzleLedger`. `JOB_REGISTRY` names the
watchdog-monitored jobs. identity-svc already runs
`identity.session-housekeeping` through exactly this path. Claim-by-update
job patterns exist in family-svc (`runOneParseJob`), integration-svc
(stale-job heartbeat recovery), and brain-svc (clone worker with
optimistic claim, retries, dead-letter).

## 8. Audit & events

- Hash-chained audit: `appendAudit(db, table, tableRef, row)` from
  `@aivo/db` (per-table `pg_advisory_xact_lock` chain); identity-svc dual
  logs mutations to `district_activity_log` + `admin_audit_log`; platform
  routes use `admin_audit_log` with action prefix `platform.*`.
- `@aivo/events` carries the versioned envelope + `EVENTS` registry incl.
  `CURRICULUM_VERSION_PUBLISHED` (GL-X-3); the durable publication record
  rides `audit_events` via appendAudit (family-svc precedent).
- Transactional outboxes exist where they matter (adaptive events,
  relationship outbox); no NATS bus dependency in identity-svc.

## 9. Security & networking utilities

**No SSRF/DNS-rebinding guard existed anywhere** (grep: no ssrf/rebinding/
169.254/private-ip handling in any fetch path). The postures to imitate:
model-serving-svc `egress.py` (default-deny allowlist + unconditional
denylist + fail-closed unparseable hosts) and its NetworkPolicy;
family-svc upload validation (extension+MIME+magic bytes, size caps);
assessment-svc `av-scan.ts` (clamd contract). `@aivo/security` provides
JWT, permissions registry (`Permission`, `effectivePermissions`,
`hasPermission` — explicit permission sets are authoritative), receipt
signing, pseudonyms. Python services use ApiErrorEnvelope twins.

## 10. RBAC reality (for the brief's role names)

There is no `CURRICULUM_REVIEWER` or LEGAL/COMPLIANCE **role**; the
repository's equivalents are **permissions**: `content:manage` (content
review/approval surfaces; marketing + super manage `curriculum-mappings`)
and `compliance:read`/`compliance:manage`. Platform operators are
PLATFORM_ADMIN (wire role) with an optionally NARROWED explicit permission
set (`effectivePermissions` — `[]` means nothing, never the role
baseline). The sync system therefore gates: operate = PLATFORM_ADMIN;
review/approve/publish = + `content:manage`; rights/license review = +
`compliance:read` (mutations via the existing licensing surface). District
and school admins remain tenant-scoped via the district hook and never
reach `/api/platform/*`.

## 11. CI conventions

`verify` (turbo typecheck/lint/test/build over `packages/*` —
new packages are picked up by the workspace glob), `migration-cycle`
(blocking up→down→up over every journaled migration incl. reviewed downs),
`python-validate` matrix + completeness guard, `billing-integration` (the
one job with real migrated Postgres — DB-backed suites run there),
`release-gate` (zero-tolerance incomplete-implementation auditors), and
`workflow_dispatch` workflows exist as precedent for a separately-triggered
live-connector verification workflow.

## 12. Live authority endpoints (verified 2026-08-11 from this environment)

- `api.commonstandardsproject.com/api/v1/standard_sets/<id>` — HTTP 200,
  serves the SAME official CCSS sets the vendored artifacts came from; no
  ETag/Last-Modified (change detection must be content-hash based).
- `www.gov.uk/api/content/...` — HTTP 200, documented GOV.UK Content API;
  weak ETags served; national-curriculum collection lists the programme-of-
  study publications; html_publication items embed the statutory HTML.
- NERDC (nerdc.gov.ng) and UAE MoE (moe.gov.ae): no public retrieval API;
  publications are copyrighted PDFs; **no rights evidence exists** — any
  connector must fail closed until a human records an agreement.
