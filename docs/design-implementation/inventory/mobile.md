# Mobile App Inventory — `apps/mobile` (AIVO-LEARNING-ENTERPRISE-READY)

Date: 2026-08-25. All paths repo-relative unless absolute.

## 1. Overview / structure

Expo SDK ~54 / React Native 0.81.5 / React 19.1.0 app, **npm-standalone** (NOT in `pnpm-workspace.yaml`; `npm ci` inside `apps/mobile`). Entry: `apps/mobile/index.js` → `registerRootComponent(App)` from `apps/mobile/App.tsx`. Package name `aivo-mobile`, appId `com.aivo.mobile` (from `app.json`, asserted by the Maestro audit).

Top-level layout:

- `apps/mobile/App.tsx` — the whole shell: provider stack, deep-link router, `LearnerApp` + `AdultApp` screen switches (no react-navigation; a hand-rolled pure nav-stack model).
- `apps/mobile/src/screens/` — 78 screen files (list in §8).
- `apps/mobile/src/navigation/` — `navState.ts`, `destinations.ts`, `destinationContracts.ts`, `navBadges.tsx`.
- `apps/mobile/src/routeParity.ts` — the web↔mobile route parity tables + `RouteIntent` contract (ADR 0021).
- `apps/mobile/src/components/` — shared UI (`ui.tsx`, `chrome.tsx`, `navchrome.tsx`, `lessonShell.tsx`, `explainerShell.tsx`, plus `auth/`, `billing/`, `home/`, `onboarding/`, `stage/`).
- `apps/mobile/src/lib/` — client libs (IAP/Play billing, outboxes, offline, secureStorage, `lib/api/iepCanonical.ts`).
- `apps/mobile/src/focus/` — AIVO Focus device agent (session machine, guard, contract).
- `apps/mobile/src/lessonLock/` — Android lesson-lock (device-admin) controller/provider.
- `apps/mobile/modules/` — local native Expo modules: `aivo-focus` (iOS Screen Time / DeviceActivity, Swift) and `lesson-lock` (Android device-admin, Kotlin).
- `apps/mobile/plugins/` — config plugins `withAivoFocus.js`, `withLessonLock.js`, `withFmtXcodeCompatibility.js`.
- `apps/mobile/.maestro/` — E2E flows (§6).
- `apps/mobile/scripts/` — audit + e2e-plan scripts (§5).
- Docs: `apps/mobile/README.md`, `WIRING_PLAN.md`, `DEPLOYMENT.md`, `.maestro/README.md`.

### Provider stack (App.tsx, outer→inner)
`SafeAreaProvider` → `LocaleProvider` (locale persisted via expo-secure-store under `LOCALE_STORAGE_KEY` from `@aivo/i18n-contract`) → `MaybeClerkProvider` (mounts `ClerkProvider` only when `clerkEnabled() && clerkPublishableKey()`, ADR 0022) → `AppProvider` (`src/AppContext.tsx`) → `ClerkSessionBridge` → `ErrorBoundary` → `FocusDeviceAgentProvider` → `Shell`. Learner branch additionally wraps `NavBadgeProvider` → `LearnerProfileProvider` → `SwitchScanProvider` → `LessonLockProvider` → `LearnerApp`. Adults: `NavBadgeProvider` → `AdultApp`. Crash pipeline: `installGlobalErrorReporter()` (`src/crashReport.ts`) at module load; per-screen `ScreenBody` = `ErrorBoundary key={screen} scope={screen}`.

## 2. Navigation

**Model** (`src/navigation/navState.ts`, pure/no-React): `NavState = { trail: string[], stacks: Record<string, NavEntry[]> }`. `NavEntry = { screen, detail: DetailRef|null, stageTutor: string|null, intent: RouteIntent|null }`. Exports: `initialNavState`, `activeDestination`, `currentEntry`, `canGoBack`, `navigate(state, screen, topLevel, options)` (modes `push|replace|reset`, plus `preserveStack` seed-parent semantics — ADR 0021 R4), `goBack`, `pruneForRole`, `serializeNav`/`deserializeNav` (persisted `v:2` with per-entry RouteIntent; any invalid intent rejects the whole restore → role home).

