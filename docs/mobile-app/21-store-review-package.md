---
status: current
owner: mobile-team
last_verified: 2026-11-27
---

# Store review package

Everything App Review (Apple) and Play review (Google) will ask for, with each
value either DERIVED from this repo (cited) or listed as an operator console
action. The **artifact of record** — the parseable checklist with statuses —
is `docs/release/store-submission-checklist.md`; the operational-readiness
generator (`scripts/ci/generate-operational-readiness-report.mjs`) counts its
`DERIVED` / `PENDING-OPERATOR` / `BLOCKER` rows into the readiness report, and
pending items are never reported as passes.

## 0. FIRST-RELEASE SCOPE — read before using any row below

The initial store submission ships the **`initial`** release profile
(`packages/mobile-store-contract` `MOBILE_RELEASE_PROFILES`): Core AIVO
Learning — Free / Pro / Premium, parent, learner, teacher, caregiver and
therapist access, adaptive learning, assessment, learning profile, tutors,
progress, privacy and account management.

**AIVO Focus is NOT in this release.** In the submitted binary it has no
navigation entry, is not navigable (a `/parent/focus` deep link resolves to
the recovery surface), sells no store product, and links no
FamilyControls / ManagedSettings / DeviceActivity code — the native module is
un-autolinked and the config plugin refuses an incoherent build. Enforced by
`scripts/ci/check-release-scope.mjs` (which inspects the PREBUILT `ios/`
project, not just the config) and by
`apps/mobile/src/__tests__/release-scope.test.ts` +
`src/__tests__/components/release-scope-nav.test.tsx`.

Consequences for the rows below, each marked **[post-v1]** where it applies:

- Do **not** create the `aivo.focus.monthly` product in either console for
  this release (§4). A product the binary never requests is a metadata
  mismatch under guideline 2.3.
- Answer Apple's **Parental Controls = None** (§3.1a). The 2.3.6 rejection was
  for declaring controls the reviewer could not find; an undeclared absent
  feature is the compliant pairing, and the declaration returns with the
  feature.
- The Focus deltas in the §2 data tables describe **no collection** in this
  release — the code paths that would produce those records are unreachable.
- Reviewer notes (§5) must not mention Focus, "Focus & devices", or the add-on
  price.

Focus is preserved, not deleted: it ships from the
`production-focus-future` EAS profile, and every row marked [post-v1] becomes
live again with it.

Identities: `packages/mobile-store-contract/src/index.ts` is the only source
(iOS `com.aivolearning.aivo`, Android `com.aivo.mobile`, products
`aivo.pro.monthly` / `aivo.premium.monthly` plus the **[post-v1]** AIVO
Focus add-on `aivo.focus.monthly` (not in the first release — §0), app-links host
`app.aivolearning.com`). The app-links serving contract is release-gated:
`scripts/smoke/smoke-host-routing.sh` (app-links section, runs in the
production smoke chain via `reusable-smoke.yml` and in `pnpm smoke:staging` /
`smoke:production`) and `e2e/tests/staging/app-links.spec.ts` (staging
certification journey) both FAIL while the AASA serves the `APPLETEAMID`
placeholder or assetlinks serves an empty fingerprint list.

## 1. What the app is (for reviewer context fields)

AIVO Learning is a K-12 adaptive learning platform. Adults (parent, teacher,
therapist, caregiver) sign in through Clerk (ADR 0022): email + password,
email OTP, SMS OTP (phone), or Google/Apple/Microsoft SSO; learners sign in by
picking their profile under a parent account and entering a 4–6 digit PIN
(server-verified, `POST /api/auth/pin-login`). All learner data collection is
parent-consented (`consent_records`, type `COPPA_PARENTAL`). Paid tiers (Pro,
Premium) are per-learner subscriptions purchasable in-app through the
platform-native rails (StoreKit on iOS, Play Billing on Play-distributed
Android — `EXPO_PUBLIC_DISTRIBUTION=play`) with **server-side verification
before any entitlement is granted** (`services/billing-svc`
`/api/billing/apple/verify`, `/api/billing/google/verify`). **[post-v1]** One optional add-on exists in the product but **not in this
release**: AIVO Focus (`aivo.focus.monthly`), an independent per-learner
subscription for distraction-free AIVO learning. It is unreachable in the
submitted binary (§0), so it must not appear in reviewer context fields, the
listing, or the age-rating answers for this submission. §5a holds the
reviewer-facing description for when it ships.

## 2. Data collection inventory → store declarations

