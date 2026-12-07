# Store submission checklist — artifact of record

Single source of truth for every console-only step of the AIVO Learning store
submission (Apple App Store Connect + Google Play Console). Companion
narrative + reviewer package: `docs/mobile-app/21-store-review-package.md`.

**Status vocabulary (machine-parsed by
`scripts/ci/generate-operational-readiness-report.mjs`):**

- `DERIVED` — the value/state is derived from this repo and cited with its
  source path. Nothing to click; keep in lockstep with the source.
- `PENDING-OPERATOR` — a human must perform this in a store console (or
  provision an environment value). **Never** reported as a pass; the exact
  console location and the value to enter are given.
- `BLOCKER` — a repo-verifiable gap that makes the item impossible or
  non-compliant today. Must be fixed (or explicitly risk-accepted by the
  release owner) before submission.

Identity constants below come from `packages/mobile-store-contract/src/index.ts`
(iOS bundle `com.aivolearning.aivo`, Android package `com.aivo.mobile`, Apple +
Google product ids `aivo.pro.monthly` / `aivo.premium.monthly`, EAS project
`fb7fb48b-4d54-42f5-af77-eeaff23cb2e1`). Do not restate them anywhere else.

## 0. First-release scope (read first)

This submission ships the **`initial`** release profile
(`MOBILE_RELEASE_PROFILES`): Core AIVO Learning — Free / Pro / Premium, parent,
learner, teacher, caregiver and therapist access, adaptive learning,
assessment, learning profile, tutors, progress, privacy and account
management.

**AIVO Focus is excluded.** In the submitted binary it has no navigation entry,
is not navigable, sells no store product (`aivo.focus.monthly` is not created
in either console), and links no FamilyControls / ManagedSettings /
DeviceActivity code. Rows below marked `POST-V1` are therefore **not actions
for this release** — performing one would create a store record the binary
never uses, which is the metadata mismatch guideline 2.3 rejects.

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| First-release scope enforced in the artifact | n/a — repo evidence | Mobile lead | DERIVED | `scripts/ci/check-release-scope.mjs` runs in `.github/workflows/mobile-release.yml` with `--prebuild --require-native` BEFORE the EAS build: it prebuilds `ios/` under the initial scope and fails on any Family Controls entitlement, Focus app-extension target, Focus App Group, or Focus copy in store metadata. Verified locally: initial-scope prebuild yields entitlements carrying only `aps-environment` + `com.apple.developer.associated-domains` and zero occurrences of all eight native forbidden tokens |
| Focus native module not autolinked | n/a — repo evidence | Mobile lead | DERIVED | `apps/mobile/modules/aivo-focus/expo-module.config.json` is NOT committed (the name Expo autolinking discovers); the committed file is `expo-module.config.future.json`, materialized by `plugins/withAivoFocus.js` only for a Focus-enabled profile. Without this the module's Swift sources — which `import FamilyControls/ManagedSettings/DeviceActivity` — compiled into every archive regardless of entitlements |
| Focus preserved for a future release | n/a — repo evidence | Mobile lead | DERIVED | EAS build profile `production-focus-future` sets `EXPO_PUBLIC_FOCUS_ENABLED=true` + `AIVO_FOCUS_IOS=1`; a future-profile prebuild restores the entitlement, the App Group and all three extension targets (verified). The implementation is excluded, not deleted |

