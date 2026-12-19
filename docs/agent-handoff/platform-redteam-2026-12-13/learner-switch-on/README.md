# Learner switch-on: B6.7 and D7 into #611 (2026-12-17)

From the lead. The owner wants the new learner design on in production. On 17 Dec they asked for
prompts "to build our B6.7 and D7 and any other missing features quickly so they can be implemented
and added to 611 before deployment".

## What holds the learner design today

| Switch | What it is | Held by |
| --- | --- | --- |
| `AIVO_FEATURE_LEARNER_STAGE_V1` | The new learner home (Today / Stage) | B6.6 condition: B6.7 must deliver `visual_timer` and `first_then`; C2 (clinical lead's question); C3 / D4 (crisis resources list) |
| `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` | The new lesson experience | The same, plus D7 (Gate B): server changes with no proposal yet |

- **B6.7** is approved to build as written in `switch-on/proposal-regulation-supports-delivery.md`
  (owner, 17 Dec, recorded in `DECISIONS.md`). No migration, no new route.
- **D7** has no proposal. Devin writes it first (`switch-on/proposal-v2-eligibility.md`). Nobody
  builds D7 until the owner approves that proposal: it may need migrations, routes or contract
  changes, and each is a Gate B line (rule 11).
- **C3 / D4 (crisis resources):** the owner's list for the launch locales, signed off by the
  clinical lead. No agent invents a number. This holds the learner switches whatever is built.
- **C2:** once B6.7 ships, a confirmed support is either shown or the lesson is refused with an
  adult-facing reason. That is the clinical lead's own rule (R2 / D22); the lead asks the clinical
  lead to confirm it answers C2.

## How the work reaches #611

**The owner's rule (17 Dec):** "only claude code ( as lead agent should be able able to runs actions
budget every other agent sends to claude code first and only after the work is complete is a PR
open". Devin, Antigravity and Codex never open a pull request, never push to a branch that has
one, and never start, re-run or cancel a workflow. They push to their own branch and report to the
lead. The lead pushes to #611 once, when every item is in and verified locally.

- **Base branch: `claude/611-switch-on`.** It is #611's head `9f7519e60` plus the lead's two
  follow-ups: the four review fixes (`df554409d`) and the offline grant fix (`a2bb5635e`).
  It has no pull request, so pushing to it starts no CI.
- Each agent works on its own branch from it (`devin/611-…`, `antigravity/611-…`, `codex/611-…`)
  and pushes there. **No agent opens a pull request, runs Actions, or touches staging or
  production.** The lead reviews each branch, merges it into `claude/611-switch-on`, verifies the
  whole set locally, and pushes once to #611 (`claude/production-design-switches`), so CI runs once.
- **Shared contract (B6.7):** `RenderProfile.firstThen` and `RenderProfile.visualTimer`, optional
  booleans; client capability keys `first_then` and `visual_timer`; refusal code
  `support_undeliverable`. No other shape.

## Prompts

| For | File | Scope |
| --- | --- | --- |
| Claude Code (the lead) | `prompt-claude-code.md` | Integration, review, local verification, the one push, the owner's lines |
| Devin | `prompt-devin.md` | B6.7 service half; D7 proposal, then D7 server build once approved; the staging lesson flow |
| Antigravity | `prompt-antigravity.md` | B6.7 web and mobile half; D7 client half once approved |
| Codex | `prompt-codex.md` | D15 Phase B screens behind the one-product switches (does not hold the learner design) |
| VS Code (owner's machine) | `prompt-vscode-ops.md` | Vault keys, staging sign-in diagnosis; no flag flips by hand |

## Rules for every agent

- Write each test so it fails on today's code first, then make it pass. Never skip, disable,
  loosen or delete a test, and never lower a floor.
- Stop and report if the work needs a migration, a new route, a contract change or a permission
  change that this file or an approved proposal does not name.
- Commit trailers as before (`Lane: <agent>`). No model names in commits or files.
- Report in `learner-switch-on/report-<agent>.md` on your branch: commits, every test run with its
  counts, and what you did not run.
