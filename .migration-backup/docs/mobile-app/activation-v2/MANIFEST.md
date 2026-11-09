# Activation v2 — file manifest (create / modify / delete)

## Create (this package)
```
apps/mobile/src/features/activation-v2/
  index.ts
  ActivationFlow.tsx
  state/activationMachine.ts
  state/activationProgress.ts
  api/activationApi.ts
  analytics/events.ts
  accessibility/a11y.ts
  accessibility/CHECKLIST.md
  components/ActivationScaffold.tsx
  components/bits.tsx
  components/home/SetupChecklist.tsx
  screens/WelcomeScreen.tsx
  screens/ConsentScreens.tsx
  screens/QuickStartScreens.tsx
  screens/PreviewScreen.tsx
  screens/PlanScreen.tsx
  screens/HandoffScreens.tsx
  __tests__/activation-machine.test.ts
  __tests__/activation-progress.test.ts
  __tests__/TEST-SPEC.md
.maestro/flows/activation-happy-path.yaml        (from maestro/)
.maestro/flows/activation-consent-decline.yaml
.maestro/flows/activation-resume-after-kill.yaml
.maestro/flows/activation-plan-free-one-tap.yaml
```

## Modify
| File | Change |
| --- | --- |
| apps/mobile/App.tsx | register `ActivationV2` stack screen behind the `activation_v2` flag; welcome becomes initial route for signed-out cold starts when flagged |
| apps/mobile/src/screens/ClerkAuth.tsx | start-card copy only: "Sign in to Aivo Learning" → "Create your family account" framing on sign-up entry (F4); testIDs unchanged |
| apps/mobile/src/screens/ParentHome.tsx | render `<SetupChecklist>` above existing content; wire item routes to existing destinations (Assessment, CareTeam, IepImport, BaselineReadiness, ParentBrain review, PIN) |
| apps/web/messages/en.json (+9 catalogs) | merge `i18n/activation.en.json` under the `activation` namespace |
| apps/mobile/src/screens/Privacy.tsx | expose subprocessor registry read used by B3 (list only; no copy change) |
| apps/mobile/store/appstore/AppStore-Phone.html · AppStore-Tablet.html · playstore/* · LISTING.md ×2 · *-SPEC.md ×2 | replace panels/copy per A3 (hooks `.panel`/`.tpanel`/`#aivo-feature` unchanged) |

## Delete
**None in this release.** `screens/Onboarding.tsx` + `components/onboarding/*`
stay registered and reachable behind the flag until the migration exit
criteria (MIGRATION.md) are met — then a follow-up PR removes them.
