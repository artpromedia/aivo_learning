# AIVO Mobile — super-app (phone + tablet)

A single, role-gated React Native / Expo app (learner · parent · teacher ·
caregiver · therapist) per ADR 0020, recreating `designs/MobileApp.dc.html`
(phone) and `designs/MobileAppTablet.dc.html` (tablet).

- **Phone** → fixed header, scrolling content, floating **bottom tabs** + a
  **nav sheet** (the "More" menu).
- **Tablet** (`width ≥ 900`) → landscape **nav rail** + top bar + roomier panes.

The role switcher above the device chrome is a demo affordance (Phase 1 has no
real mobile auth); in production the signed-in user's role drives the shell.

## Reuses the web contract — one source of truth

This app does **not** fork the data layer. Babel `module-resolver` + Metro
`watchFolders` alias the repo root so it imports the exact same modules the web
app uses:

| alias        | resolves to            | purpose                                  |
| ------------ | ---------------------- | ---------------------------------------- |
| `@/*`        | `../../apps/web/src/*` | `lib/api`, `lib/contracts`, `useResult`  |
| `@messages`  | `../../apps/web/messages` | the `en.json` i18n catalog            |
| `@assets`    | `../../apps/web/public/assets` | shared mascot / logo images       |
| `@mobile/*`  | `./src/*`              | this app's own code                      |

`src/shared.ts` is the single choke-point re-exporting `@/lib/api`, `useResult`
and the contract types. Learner tutoring also imports the shared
`@/lib/tutor-stage/useBeatRunner`, so web and mobile submit to the same lesson
session, beat telemetry, completion, and brain-turn APIs.

`next-intl` is web-only, so `src/i18n.tsx` is a tiny ICU-lite shim with the same
surface the components rely on — `useTranslations(ns)` → `t(key, vals)` +
`t.raw(key)` — reading the same catalog. Mobile copy lives under the `mobile.*`
namespace in `messages/en.json`.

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

## Deployment & OTA updates

CI/CD runs from [`.github/workflows/mobile.yml`](../../.github/workflows/mobile.yml):
every push/PR is typechecked + bundle-checked, and every push to `main` ships an
**over-the-air (EAS Update)** to installed apps — the "push a fix → the app
updates" path. Native/SDK changes need a manual native build (they can't go OTA).

See **[`DEPLOYMENT.md`](./DEPLOYMENT.md)** for the full flow, the versioning /
version-tag model, and the one-time setup (`EXPO_TOKEN`, `eas init`,
`EXPO_PUBLIC_API_URL`).
