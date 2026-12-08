# Shared brief: staging journey-evidence fixes (Codex, Devin, Antigravity)

Read this file in full before your own handoff file. Claude Code is the lead agent. It owns integration, the pull request and the staging run. You own code changes on your own branch and a written report. The findings and evidence are in `README.md` in this folder.

## Hard rules

1. **No pull requests.** Do not run `gh pr create`, open a PR in the GitHub UI or call the pulls API. The lead opens one PR.
2. **No CI and no deploys.** Do not dispatch or re-run any workflow. Do not push to `main`, `release/*` or the lead branch `claude/zealous-davinci-vvobk5`. Push only to your own branch.
3. **No staging writes.** Do not run Playwright against `staging.aivolearning.com`, do not call the staging fixture routes, do not lease fixtures, and do not touch the Clerk instance or its Backend API. You have no credentials for them and must not ask for any.
4. **Never weaken the gate.** No `test.skip`, `test.fixme`, `ALLOW_SKIPS`, lowered `MIN_JOURNEYS`, added retries, longer polls used as a fix, or removal of a journey from `e2e/fixtures/staging-journeys.expected.json`. Do not edit `scripts/ci/assert-journeys-ran.mjs`. Do not turn `AIVO_AUTH_ENTRY_V2` off. Do not bypass, stub or shortcut the red-team review or the MFA requirement in product code, for tests or otherwise.
5. **Tests never create their own prerequisites.** Fixtures come from the staging fixture controller. A spec refuses to run against an unverified alias; it does not retry a prerequisite into existence.
6. **Never leak an invitation token.** No token in URLs written to logs, assertion messages, attachments or traces. Keep `expectSignInRedirect`-style predicate assertions; do not replace them with `toHaveURL`.
7. **Stay in your file lane.** Your handoff lists the files you own. If a fix needs a file outside it, stop, describe the exact change under "Requests for the lead" in your report, and move on.
8. **Verify before you change.** Every finding cites `file:line` at base `748307f1`. Re-read the code first. If it differs, follow the code and say so in your report.
9. **No new dependencies.** No schema migration unless your handoff says so.
10. **Commits.** Conventional Commits, enforced by commitlint: `type(scope): subject`, lower-case subject, header under 100 characters. One commit per work item. No AI model name or identifier in commits, code or docs.

## Base and branches

- Base: the lead branch `claude/zealous-davinci-vvobk5` at the commit that adds this folder (its parent is `748307f162f68069353a4a5943b84b329292953b`). `git fetch origin claude/zealous-davinci-vvobk5` and branch from `FETCH_HEAD`.
- Your branch: named in your handoff. Before your final push, fetch the lead branch again and merge it if it moved.

## Environment setup (repo root)

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm turbo build --filter="./packages/*"
```

`docs/ci/run-ci-locally.md` lists the local equivalent of each CI job. Record the baseline result of every command in your handoff's verification list on the untouched base before you change anything. A failure that also happens on the base is not yours to fix; prove it and list it.

## Tests you must add

Every item you close needs a hermetic test that fails on the base and passes on your branch. State in your report how you confirmed it fails on the base. A staging spec change alone is not proof, because nobody can run it before merge.

## Your report

Commit `docs/agent-handoff/staging-journey-evidence-1282/report-<agent>.md` on your branch and push. Sections:

1. Branch, base SHA, head SHA.
2. Per work item: status (closed, partial, not done), what changed (one line per file), the test that proves it, what you could not verify.
3. Commands run, with exact pass and fail counts, baseline and final.
4. Requests for the lead (cross-lane edits, decisions).
5. Predicted staging behaviour: for each journey in your lane, what the next `journey-evidence` run should show and what would show instead if your diagnosis is wrong.
6. New gaps you found and did not fix.

Then stop. Tell the person who started you the branch name and head SHA.
