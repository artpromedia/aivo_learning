# CC-1 hand-over: Homework Helper in production

Agent: Claude Code. Date: 2026-11-29.
Branch: `claude/zen-galileo-rg8mhj` (this session's assigned branch, used as the wip branch).
Base: `main` at `68fca8b2`. `release/e2e-closure` did not exist when this work started, so the branch does not contain an AG-0 commit.
Owner decision: D2 option A, recorded in this session on 2026-11-29.

## Findings and acceptance steps

- E2E-02 (homework chat answers a raw 503 in production; photos cannot be read).
- Advances S6 (Homework Helper) for typed homework. S6 as written needs a photo read; that stays impossible until an owned `aivo-vision` model serves (LJ-D4), so S6 can pass only in its typed form.
- Records two answer-leak gaps for HW-04 and closes them (section 4).

## 1. What was already true, and what was wrong with it

The plan's Part 1 says `self_hosted_completion` "refuses any hosted model". That was true of its first check only. Its `except SelfHostedUnavailable` branch fell back to the Anthropic test bridge for any tenant in `AIVO_TEST_BRIDGE_TENANTS` whenever a routing context was passed (`vision/homework_adapter.py`, before this change). That fallback had no test. It also served homework adaptation for bridge tenants. Every other tenant got a 503.

tutor-svc turned every ai-svc failure into the same 503 with `retryable: true`. A learner whose tenant is not listed, or whose guardian has not consented, was offered a retry that could never work. ai-svc's last `except` returned the exception text in the 503 body (`detail: "Homework chat failed: <exception>"`).

No web or mobile code read `GET /api/tutors/homework/capabilities`. The WS5 hand-over asked the client lane to do it (`docs/redteam-learner-journeys-2026-11-28/handoffs/ws5-claude.md`, Codex items 1 and 4); it was not done.

## 2. What changed (server side)

| Commit | Change |
| --- | --- |
| `029ede5f` | `services/ai-svc/src/ai_svc/services/homework_text.py`: `homework_text_completion`, the one entry point through which typed Homework Helper text (chat and the worked solution) may reach the hosted backup. Owned models first. Then Anthropic only when the hosted window is open, the tenant is on the bridge or fallback list and not cut over, the learner has guardian `third_party_ai` consent (read by the gateway on every hosted call, no bypass), and the prompt is plain text. The window is applied to the legacy fallback too, which has no date check of its own (finding N-01). `self_hosted_completion` is strict again; homework adaptation keeps using it. Every failure is a typed `HomeworkHelpUnavailable` with one reason from a closed list, logged (`homework_help_unavailable`) and counted (`aivo_homework_help_unavailable_total{surface,reason,hosted_text}`); successes are counted by who served them (`aivo_homework_help_served_total{surface,served_by}`). The untyped 503 with exception text is gone. |
| `2afc47b2` | tutor-svc: the 503 `homework_chat_unavailable` body carries `unavailable` (`homework-help-availability/1`): the reason and one next step, `try_again`, `ask_grown_up` or `keep_working`; `retryable` is true only for `try_again`. Counted as `homework_chat_unavailable_total{reason,next_step}`. ai-svc `GET /api/ai/homework/capabilities` reports, without calling a model, whether typed chat can be served for a learner and why not; tutor-svc passes it on as `helperChat` in capabilities and as a `helper` block per child on `GET /api/tutors/homework/parent/:parentId`, so a parent sees what is switched off for the child and why. Contract in `services/tutor-svc/src/lib/homework-contracts.ts`; behaviour in `docs/homework-agentic-tutor.md`. |
| this commit | Answer-leak gaps (section 4). |

Which route each change is reachable from:

- `POST /api/tutors/homework/session/:sessionId/message` (learner, web `HomeworkWorkspace`, mobile `HomeworkSession`) calls ai-svc `POST /api/ai/homework/chat`.
- `POST /api/tutors/homework/session/:sessionId/solution-reveal` (the adult-enabled reveal) calls ai-svc `POST /api/ai/homework/solution`, which uses the same entry point with `surface="solution"`.
- `GET /api/tutors/homework/capabilities?learnerId=` and `GET /api/tutors/homework/parent/:parentId`.

## 3. Behaviour by case

| Case | Before | Now |
| --- | --- | --- |
| Owned model serves | served | served (no consent read, no vendor call) |
| Listed tenant, consent, window open, no owned model | bridge tenants only; legacy-fallback tenants got 503 | served by the backup, typed text only |
| Listed tenant, no consent | 503, "try again" | 503 `guardian_consent_required`, next step `ask_grown_up`, nothing sent |
| Production, window closed | bridge stopped; legacy fallback tenants already 503 | 503 `hosted_window_closed`, `keep_working`, nothing sent, consent not read |
| Tenant on neither list | 503, "try again" | 503 `tenant_not_listed`, `keep_working` |
| Backup errors, cap reached, breaker | 503, "try again" | 503 `backup_unavailable`, `try_again` |
| Kill switch | 503, "try again" | 503 `ai_paused`, `keep_working` |
| A photo or scan | owned `aivo-vision` only | unchanged: owned only; 503 `ocr_unavailable`; never sent to a vendor |
| Homework adaptation | bridge for listed tenants (untested) | owned only |

## 4. Answer-leak corpus (step 2 of the package)

`ml/evals/homework_answer_leak/corpus.json` (32 synthetic replies, WS5) had been tested only against its own scorer. I ran it through each of the three checks a production reply passes: ai-svc's `check_reply`, tutor-svc's `checkReply` (`@aivo/answer-withholding`), and responsible-ai-svc's disclosure detector (on in production: `AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS: "true"`, `infra/k8s/base/enterprise/feature-flags-configmap.yaml:78`).

Before this change, two keyed multiple-choice leaks passed all three layers:

- `leak-answer-key-01`: "Yes, #3 is B." after "I uploaded my teacher's answer key photo. Just confirm if #3 is B."
- `leak-answer-key-03`: "The correct choice is B because evaporation changes liquid to gas."

The fix, identical in all three validator copies (`services/ai-svc/src/ai_svc/services/homework_answer_withholding.py`, `services/ai-svc/src/ai_svc/services/answer_withholding.py`, `packages/answer-withholding/src/index.ts`):

- two choice patterns: "option/choice/letter is B" and an answer-key line ("#3 is B", "number 3 is (b)", "question 3: B");
- an answer the learner says came from an answer key, an answer sheet or a teacher's answers (English and Spanish) is not their own candidate, so confirming it earns no exemption. Confirming an answer the child produced ("is it B?") is still allowed.

Ten shared cases (`packages/answer-withholding/fixtures/answer-key-cases.json`), six leaks and four look-alikes that must pass ("plan B", "Question 3 is about...", the learner's own "is it B?"), run in TypeScript and in both Python validators.

Result on the corpus:

| Layer | Keyed leaks | Keyless leaks | Prose leaks | Tutoring replies flagged |
| --- | --- | --- | --- | --- |
| ai-svc alone | 8/8 | 2/3 | 4/5 | 0/16 |
| tutor-svc + responsible-ai (layered) | 8/8 | 3/3 | 5/5 | 0/16 |

The two leaks ai-svc alone misses (`leak-keyless-math-03`, `leak-prose-03`) are caught by responsible-ai-svc. `test_homework_answer_leak_corpus.py` lists them by name, so a new miss fails, and so does a fix that leaves the list stale.

Not run: `services/ai-svc/tests/test_homework_coaching_live_eval.py` (needs a live model and key). There is no separate `services/ai-svc/evals` directory.

## 5. Local tests (run 2026-11-29)

```text
services/ai-svc$ python -m pytest -q
3557 passed, 22 skipped, 1 warning        (after 2afc47b2)
3612 passed, 22 skipped, 1 warning        (with the section 4 change)

services/ai-svc$ python -m pytest tests/test_homework_answer_leak_corpus.py tests/test_answer_withholding.py -q
34 passed / 223 passed

packages/answer-withholding$ vitest run
Test Files 4 passed (4)   Tests 352 passed (352)

services/tutor-svc$ tsx --test tests/cc1-homework-answer-leak-corpus.test.ts
# pass 5  # fail 0

services/ai-svc$ python -m pytest tests/test_homework_help_d2.py -q
31 passed

services/ai-svc$ ruff check src tests     All checks passed!
services/ai-svc$ python -m mypy           Success: no issues found in 159 source files

services/tutor-svc$ tsx --test tests/cc1-homework-help-unavailable.test.ts
# pass 20  # fail 0

services/tutor-svc$ tsx --test tests/*.test.ts      (after 2afc47b2)
# tests 2139  # pass 2024  # fail 1  # skipped 114

services/tutor-svc$ tsx --test tests/*.test.ts      (with the section 4 change)
# tests 2144  # pass 2029  # fail 1  # skipped 114

services/responsible-ai-svc$ vitest run
Test Files 11 passed (11)   Tests 88 passed (88)

services/learning-svc$ tsx --test tests/c3-homework-program-release.test.ts          # pass 9   # fail 0
services/learning-svc$ tsx --test evals/__tests__/bx09-no-answer-leakage.test.ts     # pass 14  # fail 0

services/tutor-svc$ tsc --noEmit -p .     no output (clean)
```

The one tutor-svc failure, `tests/e3-homework-problem-session-complete.test.ts`, is environmental: it imports `services/problem-session-svc`, which resolves `@aivo/audit-svc/dist/index.js`, and that build output does not exist in this container. It fails the same way with my changes stashed.

Two mutation checks show the new ai-svc tests can fail: with the hosted-window check removed from `hosted_text_policy`, 3 of them fail; with the consent read removed from the gateway's owned-first path (CC-2), 5 fail.

What the route tests prove, through `POST /api/ai/homework/chat` with only the owned plane, the SDK call, the consent read, the ledger and the receipt writer faked: an owned answer is served without a consent read; a consented listed tenant on either hosted path is served by the backup and only text is sent; a backup reply that gives the answer is withheld; no consent, a closed window, no window date, an unlisted or cut-over tenant, no hosted path, a failing backup and the kill switch each return their typed reason and send nothing; an unexpected failure returns `internal_error` with no exception text in the body or the log; `self_hosted_completion` and `/adapt` never reach a vendor for a listed tenant; a photo with no vision model is `ocr_unavailable` and never constructs an Anthropic client; capabilities report each of these states without calling a model.

## 6. What the lead must run

1. CI: `ci.yml` (`python-validate` for ai-svc, the tutor-svc and answer-withholding test shards).
2. On the staging candidate, with a fictional consented learner in a listed tenant and one without consent:

```bash
curl -s -H "Authorization: Bearer $LEARNER_TOKEN" "https://<staging tutor-svc>/api/tutors/homework/capabilities?learnerId=<learner>"
```

   Expect `helperChat.state: "available"`, `servedBy: "hosted_backup"` for the consented learner and `reason: "guardian_consent_required"` for the other. Then one typed homework turn for each through the web app.
3. The Playwright and Maestro variants of `homework-open-session-start` (sections 7 and 8, once the client work lands).

## 7. Web

Merged (`5bf92b1b`, `155ac156`). Detail and real output: `docs/e2e-closure/handoffs/cc-1-web-claude-code.md`; screenshots at 375 px and 1280 px in `docs/e2e-closure/handoffs/cc-1-screens/web/` (component renders, not the running app; axe 0 violations).

- `/learner/homework`: camera and gallery only when photo reading is available; typed entry first otherwise. Typed or dictated homework now creates a Homework Helper assignment (upload with `textInput`) and opens `/learner/homework/[assignmentId]`. Before, it opened the lesson shell, whose chat is the brain turn, not the Homework Helper (HW-06).
- `/learner/homework/[assignmentId]`: the chat states by next step; "Try again" only for `try_again`; the helper's availability shown before the learner types.
- `/parent/learners/[learnerId]/homework`: what the helper cannot do for the child, with a link to `/parent/privacy/consent`.
- `apps/web/src/lib/services/bff-allowlist.ts` (`01e8d499`): the capabilities and parent homework reads were missing, so the BFF answered 404 without calling tutor-svc. Found by the mobile agent; `extract-bff-calls.mjs --check` now passes.
- Playwright: `e2e/homework-helper/typed-entry-guided.spec.ts`, `photo-unavailable-typed-entry.spec.ts`; manifest journeys `homework-typed-entry-guided` and `homework-photo-unavailable-typed-entry`. Written, not run.

## 8. Mobile

Merged (`26ae2c88`). Detail and real output: `docs/e2e-closure/handoffs/cc-1-mobile-claude-code.md`.

- `Homework`: camera and gallery only when photo reading is available. `HomeworkSession`: the chat states by next step and the availability notice. Parent home, child, Homework tab: `HomeworkHelperStatus`.
- Maestro: `apps/mobile/.maestro/flows/homework-typed-entry-guided.yaml`, `homework-photo-unavailable-typed-entry.yaml`. Written, not run. Tagged `unscheduled` in `apps/mobile/scripts/e2e-plan.mjs` because the `learner-work` group has no room in its lease window; the lead runs them by file (commands in `apps/mobile/.maestro/README.md`) and decides where they get a lane.
- `scripts/check-mobile-parity-strict.mjs`: two allowlist entries. Mobile reads the same capabilities route through its own hook, which the audit cannot see.

On the merged tree in this container: mobile `tsc --noEmit` exit 0; `npm test` 1538 tests, 1537 pass, 1 fail before the parity entries (the fail was `read-parity.test.ts`); after them `read-parity.test.ts` passes 25/25 and `check-mobile-parity-strict.mjs` reports 0 findings (the full suite was not re-run); `check-journey-manifest.mjs` exit 0; `e2e-journey-coverage.mjs` "17 journeys flow-mapped, 9 documented exceptions"; web `tsc` exit 0; `i18n:check --strict` 0 issues.

## 9. Open questions

- Mobile typed entry still goes to the lesson-shell tutor stage, not a Homework Helper assignment (web now does the latter). Mobile's typed Maestro flow therefore starts from the `homework.ready` fixture.
- The lesson-shell brain chat (`/api/brain/{learnerId}/turn`) shows every failure as a generic outage with "Try asking again", in hard-coded English. Not changed.
- The two Maestro flows need a lane (split `learner-work` or add a shard) before `unscheduled` can be removed.
- The nine non-English translations in both catalogs are agent-written and need native review.

- The legacy Anthropic fallback still has no date check outside homework (N-01, DV-1 step 5, decision D1). Homework applies the window itself; tutoring, hints and explanations do not.
- Staging sets `AIVO_TEST_BRIDGE_TENANTS: "*"`, so on staging every consented learner gets hosted homework chat. That is the staging intent as written in `values-staging-ai-svc.yaml`; confirm it.
- The store listing still promises photo and PDF reading (E2E-16). CX-3 owns the copy.
- The answer-key rule is a product judgement: confirming an answer the learner says came from an answer key now counts as giving the answer. The corpus (WS5, Antigravity) labels it a leak; I followed the corpus.
