# Lead status: platform red-team waves

Read this before each work item. The lead (Claude Code) updates it whenever a wave opens or closes, an item is cancelled or reassigned, or the owner decides something.

Last updated: 2026-12-13 by the lead.

## Open wave

**Wave 2 is open** (2026-12-13) for Codex, Devin and Antigravity, as written in your handoff files. **Gate A is open:** the owner approved the visual system (D1), the phone lesson layout (D6) and the Cloud Coach character (D10), so Wave 2 visual work may change product code within the approved treatments in `DECISIONS.md`. **Gate B is still closed:** no backend extension (rule 11) until this file records D7.

Wave 1 items that are still open come first, then Wave 2 in the order below. Wave 1 ships in its own pull request, as before.

| Agent | Order |
| --- | --- |
| Codex | CX2-4 (Cloud Coach in the product; see "Notes for Wave 2 items"), CX2-1 to CX2-3, and the handwritten-math samples (HW-CX1) on the other branch |
| Antigravity | The six web type errors (Wave 1, below), then the handwritten-math items (HW-AG1) and Wave 2 AG2-2, AG2-3, AG2-4 and the non-ink parts of AG2-6 and AG2-7 (AG2-1, AG2-5 and the ink parts moved to the handwritten-math handoff). Take the mobile side of CX2-4 when Codex hands it over |
| Devin | The rest of DV1-6b (Wave 1), then the handwritten-math Phase 1 items (HW-DV1) as the owner set them, then Wave 2 DV2 items. DV2-7 stays a proposal until Gate B |
| Lead | Integration and release, the handwritten-math lead items, then L2-1 to L2-5 |

## Base