### 2.1 Ground truth: what ships in the binary

Complete runtime dependency list, `apps/mobile/package.json` (SDK 54 / RN
0.81.5): `@clerk/expo` (adult auth — see the Clerk bullet below),
`@expo-google-fonts/*` (fonts), `@expo/metro-runtime`, `expo`,
`expo-asset`, `expo-auth-session`, `expo-build-properties`, `expo-constants`,
`expo-crypto`, `expo-file-system`, `expo-font`,
`expo-image-picker`, `expo-linear-gradient`, `expo-notifications`,
`expo-secure-store`, `expo-sharing`, `expo-speech`, `expo-status-bar`,
`expo-updates`, `expo-web-browser`, `react`, `react-dom`, `react-native`,
`react-native-iap`, `react-native-nitro-modules`,
`react-native-safe-area-context`, `react-native-svg`, `react-native-web`,
`zod`.

Verified consequences:

- **No advertising, analytics, attribution or THIRD-PARTY crash-reporting
  SDK.** No AdMob/Meta/Firebase-Analytics/Sentry/AppsFlyer/etc. anywhere in
  the list; no `AppTrackingTransparency` usage in `apps/mobile/src` (grep
  clean). Crash visibility is FIRST-PARTY and anonymous:
  `apps/mobile/src/crashReport.ts` posts PII-scrubbed error reports (error
  name/message/stack, screen id, coarse role label, platform/OS, OTA bundle
  id — no user id, no tenant id, **no Authorization header**, test-enforced)
  to the BFF's `POST /api/client-errors`, which re-sanitizes and logs them
  server-side (`apps/web/src/lib/client-errors.ts` is the shared contract).
  This IS crash-data collection and must be declared (rows below); it is NOT
  linked to identity by construction.
- **Adult authentication runs through Clerk (ADR 0022)** — a THIRD-PARTY
  service provider (production instance `clerk.aivolearning.com`), JS-only in
  this app (`@clerk/expo` is autolinking-EXCLUDED; no native module, no new
  permissions — `clerk-native-exclusion.test.ts`). Adults sign in by email
  OTP, password, **SMS OTP (phone number — live in production builds:
  `EXPO_PUBLIC_CLERK_SMS_ENABLED=true` in `eas.json`)**, or Google/Apple/
  Microsoft SSO via the OS browser. Clerk processes email, phone number,
  name, password digests and auth device metadata ON AIVO'S BEHALF (data
  processor); AIVO mirrors a verified email/phone projection into
  `user_contact_methods`. **Learners never touch Clerk** — the child PIN
  flow is unchanged and collects no contact data. Store-form consequences:
  BOTH consoles must now declare **phone number** collection (rows below),
  and on Play, Clerk (and its SMS carrier) is a SERVICE PROVIDER processing
  on the developer's behalf — that is "collection", NOT "sharing", under the
  User Data policy's definitions, so "no data shared with third parties"
  remains the correct answer.
- **Camera / photo library**: `expo-image-picker` only, with the two purpose
  strings already in `apps/mobile/app.json` (homework photo upload).
- **Push**: `expo-notifications`; the native APNs/FCM device token is
  registered with comms-svc after sign-in (`apps/mobile/src/push.ts` →
  `POST /api/bff/comms/api/comms/devices`; stored in
  `packages/db/src/schema/device_tokens.ts`). Sign-out de-registers.
- **Local storage**: session and auth material lives only in `expo-secure-store`
  (Keychain/Keystore). Non-auth local UI drafts and preferences use
  `@react-native-async-storage/async-storage` (never credentials, tokens, or
  clinical/IEP records).
- **Microphone**: no recording API is present (`expo-speech` is
  text-to-speech) and the previously declared-but-unused
  `android.permission.RECORD_AUDIO` has been REMOVED from `app.json` —
  the Data Safety form truthfully declares no audio collection.
- **TTS**: `expo-speech` synthesizes on-device; it does not capture audio.

### 2.2 Apple App Privacy (ASC → App Privacy) — derived matrix

