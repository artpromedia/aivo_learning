# Code slices — D01 four-area Learning Profile

Drop-in source for every slice in `../design-slices.json`. Paths mirror the repo (`artpromedia/AIVO-LEARNING-ENTERPRISE-READY@main`, reviewed against `118063bcaad1f24d44b0fc852e621af66652694c`). Copy a file to the same path, or apply a `*.patch.md` by hand where the target file already exists. Status: **SLICED, not merged** — nothing here has run against the repo.

## Rules baked into the code
- No component computes a level, band, percentage or staleness — every value is a server field (`learning-profile-model.v2.ts` only decides *which* field may render).
- `precisionFor()` yields `point` only for `calibration === "point"` + finite `estimate.uncertainty` + a `calibrationArtifact` (test_only, or production with `approvedAt`). Otherwise it degrades to the server band or `none`. 1.0 point placements without these fields therefore render as **Not yet measured** unless the server also sends `bandLabel` — Session A must coordinate with P02 so every point placement carries its band.
- Speech/SEL prop types cannot carry academic fields (compile-time `AssertNoAcademicKeys` in `family-learning-profile.v2.ts`); the runtime parsers reject academic-shaped payloads.
- Exactly four areas in fixed order (`DISCOVERY_AREA_ORDER`); other keys are dropped with a console warning.
- Missing ELA subdomain → `null` → "Not yet measured"; never the sibling's value.
- `RoleScopedPlacementSummary` renders only the server projection; `omitted[]` produces the locked rows.

## Map
| Slice | Files | Boards |
|---|---|---|
| LP-FOUNDATIONS-00 | `apps/web/src/lib/api/family-learning-profile.v2.ts` · `apps/web/src/lib/family/learning-profile-model.v2.ts` (+ `.test.ts`) · `learning-profile/{area-meta.ts, PlacementPrecisionLabel, CoverageChip, ProfileRevisionBanner}.tsx` · `apps/web/messages/en.learning-profile.fragment.json` · `apps/web/src/test-utils/intl.tsx` | 1k |
| LP-PARENT-OVERVIEW-01 | `learning-profile/{DiscoveryBundleProgress, SubjectPlacementOverview}.tsx` · `FamilyLearningProfileView.patch.md` | 1a–1c |
| LP-PARENT-ACADEMIC-02 | `learning-profile/SubjectPlacementCard.tsx` · `__tests__/SubjectPlacementCard.test.tsx` | 1a–1c |
| LP-PARENT-SPEECH-SEL-03 | `learning-profile/{CommunicationProfileCard, SELProfileCard}.tsx` · `__tests__/SpeechSelCards.test.tsx` | 1a–1c |
| LP-PARENT-DRAWER-04 | `learning-profile/SubjectEvidenceDrawer.tsx` | 1d |
| LP-NATIVE-05 | `apps/mobile/src/screens/LearningProfile.tsx` · `apps/mobile/src/components/learning-profile/{theme-bridge, strings, Chips, SubjectPlacementCardRN, ProfileCardsRN, useFamilyLearningProfile}.ts(x)` · `apps/mobile/ROUTING.patch.md` | 1e–1g |
| LP-CARE-TEAM-06 | `apps/web/src/lib/brain-clone/team.v2.ts` · `apps/web/src/components/care-team/RoleScopedPlacementSummary.tsx` · `care-team/MOUNT.patch.md` · `__tests__/RoleScopedPlacementSummary.test.tsx` | 1h–1j |
| LP-STATES-07 | wiring in `FamilyLearningProfileView.patch.md` §4 + `ProfileRevisionBanner` + native `useFamilyLearningProfile` states | 1k, 1b, 1c |
| LP-LEARNER-08 | `apps/web/src/components/learner/DiscoveryProgress.tsx` | 1l |
| LP-RESPONSIVE-10 | `RESPONSIVE.patch.md` · `apps/mobile/src/components/learning-profile/LearningProfileTabletLayout.tsx` | 2a–2d |

## Apply order
Session A (types, model, chips, banner, copy fragment, test harness) → B (overview, academic card, view patch) ∥ C (speech/SEL, drawer) ∥ D (native) → E (care team, only once `care-team-view` is live) → F (certification).

## Verify before merging — things this environment could not confirm
- **Import aliases**: web files use `@/…` (confirm `tsconfig.paths`); native files use relative imports to `../theme`, `../components/StateKit`, `../navigation/useRouteIntent`, `../lib/{api,network,session,outbox}` — align with what `ParentBrainProfile.tsx` actually imports. `theme-bridge.ts` is the single reconciliation point for token names.
- **Tailwind token classes** used: `text-ink`, `text-muted`, `text-muted-faint`, `border-default`, `border-subtle`, `bg-card`, `bg-surface`, `rounded-pill`, `shadow-card`, `shadow-purple`, `bg-gradient-primary`, `text-primary`, `text-primary-dark`, `font-display`, `bg-tutor-{nova,sage,echo,harmony}`, `border-tutor-*`. Cross-check against `apps/web/tailwind.config.ts`; add `borderColor.tutor.*` if only `colors.tutor.*` exists.
- **Palette classes** (`emerald/amber/orange/violet/indigo/pink/slate` 50 + 700, `cyan-50/700`) must be allowed by `scripts/ci/check-design-system.mjs`; the mobile `TONE` hexes are proposed theme additions, not final literals.
- **i18n**: `en.learning-profile.fragment.json` is a fragment — merge under the same roots into `messages/en.json`, mirror to the other nine locales, then `pnpm i18n:audit:strict`. ICU plurals are used (`items`, `footer.complete`, `speech.evidence`, `sel.described`).
- **Existing keys reused**: `parent.learningProfile.bandLevel`, `parent.learningProfile.notSet`, `parent.learningProfile.subjects.{math,reading,writing}`.
- **Test harness**: vitest + @testing-library/react + `NextIntlClientProvider` (`test-utils/intl.tsx`). Align with how `FamilyLearningProfileView.test.tsx` provides messages; `toBeInTheDocument`/`toHaveTextContent` need `@testing-library/jest-dom` in setup.
- **Primitives**: `RoleScopedPlacementSummary` imports `@/components/primitives/Card` and assumes it accepts `className`.
- **Native platform bits**: storage (`AsyncStorage` assumed), network hook, API client, outbox and `StateKit` prop names (`Loading`, `ErrorState`, `PermissionDenied`, `SyncPendingBadge`).
- **Shared model**: the RN screen inlines a copy of `precisionFor`/coverage helpers; move them to a shared package so web and native cannot drift.
