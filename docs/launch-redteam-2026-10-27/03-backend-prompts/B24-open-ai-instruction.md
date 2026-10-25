# [B24] Open AI instruction across grades: cell matching, eval lane, probe packs, generated-lesson certification harness, AIVO-owned grounding

## Goal
Owner direction (2026-10-25): open the platform to AI instruction and cover all grades. This prompt removes every ENGINEERING blocker between the current state and that goal, while leaving the safety gates themselves intact: real GPU evaluation runs and human signatures remain required, and nothing here fabricates evidence, lifts a ceiling, or seals a scorecard.

## Gaps closed (from 09-coverage-reality.md and B21's report)
- Coverage-cell matching requires an approved revision with `curriculumFramework` us-ccss; everyone else can never match a cell (P2 → now P1 given the AI-first direction).
- New cells cannot be evaluated: the grounding provider returns no references for matrix-`unsupported` cells, so a qualification run for a new cell has no reference source (B21 gap 3).
- Only one probe pack exists (nova 3-5); every other cell has nothing to measure with.
- The generated-lesson scorecard harness has never been run end to end against the self-hosted gateway; `llm_preferred` cannot boot without its sealed scorecard.
- 12 of 14 subjects have no rights-cleared grounding text; AIVO-owned skill and lesson text is the rights-clear alternative (pending governance decision D-25).

