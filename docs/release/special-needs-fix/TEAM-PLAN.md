# Special-needs fix: team plan

This is the shared view of the work. Every agent reads it before starting, so each one knows what the others are doing, what it waits for and who waits for it. The task details are in the prompts (`prompts/`); the live state is in `COORDINATION.md`; the reasons are in the audit (`docs/release/2026-12-05-special-needs-redteam-audit.md`).

## Who is on the team

| Agent | Role | Branch | Owns |
| --- | --- | --- | --- |
| Claude Code | Lead and integrator | `ccr-ecadec0d-o88v9d` (integration) | Shared contracts and packages, learning-svc, every `packages/db` migration, events, flags, Helm, CI, auditors, base syncs, merges, personas, PRs |
| Codex | Teammate | `fix/special-needs-codex` | Python services (ai-svc, brain-svc, curriculum-svc, mastery-svc), content-pack seeds and generators, skill graphs, item bank, lesson media and generated video safety, evaluation suites |
| Devin | Teammate | `fix/special-needs-devin` | TypeScript services: assessment, IEP, family, tutor, comms and safety routing, homework, speech evaluation, recommendations, identity, reports, data governance, integrations; IEP contracts, prelearner, AAC bridge, executive function, adaptive baseline, role tasks |
| Antigravity | Teammate | `fix/special-needs-ag` | Web app (screens, BFF, web server services, web database), mobile app, stage, learner-ui, studio and nav packages, special-needs e2e and Maestro flows |

The exact path lists are in each prompt's FILE OWNERSHIP section and in `COORDINATION.md`. Nobody edits another agent's files; a change needed in someone else's paths is a request in the handoff log.

## Branches

- `ccr-ecadec0d-o88v9d` contains `main` and `claude/charming-pasteur-fm2wzq`, merged. Teammate branches start from it.
- At the start of each wave the lead merges the latest `origin/main` and `origin/claude/charming-pasteur-fm2wzq` into it and posts a "Base sync" entry. Teammates then merge `origin/ccr-ecadec0d-o88v9d` into their branch.
- `claude/charming-pasteur-fm2wzq` belongs to the separate mobile-launch effort. This team merges from it and never pushes to it.
- No rebasing or force-pushing pushed branches. No new branch names starting with `claude/`.
- Wave PRs go to `main`, opened by the lead, as drafts while `claude/charming-pasteur-fm2wzq` is not yet in `main`.

## Working beside the mobile-launch effort

A mobile-launch fix effort (`docs/agent-handoff/mobile-launch-redteam-2026-12-05/`) is still running on the base branch. Its Devin lane has merged; its Antigravity lane (`antigravity/mobile-launch-rt-store-design`) has not, and its lead has open items on some mobile files (`lead-status.md` in that folder).

- Any `apps/mobile` file in that open Antigravity lane, or with an open item in its lead status, is frozen for this team. The lead keeps the current list in the "Mobile-launch boundary" section of `COORDINATION.md` and releases files as that work reaches the integration branch.
- Antigravity does the web part of a task first and marks a frozen mobile part as blocked on the board.
- That effort's decisions are written "mobile-launch D3" and so on. D1 to D17 in this pack are the special-needs decisions.
- Two of its decisions shape this plan: mobile-launch D3 keeps the Special Needs page (so D10 routes its tabs to the real lesson path rather than removing it), and its RT-04 work already stopped that page's self-report mastery writes and canned plans (so CS2 shrinks to a re-check of past mastery, WEB-DB-02).

## Waves

Inside each wave, work top to bottom. Safety work goes first in wave 1.

| Wave | Claude Code | Codex | Devin | Antigravity |
| --- | --- | --- | --- | --- |
| 0: contracts | CC0: contracts in `learner-support.ts`, LevelVariant v2, accessibility fields, events; completes `COORDINATION.md`; tells the user when teammates can start | Read the pack and the audit; re-verify findings; no code until Phase 0 is pushed | Same | Same |
| 1: stop the harm | CC12 (shared safety screen) first; CC1, CC13 part 1, CC2, CC3, CC15, CC4; CC16 detection counts; CC9 migrations DB-01, DB-02, DB-07, DB-08, DB-16 as requested; review WEB-DB-02 | CX9 first (Speech Buddy tics, communication key, IEP drafter); CX1, CX2 | DV13 first (safety routing); DV14 part 1 (Speech Buddy key, speech optional, chat category); DV1, DV2, DV3 | AG13 first (web safety screen and routing); AG1 with WEB-DB-02; AG2, AG3, AG4 |
| 2: rebuild the model and the pipes | CC5, CC6, CC7, CC8, CC13 part 2, CC14; CC16 (DB-17); CC9 migrations DB-03, DB-04, DB-10, DB-11, DB-14, DB-15 | CX3, CX10, CX11, CX4, CX5 | DV6's explicit-column commit first; DV4, DV5, DV6, DV7, DV8, DV12, DV14 part 2, DV15, DV16, DV18 | AG14, AG15, AG17, AG5, AG6, AG7, AG8 |
| 3: build what is missing, then enforce | CC10; CC16 (DB-18, erasure test); CC9 migrations DB-05, DB-06, DB-09, DB-12, DB-13; CC11 | CX6, CX7, CX8, CX12 | DV9, DV10, DV11, DV14 part 3, DV17; export and erasure for every special-needs table you own | AG9, AG10, AG11, AG16, AG18, AG12 |

