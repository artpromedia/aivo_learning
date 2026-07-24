# Assessment pipeline migration & rollback (ADR 0009)

Operational plan for cutting over to the evidence-ledger pipeline: role-aware
submission + outbox, canonical evidence + bundle snapshots, synthesized
profile revisions, revision-pinned brain clones, and the retired legacy
baseline / AI-eligibility surfaces.

## 1 · Schema migrations

| Store | Migration | Applies | Rollback |
| --- | --- | --- | --- |
| packages/db (canonical) | `drizzle/0169_assessment_evidence_ledger.sql` | `pnpm --filter @aivo/db run db:migrate` | `pnpm --filter @aivo/db run db:migrate:down -- --steps 1` (reviewed `drizzle/down/0169_….down.sql`) |
| apps/web (BFF) | `src/server/db/migrations/0044_assessment_submission_outbox.sql` | automatically on next boot (runtime migrator) | `down/0044_….down.sql` (manual apply; PGlite dev DBs can simply be recreated) |

Everything is **additive** (new tables + nullable/defaulted columns): both
migrations are safe on live databases, no backfill required before deploy, no
destructive history rewrite anywhere.

## 2 · Feature flags

| Flag | Env var | Default | Meaning |
| --- | --- | --- | --- |
| `evidenceProfileSynthesis` | `AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS` | **on** | assessment-svc profile-revision routes (`/api/assessments/learner/:id/profile/*`). Off → 503, submissions still persist. |
| `legacyClientBaseline` | `AIVO_FEATURE_LEGACY_CLIENT_BASELINE` | **off** | Escape hatch that re-enables the retired client-authoritative `/api/assessments/adaptive-baseline/*` routes (otherwise **410 Gone**). |
| `adaptiveBaselineV2` | `AIVO_FEATURE_ADAPTIVE_BASELINE_V2` | unchanged | Server-authoritative `/api/baseline/*` — the only production baseline. |

Rollback of any behavior = flip the flag; no schema change needed.

## 3 · Cutover order

1. Apply `0169` (canonical DB); deploy assessment-svc, ai-svc, brain-svc.
2. Deploy apps/web (0044 applies on boot). From this deploy:
   - section saves stop syncing per-save; the canonical write happens at
     explicit submission via the outbox (visible status on the assessment row);
   - teacher/therapist submissions route to their own canonical endpoints
     (`x-service-token` parity now accepted on the teacher route);
   - caregiver submissions carry `submitterRelationship` and never claim
     decision authority.
3. Verify dual-read parity during rollout (see §5).
4. After the bake window, leave `legacyClientBaseline` off permanently and
   remove the legacy routes + `packages/api-client` legacy path types in a
   follow-up change (the api-client file is regenerated from the service
   swagger — `npx openapi-typescript <spec> -o packages/api-client/src/assessment-svc.ts`).

## 4 · Backfill & repair

- **Existing `learner_assessments` rows** (web): rows completed under v1 have
  `submitted=false` (nothing ever set it). They keep working as drafts; the
  contributor's next visit shows their saved answers and they submit
  explicitly. No data rewrite. To force-enqueue historical completed drafts,
  run `markSubmitted` + `enqueueAssessmentSync` per row (helper:
  `apps/web/src/server/services/assessment/store.ts` / `outbox.ts`) — optional.
- **Caregiver rows mislabeled as parent** (canonical `parent_assessments`):
  rows synced by v1 carry `submitted_by` of the caregiver but no relationship.
  The repair ships as journaled migration
  `packages/db/drizzle/0170_parent_assessment_attribution_backfill.sql` and
  applies automatically with the normal migration run — no manual step. Its
  down file is a documented no-op (backfilled rows are indistinguishable from
  app-attributed rows; 0169's down already drops the columns). For reference,
  the two idempotent statements it runs:

  ```sql
  UPDATE parent_assessments pa
  SET submitter_relationship = 'caregiver',
      verified_education_decision_authority = false
  FROM learners l
  WHERE pa.learner_id = l.id
    AND pa.submitter_relationship IS NULL
    AND pa.submitted_by IS NOT NULL
    AND pa.submitted_by <> l.parent_id
    AND EXISTS (SELECT 1 FROM learner_caregivers lc
                WHERE lc.learner_id = pa.learner_id
                  AND lc.caregiver_user_id = pa.submitted_by);
  UPDATE parent_assessments pa
  SET submitter_relationship = COALESCE(pa.submitter_relationship, 'parent'),
      verified_education_decision_authority = (pa.submitted_by = l.parent_id)
  FROM learners l
  WHERE pa.learner_id = l.id AND pa.submitter_relationship IS NULL;
  ```

- **Failed teacher/therapist syncs** (v1 silently dropped them): nothing
  recoverable exists server-side — the answers are still in the web
  `learner_assessments` rows; the force-enqueue above delivers them through
  the role-correct endpoints. Future failures park visibly in
  `assessment_sync_outbox` (`status='failed'`) and are re-armed with
  `requeueFailedAssessmentSyncs` (`apps/web/src/server/services/assessment/outbox.ts`).
- **Evidence ledger**: materialized lazily at first synthesis per learner —
  no bulk backfill required. A tenant-wide warm-up can loop
  `POST /api/assessments/learner/:id/profile/synthesize`.

## 5 · Dual-read comparison telemetry

During rollout, compare per learner:
`GET /api/baseline/:id/adaptive-profile` (baseline-only revision) vs
`GET /api/assessments/learner/:id/profile/revisions/latest?status=any`
(synthesized revision). The synthesized revision must contain identical
`academicPlacements` (rule A: adults can never move them) — any diff is a
bug, alert on it. Access-profile diffs are EXPECTED (adult evidence enriches
presentation) and each one carries `fieldProvenance` citations to audit.

## 6 · Brain cutover

- Web clone + regenerate consume the latest **approved** revision when
  assessment-svc is configured (`INTERNAL_SERVICE_TOKEN` required); otherwise
  they fall back to legacy inputs minus the retired score-derived functioning
  level. Approving a revision → reviewer triggers regenerate → clone returns
  to `pending_parent_review` (human gates preserved end-to-end).
- brain-svc `BrainCloneRequest` now accepts
  `learning_profile_revision_id` / `learning_profile_version` /
  `bundle_snapshot_id` + `informant_assessments[]`; all optional → old
  callers keep working.

## 7 · Retired surfaces (rollback = flag/env only)

| Surface | Now | Rollback |
| --- | --- | --- |
| `POST /api/assessments/adaptive-baseline/*` | 410 | `AIVO_FEATURE_LEGACY_CLIENT_BASELINE=1` |
| `POST /api/ai/eligibility-suggest` | 410 | none — eligibility output is a policy boundary, not a feature. `/api/ai/evaluation-evidence-summary` is the replacement. |
| `functioningLevelFromBaseline` (score → level) | returns STANDARD | none — the mapping produced `ADVANCED`, which the DB enum rejects; the access-compat level lives on the learner row. |
| v1 per-section parent-only sync | removed | the deprecated `syncParentAssessmentToService` shim still routes through the role-aware path if anything external calls it. |

## 8 · Verification commands

```bash
pnpm --filter @aivo/db run build && npx tsx packages/db/scripts/check-schema-drift.ts
cd services/assessment-svc && npx tsc --noEmit && npx tsx --test test/*.test.ts
cd apps/web && pnpm typecheck && npx vitest run src/server/__tests__ src/lib/assessment
cd services/brain-svc && python3 -m pytest -q
cd services/ai-svc && python3 -m pytest tests/test_evaluation_evidence_boundary.py -q
```