| | Value |
| --- | --- |
| Integration branch | `integration/platform-redteam-2026-12-13` |
| Created from | `5e2b44de` (head of `claude/busy-goldberg-upcblj`, PR #598), merged with `8410bdf9` (this handoff folder and `design_handoff_aivo_studio_v15/`) |
| Base merge commit | `3718045a` |
| `main` merged in | `547ff0b7` (PR #598 merged 2026-12-13 05:35 UTC), merged into this branch as `ed67e92e` |
| Finding line numbers | Still cite `main` at `8771b9f1`. The integration branch also carries PR #598 (the family-svc reap fix `dcebc06f`, the Maestro flow fixes, the host-routing fixes, the hosted window moved to 2026-12-27), so some files differ from `8771b9f1`. Follow the code (rule 8). |

PR #598 had not merged when this branch was created; it merged on 2026-12-13 and the lead merged `main` into this branch the same morning. Nobody rebases this branch. If your local copy predates `ed67e92e`, pull before your next push.

Pushes here start no workflow: of 88 workflows, 21 have a `push` trigger and every one is limited to `main`, `release/*` or `v*` tags (checked 2026-12-13 by parsing each file's `on.push`). No workflow has a `create` or `delete` trigger.

## Items cancelled or reassigned

- **DV1-6b, the ai-svc stage (reassigned to the lead, 2026-12-13).** The release's staging certification depends on it, and a staging deploy failure is a lead item. The lead's fix is PR #600 (branch `claude/vigilant-babbage-b0yo6d`, from `main`). Devin, do not change the `deterministic_math` stage in `services/ai-svc/src/ai_svc/routing/validation.py` until #600 has merged and `main` is merged into this branch. The rest of DV1-6b stays with Devin; see "DV1-6b after PR #600" below.

- **Moved to the handwritten-math handoff (2026-12-13):** AG2-1 (work mode and confirm-reading) becomes HW-AG1-3 and HW-AG2-1; AG2-5 (pen and palm) becomes HW-AG1-2; the ink parts of AG2-6 and AG2-7 become HW-AG1-2 and HW-AG1-5. Antigravity, do not start them from this handoff.

## Notes for Wave 1 items

- **DV1-6 (Devin).** The staging log evidence is in `evidence/staging-preflight-2026-12-13.md`. In short:
  - `ai_unreachable` was ai-svc refusing the bridge model's draft at validation stage `deterministic_math` (`arithmetic-statement-false`, `services/ai-svc/src/ai_svc/routing/validation.py:438-467`). ai-svc and the bridge were up.
  - `schema_invalid` was learning-svc's activity parser rejecting `items[].label` at steps s5 and s7.
  - For cell 4.NF.B.3d, no draft passed both checks between 03:55 and 04:16 UTC.
  - The stored lessons had been consumed by run 1633's probe (never abandoned; the BFF has no abandon route, lead item L1-3) and by a fixture-controller prepare. The "other key" is either format (studio-format fills counted by the hub) or objective (4.MD.B.4 fills against a 4.NF.B.3d prepare); the evidence lists what each would predict.
  - The ai-svc and learning-svc observability gaps at the end of the evidence file are in your lane. They are not Wave 1 items unless you need them for DV1-6.
- **Lead L1-1 is done** (`bf4e4730`): both "Surface Maestro failure evidence" steps print each failing attempt from the journal first: `lastRoot`, `debugDir`, `hierarchyDigest`, `maestroLogTail` and, on Android, `adbCrashLog` (AG1-3 field names, `58e5c9f9`). The printer is `scripts/ci/print-failed-attempts.mjs`; verify-static runs its tests.
- **Lead L1-2 is done** (`6d477bb8`, D5): every lane of a pull-request run is on the new `pr` fixture family, with its leases under `pr::`, so PR runs never lease what an exact-release or scheduled run leases. Every non-PR event keeps the single `staging-fixtures-mutation` group. Two PR runs at once still share `pr` and take turns through its leases. The first PR run registers the `pr` family's accounts on staging through the controller. Docs: `docs/mobile-app/28-fixture-lease-authority.md` 5.1.
- **Lead L1-3 is done:** the BFF forwards `POST /api/learning/lesson-shell/:id/abandon` (harness route) with the caller's own identity.
- **Requests for the lead** go in your wave report. The lead answers each one here.
- **Devin: two tests fail on this branch since your 2026-12-13 push. Fix them before the Wave 1 PR.** Both pass at `c7cbfc9d`, the tree before the push.
  - `services/learning-svc/tests/ws6-reserve-rls-offline.test.ts`, "WS6.1 + D5: fill works in authored_only mode to target depth 5 lessons without calling model, and refills below target on claim trigger": expected 5, actual 0. Fails on every run. The reserve and generation commits (`e4a0a521`, `1e15fe32`, `cdbde856`, `a1b244ff`, `be9de464`) are the candidates.
  - `services/ai-svc/tests/test_homework_profile_behaviour.py::test_unavailable_profile_gets_the_most_supported_presentation` asserts `"Functioning Level: SUPPORTED"` in the homework prompt. If DV1-3 removed that line on purpose, change the test to assert what replaces it (the support-context presentation); do not delete the assertion (rule 4).
  - Not yours: `learning-svc` `problem-session-ledger-service-auth.test.ts` and `tutor-svc` `e3-homework-problem-session-complete.test.ts` already fail locally at `c7cbfc9d`.
- **Devin: the two test failures above are fixed** (`751fdc8e`, `f09af8d6`; ai-svc 13 of 13, WS6 reserve 11 of 11).
- **Answers to Devin's requests (report-devin-wave1.md section 4):**
  1. **4.NF generation refusals: do it now, as Wave 1 priority DV1-6b.** Staging certification of the release fails on exactly this (`lesson.servable`, Deploy — Staging #1296). The lead checked `_ARITH_STATEMENT_RE` (`services/ai-svc/src/ai_svc/routing/validation.py:142`). It skips a claim followed by a full stop, but it does flag a bare equation such as a wrong choice `2/8 + 3/8 = 5/16` or a misconception line `3/8 + 2/8 = 5/16 is wrong`, because `_visible_text` flattens every string. That fits a 4.NF.B.3d lesson.
     - Scope the arithmetic-statement scan to text the lesson presents as true: prompts, explanations, worked examples, feedback and every choice marked correct.
     - Skip only strings the draft's own structure marks as an incorrect choice or as a labelled misconception under evaluation. No keyword or phrase lists.
     - Tests through the real stage:
       - a false statement in teaching text still fails;
       - a false statement in a choice marked correct still fails;
       - a false equation in an incorrect choice passes;
       - a labelled misconception passes;
       - an unlabelled false equation anywhere else still fails.
     - Fix the `items[].label` shape at the generator for the sort-into-groups steps (s5 and s7) so learning-svc's parser accepts it, without loosening the parser.
     - This is a product fix of a false positive, not a gate change: everything the lesson asserts is still checked. Push it in its own commits; the lead may ship it ahead of the rest of Wave 1 to unblock the release.
  2. **Tutor chat legacy-level fallback** (`tutor_personas.py` `tutor_adaptation`): kept as you left it. It goes to the owner as a decision under ADR 0009 section 4.
  3. **Scratch-pad local recognition:** done by Antigravity in `3d3e709b`, with a test. `@aivo/scratch-pad` now depends on the internal workspace package `@aivo/scoring` (no third-party dependency; mobile already aliases it).
  4. **tutor-svc typed-math producer:** a scoring change, so it needs Gate B. Write it as a proposal under D7.
  5. **`required-state.yaml` at `r2026-12-03.2`:** acknowledged. Manifests are produced per run, so in-flight runs are the only ones affected.
  6. **`correct: null` consumers:** done by Antigravity in `0e93457a`, with web and mobile tests. A confirmed receipt with `correct: null` is accepted only for `outcome` `participation` or `unreadable`, and it never counts as independent evidence.
  7. **Reserve consumption by probes:** the served-lesson probe already calls abandon (`scripts/e2e/lesson-servability.mjs`), and the BFF forwards it since `9857f443`. The controller's own prepares (`fxc-prep-*`) are in your lane: make them abandon through the same route.
- **Antigravity: web type errors in two Wave 1 tests (lead, 2026-12-13).** `apps/web/src/components/learner/stage/StageScene.inkHonesty.test.tsx` (from `fb56bd69`, four errors) and `StageScene.padSize.test.tsx` (from `b34a11c9`, two errors) do not typecheck, and the web `typecheck` task checks test files (`apps/web/tsconfig.json` includes `**/*.tsx`), so the Wave 1 pull request would fail it. Vitest does not typecheck, which is why the tests pass. The errors: the rendered props omit `step`, which `StageSceneProps` has required since 2026-11-30; a fixture uses a `correct` field the step's answer type does not have; a mock resolves `{ verdict: "correct" }` where the prop's type is `{ result, reveal, feedback, revealHint, revealAnotherWay }`; and one cast of the copy object to its type is refused. Fix the fixtures to the current types. Keep every assertion as it is: change what the tests render, not what they check. Then run `pnpm --filter @aivo/web exec tsc --noEmit` after building the workspace packages, and say in your report that it is clean.
- **DV1-6b after PR #600 (lead, 2026-12-13).**
  - What #600 changes in the `deterministic_math` stage:
    - A whole-number claim followed by a fraction word or "out of N" is also read as that fraction. `2/8 + 3/8 = 5 eighths` had been read as claiming 5, so true unit-fraction statements failed; this is the likeliest cause of the 4.NF.B.3d refusals.
    - In a keyed choice list, a distractor's label `t` is not read.
    - An equation that is itself the question (`Is 2/8 + 3/8 = 5/16?`) is not read. A question after the equation does not exempt it.
    - Hosted-fallback drafts are read as JSON.
    - A refusal logs `deterministic_math_statement_false` with the field path and the claim's shape. Every key is allowlisted, and no text or numbers are logged.
    - Validation pipeline `aivo-validation/1.2.0`.
  - The "labelled misconception passes" test from the spec is not in #600: the lesson-shell format has no field that labels a misconception, so there is nothing structural to skip. An unlabelled false equation fails, as specified.
  - Still Devin's, for Wave 1:
    1. **Label length: taken by the lead, PR #600 commit 2 (`3923b3ed`).** learning-svc's parser refused every draft that ai-svc passed (evidence Finding 7). The commit states the 40 and 80 character caps in the `sort-into-groups@1` and `build-the-model@1` rules, adds the issue code to the parser's refusal, and bumps `LESSON_PROMPT_VERSION` to `lesson-shell/2.5.0` and `content_generation` to `content-generation/2026-12-13.1` on `main`. When `main` is merged here, the lead resolves the conflict with DV1-3: DV1-3's bump becomes `lesson-shell/2.6.0`, and its `c9-generated-activity.test.ts` pin and the prompt byte pins move with it.
    2. **ai-svc prompt version for DV1-3: done by the lead in the merge of `main`.** `content_generation` is `content-generation/2026-12-13.2` on this branch, with a dated comment for DV1-3. The prompt byte pins did not change.
    3. **Sentence-final claims are never checked.** `_ARITH_STATEMENT_RE` refuses a claim followed by "." so that it never reads `2.5` as `2`. That also skips every statement that ends a sentence (`2/8 + 3/8 = 5/16.`). Close it so a full stop that ends the sentence is accepted, with tests that keep `2.5`, `1 1/2` and `2/4` read whole. This makes the stage stricter; say so in your report so the lead can run a staging lesson check before Wave 1 ships.
- **DV1-6b: the release is blocked again on 4.NF.B.3d (lead, 2026-12-13, Deploy — Staging run 49121565376 on `b0172b18`).** Devin, this comes before anything else in your lane.
  - What happened in the converge window (15:30 to 15:40 UTC; Diagnose — Identity Auth runs 25 and 26, ai-svc and learning-svc):
    - The fresh lesson for cell `gen-nova-ccss-math-4-nf-b-3d-g4-d4` was generated, passed review and was served. #600 helped: before it, 6 of 7 drafts failed.
    - The one reserve fill that followed (`trigger=fresh_serve`) was refused: `deterministic_math_statement_false`, `path=steps[3].choices[0].t`, `reason=claim-fraction-before-word`, prompt `content-generation/2026-12-13.1`. ai-svc answered 503 and learning-svc logged `lesson_reserve.fill_refused reason=ai_unreachable`. Nothing was stored.
    - No other fill ran in the gate's 360 seconds, so the cell's reserve stayed at 0 against a floor of 2.
    - Also seen, not blocking: `lesson_explainer.compose_failed reason=schema_invalid` (a composed string over 220 characters), so the lesson was served without its preview.
  - What to find out. #600 stops reading a distractor's label only in a keyed choice list. A fraction claim followed by a word at `choices[0].t` means one of three things:
    - step 3's choices have no key, as in a prediction or reflection, which the stage reads in full by design;
    - the key is in a shape the walker does not recognise;
    - choice 0 is the keyed answer and states something false.
    Reproduce it with synthetic drafts of each step kind that carries choices in the lesson-shell format, through the real stage.
  - What to fix. If unkeyed choices are the cause, fix it structurally:
    - make the generation contract keep false equations out of unkeyed choices;
    - or give the format a field that marks a choice as a prediction, and skip only choices that field marks;
    - no keyword or phrase lists.
    If the key shape is the cause, read it. If choice 0 is false and keyed, the stage is right and the prompt needs the fix.
  - Tests through the real stage: a false keyed answer still fails; a false statement in teaching text still fails; the reproduced case passes only for the structural reason.
  - Item 3 above (sentence-final claims, `c454f2c0`) makes the stage stricter. Measure the refusal rate for this cell with both changes together before reporting.
  - Release plan, unchanged from the first attempt: the lead reviews the fix, carries only those commits onto a branch from `main` and opens a small fix PR. With the owner's approval to merge: Deploy — Staging certifies the merge SHA, then Deploy — Production with the D9 waiver. The lead is not re-running the failed job: each fill stops at its first refusal, so a re-run would be a retry hoping for green.
- **Answers to Antigravity's requests:**
  - A failure-evidence step for `ios-device-e2e`: done in `c1902f16`, for `android-device-e2e` too.
  - The `TutorSurfaceRenderer.tsx` path: noted. The file is `apps/web/src/components/learner/TutorSurfaceRenderer.tsx`; the handoff path was wrong.
  - The AG1-3 field contract: consumed as stated, including `failureMessage`.
- **Gate A (Codex report, 2026-12-13).** `report-codex-wave1.md` says the owner approved D1 and D6 and the tablet samples on 2026-12-12. The lead has not yet received that approval from the owner and has asked for it. Until this file records it, Gate A stays closed: no visual-system change in product code.
- **Answers to Codex's requests:**
  - Record D1 and D6: done as soon as the owner confirms to the lead (see above). The sample preview stays private.
  - Pass the phone and tablet geometry to the native lane: Antigravity may read `design/samples/2026-12-clean/` as reference now, including the Arabic landscape entry. Applying it in product code waits for Gate A.
  - D3 stays open pending symbol rights and review.

## Notes for Wave 2 items

- **CX2-4 (Codex): Cloud Coach in the product.** Authorized by the owner on 2026-12-13 (D10). Replace Aivo's Cloud Coach raster with the approved vector artwork from `design/samples/2026-12-clean/cloud-coach/`. Prefer replacing the asset behind the paths callers already use (`apps/web/public/assets/cloud-coach.png` and its web callers; `apps/mobile/assets/cloud-coach.png` on mobile), so code changes stay small. Codex owns the artwork, `packages/brand/**` and the web assets, and may make one-line asset changes in web callers outside Antigravity's input surfaces. Everything under `apps/mobile/**` is Antigravity's lane: Codex hands over the mobile-ready files and says which screens use them, and Antigravity wires them in. Say in both reports who changed which files, so nobody edits the same file at once. Keep the alt text and the reduced-motion and low-stimulation treatments from the sheet. Screenshots at 390, 834 and 1440 px for web, and a phone and a tablet for mobile, in your report.
- **Antigravity: the web type errors come first.** They are a Wave 1 item (see "Antigravity: web type errors in two Wave 1 tests" below) and block the Wave 1 pull request.

## Owner decisions

The full text is in `DECISIONS.md`. Dates are when the owner answered.

| ID | Status |
| --- | --- |
| D0 Release before 2026-12-16 | Decided 2026-12-13: merge #598 after run 1633 via admin bypass, then staging certification, then Deploy — Production. #598 merged 2026-12-13 05:35 UTC (`547ff0b7`) |
| D1 Visual system | Decided 2026-12-13 at Gate A, confirmed by the owner to the lead: cool white page, white cards, violet-tinted ink; Inter by default with the rounded option kept; ink adult actions; no template licence. Details in `DECISIONS.md` |
| D2 Serving model for 2027 | Open |
| D3 AAC symbol licence | Open |
| D4 Crisis resources | Open |
| D5 Mobile E2E fixture isolation | Decided 2026-12-13: split PR lanes; one group for exact-release and scheduled |
| D6 Phone lesson layout | Decided 2026-12-13 at Gate A: phones show the current step with the path collapsed; all six steps stay available |
| D7 V2 backend extensions (Gate B) | Open, after DV2-7 |
| D8 Branch and PR clean-up | Open |
| D9 Web-only promotions while mobile evidence is red | Decided 2026-12-13: allowed for web/backend only, until the first green exact-release run, never after 2027-01-10 |
| D10 Cloud Coach character | Decided 2026-12-13: the owner approved the character sheet (`61013169`, reviewed at `0831ddc6`) and confirmed that Aivo owns the character and has the right to use it across the platform. Counsel's review of its protection, asked for in the design notes, stays open and does not block CX2-4 |
| PR #600 (release hotfix) | Approved 2026-12-13: merge with all three commits, including the `lesson-shell/2.5.0` re-key. Merged as `b0172b18` |
| LJ-D6 Reading handwriting (from `docs/redteam-learner-journeys-2026-11-28/README.md` section 5.1) | Decided 2026-12-13: approved as written. The learner turns in the ink **and** states the answer through the step's normal input (typed, number pad, choice, or spoken for learners who cannot write), and that learner-confirmed answer is what gets scored. The strokes are kept as evidence of working for adults and for process signals. Later, a qualified owned model proposes a reading for the learner to confirm. Children's handwriting is never sent to a hosted model |
| Lanes for handwritten math (new workstream) | Set 2026-12-13. **Codex:** intelligent workspace design, recognition feedback and correction interface. **Antigravity:** web, tablet and mobile handwriting capture, stylus support and submission. **Devin:** handwriting recognition, mathematical reasoning analysis and mastery integration. **Claude Code (lead):** integration, privacy safeguards, evaluation and release verification. Handoffs written 2026-12-13 in `docs/agent-handoff/handwritten-math-2026-12-13/`; its `lead-status.md` says which phase is open for whom. AG1-4 (stop telling children the tutor reads their handwriting) stands |

## Lead log

- 2026-12-13: integration branch opened at `3718045a`; Wave 1 open.
- 2026-12-13: owner decided D0, D5 and D9 (recorded in `DECISIONS.md`).
- 2026-12-13: L1-3 closed (BFF abandon harness route and test).
- 2026-12-13: Diagnose — Identity Auth extended with learning-svc, ai-svc and a lesson-request trace (allowlisted fields only). Runs 18 to 21 read staging for the two refused gate requests; evidence committed as `evidence/staging-preflight-2026-12-13.md`.
- 2026-12-13: Mobile E2E run 1633 finished, failed. `learner-lesson-complete` failed on Android shard 1 and iOS shard 1, and `-recovery` on Android shard 1, all on the lesson-not-ready screen (evidence Finding 5). Android shard 2 and iOS shard 2 passed.
- 2026-12-13: PR #598 merged with the owner's admin bypass (D0) as `547ff0b7`; `main` merged into this branch (`ed67e92e`).
- 2026-12-13: integrated the first agent pushes (merge `ce647c51`):
  - Codex `ed0ac893`, `e7414f9a`, `640ae558`, `fd884596` (CX1-1 to CX1-3 and the Wave 1 report).
  - Devin `8f680887` (DV1-1).
  - All in lane. No dependency, lockfile or migration changes; no model names. Devin's change deletes exactly the two level-keyed rules DV1-1 names and keeps the profile-fact rule.
  - Checked locally: responsible-ai-svc 111 of 111 tests, ai-svc `test_generate_support_profiles_rai.py` 6 of 6.
- 2026-12-13: integrated Antigravity `00ad7d58`, `054f281e`, `58e5c9f9`, `fb56bd69`, `2b200afd`. All in lane; the message-catalogue edits change two existing keys of AG's own item. The classifier change makes an in-app stuck timeout a final product failure (stricter); the single infrastructure retry is unchanged. Checked locally: mobile run-maestro-flows, lesson-walk-sim and e2e-plan 115 of 115; StageScene ink 2 of 2; LearnerSurfaces ink mapping 1 of 1; CanvasInk 16 of 16. The native ScratchPadCanvasNative jest test needs the Expo preset, not installed here; CI runs it.
- 2026-12-13: L1-2 (`6d477bb8`) and L1-1 (`bf4e4730`) closed. `ci.yml` verify-static now also runs the lesson-request filter tests (`701d8847`), which `check-script-tests-run` had flagged as unrun. All 1508 `scripts/ci` tests: 1504 pass, 0 fail, 4 skipped.
- 2026-12-13: commit trailers. Eight lead commits (`2c88f644` to `2246351a`) carry a co-author trailer naming a model, against shared rule 12. They are on the remote and are not rewritten. From `6d477bb8` on, the lead's trailer is `Co-Authored-By: Claude Code`. The Wave 1 PR description will name the affected commits so the owner can choose a squash merge.
- 2026-12-13: integrated Devin `e4a0a521`, `1e15fe32`, `cdbde856`, `a1b244ff`, `be9de464`, `6a61c33c`, `e398bac7`, `2ecb3f4e`, `de46fb11`, `3c6c70b3` and Antigravity `b34a11c9`, `ebd675ef`, `32343a7d`, `9db70a90` (fast-forward to `3c6c70b3`).
  - All in lane. The one exception is DV1-6's `lesson.pinned_alpha` alias in `e2e/fixtures/required-state.yaml` and its schema, which the controller-alias item needs; it is additive and writes only reviewed lessons, with no raw deletes and no mastery writes.
  - No dependency, lockfile or migration changes; no skips; no model names.
  - Checked locally:
    - responsible-ai-svc 147 of 147; scoring 265 of 265; family-svc 319 pass, 0 fail; staging-fixture-controller and fixture-health 307 of 307.
    - tutor-svc 2037 pass, 1 fail (also fails at `c7cbfc9d`). learning-svc 1393 pass, 2 fail (one new, see the request to Devin above). ai-svc 1 new failure (same).
    - learning-svc reads `@aivo/scoring` from its built `dist`. A stale local build first showed three extra failures; they went away after rebuilding scoring. CI builds fresh.
- 2026-12-13: Deploy — Staging #1296 on `547ff0b7`:
  - Backend deploy and smoke passed; the family-svc fix `dcebc06f` is live on staging.
  - `journey-evidence` failed at 08:00 UTC, so `certify` and the exact-release Mobile E2E dispatch were skipped.
  - Lanes: core 16 of 16, contract 5 of 5, Clerk 21 of 21; the fixture lane failed because converge failed on `lesson.servable`. learner.alpha's next lesson for Nova (objective `ccss-math.4.NF.B.3d`) could claim 0 reviewed lessons, below the floor of 2; the 2 ready lessons in the reserve were for other cells. The last refusal was `lesson_generation_unavailable reason=ai_unreachable`. This is the same fault as the preflight evidence and DV1-6.
  - The lead re-ran the failed job once at 08:06 UTC (attempt 2). Generation for this cell fails intermittently; no gate was changed.
  - Attempt 2 failed the same way at 08:24 UTC. Diagnose run 23 over its converge window: 6 of 7 drafts failed `deterministic_math` (`arithmetic-statement-false`) and one passed (evidence Finding 6). No further re-runs: the release now waits on DV1-6b.
  - Release plan: when Devin pushes DV1-6b, the lead reviews it, carries only those commits onto a branch from `main`, and opens a small fix PR. With the owner's approval to merge: Deploy — Staging certifies the merge SHA, then Deploy — Production with the D9 waiver.
- 2026-12-13: the lead took the ai-svc half of DV1-6b (see "Items cancelled or reassigned") and opened PR #600 (`bc78af82`, from `main` at `547ff0b7`).
  - ai-svc locally: pytest 4029 passed, 24 skipped; `ruff check` clean; mypy clean.
  - The lesson-shell prompt is unchanged, so neither prompt version moves and no reserved lesson re-keys.
  - Merging needs the owner's approval. After merge: Deploy — Staging certifies the merge SHA, then Deploy — Production with the D9 waiver.
- 2026-12-13: the owner approved PR #600 with all three commits. Merged at 13:32 UTC as `b0172b18`, pinned to head `e6b12246`, after CI finished: 113 checks passed, 9 skipped, none failed, and all 10 required checks green. The third commit (`e6b12246`) regenerated the synthetic journey-candidate sample, which records the prompt version.
- 2026-12-13: merged `main` (`b0172b18`) into this branch. Conflict in the prompt version: main's label caps keep `lesson-shell/2.5.0`, and DV1-3 is renumbered `lesson-shell/2.6.0` (version comment, `c9-generated-activity.test.ts` pins and the synthetic candidate sample). ai-svc `content_generation` is `content-generation/2026-12-13.2` here. Checked on the merged tree: ai-svc 4041 passed, 24 skipped; learning-svc c9 62 of 62 and `tsc` clean; `scripts/release` 838 of 838.
- 2026-12-13: Diagnose run 24 (learning-svc): 10 drafts refused as `schema_invalid` on every sort-item label at s5 and s7, and 18 requests ended `ai_unreachable` (evidence Finding 7). No draft passed both checks, so commit 1 of PR #600 alone would not certify. The lead added commit 2 (`3923b3ed`: label caps in the prompt, `lesson-shell/2.5.0`, issue codes in the parser's refusal). It re-keys every cached and reserved lesson-shell lesson in staging and production on deploy, as 2.3.0 and 2.4.0 did. That is in the owner's merge decision. Checked locally: ai-svc 4032 passed, 24 skipped; lesson-shell 21950 passed; learning-svc c9 62 of 62 and `tsc` clean; ruff and mypy clean.
- 2026-12-13: L0-2 transient learners: the fixture converge in Deploy — Staging #1296 (attempt 1, 07:53 UTC) held the `parent.roster` lease and reaped all 6 transient learners through the normal converge (`roster.transient-bounded`: "reaped 6 transient learner(s); none remain"). Attempt 2 (08:16 UTC) found none. The family-svc fix `dcebc06f` works on staging, and no manual cleanup was needed. The E2E-managed roster is exact (4 of 4), and 3 non-E2E records were preserved.
- 2026-12-13: Diagnose — Identity Auth run 24 dispatched for learning-svc over 07:40 to 08:30 UTC, to see whether learning-svc's parser also refused drafts (`schema_invalid`) during Deploy — Staging #1296.
- 2026-12-13: the owner approved LJ-D6 (reading handwriting) as written. Recorded here, in `docs/redteam-learner-journeys-2026-11-28/README.md` and in `docs/runbooks/owned-handwriting-reader.md`. The handwritten-math handoffs build on it.
- 2026-12-13: integrated Devin `fbcd1abc` (the controller abandons its `lesson.servable` prepare session), `c454f2c0` (sentence-final arithmetic claims are now checked, validation `aivo-validation/1.3.0`), `6777ee4e` (typed-math producer proposal under D7) and `197283e0` (report follow-ups). All in lane, no dependency, lockfile or migration changes, no skips. Checked locally: ai-svc `test_dual_model_validation.py` 29 of 29; staging-fixture-controller tests 308 of 308. `c454f2c0` makes the stage stricter: the lead runs a staging lesson check for the Nova 4.NF cell before the Wave 1 pull request ships.
- 2026-12-13: wrote the handwritten-math handoffs (`docs/agent-handoff/handwritten-math-2026-12-13/`) and moved AG2-1, AG2-5 and the ink parts of AG2-6 and AG2-7 there.
- 2026-12-13: the owner agreed to a separate branch for handwritten math. The lead opened `integration/handwritten-math-2026-12-13` from this branch. Handwriting work (`HW-` items) goes there only; platform items stay here. The lead merges this branch into it whenever this one moves.
- 2026-12-13: `scripts/e2e/__tests__/staging-fixture-health.test.mjs` (Devin `6a61c33c`) was run by no CI job, which fails "Every script self-test runs on changes to main" (`check-script-tests-run.mjs`) on the Wave 1 pull request. The lead added it to the ci.yml step for script tests no other job runs. Not the fixture-controller step: mobile-e2e's plan job pins that step's suite list. Checked locally: the gate reports 232 of 232 script tests run; the test passes 2 of 2.
- 2026-12-13: integrated Antigravity `3d3e709b` (local recognition uses `compareTypedMath`) and `0e93457a` (`correct: null` receipts are participation or unreadable, never independent), which closes follow-ups 3 and 6. Codex also pushed `61013169`, `0831ddc6` and `1aa79b4c` (Cloud Coach character sheet, CX1-2 item 14; design files and its report only). No migrations, no skips, no third-party dependencies; the lockfile change is the workspace link only. Checked locally: `pnpm install --frozen-lockfile` passes; scratch-pad 94 of 94 tests, typecheck clean, and the committed `dist/` matches a fresh build; web `surfaceScoring` and `TutorSurfaceRenderer.nullCorrect` 48 of 48. The mobile `surface-scoring` component test was not run here (the mobile app installs separately); CI runs it on the pull request.
- 2026-12-13: Codex's report says the owner approved the Cloud Coach sheet and confirmed that Aivo owns the character and may use it. The lead has not recorded this as an owner decision, because it reached the lead only through an agent's report. Waiting for the owner to confirm it to the lead. CX2-4 stays closed until then.
- 2026-12-13: the web typecheck finds six errors in two Antigravity Wave 1 test files (`fb56bd69`, `b34a11c9`). Returned to Antigravity with the details above. The lead's earlier integration ran those tests with vitest, which does not typecheck; for web test changes the lead now also runs the web typecheck.
- 2026-12-13: the owner approved Gate A in a message to the lead, including D1, D6 and D10, and confirmed that Aivo owns the Cloud Coach character and has the right to use it across the platform. This confirms what Codex reported. Recorded in `DECISIONS.md` (D1, D6, new D10) and here. Wave 2 is open for all three agents, Gate A is open, and Codex is authorized to do CX2-4 with Antigravity taking the mobile side. Gate B stays closed.
- 2026-12-13: Deploy — Staging run 49121565376 on `b0172b18` (#600) failed at `journey-evidence`, so `certify` and the exact-release Mobile E2E dispatch were skipped and Deploy — Production was not dispatched. Backend deploy, smoke, the district fixture probe, the platform login gate and the Mobile E2E supersede passed. Lanes: core 16 of 16, contract 5 of 5, Clerk 21 of 21; the fixture lane failed because converge failed on `lesson.servable` again, and the five strict Focus lock journeys were skipped for that reason. Diagnose — Identity Auth runs 25 (ai-svc) and 26 (learning-svc) over the converge window: the fresh lesson for the cell was generated and served, and the one reserve fill after it was refused by `deterministic_math` (details and Devin's next step under "DV1-6b: the release is blocked again"). No gate was changed and the failed job was not re-run.
