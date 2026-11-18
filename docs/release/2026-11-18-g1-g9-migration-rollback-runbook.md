# Migration, Rollout & Incident Rollback Runbook — Learner Experience (G1–G9)

- **Audit Baseline (`main`)**: `bd1552a71bc83934d80a9a634fea9d1c72311aad`
- **Candidate Branch**: `feat/backend-learner-experience-g1-g9`
- **Platform DB Migration (`@aivo/db`)**: `packages/db/drizzle/0420_learner_experience_occurrences_and_enrichment.sql`
- **Platform DB Down Migration**: `packages/db/drizzle/down/0420_learner_experience_occurrences_and_enrichment.down.sql`
- **Web DB Migration (`@aivo/web`)**: `apps/web/src/server/db/migrations/0075_today_occurrences_retention_enrichment.sql`
- **Web DB Down Migration**: `apps/web/src/server/db/migrations/down/0075_today_occurrences_retention_enrichment.down.sql`

---

## 1. Zero-Downtime Additive Schema Summary

Both forward migrations are **100% additive and non-blocking** (no table rewrites, no `NOT NULL` columns added without defaults on pre-existing tables, no dropped or renamed legacy columns):

### `@aivo/db` (`0420_learner_experience_occurrences_and_enrichment.sql`)
- **New tables**:
  - `learner_plan_task_occurrences` — immutable planned task identity bound to `(tenant_id, learner_id, civil_day, slot_key, target_key)` with `launched_session_id`, `completion_id`, `settled_at`, and `settlement_source`.
  - `learner_enrichment_sessions` — post-completion optional reading/project progress isolated from academic mastery and daily completion requirements.
- **Additive nullable columns & indexes on existing tables**:
  - `lesson_sessions.task_occurrence_id`
  - `offline_package_grants.task_occurrence_id`, `offline_package_grants.preserved_work_json`
  - `learner_recognition_grants.evidence_outcome`, `accommodation_treatment`, `policy_version`, `source_version`, `task_occurrence_id`, `superseded_at`, `correction_reason`
  - `scratch_pad_strokes.op_id`, `stroke_kind`
  - `scratch_pad_artifacts.artifact_revision`, `submitted_by_user_id`
  - `scratch_pad_recognition_results.artifact_revision`, `lesson_session_id`, `lesson_step_id`, `scoring_construct`, `resolution_mode`, `confirmed_by_user_id`, `receipt_digest`
- **Lifecycle & Governance**: Registered in `learner-lifecycle-inventory.ts`, `learning-data-lifecycle.ts`, `learning-export-fields.ts`, and `packages/db/drizzle/meta/destructive-exports.json`.

### `@aivo/web` (`0075_today_occurrences_retention_enrichment.sql`)
- **New tables**:
  - `web_today_task_occurrences`
  - `web_learner_enrichment_sessions`
- **Additive columns on existing tables**:
  - `web_retention_checks`: `form_id`, `content_version`, `evidence_mode`, `initial_response_json`, `assistance_used`, `correction_shown`, `subsequent_independent_correct`, `attempt_history_json`
  - `web_learner_accessibility_prefs`: `preferred_response_mode`, `aac_enabled`, `quiet_celebration`, `extra_wait_time`, `break_reminders`, `updated_by_role`
  - `web_scratch_pad_sessions` / `web_scratch_pad_strokes`: `lesson_session_id`, `lesson_step_id`, `scoring_construct`, `artifact_revision`, `recognition_json`, `receipt_digest`, `op_id`

---

## 2. Forward Deployment Order

Execute in exact order so running previous pods remain error-free throughout schema application and rolling restarts:

1. **Pre-Flight Checks**:
   ```bash
   pnpm db:check:down
   node scripts/ci/db-certification.mjs check-manifest
   pnpm ci:flag-parity && pnpm ci:web-feature-flags && pnpm release:adaptive-policy:check
   ```
2. **Apply Platform Database Migration (`@aivo/db` `0420`)**:
   ```bash
   pnpm --filter @aivo/db run db:migrate
   ```
3. **Apply Web Database Migration (`@aivo/web` `0075`)**:
   - Run the web Drizzle migration runner against the web PostgreSQL database (applies `0075_today_occurrences_retention_enrichment.sql`).
4. **Deploy Backend Microservices (`learning-svc`, `engagement-svc`, `family-svc`)**:
   - Keep conservative default ConfigMap / Helm posture (`infra/helm/aivo-service/values-production-learning-svc.yaml` and `infra/k8s/base/enterprise/feature-flags-configmap.yaml`):
     - `AIVO_LESSON_SCRIPT_MODE: "authored_only"`
     - `AIVO_GENERATED_LESSONS_ENABLED: "false"`
     - `AIVO_LEARNER_STAGE_V1_ENABLED: "false"`
     - `AIVO_LEARNER_STAGE_REAL_SPEECH: "false"`
     - `AIVO_OFFLINE_LEARNING_PACKAGES_ENABLED: "false"`
     - `AIVO_TEACHING_PROGRAMS_ENABLED: "false"`
     - `AIVO_STUDIO_PRACTICE_LESSONS_ENABLED: "true"`
