# Lead status

## Base for the lanes

`fa23ba2c524a7a490a6e68fe915704d11400d884` on `claude/trusting-ramanujan-euqnvk`. It is `main` at `05f14d46` plus the three lead commits below. Antigravity and Devin branch from this commit.

## L-0: evidence from run 1286 (2026-12-10)

Run 1286 (run id 48542185869, commit `05f14d46`) failed the Focus journeys in setup again. Both attempts:

`503 lesson_gate_failed failedGates=objective_drift verdict=passed(fresh_review) driftFamilies=contract:decimals/lesson:fractions`, after 39 and 21 `preparing` answers (correlations `dcecebff020e258bbfcf108d762097e3`, `d68fc2afc39830e8c79910bc1745fd8e`).

Reading. The gate judged the lesson against a decimals skill, and the lesson's objective line named fractions only. The one fractions source in the fixture is the teacher syllabus ("Compare fractions using fraction strips", `scripts/ops/staging-fixture-controller-core.mts`). A bridge or practice lesson is judged against the walked skill's title (`served-lesson-gate.ts`, `servedObjectiveContextOf`), while its prompt also quotes the class objective, and the example schema asked for an "objective aligned to the grade target". The red-team review passed the lesson against the decimals objective, so the content taught the right skill and only the objective line was off. This is an inference from the code and one refusal line. The lesson role was not in the refusal, so it is not confirmed.

Not available: staging service logs, the traces, the generated script.

## L-1: done in part (`93a22edc`)

- `services/ai-svc/src/ai_svc/services/prompt_builder.py`: the bridge and practice grounding blocks now say that the lesson's `objective` field names the skill taught in this lesson, not the class objective alone.
- The refusal carries the lesson role (`objectiveDrift.lessonRole`), and the Focus spec prints it as `role=`.
- The gate rule is unchanged. A bridge objective that names only its destination is still refused; one that names its own skill and where it is heading passes, and a test pins both.

Run by the lead: ai-svc prompt tests 776 pass; learning-svc gate tests 33 pass (`lesson-gate-refusal`, `lesson-journey-gate`, `lesson-preparation-objective`); learning-svc typecheck clean.

Not done, and why:

- **Prompt version.** `LESSON_PROMPT_VERSION` was not bumped. Its header says a bump invalidates every cached cell and the mounted scorecard, after which the llm modes refuse to boot on staging until a new scorecard is sealed. That is an owner decision (D5 below). Without a bump, cached bridge scripts with a drifted objective are still refused once each, then retired and regenerated under the new prompt.
- **One binding predicate, stamping the target objective, and feedback into the recovery generation** (items 1, 2 and 4 of L-1). The run 1286 evidence does not point at the target role, so I did not change that path blind. They stay open until a run shows `role=target`.
- **The table test over every reachable fixture objective.** It needs the staging skill graph binding I could not read.

A model can still ignore the new sentence. L-2 is what makes the Focus evidence independent of one generation.

## L-2: done (`411dc78d`, `fa23ba2c`)

Decision D3 was taken as recommended; say so if you disagree and I will take the alias out of the web lane.

- learning-svc `POST /api/__test__/lesson-reserve-depth` (fixture token, test mode only): counts the ready lesson-shell rows for a learner and tutor. Read only. This replaces the internal `ready-depth` route in the plan, because the fixture controller reaches learning-svc only through the fixture routes.
- Alias `lesson.servable`: reads the depth; below a floor of 2, a mutating verb that holds `learner.alpha.progress` opens one lesson through the ordinary prepare (which asks for a refill of that plan, served or refused) and waits up to 6 minutes. Publishes `resolvedIds.tutorSlug`. Fails by name with the count and the lesson start's own refusal.
- Selected in the web converge in `.github/workflows/deploy-staging.yml`.

Run by the lead: fixture controller suite 295 pass (291 before, 4 new); `scripts/ci/__tests__` 1,476 pass; fixture lease, journey manifest and closure suites 68 pass; the depth route's database test passes against a local PostgreSQL 16 (13 of 13 in `test-helpers.test.ts`).

