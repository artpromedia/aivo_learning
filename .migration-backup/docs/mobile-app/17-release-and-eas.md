# Release and EAS

Identity (bundle id, Android package, EAS project/owner, store product ids)
is owned by `packages/mobile-store-contract` and enforced release-blocking by
`pnpm mobile:store-identity` (`scripts/check-mobile-store-identity.mjs`).
Nothing in this document restates those values authoritatively.

## Profiles

| Profile | Channel | Distribution | `EXPO_PUBLIC_DISTRIBUTION` | API base |
| --- | --- | --- | --- | --- |
| `development` | `development` | internal, dev client | `direct` (local Stripe testing) | `http://localhost:3000` |
| `preview` | `preview` | internal, auto-increment | `play` (policy-safe default) | `https://staging.aivolearning.com` |
| `production` | `production` | store, auto-increment | `play` | `https://app.aivolearning.com` |

`appVersionSource: remote`. The production iOS build uses the EAS **default**
image for the pinned SDK (SDK 54 → Xcode 26) — there is deliberately no
`ios.image` pin in `eas.json`; a stale pin is flagged by the identity audit.

## Submit credentials (no secrets in the repo, no key files in eas.json)

- **iOS**: the App Store Connect API key is **EAS-managed** — an operator
  uploads it once with `eas credentials` (see
  `scripts/ops/setup-ios-credentials.sh`). `eas.json` carries only the two
  NON-SECRET identifiers as placeholders: `ascAppId: "$ASC_APP_ID"` and
  `appleTeamId: "$APPLE_TEAM_ID"`, exported in `mobile-release.yml` from
  GitHub **variables** `vars.ASC_APP_ID` / `vars.APPLE_TEAM_ID` (fail-closed
  preflight when unset). eas-cli does **not** env-evaluate these two fields
  (its whitelist covers only `serviceAccountKeyPath`/`ascApiKey*`), so the
  release workflow resolves them into the runner's `eas.json` with
  `assert-eas-submit-config.mjs --apply` after the build, before `eas
  submit`. There is no `ascApiKeyPath` / `appleId` and no key material on
  the runner.
- **Android**: the Play Console service account JSON lives in the Environment
  secret `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`. The release workflow
  materializes it to `RUNNER_TEMP/play-service-account.json` (0600), exports
  `GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH` for the `serviceAccountKeyPath`
  substitution, and removes the file in an `always()` step.
- `scripts/ci/assert-eas-submit-config.mjs` runs BEFORE the build and fails
  the run if any `$VAR` in the effective submit config is unresolved or any
  `*Path` file is missing — credential problems surface in seconds, not
  after 40 minutes of build time. The submit step re-runs it with `--apply`
  (after the build, so the uploaded project keeps the pristine `eas.json`)
  to write the resolved literals for the CLI to consume.

## Store release flow (`.github/workflows/mobile-release.yml`)

1. Preflight: `EXPO_TOKEN`, platform policy (production ⇒ both platforms),
   ASC vars, Play JSON secret, then the effective-submit-config assertion.
