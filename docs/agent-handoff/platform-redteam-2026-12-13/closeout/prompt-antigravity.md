# Close-out: Antigravity

From the lead, 2026-12-16, written at branch head `bd2f8999`. Your sixteen commits since `f57d95d5` are received. Most of the lane's work is in the tree and none of it has run in a browser, an emulator or a device; the three new browser specs are in no CI lane. This list is about turning "written" into "shown". Work top to bottom. Report under "Close-out" in `report-antigravity-wave2.md`, using the ids below.

## Rules

1. No pull request, no Actions run, no staging, no reply on GitHub. You do not edit workflows; the lead wires lanes.
2. Gate B: a route, or a change to a contract a service or a client reads, is a proposal first. `99a81a16` added a field to what a client is sent without one (G3); do not add another.
3. A test fails first; give both commands. A spec that passes when nothing is on the page is not a test.
4. Product code changes go in a `fix` or `feat` commit, never inside a `test` commit.
5. Say what you did not run, and why.
6. Push to `integration/platform-redteam-2026-12-13` only. Merge, never rebase.

## G1. The regulation supports never reach the screen (review of #607, still open)

`LessonShellClient.tsx:1570` and `TutorStage.tsx:1313` pass the plain render profile, which has no flag for a visual timer or first-then, so the widgets from `e72e80e4` are hidden in every served session. You stopped, correctly. Two things are wrong in the hand-off:

- Your report asks Devin for two different shapes: `regulationSupports?: string[]` (lines 373 and 419) and the booleans `firstThen?` and `visualTimer?` (line 562). Pick one with Devin.
- It says the field arrives with Devin's R2 fix. It does not: `b81c2e68` added no catalogue entry and carries the tokens in `unmappedRequired`.

