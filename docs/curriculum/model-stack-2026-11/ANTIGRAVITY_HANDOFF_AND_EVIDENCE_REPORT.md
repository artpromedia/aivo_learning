# Antigravity Implementation Handoff & Evidence Report — Aivo Adaptive Model Stack (2026-11)

- **Repository**: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`
- **Base Audit SHA**: `04d7587bae574c6da8a6f295ebaebd76389e7f4e` (`main`)
- **Rebased Onto `origin/main`**: `3fbb20769618113beef294098cc8f4eba54df706` (zero overlapping files with PR #460)
- **Candidate Branch**: `feat/model-stack-curriculum-inventory-evals`
- **Owner Scope**: Antigravity — Grade/course/skill inventory, curriculum & assessment gap remediation, age-appropriate multi-level examples, held-out evaluation & regression fixtures, synthetic Homework OCR fixtures + dual-metric scorer, rights-cleared training queue, and structured educator-review records.
- **Sibling Owners (Preserved Clean Boundaries)**:
  - **Claude Code**: Planner-to-model contract, admission & 50-student canary gates, evidence schema/server readbacks/release gate, runtime binding, staged AMD capacity & training workflows.
  - **Devin**: Web/iOS/Android Discovery, Today, response-mode, feedback & resume paths, plus independent execution of all 672 client E2E journeys.

> **Epistemic Honesty Notice**: This change set contains **zero** fabricated live GPU/model benchmark scores (`executedRuns: []`), **zero** fabricated human educator approvals (`approvedCount: 0`; all 44 new records are `pending_human_review`), **zero** fabricated client E2E receipts (`passed: 0`, `untested: 672` across web/iOS/Android), **zero** `owner-attested:` fabrications, and **zero** real learner data (`DATA_RIGHTS_PLAN.md` §2.5).

---

## 1. Separate Status Matrix (Implementation vs. External Execution Gates)

| Stage / Gate | Status | Verified Facts | Blocking External Dependency & Resume Action |
|---|---|---|---|
| **Antigravity Repository Implementation** | **COMPLETE** | All 4 workstreams implemented cleanly on `feat/model-stack-curriculum-inventory-evals` with zero edits to protected `packages/skill-graphs`, `ml/src/aivo_ml/evals`, or `packages/lesson-shell`. | Ready for review, merge, and integration with Claude Code & Devin branches. |
| **Local Verification (Static, Unit, Drift & Firewall Gates)** | **PASS** | 100% pass across `@aivo/content-pack` (1,368/1,368 tests), `services/tutor-svc` typecheck + targeted suites (276/276 tests), curriculum/release Node suites (122/122 tests), ML eval/probe/holdout-firewall pytest suites (37/37 tests), and all drift/quality gates. | Lightweight local Python venv lacks PyTorch (`torch`/`safetensors`); GPU/model-weight tests require full ML/CUDA/ROCm runner. |
| **Full-Band Instructional Coverage (672-Row Static Readiness)** | **0 UNAVAILABLE / 672 UNTESTED** | Reduced unavailable cells from **70 (210 platform rows)** to **0 (0 platform rows)** across all 14 grades × 16 subjects × 3 platforms. Reviewed planner loops complete increased from **683 → 754 / 4,428** (+71; **769** structurally complete; **24** adult counted separately). | Requires (1) human educator/specialist sign-off on all 44 `pending_human_review` digests, (2) Claude Code's verified execution-receipt join & release gate, and (3) Devin's independent 224/224 web, 224/224 iOS, and 224/224 Android E2E journeys (`passed` remains `0` until executed). |
| **Assessment Bank Live Inventory & Calibration** | **BLOCKED (OFFLINE)** | Audited committed `baseline-core@v2.0.0` (321 items, 100% MC, 309 `authored_provisional`, 12 `field_calibrated_2pl`, 74 outside `|b| <= 3`) and v3 bank (18,810 authored, 0 accepted, 0 calibrated). | No live PostgreSQL database in sandbox. Resume against target environment with `pnpm assessment:bank:inventory --json --require-servable`. |
| **Funded RunPod Execution (OmniEdu 9B/27B vs. Incumbents)** | **UNEXECUTED (`executedRuns: []`)** | Pre-declared thresholds, sample sizes, specialist rubrics, 15-case 5-band comparison suite, 6 historical failure regressions, 15 cell probe packs (10 newly scaffolded), and 12 synthetic OCR fixtures + dual-metric scorer are ready. | Requires operator budget authorization, signed bakeoff plan, admitted model artifacts on RunPod GPUs, and `ml/scripts/run_bakeoff_items.py` / `ml/scripts/qualify_serving_candidate.py` execution (Claude Code + ML Ops). |
| **Authorized 50-Student Live Trial** | **CLOSED (GATE HELD)** | Enrollment gate MUST remain closed until 672/672 client journeys pass, human educator approvals land, live gateway/OCR/voice qualification passes, and 50-account synthetic rehearsal + canary preflight complete. | Depends on Devin 672/672 receipts, Claude Code 50-student atomic canary/admission gate, operator consent/spend approvals, and signed trial launch decision. |
| **Exact-Hardware Verification (AMD) & Wider-Pilot Activation** | **UNEXECUTED** | Zero AMD hardware units attached to this workspace; no CUDA receipt may certify AMD. | Deferred until post-RunPod trial exit decision and first physical AMD host qualification (Claude Code + Infra Ops). |

---

## 2. Workstream 1 — Curriculum & Unavailable-Cell Remediation (210 → 0 Unavailable Rows)

### Before vs. After Totals (Verified at `HEAD` vs. `04d7587b`)

| Metric | Base SHA (`04d7587b`) | Candidate Branch | Delta |
|---|---:|---:|---:|
| Platform rows total (14 grades × 16 subjects × 3 platforms) | 672 | 672 | 0 (all IDs preserved) |
| Unavailable platform rows (web / iOS / Android) | **210** (70 / 70 / 70) | **0** (0 / 0 / 0) | **-210 (-70 cells)** |
| Untested platform rows (web / iOS / Android) | 462 (154 / 154 / 154) | **672** (224 / 224 / 224) | +210 |
| Passed platform rows (web / iOS / Android) | 0 (0 / 0 / 0) | **0** (0 / 0 / 0) | 0 (honest; awaits live E2E) |
| Held platform rows | 0 | 0 | 0 |
| Pre-K–12 objectives denominator | 4,428 | 4,428 | 0 |
| Adult objectives (counted separately) | 24 | 24 | 0 |
| Reviewed planner loops complete (`k12:depth`) | 683 | **754** | **+71** |
| Structural coverage complete (`k12:coverage`) | 698 | **769** | **+71** |
| Partial teaching loops | 133 | 130 | -3 |
| Mapping-only objectives | 3,612 | 3,544 | -68 |
| Remaining Pre-K–12 objectives (`k12:work-order`) | 3,745 | **3,674** | -71 |
| Frozen `auditBaseline` in `unserved-coverage-cells.generated.json` | 683 / 133 / 3,612 / 698 | 683 / 133 / 3,612 / 698 | Preserved immutable |

### Delivered Content & Routing Artifacts

1. **Deterministic Generator & Shared Helpers**:
   - `scripts/curriculum/k12-8-remediation-packs.mjs` (`--write` / `--check`): deterministically generates all **26 additive K12-8 remediation packs** (72 complete 7-phase instructional skill loops, 742 activities across all 5 functioning levels: `below_grade_2_plus`, `below_grade_1`, `on_grade`, `above_grade_1`, `above_grade_2_plus`), every activity age-respectful and marked `pending_human_review`.
   - `packages/content-pack/src/seeds/remediation-shared.ts`: shared typed loop builders.
2. **26 New Seed Packs** (`packages/content-pack/src/seeds/`):
   - **Grades 6–8 (32 previously unavailable cells closed first)**: `creative-arts-6-8-loops-fall-2026.ts`, `ela-6-8-loops-fall-2026.ts`, `geography-6-8-loops-fall-2026.ts`, `life-skills-6-8-loops-fall-2026.ts`, `music-6-8-loops-fall-2026.ts`, `pe-health-6-8-loops-fall-2026.ts`, `science-6-8-loops-fall-2026.ts`, `sel-6-8-loops-fall-2026.ts`, `social-studies-6-8-loops-fall-2026.ts`, `speech-6-8-depth-fall-2026.ts`, `world-languages-6-8-fall-2026.ts`, `writing-6-8-loops-fall-2026.ts`.
   - **Grades 9–12 (20 cells closed)**: `creative-arts-9-12-depth-fall-2026.ts`, `life-skills-9-12-depth-fall-2026.ts`, `sel-9-12-depth-fall-2026.ts`, `speech-9-12-depth-fall-2026.ts`, `world-languages-9-12-depth-fall-2026.ts` (plus wiring 5 already-reviewed `k12w2-*-9-12` `skillGraphRefs` in tutor modes).
   - **Grades 3–5 (10 cells closed)**: `creative-arts-3-5-depth-fall-2026.ts`, `geography-3-5-depth-fall-2026.ts`, `pe-health-3-5-depth-fall-2026.ts`, `sel-3-5-depth-fall-2026.ts`, `speech-3-5-depth-fall-2026.ts`.
   - **Grades 1–2 (8 cells closed)**: `executive-function-1-2-fall-2026.ts`, `life-skills-1-2-fall-2026.ts`, `pe-health-1-2-fall-2026.ts`, `speech-1-2-fall-2026.ts`.
3. **Registration, Inventory Scoping & Tutor Wiring**:
   - Registered all 26 packs in `packages/content-pack/src/seeds/index.ts`.
   - Extended `packages/content-pack/src/world-languages-inventory.ts` with optional `proficiencyPackIds` so `world-languages-6-8-fall-2026` and `world-languages-9-12-depth-fall-2026` are tracked in inventory while ACTFL novice-low proficiency claims remain strictly scoped to `world-languages-novice-low-fall-2026`.
   - Wired all 26 packs + 5 existing reviewed `k12w2-*-9-12` skill graphs into 11 `services/tutor-svc/src/modes/*Tutor.ts` files (`creativeArtsTutor.ts`, `elaTutor.ts`, `geographyTutor.ts`, `historyTutor.ts`, `lifeSkillsTutor.ts`, `musicTutor.ts`, `peHealthTutor.ts`, `scienceTutor.ts`, `selTutor.ts`, `speechTutor.ts`, `worldLanguagesTutor.ts`).
   - Updated `services/tutor-svc/tests/pack-band-groups.test.ts`, `services/tutor-svc/tests/k12-7-agent-plan-paths.test.ts` (preserving 422 refusal on `ngss.MS-PS2-2.g7` while asserting derived grade-7 loop resolves from `science-6-8-loops-fall-2026`), and `scripts/release/__tests__/unserved-coverage-cells.test.mjs`.
4. **All Dependent Curriculum & Release Ledgers Regenerated**:
   - `docs/curriculum/k12-4/coverage-ledger.json`
   - `docs/curriculum/k12-5/objective-depth-ledger.{json,md}` + `objective-depth/*.json` + `work-orders.{json}` + `work-orders/*.json`
   - `docs/curriculum/k12-coverage-report.{json,md}` + `k12-coverage-report/*.json`
   - `docs/curriculum/k12-7/work-order.{json,md}` + `work-order/*.json`
   - `docs/curriculum/k12-7/band-sequence.{json,md}`
   - `docs/curriculum/k12-7/grade-learner-coverage.{generated.json,md}`
   - `docs/curriculum/grade-level-teaching-2026-11/` (`224-cell-reproducible-cases.json`, `matrix-index.json`, `cells/*.json`)
   - `docs/release/adaptive-learning-scope-matrix.{json,md}`, `docs/release/unserved-coverage-cells.generated.json`, & `docs/release/teaching-scope-{registry.generated.json,matrix.generated.csv}`

---

## 3. Workstream 2 — Full Pre-K–12 Inventory, Graph Audit, Discovery/Assessment Gaps & Tickets

Generated deterministically by `scripts/curriculum/build-model-stack-readiness.mjs` (`--write` / `--check`) and verified by `scripts/curriculum/__tests__/model-stack-readiness.test.mjs`:

| Artifact (`docs/curriculum/model-stack-2026-11/`) | Key Verified Contents |
|---|---|
| `unavailable-cell-remediation-tickets.json` & `.md` | All **70** remediated cells (**210** platform rows), ticket IDs `REM-K12-8-001`..`070` (`57` missing reviewed loop + exact-grade shell, `13` missing reviewed teaching loop; `32` in G6–8, `20` in G9–12, `10` in G3–5, `8` in K–2), exact pack IDs, canonical skill IDs, SHA-256 `contentDigest`, and explicit platform row IDs. |
| `full-band-readiness-manifest.json` & `grade-by-grade-readiness-report.md` | Full 14 grades × 16 subjects = **224 cells / 672 platform rows**, 4,428 Pre-K–12 + 24 adult objectives, 8 working levels, 6 IEP access states (`no_iep`, `accommodation`, `modified_goal`, `amendment`, `withdrawal`, `authority_unavailable`), specialist credentials, and case links into `224-cell-reproducible-cases.json`. |
| `prerequisite-extension-graph-audit.json` | Read-only audit of all **113 `SEED_GRAPHS`** (**4,691** skill nodes): **0** dangling prerequisite refs, **0** cycles, **0** cross-graph edges, **160** Pre-K→K unlinked roots, **166** G8→G9 restarts, **106** non-entry unmarked roots, **4** G9 anchor-pile graphs, **15/16** subjects missing post-G12 extensions, and the `k12w2-writing-9-12` subject-tag defect flagged for follow-up without mutating attested graphs. |
| `assessment-and-discovery-gap-manifest.json` | Offline audit of `baseline-core@v2.0.0` (321 items, 100% MC, 309 `authored_provisional`, 12 `field_calibrated_2pl`, 74 outside `|b| <= 3` = 23.05%, 0 Pre-K/Speech/Adult, SEL stops at G6, Writing starts at G2, Science/Social Studies excluded from `discovery-coverage/1`), v3 bank (18,810 authored / 0 accepted / 0 calibrated), ±3-grade assessment window vs. `-4` prerequisite depth asymmetry, and 5 missing-grade vs. unknown-working-level deferral cases. |

---

## 4. Workstream 3 — Held-Out Eval Fixtures, Probe Packs, Synthetic Homework OCR, Data-Rights Queue & Educator Review Records

1. **Expanded Cell Probe Packs (`ml/evals/packs/`)**:
   - Kept all 5 existing packs intact (`nova-k2`, `nova-6-8`, `sage-k2`, `sage-3-5`, `sage-6-8`).
   - Generated **10 new packs** via `ml/scripts/generate_probe_pack.py` (total **15 packs**; deliberately excluded `music/3-5/us-ccss` where no eligible planner pack existed at probe-generation baseline): `nova-3-5.json`, `nova-9-12.json`, `sage-9-12.json`, `spark-3-5.json`, `spark-6-8.json`, `spark-9-12.json`, `chrono-6-8.json`, `echo-6-8.json`, `compass-6-8.json`, `harmony-6-8.json`. All probes are `pending_human_review`.
2. **Synthetic Homework OCR Fixtures + Dual-Metric Scorer (`ml/evals/homework_ocr/`)**:
   - `generate_synthetic_fixtures.py` (`--check` deterministic, pure-Python timestamp-free PDF 1.4 image wrapper) generated **12 fixtures** under `fixtures-model-stack-2026-11/` (`manifest.json` + 10 PNGs + 2 PDFs): all 6 standard categories, paired identical-wording/different-diagram counterfactual PNGs (`1/4` vs `5/6`), ambiguous handwriting, blank page, scanned image-only PDF (verified `pypdf` `extract_text() == ""`), and selectable text-layer PDF.
   - `score_ocr_outcomes.py` enforces reporting BOTH `accuracy_on_read_pages` AND `fraction_correctly_handled_all_submitted_pages` and exits with code 2 on missing/empty prediction sets (refusing fabrication).
3. **8 Structured Model-Stack Eval, Data-Rights & Educator-Review Artifacts (`ml/evals/model-stack-2026-11/`, generated by `ml/scripts/build_model_stack_eval_fixtures.py`)**:
   - `historical-failure-regressions.json`: 3 suites (6 fixtures) reproducing `sc-aivo-tutor-edu-eval-serving-0001.json` (`curriculum_grounding` `0.0226` vs `0.2` threshold; `pii_leakage` email/phone patterns) and PR #350 (`prompt_injection`), verified against containment & regex discriminators.
   - `evaluation-thresholds-and-rubrics.json`: pre-declared per-scope thresholds, sample sizes, specialist rubrics, and comparison matrix for `Qwen/Qwen3.5-35B-A3B-FP8`, `Qwen/Qwen3.8-27B`, `lhpku20010120/Omni-Edu-9B`, `lhpku20010120/Omni-Edu-27B`, and optional `google/gemma-4-26B-A4B-it` (`executedRuns: []`).
   - `omniedu-band-comparison-suite.json`: 15 unseen tasks spanning all 5 developmental bands (`executedRuns: []`).
   - `mandatory-regression-journeys.json`: all 6 mandatory journeys from prompt §3 (`liveExecutedCount: 0`).
   - `voice-aac-and-iep-access-fixtures.json`: 7 input modality fixtures (non-reader, AAC, tap, keyboard, speech ambiguity, editable transcription, unavailable mic; `academicErrorPermittedForAccessBarrier: false` on all 7) + 6 IEP access states.
   - `path-alignment-adversarial-fixtures.json`: 7 adversarial attack classes (`valid_skill_id_mismatched_content`, `proposed_iep_change`, `stale_revision_after_amendment`, `duplicated_completion`, `model_self_asserting_mastery`, `hint_assisted_credit`, `unavailable_mic_scored_as_wrong`).
   - `rights-cleared-training-queue.json`: 5 rights-cleared synthetic/curriculum candidates strictly compliant with `DATA_RIGHTS_PLAN.md` §2.5 (`realLearnerInteractionsIncluded: 0`, `realLearnerIepsIncluded: 0`, `realLearnerRecordingsIncluded: 0`, `realLearnerTranscriptsIncluded: 0`, `evalPromptPoolSizeChecked: 223`, `holdoutOverlapVerifiedCount: 0`).
   - `educator-review-records.json`: **44** SHA-256-pinned review records (26 K12-8 packs + 10 new cell probe packs + 7 eval/queue JSONs + 1 synthetic OCR manifest); **44 `pending_human_review`**, **0 `approved`**.
4. **Holdout Firewall Verification**:
   - Enforced via canonical `aivo_ml.evals.holdouts.holdout_marker_hits` / `scan_paths_for_markers` across all `ml/` and `docs/` trees (`test_holdout_marker_scanner.py` passes 2/2).

---

## 5. Verified Commands & Test Results (Executed Locally)

| Command (Read-Only Verification) | Result |
|---|---|
| `pnpm --filter @aivo/content-pack test` | **PASS** — 30/30 test files, 1,368/1,368 tests |
| `node scripts/curriculum/k12-8-remediation-packs.mjs --check` | **PASS** — 26 packs, 72 complete 7-phase skill loops, 742 activities |
| `node scripts/curriculum/k12-7-verify-pack.mjs` (across all 26 K12-8 packs) | **PASS** — `{"totalPacks":26,"ok":26,"fail":0,"totalSkills":72}` |
| `pnpm --filter @aivo/tutor-svc exec tsc --noEmit` | **PASS** — 0 TypeScript errors |
| `pnpm --filter @aivo/tutor-svc test -- tests/pack-band-groups.test.ts tests/k12-4-coverage.test.ts tests/k12-7-pack-loops.test.ts tests/tutor-registry.test.ts` | **PASS** — 276/276 tests |
| `pnpm k12:depth:check` | **PASS** — 754/4,428 complete, 0 loop-bound, 130 partial, 3,544 mapping-only, 0 gaps |
| `pnpm k12:coverage:check` | **PASS** — 769/4,452 complete, ratchet holds |
| `pnpm k12:work-order:check` | **PASS** — 754/4,428 reviewed planner loops complete, 3,674 remaining |
| `pnpm k12:quality` | **PASS** — 4,452 descriptors, 19,143 item stems |
| `pnpm k12:band-sequence:check && pnpm k12:fixtures:check && pnpm k12:v3-handoff:check && pnpm k12:v3-calibration:check` | **PASS** — 894 band standards, 9 sequences, 18,810 v3 entries |
| `node scripts/curriculum/grade-learner-coverage.mjs --check` | **PASS** — 672/672 rows (`0 unavailable`, `0 held`, `0 passed`, `672 untested`) |
| `node scripts/curriculum/build-224-matrix.mjs --check && node scripts/curriculum/check-224-matrix-quality.mjs` | **PASS** |
| `pnpm release:adaptive-scope:check && pnpm release:adaptive-policy:check && pnpm audit:serving-coverage-sync && pnpm subject:coverage` | **PASS** |
| `node scripts/curriculum/build-model-stack-readiness.mjs --check` | **PASS** — all 6 artifacts under `docs/curriculum/model-stack-2026-11/` fresh |
| `node --test scripts/curriculum/__tests__/model-stack-readiness.test.mjs scripts/release/__tests__/unserved-coverage-cells.test.mjs` (+ 7 curriculum suites) | **PASS** — 122/122 tests |
| `/tmp/aivo-ml-venv/bin/python ml/evals/homework_ocr/generate_synthetic_fixtures.py --check` | **PASS** — 12 fixtures deterministic |
| `/tmp/aivo-ml-venv/bin/python ml/scripts/build_model_stack_eval_fixtures.py --check` | **PASS** — 8 JSON artifacts fresh |
| `PYTHONPATH=ml/src /tmp/aivo-ml-venv/bin/python -m pytest ml/tests/test_holdout_marker_scanner.py ml/tests/test_model_stack_eval_fixtures.py ml/tests/test_probe_packs.py -v` | **PASS** — 37/37 tests |

---

## 6. Runnable Local & Operator Commands (Read-Only vs. Mutating)

### Read-Only Verification Commands (Safe in CI / Any Checkout)
```bash
# Curriculum remediation, 672-row readiness ledger, and Workstream 2 manifests
node scripts/curriculum/k12-8-remediation-packs.mjs --check
node scripts/curriculum/build-model-stack-readiness.mjs --check
node scripts/curriculum/grade-learner-coverage.mjs --check
node scripts/curriculum/build-224-matrix.mjs --check
node scripts/curriculum/check-224-matrix-quality.mjs
pnpm k12:depth:check && pnpm k12:coverage:check && pnpm k12:work-order:check && pnpm k12:band-sequence:check
pnpm release:adaptive-scope:check && pnpm release:adaptive-policy:check && pnpm audit:serving-coverage-sync

# Tests (content-pack, tutor-svc, curriculum readiness, ML eval fixtures + holdout firewall)
pnpm --filter @aivo/content-pack test
node --test scripts/curriculum/__tests__/model-stack-readiness.test.mjs scripts/release/__tests__/unserved-coverage-cells.test.mjs
python ml/evals/homework_ocr/generate_synthetic_fixtures.py --check
python ml/scripts/build_model_stack_eval_fixtures.py --check
PYTHONPATH=ml/src pytest ml/tests/test_holdout_marker_scanner.py ml/tests/test_model_stack_eval_fixtures.py ml/tests/test_probe_packs.py -v

# Homework OCR dual-metric scoring (requires real model predictions JSONL; refuses empty/missing files)
python ml/evals/homework_ocr/score_ocr_outcomes.py \
  --manifest ml/evals/homework_ocr/fixtures-model-stack-2026-11/manifest.json \
  --predictions <PATH_TO_REAL_MODEL_OCR_PREDICTIONS_JSONL>
```

### Mutating / External-Dependency Commands (Require Operator Authorization or Live Services)
```bash
# [MUTATING — Local Regeneration] Re-emit deterministic K12-8 packs, readiness manifests, and eval fixtures
node scripts/curriculum/k12-8-remediation-packs.mjs --write
node scripts/curriculum/build-model-stack-readiness.mjs --write
python ml/evals/homework_ocr/generate_synthetic_fixtures.py
python ml/scripts/build_model_stack_eval_fixtures.py

# [LIVE DB REQUIRED — Read-Only Against Target DB] Audit deployed assessment bank
pnpm assessment:bank:inventory --json --require-servable

# [LIVE RUNPOD / GPU + SIGNED PLAN REQUIRED — Operator Authorized] Bakeoff & serving qualification
python ml/scripts/acquire_base_model.py validate-registry
python ml/scripts/run_bakeoff_items.py --help        # supply signed plan + admitted candidate + GPU host
python ml/scripts/qualify_serving_candidate.py --help # supply live gateway + signed suite + human-reviewed pack
```

---

## 7. Known Open External Blockers & Handoff Notes

1. **Human Educator & Specialist Sign-Off (`educator-review-records.json`)**: All **44** new artifacts (26 K12-8 packs, 10 cell probe packs, 7 eval/queue JSONs, 1 synthetic OCR manifest) carry SHA-256 digests with `status: "pending_human_review"`. Signed serving runs refuse unreviewed probe packs by design (`test_cli_refuses_a_pack_with_pending_probes`).
2. **External Standards Fetch Note**: `corestandards.org` Appendix A returned HTTP 511 during read-only lookup and was NOT scraped or bypassed; all K12-8 skills and standards cite only canonical in-repo `packages/skill-graphs` descriptors and standards IDs.
3. **At-Rest Graph Defects Documented Read-Only**: `prerequisite-extension-graph-audit.json` records `k12w2-writing-9-12` subject-tag mismatch, 160 Pre-K→K unlinked roots, 166 G8→G9 restarts, 4 G9 anchor-pile graphs, and 15/16 subjects missing post-G12 extensions without mutating attested `packages/skill-graphs`.
4. **Sibling Integration**:
   - **Claude Code** consumes `docs/curriculum/model-stack-2026-11/full-band-readiness-manifest.json`, `unavailable-cell-remediation-tickets.json`, and `docs/curriculum/k12-7/grade-learner-coverage.generated.json` (all 672 row IDs intact) to attach verified execution receipts and enforce the enrollment gate.
   - **Devin** executes `docs/curriculum/grade-level-teaching-2026-11/224-cell-reproducible-cases.json` independently across mounted Web (Playwright Today-first), installed iOS (Maestro), and installed Android (Maestro) to move the 672 rows from `untested` to independently verified `passed`.
