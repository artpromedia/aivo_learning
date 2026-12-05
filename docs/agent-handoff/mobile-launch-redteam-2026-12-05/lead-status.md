# Lead status: mobile launch red-team fixes

Updated 2026-12-05 by the lead (Claude Code). The plan is `LEAD-INTEGRATION.md`. This file records where it stands.

## Branches

| Role | Branch | State |
|---|---|---|
| Agent base | `ccr-20a508a2-wsuxzw` at `70385d35` | Moved from `620cde95` to record decision D3 (two docs-only commits). Both agents branch from here, as their updated prompts say. |
| Lead integration | `claude/charming-pasteur-fm2wzq` | Contains `70385d35` (merged), plus the lead commits below. This session can push only to this branch, so it replaces `ccr-20a508a2-wsuxzw` as the merge target and as the source of the eventual pull request. The agents' base is an ancestor of it, so their work merges without a rebase. |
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
| RT-04 (therapist view) | After the Devin merge: show the learner's recent Feelings check-ins in the therapist's learner view, read through the web Special Needs route (see the addendum below), care-team scope only | therapist screens |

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

### RT-04 and A7: adults cannot read Feelings check-ins through engagement-svc

A7 tells Devin to show check-ins on the parent's `LearnerDetail` through engagement-svc `GET /api/engagement/sel/checkins/:learnerId`. That route reads a different table from the one the Feelings tab writes. The web app's Special Needs service writes `sel_checkins` in the web app's own database (`apps/web/src/server/db/migrations/0007_learn_interventions.sql`, `DATABASE_URL` from the `aivo-web-env` secret). engagement-svc reads the `sel_checkins` table created by `packages/db/drizzle/0002_goofy_malice.sql` in the platform database. The two definitions differ (text versus uuid ids, `tenant_id` only on the web side), and both migrations run a plain `CREATE TABLE`, so they cannot share a database. The parent would never see what the child tapped. `lead-addendum-devin-a7.md` redirects the read to the web Special Needs route, which is in Devin's lane, and asks Devin to report the two stores as a gap.

## Decisions needed from a human

The plan asks for these before the merge. Neither agent is blocked by them. D3 is decided; D7 is answered for launch.

| ID | Question | What the lead does with the answer |
|---|---|---|
| D1 | Which configuration ships: account entry v2, activation v2, unified studio, and the per-tenant learner stage v1 flag? | Sets which flag states the device checks cover. RT-01 must be fixed either way. |
| D2 | Apple Kids Category and Google Designed for Families: yes or no? | Yes makes RT-21 a P0 and needs Antigravity's parental gate on every link out and every purchase. It also makes `SYSTEM_ALERT_WINDOW` (RT-25) a review risk. |
| D3 | **Decided 2026-12-05:** keep Special Needs in the learner menu and fix all four tabs to launch quality, per RT-04 and Devin item A7. | Recorded in `README.md` and `handoff-devin.md` at `70385d35`. The device checks now include each Special Needs tab. |
| D7 | **Answered 2026-12-05:** treat it as if no production OTA has been published from `mobile.yml`. Whether an EAS environment exists on expo.dev is still open, but the RT-45 fix does not depend on it: OTA values come from `eas.json`. | No corrective OTA is needed. The first production OTA must come from the fixed workflow, after one production-like OTA to an internal channel confirms that sign-in still offers Clerk (plan section 5). If the project moves to Expo SDK 55, `eas update` will require `--environment`, and that open half of D7 must be settled first. |
| D8 | Does the Lesson Lock device-admin receiver belong in the Play build? (Now informed by `lead-rt25-android-manifest.md`.) | Decides the manifest-trim change, which needs a store build. |

## Next steps

1. Start Devin with the updated `devin-prompt.md` **plus `lead-addendum-devin-a7.md`**, and Antigravity with the updated `antigravity-prompt.md`. Both prompts now name base `70385d35`. The lead cannot start either agent from this session.
2. When each branch appears, run intake (plan section 2): read the report, check that no pull request or workflow run exists, check lane discipline, and confirm that each claimed test fails on `70385d35`.
3. Merge Devin, then Antigravity, using the key-wise catalog merge. Then do RT-35, RT-32, RT-24, the RT-63 deletions and the baseline burn-down.
4. Run the section 4 gates and decide on the pull request (section 6).