At the end of each wave: each teammate pushes and writes a handoff entry; the lead merges Codex, then Devin, then Antigravity, runs the acceptance personas for the steps that wave reaches, runs `pnpm release:gate`, and opens the wave PR.

## Handoffs

Each row is something one agent produces that another needs. The producer posts it in the handoff log the day it lands and names the agent it is for; the user relays "check COORDINATION.md" to that agent.

| From | What | To | Unblocks |
| --- | --- | --- | --- |
| Claude Code | Phase 0 contracts and the completed board | Everyone | All work |
| Claude Code (CC12) | Shared safety screen with categories, the lexicon fixture file, the verified crisis resource table | Devin, Antigravity, Codex | DV14 chat routing, AG13, CX9 lexicon parity |
| Devin (DV13) | Safety routes, alert and disclosure shapes, the safeguarding-contact route | Antigravity | AG13, AG15 |
| Devin (DV1) | Adult-notify route returning `deliveredTo` | Antigravity | AG4 |
| Claude Code (CC2) | Render-profile token fixture | Antigravity | AG2, AG6 |
| Devin (DV2) | Decision-rule vocabulary and the legacy-rule status | Antigravity, Claude Code | AG8, DB-01 |
| Devin (DV3, DV14) | Learner vocabulary route and board language | Antigravity | AG5 |
| Codex (CX9) | brain-svc writes `communication_mode` | Devin | DV14 removes its fallback |
| Codex (CX1) and Devin (DV4) | One shared fixture for the legacy level table | Each other | Parity tests in Python and TypeScript |
| Devin (DV4) and Antigravity (AG14) | Answer keys for the new intake questions, agreed in `COORDINATION.md` | Each other | DV4 mapping, AG14 screens |
| Devin (DV4) | Support profile producer | Claude Code, Codex, Antigravity | CC5, CC13 part 2, CX5, AG14 |
| Claude Code (CC6) | LevelVariant v2, floor checks in measure mode, level-claim register | Codex | CX4, CX7 |
| Claude Code (CC7) | `support_context` on generation requests | Codex | CX3 |
| Devin (DV5) | Executive-function routes | Antigravity | AG7 |
| Devin (DV6) | Explicit-column commit in iep-svc | Claude Code | DB-06, DB-09, DB-11 |
| Devin (DV6) | Evidence payload and objective route | Claude Code, Antigravity | CC8, AG8 |
| Devin (DV7) | Accommodation pipeline | Codex, Antigravity, Devin (DV10) | CX5, AG8, DV10 |
| Codex (CX11) | Topic tags in every seed activity | Claude Code | CC14 |
| Devin (DV18) | Content exclusion routes | Antigravity, Claude Code | AG17, CC14 |
| Devin (DV16) | Notice language and one category vocabulary | Antigravity | AG17 |
| Codex (CX6) and Devin (DV8) | Early learning graph and activities; observational baseline | Claude Code | CC10 |
| Claude Code (CC10) | Early-learning lesson path | Antigravity | AG9 |
| Devin (DV9, DV11) | Data collection routes | Antigravity | AG10 |
| Codex (CX10) | "Flash check passed" field on generated clips | Antigravity | AG16 |
| Devin (DV17) | Intervener and school nurse roles, D15 flag routes | Antigravity | AG16 |
| Codex (CX7) and Devin (DV14) | Articulation sets; DLD and pragmatics routes | Antigravity | AG18 |
| Codex, Devin | Export and erasure for each special-needs table they own | Claude Code | CC16 |
| Antigravity (AG12) | Persona journeys on web and mobile | Claude Code | CC11 |
| Claude Code | Each requested migration, by manifest ID | The requester | The requesting task |
| Claude Code | Base syncs and released mobile files | Everyone | Wave start; frozen mobile work |

## The shared board

`COORDINATION.md` on the integration branch is the only shared channel. Agents do not talk to each other; the user relays a one-line pointer.

| Section | Who writes it |
| --- | --- |
| Contracts, Ownership, Decisions, Migrations, Base sync, Mobile-launch boundary, Bad-data counts, Level-claim register | Claude Code |
| Task board | Each agent edits only its own rows (status and commit SHA) |
| Specialist sign-off | The agent that adds a content set adds its row; reviewer names come from the owner |
| Handoff log | Everyone, append-only, newest last |

Each handoff entry follows this format:

```text
### <Agent>, <YYYY-MM-DD HH:MM> UTC, wave <n> / <task IDs>
Commits: <SHAs>
Ran: <command> (<passed> of <total>), one line per command
Relied on: <contract fields or other agents' work>
For <agent>: <route, field or file, with its shape>
Requests: <manifest IDs, events, flags, or "none">
Open questions: <list, or "none">
```

## What counts as done

- A task is done when its tests pass with the counts posted, its board row has the commit SHA, and any route, field or file another agent needs is posted in the handoff log.
- A wave is done when the lead has merged all three branches, every persona step the wave reaches passes on a real database, and the release gate reports no new finding.
- Nothing clinical or safety-related reaches learners until a named person signs (D5, D14). The sign-off table shows what is still waiting.
