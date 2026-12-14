# Prompt for Antigravity: the iOS lesson-complete failure seen in Mobile E2E #1635

Hand this whole file to Antigravity.

---

You are Antigravity, test and mobile engineer on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request, start or re-run a workflow, or touch staging.

**What the owner wants.** Deploy — Staging run 1298 failed on a fixture lease. The lead is moving that fix to `main`. When the next staging run certifies, it starts the exact-release Mobile E2E run, and that run includes a flow that failed on iOS in #1635. The owner wants the cause found and fixed before then.

## Read first

1. `docs/agent-handoff/platform-redteam-2026-12-13/staging-1298/BRIEF.md`
2. `lead-status.md`, for your current order. This item comes first unless the lead says otherwise.
3. `apps/mobile/.maestro/flows/learner-lesson-complete.yaml` and the subflows it calls

## The facts

- **Where:** Mobile E2E run `49207841560` (#1635, scheduled, on `b0172b18a`), job `151424658017`, iOS shard 2. The run was cancelled, so this is evidence, not a verdict.
- **Attempt 1:** started 05:55:32, timed out at 06:22:24 against the flow's 1,600-second budget, with no test verdict. It was classified as infrastructure, and the simulator was restarted.
- **Attempt 2:** ran 06:27:19 to 06:53:29 and failed with "Assertion is false: id: learner-session-complete is not visible". It was classified as a product failure.
- **The lesson:** it was served. The welcome screen (step 156, `#lesson-root-welcome`) shows the goal "A fraction is copies of its unit fraction" and the line "You've been on a roll, so I picked a challenge for you".
- **What the flow did:** each attempt ran to about step 975. The screen-hierarchy digests show one cycle repeated: `lesson-advance`, `lesson-choice-0`, `lesson-speak-attest`, `lesson-scene-attest`, `lesson-move`, with `lesson-next` between some cycles. Neither attempt reached the session-complete screen.
- **Lesson supply was fine:** at 06:55 the web converge reported 6 ready lessons for the same learner.
- **The other eight flows** of the shard passed.

## Your items

1. **Classify the failure.** Read the job's per-flow journal, the attempt 2 report and the screen-hierarchy digests. Then answer each question with evidence:
   - Was the lesson moving forward, or did it show the same activity again? Count the distinct activities reached.
   - The flow always taps the first choice. Does a wrong answer in a challenge lesson lead to more practice, so the lesson does not end? This is a question, not a finding.
   - Does the challenge lesson use an activity the flow does not handle?
   - Has this flow failed on iOS or Android in other recent runs? Read the last runs where it ran, including the exact-release run #1628 (`48925160766`).
   - Is the 1,600-second budget too short for a challenge lesson, or is the flow stuck?
2. **Fix it in the right lane.**
   - **Flow problem** (selector, scroll, an activity type not handled): fix the flow. Prove it on a local iOS simulator against staging, or name what stops you.
   - **App problem** (the control does not render, or completion never shows): fix it in `apps/mobile`, with a unit or component test that fails on the base.
   - **Server problem** (the lesson never completes, or the completion is not written): hand it to Devin with the evidence. The lead routes it.
   - **Budget problem:** do not change the budget. Give the lead the measured durations, and the lead decides.
3. **Rules.**
   - No retry added, no timeout raised, no flow skipped or moved out of a lane, no assertion loosened.
   - If the fix changes what the flow asserts, say so in the commit.
4. **Report.** Give the cause, the evidence lines, the change and its test, what you ran, and what is not proven. The lead checks the fix on the next exact-release run.