**Role destination sets** (`src/navigation/destinations.ts`): `topLevelScreens(role)`, `contextualScreens(role)`, `isNavigable(role, screen)`. Top-level = `nativeDestinations(navRole).map(d => d.mobileScreen)` from `@aivo/nav-registry`; contextual = remaining `WEB_TO_MOBILE_ROUTE_PARITY` mobileScreens + hardcoded `FLOW_SCREENS` per role (e.g. learner: `stage, tutor, complete, tasks, play, badges, gradebook, link-recovery`; parent: `onboarding, assessment, learner-detail, brain-clone-watch, brain, change-password, billing, link-recovery`; teacher/therapist add `iep-living, iep-create, iep-import, learner-work, adaptive`, teacher also `provision`).

**Deep links** (App.tsx `Shell`): one `handleLink` for cold-start URL, `Linking` events, and push taps (`attachNotificationTapHandler` from `src/push.ts`). `parseDeepLink` (`src/linking.ts`) → special cases (`accept-invite` token, `reset-password?token`, `aivo://signin` hint via `pushSignInLinkHint`, foreign hosts → OS browser after Focus-guard `interceptNav`) → `resolveDeepRoute(role, segments, {query, fragment, source})` from `routeParity.ts`. Fail-closed: `wrong_role`/`unsupported` → the `link-recovery` screen (`src/screens/LinkRecovery.tsx`), never another role's surface. Pre-auth links are held (`setPendingDeepLink`, persisted single-use in `src/pendingLink.ts`) and replayed post-sign-in; invite tokens take precedence (`route_intent_dropped` telemetry via `src/navTelemetry.ts` `emitNavEvent`, rungs P1/P2).

**Route intents** (`src/routeParity.ts`): `RouteIntent` = `{ v:1, canonicalPath, role, screen, params, query, fragment, subview, mode, learnerContext, parentDestination, source, receivedAt }`; sources: `nav | internal_link | email | push | universal_link | custom_scheme`. Also exports `resolveDeepRoute`, `isValidRouteIntent`, `navIntent`, `routeIntentKey`, `MOBILE_PARITY_ROLE_ORDER`. Screens consume intents via `useRouteIntent(screen)` (`src/AppContext.tsx:639`) and a consumed-once variant.

**Chrome**: `BottomTabs`, `NavSheet` (More), `NavRail` (tablet ≥820px) from `src/components/navchrome.tsx`; `BackButton`, `NavGuardDialog` from `src/components/NavChromeBits.tsx`; badges via `src/navigation/navBadges.tsx` (`NavBadgeProvider`). Tab/menu items generated in `src/nav.ts` (`NAV`, `navFor(role)`) from `@aivo/nav-registry` (`nativeDestinations`, `phoneTabs`, `moreMenu`) — nothing hand-maintained.

**Screen routing switch**: `LearnerApp` (App.tsx:148) switches on screen ids: `tutors|stages, rewards, calm, play, badges, gradebook, homework, homework-session, classwork, classwork-item, quizzes, settings, special-needs, surfaces, stage|tutor, complete|tasks, link-recovery`, default `LearnerHome`. `AdultApp` (App.tsx:275) is a role-gated ternary chain over ids: `accept-invite`(pendingInviteToken), `assessment`, `onboarding`(parent), `link-recovery`, `learner-detail`, `learner-edit`(parent), `brain-clone-watch`, `brain`(parent|caregiver), `brain-profile`(parent), `adaptive`(teacher|therapist), `care-team`, `readiness`(parent), `baseline`(learner), `billing`, `parent-focus`(parent|caregiver), `change-password`, `settings`, `messages`, `resources`, `resource-detail`, `sessions`, `session-review`(parent), `notifications`, `privacy`(parent), `progress`, `learner-work`, `calendar`, `access`, `assignments`, `goals`, `reports`, `home|learners|students|clients`, `iep-review`(parent), `provision`(teacher), `classroom-sync`(teacher), `parent-classwork`, `gradebook`(teacher), `quizzes`(teacher), `iep`, `iep-living|iep-create|iep-import`(teacher|therapist), `syllabus`(teacher), `calendar`(teacher/therapist), `notes`(therapist); unmatched → the role's real home (no generic fallback).

## 3. Shared contracts consumption

