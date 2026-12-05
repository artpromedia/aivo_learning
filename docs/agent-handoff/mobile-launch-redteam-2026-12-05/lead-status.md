# Lead status: mobile launch red-team fixes

Updated 2026-12-05 by the lead (Claude Code). The plan is `LEAD-INTEGRATION.md`. This file records where it stands.

## Branches

| Role | Branch | State |
|---|---|---|
| Agent base | `ccr-20a508a2-wsuxzw` at `620cde95` | Unchanged. Both agents branch from here, as their prompts say. |
| Lead integration | `claude/charming-pasteur-fm2wzq` | Fast-forwarded to `620cde95`, plus the lead commits below. This session can push only to this branch, so it replaces `ccr-20a508a2-wsuxzw` as the merge target and as the source of the eventual pull request. `620cde95` is an ancestor of it, so the agents' work merges without a rebase. |
| Devin | `devin/mobile-launch-rt-learner-loop` | Not on the remote yet. |
| Antigravity | `antigravity/mobile-launch-rt-store-design` | Not on the remote yet. |

## Lead items

| ID | State | Where |
|---|---|---|
| RT-45 | Done and checked against real exports. Still needs one production-like OTA to an internal channel (section 5 of the plan) | `scripts/ci/ota-profile-env.mjs`, its node test, `mobile.yml` (validate and publish-update), `apps/mobile/DEPLOYMENT.md` |
| RT-25 | Report done; the fix waits for D8 and a store build | `lead-rt25-android-manifest.md` |
| RT-64, RT-63 | Rules and ratchet done. Burn-down after both merges | `apps/mobile/scripts/audit-hardcoded-copy.mjs`, `audit-hardcoded-copy.baseline.json` |
| RT-35 | After both merges | |
| RT-32 | After the Antigravity merge (`accentInk` in `Calm.tsx`, `Quizzes.tsx`) | |
| RT-24 | After the Antigravity merge (`TeacherSyllabus.tsx` to `openExternal`) | |
| RT-44 | Review of Devin's flows and tests after the Devin merge | |
| RT-43 | Needs a human and a production-like build | |

### RT-45 in brief

`eas update` ignores the `env` block of an `eas.json` build profile. The publish step now writes the `production` profile's `EXPO_PUBLIC_*` values to `$GITHUB_ENV` before anything bundles. It then exports once and checks that export. The check fails if the environment differs from the profile, or if any platform bundle lacks the profile's Clerk publishable key. Only after that does `eas update` run, and the bundle it publishes gets the same check. The validate job exports with the same values, so CI checks the payload an OTA would ship. The publish step no longer reads the `EXPO_PUBLIC_API_URL` repo variable, because `eas.json` is the single source for both store builds and OTAs.

This takes the `eas.json` route rather than `eas update --environment production`, so it does not depend on D7. If an EAS environment on expo.dev is adopted later, the check still applies.

Checked locally with `expo export --platform all` (Expo SDK 54):

- An export without the profile's values (what the workflow did before) fails the check: 7 env mismatches, and no Clerk key in the iOS or Android bundle.
- An export with the values, but after a warm Metro cache from the first run, also fails: no Clerk key in either bundle. babel-preset-expo inlines `EXPO_PUBLIC_*` values when it transforms each module, and the transform cache does not key on them. Every export in the workflow now clears the cache (`expo export --clear`, `eas update --clear-cache`).
- An export with the values and a cleared cache passes.

Two more things came out of reading eas-cli 28.1.1. First, `eas update` refuses a dirty working tree in non-interactive mode, so the pre-publish export goes to `$RUNNER_TEMP`, not into the repo. Second, from Expo SDK 55, `eas update` requires `--environment`. Moving to SDK 55 therefore forces decision D7, and the check should then run against that environment.

### RT-63 and RT-64 in brief

`audit:copy` now also checks three things: object-literal copy fields in `.ts` and `.tsx` files, copy props set from an expression, and catalog values under `mobile.*` that name the design mocks' personas. The 133 findings that existed on this branch are baselined. A new finding fails the build, and so does a baseline entry that has been fixed, so the list can only shrink. Of the 58 demo-name keys, one is live: `mobile.learner.complete.title` ("Great work, Jordan!", RT-01, Devin's lane). The other 57 are unreferenced, in `mobile.pages.*`, `mobile.invite.*`, `mobile.avatarName.*` and `mobile.learner.home.greeting`. I will delete them from all 10 catalogs after both merges, so the catalog merge only has to handle the agents' changes.

## Decisions needed from a human

The plan asks for these before the merge. Neither agent is blocked by them.

| ID | Question | What the lead does with the answer |
|---|---|---|
| D1 | Which configuration ships: account entry v2, activation v2, unified studio, and the per-tenant learner stage v1 flag? | Sets which flag states the device checks cover. RT-01 must be fixed either way. |
| D2 | Apple Kids Category and Google Designed for Families: yes or no? | Yes makes RT-21 a P0 and needs Antigravity's parental gate on every link out and every purchase. It also makes `SYSTEM_ALERT_WINDOW` (RT-25) a review risk. |
| D3 | Keep Special Needs in the learner drawer as practice only, or remove it for launch? | Picks between Devin's client fix and removing the destination. |
| D7 | Has any production OTA already been published from `mobile.yml`? Is there an EAS environment on expo.dev? | If an OTA was published, installed apps may already be running without Clerk. That needs a corrective OTA from the fixed workflow as soon as the release operator can dispatch it. |
| D8 | Does the Lesson Lock device-admin receiver belong in the Play build? (Now informed by `lead-rt25-android-manifest.md`.) | Decides the manifest-trim change, which needs a store build. |

## Next steps

1. Start Devin with `devin-prompt.md` and Antigravity with `antigravity-prompt.md` (from the bundle the lead received). The lead cannot start either agent from this session.
2. When each branch appears, run intake (plan section 2): read the report, check that no pull request or workflow run exists, check lane discipline, and confirm that each claimed test fails on `620cde95`.
3. Merge Devin, then Antigravity, using the key-wise catalog merge. Then do RT-35, RT-32, RT-24, the RT-63 deletions and the baseline burn-down.
4. Run the section 4 gates and decide on the pull request (section 6).