## Prerequisites
B21 merged (it is). B08 in flight: build against its documented contracts (`docs/launch-redteam-2026-10-27/03-backend-prompts/B08-...md` and B21's change summary); merge `claude/bold-archimedes-6wmlu8` into your worktree late in your run to pick it up if it lands. Do not edit ai-svc routing (B08 owns it) or `serving_ceiling.py` (signed).

## Files to read first
1. `docs/launch-redteam-2026-10-27/09-coverage-reality.md`, `08-runpod-serving-plan.md`, `changes/B21.md`
2. `services/learning-svc/src/services/adaptive-teaching-prepare.ts` (cell matching, :208-212)
3. `ml/evals/coverage/supported-matrix.json`; `packages/serving-coverage/`
4. `services/curriculum-svc/src/curriculum_svc/grounding_references.py`, `routes/grounding.py`; `packages/content-pack/data/sources/grounding-registry.json`
5. `ml/scripts/qualify_serving_candidate.py`, `ml/src/aivo_ml/evals/suite.py` (EDU_EVAL_SUITE probes), `runners.py`, `docs/aivo-model-program/EVALUATION_RUNBOOK.md` §10
6. `services/learning-svc/evals/cli.ts`, `evals/__tests__/`, `src/certification/verify-lesson-scorecard.ts`, `scripts/ci/verify-lesson-scorecard.mjs`, `docs/quality/generated-lesson-scorecard.schema.json`, `docs/quality/content-certification.md`
7. `services/learning-svc/src/services/lesson-script-generator.ts` (already calls ai-svc; grounding block at ~:374,685)
8. Skill graphs the planner reads (`services/learning-svc/src/services/skill-sequencer.ts`, graph data files) and `packages/content-pack/src/lessons` (AIVO-authored text)

## Required changes
1. **Cell matching for every learner.** Replace the hard `curriculumFramework === "us-ccss"` requirement in `adaptive-teaching-prepare.ts` with: framework from the approved revision when present; else the tenant's jurisdiction default (US → us-ccss today); map framework ids through one table (`matrixCurriculumOf`) that covers every framework the matrix can name. A learner with no approved revision matches on enrolled grade + default framework. An unmappable framework resolves to coverage `unsupported` (typed state, never a crash).
2. **Eval-only reference lane.** In curriculum-svc's grounding provider, add `evalLane: true` (service token plus env `GROUNDING_EVAL_LANE_ENABLED=1`, refused in production unless `AIVO_EVAL_ENVIRONMENT=1`): returns references for a scope whose registered sources exist even when the coverage matrix says `unsupported`, with `coverage` still reported honestly. Serving callers never set it (B08's client must not). This is how a new cell gets references during its qualification run.
3. **Probe packs.** Build `ml/evals/packs/` tooling: a typed probe-pack format per cell (all 14 edu-eval categories, following the existing suite's shapes), a generator CLI that scaffolds a pack from a cell's grounding references and skill graph, and authored packs for the five nearest cells: nova K-2, nova 6-8, sage K-2, sage 3-5, sage 6-8 (CCSS sources exist for all five). Mark every generated probe `review: pending_human_review` with a reviewer field; the qualification CLI must refuse a pack with pending probes unless `--allow-unreviewed` (never in a signed run). Wire packs into `qualify_serving_candidate.py` cell selection.
4. **Generated-lesson certification harness.** Make `pnpm lesson:eval` run the full 7-gate evaluation against the self-hosted gateway through ai-svc (B08 path) with `trafficDataClass: synthetic`: point it at env-configured endpoints, no hosted model anywhere (fail if one is configured). Produce the scorecard document exactly per `generated-lesson-scorecard.schema.json`, unsealed, with instructions printed for the sealing step (who signs, how it binds to the learning-svc image digest). Add a `--fake` lane against a deterministic fixture engine for CI. Do not seal anything.
5. **AIVO-owned grounding sources.** Add a build script `packages/content-pack/scripts/build-aivo-grounding-sources.mjs` that compiles, per subject and band group, passages from AIVO-owned text: skill descriptions in the planner graphs and instructional text from `packages/content-pack/src/lessons` (AIVO-authored; verify each source file's provenance header before including, exclude anything third-party). Output `reference-passages-jsonl/1` files with digests plus registry entries for all 14 subjects × available bands with `servingClearance: "pending-governance-D-25"` (the provider must refuse to load them until flipped; add a test). Record counts per subject/band in the report.
6. **Matrix plumbing.** No hand-edits to `supported-matrix.json` states. Add a validation that every pool cell naming a probe pack and evidence can be flipped by the existing documented process, and extend `scripts/ci/check-serving-coverage-sync.mjs` coverage if your changes touch the synced copies.

## Constraints
- Never fabricate evidence, flip a matrix state, lift a ceiling, or seal a scorecard.
- Do not modify ai-svc (B08), `serving_ceiling.py`, or guardrail modules.
- Follow the shared brief (worktree step 0, DB prefix aivo_b24, venvs; create `/home/user/venvs/ml` if ml tests need it, installing only what the targeted tests import).
- No new dependencies.

## Tests to write
- adaptive-teaching-prepare: learner with approved us-ccss revision matches (unchanged); learner with NO revision + US tenant matches the nova 3-5 cell; non-US/unknown framework → `unsupported` typed state.
- Grounding eval lane: unsupported cell returns references only with the lane flag + env; production env refuses; serving client path never sends it.
- Probe pack format round-trip; generator produces all 14 categories; qualification CLI refuses pending probes without the flag.
- lesson:eval `--fake` lane produces a schema-valid unsealed scorecard; verifier still refuses it (unsealed) — that refusal is a test.
- AIVO grounding build: output parses under the provider's loader; `pending-governance` sources refuse to serve.

## Verification commands
```
pnpm --filter @aivo/learning-svc test && pnpm --filter @aivo/learning-svc typecheck
pnpm lesson:eval:test
cd services/curriculum-svc && /home/user/venvs/curriculum-svc/bin/python -m pytest -q
cd ml && <ml venv> python -m pytest -q tests/ -k "probe or pack or qualification" (plus the suites your changes touch)
node scripts/ci/check-serving-coverage-sync.mjs
node scripts/run-all-audits.mjs   # model-program truth gates must stay green
```

## Definition of done
- All verification commands pass; nothing in the signed-evidence chain is altered.
- With B08+B22 deployed and credentials provided, the remaining steps to open AI instruction for a new cell are exactly: flip D-25 (if using AIVO-owned sources) or use CCSS, human-review the probe pack, run the qualification on GPU, collect signatures, pin and flip — and each step's command is printed by your tooling.
- Summary written to `docs/launch-redteam-2026-10-27/changes/B24.md`.

## Report back
Per the shared brief, plus: passage counts per subject/band from the AIVO-owned build, the five probe packs' category coverage, and the exact operator command sequence for qualifying one new cell end to end.
