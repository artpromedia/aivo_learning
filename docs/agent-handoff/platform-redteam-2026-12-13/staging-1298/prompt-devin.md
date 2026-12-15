# Prompt for Devin: the server side of run 1298

Hand this whole file to Devin.

---

You are Devin, backend engineer on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request, start or re-run a workflow, or touch staging.

**What the owner wants.** Deploy — Staging run 1298 failed on a fixture lease, not on the lesson. The lead is moving that fix to `main`. Your part is small and conditional.

## Read first

1. `docs/agent-handoff/platform-redteam-2026-12-13/staging-1298/BRIEF.md`
2. `lead-status.md`, for your current order

## Your items

1. **Keep your order.** Run 1298 does not change it. `lesson.servable` passed in that run, but it failed in 14 of the 29 completed staging runs before it, so D17's F1 (the pinned lesson alias) and F2 (a rejected draft is a retryable refusal) still protect every later release. Do them in the place the lead's order gives.
2. **The iOS lesson-complete failure, if it comes to you.**
   - Antigravity is classifying why `learner-lesson-complete` failed on iOS in Mobile E2E #1635. A "challenge" lesson on unit fractions was served. Each attempt then tapped through some 975 steps of it (always the first choice) without reaching the session-complete screen, and attempt 2 ended with "id: learner-session-complete is not visible".
   - If the lead hands you the cause because it is on the server (a lesson that cannot finish, an activity that never accepts an answer, or a completion that is not written), fix it with a test that fails on the base. The lesson gates stay as they are.
3. **Do not touch** the fixture lease route in `services/family-svc/src/routes/test-helpers.ts` or the lease expiry in `e2e/fixtures/required-state.yaml` unless the lead asks. The lead owns the remaining lease risks and brings any change to the owner first.

## Report

Say what you changed, the test that fails on the base and passes after, what you ran, and what is not proven.
