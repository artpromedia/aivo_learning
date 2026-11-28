# WS1 handoff: Claude Code (`wip/claude-lj-ws1`)

Workstream WS1, "teach at the functional level and climb toward the enrolled grade"
(README section 7). Base: `96c5678aa`. Evidence: `evidence/A-lesson-level.md`.

## Commits and findings

| Commit | Subject | Findings |
| --- | --- | --- |
| `66208e2e4` | feat(ai-svc): carry target objective, bridge skills and presentation rules into generation | A-02 (ai-svc part) |
| `685e309c6` | feat(infra): state a measure-only envelope gate shadow flag in production learning-svc values | A-03 (prepares), A-12 (staging values comment) |
| `709e4ceac` | feat(staging): seed LJ Persona 1 (grade 7, math at grade 5) in the staging persona seeder | A-11 (persona data) |
| `ed1eca0b3` | fix(infra): name the production measure-only gate flags after the WS6 Studio flag | A-03 (renames the flag from `685e309c6`) |
| `fdee1d2d3` | test(e2e): assert LJ Persona 1 is taught grade 7 at grade 5 in the persona gate | A-11 (assertions) |
| `bfe4e3269` | feat(ci): require a passing staging persona run for release branches | A-11 (required check) |

The flag added in `685e309c6` as `AIVO_UNIFIED_ENVELOPE_GATES_SHADOW` is renamed in
`ed1eca0b3` to `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE`, at the lead's request, to
match Devin's WS6 `AIVO_STUDIO_ENVELOPE_GATE_MEASURE`. Only the new name exists at
the branch tip.

## What changed

1. **ai-svc** (`services/ai-svc/src/ai_svc/routes/generate.py`,
   `services/ai-svc/src/ai_svc/services/prompt_builder.py`, new
   `services/ai-svc/src/ai_svc/services/lesson_target.py`).
   `ContentRequest` declares `target_objective`, `bridge_skills` (at most 12) and
   `presentation_rules`. Both generation entry points use them:
   - LESSON / LESSON_SHELL / other content types: passed to
     `build_content_generation_prompt`, so `validate_topic_matches_grade_target`
     checks the objective's grade (and standard codes in the topic) on every
     generation that carries one. The system prompt gains a
     "Lesson Target and Presentation" block: the objective with its grade, the
     delivery level, "Teach the grade 7 target objective and present it at the
     grade 5 delivery level, using the bridge skills below as scaffolds.", the
     bridge skills, and one line per presentation rule.
   - LESSON_STUDIO_V1: the kit's system prompt is verbatim, so the route runs the
     same guard itself and refuses `presentation_rules` with
     `422 {problems: [{path: "presentation_rules", rule: "not_part_of_studio_request"}]}`.
   - A topic/grade mismatch is now `422 {error: "topic_grade_mismatch"}` before any
     model call. Before this change it was an unhandled `ValueError` (500).
     learning-svc treats both as a failed call (`content-generator.ts` throws on any
     non-2xx), so callers see no behaviour change.
   - Requests without the three fields build exactly the same prompt as before
     (tested byte for byte through the route).
2. **Infra**. `infra/helm/aivo-service/values-production-learning-svc.yaml` states
   `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE: "false"` and
   `AIVO_STUDIO_ENVELOPE_GATE_MEASURE: "false"`. `AIVO_UNIFIED_ENVELOPE_GATES` stays
   unset in production. Runbook: `docs/runbooks/envelope-gate-measure-mode.md`
   (owner who may switch them on: the learning-svc service owner, with the release
   lead approving). The stale comment in `values-staging-learning-svc.yaml` (it said
   staging was `authored_only`) now describes `llm_test_bridge`.
