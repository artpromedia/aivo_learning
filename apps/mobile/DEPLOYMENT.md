# AIVO Mobile — CI/CD & releases

How a fix reaches a device, how versioning works, and the one-time setup.

The pipeline lives in [`.github/workflows/mobile.yml`](../../.github/workflows/mobile.yml)
and uses **EAS Update** (Expo's over-the-air service) for instant JS fixes plus
**EAS Build** for native binaries.

```
push to a branch ──▶ validate (typecheck + Metro export)         every push / PR
push to main     ──▶ publish-update (eas update → production)     OTA, JS + assets only
manual dispatch  ──▶ build (eas build → store binary)            native / SDK changes
```

## "Push a fix → the app updates" — how it works

On every push to `main`, the workflow publishes an **OTA update** to the
`production` EAS branch. Apps built with the `production` channel (see
`eas.json`) check for updates on launch and apply the new JS bundle on the
**next** launch (`fallbackToCacheTimeout: 0` keeps startup instant). No App
Store / Play Store review, no reinstall.

> ⚠️ **OTA ships JavaScript + assets only.** Anything that changes the native
> layer — adding/upgrading a native dependency, bumping the Expo SDK, or editing
> native app config (icons, splash, permissions, `plugins`, bundle id) — **cannot**
> go out over the air. It needs a new native build (`build` job) and a store
> release. If you OTA JS that requires newer native code, `runtimeVersion`
> (below) is what stops it from landing on an incompatible binary.

## Versioning & version tags

Three independent "versions" — keep them straight:

| What | Where | Who bumps it | Purpose |
| --- | --- | --- | --- |
| `runtimeVersion` | `app.json` → policy `appVersion` | derived from `version` | The OTA compatibility key. An update only lands on binaries with a **matching** runtimeVersion. |
| build number (`buildNumber` / `versionCode`) | managed by EAS | auto (`autoIncrement` + `appVersionSource: "remote"` in `eas.json`) | Unique per store upload. You never hand-edit these. |
| `version` (e.g. `1.0.0`) | `app.json` + `package.json` | you, per native release | The human/store version. |

**The one rule that makes OTA work:** because `runtimeVersion` is the
`appVersion` policy, it equals `version`. So:

- **JS-only fix → do NOT bump `version`.** Same runtimeVersion ⇒ the OTA reaches
  every installed app. Just merge to `main`.
- **Native change → bump `version`** (e.g. `1.0.0` → `1.1.0`), run a native
  `build`, and submit to the stores. The new runtimeVersion means old installs
  keep getting `1.0.x` OTAs while new installs get `1.1.x`.

### Do we need version tags? Yes — for native releases.

OTA updates are **auto-versioned by EAS** (each `eas update` gets an update group
ID, visible at expo.dev → Updates), so individual JS pushes don't need a git tag.

**Native binaries do** warrant a tag, because that's the artifact people install
from the stores. Convention:

```bash
# When you cut a native build for the stores:
git tag -a mobile-v1.1.0 -m "Mobile 1.1.0 — <SDK bump / native change summary>"
git push origin mobile-v1.1.0
```

Tags are intentionally **not** auto-pushed by CI (a tag is an outward release
marker — it should be a deliberate act). The `build` job is also manual for the
same reason.

> Tip: if you'd rather decouple the store version string from OTA compatibility
> (so you can rev `version` freely without orphaning installs from OTA), switch
> `runtimeVersion` to `{ "policy": "fingerprint" }`. It derives the key from a
> hash of the native layer, so JS-only changes keep the same runtimeVersion
> automatically. `appVersion` is the simpler, more predictable default and is
> what this repo ships with.

## One-time setup

You said the Expo account exists — these are the values to wire in:

1. **Link the EAS project.** From `apps/mobile`, logged in (`eas login`):
   ```bash
   eas init
   ```
   This creates/links the project and writes the real id into `app.json`.
   It replaces the `REPLACE_WITH_EAS_PROJECT_ID` placeholders in both
   `extra.eas.projectId` and `updates.url` (`https://u.expo.dev/<id>`).
   Commit the result.

2. **`EXPO_TOKEN` repo secret.** expo.dev → Account settings → Access tokens →
   create a token (a **robot** account is recommended for CI). Add it under
   GitHub → repo → Settings → Secrets and variables → Actions → **Secrets**.

3. **`EXPO_PUBLIC_API_URL` repo variable** (optional but usually wanted). Same
   GitHub page → **Variables**. This is the backend base URL baked into the
   bundle (e.g. `https://app.aivolearning.com`). It's a *variable*, not a
   secret, because any `EXPO_PUBLIC_*` value is embedded in the client anyway.
   Leave it unset to ship the offline fixtures.

4. **First native build** so there's a binary the OTA channel can update:
   ```bash
   eas build --profile production --platform all
   eas submit --profile production --platform all   # or upload manually
   ```
   After this, every push to `main` OTAs that binary automatically.

## Channels & branches

`eas.json` defines three channels; each maps to the EAS branch of the same name:

| Profile / channel | Use | How it updates |
| --- | --- | --- |
| `development` | dev client | manual `eas update --branch development` |
| `preview` | internal QA builds | manual `eas update --branch preview` |
| `production` | store builds | **auto** — every push to `main` |

Want a staging gate instead of updating production on every merge? Point the
`publish-update` job at `--branch preview`, QA it, then promote:
`eas channel:edit production --branch preview` (or `eas update --branch production`).

## Triggering a native build

GitHub → Actions → **Mobile** → Run workflow → set **build** = true and pick a
**profile**. Or locally: `eas build --profile production --platform all`.

## Troubleshooting

- **`publish-update` fails with a project/owner error** → the `app.json`
  placeholder isn't replaced, or `EXPO_TOKEN` is missing/expired.
- **Update published but devices don't get it** → the installed binary's
  `runtimeVersion` doesn't match (a `version` was bumped), or it was built on a
  different channel. Check expo.dev → Updates and the build's channel.
- **A fix won't take over OTA** → it's a native change; it needs a `build` +
  store release, not an update.
