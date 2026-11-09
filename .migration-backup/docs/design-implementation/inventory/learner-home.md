# Inventory — Learner Home + Discovery (repo: /home/user/AIVO-LEARNING-ENTERPRISE-READY)

Date: 2026-08-25. All paths absolute unless noted; repo root = `/home/user/AIVO-LEARNING-ENTERPRISE-READY`.

## 1. apps/web routes under /learner

Route group layout: `apps/web/src/app/learner/(app)/layout.tsx` — `requireRole(["learner"])`, renders
`LearnerAppShell` (`apps/web/src/components/learner/LearnerAppShell.tsx`). `/learner/pin` and
`/learner/exit` live OUTSIDE the `(app)` group so the PIN gate renders for anonymous visitors
(ADR 0022 Phase 6, design contract H2–H3).

| Route | Page file | Client component |
|---|---|---|
| `/learner` (home) | `apps/web/src/app/learner/(app)/page.tsx` | `LearnerHomeV2` (`apps/web/src/components/learner/LearnerHomeV2.tsx`) |
| `/learner/stages` (tutor hub = the discovery surface) | `.../stages/page.tsx` | `StagesClient` (`components/learner/StagesClient.tsx`) |
| `/learner/stage/[tutorId]` | `.../stage/[tutorId]/page.tsx` | `LessonShellClient` (`components/learner/lesson-shell/LessonShellClient.tsx`) — Adaptive Lesson Shell; `?mode=homework` opens homework mode |
| `/learner/homework` + `/learner/homework/[assignmentId]` | `.../homework/page.tsx` | `HomeworkIntakeClient` / `HomeworkSessionClient` / `HomeworkHelperClient` |
| `/learner/classwork` + `/learner/classwork/[itemId]` | `.../classwork/page.tsx` | `ClassworkFeedClient` / `ClassworkItemClient` |
| `/learner/quizzes` | `.../quizzes/page.tsx` | `QuizzesClient` |
| `/learner/rewards` | `.../rewards/page.tsx` | `RewardsClient` (exports `badgeDisplay`, reused by home) |
| `/learner/calm` | `.../calm/page.tsx` | inline breathing exercise (60 s, 4-4-4 phases) |
| `/learner/baseline` | `.../baseline/page.tsx` | `LearnerBaselineClient.tsx` |
| `/learner/settings` | `.../settings/page.tsx` | `LearnerSettingsClient` (name/email only today) |
| `/learner/special-needs` | `.../special-needs/page.tsx` | `SpecialNeedsExperience` |
| `/learner/surfaces` | `.../surfaces/page.tsx` | `LearnerSurfaces` (self-scoped work surfaces; API `GET/POST /api/learn/surfaces/[learnerId]`) |
| `/learner/pin` (anon PIN gate, H2) | `apps/web/src/app/learner/pin/page.tsx` | `LearnerProfileForm` + `resolveDeviceProfiles` (`src/server/auth/device-learner-profiles`) — learners never touch Clerk |
| `/learner/exit` (adult release, H3) | `apps/web/src/app/learner/exit/page.tsx` | `signOutAction`; the app-shell "sign out" always routes here — never one-tap bypass |