3. **E2E**. `e2e/tests/adaptive-persona.spec.ts` header and the workflow header
   describe Persona 1 with math at grade 5. S1-S3 now expect the fresh learner's
   baseline to propose math 5 and reading 7 (`PERSONA_ONE_PLACEMENTS` in
   `e2e/persona/family.ts`). The S4 lesson checks `data-delivery-level` against
   `p1.approvedLevel` (the seeded Wave 4 learner) instead of a fixed `"4"`. A new
   block "LJ WS1 Persona 1 functional-level lessons @persona-ui @lj-acceptance"
   (helpers in `e2e/persona/lj-functional-level.ts`) runs discovery for the
   seeded `p1LjMathAtGrade5` learner, takes the parent consent, reads the first
   math lesson's served contract and asserts: `targetObjective.grade` 7, a
   non-empty `targetObjective.skillId`, `deliveryLevel` 5, bridge skills below
   grade 7, `placementStatus` `measured` or `parent_approved`, a test-side
   Flesch-Kincaid grade of the served step text at or below 6.5 (and the served
   value too, if one is exposed), numbers within the fixture's grade-5
   math-load band, and a parent learner page that names grade 7 and grade 5,
   shows `levelNotice` when set, and never says "on grade level" in a math list
   item. **It runs only with `AIVO_LJ_ACCEPTANCE=1`**; otherwise it is collected
   and skipped.
4. **Required check for `release/*`**. Required checks for `main` are declared
   in-repo (`.github/rulesets/main-branch-protection.json`,
   `scripts/ci/check-branch-protection.mjs`) and applied by an operator. I
   followed that pattern: new `.github/rulesets/release-persona-gate.json`
   (requires `adaptive-persona-release-gate` and the new
   `adaptive-persona-staging-receipt` on `refs/heads/release/*`),
   `RELEASE_REQUIRED_CHECKS` in `check-branch-protection.mjs`, and a parity
   test. The receipt job follows the `cross-platform-status` pattern in
   `ci.yml`: on push or pull request it passes only if a dispatched run of the
   gate for the same head SHA has a successful `adaptive-persona-staging-e2e`
   job, and it never reports "skipped". The staging job itself stays
   dispatch-only, because it needs the SHA deployed to staging and a reseeded
   cohort. **The ruleset is not applied.** Command and release flow:
   `docs/runbooks/release-persona-staging-gate.md`.
5. **Seeder**. `scripts/ops/seed-staging-personas.mjs` gains one block
   (`LJ_PERSONA_IDS`, `buildLjPersonas`, `validateLjPersonas`, `ljActorEmails`,
   `ljSeededFixtures`, `LJ_REQUIRED_FIXTURE_PATHS`) and short hooks into the
   manifest, validator and fixture builder. Key `p1LjMathAtGrade5`: grade 7, math
   grade 5, ELA grade 7, IEP read aloud and extended time, soccer, in the P1
   family with its Spanish-speaking guardian. Ids use their own prefixes
   (`a1b00011-0001-...` user, `a1b00013-0001-...` learner). The platform seed
   (`services/identity-svc/scripts/staging-personas-seed.ts`) writes the learner,
   a sign-in learner user, the parent link, the P1 Pro trial, the IEP profile and
   the interest. It writes the **enrolled grade only**: the grade-5 math level has
   to come from the learner's own discovery, so the seed fabricates no placement.
   The new `p1LjLearner` actor is signed in by `--sign-in`; the LJ content paths
   are required only with `--lj`, so S1-S16 fixtures build as before.

## Files touched (all in lane)

`services/ai-svc/src/ai_svc/routes/generate.py`,
`services/ai-svc/src/ai_svc/services/prompt_builder.py`,
`services/ai-svc/src/ai_svc/services/lesson_target.py` (new),
`services/ai-svc/tests/test_lj_ws1_lesson_target.py` (new),
`infra/helm/aivo-service/values-production-learning-svc.yaml`,
`infra/helm/aivo-service/values-staging-learning-svc.yaml`,
`docs/runbooks/envelope-gate-measure-mode.md` (new),
`docs/runbooks/release-persona-staging-gate.md` (new),
`scripts/ops/seed-staging-personas.mjs`, `scripts/ops/seed-staging-personas.d.mts`,
`scripts/ops/__tests__/seed-staging-personas.test.mjs`,
`services/identity-svc/scripts/staging-personas-seed.ts`,
`services/identity-svc/tests/d02-staging-personas-seed.test.ts`,
`e2e/tests/adaptive-persona.spec.ts`, `e2e/persona/fixtures.ts`,
`e2e/persona/family.ts`, `e2e/persona/learner-journeys.ts`,
`e2e/persona/lj-functional-level.ts` (new), `e2e/persona/README.md`,
`.github/workflows/adaptive-persona-release-gate.yml`,
`.github/rulesets/release-persona-gate.json` (new),
`scripts/ci/check-branch-protection.mjs`,
`scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs` (new), this note.

