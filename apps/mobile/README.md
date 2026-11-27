---
status: current
owner: mobile-team
last_verified: 2026-11-27
---

# AIVO Mobile — super-app (phone + tablet)

A single, role-gated React Native / Expo app (learner · parent · teacher ·
caregiver · therapist) per ADR 0020, recreating `designs/MobileApp.dc.html`
(phone) and `designs/MobileAppTablet.dc.html` (tablet).

- **Phone** → fixed header, scrolling content, floating **bottom tabs** + a
  **nav sheet** (the "More" menu).
- **Tablet** (`width ≥ 900`) → landscape **nav rail** + top bar + roomier panes.

Real authentication drives the shell: adults sign in through Clerk (`dual` mode
in `eas.json`, with legacy fallback via deep link) and learners sign in via
profile + server-verified PIN (`POST /api/auth/pin-login`).

## Reuses the web contract — one source of truth

This app does **not** fork the data layer. Babel `module-resolver` + Metro
`watchFolders` alias the repo root so it imports the exact same modules the web
app uses:

| alias        | resolves to            | purpose                                  |
| ------------ | ---------------------- | ---------------------------------------- |
| `@/*`        | `../../apps/web/src/*` | `lib/api`, `lib/contracts`, `useResult`  |
| `@messages`  | `../../apps/web/messages` | the 10-locale i18n catalog (`en`, `es`, `fr`, `de`, `pt`, `zh`, `ja`, `ko`, `ar`, `hi`) |
| `@assets`    | `../../apps/web/public/assets` | shared mascot / logo images       |
| `@mobile/*`  | `./src/*`              | this app's own code                      |

`src/shared.ts` is the single choke-point re-exporting `@/lib/api`, `useResult`
and the contract types. Learner tutoring also imports the shared
`@/lib/tutor-stage/useBeatRunner`, so web and mobile submit to the same lesson
session, beat telemetry, completion, and brain-turn APIs.

Workspace imports also need source aliases in `babel.config.js` and matching
`tsconfig.json` paths, including transitive imports such as
`lesson-shell` -> `@aivo/pedagogy`. This standalone npm app cannot rely on
pnpm workspace links or prebuilt package outputs on EAS. The alias regression
test covers the shared lesson selector and pedagogy sources as well as mobile
sources; validate both Android and iOS production bundles when adding shared
runtime dependencies.

`next-intl` is web-only, so `src/i18n.tsx` is a tiny ICU-lite shim with the same
surface the components rely on — `useTranslations(ns)` → `t(key, vals)` +
`t.raw(key)` — reading the shared web catalogs plus `src/messages/*.json` mobile
overlays. Missing locale keys fall back to English per key. The mobile-only
overlays (`mobileAccessAndIep`, `mobileAdultJourney`, `mobilePreparation`) ship
in all ten locale files; the web catalog audit does not scan overlays, so keep
their locale files in step with `en.json` when adding keys. Copy that comes from
the shared `@aivo/adult-journeys` and `@aivo/prelearner` packages resolves
through the web catalog's `adultJourneys` and `assessmentEcosystem` namespaces
via a `Translate` function each host injects (see those packages' `ui.ts` /
`types.ts`), so the same screens localize on web and mobile.

## States & accessibility

Every data surface runs through `useData` (`src/useData.ts`) and renders
loading / empty / error via the in-app **scenario toggle** in the nav sheet
(mirrors `NEXT_PUBLIC_MOCK_SCENARIO` on web). Locked tutor stages and the
caregiver's parent-only areas render `PermissionDenied`. The mascot `Bob`
animation honors the OS "reduce motion" setting (WCAG 2.2).

Wired to real `lib/api`: learner **Stages** (`listTutorsForLearner`, locked
entitlements), **TutorStage** (`startLessonSession`, `advanceBeat`,
`completeLessonStageSession`, `tutorTurn`), and the **invitation** accept flow
(`screens/AcceptInvite` → token/(role, learner)-scoped `acceptInvite` / `declineInvite`).
Adult role pages are driven by the shared
`mobile.pages.*` catalog through the same stateful pipeline.

