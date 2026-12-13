# Lead status: platform red-team waves

Read this before each work item. The lead (Claude Code) updates it whenever a wave opens or closes, an item is cancelled or reassigned, or the owner decides something.

Last updated: 2026-12-13 by the lead (third lead session of the day; it took over at `7cff6911`, merged the D14 handoff at `45043090` and opened D14 Phase A).

## Open wave

**Wave 2 is open** (2026-12-13) for Codex, Devin and Antigravity, as written in your handoff files. **Gate A is open:** the owner approved the visual system (D1), the phone lesson layout (D6) and the Cloud Coach character (D10), so Wave 2 visual work may change product code within the approved treatments in `DECISIONS.md`. **Gate B is still closed:** no backend extension (rule 11) until this file records D7. **D11 is recorded** (2026-12-13): the adaptive exploratory learner experience is the approved direction for learner surfaces on web, tablet and mobile, and the official Aivo Learning logo is a mandatory acceptance criterion for CX2-1, CX2-2, CX2-3, CX3-1 and the matching mobile work. Read `DECISIONS.md` D11 and the "D11" section below before your next learner-facing item.

Wave 1 items that are still open come first, then Wave 2 in the order below. Wave 1 ships in its own pull request, as before.

**D12 and D13 are recorded** (2026-12-13): learning organised by subject with the Cloud Coach as the one character, and a design that works at every functioning level and grade. They were written on the lead's authoring branch as "D10" and "D11" and reached this branch late. Read the "D12 and D13" section below. The lead merged them here on 2026-12-13 (`fd7bf271`) and added their items to the order below.

**D14 Phase A is open** (2026-12-13, from `45043090`) for Codex (CX2-5), Devin (DV2-10) and Antigravity (AG2-9): samples, a data inventory and an interaction specification for the admin dashboards rebuild, with no product code. Read the "D14" section below before you start. Phase A is one bounded delivery: do it, push, write your Phase A report, stop, then return to the wave order. A release blocker always comes first: if anything returns to you from release PR #601 or blocks a pull request to `main`, do that and say so in your report.

The table was rewritten on 2026-12-13 from the three Wave 2 reports. "Reported closed" means the agent's report says so and the lead has read the commits' lanes and paths but has **not yet run the checks** (see "Lead items in Wave 2", "Wave 2 pushes not yet verified").

| Agent | Order |
| --- | --- |
| Codex | **Next: CX2-5 Phase A** (the D14 samples; see "D14"). Then the parts of CX2-1 and CX2-3 your report leaves open, CX3-1 preparation in the D11 direction (see "D11"), and the handwritten-math samples (HW-CX1) on the other branch. The D12 parts of CX1-2 items 1, 2 and 10 still wait for the owner's answer on tutor names. Reported closed: D11-R12 (`5c66ba18`), the three CX1-4 follow-ups (`cff19e0a`), the CX2-1 foundation (`fd46e215`, `2675f0b7`), CX2-2 with D11-R2 (`863b91da`), CX2-3 F03 to F05 (`a558007d`), the D12 samples for items 13, 15 and 16 (`5cee3ffb`). D11-R1, CX1-4 and CX2-4 are integrated |
| Antigravity | **Next: AG2-9 Phase A items 1 to 3** (interaction specification, gaps today, test plan; see "D14"). Item 4, the review of Codex's samples, when Codex pushes them. Then Wave 2 AG2-2, AG2-3, AG2-4 and the non-ink parts of AG2-6 and AG2-7; the presentation fields of AG2-8 once Devin's DV2-9 lands; the handwritten-math items (HW-AG1) on the other branch. Reported closed: D11-R11 G1 (`2a545e35`), D11-R3 (`a4cb8ce7`), D11-R4 (`f8561ec9`), the mobile Cloud Coach (`a8899501`), D11-R5 (`a0485205`), AG2-8 on mobile (`285b9997`). The six web type errors are fixed (`6b14a94b`) |
| Devin | Anything that returns from release PR #601 first. Then finish D11-R6 and D11-R7, which your report shows in progress. **Then DV2-10 Phase A** (the D14 data inventory; see "D14"), ahead of DV2-9: Codex's samples and the owner's gate wait on the inventory, and DV2-9 waits on the lead's answer to your proposed type change, which the lead still owes you. Then DV2-9 and the other Wave 2 DV2 items, and the handwritten-math Phase 1 items (HW-DV1) on the other branch. DV2-7, DV2-8 (D12) and the band proposal in DV2-9 stay proposals until Gate B; DV2-7 also covers D11's per-subject placement and the six-beat mapping. Reported closed: the explainer length item (`15e8841e`) |
| Lead | Release PR #601 (CI green, waiting for the owner's approval to merge; D0 closes on 2026-12-16). L2-7, the D14 rebuild (see "D14"). Owed and not yet done: the checks on the Wave 2 pushes `5c66ba18` to `7cff6911`, the answer to Devin's DV2-9 type change, and Codex's request to add the raw-colour check to the static checks. L2-1, L2-2 and L2-3 are done; L2-4 is diagnosed and waits on PR #601; the L2-5 proposal is written and waits for the owner; L2-6 (the D13 render matrix in CI) is open (see "Lead items in Wave 2") |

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
  - The "labelled misconception passes" test from the spec is not in #600. **Correction (lead, 2026-12-13):** an earlier version of this note said the lesson-shell format has no field that labels a misconception. That was wrong: `choiceSchema` in `packages/lesson-shell/src/types.ts` has an optional `misconception: { id, feedback }` on a choice. #600 skips a wrong choice's label in a keyed list whether or not it carries that field, so the outcome is the same. An unlabelled false equation elsewhere fails, as specified.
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
  - Item 3 above (sentence-final claims, `c454f2c0`) makes the stage stricter. **Correction (lead, 2026-12-13):** an earlier version asked Devin to measure the refusal rate for this cell. Devin cannot (rule 3: no staging); the lead measures it, and staging certification of the release is that measurement. Devin's report says it is unmeasured, which is right.
  - Release plan, unchanged from the first attempt: the lead reviews the fix, carries only those commits onto a branch from `main` and opens a small fix PR. With the owner's approval to merge: Deploy — Staging certifies the merge SHA, then Deploy — Production with the D9 waiver. The lead is not re-running the failed job: each fill stops at its first refusal, so a re-run would be a retry hoping for green.
- **DV1-6b fix: release PR #601 (lead, 2026-12-13).**
  - Devin's `c5999033` is reviewed and carried onto `claude/vigilant-babbage-b0yo6d` from `main` (`b0172b18`) as `d2370ece`. It adds one hard rule to the LESSON_SHELL contract: a false equation only as the label of a wrong choice in a keyed list, and the mistake in words everywhere else. The `deterministic_math` stage does not change.
  - Version numbers: on `main` the fix takes `content-generation/2026-12-13.4`, because `.2` and `.3` here also carry DV1-3, which `main` does not. When `main` is merged back here, this branch keeps `.3`, which already has the rule.
  - Correction to Devin's report: the version bump does not invalidate stored reserves. Reserve rows are keyed to learning-svc's `LESSON_PROMPT_VERSION` (`services/learning-svc/src/services/lesson-reserve.ts`), which the fix does not change.
  - Checked: ai-svc on the release branch 4,034 passed, 24 skipped, `ruff` and `mypy` clean; on this branch 4,044 passed, 24 skipped.
  - Merging #601 needs the owner's approval. After merge: Deploy — Staging certifies the merge SHA, then Deploy — Production with the D9 waiver, before 2026-12-16.
