# WS5 handoff: Claude Code (`wip/claude-lj-ws5`)

Homework Helper that tutors and does not do the work. Main lane for WS5.
Base: `96c5678aa`. Decisions implemented: LJ-D3 (reveal off by default,
adult-controlled, verified attempt, logged) and LJ-D4 (photo intake only
while an owned vision model serves; never a hosted model).

## Commits and the findings each closes

| Commit | Subject | Findings |
| --- | --- | --- |
| `9f5939245` | step-0 contracts (`services/tutor-svc/src/lib/homework-contracts.ts`) | contract for HW-01, HW-02, HW-03, HW-05, item 9 |
| `9ddf64410` | answer-withholding: keyless word problems and prose answers | HW-04 (a), (b) |
| `b3a7c36aa` | responsible-ai: independent `homework-disclosure/1` check | HW-04 (c) |
| `afa75c2df` | ai-svc: owned photo-reading availability endpoint | HW-01 (service side) |
| `fe5cf2218` | tutor-svc: step plan, intents, adult reveal policy, capabilities, unadapted storage, 503 cue | HW-01, HW-02, HW-03, HW-05, HW-06 (service side) |
| `aade556fc` | billing-entitlements: extended-time allowance policy | HW-13 (partly, see open items) |
| `683db3547` | homework-svc: correct misleading comments | HW-14 (code comments) |
| `797093af6` | tutor-svc: homework ink turn-in with a learner-confirmed answer | item 9 (WS7 shape), HW-11 (service side, ink) |
| `78a0f07a2` | overlay note, runbook, production tripwire test | HW-01 (ops) |
| `50467ff51` | ai-svc: prompt names the plan step and why / another-way | HW-05 |
| (this note) | handoff | |

## What changed, in plain terms

- **Capabilities (LJ-D4).** ai-svc `GET /api/ai/homework/capabilities`
  reports `ocr: available | unavailable` from the same settings the OCR
  path reads; the test bridge never counts. tutor-svc
  `GET /api/tutors/homework/capabilities` returns `homework-capabilities/1`:
  `ocr`, `ocrReason`, `typedEntry: true`, `revealPolicy`, plus the old
  fields and `pdf: { textLayer: true, scanned: false, maxPages: 10 }`.
  Anything unclear from ai-svc reads as unavailable. Production values
  still have no `aivo-vision`; a test fails if someone adds it without
  updating the test (runbook names who may).
- **HW-02.** A failed adaptation stores `adaptedProblems: []`; the reason
  (`adapter_unavailable`, `adapter_error`, `adapter_empty`, `no_problems`)
  is on the upload response (`assignment.adaptation`) and the version
  provenance. Reads serve the recognized rows (`servedProblemRows`) with
  `adaptation.state: "unadapted"`, so web and mobile keep showing problems.
  The 503 body keeps `cue` and adds `helper` with `consumesHint: false`.
- **HW-05.** `lib/homework-step-plan.ts` carries the moved engine and a
  server-held plan per confirmed question (session start, resume, state,
  every reply as `stepPlan`). A step is done only on the learner's own
  work (three words or more, or a submitted answer, answered by a served
  reply; a turned-in ink completes SOLVE). Turns carry `intent`; only
  `hint` consumes a hint, so "why?" and "another way" leave the ladder and
  reveal eligibility alone. ai-svc's prompt names the step and the request.
- **HW-06.** Typed homework already goes through `upload` with `textInput`
  and now gets the same plan, unadapted handling and tutor; the web switch
  is Codex's.
- **LJ-D3 / HW-03.** Reveal is off unless the learner's parent or a linked
  teacher sets it (`GET/PUT /api/tutors/homework/learner/:learnerId/reveal-policy`,
  never a learner token, audited `TUTOR_HOMEWORK_REVEAL_POLICY_CHANGED`).
  The reveal route answers `409 solution_reveal_off` first. When on, a
  reveal needs an attempt that shows work (a bare "41" or "I got 41" is
  not one). `AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION` unset now means
  `ground_truth`; `off` is an explicit operator opt-out.
