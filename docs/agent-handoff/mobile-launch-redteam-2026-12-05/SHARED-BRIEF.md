# Shared brief: mobile launch red-team fixes (Devin and Antigravity)

Read this file in full before your own handoff file. It holds the rules both implementation agents follow. Claude Code is the lead agent. It owns integration, the CI run and any pull request. You own code changes on your own branch and a written report.

## Hard rules

1. **No pull requests.** Do not run `gh pr create`, do not open a PR in the GitHub UI, do not call the pulls API. Claude Code opens the PR if one is needed.
2. **No CI.** Do not run `gh workflow run`, do not dispatch any workflow, do not re-run jobs, do not push to `main`, `release/*` or the lead branch `ccr-20a508a2-wsuxzw`. Pushing to your own branch prefix (`devin/**` or `antigravity/**`) is allowed and starts no workflow: every workflow in `.github/workflows` triggers only on `main`, `release/*`, pull requests to `main`, schedules or manual dispatch (checked on 2026-12-05; `ci.yml` says so in its `on:` comment).
3. **No releases.** Do not run `eas build`, `eas update`, `eas submit`, `expo publish` or anything that ships an over-the-air update. Publishing an OTA update is a manual dispatch of `mobile.yml` with `publish_ota=true`; never dispatch it. Pushing to `main` runs CI and can feed that release path, which is one more reason never to touch `main`.
4. **No shared-environment writes.** Do not run Maestro flows against staging, do not lease staging fixtures, do not call staging write APIs. `maestro check-syntax <flow>` and local unit tests are fine. If you have your own emulator or simulator with a local backend, device runs are welcome; say exactly what you ran.
5. **Stay in your file lane.** Each handoff file lists the files you own. If a fix needs a file owned by the other agent, stop, describe the exact change in your report under "Requests for the lead", and move on. The lead resolves cross-lane edits.
6. **Verify before you change.** Every finding cites `file:line` from base `fbbe8401`. Re-read the code first. If it differs from the finding, follow the code, do the safe equivalent, and say so in your report.
7. **No new dependencies** unless your handoff says otherwise. No native module changes: this release uses `runtimeVersion.policy: fingerprint`, and a native change forces a store build instead of an OTA.
8. **Copy goes through the catalog.** The app reads `apps/web/messages/<locale>.json` (10 locales: ar, de, en, es, fr, hi, ja, ko, pt, zh) plus `apps/mobile/src/messages/*`. Add every new learner or adult string to `en.json` and to all nine other locale files in the same commit. Mark non-English strings as unreviewed machine translation in your report. Never hard-code English in a component.
9. **Children are the users.** Learner-facing copy must be short, concrete, and free of error codes, HTTP words and adult jargon. Every new control needs `accessibilityRole`, an `accessibilityLabel` when it has no visible text, a hit target of at least `TARGET.min` from `src/theme.ts`, and a `ScanTarget` wrapper where neighbouring controls already use one (switch access).
10. **Commits.** Conventional Commits, enforced by commitlint: `type(scope): subject`, lower-case subject, header under 100 characters, e.g. `fix(mobile): clear the pin pad after a refused pin`. One commit per finding is preferred. Do not include any AI model name or model identifier in commits, code or docs.

## Base and branches

- Base: the lead branch `ccr-20a508a2-wsuxzw` at the commit that adds this folder (its parent is `fbbe8401`, the merge of PR #550). Fetch it with `git fetch origin ccr-20a508a2-wsuxzw` and branch from `FETCH_HEAD`.
- Your branch: the name given in your handoff file. Push only there.
- Before your final push, `git fetch origin ccr-20a508a2-wsuxzw` and merge it into your branch if it moved. Resolve conflicts in your own lane only.

## Environment setup (repo root unless stated)

```bash
corepack enable                                  # pnpm 10.x per package.json "packageManager"
pnpm install --frozen-lockfile
pnpm turbo build --filter="./packages/*"         # about 2 minutes; required, or typecheck and tests fail on missing dist/ and generated files
cd apps/mobile && npm ci                         # the mobile app is a standalone npm package with its own lockfile
```

Without the `turbo build` step you will see 4 typecheck errors (`@aivo/brand/tier-themes`, `@aivo/admin-contracts/pad-deposit`, `@aivo/skill-graphs`) and 8 failing node tests (focus contract, alias resolution, pending-attempt store). Those are missing build outputs, not defects.

## Verification (the local equivalent of `mobile.yml`, from `docs/ci/run-ci-locally.md`)

```bash
cd apps/mobile
npm run typecheck
npm run lint
npm test                       # node --test, src/__tests__/**/*.test.ts
npm run test:components        # jest, src/__tests__/**/*.test.tsx
npm run audit:copy
npm run audit:design
npm run audit:e2e              # Maestro flow audits and tag lint (static)
npx expo export --platform all --output-dir "$(mktemp -d)"   # bundle check; proves the OTA payload builds
```

Baseline on the lead's machine at base `fbbe8401` after the setup above: see "Baseline" at the end of this file. Report your counts in the same form. A failure that also happens on the untouched base is not yours to fix; prove it with `git stash` and list it.

## Tests you must add

Every finding you close needs a test that fails on the base and passes on your branch:

- Component behaviour: a jest test under `apps/mobile/src/__tests__/components/` or `src/__tests__/screens/` using `@testing-library/react-native` and the helpers already in that folder (`screens/mobile-learner-auth-a/testSupport.tsx` has `renderMobileScreen`).
- Pure logic: a node test under `apps/mobile/src/__tests__/*.test.ts`.
- Journey: when the handoff asks for a Maestro flow, add or extend a YAML file under `apps/mobile/.maestro/flows/`, give it the tags the neighbouring flows use, and make `npm run audit:e2e` pass. Do not run it against staging.

## Your report

When done, commit a report at `docs/agent-handoff/mobile-launch-redteam-2026-12-05/report-<agent>.md` (`report-devin.md` or `report-antigravity.md`) on your branch, then push. Use these sections:

1. Branch, base SHA, head SHA.
2. Per finding ID: status (closed, partial, not done), what changed (one line per file), the test that proves it, and what you could not verify.
3. Commands run, with exact pass/fail counts.
4. Shared-file hunks quoted verbatim (any change to `apps/web/messages/*.json`, `App.tsx`, `src/AppContext.tsx`, `packages/**`, `.maestro/**`).
5. Requests for the lead (cross-lane edits, decisions).
6. New gaps you found but did not fix.

Then stop. Do not open a PR. Tell the person who started you the branch name and head SHA.

## Baseline

Measured by the lead on 2026-12-05 at base `fbbe8401`, Node 22.23.5, after the setup above:

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test` | 1560 tests, 1560 pass, 0 fail |
| `npm run test:components` | 350 suites, 4214 tests, all pass |
| `npm run lint` | 0 errors, 31 warnings |
| `npm run audit:copy` | pass |
| `npm run audit:design` | pass |
| `npm run audit:e2e` | pass (312 asserted strings matched the English catalog) |

Your branch must end with the same or better numbers: zero new lint errors, no new warnings in files you touched, every pre-existing test still passing.

Note on `audit:copy`: it passes on the base even though several learner-visible English strings are hard-coded outside JSX text nodes (object literals, thrown messages, `accessibilityLabel` values). Do not rely on it to catch your own hard-coded copy.