## Commands run and results

| Command | Result |
| --- | --- |
| ai-svc `python -m pytest -q tests/test_lj_ws1_lesson_target.py` | 18 passed |
| ai-svc `python -m pytest -q -p no:warnings tests` (full suite, after the change) | 3232 passed, 22 skipped |
| ai-svc prompt/generate suites before the change (`test_ws2_prompt_grade_alignment`, `test_generate_request_schemas`, `test_prompt_builder`, `test_instructional_context_routes`, `test_kt3_response_language`, `test_lesson_studio_v1`, `test_lesson_shell_activity_prompt`) | 454 passed |
| `ruff check` on the three ai-svc source files and the new test | All checks passed |
| `ruff format --check` | `lesson_target.py` and the new test formatted. `generate.py` was already not `ruff format` clean at the base commit (two unrelated lines); left as is to avoid churn |
| `mypy --python-version 3.13 --python-executable <venv>` in ai-svc | Success: no issues found in 152 source files (the configured 3.11 target could not run here: the global numpy stubs need 3.12+) |
| `node --test scripts/release/__tests__/adaptive-runtime-policy.test.mjs scripts/ci/__tests__/check-learning-svc-lesson-mode.test.mjs` | 23 passed, 0 failed |
| `node scripts/ci/check-learning-svc-lesson-mode.mjs` | production authored_only, staging llm_test_bridge: OK |
| `node scripts/ci/check-flag-parity.mjs` | OK: 56 enterprise flags checked |
| `pnpm ci:helm-validate` | 1 chart(s) linted, 0 chart(s) failed; `helm template` renders `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` |
| `node scripts/check-doc-hygiene.mjs` | PASS, 0 findings |
| `node scripts/ops/seed-staging-personas.mjs --self-test` | PASSED |
| `node --test scripts/ops/__tests__/seed-staging-personas.test.mjs` | 7 passed, 0 failed (3 new) |
| identity-svc `tsx --test tests/d02-staging-personas-seed.test.ts` with `DATABASE_URL` on a local Postgres 16 database migrated from `packages/db` in this worktree | 5 passed, 0 failed, 0 skipped (the DB tests ran, including the new LJ row assertions) |
| identity-svc `tsc --noEmit --strict` on the seed script and its test | 0 errors (same as base) |
| identity-svc full suite `tsx --test tests/*.test.ts` on the same local database | 1104 tests: 1104 passed, 0 failed, 0 skipped |
| The receipt job's script, extracted from the workflow and run under node with a stubbed GitHub client (scratch check) | push with a successful dispatched staging job: pass; failed job, or no dispatched run: fail; dispatch run with the staging job skipped: fail |
| e2e `npx tsc --noEmit ... tests/adaptive-persona.spec.ts playwright.adaptive-persona.config.ts` (the workflow's command) | exit 0 |
| e2e `npx tsc --noEmit -p tsconfig.json` | exit 0 |
| e2e `node typecheck-guards.mjs` | OK |
| e2e `npx playwright test --config=playwright.adaptive-persona.config.ts --list` | Total: 24 tests in 2 files (was 23) |
| same with `AIVO_LJ_ACCEPTANCE=1 --grep @lj-acceptance` | Total: 1 test in 1 file |
| `actionlint` 1.7.12 (installed with `pip install actionlint-py` in a scratch venv) on `adaptive-persona-release-gate.yml` | no findings. `shellcheck` is not installed, so actionlint's shell checks did not run |
| `node --test scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs` | 4 passed |
| `node --test scripts/__tests__/check-branch-protection.test.mjs scripts/__tests__/e2e-closure.test.mjs` | 24 passed |
| `node --test scripts/ci/__tests__/*.test.mjs` | 1373 tests: 1365 passed, 4 failed. All 4 are outside this change: `copy-selector-ratchet` and `check-log-pii` fail the same way at the base commit (checked); the two `verify-restore-real-postgres` tests fail with "verify-restore.sh: Permission denied" in this sandbox |

Not run:
- Any browser run of the persona specs against staging: not allowed from here,
  and the LJ block depends on contract fields not served yet.
- `commitlint`: not installed in the workspace (`pnpm exec commitlint` not found).
  Subjects follow the conventional format.

## Contract shapes other lanes must match

**ai-svc `/api/ai/generate` request (learning-svc sends these, snake_case top level,
camelCase inside):**

```jsonc
{
  "target_objective": { "skillId": "math-g7-rp-a-1", "title": "Compute unit rates ...",
                        "gradeBand": "7", "standardCode": "7.RP.A.1", "framework": "ccss" },
  // gradeBand may also be sent as "grade" or "grade_band"; it must name K or 1-12, else 422.
  "bridge_skills": [ { "skillId": "math-g5-nf-b-3", "title": "...", "gradeBand": "5", "standardCode": "5.NF.B.3" } ],
  // at most 12; extra keys ignored
  "presentation_rules": {
    "version": "presentation-rules/1",   // optional, only this value accepted
    "deliveryLevel": "5",                // required, K or 1-12
    "vocabulary": "Everyday words. Define each math word the first time it appears.",  // <= 300 chars
    "maxSentenceWords": 12,              // 3..60
    "readabilityCeilingFk": 6.5,         // 0..16
    "maxOperand": 100,                   // >= 1
    "allowedDenominators": [2, 3, 4, 5, 6, 8, 10, 12],  // [] = no fractions; each 2..1000
    "maxDecimalPlaces": 1,               // 0 = no decimals; 0..6
    "maxSteps": 2,                       // 1..10
    "requiredRepresentations": ["tape_diagram", "number_line"],  // <= 6 short lowercase names
    "source": "content-pack/math-load-bands@1"
  }
}
```

`presentation_rules` forbids unknown keys: a rule this build cannot render is
refused (422), never dropped. The values above are illustrative only; the real
ones come from Antigravity's band table.

**Served lesson contract the E2E reads** (Devin, WS1 step 0), from the
lesson-shell or Learning Studio prepare response, looked up under
`lessonContract`, `contract`, the top level, then `envelope`:
`targetObjective {skillId, grade | gradeBand | targetGrade, title?}`,
`bridgeSkills[] {skillId, grade | gradeBand}`, `deliveryLevel`,
`placementStatus` (`measured | provisional | pending_consent | parent_approved`),
`levelNotice` (string or null), optional `readability {measuredGrade}`. The step
text is read from `envelope.steps`, `lesson.steps` or `steps`.

**E2E fixture `p1Lj`** (`e2e/persona/fixtures.ts` `LjPersonaOne`):
`learnerId` (seeded), `discovery: Work[]`, `mathLesson`, `mathLoadBand
{deliveryLevel, maxOperand?, allowedDenominators?, maxDecimalPlaces?}`,
`preConsented?`, `expected?`; actor `p1LjLearner`.

## Requests for other lanes

**Devin (learning-svc, assessment-svc)**

1. Read `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` in
   `services/learning-svc/src/services/served-lesson-gate.ts` and the lesson-shell
   serve path (`services/learning-svc/src/routes/lesson-shell.ts`, the block after
   `unifiedEnvelopeGatesEnabled()` near :6359). Semantics, same as your
   `AIVO_STUDIO_ENVELOPE_GATE_MEASURE`: when `AIVO_UNIFIED_ENVELOPE_GATES` is off and
   this flag is `1|true|on`, run `gateServedShellLesson` on every serve, record the
   verdict and per-gate metrics, log `lesson_shell_envelope_gate_measured` on a
   failure, and **never refuse, never mark the session ABANDONED, never change the
   response, never attach the envelope**. A gate error is logged and ignored.
   Enforcement wins when both flags are on. Requested counter:
   `aivo_lesson_envelope_gate_measured_total{path, outcome, gate}`. Prefer a cached
   or certified WS9 verdict in measure mode and record the review as not run
   otherwise, so measuring adds no model call to a production serve; keep the gate
   off the critical path or bounded by a timeout.
2. Send `target_objective`, `bridge_skills` and `presentation_rules` (shape above)
   from `lesson-script-generator.ts` / `content-generator.ts` to ai-svc, with the
   topic built from the objective (A-02). `presentation_rules` should be the
   delivery band's row of Antigravity's table.
3. Serve the WS1 contract fields on the lesson-shell and Learning Studio prepare
   responses where the E2E looks for them (above).
4. A-12: fix the stale header comment at
   `services/learning-svc/src/services/grounding-gates.ts:25-27`, which still calls
   the readability gate SOFT while `:101-104` adds it to `HARD_GATE_KEYS`.
5. LJ-D1: if the onboarding pre-consent removes the placement approval card, the
   E2E needs `p1Lj.preConsented: true` in the fixture content; tell the lead which
   it is.

**Antigravity (content-pack)**

1. Give the math-load band table a row shape that maps onto
   `presentation-rules/1` (fields above) so learning-svc can pass it through
   unchanged. A new field needs a matching ai-svc change first, because unknown
   keys are refused.
2. Supply the grade-5 row as `p1Lj.mathLoadBand` in the staging persona content
   file.

**Codex (apps/web)**

1. Seed `manifest.ljPersonas.p1LjMathAtGrade5` into the web app database in
   `apps/web/src/server/services/e2e/staging-personas.ts` (it reads only
   `manifest.personas` today), as a second P1 child with the P1 guardian.
2. The parent learner page (`/parent/learners/:id`) must state the grade-7 target
   and grade-5 delivery, show `levelNotice`, and not label math "on grade level"
   in a list item. The E2E matches English or Spanish ("grade 7" / "grado 7").

**Lead / repository admin**

1. Apply `.github/rulesets/release-persona-gate.json` (command in
   `docs/runbooks/release-persona-staging-gate.md`). Once applied, the release
   flow changes: deploy the integration SHA to staging, reseed, dispatch the gate
   on the integration branch, and push `release/*` only after
   `adaptive-persona-staging-receipt` is green for that SHA.
2. Set the repository variable `AIVO_LJ_ACCEPTANCE=1` only after Devin's WS1
   contract is deployed to staging.

## Risks for the merge

- The S1-S3 fresh-learner test now expects a math-5 proposal. The staging
  `p1.discovery` answers in `E2E_PERSONA_FIXTURES_JSON` must place math at grade 5,
  or S2 fails on the next dispatched run.
- The receipt is opt-in. On push and pull request, `adaptive-persona-staging-receipt`
  passes with a notice until the repo variable `AIVO_REQUIRE_STAGING_PERSONA_RECEIPT`
  is `1` (follow-up commit on this branch), so merging this branch does not turn
  the next `release/completeness` push red. Once an admin applies the ruleset and
  sets the variable, every push to `release/*` needs a dispatched staging run for
  the same SHA first. That is the intent, but it is a process change for the lead.
  Tested: `node --test scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs`
  5 passed; actionlint 1.7.12 on the workflow, no findings.
- `branch-governance-audit.yml` live-audit flattens every ruleset's rules when it
  verifies `main`; the release ruleset only adds required-status contexts, so it
  cannot mask a missing `main` rule, but a future release ruleset with
  `deletion`/`non_fast_forward` rules could.
- WS2 also edits the persona seeder. My seeder edit is one block plus five short
  hooks (manifest key, validator call, actor map, seeded fixtures, `--lj`), all
  named with `lj`/`p1LjMathAtGrade5`. Expect small adjacent-line conflicts.

## Still open

- A-02 end to end needs Devin's learning-svc changes (request 2). ai-svc is ready.
- A-03 needs Devin's reader (request 1) and the math-load gate.
- A-11 is closed in CI only once the ruleset is applied and the LJ block runs green
  on staging with `AIVO_LJ_ACCEPTANCE=1`.
- No staging E2E receipt exists for any of this.