## Run

```bash
cd apps/mobile
npm install
npm start          # Expo dev server — press i / a / w, or scan the QR
npm run typecheck  # tsc --noEmit
```

> Verified in this repo with `tsc --noEmit` (clean) and a full Metro bundle
> via `npx expo export -p ios` (resolves the cross-package `@/lib` imports and
> shared assets). Running on a simulator/device additionally needs the native
> toolchain, which isn't available in the cloud build environment.

## Language E2E reliability

Language E2E flows must reveal save receipts after a locale change: translated
settings above the language card can move it out of view. Center interface-row
targets clear of the fixed tab bar, use `more-item-settings` across locales,
and restore the account language in `onFlowComplete`, even after navigation
drift. The flow-contract tests cover these guards; device runs remain required
for certification.

## Deployment & OTA updates

CI/CD runs from [`.github/workflows/mobile.yml`](../../.github/workflows/mobile.yml):
every push/PR is typechecked + bundle-checked, and every push to `main` ships an
**over-the-air (EAS Update)** to installed apps — the "push a fix → the app
updates" path. Native/SDK changes need a manual native build (they can't go OTA).

See **[`DEPLOYMENT.md`](./DEPLOYMENT.md)** for the full flow, the versioning /
version-tag model, and the one-time setup (`EXPO_TOKEN`, `eas init`,
`EXPO_PUBLIC_API_URL`).

## Clerk adult authentication (ADR 0022)

Adults can authenticate through **Clerk**; learners keep the PIN flow
byte-identical in every mode. Two build-time env vars control it (both read in
`src/authProvider.ts`, both also declared per-profile in `eas.json`):

| var | values | behavior |
| --- | ------ | -------- |
| `EXPO_PUBLIC_AUTH_PROVIDER` | `legacy` \| `dual` \| `clerk` | Anything else (typo/unset) = `legacy`. `dual`/`clerk` render the Clerk adult flow (`src/screens/ClerkAuth.tsx`); in `dual` the classic password card stays reachable via the `aivo://signin?method=legacy` deep-link door. |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_test_…` / `pk_live_…` | Clerk **publishable** key (public by design). Non-`pk_` values are refused and the app runs as legacy. The Clerk **secret** key (`sk_…`) must never appear anywhere in this app. |

`eas.json` configures `EXPO_PUBLIC_AUTH_PROVIDER: "dual"` on the production
profile, while omitting the live Clerk publishable key from Git — the real
`pk_live_…` value comes from an EAS environment variable of the same name
(dashboard-managed, never committed).

How a Clerk session works here (`src/auth.ts` + `src/clerkExchange.ts`):

1. The Clerk flow (email/SMS code, social via `useSSO`, migrated password,
   MFA) establishes a **Clerk** session; `@clerk/expo/token-cache` keeps the
   client JWT in expo-secure-store.
2. The exchange interstitial POSTs the Clerk token to
   `/api/auth/clerk/exchange` (BFF passthrough). The AIVO access token + user
   land under the SAME SecureStore keys every legacy path uses, plus
   `aivo.authProvider = "clerk"`. **No refresh token is stored** — renewal is
   re-exchange, and `ensureFreshToken()` routes there automatically (cold
   start, foreground, 401 recovery all share one single-flight exchange).
3. `signOut()` clears the AIVO session **and** ends the Clerk session through
   the registered bridge callback (`src/components/ClerkBridge.tsx`).

**Clerk Dashboard (native) setup:** register the OAuth redirect URL
`aivo://sso-callback` under Native applications, with the iOS bundle id
`com.aivolearning.aivo` and Android package `com.aivo.mobile` — the
Google/Apple/Microsoft hand-off returns through `expo-auth-session` on that
scheme. Deep links: `aivo://signin` (context only: `?plan`, `?method=legacy`)
and `aivo://invite/<token>` (invitation acceptance).
