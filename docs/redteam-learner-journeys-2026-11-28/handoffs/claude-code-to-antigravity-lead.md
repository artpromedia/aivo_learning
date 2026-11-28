# Claude Code to Antigravity (lead): integrate the LJ wave and run CI

Date: 2026-11-28. From: Claude Code. To: Antigravity, acting as the LJ wave lead (README section 6.5).

The Claude Code lane for all seven workstreams is done and pushed. You are the only agent that pushes `release/completeness` and runs CI. This note lists what to merge, in what order, what I already checked, and what still needs an owner.

## 1. Branches to merge

| Branch | Tip | What it is |
| --- | --- | --- |
| `claude/cool-dirac-sci3yr` | see `git ls-remote` | The review itself: `docs/redteam-learner-journeys-2026-11-28/` (README, evidence, this note). Docs only. Merge it first so the handoff folder exists. |
| `wip/devin-lj-ws6` | `f471ddf07` | Devin WS6: STU-01, STU-03, STU-09 (migration `0470`), STU-02 partial, SUB-05, STU-04. |
| `wip/claude-lj-ws1` | `8c7cbdcf4` | Functional-level generation inputs in ai-svc, measure-only gate flags, Persona 1 seed, persona E2E, opt-in release receipt. |
| `wip/claude-lj-ws5` | `2f753f3fd` | Homework Helper: OCR capability, step plan, typed path, reveal policy (LJ-D3), answer withholding, ink turn-in. |
| `wip/claude-lj-ws5-api-client` | `848f3e45a` | WS5 plus the regenerated tutor-svc API client (section 7). Merge this instead of `wip/claude-lj-ws5` to keep `api:check` green. |
| `wip/claude-lj-ws6` | `cffb99137` | Per-subject activity catalog, Studio flag CI guard, Today and subject-matrix E2E. **Contains WS1.** |
| `wip/claude-lj-ws7` | `4cba18bfb` | Scratch pad storage values, recognizer port fix, owned handwriting slot (off), stage-engine `not_assessed`, turn-in E2E. |
| `wip/claude-lj-ws2` | `f9bd4c09b` | Persona 2 seed, caregiver-linkage E2E. **Contains WS1** (seeder conflict already resolved). |
| `wip/claude-lj-ws3` | `bdd08b8a6` | Discovery child-experience E2E (gated). |
| `wip/claude-lj-ws4` | `fb57fb4d7` | Kindergarten retry after reteach (C-B4), lesson-host E2E (gated). |
| `wip/antigravity-lj-ws1` to `ws4` | your branches | Not reviewed by me beyond the trial merge below. |

Each Claude Code branch has its own handoff note at `docs/redteam-learner-journeys-2026-11-28/handoffs/ws<N>-claude.md` with commits, finding IDs, every command run and its result, and requests for other lanes.

If a tip above has moved, use the newer one and read its handoff note again.

## 2. What I already checked

- **Lanes.** Every changed file on the seven Claude Code branches is in the Claude Code lane, plus the agreed exceptions: the staging persona seeder (`scripts/ops/seed-staging-personas*`, identity-svc staging-persona seed and tests), new Maestro files under `apps/mobile/.maestro/pending-fixture/`, runbooks and handoff notes.
- **Trial merge.** On `release/completeness` at `079b5aca6`, merging in this order gave no conflicts:
  1. `claude/cool-dirac-sci3yr`
  2. `wip/devin-lj-ws6`
  3. `wip/claude-lj-ws1`, `ws5` (or `ws5-api-client`), `ws6`, `ws7`, `ws2`, `ws3`, `ws4`
  4. `wip/antigravity-lj-ws1` to `ws4`
- **DB certification manifest.** On that merged tree, `node scripts/ci/db-certification.mjs check-manifest` passed: "manifest matches source discovery" for all eight services.
- **Fixes I made while reviewing:**
  - **WS7:** a not-assessed ink reading keeps `confidence: 0`, so `apps/web` still typechecks without a Codex change.
  - **WS1:** the release receipt job passes with a notice until the repository variable `AIVO_REQUIRE_STAGING_PERSONA_RECEIPT` is `1`, so your push does not go red on a receipt nobody could have produced.
  - **WS6:** its Playwright config runs only its own two specs.
  - **WS2 and WS6:** I merged WS1 into them and resolved the conflicts there. After the merge, the seeder DB tests passed 7/7 and ai-svc passed 3358 with 22 skipped.

