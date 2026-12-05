# Lead status: mobile launch red-team fixes

Updated 2026-12-05 by the lead (Claude Code). The plan is `LEAD-INTEGRATION.md`. This file records where it stands.

## Branches

| Role | Branch | State |
|---|---|---|
| Agent base | `ccr-20a508a2-wsuxzw` at `70385d35` | Moved from `620cde95` to record decision D3 (two docs-only commits). Both agents branch from here, as their updated prompts say. |
| Lead integration | `claude/charming-pasteur-fm2wzq` | Contains `70385d35`, the Devin branch, and `ccr-586d77dd-r9ib4p` at `ea67918b` (which contains `main` at `fbbe8401`), all merged rather than rebased, so no pushed history was rewritten. This session can push only to this branch, so it replaces `ccr-20a508a2-wsuxzw` as the merge target and as the source of the eventual pull request. |
| Devin | `devin/mobile-launch-rt-learner-loop` at `88b42b91` | Merged after intake (below). |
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
| RT-44 | Partly done: each claimed test was run against `70385d35` (see the intake). The lead added an AppContext order test for RT-20 and a variable-pad RT-03 test for account entry v2. Review of the copy assertions continues after the Antigravity merge | `push-signout-order-rt20.test.ts`, `pin-pad-retry.test.tsx` |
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

## Devin intake (2026-12-05)

No pull request and no workflow run exist for the branch. Two edits sit outside lane A, both disclosed and both accepted: the `ParentHome.tsx` roster refresh that A5 needs, and one parity allowlist entry (`LearnerDetail:api.getSpecialNeeds`). Every proof test fails on `70385d35` except `push-signout-rt20.test.tsx`, where `push.ts` already behaved correctly on base; the lead added `push-signout-order-rt20.test.ts`, which fails on base. Devin followed the A7 addendum and reads check-ins through the web Special Needs route.

| State | Items |
|---|---|
| Closed | A1 (RT-01), A2 (RT-03), A3, A4 (RT-10, RT-30), A6, A9, A10, A12, A13, A14, A15 |
| Partial | A5 (no refresh after deletion, no Maestro flow), A7 (no Maestro flow; SLP feedback and Focus text still arrive as server English), A16 |
| Not done | **A8 RT-05 (P0)**: reopening a project shows a blank editor and saving overwrites the work. A11 RT-13 (P1): leaving a quiz loses every answer. A17 RT-54 and RT-55 |

RT-05 is a P0, so the pull request cannot open until it is fixed. A8, A11 and A17 need a new owner: a second Devin pass, or the lead after the Antigravity merge, because `Quizzes.tsx` and `Calm.tsx` are also in Antigravity's RT-32 area.

Gaps Devin reported but did not fix: `mobile-learner-auth-b/index.tsx:78` still uses `width >= 820` (RT-34 now uses `Math.min(w, h) >= 768`); the 401 handler also fires on step-up 401s; `Quizzes.tsx` has English accessibility labels; `GuardianPinReset` loops on an unstable `t`; `Complete.tsx` always shows a hints line. Push de-registration can delay sign-out by up to 2.5 seconds. New Maestro flows need an e2e planner mapping (journey group, duration, account language), or 30+ npm test contracts fail.

## Decisions needed from a human

All five are now answered. D1, D2 and D8 were answered on 2026-12-05 and are implemented on this branch.

