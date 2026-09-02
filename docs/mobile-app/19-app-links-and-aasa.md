# App links and AASA

How `https://app.aivolearning.com/...` links open the mobile app, where the
association files are served from, which env vars they read, and how to verify
and rotate them in production.

Identity note: the iOS bundle id (`com.aivolearning.aivo`) and Android package
(`com.aivo.mobile`) are **deliberately different** and are owned by
`packages/mobile-store-contract`. Every surface in this document (app.json,
`app-links.ts`, AASA appID, assetlinks package_name) is locked to the contract
by the release-blocking audit `pnpm mobile:store-identity` in addition to the
vitest parity suite. All Apple-facing identities (AASA appID, StoreKit
`APPLE_BUNDLE_ID`, APNs `APNS_BUNDLE_ID` topic) use the iOS id — never the
Android package.

## The three artifacts

| Artifact | Lives in | Serves |
| --- | --- | --- |
| iOS `associatedDomains: ["applinks:app.aivolearning.com"]` | `apps/mobile/app.json` | tells iOS which domain to fetch the AASA from |
| Android `intentFilters` (`autoVerify: true`, one filter, one `data` entry per path prefix) | `apps/mobile/app.json` | tells Android which URLs the app claims |
| Association responses | `apps/web/src/app/.well-known/` (Next.js route handlers) | `GET /.well-known/apple-app-site-association` and `GET /.well-known/assetlinks.json` |

Both endpoints are **route handlers, not static files** — Apple requires the
AASA path with *no* file extension, and both providers require a direct `200`
with `content-type: application/json` and **no redirects**. The web
middleware matcher explicitly excludes `/.well-known/` so locale redirects and
security-header logic can never touch them (`apps/web/src/middleware.ts`).

## The claimed paths (single source of truth)

`apps/web/src/app/.well-known/app-links.ts` (`APP_LINK_PATH_PREFIXES`) and the
`android.intentFilters` block in `apps/mobile/app.json` both list, and a vitest
suite (`apps/web/src/server/__tests__/well-known-app-links.test.ts`) locks
together:

```
/accept-invite  /welcome  /invite  /reset-password
/quiz  /assessment  /profile-review
/learner  /parent  /caregiver  /teacher  /therapist
```

On iOS the AASA serves each prefix as `{"/": "<prefix>"}` plus
`{"/": "<prefix>/*"}` components, with explicit `exclude: true` entries for
`/admin/*`, `/api/*` and `/platform/*` listed first (Apple matches in order).

### Deliberately NOT a catch-all `/`

The app claims exactly the first-party paths it renders natively. A `/`
catch-all would route **every** `app.aivolearning.com` link into the app —
admin and district consoles, marketing/legal/help pages, and web-only auth
flows that have no native surface — leaving users in an app that can only
bounce them back out. Admin, marketing and auth-web paths stay in the
browser on purpose. Add a prefix only when the app gains a native surface for
it, and add it in **both** `app.json` and `app-links.ts` (the parity test
fails the web build if they drift).

## Environment variables (operator-supplied)

| Var | Read by | Value | Unset behavior |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APPLE_TEAM_ID` | AASA route | The 10-character Apple Developer **Team ID** (developer.apple.com → Membership) | Serves the clearly-marked `APPLETEAMID` placeholder plus a top-level `warning` key and logs a server-side warning. Apple will not verify until the real value is deployed — fail-closed, never fabricated. |
| `ANDROID_SIGNING_FINGERPRINTS` | assetlinks route | Comma-separated **SHA-256** cert fingerprints (colon-hex) of the *app signing* key: Play Console → Setup → App signing → "SHA-256 certificate fingerprint". Include the Play App Signing key; add the upload key only if you also distribute APKs signed with it. | Serves an **empty** `sha256_cert_fingerprints` list and logs a server-side warning. Never a fake fingerprint. |
| `AIVO_APP_STORE_URL` | web store actions (`apps/web/src/lib/app-stores.ts`: homepage closing band, marketing footer, mobile nav drawer, auth pages) | The **live** App Store listing, `https://apps.apple.com/<cc>/app/<slug>/id<numeric app id>` — the numeric id is assigned when the App Store Connect record is created (store-submission checklist §1). | The Apple action does not render anywhere (no badge, no wrapper). A malformed / non-HTTPS / off-host value is rejected by the deploy step and, if it ever reached a pod, treated as unset with a server-side warning. |
| `AIVO_PLAY_STORE_URL` | web store actions (same surfaces) | The **live** Play listing, `https://play.google.com/store/apps/details?id=com.aivo.mobile` (the canonical Android package from `@aivo/mobile-store-contract`; never the iOS bundle id). | The Google Play action does not render anywhere. Same fail-closed rejection of malformed values. |

Both routes are `force-dynamic`, so values are read per-request from the
container environment — rotation needs a web redeploy/restart, not a rebuild.
The store listing URLs are likewise read per request (server-only resolver) and
are validated with the same rule in three places — `reusable-deploy.yml` before
the ConfigMap is written, the web resolver, and
`scripts/smoke/smoke-store-listings.sh` after deploy — so a store action can
never point anywhere but the configured live listing. One-store availability is
allowed: leave the other variable empty and that action simply stays absent.