- **Devin: the lesson explainer length (second item from run 49121565376).** `lesson_explainer.compose_failed reason=schema_invalid`: a composed string over 220 characters, so the lesson was served without its preview. Not blocking the release. Find which field exceeds the cap and fix it at the composer or the prompt, without raising the cap.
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
- **CX1-4 (Codex): activity designs for individual access needs.** The owner gave Codex this item as a written addendum. Codex reported that the addendum's two references, `evidence/d11-alignment.md` and a CX1-4 section of `handoff-codex.md`, were not on this branch. They were on the lead's authoring branch (`claude/laughing-ritchie-8qm4se`), which had not been merged here. It is merged now (`fd7bf271`): the file is `evidence/d13-alignment.md` and the section is in `handoff-codex.md`. CX1-4 is accepted as design evidence. The lead's check of it against that section is under "D12 and D13" below and leaves three small follow-ups for Codex. Integration record: lead log, 2026-12-13.
- **Answers to Codex's requests (`report-codex-wave2.md`, D11-R1 section):**
  - Reproduce the seven commands and review D11-R1: done, all seven exit 0 and match the committed results (see "Second evidence review"). D11-R1 is closed for the design evidence.
  - D11-R2 to R11 stay in their lanes; localization, right-to-left, device, switch, AAC, gaze, voice and partner checks stay open (D11-R5, D11-R9); D3, D7 and Gate B are unchanged.
  - **New, blocking: D11-R12.** `Aivo-Adaptive-Design.pdf` grew from 3,000,132 to 6,140,027 bytes in `8b6baa64`. The no-large-weights gate in verify-static fails any tracked file over 5 MiB (5,242,880 bytes), so a pull request from this branch fails. Make `review.py` produce a PDF under the limit with the same 24 pages and 84 captures (smaller capture scale or compressed images), and say the new size in your report. The lead will not add the file to the gate's allowlist: that list pins exact bytes for a few reviewed files, and a regenerated PDF is not one of them.
- **Answers to Codex's requests (CX1-4 section):**
  1. The missing files were on the lead's authoring branch and are merged here (`fd7bf271`), as above. The six commands are reproduced.
  2. Six choices stay a layout stress case. The planner resolves six to four today (42 of 42 in `contract-results.json`); changing that is a planner decision, which needs the owner (D7). D3 stays open; the 896 symbol rows keep their waiting state.
  3. Native parity and physical switch, gaze, screen-reader, AAC and partner trials: Antigravity's D11-R5 and D11-R9, and the lead's device runs before any learner rollout. Language review by native speakers and CVI fit with learners are not something any lane here can do; they go to the owner as open items.
  4. Production equivalents, response permissions, item freshness, evidence classification and Virtual Brain integration: not approved by this design. They stay behind D11-R6, D11-R7 and Gate B.
- **Antigravity: two notes for D11-R3.** (1) `apps/mobile/src/components/AivoWordmark.tsx` already renders the official file with the translated `brand.logoAlt` label; using it in `LearnerHeader.tsx` closes the label finding. (2) `LearnerAppLayout.tsx` hides `LearnerHeader` in lesson mode (`lessonMode ? null : <LearnerHeader … />`), so a mobile lesson shows no logo. That is the mobile counterpart of D11-R2 and is now part of D11-R3.

## Lead items in Wave 2