## 1. Identity, signing and app-links prerequisites

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| iOS bundle id registered | developer.apple.com → Identifiers | Apple account holder | PENDING-OPERATOR | Register `com.aivolearning.aivo` (mobile-store-contract `IOS_BUNDLE_IDENTIFIER`; `com.aivo.mobile` was unavailable — never "align" the two, `docs/mobile-app/00-current-state-inventory.md`) |
| ASC app record + numeric app id | App Store Connect → My Apps → New App | Release manager | PENDING-OPERATOR | Create with bundle `com.aivolearning.aivo`; record numeric id into `ASC_APP_ID` (EAS submit) and `APPLE_APP_APPLE_ID` (billing-svc, required in production). The web listing URL `AIVO_APP_STORE_URL` (`https://apps.apple.com/<cc>/app/<slug>/id<numeric id>`) is provisioned in the row below only after the listing is LIVE |
| Play app record | Play Console → Create app | Release manager | PENDING-OPERATOR | Package `com.aivo.mobile`. The web listing URL `AIVO_PLAY_STORE_URL` (`https://play.google.com/store/apps/details?id=com.aivo.mobile`) is provisioned in the row below only after the listing is LIVE — there is deliberately NO default in code (`apps/web/src/lib/app-stores.ts` is env-only and fail-closed) |
| Store listing URLs provisioned to web | GitHub → Settings → Variables (`AIVO_APP_STORE_URL`, `AIVO_PLAY_STORE_URL`) | DevOps | PENDING-OPERATOR | Runbook `docs/mobile-app/19-app-links-and-aasa.md` §How to provision: Variable → `reusable-deploy.yml` "Ensure app-links identity ConfigMap" (shape-validated fail-closed) → ConfigMap `aivo-app-links-env` → `web-learner` restart. Until set, the App Store / Google Play actions on the homepage, footer, mobile nav and auth pages render nothing (no false availability claim). Verify with `bash scripts/smoke/smoke-store-listings.sh --env production` (2xx on the store host, rendered anchors match) and `e2e/tests/staging/store-listings.spec.ts`; then record `evidenceRefs` + `verifiedAt` on public claim `app-availability` |
| Apple Team ID provisioned to web | developer.apple.com → Membership → Team ID | DevOps | OPERATOR-VERIFIED | VERIFIED LIVE 2026-08-26 (`bash scripts/smoke/smoke-host-routing.sh --env production`, exit 0): production AASA serves real appID `7647FA7MXK.com.aivolearning.aivo` (no `APPLETEAMID` placeholder), direct 200, `application/json`, zero redirects. Provisioning path: `NEXT_PUBLIC_APPLE_TEAM_ID` in `aivo-common-env` (`docs/devops/kubernetes-secrets-template.yaml`); regression is caught by the same smoke gate, which fails on the placeholder by design |
| Play signing fingerprints provisioned to web | Play Console → Setup → App signing → SHA-256 | DevOps | OPERATOR-VERIFIED | VERIFIED LIVE 2026-08-26 (`bash scripts/smoke/smoke-host-routing.sh --env production`, exit 0): production `/.well-known/assetlinks.json` serves package `com.aivo.mobile` with a real SHA-256 signing fingerprint and `delegate_permission/common.handle_all_urls`, direct 200, `application/json`. Provisioning: `ANDROID_SIGNING_FINGERPRINTS` in `aivo-common-env`; an empty list fails the smoke gate. Rotation runbook: `docs/mobile-app/19-app-links-and-aasa.md` |
| AASA / assetlinks live verification | n/a (CLI/validators) | DevOps | OPERATOR-VERIFIED | VERIFIED LIVE 2026-08-26 (`bash scripts/smoke/smoke-host-routing.sh --env production`, exit 0): both association files pass every transport + identity assertion (`PASS app-links AASA (1 appID(s), *.com.aivolearning.aivo)` · `PASS app-links assetlinks (com.aivo.mobile, fingerprints present, handle_all_urls)`), alongside the full production host-routing matrix. Re-run `pnpm smoke:production` before each submission; Apple-CDN propagation check remains in `docs/mobile-app/19-app-links-and-aasa.md` §Production smoke verification |
| EAS submit credentials | expo.dev project `fb7fb48b-…` + GitHub env `mobile-production` | DevOps | PENDING-OPERATOR | `EXPO_TOKEN`, `APPLE_ID`, `ASC_APP_ID`, `APPLE_TEAM_ID`, `ASC_API_KEY_*`, `GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH` per `apps/mobile/eas.json` submit profiles; workflow `.github/workflows/mobile-release.yml` |
| Export compliance (iOS) | ASC → App Information (auto from build) | Release manager | DERIVED | `ITSAppUsesNonExemptEncryption: false` already declared in `apps/mobile/app.json` `ios.infoPlist` — no per-build encryption questionnaire |

## 2. App Privacy (Apple) + Data Safety (Google Play)

