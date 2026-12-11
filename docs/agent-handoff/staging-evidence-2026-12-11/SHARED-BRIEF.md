# Shared brief for collaborators (Antigravity, Devin)

Read this file in full before your own handoff. Claude Code is the lead agent. The evidence is in `docs/redteam-staging-journey-evidence-2026-12-11.md`; the split is in `README.md` in this folder.

## Git: what you may and may not do

Claude Code runs every git action except the ones listed as allowed here.

**Allowed, and only on `integration/staging-evidence-2026-12-11`:**

```bash
git fetch origin integration/staging-evidence-2026-12-11
```

```bash
git switch -c integration/staging-evidence-2026-12-11 --track origin/integration/staging-evidence-2026-12-11
```

`git add`, `git commit`, and then to deliver:

```bash
git pull --rebase origin integration/staging-evidence-2026-12-11
```

```bash
git push origin HEAD:integration/staging-evidence-2026-12-11
```

**Not allowed:**

1. Pushing to any other ref: not `main`, not `claude/busy-goldberg-upcblj`, not a branch of your own. No force-push, no tags.
2. Merge commits, cherry-picks of the other lane's commits, or rewriting a commit that is already pushed (no amend, no interactive rebase). Fix with a new commit.
3. Pull requests or drafts of any kind. If your tool offers to open one when you finish, decline.
4. Resolving a rebase conflict. If `git pull --rebase` stops on a conflict, run `git rebase --abort`, do not push, and write the conflict under "Requests for the lead" in your report. A conflict means someone left their lane; the lead sorts it out.

## Hard rules

1. **Stay in your file lane.** Your handoff lists the files you own. If a fix needs a file outside it, stop, describe the exact change under "Requests for the lead" in your report, and move on.
2. **No GitHub Actions and no `.github/` edits.** Do not dispatch, re-run or cancel any workflow.
3. **No staging.** Do not run anything against `staging.aivolearning.com`, do not call fixture routes there, and do not ask for credentials.
4. **Never weaken a gate.** No `test.skip`, `test.fixme`, added retries, longer timeouts used as a fix, lowered `MIN_JOURNEYS`, lowered `LESSON_SERVABLE_FLOOR`, or removal of a journey from `e2e/fixtures/staging-journeys.expected.json`. Do not bypass or stub the served-lesson gate, the identity review rule, or the Focus entitlement in product code.
5. **Verify before you change.** Every finding cites `file:line` at the base commit. Re-read the code first. If it differs, follow the code and say so in your report.
6. **No new dependencies and no schema migrations.** If you need either, stop and ask the lead through your report.
7. **Shared generated files belong to the lead.** Do not regenerate `docs/i18n/platform-i18n-matrix.json`, `pnpm-lock.yaml`, or journey inventories. If you add English message keys, run `pnpm --filter @aivo/web i18n:check`; if other locales need machine translation that you cannot run, list the keys under "Requests for the lead".
8. **Commits.** Conventional Commits (commitlint enforces it): `type(scope): subject`, lower-case subject, header under 100 characters. One commit per work item where practical. End every commit body with `Lane: antigravity` or `Lane: devin`. No AI model name or identifier in commits, code, comments or docs.
9. **Truth in copy.** No copy, test title or comment may claim more than the code does. `pnpm audit:focus-truth` must stay green.

## Environment (repo root)

```bash
corepack enable
```

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm turbo build --filter="./packages/*"
```

`docs/ci/run-ci-locally.md` lists the local equivalent of each CI job. The full typecheck of `@aivo/web` needs `NODE_OPTIONS=--max-old-space-size=6144`; the e2e typecheck needs `4096` and runs as `pnpm --dir e2e typecheck`, not with `--filter`.

Record the result of every command in your handoff's verification list on the untouched base before changing anything. A failure that also happens on the base is not yours to fix; prove it and list it.

## Tests

Every item you close needs a hermetic test that fails on the base and passes with your commits. Say in your report how you confirmed it fails on the base. Do not commit a failing test.

## Delivery and report

Push after each closed item so the lead can integrate early. After each push, give the owner the full SHA you pushed.

Your last commit adds `docs/agent-handoff/staging-evidence-2026-12-11/report-<antigravity|devin>.md` with:

1. The SHA you started from and the SHA of your last commit.
2. Per work item: status (closed, partial, not done), what changed (one line per file), the test that proves it, and what you could not verify.
3. Commands run, with exact pass and fail counts, baseline and final.
4. Requests for the lead: edits outside your lane, decisions, conflicts.
5. Predicted staging behaviour: what the next `journey-evidence` run should show for your journeys, and what would show instead if your diagnosis is wrong.
6. New gaps you found and did not fix.

Then push and stop.
