# Lead status: mobile launch red-team fixes

Updated 2026-12-05 by the lead (Claude Code). The plan is `LEAD-INTEGRATION.md`. This file records where it stands.

## Branches

| Role | Branch | State |
|---|---|---|
| Agent base | `ccr-20a508a2-wsuxzw` at `70385d35` | Moved from `620cde95` to record decision D3 (two docs-only commits). Both agents branch from here, as their updated prompts say. |
| Lead integration | `claude/charming-pasteur-fm2wzq` | Contains `70385d35`, both agent branches, and `ccr-586d77dd-r9ib4p` at `ea67918b` (which contains `main` at `fbbe8401`), all merged rather than rebased, so no pushed history was rewritten. This session can push only to this branch, so it replaces `ccr-20a508a2-wsuxzw` as the merge target and as the source of the eventual pull request. |
| Devin | `devin/mobile-launch-rt-learner-loop` at `480768fa` | Both passes merged after intake (below). |
| Antigravity | `antigravity/mobile-launch-rt-store-design` at `1a0d98ae` | Merged after intake (below). |

## Lead items

| ID | State | Where |
|---|---|---|
| RT-45 | Done and checked against real exports. Still needs one production-like OTA to an internal channel (section 5 of the plan) | `scripts/ci/ota-profile-env.mjs`, its node test, `mobile.yml` (validate and publish-update), `apps/mobile/DEPLOYMENT.md` |
| RT-25 | Report done; the fix waits for D8 and a store build | `lead-rt25-android-manifest.md` |
| RT-64, RT-63 | Done. The 58 dead demo-persona keys are deleted from all 10 catalogs and the baseline is down from 122 to 64 entries | `apps/mobile/scripts/audit-hardcoded-copy.mjs`, `audit-hardcoded-copy.baseline.json` |
| RT-35 | Done. Control arrows render through `DirArrow` / `useArrow` and mirror in RTL; an ESLint rule rejects literal arrows in control JSX (lesson-content renderers are exempt as notation) | `src/components/DirArrow.tsx`, `eslint.config.mjs`, `rtl-arrows-rt35.test.ts` |
| RT-31, RT-32 | Done. `Calm`, `Quizzes` and `LearnerHeader` use `accentInk` and `minTarget(a11y)`; the stage controls Antigravity flagged are 44 pt and the hit-target audit now covers all of `components/stage/` | `audit-design-tokens.mjs` |
| RT-24 | Done. `TeacherSyllabus` opens the handoff through `openExternal({ requireCustomTabs: true })`, which fails closed without a Custom Tabs browser | `src/lib/openExternal.ts` |
| RT-50 | Done. `therapist-journey.yaml` arms the file-note button before filing | `e2e-flow-contracts.test.ts` |
| RT-44 | Done. Each claimed test was run against `70385d35` (both intakes). The release-critical checks now assert what the learner reads: `Complete.recap.test.tsx` and `learner-lesson-complete.yaml` assert the learner's own name and that "Jordan" is absent, and the RT-03 tests assert that the pad takes a second entry after a refusal and that the delete key shows a backspace glyph. The lead added an AppContext order test for RT-20 and a variable-pad RT-03 test for account entry v2 | `push-signout-order-rt20.test.ts`, `pin-pad-retry.test.tsx` |
| RT-43 | Needs a human and a production-like build | |
| RT-04 (therapist view) | Done. `LearnerDetail` shows recent Feelings check-ins to the learner's therapist; the web route admits a therapist only for a learner with an IEP service line they provide | `LearnerDetail.test.tsx`, `special-needs/service.test.ts` |
| New Maestro flows | Written, not run: `learner-quiz-take-submit` (RT-13) and `learner-special-needs-feelings` (RT-04), tagged `unscheduled`, mapped to `learner-work` with composed timing bounds | `.maestro/README.md` |

### RT-45 in brief

`eas update` ignores the `env` block of an `eas.json` build profile. The publish step now writes the `production` profile's `EXPO_PUBLIC_*` values to `$GITHUB_ENV` before anything bundles. It then exports once and checks that export. The check fails if the environment differs from the profile, or if any platform bundle lacks the profile's Clerk publishable key. Only after that does `eas update` run, and the bundle it publishes gets the same check. The validate job exports with the same values, so CI checks the payload an OTA would ship. The publish step no longer reads the `EXPO_PUBLIC_API_URL` repo variable, because `eas.json` is the single source for both store builds and OTAs.

This takes the `eas.json` route rather than `eas update --environment production`, so it does not depend on D7. If an EAS environment on expo.dev is adopted later, the check still applies.

