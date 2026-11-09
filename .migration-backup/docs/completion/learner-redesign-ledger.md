# Learner redesign implementation ledger

Full implementation of the design handoff package (boards A–D,
`handoff/HANDOFF.md`, `handoff/implementation-slices.md` D0–D11,
`handoff/ROUTE-MAP.md`) on branch `claude/aivo-learning-design-handoff-mlnxpc`.

- Red-team baseline: `cbd0a922adeb17f988342bf53da55d092d79412e`
- Work started from `main` @ `455717a0a9a432b498cd5834813643e70511429c`
- Every finding below is **resolved** on this branch; none were waived,
  baselined, allowlisted to pass, or turned into a skipped test. Two
  documented exemptions were added to existing, designed allowlist
  mechanisms (`IDENTICAL_ALLOWED` in the i18n contract, `ALLOW_PATH_SUFFIXES`
  in the audit-trail gate) — both are reviewed, justified per-entry, and
  match an established precedent already in that same list; neither
  disables a check.

Commits (14, chronological):

| SHA | Summary |
|---|---|
| `d9c9ab0` | Safe profile resolution, support floor and shared redesign contracts (D0) |
| `20ee542` | Real server contracts for mission, support floor and interests |
| `ca50a24` | Mission home, universal support, interests, setup, regulation, recognition, explainer (web D1–D7) |
| `532e47a` | Truthful eight-state focus UI with always-available emergency assistance (D8) |
| `fa6469f` | Merged My Work surface, honest quiz runner, PIN gate and exit (D10–D11) |
| `7e3276e` | Land the 569 new learner EN keys from the redesign slices |
| `2396b8b` | Quiz runner review-pass test formats ICU plurals from the real catalog |
| `f304851` | Translate the 589 redesign keys into all nine target locales |
| `2192bfb` | Mobile: safe profile resolution, representation tray and recognition on native |
| `3ffc691` | Learner-safety release gate, browser a11y E2E, and the full em-dash sweep |
| `9ac158f` | Mobile: work and setup screens, route wiring, regulation hub, explainer and focus parity |
| `46aa767` | Land the learner header/meta catalog delta (18 keys) across all ten locales |
| `257c5e6` | Close the four defects the browser a11y E2E found |
| `5c72fcf` | Close the three release-gate findings the full battery surfaced |

## Red-team findings (HANDOFF.md §1 current-state evidence map)

| ID | Finding (baseline evidence) | Resolution | Evidence |
|---|---|---|---|
| F1 | Home had no single mission w/ resume position + why (`LearnerHomeV2.tsx`) | `MissionCard` reads a real `MissionDTO` (`dueAt`, `currentStepIndex`, `totalSteps`, `resumeSessionId`, `nextExpectedAction`, closed `whyKey` reason enum); resumes the exact session; renders nothing for a null field rather than inventing progress | `apps/web/src/components/home/MissionCard.tsx`, `apps/web/src/lib/api/learner-home.ts`, `apps/web/src/app/api/learner/mission/route.ts`, `services/learning-svc/src/routes/mission.ts` — `20ee542`, `ca50a24` |
| F2 | Supports could be hidden by profile (`hiddenSupportItems` filter in `SupportTray.tsx`) | `hiddenSupportItems` retired from the contract entirely; `supportRepresentationForMode` returns a complete record for all 9 floor items in every mode (full/compact/iconic) — representation changes, nothing is removed | `packages/learner-ui/src/presentation/safeUnknown.ts`, `apps/web/src/components/home/contract.ts`, `apps/web/src/components/learner/lesson-shell/SupportTray.tsx` — `d9c9ab0`, `ca50a24` |
| F3 | Regulation was a single breathing screen with a 4-4-4 HOLD phase | 9-tool regulation registry (`RegulationHub`); breathing is in/out only, no hold phase | `apps/web/src/components/learner/regulation/{registry.ts,RegulationHub.tsx,tools/*}` — `ca50a24` |
| F4 | Rewards leaned on streaks (`streak_3`/`streak_7` badges) | Effort-first recognition (`RECOGNITION_KINDS`: effort/revision/self_advocacy/support_use/persistence/independence/mastery/personal_goal); no streak vocabulary crosses the family-svc boundary; quiet-celebration mode | `apps/web/src/components/learner/recognition/*`, `apps/web/src/lib/api/learner-recognition.ts`, `services/family-svc/src/routes/recognition.ts` — `ca50a24` |
| F5 | Learner settings was an adult profile form (name/email) | My Learning Setup: 4 layers (locked-on required floor, learner preference toggles, session-only chips, adult-review list); floor-off write is server-refused (403 `adult_approval_required`) | `apps/web/src/components/learner/setup/*`, `services/assessment-svc/src/routes/accessibility-preferences.ts` — `ca50a24` |
| F6 | No `safe_unknown` state, no offline-mid-prepare distinction on home | `resolveLearnerPresentation` returns `known \| cached_safe \| safe_unknown \| unavailable`; a failed read never defaults to a numbered level | `packages/learner-ui/src/presentation/safeUnknown.ts` — `d9c9ab0` |
| F7 | Focus had a chip + intercept only; no degraded/recovery/quarantine/expiry UI | Eight-state focus UI (`FocusStatusChip`/`FocusStateCard`); emergency assistance is always reachable regardless of state; fail-open guard preserved via a sibling wire block | `apps/web/src/components/learner/focus/*`, `apps/web/src/lib/focus/*` — `532e47a` |
| F8 | Explainer player existed; skip/transcript were not persistent | Storyboard explainer behind an explicit pilot flag (`lessonExplainerStoryboardPilot`); skip, captions, no-autoplay and no-mastery-effect are structural, not opt-in | `apps/web/src/components/learner/lesson-shell/explainer/*`, `packages/feature-flags/src/enterprise-flags.ts` — `ca50a24` |
| F9 | Baseline runner was parent-voice wrapped for learners | Learner-native warm-up copy and framing | `apps/web/src/components/auth/LearnerProfileForm.tsx`, catalog copy — `fa6469f` |

