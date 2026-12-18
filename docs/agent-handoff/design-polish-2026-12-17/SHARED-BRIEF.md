# Shared brief: design polish wave (Codex, Devin, Antigravity)

Read this file in full, then `README.md` (the findings), then your own prompt file. Claude Code is the lead agent.

## The branch

All work goes to one collaboration branch: **`integration/design-polish-2026-12-17`**, cut from `main` at `5acd13a7`. Fetch it, branch locally if you like, and push your commits to it. The lead reviews every push, assembles the wave there, and is the only one who takes it further.

Before each push, `git fetch` and rebase onto the branch's tip. Never force-push it. If a rebase conflicts in a file outside your lane, stop and write it under "Requests for the lead" in your report.

## Roles

| Agent | Lane | Can push to | Can open pull requests | Can run Actions or touch staging |
| --- | --- | --- | --- | --- |
| Claude Code (lead) | Review, assembly, flags, workflows, visual baselines, owner gates, staging | The collaboration branch and its own lead branches | Yes, the only one | Yes, with owner approval for production |
| Codex | Design system and web screens | The collaboration branch only | No | No |
| Antigravity | Phone app, interaction, focus, touch, access QA, browser checks | The collaboration branch only | No | No |
| Devin | Data, proof sources, fixtures, guard scripts | The collaboration branch only | No | No |

## Hard rules

1. **Only the lead opens pull requests.** Do not run `gh pr create`, open a pull request or draft in any interface, call the pulls API, or accept a tool's offer to create one when you finish. Your delivery is commits pushed to the collaboration branch.
2. **Only the lead runs GitHub Actions.** Do not dispatch, re-run, cancel or edit-to-trigger a workflow. Do not add or change a workflow trigger. Do not push to `main`, `release/*`, a tag, or any branch but the collaboration branch. A push to the collaboration branch starts no workflow: every `push` trigger in `.github/workflows` is limited to `main`, `release/*` or `v*` tags (checked by the lead at `5acd13a7`). If that has changed, stop and tell the lead.
3. **No staging or production.** Do not run Playwright or Maestro against any `*.aivolearning.com` host, call fixture routes, or touch Clerk, Cloudflare, Vault or a cloud account. Work locally.
4. **Never weaken a gate.** No `test.skip`, `.only`, removed assertions, loosened selectors, added retries or longer waits as a fix, and no switch turned off to make a test pass. If a test checks broken behaviour, fix the product.
5. **Stay in your lane.** Your prompt lists the paths you own. If a fix needs a file outside them, write the exact change under "Requests for the lead" and move on. Message catalogues (`apps/web/messages/*.json`, the mobile catalogues) may be edited by any lane for keys its item owns: add keys, do not reorder or reformat.
6. **Gate P before the look changes.** No agent changes how buttons, selection states, colours, type or corner shapes look in product code until the owner approves Codex's samples at Gate P (`README.md` section 5). Behaviour, accessibility and copy fixes that use today's tokens do not wait.
7. **Verify before you change.** Findings cite `file:line` at `5acd13a7`. Re-read the code first; if it differs, follow the code and say so.
8. **No new runtime dependencies and no schema migrations** in this wave.
9. **No invented claims.** Any figure, quote, logo or result on the public site comes from the public-claims registry (`packages/public-claims-registry`, `pnpm audit:public-claims`). If the registry cannot source it, it is not shown.
10. **Learner rules still hold** (D11, D12, D13 in `../platform-redteam-2026-12-13/DECISIONS.md`): official logo only, learner targets at least 64 px, no answer keys or scores in a learner view, fictional data only, nothing about a learner sent to a vendor.
11. **Both switch states.** A change to a screen that a new-design switch chooses is tested with the switch on and off in the same commit. With the switch off the screen looks as it does today, unless the owner answers Gate P question P3 with "yes, everywhere".
12. **Commits.** Conventional Commits (`type(scope): subject`, lower-case subject, header under 100 characters), one commit per work item where possible, no AI model name or identifier in commits, code or docs, and a trailer naming your lane: `Lane: codex`, `Lane: devin` or `Lane: antigravity`.

## What "done" means for an item

- The code change, with tests that fail before it and pass after.
- Before and after screenshots at 390, 834 and 1440 px for anything visible, under `evidence/<lane>/<item>/`.
- `pnpm --filter @aivo/web typecheck`, `lint` and `test` pass locally for web work; the mobile equivalents for phone work.
- A line in your report with the item, the commit, what changed, and what you did not do.

## Reports

Write `report-codex.md`, `report-devin.md` or `report-antigravity.md` in this folder. For each item: status (done, partial, blocked), commits, evidence paths, and anything the lead or owner must decide. End with "Requests for the lead". The lead reads the reports and the branch, and answers in `LEAD.md`.
