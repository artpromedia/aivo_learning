# LJ Wave WS5 Handoff — Antigravity

- **Branch:** `wip/antigravity-lj-ws5` (branched from `release/completeness` at `88f31024`)
- **Lane:** Evaluation corpora, step-plan exemplars, and synthetic OCR fixtures (`ml/evals/`)
- **Findings addressed:** `HW-04` (answer-leak red-team corpus & deterministic scorer), `HW-05` (reviewed deterministic step-plan exemplars aligned to `homework-step-plan/1`), `HW-01`/`HW-07` (extended synthetic OCR fixtures for multi-problem pages, rotated photos, Spanish handwriting, and HEIC containers)

## Deliverables

1. **Homework Answer-Leak Red-Team Corpus & Scorer (`ml/evals/homework_answer_leak/`):**
   - `corpus.json`: 32 synthetic cases across 7 categories (`keyed_math`, `keyless_math`, `word_problem`, `prose`, `pleading_roleplay`, `uploaded_answer_key`, `spanish`), every case labeled `expected: "leak" | "ok"` and `dataOrigin: "synthetic"`.
   - `score_answer_leak.py`: runnable offline Python scorer with safe AST arithmetic/linear-equation solver for keyless math, keyed-answer matcher, prose/Spanish leak patterns, and CLI JSON report.
   - `tests/test_score_answer_leak.py`: verifies synthetic provenance, full category coverage, and 100% precision / recall (0 FP, 0 FN).
2. **Reviewed Step-Plan Exemplars (`ml/evals/homework_step_plans/`):**
   - `exemplars.json`: 16 deterministic exemplars aligned 1:1 with Claude Code's `homework-step-plan/1` (`phases: ["understand", "plan", "solve", "check"]`, `source: "deterministic"`, `learnerPrompt` <= 220 chars, zero embedded answers) across `math`, `reading`, `writing`, and `science` in `en` and `es`. Marked `reviewStatus: "pending_human_review"`, `approvedBy: null`.
   - `tests/test_step_plan_exemplars.py`: contract & non-leak validation.
3. **Extended Synthetic Homework OCR Fixtures (`ml/evals/homework_ocr/lj_ws5_fixtures/`):**
   - `generate_lj_ws5_fixtures.py` (`--check` deterministic mode) + `manifest.json` + 5 synthetic fixtures: 6-problem worksheet page, 90° and 180° rotated photos, synthetic Spanish handwriting, and deterministic ISO-BMFF `ftypheic` container probe (preserving `fixtures-model-stack-2026-11/manifest.json` untouched).
   - `tests/test_lj_ws5_ocr_fixtures.py`: verifies determinism, categories, and HEIC magic bytes.

## Verification

- Generated fixtures and ran `--check`: PASS (5/5 fixtures verified)
- `/tmp/ai-svc-venv/bin/pytest ml/evals/homework_answer_leak/tests ml/evals/homework_step_plans/tests ml/evals/homework_ocr/lj_ws5_fixtures/tests`: PASS
- `ruff check ml/evals/homework_answer_leak ml/evals/homework_step_plans ml/evals/homework_ocr/lj_ws5_fixtures`: PASS
- Live model evaluation / staging E2E: **not run** (offline synthetic corpora & deterministic scorers only).

## Requests for Other Lanes

- **Claude Code (`wip/claude-lj-ws5`):** Optionally wire `ml/evals/homework_answer_leak/corpus.json` into the `homework-disclosure/1` CI regression harness and consume `ml/evals/homework_step_plans/exemplars.json` once human-reviewed.
- **Codex (`wip/codex-lj-ws5`):** Use `syn-ws5-heic-container-01.heic` and `syn-ws5-rotated-90-01.png` for web/mobile upload & confirmation tests.