Limits:

- The count is of ready rows for the learner and tutor. It does not prove each row matches the plan the next start asks for; a mismatched row is invalidated at claim time. The alias opens its lesson after `session.completed_alpha` and leaves it in flight so the plan does not move before the journeys start.
- The lesson the alias opens is left in flight. The Focus spec already answers a resume offer with "Start fresh".
- A full converge with no `--only` now includes the alias, so a lesson pipeline outage also fails a full provision, as `lesson_tutor.content_qualified` already does.
- Worst case the web converge is about 8 minutes longer. The job limit is 50 minutes and the Focus spec's worst case was 26.
- Nothing ran against staging.

## Predicted next staging run

- Converge prints `lesson.servable` as verified with a count, or failed with the refusal of the lesson start.
- If the reserve is stocked, the Focus setup claims a reserve row and the five journeys run.
- If a lesson is still refused for drift, the error line ends `role=bridge`, `role=practice`, `role=target` or `role=n/a`. `target` or `n/a` means my reading of run 1286 is wrong and the open L-1 items are the fix.

## Lane intake (2026-12-10)

Delivery changed from patch files to lane branches. Both were fetched and merged with `--no-ff`; neither conflicted with the lead's commits.

| Branch | Head | Commits | Result |
|---|---|---|---|
| `focus/devin` | `ef155222` | D-1 to D-5 and the report | In lane, trailers present, no gate weakened. |
| `focus/antigravity` | `0842440f` | A-1 to A-6 and the report | In lane, trailers present, no gate weakened. |

Lead fixes on top: one store assertion moved to `superseded` (`focus-browser-sessions.test.ts:129`), and six hook-test mocks given the `replayed` field, which failed the web typecheck.

Checks on the merged branch, all local:

- Devin's seven hermetic journeys in Chromium against the merged code: 7 passed. This is the first run of the two lanes together.
- Web Focus suites: 21 files, 178 tests passed. Web typecheck: 0 errors. Lint on the Focus directories: clean.
- `pnpm audit:focus-truth`: 0 findings. Fixture controller suite: 295 passed. Lane-coverage test: 2 passed.
- Mobile Focus tests: 238 passed, 1 failed (`aivo-focus-contract.test.ts` cannot load `expo/config-plugins` in this container; the file is untouched).
- No raw NUL byte remains in `FocusSessionStore.kt`.

Not run: anything on staging, the full web and e2e suites, any Kotlin or Swift compile.

## L-3: done

`ui-journeys` in `e2e.yml` has a `focus-strict-lock` lane, alone on its dev server, with `AIVO_FEATURE_FOCUS_SESSIONS` on for that lane only. It runs under the required `api-e2e` check.

## L-4: not done

The control-byte test runs in the blocking mobile job through `npm test`, so the NUL regression is covered. A real Kotlin and Swift compile job is not added: it needs an Android SDK and a macOS runner, and it cannot be proven without a CI run.

## Follow-ups from review

1. `leftAt` lives in the audit log. Every 30 s reconcile and every parent poll reads all of a learner's left and returned audit rows, with no limit, and the alert throttle reads all of that learner's `focus_learner_left` outbox rows. Correct, but it grows without bound. A `left_at` column and a bounded query should replace it before production.
2. The alert subject and body are English strings in server code.
3. The nine non-English strict-mode and presence strings are machine translated and unreviewed.
4. On staging, the Focus spec now skips when `lesson.servable` is not verified, as it already did for `focus.entitlement`. The converge step and the journeys-ran assertion are what keep that red.

## Open decisions

| ID | Question |
|---|---|
| D1 to D4 | In `README.md`. D3 was taken as recommended. |
| D5 | Bump `LESSON_PROMPT_VERSION` for the objective-field sentence? A bump re-keys every cell and needs a scorecard sealed against the new value before staging boots in an llm mode. Not bumped. |

## Not started

L-5 items are the owner's.
