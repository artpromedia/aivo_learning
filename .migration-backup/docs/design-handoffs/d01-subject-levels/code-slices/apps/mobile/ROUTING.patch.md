# Patch — native routing (Session D)

## `apps/mobile/src/routeParity.ts`
Today the `learning-profile` web route is an explicit parity exception that collapses to `LearnerDetail`. Remove that entry **only in the same PR** that registers the real screen, and add the assertion the parity check expects:

```ts
// before
{ web: "/parent/learners/[learnerId]/learning-profile", native: "LearnerDetail", reason: "no native detail yet" },
// after
{ web: "/parent/learners/[learnerId]/learning-profile", native: "LearningProfile" },
```

## `apps/mobile/src/navigation/destinationContracts.ts`
```ts
"learning-profile": {
  params: { learnerId: "string", revisionId: "string?" },
  deepLink: "aivo://learners/:learnerId/learning-profile",
  web: "/parent/learners/:learnerId/learning-profile",
  screen: "LearningProfile",
  guard: "learnerInGrant",          // unknown learner → PermissionDenied (wrong-learner variant), never a silent swap
},
```

## Navigator registration
Register `LearningProfile` (default export of `screens/LearningProfile.tsx`) in the parent stack next to `ParentBrainProfile`.

## `apps/mobile/src/screens/LearnerDetail.tsx`
Replace the placeholder "Learning profile" row with `navigation.navigate("LearningProfile", { learnerId })`.

## Session / grant changes
Call `clearLearningProfileCache()` from the existing account-switch and grant-change handlers (where `ParentBrainProfile` clears its cache today).

## Tests (`LearningProfile.test.tsx` to write alongside)
- Deep link with a learner outside `session.learners` renders the wrong-learner `PermissionDenied`, and no fetch is made.
- 403 clears the cache and renders the revoked state.
- Offline with cache → banner with synced time; acknowledge enqueues `{ learnerId, profileVersion }` and shows `SyncPendingBadge`.
- Band fixture never renders a decimal; point fixture renders `(±0.4)` only with the artifact present.
- `pnpm check:mobile-web-parity` passes with the exception removed.