Babel `module-resolver` aliases (`apps/mobile/babel.config.js`) — mobile sits outside the pnpm workspace, so every workspace package is aliased to **source**:
- `@/` → `../../apps/web/src` — the entire web data layer is reused. `src/shared.ts` is the choke point: `export * as api from "@/lib/api"`, `useResult` from `@/lib/api/useResult`, and all wire types from `@/lib/contracts/types` (Role, Learner, BillingState, TeacherGradebook, QuizForTaking, …).
- `@messages` → `apps/web/messages` (i18n catalog; `en.json` is what the Maestro copy audit checks against), `@assets` → `apps/web/public/assets`, `@mobile` → `./src`.
- `@aivo/nav-registry` → `packages/nav-registry/src/index` — `NAV_REGISTRY` (61 destination rows), `nativeDestinations`, `phoneTabs` (exactly-4-by-construction), `moreMenu`, `destinationByScreen`, `destinationForPath`, `ROUTE_ALIASES`; `NavDestination` fields include `id`, `route`, `mobileScreen`, `labelKey`/`nativeLabelKey`, `icon`/`nativeIcon` (→ `ICON_PATHS` in `src/icons.tsx`), `capability`, `learnerScoped`, `priority` 0|1|2, `phoneTab` 1–4|null, `deepLink`, `badgeSource` (`messages.unread | notifications.unread | iep.tasks | attention.count | notes.due`), `platform`, `exception`.
- `@aivo/design-tokens` → `packages/design-tokens/src/index` (§4).
- `@aivo/i18n-contract`, `@aivo/security/password-policy-shared`, `@aivo/billing-entitlements`, `@aivo/content-pack` (subpaths only — bare index pulls node:crypto), `@aivo/stage-engine`, `@aivo/lesson-shell`, `@aivo/lesson-media`, `@aivo/scratch-pad`, `@aivo/aac-bridge`, `@aivo/accessibility-contract`, `@aivo/identity-display`, `@aivo/state-contract`, `@aivo/iep-contracts` (types entry only, never `/schema` Zod).

**Route parity tables** (`src/routeParity.ts`): `WEB_TO_MOBILE_ROUTE_PARITY: Record<AppRole, Record<string, MobileRouteParity>>` — 124 `mobileScreen` rows across 5 roles; row shape `{ mobileScreen, component, subview?, mode?, queryKeys?, fragments? }`; dynamic web segments kept as literal `[param]` (e.g. parent `"learners/[learnerId]/sessions/[sessionId]"` → `session-review`/`SessionReview`; learner `"stage/[tutorId]"` → `stage`/`TutorStage` with `queryKeys:["mode"]`). `GLOBAL_ROUTE_PARITY` covers `quiz/[id]`, `accept-invite`, `welcome/[token]`, `invite/[token]`, `reset-password`, `assessment/[learnerId]`, `profile-review/[learnerId]`.

**Destination contracts** (`src/navigation/destinationContracts.ts`): `DESTINATION_CONTRACTS` — per-component declaration of `consumes` (dynamic params), `optionalQuery`, `fragments`, `subviews`, and `evidence` (literal source substrings a strict audit greps for). 24 contracts: LearnerDetail (consumes `learnerId`; fragments incl. `recommendations`→brain alias; subviews `overview,goals,progress,curriculum,brain,team,homework,gradebook`), EditLearner, ResourceDetail(`slug`), HomeworkSession(`assignmentId`), ClassworkItem(`itemId`), ParentClasswork, TutorStage(`tutorId`, query `mode`), Quizzes/TeacherQuizzes(`id`), Billing(query `learnerId,plan`), ParentFocus(query `learner`), Settings(query `tab`; subviews `billing,notifications,team,account`), ParentBrain, ParentBrainProfile(query `change`), BrainCloneWatch, BaselineReadiness, CareTeam, LearnerWork, SessionReview(`learnerId`+`sessionId`, verifies `summary.learnerId !== learnerId`), GuardianProgress, ParentIepReview, BrainInsights, Assessment, AcceptInvite(`token`), ResetPassword.

## 4. Design tokens