Checked locally with `expo export --platform all` (Expo SDK 54):

- An export without the profile's values (what the workflow did before) fails the check: 7 env mismatches, and no Clerk key in the iOS or Android bundle.
- An export with the values, but after a warm Metro cache from the first run, also fails: no Clerk key in either bundle. babel-preset-expo inlines `EXPO_PUBLIC_*` values when it transforms each module, and the transform cache does not key on them. Every export in the workflow now clears the cache (`expo export --clear`, `eas update --clear-cache`).
- An export with the values and a cleared cache passes.

Two more things came out of reading eas-cli 28.1.1. First, `eas update` refuses a dirty working tree in non-interactive mode, so the pre-publish export goes to `$RUNNER_TEMP`, not into the repo. Second, from Expo SDK 55, `eas update` requires `--environment`. Moving to SDK 55 therefore forces decision D7, and the check should then run against that environment.

### RT-63 and RT-64 in brief

`audit:copy` now also checks three things: object-literal copy fields in `.ts` and `.tsx` files, copy props set from an expression, and catalog values under `mobile.*` that name the design mocks' personas. The 133 findings that existed on this branch are baselined. A new finding fails the build, and so does a baseline entry that has been fixed, so the list can only shrink. Of the 58 demo-name keys, one was live: `mobile.learner.complete.title` ("Great work, Jordan!", RT-01, Devin's lane). Devin's RT-01 fix stopped reading it, so after both merges all 58 were unreferenced, in `mobile.pages.*`, `mobile.invite.*`, `mobile.avatarName.*`, `mobile.learner.home.greeting` and `mobile.learner.complete.title`. They are now deleted from all 10 catalogs.

### RT-04 and A7: adults cannot read Feelings check-ins through engagement-svc

A7 tells Devin to show check-ins on the parent's `LearnerDetail` through engagement-svc `GET /api/engagement/sel/checkins/:learnerId`. That route reads a different table from the one the Feelings tab writes. The web app's Special Needs service writes `sel_checkins` in the web app's own database (`apps/web/src/server/db/migrations/0007_learn_interventions.sql`, `DATABASE_URL` from the `aivo-web-env` secret). engagement-svc reads the `sel_checkins` table created by `packages/db/drizzle/0002_goofy_malice.sql` in the platform database. The two definitions differ (text versus uuid ids, `tenant_id` only on the web side), and both migrations run a plain `CREATE TABLE`, so they cannot share a database. The parent would never see what the child tapped. `lead-addendum-devin-a7.md` redirects the read to the web Special Needs route, which is in Devin's lane, and asks Devin to report the two stores as a gap.

## Devin intake (2026-12-05)

No pull request and no workflow run exist for the branch. Two edits sit outside lane A, both disclosed and both accepted: the `ParentHome.tsx` roster refresh that A5 needs, and one parity allowlist entry (`LearnerDetail:api.getSpecialNeeds`). Every proof test fails on `70385d35` except `push-signout-rt20.test.tsx`, where `push.ts` already behaved correctly on base; the lead added `push-signout-order-rt20.test.ts`, which fails on base. Devin followed the A7 addendum and reads check-ins through the web Special Needs route.

| State | Items |
|---|---|
| Closed | A1 (RT-01), A2 (RT-03), A3, A4 (RT-10, RT-30), A6, A9, A10, A12, A13, A14, A15 |
| Partial | A5 (no refresh after deletion, no Maestro flow), A7 (no Maestro flow; SLP feedback and Focus text still arrive as server English), A16 |
| Closed in the second pass (`480768fa`) | A8 RT-05 (P0): a reopened project keeps its saved text and asks before a stored draft replaces it. A11 RT-13: quiz answers persist per learner and quiz, leaving asks first, submit reviews unanswered questions and sends one idempotency key. A17 RT-54, RT-55 |

The second pass adds 11 tests; each fails on the first-pass head. `submitQuiz` gains an optional idempotency key, and family-svc already enforces the header on that route. Antigravity offered to take A8, A11 and A17; it was not needed.

Gaps Devin reported but did not fix: `mobile-learner-auth-b/index.tsx:78` still uses `width >= 820` (RT-34 now uses `Math.min(w, h) >= 768`); the 401 handler also fires on step-up 401s; `Quizzes.tsx` has English accessibility labels; `GuardianPinReset` loops on an unstable `t`; `Complete.tsx` always shows a hints line. Push de-registration can delay sign-out by up to 2.5 seconds. New Maestro flows need an e2e planner mapping (journey group, duration, account language), or 30+ npm test contracts fail.

## Antigravity intake (2026-12-05)

