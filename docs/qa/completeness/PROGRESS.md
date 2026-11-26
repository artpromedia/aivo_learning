# AIVO completeness progress

## Session checkpoint, November 26, 2026

Stage 0 is in progress. Stage 1 starts after every required role has signed in and a real-data screen has been demonstrated in each of the five apps. Screen evidence and release qualification are still open.

| Git reference | SHA integrated | Ahead of main | Behind main |
| --- | --- | ---: | ---: |
| main | `20433c25895af23cbf852f90e855c458256700e8` | 0 | 0 |
| codex/auth-launch-access | `1020271dc2b462d914d359415f8c8e7fc18260eb` | 15 | 0 |
| fix/lesson-prepare-compatibility | `8531f4608cb17ffafc71028a6cf9cd2821c92586` | 2 | 0 |

The initial combined application commit was `b02cefbaffe3220e7f0bd3b2a54a32748f975b66`. The release branch started at main, fast-forwarded to the auth head and then merged the lesson head. The two source diffs relative to main changed 213 and 6 paths respectively with zero overlap. Both parents are ancestors of the combined commit. Comparing the combined commit with each parent reproduced the other branch’s changed-path set. No conflicts required resolution. The live checkpoint tip is [release/completeness HEAD](https://github.com/artpromedia/aivo_learning/commits/release/completeness). Record the tip separately from the SHA installed on staging.

Draft PR: pending the Stage 0 runtime proof. Ledger initialized. No screens have been graded.

The latest merged source commit on the release branch is `22ddf7a582025e55a697c2f768561df18e27bce3`. While stage preparation was in progress, the auth branch advanced to `1020271dc2b462d914d359415f8c8e7fc18260eb`. Its five changed paths matched the common ancestor in the release tree. They merged without conflicts. The 20 supplementary Node checks were rerun after verifying all seven files and dependencies still matched both source revisions. The latest launch surface still requires a real device test.

## Decisions from the owner

- The owner confirmed that employee single sign-on has not been set up. The approved launch flags remain on. Staff sign-in is blocked in Stage 0 until a nonproduction workforce identity provider and test accounts are available.
- Use shared AIVO staging after [mobile run 45826493503 for PR #504](https://github.com/artpromedia/aivo_learning/actions/runs/45826493503) reaches a terminal state. GitHub queued [a replacement mobile run 45833007660](https://github.com/artpromedia/aivo_learning/actions/runs/45833007660) when PR #504 advanced. Wait for both and avoid interrupting the active replacement. A workflow run on a source branch cannot supply release-branch evidence.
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

## Staging access checkpoint

The connected repository session can read and update the branch, but it does not offer a manual Actions dispatch. The separate GitHub Actions browser session requires sign-in. GitHub's Google sign-in flow rejected the credential submitted through the secure form. The owner subsequently used GitHub's workflow page directly. That resolved dispatch of the build. The active build and PR mobile run are tracked by the same hourly watch. A manual staging dispatch remains a separate operation. Source-branch and current-staging receipts belong to their own builds.

## Build in progress, November 26, 2026

- [Build & Publish Artifacts #1071](https://github.com/artpromedia/aivo_learning/actions/runs/45836918528) was manually dispatched on `release/completeness` at `e6262f335f046e447658eda0390c3504c3c62e91`. The setup job passed and component image jobs started. Certification, publication of the release manifest and rollout are pending. Use the build's immutable SHA when checking receipts. Later documentation-only commits are separate from the candidate.
- [Original PR #504 Mobile E2E](https://github.com/artpromedia/aivo_learning/actions/runs/45826493503) finished cancelled. [Replacement PR #504 Mobile E2E](https://github.com/artpromedia/aivo_learning/actions/runs/45833007660) is in progress against shared staging. Do not interrupt it. No staging deploy has been initiated by this task.
- The source runbook `docs/auth/account-entry-v2-release.md` on the candidate coordinates web BFF, identity and platform-admin activation. In addition to the staff console's required settings, the identity service reads `PLATFORM_SSO_ISSUER`, `PLATFORM_SSO_CLIENT_ID`, `PLATFORM_SSO_JWKS_URL` and `WORKFORCE_PHISHING_RESISTANT_ACR` in `services/identity-svc/src/lib/workforce-sso.ts`. The owner confirmed that workforce single sign-on has not been set up. A real test provider and synthetic workforce identities still need provisioning. The current operator password gate cannot establish successful launch SSO.
- Next step: inspect the build result and release manifest; if a gate fails, identify the failed job. Before a coordinated staging rollout, confirm the staging workforce provider configuration and an end-to-end staff sign-in check, and confirm that PR #504's mobile run has finished. Stage 0 runtime proof is open.

## Staff sign-in dependency

The build and PR mobile run can finish independently. Keep the coordinated shared-staging sign-in rollout on hold until its workforce sign-in can run with the approved settings. No tested screen or role was added to the ledger by this checkpoint.

- On the integrated branch, `apps/platform-admin/src/app/api/auth/sso/start/route.ts` starts the real workforce provider flow and `apps/platform-admin/src/app/api/auth/sso/callback/route.ts` verifies the response. The family sign-in and district SSO configurations are separate. The full-stack launcher at `e2e/fullstack/launcher.ts` substitutes a session for the workforce provider round trip. Use that launcher only for its own test claims.
- Resume with a staging-only workforce OIDC application registered for the staff console's external staging origin plus `/api/auth/sso/callback`. Configure the verified issuer, client ID, authorize/token/key-set endpoints and the phishing-resistant authentication policy through the staging configuration store. The staff console and identity service must use the same issuer, client ID, key set and assurance value. A confidential client also needs its provider-issued authentication credential in the staging secret store.
- Provision fictional subjects for the eight staff roles in `packages/security/src/staff-policy-catalog.ts`, link them to active workforce assignments, and exercise real sign-in with the issuer's phishing-resistant method. Check that authorized screens show real role-appropriate data. Keep credentials and assertions out of evidence. A corporate production rollout is not needed to perform this staging check.
