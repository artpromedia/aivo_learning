# Shared brief: Aivo Focus fixes (Antigravity, Devin)

Read this file in full before your own handoff file. Claude Code is the lead agent. It is the only agent that runs CI, starts GitHub Actions, opens the pull request, merges and watches the staging run. You own code changes pushed to your own lane branch, and a written report. The findings and evidence are in `README.md` in this folder.

## Hard rules

1. **Push only to your lane branch.** `focus/antigravity` or `focus/devin` on `origin`, and no other ref: never `main`, never `claude/trusting-ramanujan-euqnvk`. No force-push, no pull request, no draft, no fork. If your tool offers to open a pull request when you finish, decline. A push to a lane branch starts no workflow; keep it that way.
2. **No GitHub Actions.** Do not dispatch, re-run, cancel or edit-to-trigger any workflow. Do not edit anything under `.github/` (the lead owns it).
3. **No staging.** Do not run Playwright against `staging.aivolearning.com`, do not call the fixture routes, and do not ask for credentials.
4. **Never weaken a gate.** No `test.skip`, `test.fixme`, added retries, longer waits used as a fix, lowered `MIN_JOURNEYS`, or removal of a journey from `e2e/fixtures/staging-journeys.expected.json`. Do not edit `scripts/ci/assert-journeys-ran.mjs`. Do not bypass, stub or shortcut the served-lesson gate, the red-team review or the Focus entitlement in product code, for tests or otherwise.
5. **Tests never create their own prerequisites on staging.** Fixtures come from the staging fixture controller. A hermetic test may seed its own local database.
6. **Tell the truth about protection.** No copy, test title or comment may say the browser keeps a child in a lesson. It guards the lesson's Exit and reports. `pnpm audit:focus-truth` must stay green.
7. **Stay in your file lane.** Your handoff lists the files you own. If a fix needs a file outside it, stop, describe the exact change under "Requests for the lead" in your report, and move on.
8. **Verify before you change.** Every finding cites `file:line` at `main` `05f14d466326d62e0383aab9560ea9437d6628f5`. Re-read the code first. If it differs, follow the code and say so in your report.
9. **No new dependencies.** No schema migration unless your handoff says so.
10. **Commits.** Conventional Commits, enforced by commitlint: `type(scope): subject`, lower-case subject, header under 100 characters. One commit per work item. End each commit body with `Lane: antigravity` or `Lane: devin`. No AI model name or identifier in commits, code or docs.

## Base and delivery

- Base: the lead branch `claude/trusting-ramanujan-euqnvk` at the commit `lead-status.md` names under "Base for the lanes" (`main` at `05f14d46` plus the lead's first commits). Call it `<base>`: `git fetch origin claude/trusting-ramanujan-euqnvk && git switch -c focus/<lane> <base>`.
- Deliver when a work item is closed and its checks pass, not only at the end, so the lead can integrate early:

  ```bash
  git push -u origin HEAD:focus/<lane>
  ```

  Then report the branch name, the full SHA of the pushed head, the commits added since your last push and the checks you ran. The lead fetches the branch and integrates it.
- Do not rebase or amend a commit that is already pushed. Add a new commit.
- If the lead names a new base or a commit from the other lane, merge or cherry-pick it onto your branch and continue.

## Where the lanes meet

Decision D2 changes how a superseded strict session is recorded. Antigravity changes the server (`A-4`); Devin changes the two tests that assert it (`D-4`). The agreed contract is fixed here so neither waits for the other:

- A new browser Focus start in the same tab context settles the open session with `state: "settled"`, `outcome: "superseded"`, `releaseReason: "session_end"`.
- `outcome: "released"` is written only by an adult release, by the learner's own exit in save-and-exit mode, or by completion paths that write it today.
- If `outcome` is a closed union or a database enum, Antigravity extends it and says so in the report. If that needs a migration, stop and report it to the lead before writing one.

## Environment setup (repo root)

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm turbo build --filter="./packages/*"
```

`docs/ci/run-ci-locally.md` lists the local equivalent of each CI job. The full typechecks of `@aivo/web` and `e2e` need `NODE_OPTIONS=--max-old-space-size=6144` and `4096`. Use `pnpm --dir e2e typecheck`, not a `--filter`. Record the baseline result of every command in your handoff's verification list on the untouched base before you change anything. A failure that also happens on the base is not yours to fix; prove it and list it.

## Tests you must add

Every item you close needs a hermetic test that fails on the base and passes with your commits. State in your report how you confirmed it fails on the base.

## Your report

Commit `docs/agent-handoff/aivo-focus-2026-12-10/report-<lane>.md` as your last commit, so it travels with the branch. Sections:

1. The SHA you started from and the SHA of your last commit.
2. Per work item: status (closed, partial, not done), what changed (one line per file), the test that proves it, what you could not verify.
3. Commands run, with exact pass and fail counts, baseline and final.
4. Requests for the lead (cross-lane edits, decisions).
5. Predicted staging behaviour: what the next `journey-evidence` run should show for the Focus journeys, and what would show instead if your diagnosis is wrong.
6. New gaps you found and did not fix.

Then push and stop.
