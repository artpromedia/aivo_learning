# Special-needs fix: agent pack

This pack runs the special-needs fix with four AI coding agents working as one team: Claude Code leads and integrates, and Codex, Devin and Antigravity each own a lane. It closes the gaps found in the special-needs red-team audit, in the order a red team would take them: stop the harm first, then rebuild the learner model and the pipes, then build what is missing.

## Status at setup (2026-12-05)

- **Decisions:** the owner accepted every recommended answer (D1 to D17). Nothing waits on a decision. See `DECISIONS.md`.
- **Base branches:** the integration branch `ccr-ecadec0d-o88v9d` contains `main` (at `fbbe8401`) and `claude/charming-pasteur-fm2wzq` (at `04ad0c7b`), merged by commit `fd91c382`. Every agent branches from it, and the lead merges both bases in again at the start of each wave.
- **Audit:** revision 3 re-checked every finding in files the base branch changed. Most of CS2 (the Special Needs page writing mastery from self-report) is already fixed there, so the database delete it needed (WEB-DB-01) is withdrawn.
- **Work not started:** no agent has run yet. The board in `COORDINATION.md` shows every task as todo.

## What is in the pack

| File | What it is | Who reads it |
| --- | --- | --- |
| `README.md` | This page: how to run the team | The person relaying between agents, then every agent |
| `TEAM-PLAN.md` | Who owns what, the waves, and every handoff between agents | Every agent, before starting |
| `DECISIONS.md` | The seventeen accepted decisions and the mobile-launch decisions this plan respects | Every agent, before starting |
| `COORDINATION.md` | The live board: contracts, ownership, task status, migrations, base syncs, frozen mobile files, sign-offs, handoff log | Every agent, at the start of each session and wave |
| `prompts/A-claude-code-lead.txt` | Prompt for Claude Code (lead) | Paste into Claude Code |
| `prompts/B-codex.txt` | Prompt for Codex | Paste into Codex |
| `prompts/C-devin.txt` | Prompt for Devin | Paste into Devin |
| `prompts/D-antigravity.txt` | Prompt for Antigravity | Paste into Antigravity |
| `reference/2026-12-05-special-needs-redteam-audit.md` | The audit: findings, the category matrix and the database audit | Agents verifying a finding (zip copy only) |
| `reference/2026-12-05-special-needs-fix-agent-prompts.md` | The full plan: coverage by layer, finding traceability, migration manifest, task map, acceptance personas and the four prompts | Agents checking a task's scope (zip copy only) |

In the repository the two reference files sit in `docs/release/`, and the rest of the pack in `docs/release/special-needs-fix/`. Every path inside a prompt is a repository path. The zip is for reading and pasting; agents work from the repository, and the copy on the integration branch is the one that counts.

## How to run it

1. Paste `prompts/A-claude-code-lead.txt` into Claude Code. It confirms both bases, writes the shared contracts (Phase 0), fills in the "Contracts" section of `COORDINATION.md`, pushes, and posts "Phase 0 pushed" in the handoff log.
2. When Claude Code reports that Phase 0 is pushed, paste `prompts/B-codex.txt` into Codex, `prompts/C-devin.txt` into Devin and `prompts/D-antigravity.txt` into Antigravity. They run at the same time, each on its own branch.
3. The agents do not talk to each other. Each writes handoffs, requests and questions in the handoff log of `COORDINATION.md` and names the agent it is for. When that happens, send that agent one line: "Check COORDINATION.md on ccr-ecadec0d-o88v9d; there is an entry for you."
4. At the end of each wave each teammate pushes and writes a handoff entry. Tell Claude Code; it merges Codex, then Devin, then Antigravity, runs the acceptance personas and the release gate, and opens the wave pull request to `main`. While `claude/charming-pasteur-fm2wzq` is not yet in `main`, that pull request is a draft.
5. At the start of the next wave, Claude Code merges the latest `main` and `claude/charming-pasteur-fm2wzq`, posts a "Base sync" entry, and updates the frozen mobile files. Tell the three teammates to merge `origin/ccr-ecadec0d-o88v9d` before they continue.

## What only a person can do

- **Sign clinical and safety content.** Nothing in the "Specialist sign-off" table of `COORDINATION.md` reaches learners until a named reviewer signs (D5, D14). Agents prepare the sets and keep them behind flags that default off. The owner names the reviewers: a speech-language pathologist (bilingual for Spanish), a special educator or BCBA, a reading specialist trained in structured literacy, a consultant for vision and hearing access, a school mental-health clinician, someone to verify the crisis phone numbers and links, and counsel for the symbol licence and safety routing.
- **Reopen a decision.** Only the owner can. The lead then marks the dependent tasks blocked (see `DECISIONS.md`).
- **Merge to `main` and turn on production flags.** Claude Code opens the wave pull requests; the owner merges them. No agent flips a production flag.

## Working beside the mobile-launch effort

A separate mobile-launch fix effort is still running on `claude/charming-pasteur-fm2wzq` (`docs/agent-handoff/mobile-launch-redteam-2026-12-05/`). This team merges from that branch and never pushes to it. Mobile files that effort is still changing are frozen for this team and listed under "Mobile-launch boundary" in `COORDINATION.md`. One of them, `apps/mobile/src/learnerProfile.tsx`, is where Antigravity's AG2 needs to add the mobile dyslexia font, so that part of AG2 waits until the mobile-launch Antigravity work merges; the web part goes ahead.

## Rules every agent follows

- Work only on your own branch: Claude Code on `ccr-ecadec0d-o88v9d`, Codex on `fix/special-needs-codex`, Devin on `fix/special-needs-devin`, Antigravity on `fix/special-needs-ag`. Never push to `main` or `claude/charming-pasteur-fm2wzq`, never rebase or force-push a pushed branch, and never start a branch name with `claude/` (it triggers the mobile build).
- Edit only the paths your prompt's FILE OWNERSHIP section gives you. Anything else is a request in the handoff log.
- Only Claude Code writes `packages/db` migrations; Antigravity writes web database migrations and Claude Code reviews them. Request a migration by its manifest ID.
- A task is done when its tests pass with the counts posted, its board row has the commit SHA, and anything another agent needs is in the handoff log.
- No secrets in code, logs or `COORDINATION.md`.