Collection inventory derived from the app's real dependency list
(`apps/mobile/package.json`), `apps/mobile/app.json` permissions, and the
platform data model. Full mapping tables + rationale:
`docs/mobile-app/21-store-review-package.md` §2.

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| Apple App Privacy questionnaire | ASC → App Privacy | Release manager + privacy owner | PENDING-OPERATOR | Enter the derived data-type matrix from `21-store-review-package.md` §2.2 (Contact Info, User Content incl. photos, Health-adjacent clinical records, App Activity, Purchases, Identifiers=push token — all "linked to user"; **Diagnostics → Crash Data = collected, NOT linked to identity** — first-party `/api/client-errors`, no third-party SDK; **Contact Info → Phone Number = collected** (adult SMS sign-in via Clerk); **none used for tracking**) |
| Apple "data used to track you" | ASC → App Privacy | Privacy owner | DERIVED | **No tracking.** No ads/analytics/attribution SDK exists in `apps/mobile/package.json`; no AppTrackingTransparency usage in source (`grep` clean). Declare "Data not used for tracking" |
| Apple privacy manifests (PrivacyInfo.xcprivacy) | n/a — build artifact | Mobile lead | DERIVED | SDK 54 libraries ship their own manifests, aggregated by Xcode at archive: `react-native/React/Resources/PrivacyInfo.xcprivacy` (required-reasons `NSPrivacyAccessedAPICategoryUserDefaults` CA92.1 + `FileTimestamp` C617.1), plus `expo-application`, `expo-constants`, `expo-file-system`, `expo-notifications` manifests (verified in `apps/mobile/node_modules`). `app.json` `ios.privacyManifests` is currently unset — app-level additions only if ASC flags a missing reason on first archive upload |
| Privacy-manifest archive verification | ASC → TestFlight build processing emails | Mobile lead | PENDING-OPERATOR | Upload the first production archive; resolve any ITMS-91053 (missing required-reason) email by adding the flagged category to `app.json` `ios.privacyManifests` |
| Play Data Safety form | Play Console → App content → Data safety | Release manager + privacy owner | PENDING-OPERATOR | Enter the derived matrix from `21-store-review-package.md` §2.3 (Personal info, Photos, Health info, App activity, Purchase history, Device ids=push token; **App info and performance → Crash logs = collected, not shared** — first-party `/api/client-errors`, no third-party SDK; **Personal info → Phone number = collected** (adult SMS sign-in via Clerk, production-enabled; Clerk is a service provider → still NOT "sharing"); encrypted in transit; deletion path: declare "users can request deletion" with URL `https://app.aivolearning.com/delete-account` — in-app flow DERIVED, see §4). **Rejected 2026-08-19 ("Invalid Data safety form") for missing exactly these deltas — remediation playbook: `docs/mobile-app/24-play-rejection-2026-08-19.md`** |
| RECORD_AUDIO permission justification | Play Console → App content → Permissions declaration (+ Data safety audio row) | Mobile lead | DERIVED | RESOLVED: the unused `android.permission.RECORD_AUDIO` was removed from `apps/mobile/app.json` (no audio-recording API exists in source; `expo-speech` is TTS-only). Data Safety audio row = No collection; no Play permissions declaration needed |

### 2a. Third-party AI disclosure and permission

Derived from `packages/subprocessor-registry` (the governed register) and
enforced by `pnpm audit:ai-permission`
(`scripts/ci/check-ai-processor-permission.mjs`), which is a release gate.

