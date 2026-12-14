# Completion prompts (2026-12-14)

One prompt for each agent, written by the lead from the state of `integration/platform-redteam-2026-12-13` at `aec5fdea` and brought up to date at `72596e97`. Hand each file whole to its agent. They add nothing to the rules in `SHARED-BRIEF.md` and change no order in `lead-status.md`: where a prompt and `lead-status.md` differ, `lead-status.md` holds, because it is updated after every push and these files are not.

| Agent | File |
| --- | --- |
| Codex | `prompt-codex.md` |
| Antigravity | `prompt-antigravity.md` |
| Devin | `prompt-devin.md` |

**Where the wave stands.** The lead recorded eight findings that block the pull request to `main`. Seven are closed on the lead's checks: 1 and 5 (Antigravity), 2, 3, 4 and 8 (Codex), and 6 (Devin, `8a727c70`). One is left, Devin's: 7, the sponsor privacy rule. Its second written version (`caed7657`, `d6f03030`) is accepted for building with four conditions, and the finding closes when the built rule passes the reader test on the lead's run. Devin's shared dashboard types (`ac14fcca`) are accepted, so Codex's first step is open. On `8a727c70` the 43 static gates pass 43 of 43 and the release-gate audits 67 of 67; the whole web, mobile and platform admin unit suites pass (the counts are in `evidence/wave2-integration-2026-12-13.md`, last section).

**Since then (2026-12-14, on `f77e2874`):** Antigravity's D13-R2 is done and accepted, so the render matrix has no failing web cell. Finding 7, the sponsor privacy rule, is closed for the service (`769f2ae4`). Three new findings block the pull request: 9 (Codex: a hand-written list of language names in the dashboards gallery page fails a release-gate audit), 10 (Codex: the sponsor page draws a figure the rule withholds as "Unavailable") and 11 (Devin: the district overview route of Option 1). Eleven findings recorded, eight closed, three block. The whole web suite passes on `6749aab7`.

**Since then (2026-12-14, on `8b15c876`):** Devin's DV2-1 is delivered (`b47c5f08`) and its link is accepted: both database certifications pass on the lead's run. It leaves finding 12 (Devin: a lesson result that matches no IEP goal opens a task for the case manager, one for each lesson skill), which blocks the pull request. Twelve findings recorded, eight closed, four block: 9 and 10 (Codex), 11 and 12 (Devin). `prompt-devin.md` has finding 12 in its order, before DV2-2.

**Later on 2026-12-14:** finding 9 is closed (`ff22b44f`). Of the twelve findings of the Wave 2 list, nine are closed and three block: 10 (Codex), 11 and 12 (Devin). Finding 13, from the D15 review, is closed by its own lead session. One release-gate audit fails on `cc6d649d` for a new reason (`i18n:call-sites`, a renamed catalogue key with a caller left behind in `9d83d6bd`); `prompt-codex.md` has it.

**State on `1ef2dd2d` (2026-12-14):** of the twelve findings of the Wave 2 list, ten are closed (1 to 10) and two block: 11 and 12, both Devin's. Codex's shared dashboard parts and console frames (D14 steps 4 and 5) are accepted. The D15 review has its own findings, 13 to 21, in `lead-status.md`, "D15"; 13, 14 and 16 are closed. The release-gate audits pass 65 of 67: `journeys:inventory` fails on a route Devin added without the inventory (`c943c117`), and `mobile:parity:strict` fails on four web pages whose reads Codex's `c943a833` made invisible to the check. Each prompt has its one. D15 has its own prompts in `one-product/`; these files cover Wave 2, D14 and the picker.

**Added on 2026-12-14 by the owner's decision:** the IEP skill picker, so that a goal can name a real lesson skill. It is DV2-11 for Devin, straight after DV2-2, and CX2-6 for Codex, from the commit that carries Devin's list. Both prompts have it, and the items are in the two handoff files.

**Changed on 2026-12-14 by the owner's decision:** Devin's two P0 special-education items, DV2-1 and DV2-2, move ahead of the dashboard work. `prompt-devin.md` has the new order; the other two prompts are unchanged.
