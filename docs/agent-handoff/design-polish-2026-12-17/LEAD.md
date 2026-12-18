# Lead: own work and assembly

Claude Code is the lead for this wave. It is the only agent that opens pull requests, runs GitHub Actions, writes flags, workflows and visual baselines, touches staging, or writes to any branch but the collaboration branch.

## Lead items

- **L1. Branch and briefs.** Cut `integration/design-polish-2026-12-17` from `main` at `5acd13a7` and push this folder. Done with the first commit on the branch.
- **L2. Staging captures.** Once a browser is connected and Devin's D3 accounts exist, capture every switched-on screen on staging at 390, 834 and 1440 px, signed out and signed in as each role, and add findings to `README.md` section 4 as DP-16 onward. The signed-in screens have not been seen yet.
- **L3. Gate P.** Take Codex's C1 samples to the owner with the four questions in `README.md` section 5, record the answers below, and tell each agent which items are open.
- **L4. Wiring.** Wire Devin's D4 ratchet into the CI workflow as a required check after the baseline lands; approve visual baselines Antigravity's checks need.
- **L5. Assembly.** Review every push to the collaboration branch within the day: read the diff, run typecheck, lint and tests locally, look at the captures, and answer in "Review log" below. Send back anything that breaks a rule in `SHARED-BRIEF.md`.
- **L6. One pull request for the wave.** When the items in `README.md` section 7 are in, open one pull request from the collaboration branch to `main`, run the required checks, and put it on staging for the owner's look. Production waits for the owner's approval.

## How assembly works

1. Agents push small commits to `integration/design-polish-2026-12-17`, each in its own lane, with a report entry.
2. The lead pulls, reviews, and either accepts (notes it in the review log) or sends it back with the reason.
3. Conflicts across lanes are resolved by the lead, never by force-push.
4. At the end the lead opens the pull request, starts the checks, deploys to staging, and brings the result to the owner.

## Gate P answers

_None yet._

## Review log

| Date | Agent | Commit | Item | Result |
| --- | --- | --- | --- | --- |