There is **no route named "tutors" or "discovery"** — tutor discovery IS `/learner/stages`
(entitlement-aware tutor card grid). (`ShellArchetype` does include a `"discovery_lab"` skin
for Spark in `packages/lesson-shell/src/registry.ts`, but that's a shell archetype, not a route.)

## 2. Learner home composition (LearnerHomeV2)

File: `apps/web/src/components/learner/LearnerHomeV2.tsx` ("Role Home Framework board 1c"; the
legacy static quest page is deleted). Reads (via `useResult` on `@/lib/api`):
- `api.getLearner(userId)` → `Learner` (family-svc `/api/family/learners/:id/detail`, local fallback `/api/parent/learners/:id`)
- `api.listLessonRuns(userId)` → `LessonRun[]` (family-svc `/api/family/learners/:id/lesson-runs`, degrade-to-empty)
- `api.listHomework(userId)` → tutor-svc `/api/tutors/homework/learner/:id`
- `api.getLearnerRewards(userId)` → family-svc rewards

Modules:
- **L1 mission card** `MissionCard` ← `resolveLearnerMission(lessonRuns)`; both CTAs link `/learner/stages`.
- Homework banner → `/learner/homework`, only when `isOpenHomework(status)` count > 0 (`READY`|`IN_PROGRESS`, case-insensitive, defensive).
- Exactly four tiles: tutors → `/learner/stages`, quizzes → `/learner/quizzes`, rewards → `/learner/rewards` (real stars subtitle only when `stars > 0`), calm → `/learner/calm`.
- L3 rail: `buildTrail(runs)` — completed ✓ → current ★ (`in_progress` else first `ready`) → upcoming ○, capped at 4 with current kept in view; latest reward title via `latestRewardTitle`.
- Affirmation strip (tertiary).
- Analytics: `trackHomeEvent({event:"home.viewed", role:"learner", platform:"web"})` → page-scoped `window.__aivoAnalytics` queue (no PII).
- Rule: NO adult metrics — no "%" anywhere (acceptance probes DOM).
- i18n namespaces: `learner.home.*`, `learner.quizzes.*`, `learner.rewards.*`, `home.common.*`.

## 3. Mission resolver + Role Home contract

File: `apps/web/src/components/home/contract.ts` (pure, no JSX; **shared with apps/mobile via `@/` alias** — single source for web+native). Key exports:
- `resolveLearnerMission<T extends LearnerMissionRunLike>(runs, {homeworkDueImminently?}) → LearnerMission<T>` with `kind: "continue" | "homeworkFirst" | "start" | "chooseTutor"`. Priority: in_progress run → `continue`; else `homeworkDueImminently` → `homeworkFirst`; else first `ready` run → `start`; else `chooseTutor` (empty hero forbidden). NOTE: `homeworkFirst` is currently unreachable on web — `HomeworkAssignment` has no `dueAt`, so the option is never passed (comment in `MissionCard`).
- `learnerHomeDensity(level: LearnerSupportLevel, systemReduceMotion=false) → LearnerHomeDensity` — `showSecondary: level<=4`, `showTertiary: level<=2`, `hitTarget` {1:48, 2:56, 3:72, 4:88, 5:96}px, `motionBudget` {8,6,4,2,0}, `loopsAllowed: level<=2 && !reduceMotion` (doc 16: no looping mascot bob from level 3 down). Mirrors `apps/mobile/src/tierTheme.ts` (same numbers, labels Independent…Full support).
- `LearnerSupportLevel = 1|2|3|4|5` — comes from `Learner.functioningLevel` (`FunctioningLevel` in `apps/web/src/lib/contracts/types.ts`; server mapping STANDARD/SUPPORTED/LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC → 1–5 in `apps/web/src/server/services/family/learner-dto.ts`). Failed read defaults to level 1 (full density).
- `isOpenHomework(status)` — shared web/native "waiting" filter.
- Also here: `freshnessBadge` (kinds `live|updatedJustNow|updated|processing|delayed|offline|unavailable`; `live` legal ONLY for streaming transport), `HOME_TASK_CATEGORIES` (safety→required→due→intervention→communication→continuation), `HOME_INBOX_CAP=3`, `orderHomeTasks`, `aboveFoldTasks`, `resolveParentPrimary`/`resolveTeacherPrimary`/`resolveTherapistPrimary`/`resolveCaregiverPrimary`, `resolveNeedsBaseline`, `trackHomeEvent`, `HomeAnalyticsEvent`.
- Tests: `contract.test.ts` next to it. Shared skeleton components: `apps/web/src/components/home/` (`RoleHomeShell`, `PrimaryActionCard`, `PriorityInbox`, `NextSessionCard`, `CaseloadWatchlist`, `DataFreshnessBadge`, `HomeContextHeader`, `HomeBits`, `HomeSkeleton` via `index.ts`).

## 4. Learner profile / support-profile contracts

### packages/accessibility-contract (`@aivo/accessibility-contract`)
`src/index.ts` (zero-dep, RN-safe):
- `AccessibilityProfile` interface — 17 fields: `reducedMotion, highContrast, largeText, dyslexiaFriendlyFont, visualSupports, audioFirst, captionsAlwaysOn, readAloud, calmAudioCues, hapticsEnabled, shorterSteps, extraHints, breakReminders, keyboardOptimized, aacEnabled, aacInputMethod, aacScanDelayMs`.
- `ACCESSIBILITY_FIELDS`, `ACCESSIBILITY_DEFAULTS` (all false / touch / 1500ms).
- AAC: `AAC_INPUT_METHODS = ["touch","switch_1","switch_2","partner_assisted","eye_gaze","head_pointer"]`, `MIN/MAX_AAC_SCAN_DELAY_MS` (300/5000), `DEFAULT_AAC_SCAN_DELAY_MS=1500`, `clampScanDelayMs`.
- TTS: `TTS_VOICES` (`kid_friendly, warm_female, warm_male, calm_neutral, narrator_low, narrator_high`), `VOICE_IDS`, `MIN/MAX/DEFAULT_TTS_SPEED` (0.5/1.5/1), `clampTtsSpeed`.
- Breaks: `MIN/MAX/DEFAULT_BREAK_INTERVAL_MINUTES` (2/45/10), `clampBreakIntervalMinutes`.
- Reading prefs → CSS vars: `LEARNER_PREF_CSS_VARS` (`--learner-font-family`, `--learner-font-scale`, `--learner-letter-spacing`, `--learner-line-height`), `LEARNER_PREF_SCALE` (largeText 1.25×, `0.03em`, line-height 1.7, `dyslexiaFontSentinel:"dyslexia"`), `accessibilityProfileToCssVars(profile)`.

`src/schema.ts` (web-only Zod entry `@aivo/accessibility-contract/schema`): `AccessibilityProfileSchema` (strict), `AccessibilityPatchSchema` (partial strict), `AccessibilityPatch`, `applyAccessibilityPatch`.

Web consumers:
- `apps/web/src/lib/a11y/accessibility-profile.ts` — `parseAccessibilityPatch`, `resolveAccessibilityProfile`, `readingPrefCssVars`; web dyslexia stack = Atkinson Hyperlegible.
- `apps/web/src/hooks/useLearnerReadingPrefs.ts` — `useLearnerAccessibilityProfile(learnerId)` fetches BFF `/api/bff/assessment/api/assessments/accessibility-preferences/:learnerId` (persisted in assessment-svc); failure → null → defaults. LessonShellClient reads `aacEnabled/aacInputMethod/aacScanDelayMs` from it to mount `@aivo/aac-bridge` (`AACScanRoot`, `AACTargetProvider`); merges with server `renderProfile` flags (`switchScan`, `reducedMotion`, `highContrast`).

### packages/learner-ui (`@aivo/learner-ui`) — exported primitives (src/index.ts)
Components: `UnavailableCard` (truthful unavailable state; types `UnavailableCardProps, UnavailableEvidence, UnavailableEvidencePhase`), `AnnounceOnce`, and the 8 domain-surface patterns: `CanvasInk` (pattern 1; types `CanvasInkProps/State/Tool/Value, InkColor/Point/Stroke, CanvasInkLabels`), `ManipulativeDropZone` (2), `SequenceTimeline` (3), `EvidenceBoard` (4), `RecordingConsent` (5), `PlaybackNonAudioTwin` (6), `CodeCalcRunner` (7), `UploadPrivacy` (8).
Hooks/seams: `useReducedMotion`, `useScanTarget` (types `RegisterScanTarget, ScanTargetMeta`), `useSelectThenPlace` (`UseSelectThenPlaceResult`).
Pattern 9 (choice board) deliberately NOT here — app-level `ChoiceGrid` (`components/learner/lesson-shell/ChoiceGrid.tsx`) carries the real AAC switch-scan wiring.

## 5. Age band / register handling

- **Grade band (adult/dto)**: `gradeBand(grade)` + `gradeAge(grade)` in `apps/web/src/server/services/family/learner-dto.ts` → "K-2" / "3-5" / "6-8" / "9-12"; stamped on `Learner.gradeBand` (`toLearnerDto`, which also maps functioningLevel strings → 1–5).
- **Stage scene band ("register")**: `SCENE_BANDS = ["k5","6-8","9-12"]`, `type SceneBand` in `packages/content-pack/src/scene-spec.ts` (SceneSpec v1; `band: z.enum(SCENE_BANDS)` on every scene). Register contract from `design_handoff_learner_stage/SPECS.md` §5: K-5 concrete worlds / 64px targets / full celebration; 6-8 structured tools; 9-12 "studio dark", coach 58px, no idle bob, quiet win copy.
- **Motion register**: `resolveMotionFlags({prefersReducedMotion, band, ...})` in `packages/stage-engine/src/motion.ts` — `quiet = band === "9-12"` kills bob/loops.
- Band-conditioned renderers: `apps/web/src/components/learner/stage/StageScene.tsx` (coach width 58 vs 96 by band), `stage/band/*` flagship band tools (`AngleTool, BalanceAlgebra, CoordinatePlane, EvidenceHighlighter, FractionLine, FunctionGrapher, BandSupportRail, useSupportLadder`, dispatcher `stage/band/index.tsx` keyed on `scene.bandActivity.kind`).
- **DifficultyBand (separate concept)**: `DIFFICULTY_BANDS = ["below_grade","approaching_grade","on_grade","above_grade"]` in `packages/lesson-shell/src/types.ts` — lesson-template selection band, not age.
- `packages/special-interest-engine/src/types.ts` uses `ageBands: ("PK"|"K-2"|"3-5"|"6-8"|"9-12")[]` for interest-theme age gating (`scoreInterests`, `pickTheme`, `applyTheme`, `SEED_THEMES`).

## 6. Entitlements / locked tutor state

### packages/billing-entitlements (`@aivo/billing-entitlements`) — canonical catalog, pure policy
- `tutors.ts`: `TutorKey` (14: nova, sage, spark, chrono, pixel, echo, harmony, atlas, cadence, vigor, lingua, forge, compass, muse), `TUTOR_CATALOG`, `TutorSku`, `TUTOR_KEY_TO_SKU`/`TUTOR_SKU_TO_KEY`, `ALL_TUTOR_KEYS/SKUS`, `isTutorKey`, `getTutorMeta`.
- `subjects.ts`: `SubjectId`, `SubjectTier = "core"|"selectable"|"premium_only"`, `SUBJECT_CATALOG`, `getTutorKeyForSubject`, `getSubjectsForTutor`, `tutorBacksSubject`, `CORE_SUBJECT_IDS`, `PRO_SELECTABLE_SUBJECT_IDS`, `PREMIUM_ONLY_SUBJECT_IDS`.
- `plans.ts`: `PlanId = "free"|"pro"|"premium"|"enterprise"`, `LegacyPlanId = "family"|"single"|"district"|"school"`, `PLAN_CATALOG`, `PLAN_CATALOG_VERSION = "2026-08-15.1"`, `normalizeStoredPlan`, `SponsorshipType`, `CollaborationRole`, `getDisplayPrice`, `isSelfServePlan`.
- `access.ts`: **`resolveLearnerTutorAccess(input) → LearnerTutorAccess`** — THE shared policy function (web, mobile, tutor-svc, learning-svc). `EntitlementSource = "free_core"|"pro_core"|"pro_selected_subject"|"premium_all_access"|"enterprise_contract"`; result carries `allowed, denialReason, recommendedPlanId, alsoOfferPlanId, upgradeAction, usageLimited, remainingSeconds, resetsAt, downgradedFromPlanId`. `EnterpriseContractAccess` (allowedSubjects/allowedTutors, null = all-access).
- `usage.ts`: `FREE_WEEKLY_SECONDS = 3600`, `weeklyAllowanceSeconds`, `usageWeekKey`, `usageWeekResetsAt`, `remainingSeconds`, `reservableSeconds`, `quotaWarningLevel` (`none|fifteen_minutes|five_minutes|exhausted`), `UsageSnapshot`.
- `recommend.ts`: `recommendUpgrade`, `denialToUpgradeReason`, `UpgradeRequestReason`, `DenialReason`, `UpgradeAction`.
- `addons.ts`: `AddOnId = "focus"` (AIVO Focus), `ADDON_CATALOG`. `status.ts`: `isSubscriptionActive`, lifecycle statuses. `selection.ts`: `validateProSubjectSelections`, `remainingProSelections`. `collaboration.ts`: `resolveLearnerCollaborationEntitlement` (care-team seats).

### packages/entitlement-runtime (`@aivo/entitlement-runtime`) — DB-backed runtime
`src/index.ts` exports: `loadLearnerPlan`, `toSubscriptionStatus`, `EffectivePlan` (learner-plan.ts); usage ledger `POOL_KEY, RESERVATION_TTL_MS, DEFAULT_RESERVE_SECONDS, MAX_HEARTBEAT_SECONDS, SESSION_ABANDON_MS, readWeeklyUsage, reserve, recordHeartbeat, completeUsage, sweepExpiredUsage, findActiveUsageSessionForLesson, heartbeatUsageForLessonSession, completeUsageForLessonSession`; session access `resolveSessionAccess, authorizeSession, resolveTutorSessionAccess, authorizeTutorSession` (tutor-keyed entry allows session when ANY backed subject is allowed; atomically reserves weekly-pool time).

### Locked state in the web client
- `api.listTutorsForLearner(id)` (`apps/web/src/lib/api/index.ts` ~L632): tutor-svc `GET /api/tutors/entitlements/:id` → `adaptTutorEntitlements` (`effectiveTutors`/`lockedTutors` wire → `Tutor.unlocked`); on `SERVICE_UNCONFIGURED|SERVICE_UNREACHABLE` falls back to `tutorsFromLocalPlan` → `deriveUnlockedTutors(plan)` (premium/enterprise+active → all 14; core `["nova","sage"]` always; pro+active adds `SUBJECT_ID_TO_TUTOR[selectedSubjects]`; lapsed paid → free core). `TUTOR_ORDER` + `TUTOR_UI_META` (emoji, `var(--tutor-*)` colors, tier core/expansion, surface kind) live here. `Tutor`, `TutorId`, `SurfaceKind` types: `apps/web/src/lib/contracts/types.ts`.
- StagesClient renders locked cards greyed with `Lock` icon + "ask a grown-up"; tapping opens the ask-parent Modal; ordering comes from the server shell registry `listLessonShellTutors()` (`lib/api/lesson-shell.ts`, learning-svc BFF `/api/bff/learning/...` → local `/api/lesson-shell/*` dual transport) with `getTutorShell(id)` (`packages/lesson-shell/src/registry.ts`, `TUTOR_SHELLS`) as deterministic promise-line fallback.
- Usage strip: `api.getLearnerUsage` → `/api/billing/learners/:id/usage` (billing-svc, local fallback) → "N min of learning time left this week" + `resetsAt`.

## 7. Parent request flows
- Learner side: `api.requestParentUpgrade(learnerId, {subjectId?, tutorKey?})` → POST billing-svc `/api/billing/learners/:learnerId/upgrade-requests` (no fabricated success; confirmation only on real create). UI: `StagesClient` locked modal (`askParentToUpgrade`, states idle/sending/sent/error).
- Server: `services/billing-svc/src/routes/learner-billing.ts` + `services/billing-svc/src/lib/upgrade-requests.ts` — `createUpgradeRequest` writes durable `learner_upgrade_requests` row (`@aivo/db`), dedupe key `learnerId|parentId|reason|subject|tutor|currentPlan` with partial-unique pending index (no parent spam), enqueues parent email via outbox; reason/plan derived from `resolveLearnerTutorAccess` decision via `denialToUpgradeReason` + `recommendUpgrade`.
- Parent side: email deep-link lands on `/parent/billing/upgrade?learnerId=…&plan=…` (`apps/web/src/app/parent/billing/upgrade/page.tsx`) → `LearnerPlanManager` (`components/parent/LearnerPlanManager.tsx`) — plan review, Free usage, Pro subject selection, Stripe checkout CTAs.

## 8. Offline behavior
- Lesson shell: offline is NOT a gate mid-lesson — `useLessonSession` (`apps/web/src/lib/lesson-shell/useLessonSession.ts`) tracks `online` via `window` online/offline listeners; `LessonShellClient` renders a persistent `offlineBanner` (`learner.lesson.offlineBanner`) over the working lesson. Only prepare-failure-while-offline shows the gate card: `LessonStateScreen` `state="offline"` (`components/learner/lesson-shell/LessonStateScreen.tsx`, `LessonStateScreenState = SystemState | "resume" | "offline"`).
- Durable event outbox: `apps/web/src/lib/api/lesson-shell.ts` — `queueLessonShellEvent`, `queueLessonShellExplainerEvent`, `pendingLessonShellEventCount`, `flushLessonShellEventOutbox` (FIFO, localStorage `SHELL_OUTBOX_KEY`, capped `SHELL_OUTBOX_MAX`, drops poison ops after `SHELL_OUTBOX_MAX_ATTEMPTS`, NETWORK error halts drain preserving order), `sendLessonShellEventDurable` (checks `navigator.onLine`; queued result is explicit `{accepted:false, queued:true}` — never fabricated confirmation).
- Home-level vocabulary: `freshnessBadge` supports `offline` kind with cached-day label (`offlineShowingDay`), and `SyncStates` (`components/states/SyncStates.tsx`) has `sync.pending` for queued-while-offline writes. The learner home itself has no offline cache — loading skeleton (`HomeSkeleton`), or mascot-friendly `ErrorState` with retry on failed `listLessonRuns`.
- Reads degrade honestly, not offline-cached: `degradeSetupToEmpty` / `SETUP_DEGRADE_CODES` in `lib/api/index.ts`; `LearnerDashboard.degraded?: true` marks empty-shape fallbacks.

## 9. Key wire contracts (apps/web/src/lib/contracts/types.ts)
- `Learner {id, firstName, lastName, age, gradeBand, functioningLevel: 1..5, status: "active"|"setup_needed"|"inactive", streakDays, hasIep, guardianIds}`
- `LessonRun {id, learnerId, tutorId, subject, title, status: "ready"|"in_progress"|"completed", startedAt?, completedAt?}` — no step x/y, no duration, hence hero renders title+tutor only (G4c).
- `HomeworkAssignment {id, subject, status, problemCount, adaptedCount?, detectedSubject?, createdAt}` — **no dueAt** (why `homeworkFirst` is unreachable).
- `LearnerRewards {learnerId, stars, currentStreakDays, longestStreakDays, lessonsCompleted, badges: {key, earnedAt?}[], milestones: {id, type, title, createdAt?}[]}`
- `Tutor {id: TutorId, name, subject, emoji, color, tier: "core"|"expansion", surface: SurfaceKind, unlocked}`.

## 10. Other decision-relevant notes
- Speech capture on `/learner/stage/[tutorId]`: real mic requires org flag `stageRealSpeechCapture` (`@aivo/feature-flags` `resolveEnterpriseFlags`) AND per-learner `hasSpeechCaptureConsent` (`src/server/services/compliance/consent`); else honest practice mode.
- AIVO Focus guard inside the shell: `useLearnerFocusSession`, `guardDecision` (`lib/focus/*`), `GuardInterceptCard`/`FocusStatusChip` (`components/learner/focus/`).
- Homework entry on stages hub is never entitlement-gated ("desk frame, not a 15th tutor").
- Density/motion parity native: `apps/mobile/src/tierTheme.ts` (levels 1–5 identical hitTarget/motionBudget numbers).
- Design sources: `design_handoff_learner_stage/SPECS.md` (register contract §5), `design_handoff_home_experience` docs 03/05/11/12/13/16/17 referenced throughout `components/home/contract.ts`.
