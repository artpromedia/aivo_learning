# Staging preflight evidence: Mobile E2E runs 1632 and 1634 (2026-12-13)

Lead item L0-2, for Devin's DV1-6. No learner data, no secrets and no model identifier appear here: the logs were read through an allowlist filter (`scripts/ci/diagnose-identity/lesson-request-filter.mjs`), and hosted model names are written as "the bridge model".

## Sources

| Source | What it gave |
| --- | --- |
| Mobile E2E run 1632, job 150923263841 (PR #598, `5e2b44de`) | Gate refusal, request `lsp-03d2545861c2`, reason `ai_unreachable` |
| Mobile E2E run 1634, job 150923684142 (scheduled `main`, `8771b9f1`) | Gate refusal, request `lsp-2676ce4568f3`, reason `schema_invalid` at `step:s5.activity.content` |
| Mobile E2E run 1633, job 150917565090 (PR #599, `5e2b44de`) | Gate passed at 04:02 UTC |
| Diagnose — Identity Auth runs 18 and 21 (learning-svc) and 19 and 20 (ai-svc), dispatched from the integration branch | Staging pod state and the lesson-request trace for 03:55 to 04:16 UTC |

## What happened, in order (UTC)

| Time | Where | Event |
| --- | --- | --- |
| 04:02:02 | run 1633 gate | 2 stored lessons ready after 1 s |
| 04:02:08 | run 1633 gate | Passed: a stored generated lesson was served. "probe session NOT abandoned" |
| 04:02:42 | ai-svc | First refill draft refused by validation (`deterministic_math` / `arithmetic-statement-false`) |
| 04:05:20 | learning-svc | A fixture-controller prepare (`fxc-prep-…`) claimed the other stored lesson (`reserveHit=true`, `lesson_reserve_claimed`) |
| 04:05:58 to 04:14:45 | learning-svc and ai-svc | Every refill and fresh draft for the gate's cell fails (below). Two `LESSON_STUDIO_V1` studio fills land at 04:06:16 and 04:08:21 |
| 04:11:32 | runs 1632 and 1634 gates | Both read "1 stored lesson ready" (after 193 s and 320 s) and start probing |
| 04:12:29 | learning-svc | First lesson-shell fill lands after the probes began (cell 4.MD.B.4, `trigger=hub_first_fill`) |
| 04:13:47 | learning-svc | `GET /api/learning/lesson-shell/prepare` answers 503 to `lsp-03d2545861c2` (run 1632) |
| 04:13:49.196 | learning-svc | `lesson_gen.schema_invalid` for cell 4.NF.B.3d; at 04:13:49.221 `lesson_generation_unavailable reason=schema_invalid` |
| 04:13:50 | learning-svc | 503 to `lsp-2676ce4568f3` (run 1634) |

The gate's cell is `gen-nova-ccss-math-4-nf-b-3d-g4-d4` (Nova, grade 4, 4.NF.B.3d). In the window it produced 0 generated lessons: 8 drafts were refused by ai-svc validation and 3 by learning-svc's activity parser. The neighbouring cell `gen-nova-ccss-math-4-md-b-4-g4-d4` generated 4 drafts; the red-team review rejected some of them (4 `redteam_review_verdict_not_passed` in the window), which kept the reserve empty longer.

## Finding 1: `ai_unreachable` is a validation refusal, not an outage

ai-svc was up: its three pods were 26 hours old with no restarts, and the bridge answered 44 completions in the window with no `test_bridge_error`. Each learning-svc `lesson_gen.ai_unreachable` line has an ai-svc routing receipt in the same second whose validation failed at one stage:

```
{"stage":"deterministic_math","verdict":"fail","code":"arithmetic-statement-false"}
```

(15 failing receipts in the window; every other stage passed.) ai-svc then answers 503 `dependency-unavailable` with this ladder, which learning-svc reports as `ai_unreachable`:

```
attempted: [ self-hosted model: self_hosted_fell_back (serving_ceiling_refused),
             self-hosted model: self_hosted_fell_back (serving_ceiling_refused),
             bridge model, served_by test_bridge: test_bridge_validation_failed ]
```

The check is `_stage_deterministic_math` in `services/ai-svc/src/ai_svc/routing/validation.py` (lines 438 to 467): `_ARITH_STATEMENT_RE` (line 142) finds every `expression = value` in the generated text and fails the whole draft on the first one that does not evaluate true.

Not yet known: whether the false statements are real model errors or checker false positives. One hypothesis to test first: 4.NF.B.3 lessons commonly show a misconception on purpose (adding denominators, for example) or offer a wrong answer as a choice, and the regex reads the whole payload, choices and misconception examples included. The receipt carries closed codes only, so the statement itself has to be reproduced offline from a recorded draft or a fixture.

## Finding 2: `schema_invalid` is the activity parser rejecting item labels

All three refusals name the same steps and field:

```
step s5: activity content is malformed (items.0.label … items.5.label)
step s7: activity content is malformed (items.0.label … items.4.label)
```

These drafts had passed ai-svc validation. The message comes from `parseGeneratedTemplate` (`services/learning-svc/src/services/lesson-script-generator.ts`, mapped to `activity.content` at about line 466). Either the generator prompt for the planned s5 and s7 templates does not ask for `items[].label` in the shape the schema expects, or the model returns it in another shape; the repair step does not fix it.

## Finding 3: why the stored lesson was "made for another key"

When the probes started at 04:11:32, the gate read one ready lesson, but no lesson-shell fill had landed in the two learning-svc pods whose logs survive: every one before 04:12:29 was refused (findings 1 and 2, or the red-team review). Two candidate key differences, for DV1-6 to settle:

1. **Format.** The only fills that landed before 04:11:32 were `format=LESSON_STUDIO_V1` studio fills (04:06:16 and 04:08:21, `trigger=hub_first_fill`). If the hub readiness count the gate reads (`readinessV2.reserve.readyDays`) includes studio-format lessons, the lesson-shell prepare can never claim what the gate counted.
2. **Objective.** The lesson-shell fills that did succeed were for 4.MD.B.4, while every gate prepare asked for 4.NF.B.3d.

Gap: a third learning-svc pod was replaced at about 04:45 and its earlier logs are gone, so a lesson-shell fill on that pod cannot be ruled out. `lesson_reserve.filled` does not log its key or its `filled` count in an allowlisted field, so the fill's key could not be read directly.

## Finding 4: the stocked lessons were consumed before runs 1632 and 1634

Run 1633's probe took one stored lesson at 04:02 and did not abandon its session. The probe abandons through `/api/bff/learning/api/learning/lesson-shell/:id/abandon`, and `apps/web/src/lib/services/bff-allowlist.ts` has no abandon entry (lead item L1-3). A fixture-controller prepare claimed the second at 04:05:20. With fresh generation failing for this cell, nothing replaced them before the next two runs' gates. Three runs on one fixture learner at once is the D5 problem.

## Finding 5: run 1633's lesson flows met the same fault on devices

Run 1633 passed `seed-preflight` at 04:02, but on Android shard 1 (job 150932292855) `learner-lesson-complete` (04:39 to 04:46) and `learner-lesson-complete-recovery` (04:46 to 04:53) both failed final as product failures, without an infrastructure retry: "Assertion is false: id: lesson-root-welcome is visible". The screen hierarchy at failure shows the lesson-not-ready state: "We couldn't get this lesson ready. Your work is saved. Please try again soon." with a "Try again" button. That is the app's honest answer to the 503 above: by 04:39 the reserve held no lesson-shell lesson and fresh generation for the cell was still being refused. Android shard 2 passed.

## Finding 6: the release's staging certification fails on the same refusals

Deploy — Staging #1296 deployed `547ff0b7` (PR #598) and its backend smoke passed, but `journey-evidence` failed twice (08:00 UTC, and 08:24 UTC after one re-run of the failed job). Both times the fixture converge failed on `lesson.servable`: learner.alpha's next lesson for Nova, objective `ccss-math.4.NF.B.3d`, could claim 0 reviewed lessons against a floor of 2, and the 2 ready lessons in the reserve were for other cells. The last refusal each time was `lesson_generation_unavailable reason=ai_unreachable`. Every other lane passed (core 16 of 16, contract 5 of 5, Clerk 21 of 21).

Diagnose — Identity Auth run 23 (ai-svc, 08:06 to 08:18 UTC, the second converge's window) shows 7 content-generation drafts, all from the hosted fallback pool at prompt version `content-generation/2026-12-06.1`. Six failed validation at `deterministic_math` with `arithmetic-statement-false`; one passed. No other stage failed.

The lead checked the stage's statement grammar (`_ARITH_STATEMENT_RE`, `services/ai-svc/src/ai_svc/routing/validation.py:142`) against strings a fraction-addition lesson plausibly contains. It skips a claim followed by a full stop, but it flags a bare equation such as an incorrect choice `2/8 + 3/8 = 5/16` or a misconception line `3/8 + 2/8 = 5/16 is wrong`, because `_visible_text` flattens every string in the draft. This supports, but does not prove, the distractor and misconception hypothesis: the drafts' text is not logged. The fix is lead item DV1-6b in `lead-status.md`.

## Finding 7: the drafts ai-svc passed were refused by learning-svc's parser

Diagnose — Identity Auth run 24 (learning-svc, 07:40 to 08:30 UTC, both #1296 converge windows) shows, for cell `gen-nova-ccss-math-4-nf-b-3d-g4-d4`:

| Event | Count | Detail |
| --- | --- | --- |
| `lesson_gen.ai_unreachable` | 18 | ai-svc returned 503 `dependency-unavailable` (its validation refusals, Finding 6) |
| `lesson_gen.schema_invalid`, stage `activity` | 10 | `step s5: activity content is malformed (items.0.label … items.5.label); step s7: … (items.0.label … items.4.label)` |

Every draft that passed ai-svc was refused here, and in every one of them every item label of both sort steps failed. learning-svc does not transform the draft before parsing (`parseGeneratedTemplate` → `realizeGeneratedLesson`), and the parser caps a sort-item label at 40 characters (`activityContentSchema`, `line(40)`). The prompt did not state the cap, and the objective asks for word problems. Each sort item was most likely a whole word problem. The log lists paths only, not issue codes, so this is inferred, not logged.

The fix is PR #600: commit 1 fixes the ai-svc refusals, and commit 2 states the label caps in the prompt and adds the issue code to the parser's refusal (`items.0.label:too_big`).

## Staging health around run 1632

| Check | Result |
| --- | --- |
| ai-svc pods | 3 of 3 running, 26 h old, 0 restarts |
| Hosted bridge | Reachable: 44 completions, 0 bridge errors in 03:55 to 04:16 |
| Self-hosted models | Declined every generate request (`serving_ceiling_refused`), as expected while the owned models are not qualified (D2) |
| learning-svc pods | 3 running; one replaced at about 04:45 (age 4 min 47 s at 04:50) |
| learning-svc → ai-svc request id | Not forwarded: ai-svc logs held 0 lines naming either `lsp-` id |

## Gaps found and not fixed (Devin's lane)

- learning-svc labels `test_bridge_validation_failed` as `ai_unreachable`, and the gate hint then sends people to check connectivity. The reason should say the draft was refused by validation, with the failing stage code.
- learning-svc does not forward `x-request-id` to ai-svc, so a gate refusal cannot be followed into ai-svc by id.
- ai-svc log timestamps contain a literal `%f` (`JsonFormatter` passes `%f` to `time.strftime`, which does not support it), so ai-svc lines carry whole seconds only.
- `lesson_reserve.filled` and `lesson_reserve_claimed` log no key components, so a key mismatch cannot be read from the logs.

## What the next run should show

With DV1-6's pinned script keyed to the gate's request, `seed-preflight` should pass the served-lesson gate even while fresh generation for 4.NF.B.3d fails. If it fails again with `ai_unreachable`, read the ai-svc routing receipt for the `deterministic_math` stage before anything else.

## How to reproduce this read

Dispatch Diagnose — Identity Auth on `integration/platform-redteam-2026-12-13` (until this reaches `main`) with `environment=staging`, `service=learning-svc` or `ai-svc`, `request_ids=<lsp ids>`, and `from`/`to` around the run. Pod logs only cover the current pods, so read within a day and before the next Deploy — Staging.
