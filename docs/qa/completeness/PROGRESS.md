# AIVO completeness progress

## Session checkpoint, November 26, 2026

Stage 0 is in progress. Stage 1 starts after every required role has signed in and a real-data screen has been demonstrated in each of the five apps. Screen evidence and release qualification are still open.

| Git reference | SHA integrated | Ahead of main | Behind main |
| --- | --- | ---: | ---: |
| main | `20433c25895af23cbf852f90e855c458256700e8` | 0 | 0 |
| codex/auth-launch-access | `e18f0a9fb31fe7715aa1a6743993b7a043ba2168` | 14 | 0 |
| fix/lesson-prepare-compatibility | `8531f4608cb17ffafc71028a6cf9cd2821c92586` | 2 | 0 |

The combined application commit is `b02cefbaffe3220e7f0bd3b2a54a32748f975b66`. The release branch started at main, fast-forwarded to the auth head and then merged the lesson head. The two source diffs relative to main changed 213 and 6 paths respectively with zero overlap. Both parents are ancestors of the combined commit. Comparing the combined commit with each parent reproduced the other branch’s changed-path set. No conflicts required resolution. The live checkpoint tip is [release/completeness HEAD](https://github.com/artpromedia/aivo_learning/commits/release/completeness). Record the tip separately from the SHA installed on staging.

Draft PR: pending the Stage 0 runtime proof. Ledger initialized. No screens have been graded.

## Decisions from the owner

- Use shared AIVO staging after [mobile run 45826493503 for PR #504](https://github.com/artpromedia/aivo_learning/actions/runs/45826493503) reaches a terminal state. Do not interrupt that run. A workflow run on a source branch cannot supply release-branch evidence.
- Launch with `AIVO_AUTH_ENTRY_V2=true`, `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`, and `EXPO_PUBLIC_ACTIVATION_V2=true`. This is a product decision. Actual deployed and compiled values still require verification. Mobile parent activation also activates when mobile account entry is on. Web account entry additionally needs Clerk enabled and configured. Staff account entry requires workforce SSO.

## Setup completed and evidence

- Repository access and integration worked through authenticated GitHub Git data operations. Update the release ref by fast-forward only. The local shell had no private-repository Git authentication.
- As a supplementary check, seven files from the combined commit were materialized with their Git blob hashes verified. On Node 24.22.3, `node --test --test-reporter=tap apps/mobile/src/__tests__/account-entry.test.ts apps/mobile/src/__tests__/launch-state.test.ts` passed 5/5. `node --test --test-reporter=tap scripts/ci/__tests__/run-maestro-with-secure-pin.test.mjs` passed 15/15. These checks exercised neither a device nor a backend.
- The local Linux runner lacks a working installed browser, PostgreSQL/container runtime, Android emulator and Xcode. The named test credentials and database URL were absent. The repository's Mobile E2E workflow can build iOS Simulator and Android emulator binaries. Expo also documents a hosted Maestro job for both platforms: <https://docs.expo.dev/eas/workflows/pre-packaged-jobs/#maestro>.
- Staging is a shared deployment. Build and deploy workflows accept an explicit Git SHA. A successful branch build still needs a staging dispatch. Use the release branch as workflow ref and use the tested commit as input. Check every deployed app and any backend it calls. `scripts/e2e/staging-release-verify.mjs` on the integrated branch checks web, identity, family, tutor and learning. Those probes alone do not establish role sign-ins or five real-data screens.
- The existing staging controller and its contract (`scripts/ops/staging-fixture-controller.mts` and `e2e/fixtures/required-state.yaml` on the integrated branch) converge a canonical managed roster of four including two ready learners in different bands. That roster is already used by shared CI. Do not change it to satisfy a two-learner audit household. The audit needs a separate fictional family.
- The certification database seed on the integrated branch (`packages/db/src/seed-release-certification.ts`) creates school, district, sponsor and legacy staff principals. Its launcher can precreate authenticated sessions. The workforce catalog enumerates eight roles: sys, sales, marketing, support, finance, audit, ops and privacy. Real staff SSO and MFA remain to be exercised. The family service implements a second-parent invite and acceptance flow. A community-facilitator entitlement has not yet been established. Seed for the full tenant remains outstanding.

## Deployment and evidence still required

1. Complete staging access and wait for run 45826493503 to finish. Check for concurrent deployments before changing the shared release.
2. Prepare branch-specific preview settings for web, staff, identity and both mobile builds. Confirm the workforce IdP exists in test, accepts test staff, and all required SSO fields are wired in the running staging staff console. The current staging operator smoke uses password login, which returns HTTP 403 when V2 is enabled. Verify real SSO through its callback and resulting authorized screen. Preserve the existing gate and production safeguards.
3. Build the release branch, deploy only to staging and verify the exact release and launch flags there. Re-run affected screen tests. Keep a release separate from unrelated working staging or green PR builds.
4. Run a committed, repeatable tenant seed using isolated fictional identities. Capture a sign-in per role and authenticated real-data screen receipts for web, mobile, platform-admin, shop and help center, including each applicable device platform, with credentials excluded. Resolve the sponsor facilitator mapping against a real entitlement. No end-to-end proof for the combined release is recorded yet.
5. When Stage 0 passes, open the single draft PR and update this record with its link and exact evidence. Until then, pause before the Stage 1 inventory or any product-code changes.

## Native build configuration

Both native build jobs now set the two approved Expo flags before binary fingerprinting for exact-release workflow dispatches on `release/completeness`. Other refs retain their configuration. The five existing binary-fingerprint tests passed and both environment-setting steps were executed locally with a temporary GitHub environment file. The stored workflow blob matched the tested file. No device result is recorded for these checks. The web, identity and staff staging settings remain pending.
