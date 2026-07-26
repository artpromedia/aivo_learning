# Release and EAS

## Profiles

| Profile | Channel | Distribution | API base |
| --- | --- | --- | --- |
| `development` | `development` | internal, dev client | `http://localhost:3000` |
| `preview` | `preview` | internal, auto-increment | `https://staging.aivolearning.com` |
| `production` | `production` | store, auto-increment | `https://app.aivolearning.com` |

`appVersionSource: remote`. Submit profiles exist for Play (`production`,
`internal`) and App Store Connect, all reading credentials from environment
variables — no secrets in the repo.

## OTA safety

`runtimeVersion` uses the `appVersion` policy, so an OTA only reaches binaries
built from the same app version. **Bump `version` in `app.json` whenever native
code, native deps, the Expo SDK or app config changes**, so an incompatible
JavaScript update cannot land on an old runtime.

The Mobile workflow warns on a push that touched `package.json`,
`package-lock.json`, `app.json`, `app.config.*` or `eas.json`: that OTA carried
JS and assets only, and a native build plus store submission is required.

## CI (`.github/workflows/mobile.yml`)

`validate` runs on every push to `main` and `claude/**`, on PRs, and nightly:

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
