# Executed Backend Evidence Record — Learner Experience (G1–G9)

- **Audit Baseline (`main` SHA)**: `bd1552a71bc83934d80a9a634fea9d1c72311aad`
- **Candidate Branch**: `feat/backend-learner-experience-g1-g9`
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
| Zero-anchored grade × subject cells | `16` | Explicitly classified in `unserved-coverage-cells.generated.json` (band/course sequence, applicability, or gap) |
| Distinct Pre-K–12 objective IDs | `4,428` | Working denominator; multi-grade standards counted once |
| Adult entries (counted separately) | `24` | Excluded from Pre-K–12 denominator |
| Reviewed planner-selectable teaching loops | `683` | Remaining `3,745` = `133` partial loops + `3,612` mapping-only objectives |
| Structural-coverage complete objectives | `698` | Separate structural measure preserved |
| Static K–12 lesson coverage register | `208` | `docs/release/lesson-coverage-register.{json,md}` (`13 × 16`) preserved unchanged |
| Studio-kind checklist pairs | `168` | `docs/teaching-studios/studio-kind-checklist.json` (`40 + 128`) preserved unchanged |

---

## 2. Executed Test Suites (PostgreSQL 15 & Shared Contract Suites)

Every database-gated suite below was executed against migrated disposable PostgreSQL 15 instances (`AIVO_REQUIRE_DB_CERTIFICATION=1` where applicable) with controlled in-process failure injection and zero live-account calls:

| Scope | Suite / Command | Database / Mode | Tests Passed | Outcome |
| --- | --- | --- | ---: | --- |
| Shared Contracts (G1–G9) | `pnpm --filter @aivo/tutor-surface-protocol test` (7 files incl. `learner-journey-v2.test.ts`) | Deterministic | `82 / 82` | `PASS (exit 0)` |
| Stage Runtime (G1, G2, G3, G6, G8, Telemetry) | `pnpm --filter @aivo/stage-runtime test` (3 files incl. `learner-today.test.ts`) | Deterministic | `29 / 29` | `PASS (exit 0)` |
| Studio Checklist & Practice Manifest (G4) | `pnpm --filter @aivo/lesson-shell exec vitest run tests/studio-kind-checklist.test.ts` | Deterministic | `9 / 9` | `PASS (exit 0)` |
| Unserved Coverage Generator (G4) | `node --test scripts/release/__tests__/unserved-coverage-cells.test.mjs` | Deterministic | `3 / 3` | `PASS (exit 0)` |
| Scratch-Pad Stroke & Recognition Core (G7) | `pnpm --filter @aivo/scratch-pad test` (`autosave-recognition.test.ts`) | Deterministic | `Passed` | `PASS (exit 0)` |
| Vertical Slice + Mid-Task Flag Rollback & Outstanding Receipts | `services/learning-svc/tests/studio-authored-only-prepare.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `7 / 7` | `PASS (exit 0)` |
| G3 Evidence-Aligned Mastery, Recognition & Supports | `learner-completion-recognition.test.ts` + `bk-f2-readable-skills.test.ts` + `pv-supports.integration.test.ts` (`learning-svc`) | PostgreSQL 15 (`aivo_test`) | `26 / 26` | `PASS (exit 0)` |
| G3 Knowledge Cards, Stamps & Retractions | `services/engagement-svc/tests/completion-recognition.test.ts` | PostgreSQL 15 (`aivo_test`) | `16 / 16` | `PASS (exit 0)` |
| G2/G3 Family Day Context, Recognition & Highlights | `services/family-svc/test/{recognition,d2-highlights-handoffs}.test.ts` | PostgreSQL 15 (`aivo_test`) | `23 / 23` | `PASS (exit 0)` |
| G4 Elementary Benchmarks, Subject Isolation & Grade 7→5→7 Science Bridge | `g4-objective-packs-and-isolation.integration.test.ts` + `k12-7-science-bridge.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `7 / 7` | `PASS (exit 0)` |
| G7 Scratch-Pad Write/Erase/Reopen, Uncertain Ink Recourse & RBAC Review | `scratch-pad-routes.test.ts` + `g7-scratch-pad-handwriting-recourse.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `11 / 11` | `PASS (exit 0)` |
| G8 Offline Manifest Signing, Occurrence Binding & Online/Offline Race Single-Settlement | `offline-manifest-signature-vector.test.ts` + `lx-e4-offline-packages.integration.test.ts` + `b11-completion-exactly-once.integration.test.ts` | PostgreSQL 15 (`aivo_test`) | `21 / 21` | `PASS (exit 0)` |
| Web BFF Unit/Route Suites (G1, G2, G5, G6, G7, G9) | `@aivo/web` adaptive-plan, retention, preferences, scratch-pad & enrichment suites | PGlite | `49 / 49` | `PASS (exit 0)` |
| Web Certified Real-PostgreSQL End-to-End Regressions (G1, G2, G5, G6, G9) | `apps/web/src/server/__tests__/g1-g9-today-retention-enrichment.pg.test.ts` (`AIVO_REQUIRE_DB_CERTIFICATION=1`) | PostgreSQL 15 (`aivo_web_test`) | `3 / 3` | `PASS (exit 0)` |

---

## 3. Executed CI, Migration, Flag & Safety Gates

| Gate Command | Result | Key Evidence |
| --- | --- | --- |
| `pnpm db:check:down` | `PASS (exit 0)` | All `438` platform migrations have verified `.down.sql` files |
| `VERIFY_DATABASE_URL=postgres://postgres@127.0.0.1:5432 pnpm db:verify:reversibility` | `PASS (exit 0)` | `upgrade -> rollback(K=5) -> upgrade-again` clean across `848` tables (`0` schema diffs, `0` unexpected row diffs, JSONL exports verified) |
| `node scripts/ci/db-certification.mjs check-manifest` | `PASS (exit 0)` | Manifest matches source discovery (`family-svc: 141`, `web: 11`, `learning-svc: 129`, `assessment-svc: 62`, `tutor-svc: 49`, `iep-svc: 45`, `integration-svc: 27`) |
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
| `pnpm --filter @aivo/learning-svc exec tsx scripts/content-review-packet.ts --check` | `PASS (exit 0)` | `docs/learning-experience/content-review-packet.md` SHA-256 digests current |
| Workspace `build` & `tsc --noEmit` (`@aivo/tutor-surface-protocol`, `@aivo/stage-runtime`, `@aivo/lesson-shell`, `@aivo/scratch-pad`, `@aivo/db`, `@aivo/learning-svc`, `@aivo/engagement-svc`, `@aivo/family-svc`, `@aivo/web`) | `PASS (exit 0)` | Zero TypeScript errors across touched packages, services, and `apps/web` |