2. `EXPO_NO_CAPABILITY_SYNC=1 eas build --profile production --json`
   (synchronous; quota exhaustion or credential failure is RED, never
   blocked-green). v1 omits Focus entitlements; disabling capability sync
   preserves Apple's grants. After any v1 iOS build, recheck the main App ID's
   Family Controls Distribution and Focus App Group in the portal
   ([runbook](22-ios-family-controls.md#3b-preserve-apples-capabilities-during-v1-builds)).
3. `scripts/ci/assert-eas-release.mjs`: every required platform must have a
   FINISHED build with an id + signed artifact URL. Writes
   `mobile-release-evidence.json`: buildId, appVersion, `appBuildVersion`
   (iOS buildNumber / Android versionCode), artifact URL, `runtimeVersion`
   (the fingerprint hash), `gitCommitHash`, plus run-level `gitSha`,
   `treeSha`, profile/track and the contract identities. EAS publishes no
   archive digest, so the evidence states `artifactChecksumSource:
   "eas-metadata"` — binding is the immutable build id + fingerprint +
   build number + commit, and `eas submit` consumes the archive server-side
   by build id.
4. Submission is **by exact build id**: `eas submit --platform <p> --profile
   <track> --id <buildId> --non-interactive --wait`. `--latest` is banned
   (it can ship a different run's build), and there is deliberately **no
   `--json`** — `eas submit` has never had that flag; passing it is an
   instant nonexistent-flag death (runs 30728559396/30746372442). The
   workflow tees the CLI's human output into the job log, parses the
   submission id from the printed submission-details URL, and captures the
   machine-readable record with `eas submit:view <id> --json` (eas-cli ≥
   21.5.0 — the workflow pins `eas-version` for exactly this reason).
   `scripts/ci/assert-eas-submission.mjs` then requires a store submission
   id per platform, requires the record's `submittedBuild.id` to equal the
   asserted buildId (exact-id certification from EAS's own ledger), and
   appends `iosSubmissionId` / `androidSubmissionId`, dashboard URLs,
   `ascAppId` and `playTrack` into the evidence (`submitMode: "exact-id"`).
5. A bounded poll (45 min) on `eas submit:view <id> --json` confirms each
   submission reached the store-accepted terminal state (`FINISHED`);
   `ERRORED`/`CANCELED`/timeout fail closed.
6. The `mobile-release-evidence` artifact (400-day retention) is uploaded
   even on red runs.

## Release-manifest binding and production promotion

`scripts/ci/build-release-manifest.mjs --mobile-evidence
mobile-release-evidence.json` embeds a `mobileRelease` block (sha256 of the
evidence bytes, gitSha, exact build + submission ids, bundle id / package
checked against the contract, production profile).
`scripts/ci/verify-release-manifest.mjs --require-mobile-evidence
[--mobile-evidence <file>] [--max-age-hours N]` fail-closes on: missing
block, hash mismatch, commit mismatch, wrong identities, non-production
profile, any empty id, non-`exact-id` submit mode, stale evidence.
`deploy-production.yml` runs this in its `verify-mobile-evidence` job, which
`deploy-backend` needs; dispatching with `require_mobile=false` +
a mandatory `mobile_waiver_reason` is the ONLY (recorded) escape, for
emergency non-store promotions.

## OTA safety

`runtimeVersion` uses the **`fingerprint`** policy (`app.json`): EAS hashes the
native layer (native deps + native app config) of every build and every update,
and only serves an update to binaries whose fingerprint matches. A
native-affecting change therefore cannot land on an incompatible binary, and
there is **no manual "bump `version`" rule** — `version` is purely the
human/store label (that rule belonged to the older `appVersion` policy).

The Mobile workflow additionally runs a **blocking pre-publish gate**
(`scripts/ci/check-ota-native-safety.mjs`) before `eas update`. It diffs the
push range for native-affecting paths (`package.json` dependency sections,
`package-lock.json`, `app.json`, `app.config.*`, `eas.json`, `plugins/`,
`android/`, `ios/`). Under the fingerprint policy it passes with an
informational note (fingerprint isolation withholds the OTA from stale
binaries; ship a native build to deliver the change). If `app.json` ever
regresses to a non-fingerprint policy, the same gate starts **failing** any
publish whose range contains native-affecting changes without the matching
version bump — and an unparsable `app.json` always fails. Its unit suite runs
in `validate` (`node --test scripts/ci/__tests__/check-ota-native-safety.test.mjs`).

## CI (`.github/workflows/mobile.yml`)

`validate` runs on every push to `main` (path-filtered), on PRs, and nightly:

1. install the root pnpm workspace (required — mobile imports `apps/web/src`
   through the `@/*` alias; without it `tsc` fails on unresolved `react`),
2. `npm ci`,
3. typecheck,
4. unit + contract tests,
5. component/persona tests,
6. **localization audit**,
7. **design-system audit**,
8. Metro export — the same bundling step `eas update` runs, so a green validate
   is a publishable OTA payload.

`publish-update` ships an EAS Update to the `production` branch on pushes to
`main`. `build` is manual (`workflow_dispatch`) for native changes.

Every job preflights `EXPO_TOKEN` and the EAS project id and fails fast with
the fix in the error message.

## Store readiness

Permission purpose strings are declared in `app.json` for camera and photo
library (homework capture) and `RECORD_AUDIO` (voice response).
`ITSAppUsesNonExemptEncryption: false`. Notification purpose is covered by the
runtime permission prompt, requested lazily after sign-in.

**Not fabricated here**: submission status, privacy manifest completeness, App
Store privacy declarations and Play Data Safety answers were not verified in
this environment. They are an ops task with account access, and this document
does not claim them done.

## Rollback

- **OTA**: republish the previous commit to the `production` branch, or use
  `eas update:rollback`. Installed apps pick it up on next launch.
- **Native**: halt the staged rollout in Play Console / App Store Connect and
  promote the previous build. An OTA cannot roll back a native change.
- **Emergency stop**: pause the update channel; clients keep the embedded
  bundle from their installed binary.
