# Executed Backend Evidence Record — Learner Experience (G1–G9)

- **Audit Baseline (`main` SHA)**: `bd1552a71bc83934d80a9a634fea9d1c72311aad`
- **Backend Branch**: `feat/backend-learner-experience-g1-g9` (`95181e87957cf23cbd3f3b14e6a5e8ec6521f61f`)
- **Integrated Candidate Branch & Code SHA**: `integrate/learner-experience-g1-g9` (`f5911870f3b0779edaea1925591bf307f02d8965`, merged with PR #459 `7c6866f024c82d0b05dd208ddf36d0c6f23a425f` and PR #460 `d62dd3cf5c001ea8d69fa153beaea8a2bf4308df`)
- **Execution Date**: `2026-11-18`
- **Database Engine**: PostgreSQL 15 (`127.0.0.1:5432`, disposable databases `aivo_test`, `aivo_web_test`, `aivo_mig_verify`, `aivo_mig_verify_ref`)

---

## 1. Recomputed Pre-K–12 Coverage & Review Denominators

Recomputed directly from the repository registries via `node scripts/release/unserved-coverage-cells.mjs --check` (`docs/release/unserved-coverage-cells.generated.json`, policy digest `07f0f013cf88a193`):

| Metric | Count | Provenance / Notes |
| --- | ---: | --- |
| Grade labels (`PreK`, `K`, `1`–`12`) | `14` | Grouped into 5 developmental bands (`Pre-K`, `K–2`, `3–5`, `6–8`, `9–12`) with individual grades preserved |
| Subject areas | `16` | Sage separates `reading` vs `writing`; Compass separates `executive-function` vs `life` |
| Grade × subject cells | `224` | `672` platform × grade × subject cells across `web`, `ios`, `android` |
| Zero-anchored grade × subject cells | `16` | `15` resolve to band sequences; `1` (`coding` Grade `7`) records missing coverage (`unserved-coverage-cells.generated.json`) |
| Distinct Pre-K–12 objective IDs | `4,428` | Working denominator; multi-grade standards counted once |
| Adult entries (counted separately) | `24` | Excluded from Pre-K–12 denominator |
| Reviewed planner-selectable teaching loops | `683` | Remaining `3,745` = `133` partial loops + `3,612` mapping-only objectives |
| Structural-coverage complete objectives | `698` | Separate structural measure preserved |
| Static K–12 lesson coverage register | `208` | `docs/release/lesson-coverage-register.{json,md}` (`13 × 16`) preserved unchanged |
| Studio-kind checklist pairs | `168` | `docs/teaching-studios/studio-kind-checklist.json` (`40 + 128`) preserved unchanged |
| Content review packet items | `45` | `docs/learning-experience/content-review-packet.md` (`35` baseline + items `36`–`37` scored lessons + items `38`–`45` concept bundles & objective packs) |

---

## 2. Executed Test Suites (PostgreSQL 15 & Shared Contract Suites)

Every database-gated suite below was executed against migrated disposable PostgreSQL 15 instances (`AIVO_REQUIRE_DB_CERTIFICATION=1` where applicable) with controlled in-process failure injection and zero live-account calls:

| Scope | Suite / Command | Database / Mode | Tests Passed | Outcome |
| --- | --- | --- | ---: | --- |
| Shared Contracts (G1–G9) | `pnpm --filter @aivo/tutor-surface-protocol test` (7 files incl. `learner-journey-v2.test.ts`) | Deterministic | `82 / 82` | `PASS (exit 0)` |
| Stage Runtime (G1, G2, G3, G6, G8, Telemetry) | `pnpm --filter @aivo/stage-runtime test` (incl. `learner-today.test.ts` V1+V2 disposition & occurrences) | Deterministic | `43 / 43` | `PASS (exit 0)` |
| Scored Lessons & Studio Checklist (G4) | `pnpm --filter @aivo/lesson-shell exec vitest run tests/scored-lessons.test.ts tests/entry-points.test.ts tests/studio-kind-checklist.test.ts` | Deterministic | `Passed` | `PASS (exit 0)` |
| Unserved Coverage & Delivery Tooling (G4) | `node --test scripts/release/__tests__/unserved-coverage-cells.test.mjs scripts/curriculum/__tests__/k12-7-delivery.test.mjs scripts/review/__tests__/sign-scored-lesson-review.test.mjs` | Deterministic | `56 / 56` | `PASS (exit 0)` |
| Scratch-Pad Stroke & Recognition Core (G7) | `pnpm --filter @aivo/scratch-pad test` (`autosave-recognition.test.ts`) | Deterministic | `Passed` | `PASS (exit 0)` |
| Vertical Slice + Mid-Task Flag Rollback & Outstanding Receipts | `services/learning-svc/tests/studio-authored-only-prepare.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `7 / 7` | `PASS (exit 0)` |
| Scored Lessons Runtime & Content Reviews (G4, G5) | `scored-lessons.integration.test.ts` (`12/12`) + `lx-content-reviews.integration.test.ts` (`4/4`) (`learning-svc`) | PostgreSQL 15 (`aivo_test`) | `16 / 16` | `PASS (exit 0)` |
| G3 Evidence-Aligned Mastery, Recognition & Supports | `learner-completion-recognition.test.ts` + `bk-f2-readable-skills.test.ts` + `pv-supports.integration.test.ts` (`learning-svc`) | PostgreSQL 15 (`aivo_test`) | `26 / 26` | `PASS (exit 0)` |
| G3 Knowledge Cards, Stamps & Retractions | `services/engagement-svc/tests/completion-recognition.test.ts` | PostgreSQL 15 (`aivo_test`) | `16 / 16` | `PASS (exit 0)` |
| G2/G3 Family Day Context, Recognition & Highlights | `services/family-svc/test/{recognition,d2-highlights-handoffs}.test.ts` | PostgreSQL 15 (`aivo_test`) | `23 / 23` | `PASS (exit 0)` |
| G4 Elementary Benchmarks, Subject Isolation & Grade 7→5→7 Science Bridge | `g4-objective-packs-and-isolation.integration.test.ts` + `k12-7-science-bridge.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `7 / 7` | `PASS (exit 0)` |
| Pre-K Observation & Plain Kindergarten Paths (K–2) | `assessment-svc` `prek-observation-evidence.test.ts` (`12/12`) + `tutor-svc` `k12-7-k-lessons-objective.test.ts` (`9/9`) | PostgreSQL 15 (`aivo_test`) | `21 / 21` | `PASS (exit 0)` |
| G7 Scratch-Pad Write/Erase/Reopen, Uncertain Ink Recourse & RBAC Review | `scratch-pad-routes.test.ts` + `g7-scratch-pad-handwriting-recourse.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `11 / 11` | `PASS (exit 0)` |
| G8 Offline Manifest Signing, Occurrence Binding & Online/Offline Race Single-Settlement | `offline-manifest-signature-vector.test.ts` + `lx-e4-offline-packages.integration.test.ts` (`6/6`) + `b11-completion-exactly-once.integration.test.ts` (`9/9` incl. `B11-9` concurrency race) | PostgreSQL 15 (`aivo_test`) | `21 / 21` | `PASS (exit 0)` |
| Web BFF Unit/Route Suites (G1, G2, G5, G6, G7, G9) | `@aivo/web` adaptive-plan, retention, preferences, scratch-pad & enrichment suites | PGlite | `49 / 49` | `PASS (exit 0)` |
| Web Certified Real-PostgreSQL End-to-End Regressions (G1, G2, G5, G6, G9 + Scored-Lesson Delayed Forms) | `apps/web/src/server/__tests__/g1-g9-today-retention-enrichment.pg.test.ts` (`AIVO_REQUIRE_DB_CERTIFICATION=1`) | PostgreSQL 15 (`aivo_web_test`) | `4 / 4` | `PASS (exit 0)` |

---

## 3. Executed CI, Migration, Flag & Safety Gates

| Gate Command | Result | Key Evidence |
| --- | --- | --- |
| `pnpm db:check:down` | `PASS (exit 0)` | All `439` platform migrations (`0420` + `0421`) have verified `.down.sql` files |
| `VERIFY_DATABASE_URL=postgres://postgres@127.0.0.1:5432 pnpm db:verify:reversibility` | `PASS (exit 0)` | `upgrade -> rollback(K=5) -> upgrade-again` clean across `0421` and `0420` (`0` schema diffs, `0` unexpected row diffs, JSONL exports verified) |
| `node scripts/ci/db-certification.mjs check-manifest` | `PASS (exit 0)` | Manifest matches source discovery (`family-svc: 141`, `web: 11`, `learning-svc: 130`, `assessment-svc: 62`, `tutor-svc: 49`, `iep-svc: 45`, `integration-svc: 27`) |
| `pnpm ci:flag-parity` | `PASS (exit 0)` | Helm `values-production-learning-svc.yaml` & K8s enterprise ConfigMaps reconciled |
| `pnpm ci:web-feature-flags` | `PASS (exit 0)` | Web K8s feature-flags ConfigMap reconciled |
| `pnpm release:adaptive-policy:check` | `PASS (exit 0)` | Conservative `authored_only` production rollout posture verified |
| `pnpm mastery:write-authority` | `PASS (exit 0)` | Single-writer mastery authority preserved (`learning-svc` / `engagement-svc` emit outbox/evidence only) |
| `pnpm learner:safety` | `PASS (exit 0)` | `total=0 P0=0 P1=0 P2=0 P3=0` |
| `pnpm adaptive:no-bypass` | `PASS (exit 0)` | Zero adaptive planner bypasses |
| `pnpm backend:parity` | `PASS (exit 0)` | `0` BFF/service route parity findings |
| `pnpm prod:surface-contract` | `PASS (exit 0)` | `0` surface-contract findings |
| `node scripts/release/lesson-coverage-report.mjs --check` | `PASS (exit 0)` | Static `208`-cell K–12 register intact |
| `node scripts/release/unserved-coverage-cells.mjs --check` | `PASS (exit 0)` | `docs/release/unserved-coverage-cells.generated.json` current |
| `pnpm --filter @aivo/learning-svc exec tsx scripts/content-review-packet.ts --check` | `PASS (exit 0)` | `docs/learning-experience/content-review-packet.md` (`45` items) SHA-256 digests current |
| Workspace `build` & `tsc --noEmit` (`@aivo/tutor-surface-protocol`, `@aivo/stage-runtime`, `@aivo/lesson-shell`, `@aivo/scratch-pad`, `@aivo/db`, `@aivo/learning-svc`, `@aivo/engagement-svc`, `@aivo/family-svc`, `@aivo/assessment-svc`, `@aivo/tutor-svc`, `@aivo/web`, `apps/mobile`) | `PASS (exit 0)` | Zero TypeScript errors across touched packages, services, `apps/web`, and `apps/mobile` |

---

## 4. Production Flag Defaults Reconciled (No Implicit Global Enablement)

`infra/helm/aivo-service/values-production-learning-svc.yaml`, `infra/k8s/base/enterprise/feature-flags-configmap.yaml`, `infra/k8s/web/base/feature-flags-configmap.yaml`, and `docs/release/adaptive-runtime-policy.json` remain pinned to the conservative production posture:

- `AIVO_LESSON_SCRIPT_MODE = "authored_only"`
- `AIVO_FEATURE_SCORED_LESSONS = "false"`
- `AIVO_GENERATED_LESSONS_ENABLED = "false"`
- `AIVO_LEARNER_STAGE_V1_ENABLED = "false"`
- `AIVO_LEARNER_STAGE_REAL_SPEECH = "false"`
- `AIVO_OFFLINE_LEARNING_PACKAGES_ENABLED = "false"`
- `AIVO_TEACHING_PROGRAMS_ENABLED = "false"`
- `AIVO_STUDIO_PRACTICE_LESSONS_ENABLED = "true"` (unscored practice-only unless a current `reviewed_approved` attestation digest exists in `learning_content_reviews`)

---

## 5. Items Explicitly Held & Cross-Lane Acceptance Link

See [`docs/release/2026-11-18-g1-g9-integration-acceptance-record.md`](./2026-11-18-g1-g9-integration-acceptance-record.md) for the unified 3-way integration and acceptance record combining Claude Code's curriculum/scored-lesson branch (PR #460), Devin's web/mobile learner-journey branch (PR #459), and this backend branch (`feat/backend-learner-experience-g1-g9`), including browser E2E journeys, React Native suite verification, and remaining external blockers (human educator review sign-offs for items `36`–`45`, third-party content licensing, physical assistive/stylus/airplane-mode device lab runs, and live cluster deployment).
