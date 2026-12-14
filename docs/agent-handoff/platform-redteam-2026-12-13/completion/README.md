# Completion prompts (2026-12-14)

One prompt for each agent, written by the lead from the state of `integration/platform-redteam-2026-12-13` at `aec5fdea`. Hand each file whole to its agent. They add nothing to the rules in `SHARED-BRIEF.md` and change no order in `lead-status.md`: where a prompt and `lead-status.md` differ, `lead-status.md` holds, because it is updated after every push and these files are not.

| Agent | File |
| --- | --- |
| Codex | `prompt-codex.md` |
| Antigravity | `prompt-antigravity.md` |
| Devin | `prompt-devin.md` |

**Where the wave stands.** The lead recorded eight findings that block the pull request to `main`. Six are closed on the lead's checks: 1 and 5 (Antigravity), 2, 3, 4 and 8 (Codex). Two are left, both Devin's: 6 (the D11-R7 database test, fix received at `8a727c70`, to be checked) and 7 (the sponsor privacy rule, second written version received at `caed7657`, to be accepted and then built). On `8a727c70` the 43 static gates pass 43 of 43 and the release-gate audits 67 of 67.