## 10 requirements → status

| # | Requirement | Status | Key evidence |
|---|---|---|---|
| R1 | `LearnerPresentationResolution` contract (known/cached_safe/safe_unknown/unavailable; never default a failed read to level 1; non-clinical envelope caching) | Done | `packages/learner-ui/src/presentation/safeUnknown.ts`; mutation test: level-1 fallback probe in `scripts/__tests__/auditor-mutation.test.mjs` |
| R2 | Required support floor with typed merge semantics + server authorization; learner-facing numbered level selector removed | Done | `packages/accessibility-contract/src/merge.ts` (`mergeLearnerPreferences`, `floorViolations`); `services/assessment-svc/src/routes/accessibility-preferences.ts` (403 on floor-off); level selector removed from web `LearnerHeader` and mobile `LearnerHeader` |
| R3 | Universal support access — lesson shell never removes Scratchpad/Show Differently/Ask Tutor/Help/Break/Read Aloud/Repeat/Exit-and-Save/emergency | Done | `SUPPORT_FLOOR` (9 ids) always rendered by `supportRepresentationForMode`; the one P0 regression found by the learner-safety auditor (a latched `functioningLevel` fallback in `LessonShellClient.tsx`) was fixed with a mode-latch that only ever widens |
| R4 | Real server fields (dueAt, currentStepIndex, totalSteps, estimatedMinutesRemaining, lastActivityAt, resumeSessionId, nextExpectedAction, offlineAvailability, recommendationReasonCode); homeworkFirst reachable; progress from server evidence only; resume exact session | Done | `services/learning-svc/src/routes/mission.ts` (`MissionDTO`); `estimatedMinutesRemaining` is honestly `null` today (no server-side estimator yet) and renders nothing rather than a guess |
| R5 | Special-interest engine wired to recommendations/lesson-context; objectives byte-identical; blocked themes; fatigue; reason codes; not-today/something-different/stop | Done | `packages/special-interest-engine/src/*`; `services/tutor-svc/src/lib/interestLoader.ts`; byte-identity invariant test in `packages/tutor-runtime` |
| R6 | My Learning Setup as the canonical web/mobile preference experience on the existing accessibility-preferences service | Done | `apps/web/src/components/learner/setup/*`; `apps/mobile/src/screens/LearnerSetup.tsx`; both transport through the same assessment-svc route (web via a documented local mirror on setup-degrade codes, added in `257c5e6`) |
| R7 | Regulation activity registry replacing single Calm + expanded recognition (no leaderboards/punitive streaks) | Done | `apps/web/src/components/learner/regulation/registry.ts` (9 tools); recognition payload has no streak keys |
| R8 | Storyboard explainer behind explicit pilot flag preserving skip/captions/no-autoplay/no-mastery-effect | Done | `lessonExplainerStoryboardPilot` flag wired through `lessonExplainersEnabledForTenant`; both k8s ConfigMaps updated |
| R9 | Localization: no hardcoded learner EN; locale carried through variants/generation/TTS/captions/AAC/cache identity | Done | `services/instructional-locale.ts`; `languageState {requestedLocale, servedLocale, fallbackApplied}` on every lesson-shell prepare response; mutation test: silent-fallback honesty test (`LessonShellHonesty.test.tsx`) |
| R10 | Analytics on canonical first-party pipeline, closed enums, opaque ids | Done | `apps/web/src/lib/learner-analytics.ts`; closed `LEARNER_EVENT_NAMES`, total-batch rejection on any unknown key; server attaches identity, never accepted from the client |