All collected data is **linked to the user** (account-based service) EXCEPT
crash data, which is anonymous by construction and declared **not linked to
identity**; **nothing is used for tracking** (declare "Data not used for
tracking").

| Apple data type | Collected? | What / where it comes from |
|---|---|---|
| Contact Info → Name, Email Address, **Phone Number** | Yes | Adult account + learner display name (`users`, `learners` tables; sign-up + parent-managed learner creation). Phone number: adult SMS sign-in via Clerk (production-enabled), mirrored to `user_contact_methods` — adults only, never learners |
| User Content → Photos or Videos | Yes | Homework photos via `expo-image-picker` (`Homework`/`HomeworkSession` screens) |
| User Content → Other User Content | Yes | Tutor/homework conversations, quiz + assessment responses, uploaded IEP documents, in-app messages |
| Health & Fitness / sensitive → Health | Yes (decide wording with legal) | Therapy goals, clinical session records, special-needs/functioning profile (therapist + special-needs surfaces). If not declared under Health, declare under "Other Data Types" — do NOT omit |
| Purchases → Purchase History | Yes | Subscription state (server-verified StoreKit/Play receipts; no card data in the app) |
| Identifiers → User ID | Yes | Account identifiers (AIVO user UUID; Clerk user id linked via `external_id`) — any account-based app collects these; omitting them is a classic follow-up citation |
| Identifiers → Device ID | Yes | APNs/FCM push token (app-scoped, deleted on sign-out) |
| Usage Data → Product Interaction | Yes | Lesson/mastery/progress records powering the adaptive engine and parent reports. **[post-v1] Focus delta — NO collection in the first release** (the feature is unreachable, §0): when Focus ships, Focus session records (session type, protection tier, start/end timestamps, outcome) — AIVO sessions only, never third-party app usage (`docs/focus/privacy.md` §4) |
| Diagnostics → Crash Data | Yes — **NOT linked to identity** | First-party crash reports (`crashReport.ts` → `/api/client-errors`): error name/message/stack, screen id, role label, platform/OS, OTA bundle id. Anonymous by construction (no user/tenant id, no auth header — test-enforced); declare under "Data not linked to you", never under tracking |
| Location, Contacts, Browsing History, Financial Info, Search History, Other Diagnostics (performance/energy) | No | No source of these exists in the dependency list or permissions |
| Screen Time / Family Controls data (AIVO Focus) **[post-v1]** | **No** (and the frameworks are not even linked in the first release, §0) | Parent-picked shielded apps/categories/websites persist ONLY in on-device App Group storage; the server receives `{apps, categories, domains}` **counts** (`FocusCapabilityReport.iosSelection`, test-enforced — `docs/mobile-app/22-ios-family-controls.md`). Do not declare Screen Time collection; state the counts-only design in review notes |

### 2.3 Google Play Data Safety (Play Console → App content) — derived matrix

Same inventory, Play vocabulary. All collection "required", encrypted in
transit (HTTPS-only backends), not shared with third parties, not sold; no
ads SDK. The **data deletion** question must point at the deletion URL —
`https://app.aivolearning.com/delete-account`; the in-app flow behind it is
real (see §4) so "users can request deletion" is answered YES.

| Play category | Collected | Notes |
|---|---|---|
| Personal info → Name, Email address, **Phone number** | Yes | Accounts (adult) + learner profile names; phone number from adult SMS sign-in (Clerk, production-enabled) — optional (email/password remain), adults only, never collected from child users |
| Personal info → User IDs | Yes | Account identifiers (AIVO user UUID, Clerk user id). Collected, not shared; purposes: account management + app functionality |
| Photos and videos → Photos | Yes | Homework photo upload |
| Health and fitness → Health info | Yes | Therapy/clinical records, functioning profile (same wording decision as Apple) |
| Messages → Other in-app messages | Yes | Care-team messaging |
| Files and docs | Yes | IEP document import (teacher/therapist `IepImport`) |
| App activity → Other user-generated content | Yes | Tutor/homework conversations, quiz + assessment responses |
| App activity → App interactions | Yes | Learning progress/mastery. **[post-v1] Focus delta — NO collection in the first release** (§0): when Focus ships, Focus session records (type, tier, timestamps, outcome) — AIVO sessions only |
| App activity → Installed apps | No | **Focus does not change this**: pinning/lock-task manage the AIVO app itself; the device's app list is never read or transmitted (`docs/focus/privacy.md` §5) |
| App info and performance → Crash logs | Yes | First-party, anonymous crash reports (`/api/client-errors`; no third-party SDK). Purpose "App functionality"; collected, NOT shared, not linked to identity; ephemeral processing = No (server logs retain them) |
| Device or other IDs | Yes | Push token (app-scoped); **[post-v1] Focus delta — NOT collected in the first release** (§0): when Focus ships, an opaque learner-device link id for Focus device management |
| Financial info → Purchase history | Yes | Subscription state for the plans (`aivo.pro.monthly` / `aivo.premium.monthly`); **[post-v1]** the Focus add-on is not sold in the first release (§0). Payments handled by Play/App Store/Stripe, never card data in-app |
| Audio → Voice or sound recordings | No | Nothing records audio; the unused `RECORD_AUDIO` permission was removed from `app.json` (resolved BLOCKER) |

### 2.4 Apple privacy manifests (facts, verified in `apps/mobile/node_modules`)

- SDK 54 dependencies ship their own `PrivacyInfo.xcprivacy`, aggregated by
  Xcode at archive into the app's privacy report: `react-native` core
  (`React/Resources/PrivacyInfo.xcprivacy` — required-reasons
  `NSPrivacyAccessedAPICategoryUserDefaults` (CA92.1) and
  `NSPrivacyAccessedAPICategoryFileTimestamp` (C617.1), plus boost/glog/Folly
  third-party manifests), `expo-application`, `expo-constants`,
  `expo-file-system`, `expo-notifications`.
- `expo-secure-store` uses Keychain (not UserDefaults) and needs no
  required-reason entry of its own.
- `apps/mobile/app.json` `ios.privacyManifests` is currently **unset** — the
  aggregation above is expected to cover the app. If the first archive upload
  triggers an ITMS-91053 "missing required reason" email, add exactly the
  flagged category to `ios.privacyManifests` (checklist §2 has the operator
  row). Never pre-declare reasons for APIs the app does not use.

## 3. Target audience and age rating

### 3.1 Apple

- Age-rating questionnaire: educational content, no objectionable material,
  no unrestricted web access, no gambling → expected **4+**.

#### 3.1a "In-App Controls" questionnaire items (rejection 2026-08-12, 2.3.6)

The 2025 questionnaire adds two feature declarations. Version 1.0 (49) was
rejected because they were declared and the reviewer could not find either
mechanism. The truthful answers for this app:

- **Age Assurance → "None".** The app contains no age gate, no birth-date
  field, no age estimation or verification anywhere (verified by source
  sweep). The onboarding grade band ("K–2 (5–7)" …) is a parent-declared
  learning level used for theming/content targeting — it is not asked of the
  child, never verified, and gates nothing. Do not declare it.
- **Parental Controls → "None" for THIS release. [post-v1]** The Focus Center
  (`apps/mobile/src/screens/ParentFocus.tsx` — parent-consented device
  pairing, remote release of a locked session, per-device restriction levels)
  is the feature this declaration described, and it is **not in the first
  release** (§0): no More-menu entry, no Settings row, not navigable. The
  2.3.6 rejection (submission af0f8ba7-0d57-4613-a0d0-ff172d2fc0be) was for
  declaring controls the reviewer could not find — declaring them again while
  the surface is deliberately absent would repeat that rejection exactly.

  The other parent-gated controls DO ship — the **parent-set learner PIN**
  (onboarding PinStep → `setLearnerPin`), the **Privacy center** (COPPA
  consent grant/revoke, data export) and **care-team access management** — but
  they govern AIVO's own experience rather than device usage, and the
  questionnaire item is a feature disclosure, not a rating input. "None" is
  both accurate and the low-risk posture here.

  When the `production-focus-future` profile ships, the Focus Center returns
  to the More menu ("Focus & devices") and Settings ("Parental controls &
  focus") together with this declaration — the row and the feature move as a
  pair, which is the invariant the 2.3.6 rejection taught.
- Note the distinction §5a already draws: marketing/listing copy must still
  never call AIVO "a parental-control app" (it does not manage other apps'
  screen time). That rule is about the app's category claim, not about the
  questionnaire's factual "does the app include parental controls over its
  own experience" item.
- **Kids Category decision (decided 2026-12-05, D2: do not opt in; recorded in
  `docs/release/store-submission-checklist.md` §3):** the app is
  *used by* under-13 learners (PIN profiles under a parent account, COPPA
  consent recorded) but is account-based, parent-managed, and also serves
  four adult professional roles. Kids Category is **opt-in**; opting in
  brings the 1.3/5.1.4 kids rules (no third-party analytics/ads — already
  true; restricted outbound links; stricter review). Not opting in is the
  common posture for parent-managed mixed-audience education apps (the app
  is not *marketed primarily* to kids; sign-up is adult-only). Record the
  decision in the checklist. Either way the COPPA consent flow and the
  absence of tracking SDKs (§2.1) are the compliance substance.

### 3.2 Google Play

- Target audience: declare age groups **including "Under 13"** (learners use
  the app) → the app is a **mixed-audience** app under the Families policy.
- Consequences (all already satisfied by the codebase, keep them true):
  - no ads to children — there are **no ads at all** (§2.1, derived);
  - no AAID/device-identifier collection from children — no analytics SDK;
    push tokens are app-scoped service tokens;
  - age-appropriate content in kid-reachable surfaces — learner surfaces are
    curriculum only; billing/legal/admin surfaces are adult-role gated
    (`packages/nav-registry` role scoping, caregiver nav has no billing);
  - Play "Child safety standards" (CSAE) declaration requires published
    standards + a child-safety contact (operator; legal). Repo anchors: the
    COPPA notice page (`apps/web/src/app/legal/coppa`) and the
    responsible-AI incident intake (`services/responsible-ai-svc/src/routes/incidents.ts`).
- Google Play "Teacher Approved" program is optional and NOT claimed.

## 4. Legal URLs and account deletion

| Purpose | URL | Source |
|---|---|---|
| Privacy policy | `https://app.aivolearning.com/privacy` | `apps/web/src/app/(marketing)/privacy/page.tsx` (+ `/legal/privacy` in-product) |
| Terms of service | `https://app.aivolearning.com/terms` | `apps/web/src/app/(marketing)/terms/page.tsx` (+ `/legal/terms`) |
| COPPA notice | `https://app.aivolearning.com/coppa` | `apps/web/src/app/legal/coppa` + marketing content |
| Account deletion | `https://app.aivolearning.com/delete-account` | `apps/web/src/app/(marketing)/delete-account/page.tsx`, content `src/content/legal/delete-account.md` |

`aivolearning.com` (no subdomain) is the EXTERNAL marketing origin
(`ci/components.json` `hostRoutingExternal`) — this repo serves the pages on
`app.aivolearning.com`. If console entries use the bare domain, the operator
must confirm the marketing origin serves identical documents.

**RESOLVED (was a release blocker) — in-app account deletion works for every
adult account owner.** Users INITIATE deletion themselves, in-app and on the
web, as a durable REQUEST with a disclosed 30-day completion SLA:

- **API**: `POST/GET/DELETE /api/account/deletion-request`
  (`apps/web/src/app/api/account/deletion-request/route.ts`) →
  `apps/web/src/server/services/compliance/accountDeletion.ts`. Create is
  idempotent (one open request per user, DB-enforced), GET returns the open
  request, DELETE self-cancels while still pending. Every mutation lands on
  the tamper-evident audit chain; the requester's learner enumeration is
  recorded so operators process the full account. Learner sessions get a
  clear 403 — learner profiles belong to the parent account.
- **Web UI**: parent Settings → Account → Delete account and
  `/parent/privacy/delete`, both hosting
  `apps/web/src/components/account/AccountDeletionSection.tsx`
  (type-to-confirm via `DestructiveDialog`; the pending state renders only
  from a re-read of GET — never optimistically).
- **Mobile UI**: `apps/mobile/src/screens/Settings.tsx` Delete-account card
  for parent / teacher / therapist / caregiver roles (two-tap confirm,
  pending + cancel, same shared api layer).
- **Storage**: `account_deletion_requests`
  (`packages/db/drizzle/0192_account_deletion_requests.sql` +
  web BFF migration `0047_account_deletion_requests.sql`).
- **AIVO Focus data is in scope**: the erasure workflow deletes the
  learner/tenant-scoped Focus tables with the education record
  (`learner_device_links`, `focus_pairing_codes`, `focus_sessions`,
  `focus_policies`, `focus_release_commands`, `focus_recovery_challenges`,
  `focus_addon_entitlements`); billing records
  (`focus_addon_subscriptions`/`focus_addon_events`) are detached from the
  deleted identity but retained as financial records with opaque external
  refs, and Apple/Google keep their own transaction history under the
  user's store account. Full inventory + retention: `docs/focus/privacy.md`
  §§1–3.

No client-side hard-delete, by design: execution stays with the admin-gated
erasure workflow (per-learner FERPA erasure + `services/data-governance-svc`
deletion pipeline) — school-linked learner records carry district/DPA
governance. Apple 5.1.1(v) and Play's account-deletion policy require a
user-initiated in-app path plus a deletion URL and disclosed timeline, which
this satisfies; `delete-account.md` §1 now describes exactly this flow. The
signed-out email path (`privacy@aivolearning.com`, verified-requester)
remains for users who cannot sign in. The Play data-deletion declaration can
honestly claim a working in-app deletion flow (checklist §4, `DERIVED`).

## 5.0 Paste-ready console notes (updated for the FIRST RELEASE — `initial` scope, §0)

These blocks are the submitted text. They describe **only** what the
first-release binary does: every walkthrough step below must be
reproducible by a reviewer on the submitted build. AIVO Focus is absent
(§0), so no block may mention Focus, "Focus & devices", focus protection
or the add-on price — that is precisely the class of claim that produced
the 2.3.6 rejection.

### Apple — ASC → App Review Information → Notes

> SIGN-IN FOR REVIEW
> - Parent: testparent@aivolearning.com with the password in the credential
>   fields. At sign-in choose email + password — review accounts need NO
>   SMS code and NO one-time code. Same password for the other roles:
>   testteacher@ / testtherapist@ / testcaregiver@aivolearning.com.
> - Child (learner) mode: learner profiles appear on a device after a
>   parent has signed in on it once. Steps: sign in as the parent → More →
>   Settings → Sign out on this device → choose "I'm a learner" → tap
>   "Alex Review" → enter the PIN in the credential notes. Children sign in
>   by profile + PIN only — never email, phone, or password — under
>   parent-created accounts with recorded parental consent (COPPA).
>
> NEW IN THIS VERSION
> - Adult sign-in options: email + password, email code, phone (SMS code),
>   or SSO including Sign in with Apple (also Google/Microsoft). Phone
>   numbers are collected from adults only, never children.
> - Parent controls over the child's AIVO experience: Settings → Learner
>   PIN (the parent sets and changes it), More → Privacy (consent
>   management + data export, including revoking consent), More → Care team
>   (grant/revoke another adult's access to the child). AIVO does not
>   manage other apps or device screen time.
> - Reliability: the post-sign-in error from the previous review is fixed;
>   an issue on one screen no longer blocks the rest of the app. Anonymous
>   first-party crash diagnostics added — no third-party SDKs; crash data
>   is not linked to identity (reflected in App Privacy).
>
> PURCHASES
> - Parent → Billing: AIVO Pro $119 / AIVO Premium $149.99 per learner
>   per month (no provider-side auto-converting trial; optional 30-day no-card
>   non-renewing family trial returns to Free). One subscription covers exactly one learner.
>   All purchases verified server-side; "Restore purchases" on the same
>   screen. The review account already has Premium, so purchasing can be
>   tested with a sandbox account without affecting access.
>
> OTHER
> - No ads, no tracking, no third-party analytics.
> - Universal links: https://app.aivolearning.com/{parent,learner,teacher,
>   therapist,caregiver}. Account deletion: Settings → Delete account, and
>   https://app.aivolearning.com/delete-account.

### Play — App content → App access → instructions

> All features require sign-in. Use testparent@aivolearning.com with the
> provided password; at sign-in choose email + password — review accounts
> need no SMS/one-time code. Other roles, same password: testteacher@,
> testtherapist@, testcaregiver@aivolearning.com.
> Child (learner) mode: learner profiles appear on a device only after a
> parent signs in on it once. Sign in as the parent → More → Settings →
> Sign out on this device → "I'm a learner" → "Alex Review" → the PIN
> provided. Children sign in by profile + PIN only (parent-consented; no
> email/phone collected from children).
> Parent controls over the child's AIVO experience: Settings → Learner PIN,
> Privacy/consent: More → Privacy, care-team access: More → Care team.
> Purchases ride Play Billing: parent → Billing; the review account already
> has Premium; "Restore purchases" re-verifies.
> Adult sign-in also offers phone (SMS code) and Google sign-in — both
> optional, adults only.

### Both stores — "What's new" release notes (≤500 chars, Play-safe)

> - New ways for parents & educators to sign in: email code, phone (SMS
>   code), or Apple/Google/Microsoft — alongside email + password
> - Parent controls in one place: set your child's PIN, manage consent and
>   data export in Privacy, and grant or revoke care-team access
> - Fixed a sign-in error some users saw; if one screen hits a problem,
>   the rest of the app keeps working
> - Reliability improvements + anonymous crash diagnostics (never linked
>   to your identity)

## 5. Reviewer access and walkthrough (paste into both consoles' notes)

Accounts: provisioned by `scripts/ops/provision-review-accounts.mts` (run
against the production DB; see its `.md`). One shared password
(`REVIEW_PASSWORD`, operator-chosen), isolated review tenant, Premium
entitlement, no real learner data. Roles: `testparent@` / `testteacher@` /
`testtherapist@` / `testcaregiver@aivolearning.com`, learner "Alex Review"
(PIN, default `7391` unless rotated).

Suggested reviewer notes text (all routes are real; web paths shown — the
mobile app mirrors them via `packages/nav-registry`):

1. **Parent + Main Brain**: sign in as `testparent@aivolearning.com` with the
   password on file (adult auth is Clerk-hosted now; the email + password
   lane the review credentials use is still first-class — reviewers need no
   OTP and no phone). Home
   `/parent/home` → learner "Alex Review". Main Brain: task centre + build
   watch (mobile screens `ParentBrain`, `BrainCloneWatch`; parent web
   progress `/parent/progress`). The brain visual explains the learner
   personalization; approval actions are parent-gated.
1a. **Parent controls over the child's AIVO experience**: as the parent,
   **More → Privacy** (COPPA consent grant/revoke + data export), **More →
   Care team** (invite/revoke another adult's access to the child), and the
   **parent-set learner PIN** (created in onboarding; the child cannot enter
   their space without it). AIVO does not manage other apps or device screen
   time.

   **[post-v1]** The Focus Center (More → "Focus & devices", web
   `/parent/focus`, mobile screen `ParentFocus`) is NOT in the first release
   (§0) — it has no menu entry and is not navigable in the submitted binary.
   Do not cite it as In-App-Controls evidence and answer Apple's Parental
   Controls item "None" (§3.1a); sending a reviewer to a screen that does not
   open is what produced the 2.3.6 rejection.
2. **Learner + assessments**: sign out → learner sign-in (`/signin/learner`
   on web; "I'm a learner" on mobile) → pick "Alex Review" → PIN. Home
   `/learner`, tutors `/learner/stages`, quizzes `/learner/quizzes`,
   homework `/learner/homework`. During the active window, use an eligible
   test account with guardian consent to check typed coaching. Check for the
   unavailable state outside the window, when an account lacks eligibility or
   consent, and when coaching cannot serve. File reading remains disabled.
   Baseline assessment runs from first-run learner onboarding (screens `Baseline`,
   `BaselineReadiness`, `Assessment`).
   **Device-memory prerequisite (state it in the notes!)**: on mobile the
   learner profile tiles come from device-local family memory written at
   parent sign-in (`familyDevice.ts`), so on a fresh install the reviewer
   MUST sign in as the parent once on that device first — otherwise the
   learner picker is honestly empty ("No learner profiles on this device
   yet").
3. **IEP (special education)**: as the parent, `/parent/learners/<id>/iep`
   (mobile `ParentIepReview`, `IepLiving`); as `testteacher@` `/teacher/iep`;
   as `testtherapist@` therapy goals + session notes (therapist home). The
   therapist account holds a full clinical access grant.
4. **Caregiver**: `testcaregiver@` → `/caregiver` dashboard + `/caregiver/brain`
   (read-mostly scope; no billing surfaces — intentional role scoping).
5. **Billing / IAP**: as the parent open Billing (mobile Billing screen;
   web `/parent/billing/upgrade`). Products: `aivo.pro.monthly` ($119/learner/mo),
   `aivo.premium.monthly` ($149.99/learner/mo), per-learner (`trialDays: 0` on
   paid checkout; optional 30-day no-card non-renewing family trial returns to
   Free). Purchase is
   verified server-side before entitlement. **Restore purchases** button on
   the same screen re-verifies existing store transactions
   (`/api/billing/apple/restore` / `/api/billing/google/restore`). The
   review account already has Premium (seeded server-side), so purchase can
   be tested with a sandbox/license-tester account without affecting access.
6. Deep links: `https://app.aivolearning.com/{learner,parent,teacher,therapist,caregiver,quiz,assessment,…}`
   open the app (Universal Links / App Links; association files served at
   `/.well-known/`).

## 5a. AIVO Focus add-on (`aivo.focus.monthly`) — reviewer notes  **[post-v1]**

> **NOT FOR THIS SUBMISSION.** AIVO Focus is excluded from the first release
> (§0): the product is not created in either console, the screen is
> unreachable, and none of the copy below may appear in the listing, the
> screenshots or the reviewer notes. This section is retained for the
> `production-focus-future` release, where it becomes live again unchanged.

What the reviewer sees (when Focus ships): an **optional, per-learner add-on** presented as
"AIVO Focus — distraction-free learning". It renders as an add-on card
separate from the plan tiers (never a fourth plan), priced from the store's
localized price on the store rails (catalog source of truth:
`packages/billing-entitlements/src/addons.ts` ADDON_CATALOG — USD
$9.99/learner/month, `trialDays: 0`, no trial). Purchasing Focus never
changes the learner's base plan or any learning content, and cancelling
either side never cancels the other. On Apple, `aivo.focus.monthly` lives in
its **own subscription group**, so it can never present as an
upgrade/downgrade of Pro/Premium.

Points to state in both consoles' review notes:

- **Parent-consented device features, honest about protection levels.** All
  Focus device features are configured and consented to by the parent
  (adult-role gated); the child never self-enrolls. The app is explicit
  about what each device can actually do and never overclaims: an AIVO Pad
  or a school-managed (Android Enterprise) device can fully lock to AIVO; a
  standard Android device uses **screen pinning** (labelled as exitable via
  the device's own unlock — never called a full lock); iOS uses Apple's
  **Screen Time / Family Controls shields** on parent-chosen apps (chosen
  app identities stay on-device; the server only sees counts); on any other
  setup, "Focus Guard" protects only the AIVO app itself. "Device locked"
  wording appears ONLY for the verified lock-task tiers.
- **Not a parental-control app.** Focus protects AIVO learning sessions
  only; it does not manage other apps' screen time, filter the web, or
  track location. Emergency exit, breaks, read-aloud, and accessibility
  tools are never blocked, and the emergency path needs no adult approval.
- **Restore behavior.** The same Restore purchases button as the plans
  covers Focus on both rails: iOS `POST /api/billing/apple/restore`,
  Android `POST /api/billing/google/restore` — entitlement is always
  server-verified before any grant, and an empty restore shows a neutral
  "no purchase found" card, never an error.
- **Manage/cancel.** Focus is managed and cancelled on its purchase rail:
  the App Store subscription sheet (iOS), Google Play subscriptions
  (Android), or aivolearning.com billing settings (web/Stripe). Cancelling
  Focus is independent of the base plan; access continues to the end of the
  paid period. For the future release, Focus is planned to come with the
  Aivo Pad at no extra charge.

## 6. AI-generated content and child-safety disclosures

Facts to put behind the Play "AI-generated content" declaration and Apple
review notes:

- The approved extension ends December 19, 2026 (UTC, inclusive) and covers
  the legacy hosted fallback. Confirm the deployed cutoff for the candidate
  before preparing these disclosures. During its active window, eligible
  test accounts with guardian consent can use server-side lesson generation
  and typed homework coaching. Other accounts receive authored curriculum
  content and the Homework Helper unavailable state. Photo and PDF reading
  remains disabled. Tutor and assessment assistance is subject to server-side
  safety and consent gates. The mobile app renders server responses.
- Guardrails are code, not policy prose: `services/responsible-ai-svc`
  (policy catalog `policies.ts`/`policy.ts`, runtime evaluation
  `evaluate.ts`, incident intake `incidents.ts`, parent **opt-outs**
  `optouts.ts`, usage accounting `usage.ts`); release-blocking gates
  `scripts/check-main-brain-invariants.mjs` (Main Brain language + governance
  invariants), `scripts/check-adaptive-no-bypass.mjs`,
  `scripts/check-model-scorecards.mjs`, and the sealed agent-certification
  scorecard bound into every release manifest
  (`scripts/ci/verify-release-manifest.mjs`).
- Child-safety reporting path for the CSAE declaration: responsible-AI
  incidents intake + the operator's published standards (checklist §3 row).
- User-generated content exposure is limited to care-team messaging and
  homework uploads inside a family/school tenant — there is no public UGC,
  no stranger contact surface.

## 7. Store submission evidence loop

After `eas submit` (`.github/workflows/mobile-release.yml`), record:

- `IOS_SUBMISSION_ID` / `ANDROID_SUBMISSION_ID` (also accepted as
  `IOS_STORE_SUBMISSION_ID` / `ANDROID_STORE_SUBMISSION_ID`), and
- `MOBILE_RELEASE_EVIDENCE=<path to the mobile-release-evidence.json
  artifact>` (produced by `scripts/ci/assert-eas-release.mjs`, uploaded by
  mobile-release.yml, retention 400d)

into `pnpm readiness:ops-report` — the generated report then carries build
IDs, submission IDs, and this checklist's status counts (pending rows are
surfaced as pending, never as passes).