- **HW-04.** answer-withholding/1 (TS and Python, one shared fixture):
  cued keys for two-quantity word problems (withholding only, never a
  checking key), an equation on both quantities is the child's problem
  computed, and a deterministic prose layer (`prose_answer_stated`): main
  idea / theme / topic-sentence hand-overs, dictation, composed paragraphs
  on write / explain / why items, a restated sentence of the worksheet
  text (`sourceText`), and most of a prose key's words. tutor-svc passes
  the recognized worksheet as `sourceText` and sends responsible-ai-svc the
  problem, key, choices, rung and learner text. responsible-ai-svc judges
  homework and chat replies with its own `homework-disclosure/1` detector
  (no shared code); lesson content keeps the shared validator.
- **HW-13.** `resolveHomeworkHelperEntitlement({ timeFactor })` and
  `homeworkHelperTimeFactor({ extendedTime, multiplier })` scale a limited
  allowance (time and a half, at most double). Not wired into metering yet.
- **Item 9.** `POST /api/tutors/homework/session/:sessionId/ink/turn-in`
  takes `work-turn-in/1`; judges the confirmed answer against the solver
  or an authoritative key, else `not_checked`; never returns the key.

## Files touched (all in lane)

`packages/answer-withholding/**`, `packages/billing-entitlements/src/homework-helper.ts`,
`packages/billing-entitlements/tests/homework-helper.test.ts`,
`services/ai-svc/**` (routes/homework.py, services/answer_withholding.py,
vision/aivo_ocr.py, vision/ocr_processor.py, three tests),
`services/responsible-ai-svc/**`, `services/homework-svc/**` (comments only),
`services/tutor-svc/**` (package.json export, lib, routes, tests),
`infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml` (comment),
`docs/runbooks/homework-photo-reading-and-reveal-lj-ws5.md` (new), this note.

## Commands run and results

- Failing first: the 12 HW-04 probe and leak cases added to
  `packages/answer-withholding/fixtures/cases.json` before the change:
  `npx vitest run src/__tests__/cases.test.ts` gave `12 failed | 118 passed`.
- `pnpm --filter @aivo/answer-withholding test`: 4 files, 341 passed.
- `pnpm --filter @aivo/responsible-ai-svc test`: 11 files, 88 passed.
- `pnpm --filter @aivo/homework-svc test`: 15 files, 141 passed.
- `pnpm --filter @aivo/billing-entitlements test`: 176 passed, 0 failed.
- ai-svc full suite (`<venv>/bin/python -m pytest -q tests`): 3278 passed,
  22 skipped (baseline before WS5: 3268 passed, 22 skipped).
- ai-svc `ruff check`, `ruff format --check` and `mypy` on every touched
  Python file: clean. (`routes/homework.py` was already not `ruff format`
  clean at base; it was not reformatted.)
- tutor-svc, real Postgres 16 (a private local cluster, all migrations
  applied with `pnpm --filter @aivo/db run db:migrate`),
  `DATABASE_URL=... npx tsx --test tests/*.test.ts`: `# tests 2330`, `# pass 2330`, `# fail 0`, `# skipped 0` (the first full DB run before the last test updates: 2301 passed, 6 failed, all six expected contract changes, since fixed)
- tutor-svc without a database (`pnpm --filter @aivo/tutor-svc test`,
  ordinary skips): `# tests 2123`, `# pass 2009`, `# fail 0`, `# skipped 114` (baseline at base: 2090 tests, 1975 passed, 1 failed for the unbuilt audit-svc dist, 114 skipped)
- `tsc --noEmit` for answer-withholding, responsible-ai-svc, homework-svc,
  billing-entitlements, tutor-svc: clean.
- `pnpm ci:helm-validate`: `1 chart(s) linted, 0 chart(s) failed`.
- `node scripts/check-doc-hygiene.mjs`: `PASS — 0 findings`.
- Baseline note: `tests/e3-homework-problem-session-complete.test.ts` failed
  at base only because `services/audit-svc/dist` was not built locally;
  after `pnpm --filter @aivo/audit-svc build` it passes (5/5).

### Done-when route tests (`services/tutor-svc/tests/lj-ws5-homework-helper-route.test.ts`, 12 passed)

- step plan for a typed word problem: "a typed word problem gets a step
  plan; a step is done only after the learner's own attempt";
- blocked prose leak: "a prose leak is blocked: the main idea is not
  written for the learner" (responsible-ai-svc's own detector, then the
  local prose layer with guardrails off, plus a restated passage sentence);