---

## 4. Production Flag Defaults Reconciled (No Implicit Global Enablement)

`infra/helm/aivo-service/values-production-learning-svc.yaml`, `infra/k8s/base/enterprise/feature-flags-configmap.yaml`, `infra/k8s/web/base/feature-flags-configmap.yaml`, and `docs/release/adaptive-runtime-policy.json` remain pinned to the conservative production posture:

- `AIVO_LESSON_SCRIPT_MODE = "authored_only"`
- `AIVO_GENERATED_LESSONS_ENABLED = "false"`
- `AIVO_LEARNER_STAGE_V1_ENABLED = "false"`
- `AIVO_LEARNER_STAGE_REAL_SPEECH = "false"`
- `AIVO_OFFLINE_LEARNING_PACKAGES_ENABLED = "false"`
- `AIVO_TEACHING_PROGRAMS_ENABLED = "false"`
- `AIVO_STUDIO_PRACTICE_LESSONS_ENABLED = "true"` (unscored practice-only unless a current `reviewed_approved` attestation digest exists in `learning_content_reviews`)

---

## 5. Items Explicitly Held by External Sign-Off, Hardware, Licensing or Cross-Lane Staging

Per Integration & Acceptance #3–#4, backend HTTP/DB tests and production/device certification are reported distinctly. The following items remain held outside backend-only repository execution:

1. **Educator Content Sign-Off (`content-review-packet.md`)**:
   - New G4 objective packs (`pack.nova.ccss-math.3.NF.A.3a`, `pack.sage.ccss-ela.1.RF.4c`, regression probes `5.NF.A.1`, `4.RL.1`, `5.RI.2`, `4.W.1`, and `science.ecosystems.matter-energy` Grade 7→5 bridge) ship as `draft_pending_review` in code and require human educator sign-off rows in `learning_content_reviews` matching their current SHA-256 digests before production `deny` mode promotes them from `practice_only`/refusal to scored serving.
2. **Curriculum Authoring Expansion Beyond `683` Reviewed Loops**:
   - The remaining `3,745` Pre-K–12 objectives (`133` partial loops + `3,612` mapping-only) and secondary course-spine expansions (Algebra I, Geometry, Calculus, Probability & Statistics) belong to the Curriculum & Assessment lane (Claude Code) and are surfaced with exact per-cell causes in `docs/release/unserved-coverage-cells.generated.json`.
3. **Third-Party Content Licensing (G9)**:
   - Optional post-completion enrichment serves only verified first-party reading chapters, projects, and eligible skill-catalog practice; third-party licensed books remain withheld until rights metadata is provisioned.
4. **Physical Assistive & Tablet Hardware Certification (G6, G7, G8)**:
   - Physical iPad + Apple Pencil, Android tablet + USI stylus, Bluetooth/USB switch interfaces, eye-gaze (`look`) trackers, dedicated AAC hardware, and physical native iOS/Android airplane-mode builds still require lab hardware certification before cohort allowlist expansion.
5. **Paired Browser & Native E2E Journeys + Live Cluster Deployment**:
   - Shared contracts and synthetic fixtures (`2026-11-18-devin-backend-g1-g9-handoff.md`) are ready for Devin's frontend/mobile branch; full browser/simulator UI journeys and production Kubernetes deployment require merging the three lanes (`Claude Code` + `Devin` + `Backend`) into a shared staging environment with deployment credentials.
