# Completion prompts (2026-12-14)

One prompt for each agent, written by the lead from the state of `integration/platform-redteam-2026-12-13` at `aec5fdea` and brought up to date at `72596e97`. Hand each file whole to its agent. They add nothing to the rules in `SHARED-BRIEF.md` and change no order in `lead-status.md`: where a prompt and `lead-status.md` differ, `lead-status.md` holds, because it is updated after every push and these files are not.

| Agent | File |
| --- | --- |
| Codex | `prompt-codex.md` |
| Antigravity | `prompt-antigravity.md` |
| Devin | `prompt-devin.md` |

**Where the wave stands.** The lead recorded eight findings that block the pull request to `main`. Seven are closed on the lead's checks: 1 and 5 (Antigravity), 2, 3, 4 and 8 (Codex), and 6 (Devin, `8a727c70`). One is left, Devin's: 7, the sponsor privacy rule. Its second written version (`caed7657`, `d6f03030`) is accepted for building with four conditions, and the finding closes when the built rule passes the reader test on the lead's run. Devin's shared dashboard types (`ac14fcca`) are accepted, so Codex's first step is open. On `8a727c70` the 43 static gates pass 43 of 43 and the release-gate audits 67 of 67; the whole web, mobile and platform admin unit suites pass (the counts are in `evidence/wave2-integration-2026-12-13.md`, last section).

**Since then (2026-12-14, on `f77e2874`):** Antigravity's D13-R2 is done and accepted, so the render matrix has no failing web cell. One new finding blocks the pull request, number 9, Codex's: a hand-written list of language names in the dashboards gallery page fails a release-gate audit. Two findings block now: 7 (Devin) and 9 (Codex).

**Changed on 2026-12-14 by the owner's decision:** Devin's two P0 special-education items, DV2-1 and DV2-2, move ahead of the dashboard work. `prompt-devin.md` has the new order; the other two prompts are unchanged.
