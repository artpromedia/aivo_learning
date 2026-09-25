# Frontend architecture & file map (targets are real paths @ main)

## Web (`apps/web`)
| Concern | File | Change |
|---|---|---|
| Wire types | `src/lib/api/family-learning-profile.ts` | Add optional 2.0 fields: `assessment`, `discovery`, `communicationProfile` (typed, replaces `unknown`), `selProfile`, `estimate`/`calibration` on `FamilyAcademicPlacement`, `evidence.stale`. Keep `sourceMode` rule. |
| View model | `src/lib/family/learning-profile-model.ts` | Extend `placementLevelDisplay` with uncertainty + artifact gate; add `coverageChipFor`, `precisionLabelFor`, `subdomainRows(ela)`; keep invariants 1–4 and add tests. |
| Page | `src/app/parent/learners/[learnerId]/learning-profile/page.tsx` | unchanged (thin client page). |
| Feature module | `src/components/parent/learning-profile/FamilyLearningProfileView.tsx` | Compose new sections; keep ack flow, `ApprovalKindsExplainer`, loading/error/empty states. |
| New components | `src/components/parent/learning-profile/{DiscoveryBundleProgress,SubjectPlacementOverview,SubjectPlacementCard,PlacementPrecisionLabel,CoverageChip,CommunicationProfileCard,SELProfileCard,SubjectEvidenceDrawer,ProfileRevisionBanner}.tsx` | per 16-COMPONENT-SPECS |
| Care team | `src/components/care-team/RoleScopedPlacementSummary.tsx`; `src/lib/brain-clone/team.ts` (+ `RoleScopedPlacementSummaryDTO`); mount in `src/app/teacher/students/[learnerId]/adaptive/page.tsx`, `src/app/therapist/clients/[learnerId]/adaptive/page.tsx`, `src/components/care-adaptive/CareAdaptiveOverviewCard.tsx` | new + 3 one-line mounts |
| Copy | `messages/en.json` (+ 9 locales) | keys from 17-COPY-DECK |
| Tests | `FamilyLearningProfileView.test.tsx`, `learning-profile-model.test.ts`, new component tests | see design-slices.json |

## Native (`apps/mobile`, npm-managed)
| Concern | File | Change |
|---|---|---|
| Screen | `src/screens/LearningProfile.tsx` | new; mirrors web sections; uses `useRouteIntent("learning-profile")`, `StateKit` (`Loading`, `ErrorState`, `PermissionDenied`, `OfflineBanner`, `SyncPendingBadge`), `Card`/`Tag` from `@mobile/components/ui`, theme `C`/`FONT`/`RADIUS` |
| Components | `src/components/learning-profile/*` | RN twins per 16 |
| Routing | `src/routeParity.ts` (remove learning-profile → LearnerDetail collapse), `src/navigation/destinationContracts.ts` (+ destination), `src/screens/LearnerDetail.tsx` (link to the real screen) | |
| Offline | reuse outbox pattern from `ParentBrainProfile.tsx` for acknowledge; cache key `learnerId + revisionId + grantVersion` | |

## Design-system rules honored
Tokens via Tailwind theme (`text-ink`, `text-muted`, `text-muted-faint`, `border-default`, `border-subtle`, `bg-card`, `bg-surface`, `rounded-pill`, `rounded-card`, `shadow-card`, `shadow-purple`, `bg-gradient-primary`); tutor colors via `bg-tutor-*` / `var(--tutor-*)`; no hex literals in app code (`scripts/ci/check-design-system.mjs`). Area colors: math→`--tutor-nova`, ela→`--tutor-sage`, speech→`--tutor-echo`, sel→`--tutor-harmony`. State chips use Tailwind palette classes already used by `Badge`/`StatusChip` (emerald/amber/orange/slate/indigo 50 + 700).

## Server/BFF (for reference; owned by P01–P05)
`services/assessment-svc/src/routes/family-learning-profile.ts` (2.0 projection + care-team-view), `lib/learner-access.ts` → canonical policy (P05), `adaptive-profile-writer.ts`/`profile-synthesizer.ts` (P03 sections).