- blocked keyless numeric leak: "a keyless numeric leak is blocked:
  240 / 4 = 60 never reaches the learner" and the local-only variant;
- reveal refused under the default policy: "a reveal is refused under the
  default policy, even when the transcript would make it eligible".

### Not run

- `pnpm --filter @aivo/api-client run api:check`: not run to completion;
  it needs every service's `dist` built (failed locally on
  `services/iep-svc/dist`). It WILL report drift for tutor-svc (see risks).
- `actionlint`: no workflow changed.
- No live model, staging, browser or device run. No E2E specs added.

## Contracts other lanes must match

All in `services/tutor-svc/src/lib/homework-contracts.ts`, exported as
`@aivo/tutor-svc/homework-contracts` (dependency-free; a client may also
copy the shapes):

- `homework-capabilities/1` (`HomeworkCapabilities`), `homework-reveal-policy/1`
  (`HomeworkRevealPolicyView`).
- `homework-step-plan/1`: `{ contract, itemNumber, questionId, questionRevision,
  source: "deterministic", steps: [{ phase, learnerPrompt, status }], currentPhase }`,
  phases `understand|plan|solve|check`, status `todo|current|done`. Session
  start / resume / state return `stepPlans: Record<itemNumber, plan>`; each
  message reply returns `stepPlan`.
- `homework-helper-reply/1` on every reply and the 503: `{ contract, rung,
  consumesHint, intent, stepPhase, cue? }`. Message body accepts optional
  `intent: "work"|"hint"|"why"|"another_way"` and `stepPhase`.
- `assignment.adaptation: { state: "adapted"|"unadapted", reason }` on
  upload, assignment and session responses.