- **L2-1 is done** (`a4e314ad`). `apps/mobile/.maestro/known-failures.json` lists each flow known to fail, with a tracked issue or pull request, an owner and an expiry of at most 30 days. Every shard and device job of `mobile-e2e.yml` writes a section to its job summary: new failures first, then failures the ledger covers, then flows never executed, then entries whose flow passed there. The `mobile-e2e-verdict` job fails the run when an entry is past its expiry. verify-static fails a malformed ledger or an entry for a flow that does not exist. The ledger never passes a failing flow or takes one out of a lane. It starts with the two failures of run 1633 (`learner-lesson-complete` on both platforms, `-recovery` on Android), tracked in PR #601 and expiring 2026-12-20. Add an entry only for a failure seen in a run; the format is in `apps/mobile/.maestro/README.md`.
- **L2-2 is done, with a limit the owner must decide** (`ae5b12b1`). `.github/CODEOWNERS` names an owner for the flows and their runner, the Studio and stage packages and components, the lesson shell and the staging fixtures. It cannot request a review today: 39 of the last 40 pull requests were opened by the one account that is also the only reviewer, GitHub does not request a review from a pull request's author, and `main`'s rule set has `require_code_owner_review: false`. Turning that on would block the owner's own pull requests. A real flow-owner review needs pull requests opened from a different account than the reviewer's.
- **L2-3 is done** (`a95936d5`, `f66e685e`).
  - The web flag gate now sees every way the web app reads a flag (`enterpriseFeatureFlags.<key>`, a resolver call read directly or through a variable, optional chaining, bracket access and destructuring). It found one undeclared read, `learnerExperienceV2`, so `AIVO_FEATURE_LEARNER_EXPERIENCE_V2: "false"` is now declared in the web and backend ConfigMaps and added to the parity list. `"false"` is the code default, so nothing changes at run time; turning it on stays a Gate B decision.
  - A new check in the `flag-change-declared` job fails a pull request that changes the value of a learner-surface flag (Learner Stage, the Unified Learning Studio, Learner Experience V2) in a ConfigMap, an overlay, a helm values file or `apps/mobile/eas.json`, unless the same pull request changes a matching flow or spec, or adds a record under `docs/release/flag-evidence/` that names the flag and links the Actions run.
  - **For the pull request from this branch:** its description needs a `## Flag changes` section that names `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, or `check-flag-change-declared` fails. It is the only flag key this branch changes.
- **Official logo gate (D11 acceptance gate 1)** (`11453dcd`). `scripts/ci/check-official-logo.mjs` pins the six official logo files and the mobile copy by SHA-256, requires every design sample that declares a learner header to embed an official file whole with alt text and no typed brand, and holds each registered learner header to the brand component. It finds three samples today (adaptive, activity sheets, Cloud Coach sheet) and passes them. Two headers are registered as open: the web lesson header (D11-R2) and the mobile learner header (D11-R3). They are printed, not failed. **To close one, fix the header and delete its `open` line in `LEARNER_HEADERS`**; the gate fails if a header marked open starts passing, so the marker cannot be left behind.
- **L2-4 is diagnosed** (`evidence/staging-deploy-2026-12-13.md`). Of the last 30 Deploy — Staging runs, 19 failed, 16 of them in `journey-evidence`, and 15 of those 16 because staging could not serve a reviewed lesson to the fixture learner. Since run 1292 that is the only failure, and its fix is release PR #601. Certification of that merge also replaces the stale evidence from run 1295. The lead does nothing more on staging until the owner approves PR #601.
- **L2-4, a second reading.** The lead of the lesson-journey workstream (another lead session, branch `ccr-586d77dd-r9ib4p`, `docs/release/lesson-journey-fix/COORDINATION.md`, entry of 16:00 UTC) read run 1297 the same way and adds a code finding, not confirmed without logs: a draft that ai-svc rejects at validation reaches learning-svc as `ai_unreachable`, which ends the reserve fill at the first rejected draft. Its proposed fix is not applied and waits for the owner. That branch also holds one learning-svc fix that is not on `main` (`c2f0a705`, readiness rotation). Neither belongs to this workstream; the lead has not merged or changed them.
- **L2-5 is written and waits for the owner** (`proposal-branch-pr-cleanup.md`, list in `evidence/branch-cleanup-2026-12-13.csv`). The policy in D8 would close 3 pull requests (6, 17 and 20, drafts from July) and delete 358 branches; it leaves 441 branches undecided, in four classes. Nothing has been closed or deleted.
- **Gates run locally before the pull request** (2026-12-13, on `13ad8617`): the 43 static gates of verify-static, every script self-test (3,043 tests in 236 files) and the checks above. 40 gates pass, 1 fails (the large-file gate, D11-R12) and 2 could not run here (below). Two real failures, both from integrated agent work and both missed at integration: the journey manifest's fixture revision (fixed by the lead, `9a71a119`) and the PDF size (D11-R12, Codex). **Not run here**, because the tools are not in the lead's environment: the Dockerfile build-context probe (no Docker daemon), the helm-rendered guardrail-flags gate (no helm), actionlint, gitleaks, and the typecheck, lint and test jobs. CI runs them on the pull request.
- **The Wave pull request: one question for the owner.** This file says Wave 1 ships in its own pull request, but the branch now also holds Wave 2 work (CX2-4 in product code, the design samples, the lead's CI items). Either the pull request is the whole branch, or the lead cuts a Wave 1 branch from `main` and carries the Wave 1 commits onto it. The owner decides; the lead recommends the whole branch, because CX2-4 touches 26 web callers that Wave 1 tests already cover and a split would re-test everything twice. Before either: the staging lesson check for the Nova 4.NF cell that `c454f2c0` owes, which needs an Action run.
- **L2-6 is open** (the D13 render matrix in CI; `LEAD-INTEGRATION.md`). It arrived with the authoring-branch merge on 2026-12-13. It starts with the cells that pass today and uses the L2-1 ledger's pattern for cells still open.
- **L2-7 is open** (the D14 admin dashboards rebuild). Everything about it is in the "D14" section below.
- **Wave 2 pushes not yet verified (lead, 2026-12-13, third session).** Seventeen commits reached this branch after the last lead entry (`dd1e7172`): Codex `5c66ba18`, `cff19e0a`, `fd46e215`, `863b91da`, `a558007d`, `2675f0b7`, `5cee3ffb`, `a837af82`; Antigravity `2a545e35`, `a4cb8ce7`, `f8561ec9`, `a8899501`, `a0485205`, `285b9997`, `7cff6911`; Devin `15e8841e`, `b8bff496`.
  - Read so far: every commit carries its `Lane:` trailer. `a4cb8ce7` and `863b91da` each change `scripts/ci/check-official-logo.mjs`, a lead file, as the lead asked: each deletes its `open` marker (D11-R3 and D11-R2), and `a4cb8ce7` also registers the mobile lesson chrome as a second native header, which makes the gate stricter. One point to settle: Codex's `fd46e215` changes `apps/mobile/src/theme.ts` and a mobile test, and everything under `apps/mobile/**` is Antigravity's lane. `a558007d` changes the mobile message catalogues, which rule 7 allows for keys the item owns.
  - Not done: the install, typechecks, test suites and the 43 static gates on the integrated head, and the review of each commit against rule 4. Until they are, "reported closed" in the order table is the agent's statement, not the lead's.
  - Requests the lead still owes an answer to: Devin's DV2-9 type change (`report-devin-wave2.md` section 3); Codex's requests 1 to 3 (`report-codex-wave2.md`: the full suites, the raw-colour check in the static checks, the native Inter registration, which is Antigravity's lane); Antigravity's requests 1 to 3 (`report-antigravity-wave2.md`).
- **The handwritten-math branch is behind.** `integration/handwritten-math-2026-12-13` (`e9245b12`) does not have this branch's commits after `2623bffb`. The lead merges this branch into it once the owner confirms the new lead session may push there.

## D11: adaptive exploratory learner experience

The owner approved D11 on 2026-12-13; the decision text is in `DECISIONS.md`. This section holds the lead's evidence review, the remediation items, the acceptance gates and the order of work. The coverage matrix the owner asked for is `d11-coverage.md` in this folder.

### Evidence review (lead, 2026-12-13)

The lead reran all six checks in `design/samples/2026-12-clean/adaptive-explore/` on the integration branch at `0aff23d3`, after `pnpm turbo build --filter="./packages/*"`, with the Python Playwright package and the pre-installed Chromium. Every command exited 0, and every output matched the committed results except the browser version (Chromium 158 here, 138 in Codex's run).

| Check | Command | Result |
| --- | --- | --- |
| Layouts and interactions | `python check.py` | 2,760 layouts (552 at each of four viewports, plus 276 at each of two more); 3,136 interaction states; 84 profile mappings; 7 lesson examples; the phone path holds 6 steps at 390 × 844, 834 × 1112 and 1112 × 834; no off-page requests, no page errors |
| Practice policy | `python check-policy.py` | 552 cases (420 + 40 + 92); 184 phone control measurements, smallest 64 × 64 CSS px |
| Contrast | `python contrast.py` | 828 configurations; smallest learner text 18 px; lowest ratio 6.39:1 |
| Contracts | `node check-contracts.mjs` | 7 fixture matches, 5 scene-and-mark examples, 299 malformed scenes rejected, 1 novel scene, 280 generated checks, 7 foreign contracts and 7 nested private fields rejected |
| Repository formats | `node check-repository.mjs` | 7 fixture matches, 24 scene configurations, 2 activity plans, 16 parsed steps |
| Review PDF | `python review.py` | Eight pages regenerated; the lead viewed the 390 × 844 open, structured and independent views, the expanded phone path, both tablets and 1440 × 900 |

What the evidence shows: the phone path collapses behind one control and expands to six steps; tablets show all six; learner targets are at least 64 px and learner text at least 18 px; contrast clears 4.5:1 everywhere measured; the independent check withholds coaching and confirms only on "Use this answer"; no data leaves the page. What it cannot show: real lesson generation, scoring, a native surface, device input (switch, AAC, voice, partner), symbol users (D3), right-to-left or non-English copy, and the official logo, which the sample does not use.

### Second evidence review (lead, 2026-12-13): D11-R1 and CX1-4

Rerun on this branch with the Python Playwright package and the pre-installed Chromium (158; Codex used 138), after `pnpm install --frozen-lockfile` and `pnpm turbo build --filter="./packages/*"`. The CX1-4 commands ran from a copy outside the repository so no tracked evidence was rewritten. Every command exited 0, and every result matched the committed file except the browser version.

| Sample | Command | Result |
| --- | --- | --- |
| Adaptive (`8b6baa64`) | `python check.py` | 16 logo views (4 viewports × 4) against the official file, 8,520 layouts, 3,136 interaction states, 84 profile mappings, 184 phone controls at 64 × 64 or more, no off-page requests, no page errors |
| | `python check-tutors.py` | 14 tutors, 16 subjects, 64 activities, 5,376 renders, 175 audio clips, 64 switch paths |
| | `python check-policy.py` | 1,380 structured cases, 40 independent checks, 284 held cases, 9 phone supports |
| | `python contrast.py` | 56 pairs, lowest 6.39:1, smallest text 18 px |
| | `node check-contracts.mjs` | 7 fixtures, 299 malformed scenes rejected, 280 generated checks |
| | `node check-repository.mjs` | 672 planner cases, 16 routes, 14 tutors, 24 scenes, 2 plans, 16 steps |
| | `python review.py` | 24 pages, 84 captures; the lead viewed pages 1 to 4 and 21 to 24 |
| Activity sheets (`2296a195`) | `node verify-contract.mjs` | 8 carriers, 14 grades, 42 register and content pairs, 98 target calculations, 168 plans; six requested choices resolve to four in 42 of 42 |
| | `node verify-passage.mjs` | 61 topics, 244 segments, 28 distinct bodies, longest 468 characters |
| | `python matrix.py` | 3,584 links (2,688 ready, 896 held for symbols), 12,544 grade mappings, 161,280 modifier cases, 7,168 renders |
| | `python verify.py` | 6,375 layouts (1,275 at each of five viewports), 48,640 targets with a smallest of 64 px, 76,590 text measurements with a smallest of 18 px, 800 counted checks, 140 decoded clips, lowest contrast 6.73:1, no page errors, no external requests |
| | `python review.py` | 16 pages, 61 captures; the lead viewed pages 1 to 4 and 13 to 16 |
| Cloud Coach sheet | `python ../cloud-coach/verify.py` | 208 passed, 0 failed |

The lead's own negative tests of `check.py`, on changed copies: a typed brand fails ("official learner header image required"), one flipped byte in the embedded image fails ("image differs from pinned Aivo logo"), and empty alt text fails. The embedded file is `apps/web/public/assets/aivo-logo-purple-sm.png`, git blob `1c1c1319`. The logo is on every PDF page and in every learner header the lead viewed.

What CX1-4 shows: eight activity kinds on carriers the product already has, four age registers, choice loads of 2, 3, 4 and 6, four reading loads and seven response modes, in ten languages including Arabic right to left; check-in and reflection can be skipped and infer nothing; the learner view shows no grade, placement reason, score or answer key. What it cannot show is unchanged from the first review, plus: the 896 symbol variants are a waiting state (D3); audio is English only; switch and gaze are simulated; nothing is submitted, scored or written to the Virtual Brain.

### Remediation items

Each failed or missing verification is an item. None of them weakens a gate.

| Item | Finding | Owner | Done when |
| --- | --- | --- | --- |
| D11-R1 **(done for the design evidence, `8b6baa64`; lead review above)** | The sample's brand is typed text: `<div class="brand" aria-label="Aivo">aivo</div>` styled at 39 px in `#7c3aed`, inside the reviewer toolbar, not a learner header. The PDF page headers also use typed "aivo". | Codex | The sample's learner header shows the official logo embedded from the repository file's own bytes (not redrawn, traced or retyped), with alt text, at 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 900; the PDF is regenerated with it; `check.py` fails if the header brand is text or its image bytes differ from `apps/web/public/assets/aivo-logo-*.png` |
| D11-R2 | Product web: the learner app shell shows `AivoLogo` (`apps/web/src/components/learner/LearnerAppShell.tsx:235`), but the lesson header (`apps/web/src/components/learner/lesson-shell/LessonHeader.tsx`) shows no logo. | Codex (CX2-2 learner header, then CX3-1) | Every learner surface in CX3-1 carries the official logo in its header through `AivoLogo` or its successor, with a test that pins the asset path and alt text; then the `open` line for the lesson header is removed from `scripts/ci/check-official-logo.mjs` |
| D11-R3 | Product mobile: `apps/mobile/src/components/LearnerHeader.tsx:59` shows the official logo with no accessibility label. Added 2026-12-13: `LearnerAppLayout.tsx` hides that header in lesson mode, so a mobile lesson shows no logo. | Antigravity | The logo has a translated label (or is marked decorative where a labelled brand already exists in the same header), with a component test; the mobile lesson chrome carries the official logo too; then the `open` line for this header is removed from `scripts/ci/check-official-logo.mjs` |
| D11-R4 | The product's phone help controls in the scaled StageScene are 34 px (Codex's finding, `report-codex-wave2.md` request 3); `CloudCoachStrip` is not mounted yet (request 1 and 2). | Antigravity (web input surfaces) | Codex's requests 1 to 3 done in `StageScene.tsx`: strip mounted below the scaled artwork, prompt and response reflowed outside the scaled scene on phones, every learner action at least 64 px at 390 × 844, every existing behavioural assertion kept |
| D11-R5 | No native evidence. | Antigravity | Phone and tablet evidence equivalent to the web checks: the collapsed and expanded path on a phone, all six steps on a tablet in both orientations, 64 px targets, 18 px text, contrast, the official logo in the learner header, and screen-reader labels; with the commands and counts in the report |
| D11-R6 | No inventory proves that every activity a generated lesson can contain has a renderer. | Devin (contracts) with Codex (web renderers) and Antigravity (native) | `d11-coverage.md` has no unmapped row, and a test fails when a step kind, template, scene kind or task action is added without a renderer or a safe fallback on web and native |
| D11-R7 | D11 separates seven kinds of learner activity. `packages/lesson-shell/src/teaching/evidence.ts` has five evidence kinds (`instructional_exposure`, `participation`, `guided_practice`, `supported`, `independent`); exploration and confirmed responses are not named. | Devin | A written mapping of the seven D11 kinds onto the existing kinds and ledgers, with tests showing that exploration (reversible drafts, taps, previews) never reaches the outcome ledger or a mastery update. If the contract needs a new kind, a proposal under D7 |
| D11-R8 | The sample's path says Start, Watch, Together, My turn, Extra, Show (V2's six beats). The product's stages are `ready`, `learn`, `guided`, `practice`, `show`, `reflect` (`LESSON_STAGES`), shown as Get Ready, Learn, Try Together, Practice, Show What You Know, Reflect, and every lesson must have a reflect step. The sample has no Reflect and an "Extra" beat. | Codex with Devin (DV2-7) | Until Gate B, product surfaces show the product's stages and labels. DV2-7 already asks how V2's beats map onto the six stages; it now answers for D11 too |
| D11-R9 | The adaptive sample is English only, has no right-to-left check, no math keypad and no end-to-end voice, AAC, switch or partner path. | Codex (RTL and copy), Antigravity (keypad, switch, device input) | Covered in CX3-1 and AG3 acceptance; device runs by the lead before any learner rollout |
| D11-R10 | No AAC symbols; text only. | Owner (D3) | D3 decided. No symbol set is added before then |
| D11-R11 | `d11-coverage.md` gaps G1 to G8. G1 comes first: on mobile, generated `find-the-evidence` and `read-the-results` steps may show no passage or chart, because native `StudioWorkSurface` never renders the task's `stimulus` (found statically, not yet on a device). | As listed in `d11-coverage.md` | G1: Antigravity confirms on a device or simulator and fixes it with a native test that fails today; the others as each row says |
| D11-R12 | `design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf` is 6,140,027 bytes. The no-large-weights gate fails tracked files over 5,242,880 bytes, so verify-static fails on a pull request from this branch. | Codex | `review.py` produces the same 24 pages and 84 captures under the limit; `node scripts/ci/check-no-large-weights.mjs` passes; no allowlist entry |

### Acceptance gates for D11 work

Every item below applies in addition to the existing gates. A pull request that contains D11 work does not merge without them.

1. **Logo.** The official asset, unchanged, in the learner header of every new or changed learner surface on web and native, with alt text, at the four viewports; in prototypes and PDF evidence too. Typed, traced, reconstructed or generated branding fails review.
2. **Layout and access.** Learner targets at least 64 px, learner text at least 18 px, contrast at least 4.5:1, the phone path collapsible with all six steps reachable, all six visible on tablets; checked on web by script and on native by Antigravity's evidence.
3. **Evidence integrity.** Tests show that exploration, participation and access requests never produce a mastery update, that only authorized evidence does, and that independent checks stay fresh with access supports available.
4. **Renderer coverage.** No generated activity reaches a learner without a validated renderer or a safe fallback that keeps the objective; the coverage test from D11-R6 passes.
5. **Separate approvals stay separate.** Nothing under D11 ships on the strength of D11 alone if it needs D3, D7 or Gate B, a consent or privacy change, a mastery or scoring change, or production approval.

### Dependencies

- **CX2-1 and CX2-2** come before CX3-1: CX3-1 builds on the token source and the learner and adult component registers.
- **Gate B (D7)** comes before mounting D11 learner surfaces for any learner: the server eligibility decision (DV3-1), new template IDs, per-subject placement written by the server, and the beat-to-stage mapping all need it. CX3-1 and AG3 build and test behind it; they do not mount without it (CX3-1 and AG3-3 as written).
- **D3** comes before any AAC symbol set.
- **Handwriting gates H1 to H3** (handwritten-math `lead-status.md`) come before any D11 surface uses handwriting beyond turn-in as LJ-D6 allows.
- **Release PR #601** is independent of D11.

### Order of work

1. **Now (no further approval):**
   - Codex: D11-R1, then CX2-1, CX2-2 (including a learner header component that carries the official logo), CX2-3.
   - Antigravity: D11-R11 G1, then D11-R3, D11-R4, the mobile Cloud Coach (CX2-4 handover), then D11-R5.
   - Devin: D11-R6 (contract side) and D11-R7, and the D11 parts of the DV2-7 proposal.
   - Lead: `d11-coverage.md`, the acceptance gates above in each review, and a CI check for the logo (done, `11453dcd`).
2. **After CX2-1 and CX2-2: CX3-1 preparation.** Codex builds the reusable web activity components for the existing step kinds and scene kinds in the D11 direction, on the design-system route with tests, without mounting them in learner lessons. Antigravity builds the native counterparts in step.
3. **Web tablet and phone.** The same components at 834 × 1112, 1112 × 834 and 390 × 844, with D6's collapsed phone path.
4. **Native tablet and phone.** Antigravity's AG3 items on the same components, with D11-R5 evidence for each screen.
5. **After Gate B:** mount from the server eligibility decision (DV3-1, AG3-3), with per-subject placement from the server. Device runs and the lead's staging checks come before any learner rollout, which also needs the owner's production approval.

## D12 and D13: subjects first, and every level and grade

**Where these came from.** The owner gave both directions on 2026-12-13 to the session that wrote this handoff. That session recorded them on its own branch (`claude/laughing-ritchie-8qm4se`, commits `e2c5aae5` to `ef95fa16`) as "D10" and "D11", and they were not merged here until now. Meanwhile this branch used D10 for the Cloud Coach character and D11 for the adaptive exploratory learner experience. Both keep their numbers; the two late arrivals are D12 and D13, and the evidence file is `evidence/d13-alignment.md` with gaps A1 to A9. Codex read D12 on that branch at `8fd0e903` for the Cloud Coach sheet, so the "D10" in the Cloud Coach section of `report-codex-wave1.md` means D12. Devin and Antigravity have not seen either. The full text is in `DECISIONS.md`.

**What is new in each handoff.**

| Agent | Items | Needs first |
| --- | --- | --- |
| Codex | Samples: the D12 parts of CX1-2 items 1, 2 and 10; items 13 (Subjects), 15 (Homework help) and 16 (Handwriting practice); CX1-4, the D13 matrix. Later: CX3-3 drops "14 AI tutors", CX3-5 | The owner's approval of the samples, as at Gate A, before any product change that depends on them |
| Devin | DV2-8, a proposal for the server side of D12. DV2-9: project the learner's presentation and a register to the clients (additive), one functioning-level type, and a band proposal. Later: DV3-6 | Gate B for DV2-8, for the band proposal in DV2-9 and for DV3-6. The lead agrees the shared type change in DV2-9 before Devin edits it |
| Antigravity | AG2-8, input that applies the presentation and the registers. Later: AG3-1 becomes the four destinations, AG3-5 handwriting practice, AG3-6 help actions in place of lesson chat | DV2-9 for the new fields; Codex's approved matrix for the registers; Gate B for Wave 3 |
| Lead | L2-6, a render matrix in CI; the claims-registry change; DV2-8 and the band proposal go to the owner at Gate B with DV2-7 | |

**How D12 and D13 sit with D10 and D11.**

- D10 approved the character that D12 item 8 asked Codex to redraw, and CX2-4 put it on web. Still open from D12's list: the copy changes and counsel's review.
- D11's rules and acceptance gates apply to all D12 and D13 work. Where D13 and D11 differ, D11 holds until the owner says otherwise. Today that is the target floor: the token registers allow 48 px for grades 6 to 8 and 44 px for grades 9 to 12, and D11's gate is 64 px, so learner targets stay at least 64 px.
- A1 in `evidence/d13-alignment.md` (lessons refused by functioning level) is fixed by DV1-1 (`8f680887`).
- L2-6 and D11-R6 are different checks. D11-R6 fails when a kind or template has no renderer entry. L2-6 renders fixture lessons across registers and presentations and fails on an unreachable control, a small target, horizontal scrolling at 390 px or a new axe violation.
- The handwriting practice in D12 (letter formation checked against model strokes, no recognition) is not the handwritten-math workstream, which reads handwritten math under LJ-D6. Its items stay in this handoff unless the lead moves them.
- Nothing here opens Gate B, D3 or D7.

**CX1-4 against its handoff section (lead, 2026-12-13).** Codex built CX1-4 from the owner's addendum without this section, in `design/samples/2026-12-clean/activity-sheets/` instead of `matrix.html` and `matrix.md`. The lead accepts the different file names: the folder has a sheet per carrier, a table with one row per cell (`activity-matrix.csv`, 3,584 rows, none blank) and a README that does the job of `matrix.md`. The commands and their results are in "Second evidence review".

| What the section asks | What the lead found |
| --- | --- |
| Design for the presentation dimensions, not the five labels | Met. A cell is an activity, a register, a choice load, a reading load and a first response mode; pacing, stimulation, CVI, captions, audio, confirmation and reach are modifiers. No level label is used |
| Four registers; the register from age or enrolled grade, the content from placement; target size the larger of the register floor and the learner's minimum; D11's 64 px holds | Met. The README shows floors of 72, 64, 48 and 44 px, and every rendered learner control measured at least 64 px (48,640 targets). Whether grades 6 to 12 may go below 64 px is still the owner's choice |
| Each carrier at 2, 3, 4 and 6 choices, at each reading load, with its switch order, gaze dwell, low-stimulation and CVI forms, extended pacing and confirmation, in each register | Met by the matrix and `verify.py`. The symbols reading load is a waiting state until D3 (896 rows) |
| A state for each response mode, or the alternate the server swaps in | Partly. Every cell has a reachable design and a required spoken response is held, but no row names the server's alternate |
| Stress cases from generated content | Met: the longest grade 9 to 12 passage in the source pool (468 characters) and a 5,619-character synthetic one, six choices at 390 px, two choices at 72 px, a missing picture and a missing sound, right to left, ten locales |
| The lowest levels and pre-K | Met as design: one choice at a time, partner-assisted turns, symbol placeholders and the pre-K to 2 register. Nothing generates content for them until DV3-5 (gap A8) |
| The Cloud Coach's CVI form, and how it steps back | Met: `cloud-coach/character-sheet.html#cvi` (208 checks); the coach steps aside in the CVI, two-choice, non-reading, symbol and independent views |
| D12: no subject tutor's name on a learner screen | Met in the nine sheets the lead rendered at 390 px. "Sage" appears only in the reviewer's controls, as the source of the reading passage |
| Say which cells the adaptive samples already cover | Not done. Follow-up 1 |
| Mark each cell that needs a server or client change and name the item that supplies it | Not done. Follow-up 2 |
| Copy slots labelled with the field they come from; every other learner sample placed in the matrix | Not found. Follow-up 3 |

**CX1-4 follow-ups for Codex** (small, documentation and reviewer-side only; after D11-R12):

1. In the README, say which matrix cells the adaptive samples in `adaptive-explore/` already cover.
2. In the matrix or the README, mark the cells that depend on a field the apps are not told yet and name the item that supplies it (Devin DV2-9 or Antigravity AG2-8). Where a carrier cannot serve a response mode, name the alternate the server swaps in.
3. In the reviewer's mapping, never on the learner's screen, label each copy slot with the lesson field it comes from. For each other learner sample (Home, onboarding and the rest of CX1-2), say where it sits in the matrix or why it does not apply.

**Where the D12 and D13 items sit in the order** (lead, 2026-12-13; the table under "Open wave" is the short form):

- Codex: the three follow-ups above, then, after CX2-1 to CX2-3, the D12 samples. Items 13, 15 and 16 do not depend on the open question below, so they come first; the D12 parts of items 1, 2 and 10 wait for the owner's answer to it.
- Devin: DV2-9 after D11-R6 and D11-R7. Projecting the presentation is additive and may be built in Wave 2 once the lead has agreed the shared type change. Its second bullet (scanned equivalents for switch and eye-gaze learners outside `aac_first`) is a recommendation with tests against today's planner; changing what the planner does needs the owner (D7). DV2-8 and the band proposal are proposals only.
- Antigravity: AG2-8 after D11-R5. The scanned equivalents on mobile need nothing from Devin and close gap A5 for phones and tablets, so they come first; reading the presentation fields waits for DV2-9, behind the single adapter the item describes.
- Lead: L2-6 (see "Lead items in Wave 2").

**Open question for the owner: tutor names on learner screens.** D12 says a learner sees the subject ("Math: Fractions"), not a tutor's name, and that the subject tutors' characters leave learner screens. Codex's adaptive sample at `8b6baa64` shows the tutor's name beside the subject in the Cloud Coach heading, and `check-tutors.py` requires that heading and a 14-tutor roster. The lead has asked the owner which holds. Until the owner answers, this is not a work item for anyone: Codex keeps the sample as it is.

## D14: admin dashboards rebuild

Owner direction, 2026-12-13. The owner said the platform admin, district admin and partner admin dashboards can be better designed, shared recordings of two admin templates, and handed each agent a prompt. The direction was written on the lead's authoring branch and reached this branch on 2026-12-13 at `45043090`. Until then the prompts told each agent to stop, and they did.

- **Read:** `admin-dashboards/BRIEF.md`, then your prompt in the same folder. Evidence: `evidence/admin-dashboards.md` (AD-1 to AD-22; AD-19 to AD-22 are the lead's additions). Reference: `reference/admin-dashboards/`.
- **Items:** Codex CX2-5, Devin DV2-10, Antigravity AG2-9, lead L2-7.
- **Phase A is open** for all three. It changes no product code. Its place in each agent's order is in the table under "Open wave".
- **Gate:** the owner approves Codex's samples and answers the choices in DECISIONS D14 before Phase B. A contract or migration change also needs Gate B. Phase B does not start until this file says the gate passed.

### Lanes

The lanes in BRIEF section 5 are confirmed and recorded in `SHARED-BRIEF.md` ("D14 lanes"). They extend each agent's lane for D14 only.

One correction: Antigravity's new specs are named `e2e/tests/ui/admin-input-*.ui.spec.ts`. The `ui-chromium` project matches only `*.ui.spec.ts` (`e2e/playwright.config.ts:147`), so a file named `admin-input-*.spec.ts`, as the brief first said, would never run. The lead lists each new spec in a lane of `e2e.yml`; say the file names in your report.

### Notes for Phase A

- **Codex.**
  1. The content table in BRIEF section 3 is a proposal until Devin's inventory lands. Start with `shell.html`, `parts.html`, `states.html` and the three patterns, which do not depend on it. Before you hand over, remove from the four homes any figure the inventory marks as having no source, and say in your report which inventory SHA you reconciled against. If the inventory is not on the branch when you finish, hand over anyway and say so: the lead reconciles before the gate.
  2. The platform console has two shells today: `PlatformShell`, which operators see, and `ControlPlaneShell`, behind the flag in AD-19. Your prompt names `PlatformSidebar.tsx` for the destination names: use it, and say in the README which shell's list the sample shows. Which shell the rebuild replaces is settled at the gate.
  3. For Phase B, read "How it ships" below now. The build is additive behind a flag, which changes item 3 of your Phase B list. Nothing in Phase A depends on it.
- **Devin.**
  1. The inventory comes first within Phase A. Push `admin-dashboards/data-inventory.md` as soon as the rows for BRIEF section 3 are done, ahead of the view-model proposal, so Codex can reconcile.
  2. Control plane check (your item 4). `AIVO_PLATFORM_CONTROL_PLANE_V2` gates 27 files, not only the home (AD-19). Answer per surface: for the home (`CommandHome` and its `commandReaders`), sign-in, the shell, tenants, access, learners, notifications and the intel pages, say whether what it depends on is met today. The owner needs to know whether the home can be switched on alone.
  3. Fixtures (your Phase B item 6). Say in Phase A how deterministic dashboard data will reach the two hermetic browser lanes. The web UI lane runs `apps/web` with no backing services, so every card renders `not_configured` (AD-22). The platform lane has `NEXT_PUBLIC_PLATFORM_FIXTURES`, which a production build refuses. The staging fixture controller serves staging evidence, not these lanes. Propose the smallest mechanism that a production build refuses in the same way and that needs no test to create its own data (rule 5).
- **Antigravity.**
  1. Spec names as corrected under "Lanes".
  2. In the test plan, say which Playwright config each spec runs under. No workflow runs `e2e/playwright.plane.config.ts` today (AD-21), so a platform spec in that lane proves nothing in CI until the lead wires it. The lead does that in Phase B.
  3. Item 4, the review of Codex's samples, starts when Codex's Phase A SHA is in this file's lead log.

### What the lead checks when Phase A lands

Each delivery is checked against BRIEF sections 4 and 7 before it reaches the owner. Sent back: an invented figure; a figure with no source in Devin's inventory; information on hover only; a chart with no table; a rise coloured green where a rise is bad; anything copied from the templates. The samples are reconciled with the inventory and with Antigravity's review notes.

Then the owner gets one gate page: each sample at 390, 834, 1112 and 1440 px and in Arabic, both KPI card variants side by side, and the choices in DECISIONS D14 with a recommendation for each. If Devin's proposal needs a migration, a new table or a contract change, that part goes to Gate B and is not built until the owner approves it.

### How it ships (lead decision, 2026-12-13)

Staging deploys `main`, and production promotes a certified `main` commit. So whatever merges reaches production with the next promotion unless a flag holds it back, and other work (D0, release fixes) must stay free to promote.

**District, school and sponsor.**

- A new flag holds the rebuilt shell and homes back: `adminDashboardsV3`, environment variable `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`. Off in code and in the base manifest; `"true"` only in the staging overlay. It is read through the tenant flag resolver the web app already uses (`apps/web/src/server/services/tenant-flags.ts`), so it can be switched on for one organisation at a time, and `AIVO_KILL_ADMIN_DASHBOARDS_V3` switches it off everywhere without a deploy.
- `AIVO_FEATURE_ORG_ADMIN_V2` does not change. It stays `"true"`.
- **Phase B is additive: with the new flag off, nothing an administrator sees or does changes.** The rebuilt shell, homes and shared parts are new files. The choice between old and new is made in four places only: `apps/web/src/app/admin/layout.tsx` (shell), `apps/web/src/app/admin/page.tsx:66` and `apps/web/src/app/admin/district/overview/page.tsx:35` (home), and `apps/web/src/app/admin/sponsor/page.tsx` (sponsor).
- Until the removal step, the files the current path renders are left as they are: `OrgShell`, `OrgHome` and the rest of `components/admin/v2/home/`, `AdminDashboardShell`, `AdminConsoleShell`, `SponsorDashboard.tsx` and `AdminCharts.tsx`. An edit to one of them, or to a shared file such as `AdminResponsiveNav.tsx` or `AdminJumpPalette.tsx`, is allowed only if it changes nothing with the flag off. This replaces "replace the presentation in `SponsorDashboard.tsx`" in Codex's Phase B item 3: build the new sponsor home beside it.
- The lead adds the flag (the flag package, the web and backend ConfigMaps, the parity list and the staging overlay) in the commit that opens Phase B. No other agent adds or changes a flag or a manifest.
- At each Phase B merge the lead renders the current homes before and after on one machine and compares them, to show the flag-off path did not move.
- Production: the flag is switched on only with the owner's approval, after the staging evidence file exists. To switch it back: the kill switch, or the override for that organisation.

**Platform.**

- The rebuilt home goes on the `CommandHome` path, as choice 4 recommends. But `AIVO_PLATFORM_CONTROL_PLANE_V2` is not a switch for the home. It also changes both sign-in pages, the two layouts, 20 other pages and two data modules, and `apps/platform-admin/CONTROL_PLANE.md` lists service work that remains and says not to enable it on unit tests alone (AD-19).
- So the lead will not set that variable in any manifest for the sake of the home. After Devin's per-surface check, the owner chooses one of two routes at the gate:
  - **Whole control plane:** set the variable in platform-admin's staging overlay, if every surface it exposes has what it depends on or shows an honest unavailable state.
  - **Home alone:** give the home its own server-only variable, read the way `controlPlaneEnabled()` is, so `/platform` shows the rebuilt home while the rest of the control plane stays off.
- The lead recommends the home alone, unless Devin's check shows the whole control plane is ready.
- Either way: staging first (`infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml`), production only with the owner's approval. To switch it back: unset the variable and restart the pods.

### Tests and baselines (lead, Phase B)

- **What exists.** 31 baseline images: 13 dashboard goldens (district, school and special education at 1440, 1100, 800 and 390 px, and district in Arabic), 9 shell goldens, 6 platform overview goldens and 3 platform shell goldens. No CI job compares any of them (AD-20, AD-21).
- **New homes get new baselines.** Because Phase B is additive, the existing goldens stay true for the current homes, and they are deleted in the removal commit. The rebuilt district, school, sponsor and platform homes get new goldens at 390, 834, 1112 and 1440 px and in Arabic. They are created once, from the build the owner approved, in a commit that contains only baselines, with before and after in the pull request. No threshold is raised, no shot is skipped and no retry is added.
- **They will be compared in CI.** The lead produces the new goldens in the CI renderer and adds the job that compares them, for the web lane and the platform lane. That is a new check, not a changed one.
- **Sponsor.** `admin-dashboard-visual.ui.spec.ts` and `admin-a11y-matrix.ui.spec.ts` get sponsor rows (AD-13) when the rebuilt sponsor home exists. The hard-coded copy gate (`scripts/check-language-surface-copy.mjs`) gets the new sponsor home's files in its scope in the same integration step. Its baseline is empty, so one untranslated string fails it. Today's `SponsorDashboard.tsx` would fail it, which is AD-9.
- **Platform.** `plane-overview.plane.spec.ts` is extended for the rebuilt home at the four widths and in Arabic once the route above is chosen, because the harness server has to run with the chosen variable set.
- **States.** Populated, empty, partial, failed and suppressed are rendered from Devin's fixtures once the mechanism in his Phase A proposal is agreed.

### One home per console

The older homes (`AdminDashboardShell` on the district overview path, the older `/platform` home) and the code only they use are removed when the new homes have run in production for one release without a rollback. **Planned removal date: not set.** It follows the production date, which follows the gate. The lead records it here on the day the owner approves production.

The special education lead's home is not in BRIEF section 3. It keeps today's composition unless the owner adds it at the gate.

### Open with the owner

- The six choices in DECISIONS D14, asked at the gate. Choice 4 now carries the lead's note on what the platform flag switches on.
- What "partner admin" means (choice 1). No console has that name. The review reads it as the sponsor console at `/admin/sponsor`. If the owner means something else (for example the district console as a sponsor organisation sees it, or referral and research partners), the sponsor column of the brief changes and Codex is told before sampling it.
- A device lane for Antigravity's Phase C pass: iOS Safari with VoiceOver, Android Chrome with TalkBack and a tablet with a hardware keyboard. The repository's workflows have an Android emulator and an iOS simulator for the native app, and no lane that drives a mobile browser with a screen reader. Unless the owner provides devices or a device service, the staging evidence will say exactly what was not checked on a device.

### Not checked

The dashboards were read in code and in existing screenshots. Nothing was run against staging, and no figure was traced to its service beyond the routes cited in the evidence file; Devin's inventory does that. AD-19 to AD-22 come from reading the code, the Playwright configs and the workflow files. No test was run for them.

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
| D8 Branch and PR clean-up | Open. The lead's proposal and list are written (`proposal-branch-pr-cleanup.md`); nothing is closed or deleted until the owner answers |
| D9 Web-only promotions while mobile evidence is red | Decided 2026-12-13: allowed for web/backend only, until the first green exact-release run, never after 2027-01-10 |
| D10 Cloud Coach character | Decided 2026-12-13: the owner approved the character sheet (`61013169`, reviewed at `0831ddc6`) and confirmed that Aivo owns the character and has the right to use it across the platform. Counsel's review of its protection, asked for in the design notes, stays open and does not block CX2-4 |
| PR #600 (release hotfix) | Approved 2026-12-13: merge with all three commits, including the `lesson-shell/2.5.0` re-key. Merged as `b0172b18` |
| D11 Adaptive exploratory learner experience | APPROVED BY OWNER — 2026-12-13: exploration preferred for practice, structured instruction preserved, independent checks protected, adult-confirmed access needs, subject-specific personalization, compatibility with generated lessons and mandatory official Aivo Learning branding. It does not approve D3, D7 or Gate B, production deployment, consent or privacy changes, or mastery and scoring changes. Details in `DECISIONS.md` and the "D11" section above |
| D12 Subjects first, one guide, the tutor in homework help | Decided 2026-12-13. Recorded that day as "D10" on the lead's authoring branch by the session the owner told; merged here and renumbered. Details in `DECISIONS.md` and the "D12 and D13" section above |
| D13 Every functioning level, every grade, any generated lesson | Owner direction 2026-12-13. Recorded that day as "D11" on the lead's authoring branch; merged here and renumbered. D11's gates apply to it. Details in `DECISIONS.md`, `evidence/d13-alignment.md` and the "D12 and D13" section above |
| D14 Admin dashboards rebuilt | Owner direction 2026-12-13. Platform, district and school, and partner (sponsor) admin dashboards. Phase A opened 2026-12-13. Six choices are open for the sample gate, including what "partner admin" means; none is answered yet. Details in `DECISIONS.md` and the "D14" section above |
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
- 2026-12-13: integrated Codex `2ef63b06` and `7ef7726b` (CX2-4: 12 Cloud Coach SVG masters, the PNG fallback from 472,015 to 50,526 bytes, one-line pose changes in 26 web callers, `CloudCoachStrip`, the native adapter generator), Antigravity `6b14a94b` (the six StageScene fixture type errors), Devin `c5999033` and `9a351dd5` (DV1-6b) and Codex `8b0b2156` and `0aff23d3` (adaptive samples). All in lane; no dependency, lockfile or migration changes; no skips; no model names. Antigravity's fixture fix changes what the tests render, not what they check. Checked locally: web 205 test files, 3,513 tests passed (primitives, stage, marketing, lesson-shell, onboarding, states, auth); `@aivo/brand` 86 of 86; web `tsc --noEmit` clean, so the Wave 1 typecheck blocker is gone. Note for review: the CSS swaps the PNG for the SVG with `content: url()` on `img`, which some browsers ignore; they show the approved PNG fallback, which is acceptable.
- 2026-12-13: release PR #601 opened from `main` with DV1-6b only (`d2370ece`, `content-generation/2026-12-13.4`). Waiting for CI and the owner's approval to merge.
- 2026-12-13: the owner approved D11. Recorded in `DECISIONS.md` and in the "D11" section above, with the lead's reproduction of Codex's six checks (all matched), ten remediation items, the acceptance gates and the order of work. The handoffs and `SHARED-BRIEF.md` carry the D11 rules and assignments.
- 2026-12-13: corrected two statements in the DV1-6b notes (the misconception field exists; Devin cannot measure the staging refusal rate).
- 2026-12-13: added `d11-coverage.md`: 11 templates and 14 response-taking step kinds mapped to their web and mobile renderers, response modes, subjects and bands, the samples' coverage (3 of 11 templates, 3 of 7 studio actions) and eight gaps. The lead spot-checked the step kinds, the template list, the Mark control and the mobile visual path against the code. G1 (mobile may not show the passage or chart on generated evidence and results steps) goes to Antigravity first.
- 2026-12-13: a new lead session took over at `2623bffb`, at the owner's instruction to continue the work on this branch. It has the owner's permission to push here only; it has not pushed to the handwritten-math branch, opened a pull request, merged anything or started a workflow.
- 2026-12-13: release PR #601 (`d2370ece`): CI finished: 113 checks passed, 9 skipped, none failed and none still running (read at 19:05 UTC); mergeable, blocked only on the review rule. No review or comment yet. Waiting for the owner's approval to merge.
- 2026-12-13: integrated Codex `8b6baa64` and `2623bffb` (D11-R1 and the fourteen-tutor adaptive sample; design files and the report only). In lane, `Lane: codex` trailers, no dependency, lockfile or migration changes, no weakened assertion (every count went up). All seven commands reproduced and matched (see "Second evidence review"), with three negative tests of the logo check. D11-R1 is closed for the design evidence. Missed at the time and found later the same day: the regenerated PDF is over the large-file limit (D11-R12).
- 2026-12-13: L2-3 closed (`a95936d5`, `f66e685e`) and the official logo gate added (`11453dcd`). Checked locally: the web flag gate reports 26 flags read and declared (24 before; it now also sees `iepCanonicalCutover` and `learnerExperienceV2`); flag parity 61 flags; rendered web environment, runtime public flags, boot-contract parity and the flag audit pass; the three new test files pass 12, 14 and 13 tests; `check-flag-change-declared` against `main` fails without a `## Flag changes` section naming `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, as it should.
- 2026-12-13: L2-2 closed (`ae5b12b1`), with the limit recorded under "Lead items in Wave 2".
- 2026-12-13: L2-1 closed (`a4e314ad`). Checked locally: its tests pass 34 of 34; the validator passes today, warns from 2026-12-17 and fails from 2026-12-21 for the two seeded entries; `mobile-e2e.yml` and `ci.yml` parse; the script-test gate reports 236 of 236 test files run. The new workflow steps have not run in Actions yet: the first Mobile E2E run on a commit that has them is their first real run.
- 2026-12-13: ran verify-static's static gates and every script self-test on the branch for the first time since the agents' pushes. Script self-tests: 3,043 tests (1,583 under `scripts/ci`, 1,460 elsewhere), 3,037 passed, 5 skipped, 1 failed (the large-file test, D11-R12). Gates: 43 run, 39 passed at first; two need Docker or helm and could not run here; the large-file gate failed (D11-R12); the journey manifest gate failed because `e4a0a521` moved required state to `r2026-12-03.2` and left the manifest's `fixtureRevision` at `.1`. The lead bound the manifest to `.2` (`9a71a119`); the gate and its 14 tests pass, which makes 40 of 43. No journey names the new alias. From now on the lead runs these gates at each integration, not only the tests of the files that changed.
- 2026-12-13: integrated Codex `2296a195` and `0f33b3d7` (CX1-4, the owner's activity-design addendum; design files, the Cloud Coach sheet's CVI view and the report only; merge `13ad8617`). In lane, `Lane: codex` trailers, no product, workflow, dependency or migration change, no model name, email or token in the new files. All six commands reproduced and matched (see "Second evidence review"). The official logo gate finds the two new learner headers and passes them. The new PDF is 4,392,443 bytes, under the limit. The addendum itself and the two files it names are not on the branch; asked of the owner.
- 2026-12-13: L2-4 diagnosed from the job logs of 14 failed runs (`evidence/staging-deploy-2026-12-13.md`) and the L2-5 proposal written (`proposal-branch-pr-cleanup.md`). Both read-only: no run was started or re-run, and no pull request or branch was touched.
- 2026-12-13: read the tip of every one of the 851 branches. No `devin/*`, `codex/*` or Antigravity-named branch has a commit after 2026-12-10, and Devin's, Codex's and Antigravity's newest commits are all on the two integration branches (Devin `c5999033` and `9a351dd5`; Codex `2296a195` and `0f33b3d7`; Antigravity `6b14a94b`, `0e93457a`, `3d3e709b` and `9db70a90` here, and the handwriting items on the other branch). Two other branches moved today: the lead's authoring branch `claude/laughing-ritchie-8qm4se` (next entry) and the lesson-journey lead's `ccr-586d77dd-r9ib4p` (see "Lead items in Wave 2", L2-4).
- 2026-12-13: merged the lead's authoring branch (`a7e9c756`, merge `fd7bf271`): nine files, all in this folder. It brings D12 and D13, `evidence/d13-alignment.md` and the handoff items CX1-2 items 13 to 16, CX1-4, CX2-4, CX3-5, DV2-8, DV2-9, DV3-6, AG2-8, AG3-1, AG3-5, AG3-6 and L2-6. These are the files Codex reported missing. The merge was clean; no product, workflow or gate file changed. Five of its commits carry the tool's own attribution trailer, as 11 earlier lead commits on this branch do; commits already on the remote are not rewritten.
- 2026-12-13: checked CX1-4 against its handoff section, now that the section is here ("D12 and D13"): seven of eleven points met, one partly, three not done; the three follow-ups for Codex cover the rest, and none blocks anything. Added the D12 and D13 items to each agent's order. The owner's open question on tutor names (D12 against the approved adaptive sample) is unanswered.
- 2026-12-13: a third lead session took over at `7cff6911`, with the owner's instruction to run the D14 rebuild from this branch and to merge the D14 handoff here. It has pushed to this branch and to its own session branch only. It has not opened a pull request, started a workflow or touched staging.
- 2026-12-13: merged the lead's authoring branch again (`364cc7d0`, merge `45043090`): 22 files, all in this folder (the D14 brief and prompts, `evidence/admin-dashboards.md`, the eight reference stills, DECISIONS D14 and the handoff items CX2-5, DV2-10, AG2-9 and L2-7). The merge was clean; no product, workflow or gate file changed. Before pushing, the lead parsed all 88 workflows again: 21 have a `push` trigger, each limited to `main`, `release/*` or `v*` tags, and none has a `create` or `delete` trigger. An agent had reported D14 blocked at `7cff6911` because the three files its prompt names were missing; they are present from `45043090`.
- 2026-12-13: D14 Phase A opened and scheduled (the order table under "Open wave"; the "D14" section). Recorded there: the lanes, confirmed with one correction to the spec names; notes for each agent's Phase A; how the rebuilt homes are held back (a new web flag, off in the base manifest and on in staging only, with Phase B additive; the platform home not tied to the whole control plane flag); the plan for tests and baselines; and the removal rule. Four findings added to `evidence/admin-dashboards.md` as AD-19 to AD-22. No flag, manifest, workflow, test or product file was changed: the flag is added when Phase B opens.
- 2026-12-13: read the 17 agent commits pushed after `dd1e7172` for lane and paths, and rewrote the order table from the three Wave 2 reports. The checks on them are not run yet (see "Wave 2 pushes not yet verified"). Release PR #601 is unchanged: open, head `d2370ece`, blocked only on the review rule, waiting for the owner.
