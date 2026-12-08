# Shared brief: staging journey-evidence fixes (Codex, Devin, Antigravity)

Read this file in full before your own handoff file. Claude Code is the lead agent. It owns integration, the pull request and the staging run. You own code changes committed to the shared integration branch and a written report. The findings and evidence are in `README.md` in this folder.

## Hard rules

1. **No pull requests, by anyone but the lead.** Do not run `gh pr create`, open a PR or a draft PR in any UI, call the pulls API, or accept a tool's offer to "create a pull request" when you finish. Your delivery is commits pushed to the integration branch. The lead opens the only PR.
2. **No GitHub Actions.** Do not dispatch, re-run, cancel, enable or edit-to-trigger any workflow (`gh workflow run`, `gh run rerun`, the Actions UI, the REST API). Do not push to `main`, `release/*`, any tag, or the lead branch `claude/zealous-davinci-vvobk5`. Do not add or change a workflow trigger. The only remote ref you may write is the integration branch `integration/staging-1282-journey-evidence`. A push there starts no workflow: every `push` trigger in `.github/workflows` is limited to `main`, `release/*` or `v*` tags (checked on 2026-12-08).
3. **No staging writes.** Do not run Playwright against `staging.aivolearning.com`, do not call the staging fixture routes, do not lease fixtures, and do not touch the Clerk instance or its Backend API. You have no credentials for them and must not ask for any.
4. **Never weaken the gate.** No `test.skip`, `test.fixme`, `ALLOW_SKIPS`, lowered `MIN_JOURNEYS`, added retries, longer polls used as a fix, or removal of a journey from `e2e/fixtures/staging-journeys.expected.json`. Do not edit `scripts/ci/assert-journeys-ran.mjs`. Do not turn `AIVO_AUTH_ENTRY_V2` off. Do not bypass, stub or shortcut the red-team review or the MFA requirement in product code, for tests or otherwise.
5. **Tests never create their own prerequisites.** Fixtures come from the staging fixture controller. A spec refuses to run against an unverified alias; it does not retry a prerequisite into existence.
6. **Never leak an invitation token.** No token in URLs written to logs, assertion messages, attachments or traces. Keep `expectSignInRedirect`-style predicate assertions; do not replace them with `toHaveURL`.
7. **Stay in your file lane.** Your handoff lists the files you own. If a fix needs a file outside it, stop, describe the exact change under "Requests for the lead" in your report, and move on.
8. **Verify before you change.** Every finding cites `file:line` at base `748307f1`. Re-read the code first. If it differs, follow the code and say so in your report.
9. **No new dependencies.** No schema migration unless your handoff says so.
10. **Commits.** Conventional Commits, enforced by commitlint: `type(scope): subject`, lower-case subject, header under 100 characters. One commit per work item. No AI model name or identifier in commits, code or docs.

## One integration branch

All three agents commit to the same branch, `integration/staging-1282-journey-evidence`. The lead created it and pulls from it. There are no per-agent branches on the remote.

- Start: `git fetch origin integration/staging-1282-journey-evidence` then `git switch -c integration/staging-1282-journey-evidence --track origin/integration/staging-1282-journey-evidence`. Its first commits are this folder on top of `748307f162f68069353a4a5943b84b329292953b`.
- Push small and often: `git push origin integration/staging-1282-journey-evidence`. Never `--force`, never `--force-with-lease`, never rewrite or squash commits that are already on the remote, yours or anyone's.
- If a push is rejected because another agent pushed first: `git pull --rebase origin integration/staging-1282-journey-evidence` (this replays only your unpushed commits), re-run your verification, push again. If the rebase conflicts in a file outside your lane, abort it, and report under "Requests for the lead"; do not resolve another lane's file.
- Never revert, amend or "fix up" another agent's or the lead's commit, even if it breaks your tests. Report it.
- The lead also pushes its own items to this branch (see `LEAD-INTEGRATION.md`, section 1). Pull before each work item.
- End every commit message body with a trailer naming your lane: `Lane: codex`, `Lane: devin` or `Lane: antigravity`. The lead uses it to check that each commit stays in its lane.

## Environment setup (repo root)

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm turbo build --filter="./packages/*"
```

`docs/ci/run-ci-locally.md` lists the local equivalent of each CI job. Record the baseline result of every command in your handoff's verification list on the untouched base before you change anything. A failure that also happens on the base is not yours to fix; prove it and list it.

## Tests you must add

Every item you close needs a hermetic test that fails on the base and passes with your commits. State in your report how you confirmed it fails on the base. A staging spec change alone is not proof, because nobody can run it before merge.

## Your report

Commit `docs/agent-handoff/staging-journey-evidence-1282/report-<agent>.md` on the integration branch and push. Sections:

1. The SHA you started from and the SHA of your last commit on the integration branch.
2. Per work item: status (closed, partial, not done), what changed (one line per file), the test that proves it, what you could not verify.
3. Commands run, with exact pass and fail counts, baseline and final.
4. Requests for the lead (cross-lane edits, decisions).
5. Predicted staging behaviour: for each journey in your lane, what the next `journey-evidence` run should show and what would show instead if your diagnosis is wrong.
6. New gaps you found and did not fix.

Then stop. Tell the person who started you the SHA of your last commit. Do not open a pull request, do not offer one, and do not start any workflow.