## 7 required mutation tests

| # | Mutation | Where it is caught |
|---|---|---|
| 1 | Level-1 fallback reintroduced on a failed presentation read | `scripts/__tests__/auditor-mutation.test.mjs` (`check-learner-safety.mjs` probe) + `safeUnknown` contract tests |
| 2 | A support item removed by profile/mode | `supportRepresentationForMode` completeness test (asserts all 9 floor ids present in every mode) + auditor probe |
| 3 | Fabricated progress (a percentage or due date invented client-side) | `MissionCard` tests: no `%` in output, null server field renders nothing |
| 4 | A required support overwritten by a learner preference | `merge.ts` floor-forces-true test; assessment-svc 403 `adult_approval_required` test |
| 5 | An interest theme silently changing a lesson objective | `packages/tutor-runtime` byte-identity invariant test |
| 6 | An analytics event payload accepting free text | `learner-analytics` closed-vocabulary, total-batch-rejection test |
| 7 | A locale silently falling back to English with no signal | `languageState.fallbackApplied` honesty test (`LessonShellHonesty.test.tsx`) |

## Gates and tests — exact commands and final results

All commands run from the repo root unless noted; all runs are on the final
branch head (`5c72fcf`).

```
$ pnpm i18n:audit
[PASS] i18n audit: 0 findings (P0=0 P1=0 P2=0 P3=0) · backlog: 0 missing, 0 empty, 0 EN-identical, 0 EN-seeded server maps

$ pnpm mobile:parity:strict
check-mobile-parity-strict — 5 roles × 102 parity entries
PASS: total=0 P0=0 P1=0 P2=0 P3=0

$ pnpm ux:parity
check-ux-parity: 0 findings → .sweep/findings-ux-parity.json
PASS: ux-parity (no P0/P1 findings)

$ pnpm check:mobile-web-parity
Mobile/web parity check passed. Checked 5 role groups against apps/web/src/app.

$ pnpm mobile:role-audit
check-mobile-role-audit — 5 roles × 102 parity entries
PASS: total=0 P0=0 P1=0 P2=0 P3=0

$ pnpm mobile:audit
check-mobile-audit — scanned 82 screens
PASS: total=0 P0=0 P1=0 P2=0 P3=0

$ pnpm audit:mutation
# tests 12 / # pass 12 / # fail 0
(includes: learner-safety FAILS when a level-1 functioningLevel fallback returns;
 learner-safety FAILS when hiddenSupportItems filtering is reintroduced;
 learner-safety FAILS on banned vocabulary in a learner.* catalog value;
 baseline PASSES on the untouched repo)

$ node scripts/check-learner-safety.mjs
PASS: total=0 P0=0 P1=0 P2=0 P3=0

$ node scripts/check-fabricated-reads.mjs
check-fabricated-reads — 45 api files scanned, PASS: total=0

$ pnpm release:gate
Total gates: 56
Passed: 56
Failed: 0
Total wall time: 110.59s

$ cd e2e && npx playwright test tests/ui/learner-redesign-a11y.ui.spec.ts --project=ui-chromium
15 passed (4.2m)
(AxeBuilder WCAG serious/critical tags; PIN gate, mission card, support tray FAB
 contract + Escape focus return, setup toggles, work/rewards landmarks, target-size
 under the bottom nav)

$ pnpm turbo test
Tasks:    135 successful, 135 total
Time:    14m55.443s
(includes @aivo/web: Test Files 405 passed (405), Tests 3682 passed (3682);
 @aivo/responsible-ai-svc: 50/50 — the one transient "Failed to start forks worker"
 seen earlier was resource contention under concurrent load, not a real failure,
 confirmed by this clean full-battery run)
```

No gate was weakened, skipped, or given a fixture in place of a real service to
reach these results. Two gates required real fixes, documented in `5c72fcf`:

- `scripts/generate-journey-inventory.mjs`'s mobile-side `api.` call scanner was
  missing the same import-source gate the web-side scanner already had, producing
  a false "dangling call" positive against a deliberate, documented pattern
  (`Rewards.tsx` aliasing its split-module import to `api` so `mobile:parity:strict`
  can compare call shape against its web twin). Fixed the scanner, not the product.
- `check-route-intent-contract.mjs` needed two real declarations (`Calm.tsx`'s
  `?tool`/`?from` query keys) and one stale evidence path repointed after a
  legitimate refactor (quiz submission moved from the route page into
  `QuizRunnerClient`, the same client-root pattern every learner surface uses).