Branch `antigravity/mobile-launch-rt-store-design` at `1a0d98ae` contains `main`, `ccr-586d77dd-r9ib4p` and `70385d35`. No pull request and no workflow run exist for it. B1 to B13 are reported closed, including the P0s RT-06, RT-07 and RT-08. Seven of its new tests were run against `70385d35`, with the worktree's dependencies linked so setup could not cause a failure: all seven fail there, for the reasons the tests name (`LegalLinks` missing, no `learner-error-fallback`, no `KeyboardAvoidingView`, and so on). Out-of-lane edits, all disclosed and accepted: `EXPO_PUBLIC_ENV` in `eas.json` (RT-46), and tests in `packages/brand` and `packages/nav-registry`. The key-wise catalog merge found no conflicts.

Antigravity's requests to the lead, and what happened to each:

| Request | Outcome |
|---|---|
| RT-50 flow, RT-24, `accentInk` and `minTarget` in `LearnerHeader`, `Calm`, `Quizzes` | Done (lead items above). `TutorStage` needed no change. |
| 42 pt controls in `CodeGridNative` and `InkCanvasNative`; widen the audit to `stage/` | Done. |
| `EXPO_PUBLIC_ENV` in OTAs | Already covered: the RT-45 guard loads every `EXPO_PUBLIC_*` value of the profile. |
| `ScopeGate` error and retry props in `RoleReports`, `ParentSessions`, `ParentNotifications`, `GuardianProgress`, `ParentSuggestions`, `Resources` | Open, P2, no owner yet. |
| Legal URL host | For a human. Both forms resolve to `app.aivolearning.com` in production (`/privacy` and `/legal/privacy` both exist in `apps/web`); the store listing's privacy URL should name one of them. |
| D4, D6, LearnerSurfaces; device checks for RT-24, RT-29, RT-37 | For a human (section 5 device checks). |

The merged strings tripped three i18n gates (strict glossary check, term consistency, i18n audit). The lead replaced the avoided renderings of "learner" and "PIN" with each catalog's own and translated one German string left in English. Every non-English string the agents added is a machine translation and needs a native review.

## P0 status

| ID | State | Proof |
|---|---|---|
| RT-01, RT-02, RT-03, RT-09 | Closed (Devin A1, A5, A2, A3) | Tests fail on `70385d35`. RT-02 keeps one gap: no refresh after a learner is deleted, because the mobile app has no deletion path. |
| RT-04 | Closed (Devin A7, lead therapist view) | No mastery write and no `MASTERY_UPDATED`; the CC-08 ratchet drops its hold for this writer. |
| RT-05 | Closed (Devin A8, second pass) | `learning-experience.test.tsx` |
| RT-06, RT-07, RT-08 | Closed (Antigravity B1 to B3) | Tests fail on `70385d35`. |
| RT-45 | Closed in code | Still needs one production-like OTA to an internal channel (section 5), which only the release operator can run. |

## Section 4 gates (2026-12-05, at the head of this branch)

All pass locally: typecheck; lint (0 errors, 31 warnings, the same 31 as `70385d35`, none new in any file); `npm test` (1582); the component suite (4327); `audit:copy`, `audit:design`, `audit:e2e`; `npx expo export --platform all --clear`; the web vitest paths for `src/lib/api/wire` and `src/server/services/special-needs`; `@aivo/nav-registry` tests; the missing-key check (every `en.json` key is in the other nine catalogs, `_meta` aside); plus mobile parity, the RT-45 OTA env test, every `scripts/ci` and `scripts/__tests__` node test, the release-scope and flag-parity checks, the strict i18n check, the i18n audit, UI term consistency and the mastery-write ratchet.

The bundle grep (gate 6) finds no "money word problem". The other three strings occur, none in copy a learner can reach. "Jordan" appears only in `marketing.hero.*` (web marketing) and the `learnerNamePlaceholder` of an adult's form. "Speech trial saved" renders only when `scoringAvailable()` is true, which needs `AUDIO_CAPTURE_AVAILABLE`, a constant `false`. `/api/learn/surfaces/` is the fetch path in the API client; `LearnerSurfaces` no longer displays it (RT-17). `maestro check-syntax` did not run: no Maestro CLI here.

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

1. A human runs the section 5 device checks on a production-profile build, runs the two new Maestro flows by file, and publishes one production-like OTA to an internal channel.
2. After merge, confirm the D8 merged-manifest step passed in the first `mobile-e2e.yml` run, and run `check-play-manifest.mjs` on the production AAB before submission.
3. Native review of the machine-translated strings both agents added, and RT-43.