Single source: `packages/design-tokens/tokens.json` → generated `packages/design-tokens/src/generated/tokens.ts` exporting `NATIVE_TOKENS`, `WEB_VARS`, `ADMIN_TOKENS`, `BREAKPOINTS` (rebuild: `pnpm --filter @aivo/design-tokens build`). Web consumes `tokens.css`; mobile consumes the module via `apps/mobile/src/theme.ts`:
- `C = NATIVE_TOKENS.color` — learner palette (`bg #F4F1FA`, `ink`, `primary #7C3AED`, `primaryWash`, `teal`, …) + adult slate set (`slateBg`, `slateSurface #F8FAFC`, `slateInk`, `slateMuted`, `slateBorder`), status washes (`successWash*`, `dangerWash*`, `warnWash*`), `badge`.
- `ART = T.illustration` (artwork palette), `EXPLAINER = T.explainer` (ADR 0017 stage palette), gradients `GRADIENT`, `GRADIENT_CTA`, `HERO_WASH`, `HOMEWORK_WASH`, `JOURNEY_WASH`.
- `FONT = T.font` — **inverted naming vs web**: `heading`/`headingMd` = Fredoka_700Bold/600SemiBold; `body`/`bodyBold`/`bodyMd` = Quicksand (LEARNER face); `adult`/`adultBold`/`adultExtraBold`/`adultMd`/`adultRegular` = Nunito (ADULT face). Fonts loaded via `useFonts` + `@expo-google-fonts/{fredoka,quicksand,nunito}` in App.tsx.
- `TYPE_MIN = T.type` (nav labels ≥11sp), `TARGET = T.target` (48dp; learner tabs 56dp), `RADIUS` (sm 8, md 12, lg 16, xl 18…), `SPACE`, `shadow()`/`shadowPurple()` from `T.elevation`, `useResponsive()` (tablet = width ≥ 820), `ROLE_BADGE`, `ROLE_AVATAR_BG`, `TUTOR_COLOR`, `tagStyle()`, `iconTint()`, `avatarBg()`, `kpiColor()`.
- `src/tierTheme.ts` — learner age-tier themes (`TierId = early|middle|high`: Soft Meadow / Study Treehouse / Focus Studio) + functioning-level density/motion/hit-target adaptation; exempt (with theme.ts) from the raw-colour audit.

## 5. Tests + audit scripts (apps/mobile/package.json)