| ID | Question | What the lead does with the answer |
|---|---|---|
| D1 | **Decided 2026-12-05:** account entry v2 ON, activation v2 ON, unified learning studio OFF, learner stage v1 OFF by default (per tenant later). RT-01, RT-03 and RT-10 must hold in both flag states. | Done on this branch; see "D1 in brief". Needs a new store binary, shipped with D8. |
| D2 | **Decided 2026-12-05:** Apple: do not opt into the Kids Category. Google: declare a target audience that includes under-13 (mixed audience, Families policy). | Recorded in `docs/release/store-submission-checklist.md` §3 and `21-store-review-package.md` §3.1. RT-21 stays P1; the grown-up check on learner Help and "Open on web" still ships (Antigravity B4). |
| D3 | **Decided 2026-12-05:** keep Special Needs in the learner menu and fix all four tabs to launch quality, per RT-04 and Devin item A7. | Recorded in `README.md` and `handoff-devin.md` at `70385d35`. The device checks now include each Special Needs tab. |
| D7 | **Answered 2026-12-05:** treat it as if no production OTA has been published from `mobile.yml`. Whether an EAS environment exists on expo.dev is still open, but the RT-45 fix does not depend on it: OTA values come from `eas.json`. | No corrective OTA is needed. The first production OTA must come from the fixed workflow, after one production-like OTA to an internal channel confirms that sign-in still offers Clerk (plan section 5). If the project moves to Expo SDK 55, `eas update` will require `--environment`, and that open half of D7 must be settled first. |
| D8 | **Decided 2026-12-05:** no. Lesson Lock leaves the Play build and stays in the AIVO Pad build. | Done on this branch; see `lead-rt25-android-manifest.md`, "Decision D8". The merged manifest is checked by the first E2E run after merge. Ships in the same binary as D1. |

### D1 in brief

- `eas.json` `production` (and `production-focus-future`) now set `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`, `EXPO_PUBLIC_ACTIVATION_V2=true` and `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO=false`. The RT-45 guard picks these up, so an OTA bundles the same values.
- `AIVO_AUTH_ENTRY_V2=true` in all three server maps: `aivo-web-flags`, the enterprise map that identity-svc reads, and platform-admin. `check-flag-parity.mjs` keeps them equal.
- Clerk SMS conflict, resolved in favour of the v2 release doc. Step 2 of `docs/auth/account-entry-v2-release.md` turns off Clerk phone sign-up, phone sign-in and phone-based reset for the v2 cohort, and v2 now ships to everyone. `CLERK_SMS_ENABLED` is now `"false"` in the web production overlay and the identity chart's `values-production.yaml`, and `EXPO_PUBLIC_CLERK_SMS_ENABLED` is `"false"` in the production profile, in lockstep. MFA by SMS is a separate Clerk factor and is not changed. Phone-dependent adults must be resolved first (release doc step 3, report-only migration run).
- `app.config.js` records both launch flags in `extra`. The fingerprint runtime version hashes `extra` but not environment variables, so without this an OTA exported with v2 on would match today's binaries, which lack the v2 native assets (release doc step 5). Checked: the Android fingerprint differs between the two flag states. `launch-flags-fingerprint.test.ts` pins this.
- RT-01 and RT-10 do not branch on either flag. RT-03 did: with v2 on, `PinGate` uses the variable pad, so the lead added a variable-mode retry test.
- Not set: `EXPO_PUBLIC_CLERK_PASSKEY_DOMAIN`. Without it, native passkeys stay off and no associated domain is added. Passkeys need the verified domain and a staging receipt first (release doc, "Release evidence").

Human actions before the D1 deploy, in the release doc's order: apply migrations and deploy with v2 off; configure the production Clerk instance (phone sign-in, sign-up and reset off; redirect URLs; app links); verify the workforce IdP and a staff operator; run the migration CLI in report-only mode and resolve held accounts; set the same `EXPO_PUBLIC_*` values in the EAS production environment on expo.dev if one is used; then build new iOS and Android binaries (with D8).

## Next steps

1. Reassign Devin's A8 (RT-05, P0), A11 (RT-13) and A17 (RT-54, RT-55).
2. When `antigravity/mobile-launch-rt-store-design` appears, run intake, then merge it with the key-wise catalog merge. Then do RT-35, RT-32, RT-24, the RT-04 therapist Feelings view, the RT-63 deletions and the baseline burn-down.
3. Run the section 4 gates and open the pull request only when every P0 is closed, with D1, D2 and D7 recorded in its description.
4. After merge, confirm the D8 merged-manifest step passed in the first `mobile-e2e.yml` run, and run `check-play-manifest.mjs` on the production AAB before submission.