- Reveal: `409 solution_reveal_off` (message "Worked solutions are turned
  off. ..."); reveal policy `PUT { enabled: boolean }`, `403
  reveal_policy_adult_only`, `503 reveal_policy_storage_unavailable`.
- Reveal-policy row (database lane): table `homework_reveal_policies`,
  columns `learner_id uuid unique`, `tenant_id uuid`, `enabled boolean not
  null default false`, `set_by_user_id uuid`, `set_by_role text check in
  ('parent','teacher')`, `updated_at timestamptz`; tutor-svc reads
  `select enabled, set_by_role, updated_at ... where learner_id = $1` and
  upserts `on conflict (learner_id)`, inside `withTenantContext` when the
  tenant is known.
- `work-turn-in/1` (provisional WS7 shape): `{ contract, workMode:
  "show_work"|"answer_by_ink", strokesRef: { kind: "ink", artifactId,
  artifactRevision }, confirmedAnswer: { text, inputMode:
  "typed"|"number_pad"|"choice"|"spoken" }, recognition?: { text,
  confidence } | null, supported }`. Result `homework-turn-in/1`: `{ judged:
  "matches"|"does_not_match"|"not_checked", basis, scoredOn:
  "confirmed_answer", supported, strokesRef, ... }`.

## Requests for other lanes

**Devin (database, api-client)**
1. Migration for `homework_reveal_policies` with the columns above, RLS with
   `FORCE` by `tenant_id`, `app_runtime` grants (select, insert, update),
   and a down migration. Until it lands, every learner reads as off.
2. Regenerate `packages/api-client` (`pnpm --filter @aivo/api-client run
   api:generate`): tutor-svc adds `GET/PUT /api/tutors/homework/learner/{learnerId}/reveal-policy`,
   `POST /api/tutors/homework/session/{sessionId}/ink/turn-in`, and message
   body properties `intent`, `stepPhase`.
3. HW-08 (images out of Postgres, tenant column, RLS, retention) and HW-10
   (mastery writeback) as in README section 7. Turn-in records live at
   `homework_sessions.runtime_state.turnIns[item]` if you want them as
   supported evidence.

**Codex (web and mobile)**
1. Read `GET /api/tutors/homework/capabilities`: hide camera and gallery
   when `ocr !== "available"`, lead with typed entry and a short line
   ("Photo reading isn't available yet. Type it or upload a PDF with text.").
2. Send typed homework through `POST /api/tutors/homework/upload` with
   `textInput` instead of the lesson-shell intake (HW-06).
3. Render `stepPlans` / `stepPlan`, let the learner pick a step (send
   `stepPhase`), and add "Why?" and "Another way" actions that send
   `intent: "why"` / `"another_way"`.
4. Render the 503 `cue` (and `helper.cue`) instead of a generic error.
5. Read-aloud for hints and chat (HW-07); HEIC conversion and a clear
   scanned-PDF message (HW-09); show "Checked: this matches" only when a
   turn-in or check says `judged: "matches"` (HW-11).
6. Hide the reveal button when `revealPolicy.enabled` is false; add the
   parent and teacher setting calling the reveal-policy PUT, and show
   reveals in the integrity view (HW-12).
7. Show `adaptation.state === "unadapted"` honestly if you show levels.
8. Homework ink: after `PUT .../ink`, turn in with `work-turn-in/1` and the
   learner-confirmed answer field (LJ-D6).
9. `packages/ui-state-contracts`: add `helper` and `stepPlan` to
   `FIXTURE_HOMEWORK_HELP_REPLY` (and `FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE`).
   `services/tutor-svc/tests/ix03-contract-answer-withholding.test.ts`
   tolerates them through `LJ_WS5_HELP_REPLY_KEYS` until then.

**Antigravity**
1. Match or amend `work-turn-in/1`; tell us the field names you chose.
2. Leak corpus in `ml/evals` with a scorer: we will run it against
   `checkReply` and `detectHomeworkDisclosure`; the prose thresholds are in
   `packages/answer-withholding/fixtures/prose-rules.json`.
3. Step-plan exemplars per subject: the current reviewed lines are
   `HOMEWORK_STEP_PROMPTS` in `services/tutor-svc/src/lib/homework-step-plan.ts` (en, es).

**Lead**
1. `packages/entitlement-runtime` (no lane listed): pass
   `timeFactor: homeworkHelperTimeFactor({ extendedTime })` from the
   learner's approved access settings into `resolveHomeworkHelperEntitlement`
   in `loadContext` / `entitlementFor` (homework-helper-ledger.ts) so HW-13
   takes effect; tutor-svc can supply `extendedTime` on
   `chargeHomeworkHelperTurn` once the ledger accepts it.
2. `docs/homework-agentic-tutor.md` lines 13-22 (not in my lane): replace
   the claim that `isFinalAnswerGuardSatisfied` blocks final answers with:
   the live helper's steps are in tutor-svc `lib/homework-step-plan.ts`;
   homework-svc's copy serves the companion flow only and its guard is not
   called by any route (HW-14).

## Still open

- HW-13 is policy only until the ledger passes `timeFactor`.
- Reveal policy storage waits for the migration; reveals are therefore
  unreachable in every environment until then (by design, LJ-D3).
- An unadapted assignment is not re-adapted later in the session (a
  re-adaptation would change the question identity mid-attempt); the next
  upload tries again.
- The keyless word-problem keys cover two-quantity problems with a wording
  cue; multi-step word problems rely on the own-quantities and chained
  worked-solution rules. The prose layer is deterministic and tuned on the
  fixture cases; the 95% prose target needs Antigravity's corpus to measure.
- HW-07, HW-08, HW-09 (client side), HW-10, HW-12 are other lanes' work.
- No live model run: whether owned models serve homework chat in
  production is still unverified (HW-02 severity).

## Risks for the merge

- `api:check` in CI will fail until `packages/api-client` is regenerated
  (new tutor-svc routes and message body fields).
- Behaviour changes on merge: hints are no longer consumed by "why?",
  "another way" or the learner's own work (only hint requests count), so
  the scaffold arrives after three hint REQUESTS; the reveal is off for
  everyone; `AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION` unset now means
  ground truth; responsible-ai-svc homework/chat violation codes are now
  `homework_disclosure:*` (still critical, still with
  `final_answer_before_attempt`).
- The responsible-ai detector is stricter on two-quantity word problems
  than before (a stated result of one operation on the two numbers is
  denied when asserted or above ten).
- `services/tutor-svc/tests/lj-ws5-homework-helper-route.test.ts` imports
  responsible-ai-svc's evaluator by relative path
  (`../../responsible-ai-svc/src/routes/evaluate.js`) to prove the end to
  end denial in process.