- `npm test` = `node --experimental-strip-types --test "src/__tests__/**/*.test.ts"` — 56 pure-logic/contract suites on Node's native runner, zero extra deps (nav-state, route-parity-runtime, route-intent-lifecycle, nav-registry-parity, e2e-coverage — asserts every role's Maestro coverage goes past sign-in; e2e-plan, read-parity, linking, jwt, focus-*, lesson-lock-*, google-play-billing, iap-adapter, store-identity, clerk-*, i18n-format, metro-singleton-resolution, …).
- `npm run test:components` = `jest --config jest.config.cjs` — 25 RTL component suites in `src/__tests__/components/*.test.tsx`. Harness: jest 29.7 + `jest-expo` ~54 + `@testing-library/react-native` 13 + react-test-renderer 19.1.0. `jest.config.cjs` extends the jest-expo preset's `moduleNameMapper` (pins `react`, `react-native`, `@babel/runtime`, `expo/virtual/env` to mobile's node_modules; strips ESM `.js` extensions for workspace TS). `jest.setup.ts` raises RNTL `asyncUtilTimeout` to 10s and mocks `expo-secure-store`, `expo-linear-gradient`, `expo-file-system/legacy` (in-memory), `expo-notifications`; `@/lib/api` is mocked per-test with fixtures.
- `npm run audit:copy` = `node scripts/audit-hardcoded-copy.mjs` — fails on hardcoded user-visible copy: literal text inside `<Text>` (incl. mixed content and rendered ternary literals), and English literals in `accessibilityLabel, accessibilityHint, placeholder, label, title, body` props. Allowlist: `AIVO, AIVO Learning, IEP, PIN, OK, SOAP, XP, AAC, Pro, Free, Premium`; skips `__tests__`. `--json` supported.
- `npm run audit:design` = `node scripts/audit-design-tokens.mjs` — two blocking rules: (1) `learner-face-on-adult-surface` — a line using `C.slate*` must not use `FONT.body|bodyBold|bodyMd` (adult surfaces use `FONT.adult*`); (2) `raw-colour` — no hex literals outside `src/theme.ts`/`src/tierTheme.ts` except pure `#fff`/`#000`.
- `npm run audit:e2e` = `node scripts/audit-maestro-flows.mjs && node scripts/lint-maestro-tags.mjs`.
  - `audit-maestro-flows.mjs`: (1) COPY DRIFT — every literal a flow asserts must resolve into `apps/web/messages/en.json` (one-way containment, `{var}` holes stripped; regex-ish assertions reported "unverifiable"); (2) CREDENTIALS — no hardcoded emails/passwords (must be `${MAESTRO_*}`); (3) APP ID — each flow's `appId` matches `app.json`'s `expo.android.package`.
  - `lint-maestro-tags.mjs`: every `deeplink`-tagged flow must declare exactly one transport tag — `custom-scheme` (aivo://), `universal-link` (https), `real-device` — and the links it opens must match the transport.
- Also: `typecheck` (tsc --noEmit), `export:store` (store assets via sharp), `build:web` (expo export web).

## 6. Maestro / E2E

`apps/mobile/.maestro/config.yaml` scopes runnable flows to `flows/*.yaml`; `helpers/` (runFlow-only): `adult-sign-in.yaml`, `adult-sign-in-in-place.yaml`, `learner-sign-in.yaml`, `clerk-back-to-start.yaml`, `legacy-door.yaml`. Flows drive a real EAS-built binary against a real backend (staging `https://staging.aivolearning.com`); credentials/fixtures come from `MAESTRO_*` env vars (parent/caregiver/teacher/therapist creds, learner name + 4 PIN digit vars, `MAESTRO_LEARNER_ID`, `MAESTRO_PRO_SUBJECT`, `MAESTRO_INVITE_TOKEN`, foreign-tenant leak markers, `MAESTRO_CLERK_EMAIL`/`MAESTRO_CLERK_OTP`).

47 flows in `.maestro/flows/`: logins ×5 roles; role journeys (teacher-journey, therapist-journey, caregiver-journey, parent-learner-switch, parent-pro-subject-selection, parent-focus-center); deeplink suite (deeplink-back-restores-context, -billing-upgrade-context, -held-through-relaunch, -held-through-signin, -homework-assignment{,-scheme}, -learner-quiz-{cold,cold-scheme,warm}, -multichild-pin-handoff, -parent-curriculum-tab, -parent-edit-form, -resource-slug, -stage-homework-mode, -wrong-role-recovery, push-deeplink-open); Clerk suite (clerk-adult-signin, -email-wrong-code, -identity-review, -learner-toggle, -navigation-back, -password-escape, -start-methods); negative/RBAC (rbac-learner-denied-parent-billing, cross-tenant-denial, caregiver-restricted-section); billing (billing-play-lifecycle, billing-play-no-stripe, billing-restore-empty); lesson (learner-lesson-lock, learner-lesson-complete, lesson-explainer-preview); misc (android-back-navigation, offline-resume, onboarding-school-*).

CI planning: `scripts/e2e-plan.mjs` (unit-tested by `src/__tests__/e2e-plan.test.ts`) computes event→platform→suite→tag matrices for `.github/workflows/mobile-e2e.yml`; `IOS_EXCLUDED_TAGS = [android, android-only, universal-link, real-device, clerk-live-network]`; zero-flow plans fail. `scripts/maestro-fixture-manifest.mjs` derives required `MAESTRO_*` vars per selected flow (transitively through runFlow) for the CI seed preflight. Workflows: `mobile.yml` (typecheck, `npm test`, `test:components`, `audit:copy`, `audit:design`, `audit:e2e`, OTA-safety check, `expo export`, EAS update/build), `mobile-build.yml`, `mobile-e2e.yml`, `mobile-release.yml`.

## 7. Repo-root parity/audit scripts (package.json)

- `mobile:parity:strict` = `scripts/check-mobile-parity-strict.mjs`. Checks per role: **P1 missing_dynamic_route** (every dynamic web route `apps/web/src/app/<role>/**/page.tsx` with `[param]` must have the literal `[param]` parity row); **P1 component_file_missing** (parity `component` must be exported from `src/screens/*` or `src/components/*`); **P1 no_default_export** (export must look like a JSX-returning component); **P2 title_drift** (web h1/title tokens vs mobile first title-styled `<Text>`; `ALLOW_TITLE_DRIFT` exemptions); **P1 api_drift** (read-shaped `api.list*/get*/fetch*…` calls compared between the web page — with a single-hop follow of imports suffixed `View|Client|Page|Manager|Picker|Panel|Widget|V2` — and the mobile screen, union over all routes mapping to one component; both directions block). Exemptions: `ALLOW_API_DIVERGENCE` (3 methods, e.g. `api.listLearnersForParent`) + `ALLOW_API_DIVERGENCE_BY_COMPONENT` (~90 documented `Component:api.method` entries, each tagged case (A) shared-component/multi-role or (B) checker blind spot). Writes `.sweep/findings-check-mobile-parity-strict.json`; exit 1 on P0/P1.
- `check:mobile-web-parity` = `check-mobile-web-parity.mjs` — looser "every web route has a parity entry" check.
- `mobile:audit` = `check-mobile-audit.mjs` — per-screen production-readiness: P1 hardcoded_screen, dead_click, non_persistent, coming_soon, missing_destination (setScreen target not in App.tsx); P2 inert_view_button.
- `mobile:role-audit` = `check-mobile-role-audit.mjs` — 5-role parity completeness: missing_role, missing_web_route, missing_component, unrouted_component (in parity but not instantiated in App.tsx), P2 nav_only_route.
- Also: `mobile:i18n-consumption`, `mobile:identity-fail-closed`, `mobile:store-identity`, plus root `check-route-intent-contract.mjs` (route-intent contract).

## 8. Screens — all files in `apps/mobile/src/screens/` (export names differ from file only where noted)

| File | Exports / notes |
|---|---|
| AcceptInvite.tsx | `AcceptInvite` — invite/welcome token acceptance |
| AccessScope.tsx | `CaregiverAccess`, `TherapistAccess` |
| Assessment.tsx | `Assessment` — care-team assessment flow |
| AuthScreens.tsx | `MfaVerify`, `Signup`, `ForgotPassword`, `ResetPassword` (pre-auth, hosted by Login) |
| Badges.tsx | `Badges` |
| Baseline.tsx | `Baseline` (shared baseline runner) |
| BaselineReadiness.tsx | `BaselineReadiness` — parent Readiness Center (`readiness`) |
| Billing.tsx | `Billing` (`billing`; query learnerId/plan; store rails, never Stripe) |
| BrainCloneWatch.tsx | `BrainCloneWatch` (`brain-clone-watch`) |
| BrainInsights.tsx | `BrainInsights` (`adaptive`, teacher/therapist) |
| Calm.tsx | `Calm` |
| CareTeam.tsx | `CareTeam` (`care-team`) |
| CaregiverExtras.tsx | `CaregiverAssignments`, `CaregiverGoals` |
| CaregiverHome.tsx | `CaregiverHome` |
| CaregiverIepAdvisory.tsx | `CaregiverIepAdvisory` |
| ChangePassword.tsx | `ChangePassword` |
| Classwork.tsx / ClassworkItem.tsx | `Classwork`, `ClassworkItem` (ADR 0044) |
| ClerkAuth.tsx | `ClerkAdultAuth`, `ClerkStart`, `ClerkEmailEntry`, `ClerkWebSignup`, `ClerkEmailCode`, `ClerkPhoneEntry`, `ClerkSmsCode`, `ClerkPassword`, `ClerkSsoEntry`, `ClerkMfa`, `ClerkExchange`, `ClerkIdentityReview` |
| Complete.tsx | `Complete` (`complete`/`tasks`) |
| EditLearner.tsx | `EditLearner` (`learner-edit`) |
| Gradebook.tsx | `Gradebook` (learner) |
| GuardianProgress.tsx | `GuardianProgress` (`progress`) |
| Homework.tsx / HomeworkSession.tsx | `Homework`, `HomeworkSession` |
| IepCreate.tsx / IepImport.tsx / IepLiving.tsx / IepLivingCanonical.tsx | `IepCreate`, `IepImport`, `IepLiving`, `IepLivingCanonical` |
| InviteGate.tsx | `InviteGate` |
| LearnerBaseline.tsx | `LearnerBaseline` (`baseline`) |
| LearnerDetail.tsx | `LearnerDetail` (`learner-detail`, 8 subviews) |
| LearnerHome.tsx | `LearnerHome` |
| LearnerSurfaces.tsx | `LearnerSurfaces` (`surfaces`) |
| LearnerWork.tsx | `LearnerWork` (`learner-work`) |
| LinkRecovery.tsx | `LinkRecovery` (`link-recovery`, ADR 0021 fail-closed surface) |
| Login.tsx | `Login` (hosts PIN gate + Clerk/legacy adult auth) |
| Messages.tsx | `Messages` |
| Onboarding.tsx | `Onboarding` (parent add-learner wizard, 8 steps) |
| ParentBrain.tsx | `ParentBrain` (`brain`, parent+caregiver) |
| ParentBrainProfile.tsx | `ParentBrainProfile` (`brain-profile`, parent-only) |
| ParentCalendar.tsx | `ParentCalendar` |
| ParentClasswork.tsx | `ParentClasswork` (`parent-classwork`) |
| ParentFocus.tsx | `ParentFocus` (`parent-focus`) |
| ParentHome.tsx | `ParentHome` (`home`/`learners`) |
| ParentIepReview.tsx / ParentIepReviewCanonical.tsx | `ParentIepReview` (`iep-review`), `ParentIepReviewCanonical` |
| ParentNotifications.tsx | `ParentNotifications` (`notifications`) |
| ParentReports.tsx | `ParentReports` |
| ParentSessions.tsx | `ParentSessions` (`sessions`, parent+caregiver) |
| PinGate.tsx | `PinGate` (learner PIN, pre-auth) |
| Play.tsx | `Play` |
| Privacy.tsx | `Privacy` (consent/delete/export) |
| ProvisionLearner.tsx | `ProvisionLearner` (`provision`, teacher) |
| Quizzes.tsx | `Quizzes` (learner list + take via `quiz/[id]` intent) |
| ResourceDetail.tsx / Resources.tsx | `ResourceDetail` (`resource-detail`), `Resources` |
| Rewards.tsx | `Rewards` |
| RoleReports.tsx | `RoleReports` (`reports` for teacher/therapist/caregiver) |
| SessionReview.tsx | `SessionReview` (`session-review`, parent-only) |
| Settings.tsx | `Settings` (all roles; `?tab` subviews) |
| SpecialNeeds.tsx | `SpecialNeeds` |
| Splash.tsx | `Splash` |
| TeacherAssignments.tsx | `TeacherAssignments` |
| TeacherCalendar.tsx | `TeacherCalendar` |
| TeacherClassroomSync.tsx | `TeacherClassroomSync` (`classroom-sync`) |
| TeacherGradebook.tsx | `TeacherGradebook` |
| TeacherHome.tsx | `TeacherHome` (`home`/`students`) |
| TeacherIep.tsx | `TeacherIep` (`iep`) |
| TeacherQuizzes.tsx | `TeacherQuizzes` (`quizzes` + `quizzes/[id]`) |
| TeacherSyllabus.tsx | `TeacherSyllabus` (`syllabus` — GEN-ED curriculum workspace) |
| TherapistCalendar.tsx | `TherapistCalendar` (mobile-only agenda; no web route) |
| TherapistGoals.tsx | `TherapistGoals` (`goals`/`iep`) |
| TherapistHome.tsx | `TherapistHome` (`home`/`clients`/`students`) |
| TherapistNotes.tsx | `TherapistNotes` (`notes`) |
| TherapistSessions.tsx | `TherapistSessions` (`sessions`) |
| TutorStage.tsx | `TutorStage` (`stage`/`tutor`; lesson mode suppresses header on phone) |
| Tutors.tsx | `Tutors` (`tutors`/`stages`) |
| WelcomeAccept.tsx | `WelcomeAccept` (welcome/[token] surface) |

78 screen files; 5 roles (learner, parent, caregiver, teacher, therapist); role screen access is derived, never hand-listed (nav-registry ∪ parity table ∪ FLOW_SCREENS).