### How to provision (the ONE supported path)

Both values are **public** (the `.well-known` files publish them verbatim), so
per `infra/vault/README.md` they are pipeline-provisioned config, **not**
Vault secrets:

1. GitHub → repo **Settings → Secrets and variables → Actions → Variables**
   (repo-level, or per `staging`/`production` Environment): create
   `NEXT_PUBLIC_APPLE_TEAM_ID` and `ANDROID_SIGNING_FINGERPRINTS`.
   (Secrets under the same names also work — Variables are preferred since
   the values are public and stay readable/auditable.) Once — and only once —
   a store listing is **live**, add `AIVO_APP_STORE_URL` and/or
   `AIVO_PLAY_STORE_URL` the same way (Variables only; they are never secrets).
2. Run the deploy: the `deploy` job (reusable-deploy.yml → "Ensure app-links
   identity ConfigMap") validates the format fail-closed (10-char team ID,
   colon-hex SHA-256 list, real store host + listing shape for the two URLs),
   applies the `aivo-app-links-env` ConfigMap into the target namespace, and
   restarts `web-learner` when the content changed. `web-learner` `envFrom`s
   the ConfigMap (optional — absence never crashes pods; the staging journey
   gate is the release blocker for app-links, and an absent store URL simply
   keeps that store action off every surface).
3. Verify per the smoke section below; the staging `journey-evidence` job
   re-runs `e2e/tests/staging/app-links.spec.ts` and
   `e2e/tests/staging/store-listings.spec.ts` on every deploy, and the
   post-deploy smoke runs `scripts/smoke/smoke-store-listings.sh` (probes each
   configured listing for a 2xx on its store host; skips absent ones).
4. After the production smoke passes with a live listing, record the evidence
   on public claim `app-availability` (`packages/public-claims-registry`):
   `evidenceRefs` + `verifiedAt` + the approved `publicText`. The claim stays
   `evidence_pending` — and the store actions stay a governed, evidence-backed
   surface — until an operator does this; code never flips it.

## Rotating Android signing fingerprints

1. Get the new SHA-256 fingerprint (Play Console after a key upgrade, or
   `keytool -list -v -keystore <ks>` → SHA256 line).
2. **Append** it to `ANDROID_SIGNING_FINGERPRINTS` (comma-separated) alongside
   the old one — verification must keep working for installs signed with the
   old key.
3. Redeploy the web app; verify (below) that both fingerprints are served.
4. Ship the release signed with the new key.
5. Remove the old fingerprint only after the installed fleet has migrated
   (Play App Signing key upgrades effectively mean: keep both for the life of
   the old installs).

Apple Team IDs rotate only when the developer account changes; treat
`NEXT_PUBLIC_APPLE_TEAM_ID` + `apps/mobile/app.json` bundle id as a paired
change and re-verify.

## Production smoke verification

```bash
# 1. Direct 200, correct content type, NO redirect (Location must not appear):
curl -sSi https://app.aivolearning.com/.well-known/apple-app-site-association | head -20
curl -sSi https://app.aivolearning.com/.well-known/assetlinks.json | head -20

# 2. Shape: real Team ID (no APPLETEAMID, no "warning" key), the path components:
curl -s https://app.aivolearning.com/.well-known/apple-app-site-association | jq '.applinks.details[0]'

# 3. Real fingerprints (non-empty list, no warning in web server logs):
curl -s https://app.aivolearning.com/.well-known/assetlinks.json | jq '.[0].target.sha256_cert_fingerprints'

# 4. What Apple's CDN actually serves to devices (this is what iOS uses, not your origin):
curl -s https://app-site-association.cdn-apple.com/a/v1/app.aivolearning.com | jq .

# 5. Google's verifier — must return the handle_all_urls statement with no errors:
curl -s 'https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://app.aivolearning.com&relation=delegate_permission/common.handle_all_urls' | jq .
```

Validator UIs:

- Apple: <https://search.developer.apple.com/appsearch-validation-tool/>
  (enter `https://app.aivolearning.com`)
- Google: <https://developers.google.com/digital-asset-links/tools/generator>
  (site `https://app.aivolearning.com`, package `com.aivo.mobile`, your SHA-256)

On-device (Android):

```bash
adb shell pm verify-app-links --re-verify com.aivo.mobile   # force re-verification
adb shell pm get-app-links com.aivo.mobile                  # expect: verified
```

On-device (iOS): install a build from TestFlight/App Store (associated-domain
verification happens at install), then tap an `https://app.aivolearning.com/accept-invite/...`
link from Notes/Messages — it must open the app, not Safari. Apple's CDN can
take up to ~24h to pick up AASA changes; step 4 shows what devices currently see.

## Related

- `apps/mobile/DEPLOYMENT.md` — release pipeline + the same no-catch-all note.
- `docs/mobile-deep-linking.md` — in-app routing once a link opens the app.
- `apps/web/src/server/__tests__/well-known-app-links.test.ts` — the contract
  tests for both endpoints and the app.json parity lock.