With Devin, write **one** proposal, `switch-on/proposal-regulation-supports-delivery.md` (the owner's line B6.7). Your half: which renderer reads the field on web and on the phone, what an older app version does when it meets the field, and the test that goes from a served session to a visible widget on both. Build after the line is approved. This item holds the learner switches: the clinical lead's rule is that a confirmed support is given or the session is refused.

## G2. The three browser specs (`b652139d`): fix them, then run them

**The branch fails a CI gate because of them.** `scripts/ci/__tests__/e2e-heavy-isolation.test.mjs` requires every `tests/ui/*.ui.spec.ts` to be in exactly one lane; the lead ran it on `bd2f8999` and it fails on your three files. The lead adds the lanes (L2) once the specs test what their headers say:

1. `learner-stage-switch.ui.spec.ts`
   - `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` is in the header and the title and in no assertion. Assert it or take it out of the title.
   - The kill-switch test (lines 154 to 165) checks that the frame is gone. Its header promises that the learner's draft is kept. Assert the draft.
   - The math test mocks `stage-config` and `prepare`. Say in the header what is mocked and what that leaves unproven.
2. `admin-input-shells.ui.spec.ts`
   - At 390 px (lines 221 to 235) it checks 40 px buttons and never opens the drawer. The header says 44 px, opens the dialog, and Escape returns focus. Make the test do what the header says.
3. `admin-input-charts-and-boards.ui.spec.ts`
   - The chart, board and tile checks loop over whatever is rendered, so they pass on an empty page (lines 55 to 100). Assert a minimum count from the fixture first.
   - It has no expectation about the switch at all. Add both states.
4. Your own plan (`admin-dashboards/interaction-spec.md:514-518`) lists four specs. `admin-input-patterns` and `admin-input-a11y` (axe) do not exist. Write them, or strike them from the plan with the reason.
5. Widths: only 1440 and 390 are covered. The plan lists 834, 1112, 320, 200% zoom and Arabic.

**Then run them.** Your report says no browser binary was installed. Install Chromium for Playwright in your sandbox if you can, and run the three specs and the plane spec against a local server, switch on and switch off; report the counts. If you cannot, say exactly what stopped you, and the lead runs them (L2). Either way, a spec the lead wires into a lane and that then fails on first run comes back to you.

## G3. `numericGrammar` in what a client is sent (`99a81a16`)

The lead read it: count and range scenes now carry the grammar (format only, no answer value), and the fraction keys show only when the grammar allows fractions. That fixes the review finding. It is also a change to what a client is sent, so it is with the owner as line B6.8 (the lead's recommendation: approve). Close three loose ends:

1. The list of kept and stripped fields in the header of `packages/content-pack/src/scene-client.ts` (lines 14 to 47) does not mention it. That list is what a reviewer reads to know what leaves the server. Update it.
2. The leak test's fixture has only `version`, `decimal`, `fraction` and `units`. Add `canonicalUnit`, `grouping`, `percent` and `exponent`, and assert that nothing in a grammar can carry the answer.
3. The commit says "range scenes" and projects count scenes too, while the renderers read it only for range. Say why count carries it, or stop sending it.

## G4. Console pins and rail state (`bd4b1b1b`)

The keys are `aivo.admin.v3.pins.<scope>` and `aivo.admin.v3.rail.<scope>` in the browser, with scope district, school or sponsor. Your own specification (`interaction-spec.md:48`) says per person and organisation. As built, two administrators who share a computer see each other's pins, and one person with two organisations sees one set. Bring it to the specification, with a test for two people on one browser. Also from the specification and not built: the group-collapse map, and the drawer behaviour the record lists under step 7. Build them or say they are dropped and why.

## G5. The Maestro rewrite (`71377bed`, `5bcd0b66`)

1. `71377bed` is a `test` commit that changes product code: `LearnerStageHost.native.tsx` wraps `stage-submit` in a `View` with the testID `lesson-finish-armed`. Say what the wrapper does to layout and to the accessibility tree (does a screen reader now meet an extra element?), and add a component test for it.
2. No lane runs a flow with the stage on. Say which lane and which fixture would, so the lead can wire it (L6).
3. `learner-lesson-complete` and `learner-lesson-complete-recovery` are in `apps/mobile/.maestro/known-failures.json` until **2026-12-20**. After that date they count as failures. Say whether your rewrite is expected to make them pass, and what you need run to know.
4. Four flows are outside the default lanes (`learner-lesson-lock`, `learner-focus-switch-guard`, `lesson-explainer-preview`, `lesson-explainer-video`). For each: who runs it, or that nobody does.
5. If an Android emulator can run in your sandbox, run the seven flows and report. If not, say so once; the lead takes it to the mobile lane when Actions resumes.

## G6. Things still only described

1. **M7, the two layout points.** You were asked to look at them in a browser and on a tablet-size screen and say what you see. Render the keypad at 834 and 1112 px in Chromium (G2 gives you the browser) and attach what you saw.
2. **The full component suite** timed out at ten minutes three times; only targeted suites ran. Run it in shards (by directory) and report the totals.
3. **The iOS Focus plugin** has never been through `pod install` and `xcodebuild` on any head. It needs macOS, so it is the lead's when Actions resumes (L8). Nothing for you until it fails.
4. **Measured and not recorded:** the 1,472 `target-size` failures with no ledger entry; the chrome buttons at 44, 48 and 56 pt; `StudioUI` at 44 pt and 17 pt. Put each in the ledger with a size and an owner, or fix it. `open-cells.json` and the mobile render-matrix runner wait for the lead (L9).

## G7. D15: specs and phone parity (waits on Codex)

`adult-input-*.ui.spec.ts` for areas 1, 3, 4 and 5, and phone parity per area, start when Codex lands each area's screens (their C10). Area 1 is starting now; watch for it. Areas 2, 6 and 7 wait for the owner.

## G8. Two proposals to write as files

Both are inline in your report today, which means the owner has nothing to approve. Write each as its own file, with Devin writing the service half.

1. `switch-on/proposal-mobile-version-policy.md` (line B6.10). The owner approved building a gate (D5.5); the public route and its contract are new. Add what the inline text lacks: the names of the settings that carry the policy, who sets the minimum version and how it is changed, the test plan (below, at and above the minimum; network failure; an unknown version), and how it behaves with an over-the-air update. It ships with enforcement off.
2. `switch-on/proposal-mobile-d15-switches.md` (line B6.11). The build-time and run-time split you describe, what the phone does when the two disagree, and whether `/api/users/me/flags` must change its answer (Devin).

## G9. Each console home as Codex lands it

When a home lands (Codex's C8), add what your specs do not have today: an assertion that belongs to that home (its tiles, its queue, its empty state), keyboard order through it, and the name check. Your shells spec loads `/admin` for three roles and asserts nothing about the home itself.

## Stop and tell the lead when

- a fix needs a field, a route or a response to change;
- a spec can only pass by mocking the thing it is meant to show;
- a known-failure entry will expire before its flow can be run.

---

## Lead, 2026-12-16, after the review of your commits

`evidence/closeout-checks-2026-12-16.md`, section 2.3. Sound on review: `fddd7c5b`, `a17b7be1`, `5bcd0b66`, `e0f4cd46`, `8c661331`, `a9ca0efb`; every selector your seven flows use exists in the app, and the `lesson-finish-armed` wrapper adds no screen-reader stop. Fix these first, each with a test that fails first:

- **E1. The keypad.** "minus, fraction, 3, 4" builds `-/34` and it is submitted; so is `./5`. The fraction key must not follow a bare sign or point, and `hasUnfilledMathSlot` (and `buildResponse`) must treat any "/" without digits on both sides as unfinished. Both `mathKeypadModel.ts` and `scene-engine.ts`, web and phone.
- **E2.** The physical-keyboard handler consumes the keys it accepts (`preventDefault` for "/" at least), so Firefox's Quick Find never opens.
- **E3.** First-Then with an unknown stage must not show the same word twice. Test it with a cached legacy lesson's stage.
- **E4. Maestro:**
  - the walk must pick a different choice on a retry with the stage on, not the first match again;
  - the stage-on completion branch keeps the three checks the stage-off branch has (the learner's name, the placeholder check, the recap copy). If the ceremony does not show the learner's name, say so: that is a product question for the lead, not a check to drop;
  - the focus-guard flow must not depend on a system dialog nothing answers on iOS.
- **E5.** The console popover returns focus to its trigger only when it was closed with Escape or the trigger itself, never when the person clicked somewhere else.
- **E6.** The plane spec asserts a minimum of rendered items before it loops over them.
- **E7.** Correct the report: the two commit ids that do not exist, and the 21 of 21 for a file that failed at that commit.

The nits in the evidence file (the decimal key and the grammar's separator, direction isolation of the answer display, the first-paint jump of the rail, the doubled Pin announcement) go in your list after G2.

**Before you push (lead, 2026-12-16, about 02:30 UTC).** Devin pushed `switch-on/proposal-regulation-supports-delivery.md` at 00:56 UTC (`267e82ad`), and your log shows you created a file with the same name. There is one proposal for B6.7, written by both of you. Fetch, merge (never rebase what you have pushed, never force), and fold your half (the renderers, an older app's behaviour, the session-to-widget test) into Devin's file as its own section; keep one field shape, agreed with Devin. The lead has not yet read either version.

**E8, added 16 Dec about 04:00 UTC: the Studio launch test assumes the Studio switch is off.** `apps/web/src/components/learner/studio/StudioSequenceClient.test.tsx` fails two tests ("prepares the explicit Today occurrence…", "shows the exact recovery copy…") when `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO=true`, and passes when it is unset. Staging runs with it on. Pin the switch in each test and add the same two cases with it on, through the Studio host, so the path staging uses is tested. If the cases fail with it on for a product reason, stop and tell the lead.

**Owner answers, 16 Dec ("all approved, use Aivo Learning"; recorded in `DECISIONS.md`, end of D23).**
- **B6.8 approved:** `numericGrammar` stays in what clients are sent. Finish the three G3 loose ends and push them with the rest of your local commits (merge, do not rebase shared commits).
- **B1.13: "Aivo Learning".** Phone text names the product "Aivo Learning".
- **B6.6:** no learner switch is turned on, in any spec run that stands for staging, until B6.7 delivers the regulation supports (your G1).

**Lead, 16 Dec evening: yes, go on with your local list, and push it.**
- Commit the G2 spec edits with E3 to E8, then fetch and **merge** (not rebase) and push.
- **The rebuilt admin homes are not merged or accepted.** Codex's homes patch is held until the lead accepts each builder, so there is nothing new to run the admin specs against. Run the browser specs, switches off and on, against what is on the branch. For the admin homes, record the cases as waiting on acceptance; do not apply the patch yourself.
- **E1 and E2 checked (`165bbfbf`, `80a05788`):** the keypad now refuses a fraction after a bare sign or point, the submit check agrees, and digits, Backspace and Enter no longer reach the page.
  - One follow-up to E2: the handler listens on the window and skips only text fields. With an answer typed and focus on a button or link (the hint, the break, the coach), Enter now runs the check instead of pressing that button. Skip the handler when the focused element is a button, link or any other control, and add a test.
- G6.2: report the sharded mobile Jest count as a whole-suite count, with the number of shards.