**Inference is NOT all first-party.** `allInferenceIsFirstParty()` returns
false: `anthropic` is an ACTIVE processor with `promptContent: true` ("AI
lesson generation and tutor dialogue"). A prompt assembled from a learner's
work is learner-derived even when it carries no name, so the simplified
"all AIVO-hosted" disclosure the brief allows is **not** available for this
release.

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| Adult permission requirement for third-party AI | n/a — product + legal decision, recorded in the register | Product + legal | BLOCKER | `anthropic` carries `parentalPermission: "undetermined"`. Whether pseudonymized prompt context requires a separate versioned guardian permission before transfer is a legal determination; the audit reports it and deliberately does NOT decide it, because a default either way has real consequences. Record `"required"` (with a `declineFallback` naming the first-party or reduced-functionality path) or `"not_required"` (with the basis in the record `note`). Until then the store declarations cannot be certified as matching runtime behaviour |
| Versioned adult permission record + enforcement | n/a — repo evidence | Backend + mobile | BLOCKER | No permission gate exists in the enforcement seams (`packages/db/src/schema/data-governance.ts`, `services/ai-svc/src/ai_svc`) — `permissionEnforcementExists()` reports ABSENT. If the decision above is `"required"`, this must be built before submission: affirmative unchecked control, links to disclosure, revocable in Settings, blocks future transfers after revocation, never exposed to a learner PIN session |
| Anthropic DPA / zero-retention terms on file | vendor contract repository | Legal | PENDING-OPERATOR | `anthropic` has `contractStatus: "verification_pending"`, `securityReviewDate: null`, `attestations: []`. The register CLAIMS "Zero-retention API terms" as the retention basis; that claim needs an executed agreement behind it before the privacy disclosure can rely on it |
| AWS DPA / attestations on file | vendor contract repository | Legal | PENDING-OPERATOR | `aws` is ACTIVE with `learnerContent: true` and the same unverified contract state (`verification_pending`, no security review date, no attestations) |
| Processor register completeness | n/a — repo evidence | Privacy owner | DERIVED | Each record carries processor, service category, data categories, data subjects, region, transfer mechanism, retention, model-training status, contract status, and now the parental-permission requirement + decline fallback (`packages/subprocessor-registry/src/index.ts`) |


## 3. Target audience, age rating, families policy

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| Apple age rating questionnaire | ASC → App Information → Age Rating | Release manager | PENDING-OPERATOR | Educational content, no objectionable material → expected 4+. Unrestricted web access = NO — `expo-web-browser` exists in the dependency list but only opens system-UI auth tabs for Clerk SSO (specific URLs, no free navigation); that is not an in-app browser |
| Apple "In-App Controls" declarations (Age Rating questionnaire) | ASC → App Information → Age Rating → In-App Controls | Release manager | PENDING-OPERATOR | **Rejected 2026-08-12 under 2.3.6** (submission af0f8ba7-0d57-4613-a0d0-ff172d2fc0be) for declaring controls the reviewer could not find. Answers for THIS release, from `21-store-review-package.md` §3.1a: **Age Assurance = None** (no age-verification/estimation mechanism exists in the app — grade band is a parent-declared learning level, not an age gate); **Parental Controls = None** — the Focus Center that declaration described is excluded from the first release (§0), so it has no menu entry and is not navigable in the submitted binary. Declaring it again while the surface is deliberately absent would reproduce the 2.3.6 rejection exactly. The declaration returns together with the feature under the `production-focus-future` profile; reply text + walkthrough in `docs/mobile-app/23-app-review-2026-08-12.md` |
| Apple Kids Category decision | ASC → App Information → Category | Product + legal | PENDING-OPERATOR | **Decided 2026-12-05 (D2): do NOT opt into the Kids Category.** The app is parent-managed, sign-up is adult-only, and it serves four adult roles (teacher, therapist, caregiver, parent) besides PIN learner profiles; this follows the recommended posture in `21-store-review-package.md` §3.1. Operator action: do not select Kids as a category in App Store Connect. The compliance substance stays the same: the COPPA consent flow (`consent_records`) and no tracking or ad SDKs (§2.1). Not opting in does not relax the learner-surface rules: the grown-up check on learner Help and on "Open on web" (red-team RT-21, P1) still ships in this release |
| Play target audience declaration | Play Console → App content → Target audience and content | Release manager | PENDING-OPERATOR | **Decided 2026-12-05 (D2):** declare age groups **including under-13** (K-12 learners sign in), which makes AIVO a mixed-audience app under the Families policy. Play's optional Teacher Approved program is not claimed. Consequences documented in `21-store-review-package.md` §3.2 |
| Families policy: no third-party ads | Play Console → App content → Ads declaration | Release manager | DERIVED | Declare **"No, my app does not contain ads"** — VERIFIED: zero ad SDKs in `apps/mobile/package.json` (full dependency list reproduced in `21-store-review-package.md` §2.1) |
| Families policy: no tracking / IDs from children | same form | Privacy owner | DERIVED | No AAID/GAID usage (no analytics SDK); push uses app-scoped FCM/APNs tokens registered server-side (`services/comms-svc`, `packages/db/src/schema/device_tokens.ts`) |
| Play child-safety standards (CSAE) declaration | Play Console → App content → Child safety standards | Legal + trust/safety | PENDING-OPERATOR | Requires published standards + child-safety contact. Repo anchors: `apps/web/src/app/legal/coppa` page, responsible-AI incident intake `services/responsible-ai-svc/src/routes/incidents.ts` |
| US COPPA / verifiable parental consent | n/a (policy evidence) | Legal | DERIVED | Parent-gated learner creation writes `consent_records` (`COPPA_PARENTAL`, versioned) — mirrored by `scripts/ops/provision-review-accounts.mts` §3c; learner sign-in is PIN-under-parent only (`/signin/learner`) |

## 4. Legal URLs, account deletion, subscription disclosures

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| Privacy policy URL | ASC → App Privacy → Privacy Policy URL; Play Console → Store listing | Release manager | DERIVED | `https://app.aivolearning.com/privacy` — served by this repo (`apps/web/src/app/(marketing)/privacy/page.tsx`, content `apps/web/src/content/legal/privacy.md`); also `/legal/privacy` in-product. Canonical domain `aivolearning.com` is the EXTERNAL marketing origin (`ci/components.json` hostRoutingExternal) — if the console entry uses `https://aivolearning.com/privacy`, operator must confirm that origin serves the same document |
| Terms of service URL | ASC → App Information (EULA field optional); Play listing | Release manager | DERIVED | `https://app.aivolearning.com/terms` (`apps/web/src/app/(marketing)/terms/page.tsx`, content `src/content/legal/terms.md`); in-product `/legal/terms` |
| Account deletion URL (Play REQUIRED, Apple guideline 5.1.1(v)) | Play Console → App content → Data safety → Data deletion; ASC review notes | Release manager | DERIVED | `https://app.aivolearning.com/delete-account` (`apps/web/src/app/(marketing)/delete-account/page.tsx`, content `src/content/legal/delete-account.md`): in-app steps (Settings → Delete account, web + mobile — working flow, see the row below) + signed-out email path (`privacy@aivolearning.com`) + 30-day completion SLA |
| In-app account deletion actually works for parents | n/a — repo evidence | Web/backend owner | DERIVED | RESOLVED: every adult account owner (parent/teacher/therapist/caregiver; learner sessions get a clear 403 — profiles belong to the parent) can INITIATE deletion in-app. `POST/GET/DELETE /api/account/deletion-request` (`apps/web/src/app/api/account/deletion-request/route.ts`) → `accountDeletion` compliance service (`apps/web/src/server/services/compliance/accountDeletion.ts`): durable `account_deletion_requests` row (web migration 0047 + platform migration 0192), idempotent create, self-cancel while pending, audit-chained, learner enumeration recorded for operators. UI: web Settings → Account → Delete + `/parent/privacy/delete` (`AccountDeletionSection`, type-to-confirm, pending state re-read from GET) and mobile `Settings` Delete-account card (two-tap confirm). Execution stays with the admin-gated erasure workflow with the published **30-day SLA** (`delete-account.md` §1/§4 updated to match) — store policies require a user-initiated path + disclosed timeline, not client-side hard-delete (FERPA/tenant governance) |
| Subscription price disclosure — Pro | ASC → Subscriptions; Play Console → Products → Subscriptions | Release manager | PENDING-OPERATOR | Create product `aivo.pro.monthly` (both stores; Play base plan `monthly`): **AIVO Pro, USD $39.99/learner/month, 14-day trial (payment method required)** — derived from `packages/billing-entitlements/src/plans.ts` PLAN_CATALOG (`amountCents: 3999`, `trialDays: 14`, `requiresPaymentMethodForTrial: true`) |
| Subscription price disclosure — Premium | same | Release manager | PENDING-OPERATOR | Product `aivo.premium.monthly`: **AIVO Premium, USD $59.99/learner/month, 14-day trial (payment method required)** (`amountCents: 5999`, `trialDays: 14`). One subscription covers exactly ONE learner (PLAN_CATALOG `learnerLimit` note) — state this in the listing description |
| Subscription price disclosure — Focus add-on | ASC → Subscriptions (NEW subscription group); Play Console → Products → Subscriptions | Release manager | POST-V1 | **DO NOT CREATE for this submission.** AIVO Focus is excluded from the first release (§0), so `aivo.focus.monthly` must not exist in either console: the binary never requests it, and a store product the app cannot purchase is a guideline 2.3 metadata mismatch. When the `production-focus-future` profile ships, create it (both stores; Play base plan `monthly`, `GOOGLE_ADDON_BASE_PLAN_ID`) as **AIVO Focus, USD $9.99/learner/month, NO trial** — derived from `packages/billing-entitlements/src/addons.ts` ADDON_CATALOG (`amountCents: 999`, `trialDays: 0`) |
| Focus add-on: own Apple subscription group | ASC → Subscriptions → Subscription Groups | Release manager | POST-V1 | **Not for this submission** (§0 — the product is not created at all). When Focus ships: put `aivo.focus.monthly` in its **own subscription group**, separate from the Pro/Premium group — an add-on purchase must NEVER present as an upgrade/downgrade of `aivo.pro.monthly` / `aivo.premium.monthly` (contract comment on `APPLE_ADDON_PRODUCT_IDS`, `packages/mobile-store-contract/src/index.ts`). Listing copy then: "distraction-free AIVO learning" — never "parental control app", never "locks any device"; capabilities differ by device |
| Restore-purchase instructions (both rails) | ASC review notes; Play review notes | Release manager | DERIVED | iOS: Billing screen → Restore purchases → server verify (`apps/mobile/src/screens/Billing.tsx` `restoreWithStoreKit` → `POST /api/billing/apple/…`). Android/Play: `POST /api/billing/google/restore` (max 25 tokens, masked echo; `services/billing-svc/src/routes/google-play.ts`) driven by the Play Billing client rail. Entitlement is ALWAYS server-verified before grant — no client-authoritative path |

## 5. Review access + reviewer instructions

| Item | Console location | Owner role | Status | Evidence / value (source) |
|---|---|---|---|---|
| Review accounts provisioned (all five roles) | n/a — ops script against production DB | DevOps | PENDING-OPERATOR | Run `scripts/ops/provision-review-accounts.mts` (runbook `scripts/ops/provision-review-accounts.md`): parent / teacher / therapist / caregiver adults + learner "Alex Review" with PIN, Premium entitlement, isolated tenant `seedKey=app-store-review`. Idempotent; re-run rotates the password |
| Demo credentials entered | ASC → App Review Information (sign-in required); Play Console → App content → App access | Release manager | PENDING-OPERATOR | `testparent@aivolearning.com` + `REVIEW_PASSWORD`; add "all access instructions" from `21-store-review-package.md` §5 (covers learner PIN + role switching) |
| Reviewer walkthrough notes | same notes fields | Release manager | PENDING-OPERATOR | Paste `21-store-review-package.md` §5 (Main Brain, baseline assessment, IEP, billing/restore flows with real route names) |
| AI-generated-content disclosure | Play Console → App content (AI-generated content declaration), ASC review notes | Product + responsible-AI owner | PENDING-OPERATOR | Verify the candidate's hosted cutoff. During the active window, eligible test accounts can use generated lessons and typed homework coaching with guardian consent. Other accounts receive authored curriculum and see the Homework Helper unavailable state. The responsible AI service enforces safety gates and parent opt-outs. See `21-store-review-package.md` §6. |
| Store submission IDs recorded | ASC + Play Console after submit | Release manager | PENDING-OPERATOR | Feed `IOS_SUBMISSION_ID` / `ANDROID_SUBMISSION_ID` (and `MOBILE_RELEASE_EVIDENCE=<path to mobile-release-evidence.json artifact>`) into `pnpm readiness:ops-report` so the generated readiness report carries the live evidence |