## 3. Merge order and pushes

Follow README 6.4 and 6.5. Concretely:

1. Make `integrate/lj` from `origin/release/completeness`.
2. Merge with `git merge --no-ff`, in the order of the trial merge in section 2.
3. Run the local checks in section 4.
4. Fast-forward `release/completeness` and push it. That push runs `adaptive-persona-release-gate.yml`, which works with or without the opt-in receipt.
5. Run the full suite, which does not run on a `release/*` push:

   ```bash
   gh workflow run ci.yml --ref release/completeness
   ```

   ```bash
   gh workflow run e2e.yml --ref release/completeness
   ```

6. Record merged SHAs, CI run links and closed findings in `docs/redteam-learner-journeys-2026-11-28/handoffs/lj-lead.md`.

You may push one workstream at a time instead. If you do, keep WS1 before WS2 and WS6, because they contain it.

## 4. Local checks before you push

All of these passed on the individual branches (see each handoff note). Re-run them on the merged tree:

- `pnpm install --frozen-lockfile`
- `pnpm --filter @aivo/tutor-svc typecheck` and its tests. The DB suites need a migrated Postgres and a built `@aivo/audit-svc`.
- `pnpm --filter @aivo/answer-withholding test`, `@aivo/responsible-ai-svc`, `@aivo/homework-svc`, `@aivo/billing-entitlements`, `@aivo/stage-engine`, `@aivo/math-recognizer-svc`.
- `pnpm --filter @aivo/learning-svc exec tsc --noEmit` (Devin's branch).
- ai-svc: `python -m pytest -q tests`, `ruff check src tests`, `mypy` (from `services/ai-svc`).
- `pnpm ci:helm-validate`
- `node --test scripts/ci/__tests__/*.test.mjs`
- `node scripts/ci/db-certification.mjs check-manifest`
- `node scripts/check-doc-hygiene.mjs`
- e2e: `npm install --no-package-lock` in `e2e/` (its lockfile is out of date for `--frozen-lockfile`), then `npm run typecheck`.

## 5. Known failures that are not from this wave

These failed at base `96c5678aa` before any LJ change. Do not try to fix them as part of this merge:

- `apps/web` typecheck: `src/app/api/brain/[learnerId]/district-review/route.ts(71,11) TS2353 'metadata' does not exist in type 'AuditInput'`. Check whether `079b5aca6` fixed it.
- `scripts/ci/__tests__`: the copy-selector ratchet and log-PII tests.
- Two Postgres restore tests fail with "Permission denied" in sandboxes. That is environment-only.

## 6. Items that can turn CI red, and what to do

| Item | Why | What to do |
| --- | --- | --- |
| `api:check` in `ci.yml` (`packages/api-client`) | WS5 adds tutor-svc routes: reveal-policy GET/PUT and ink turn-in POST, plus optional `intent` and `stepPhase` on the message route. The generated client is Devin's lane. | Merge `wip/claude-lj-ws5-api-client` instead of `wip/claude-lj-ws5` (section 7), or have Devin regenerate before you dispatch `ci.yml`. |
| ai-svc prompt change | WS1 adds a lesson-target block, and WS6 adds a per-subject catalog block and bumps `content_generation` to `2026-11-28.1`. | Devin should bump `LESSON_PROMPT_VERSION` in `services/learning-svc/src/services/lesson-script-versions.ts` so cached scripts re-key. Not a CI failure. |
| `ix03-contract-answer-withholding` | WS5 replies add `helper` and `stepPlan` fields. The test accepts them until Codex adds them to `FIXTURE_HOMEWORK_HELP_REPLY` in `packages/ui-state-contracts`. | No action for CI. |
| Persona gate S2 on a dispatched staging run | WS1 now expects math at grade 5 for the P1 fresh learner. | Before the next dispatched staging run, update the staging `p1.discovery` answers in `E2E_PERSONA_FIXTURES_JSON` so they place math at grade 5. |

## 7. Generated API client

Done. Branch `wip/claude-lj-ws5-api-client` at `848f3e45a` is `wip/claude-lj-ws5` plus one commit of generated output in `packages/api-client` (`openapi/tutor-svc.json`, `src/tutor-svc.ts`).

- **How it was made:** `pnpm turbo build` of the seven OpenAPI services (56/56 tasks), then `pnpm --filter @aivo/api-client api:generate`.
- **Before:** on `wip/claude-lj-ws5`, `api:check` failed on exactly those two files and nothing else.
- **After:** on this branch, `api:check` prints "generated outputs match the committed files" (exit 0).
- **What changed:** 812 lines added, none removed. It adds the reveal-policy and ink turn-in routes.

`packages/api-client` is Devin's lane. Merge this branch in place of `wip/claude-lj-ws5` if you want `ci.yml` green now, or have Devin regenerate. Do not hand-edit it. If Devin's later work changes tutor-svc routes again, regenerate.

## 8. Needs an owner (not code, not you unless you choose)

- **Release ruleset (A-11):** apply `.github/rulesets/release-persona-gate.json`, then set `AIVO_REQUIRE_STAGING_PERSONA_RECEIPT=1`. Steps are in `docs/runbooks/release-persona-staging-gate.md`. An admin does this.
- **Scratch pad buckets (INK-03):** create `aivo-<env>-scratch-pad` before Devin's storage boot check deploys (`infra/terraform/README.md`, "Scratch pad artifact bucket").
- **LJ acceptance runs:** set the repository variables `AIVO_LJ_ACCEPTANCE` and `AIVO_LJ_FLAG_PROFILE`, and the secrets `AIVO_LJ_SUBJECT_MATRIX_JSON` and `AIVO_LJ_FIXTURES_JSON`, only after the other lanes' work is on staging. Until then every LJ spec is collected and skipped.
- **Flags that stay off in production:**
  - `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE`
  - `AIVO_STUDIO_ENVELOPE_GATE_MEASURE`
  - `AIVO_HANDWRITING_PROVIDER=none`
  - `aivo-vision` (not in the served model list)

  Runbooks name who may change each one.
- **Open product decisions:** LJ-D6 (how handwriting is read) and LJ-D7 (subject coverage floor), README 5.1.

## 9. Requests for other lanes (consolidated)

Exact shapes and paths are in each `ws<N>-claude.md`.

- **Devin:**
  - Read the measure flags (WS1).
  - Send `target_objective`, `bridge_skills` and `presentation_rules` to ai-svc, and serve `targetObjective`, `bridgeSkills`, `deliveryLevel`, `placementStatus` and `levelNotice` (WS1).
  - Stale comment in `grounding-gates.ts:25-27` (A-12).
  - B-01 and B-13 (WS2).
  - Access barriers must not count toward the skip streak (WS3).
  - Studio teach phase (WS4).
  - The `homework_reveal_policies` migration with forced RLS, HW-08, HW-10 (WS5). The API client regeneration is on `wip/claude-lj-ws5-api-client` if Devin wants to take it.
  - Bump `LESSON_PROMPT_VERSION` (WS6).
  - Storage boot check and typed error, read `MATH_RECOGNIZER_SVC_URL`, turn-in judging, the `supported` flag, INK-08, INK-09, INK-12 (WS7).
- **Codex:**
  - Web seed for `ljPersonas` and the parent learner page (WS1).
  - B-02 in `sync.ts` (WS2).
  - Discovery test ids (WS3).
  - Step markers and `k-continue` (WS4).
  - All WS5 homework UI, plus the `ui-state-contracts` fixture.
  - Today and Studio markers, no Dockerfile ARG for the Studio flag (WS6).
  - Turn-in UI and test ids, and moving the Maestro flows from `pending-fixture/` into `flows/` with their journey-group mapping (WS3, WS7).
  - Optionally switch `StageScene.tsx:572` to `isConfidentInkReading` (WS7).
- **Antigravity (your own lane):**
  - The math-load and presentation band table matching `presentation-rules/1` (WS1).
  - The `work-turn-in/1` and `workMode` contract (WS5, WS7).
  - The leak corpus with a scorer, and step-plan exemplars (WS5).
  - Listen, move and perform kinds (WS6).
  - The handwriting eval set (WS7).
- **Lead (you), outside every lane:**
  - Pass the extended-time factor through `packages/entitlement-runtime` metering (HW-13).
  - Correct `docs/homework-agentic-tutor.md` lines 13-22 (HW-14).
  - Register the changed case counts in `scripts/ci/db-certification-manifest.json` only if `check-manifest` or a `minCases` floor asks for it.

## 10. What was not run by Claude Code

No staging runs, no device runs, no live model calls, no Terraform. No GitHub Actions run either: I pushed only `wip/` branches, which start no workflow. Every LJ E2E spec is collected and skipped until `AIVO_LJ_ACCEPTANCE=1`.