5. **Deploy Web BFF (`apps/web`) & Paired Frontend Clients**:
   - Keep `infra/k8s/web/base/feature-flags-configmap.yaml` conservative defaults.
   - Previous mobile/web client builds continue receiving strict `TodayTasksV1` and `LearnerRecognitionProjectionV1` responses by default; upgraded clients request `?schemaVersion=2`.

---

## 3. Cohort, Device & Content Allowlist Rollout Sequence

No global flag enablement is performed at deploy time. Expand only as per-scope certification conditions are satisfied:

1. **Wave 1 — Core Today V2 + Authored Vertical Slice (Online Web)**:
   - Enable `?schemaVersion=2` in internal/canary tenant cohort while keeping `AIVO_LESSON_SCRIPT_MODE=authored_only`.
   - Monitor Today occurrence settlement, single-settlement completion receipts, and `engagement-svc` recognition alignment (`mastered` vs sub-criterion `progress`).
2. **Wave 2 — Reviewed Elementary & Middle-School Objective Packs**:
   - Promote draft packs (`pack.nova.ccss-math.3.NF.A.3a`, `pack.sage.ccss-ela.1.RF.4c`, regression probes, and MS-LS2 ecosystems packs) ONLY after educator review attestations match current `content-review-packet.md` SHA-256 digests (`pnpm --filter @aivo/learning-svc content-review:packet -- --check`).
3. **Wave 3 — Tablet Ink & Alternative Input Surfaces**:
   - Enable Stage / scratch-pad handwriting surfaces by tenant cohort + certified device allowlist once physical stylus/switch/AAC device sign-off is recorded.
4. **Wave 4 — Native Offline Packages (`AIVO_OFFLINE_LEARNING_PACKAGES_ENABLED`)**:
   - Enable strictly by tenant allowlist (`AIVO_OFFLINE_PACKAGES_TENANT_ALLOWLIST`) and proven native iOS/Android builds (`AIVO_OFFLINE_PACKAGES_PLATFORMS=ios,android`) for reviewed packages only.

---

## 4. Incident Rollback (Application & Flag Level — Preferred, Zero Data Loss)

If an incident occurs in any new capability, **roll back flags/pods before touching database schemas**:

1. **Immediate Kill-Switches (Effective Without Redeploying Schema)**:
   - Set `AIVO_KILL_TEACHING_PROGRAMS=true`, `AIVO_KILL_LEARNER_STAGE_V1=true`, `AIVO_KILL_OFFLINE_LEARNING_PACKAGES=true`, or `AIVO_ENRICHMENT_OFFERS_ENABLED=false` on `learning-svc` / `web`.
2. **In-Flight Session & Outstanding-Receipt Guarantees (Verified on Real PostgreSQL)**:
   - Mid-lesson sessions started prior to flag rollback continue answering steps and completing cleanly via `POST /api/learning/lesson-shell/:sessionId/complete`.
   - Bound `learner_plan_task_occurrences` still transition to `completed` with deterministic `completion_id`.
   - Outstanding receipts (`delivery.state = "pending"` in `adaptive_event_outbox`) remain readable via `GET /api/learning/lesson-shell/:sessionId/completion-receipt` and `GET .../recognition` (both V1 and `?schemaVersion=2`) and drain normally once `engagement-svc` / outbox consumers resume.
   - Disconnected devices returning after `AIVO_KILL_OFFLINE_LEARNING_PACKAGES=true` preserve learner work (`preserved_work_json`) without crashing or double-crediting.
3. **Application Image Rollback**:
   - Because all `0420` and `0075` columns on pre-existing tables are nullable or defaulted, rolling `apps/web`, `learning-svc`, `engagement-svc`, and `family-svc` back to baseline image `bd1552a71bc83934d80a9a634fea9d1c72311aad` requires **no database down-migration**.

---

## 5. Schema Down-Migration Procedure (Emergency Schema Reversion Only)

Execute ONLY if the schema itself must be reverted after rolling application pods back to baseline:

1. Roll `apps/web`, `learning-svc`, `engagement-svc`, and `family-svc` pods back to baseline images so no process references `0420` or `0075` columns.
2. **Revert Web Migration (`0075`)**:
   ```bash
   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f apps/web/src/server/db/migrations/down/0075_today_occurrences_retention_enrichment.down.sql
   ```
3. **Revert Platform Migration (`0420`) with Automatic Destructive-Rollback JSONL Export**:
   ```bash
   pnpm --filter @aivo/db exec tsx src/migrate-down.ts --steps 1
   ```
   - `migrate-down.ts` automatically consults `packages/db/drizzle/meta/destructive-exports.json` and exports JSONL archives of `learner_plan_task_occurrences`, `learner_enrichment_sessions`, `lesson_sessions`, `offline_package_grants`, `learner_recognition_grants`, `scratch_pad_strokes`, `scratch_pad_artifacts`, and `scratch_pad_recognition_results` to `packages/db/.rollback-exports/<timestamp>/` before executing `0420_learner_experience_occurrences_and_enrichment.down.sql`.
4. **Reversibility Verification Command**:
   ```bash
   VERIFY_DATABASE_URL=postgres://postgres@127.0.0.1:5432 pnpm db:verify:reversibility
   ```
