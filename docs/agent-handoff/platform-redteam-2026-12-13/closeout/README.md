# Close-out: every open gap, and who closes it

From the lead, 2026-12-16, at branch head `bd2f8999`. The owner asked for follow-up prompts for all agents "to close out all gaps". This folder holds them:

| File | For |
| --- | --- |
| `prompt-devin.md` | Devin: services, data, contracts, migrations |
| `prompt-codex.md` | Codex: web and console screens |
| `prompt-antigravity.md` | Antigravity: learner UI, mobile, input and browser specs |
| `prompt-claude-code.md` | The lead: review, CI, pull requests, staging, the owner's lines |

Each prompt stands on its own. Where one of them and an earlier prompt (`switch-on/prompt-*.md`, `cutover/pr-604-*.md`) disagree, the close-out prompt governs, because it was written against the code as it is now.

## How the lists were made

1. Every item in `switch-on/prompt-*.md`, `cutover/pr-604-*.md` and the three wave 2 reports was checked against the commits since `f57d95d5` (47 from the three lanes) and against the code. Three read-only inventories did the sweep; the lead then checked the claims that carry weight by reading or running the code.
2. What the lead ran itself on `bd2f8999`:
   - migration `0513` as committed, through the real Drizzle migrator, on a database at `0512` with a fenced user's tickets: passes, 521 applied, the two fenced tickets left without a number; on a database that had applied the old `0513`: nothing runs, and the journal gate is clean with one "hash differs" note;
   - the math check: every form in the review of #607 is now read correctly; the five lesson-fix test files pass (376);
   - the teaching contract: 11 contract tests, 28 builder tests, 85 Python parity cases pass;
   - `node --test scripts/ci/__tests__/e2e-heavy-isolation.test.mjs`: **fails on this branch**, because three new browser specs are in no lane.
3. Nothing in this folder has run in Actions. #607 is closed and no check has run since `f57d95d5`.

## Rules that hold for every lane

1. **No pull request and no Actions run** until the owner says the fixes are in. Only the lead opens pull requests, runs Actions, touches staging or deploys.
2. **Every production run, switch line, setting or secret needs the owner's approval of that line.** No values file, flag manifest or workflow is edited by a lane.
3. **Gate B.** A migration, a route, a role or capability change, or a change to a contract another service or a client reads is written as a proposal first and built after the owner approves its line. If a fix turns out to need one, stop and bring the lead the line.
4. **A test fails first.** While CI is off, the only evidence is the command you ran before the fix (failing) and after (passing). Put both in your report. Never skip, loosen, delete or mark a test as an expected failure to get there.
5. **The lesson floor, the math check and the red-team review are never loosened,** and no lesson is approved by hand.
6. **Say what you did not run,** every time. "Not run" is a finding the lead can act on; a silent gap is not.
7. Push to `integration/platform-redteam-2026-12-13` only, with your lane trailer. Merge, never rebase or force-push. Reply to nothing on GitHub.
8. Report under a heading "Close-out" in your wave 2 report, item by item, using the ids in your prompt.

## What blocks what

| To get here | These must be closed first |
| --- | --- |
| **#607 reopened** (once, on the owner's word) | Devin A1 to A8; Codex C1 to C3; Antigravity G1 to G4; the lead L1 to L5 |
| **One staging run that can pass** | The 4.MD.B.4 fix approved, built and on `main` with the `lesson-shell/2.7.0` pin and its scorecard (Devin A1, A2; owner line B6.9) |
| **A production deploy of `main`** | The `0513` edit on `main` (done on the branch); a certified staging run; the owner's line for the run |
| **A learner switch on in staging** | R2 settled (B6.6, B6.7); the regulation supports reach the screen (Antigravity G1); the switch-on browser job exists and passes (lead L6) |
| **The console switch on in staging** | Devin's D14 builders (B1), then Codex's homes (C8), then Antigravity's specs run with the switch on (G2) |
| **A D15 area on in staging** | Devin's data for that area (B3), Codex's screens (C10), Antigravity's specs (G7); areas 2, 6 and 7 also need the owner's answer on the name (B1.13) |

## Lines the owner has to answer

Recorded in `switch-on/owner-gates.md`, "Added on 2026-12-16". In short:

| Id | Line | State |
| --- | --- | --- |
| B6.6 | R2: both validators now accept a confirmed support that has no catalogue entry on a contract with no plan (`b81c2e68`). The support is carried; nothing delivers it and nothing refuses the session | **Answered 16 Dec: approved as a step; no learner switch on until B6.7 delivers** |
| B6.7 | The render-profile field that makes a confirmed visual timer or first-then reach the screen | Comes with a proposal (Devin and Antigravity) |
| B6.8 | `numericGrammar` in what a client is sent for count and range scenes (`99a81a16`) | **Answered 16 Dec: approved** |
| B6.9 | The 4.MD.B.4 fix and the prompt pin to `lesson-shell/2.7.0` | **Answered 16 Dec: approved, all four parts** |
| B6.10 | A public route that tells the phone app its minimum version | Comes with a proposal (Antigravity and Devin) |
| B6.11 | How the phone app learns a D15 switch at run time | Comes with a proposal (Antigravity and Devin) |
| B6.12 | `unappliedDiscount` in the checkout response (`84faa83b`) | **Answered 16 Dec: approved, reason a closed list** |
| B6.13 | The support hand-off team rule (a capability change) | Comes with Devin's proposal |
| D4.4 to D4.6 | Three read-only production counts (Studio evidence rows; codes with no per-customer limit; discount codes with no campaign) | Each comes with its exact query |
| B6.5 | The fixture register route, test mode only (`switch-on/proposal-fixture-register-route.md`) | **Answered 16 Dec: approved as written** |
| B1.13 | The name in text: "Aivo Learning" or "Aivo". Holds D15 areas 2, 6 and 7 | **Answered 16 Dec: "Aivo Learning"** |
| B6.2 and the rest of the open list | As before | Unchanged |
