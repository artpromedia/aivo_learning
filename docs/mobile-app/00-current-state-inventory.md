# AIVO mobile — current-state inventory

Verified against source on branch `claude/aivo-react-native-productionize-g97u3m`,
starting commit `1fe3f7bd184c45bfca24f94350919ba595cb872a`.

Everything below was read from the code, not from prior audit reports. Where an
earlier report and the source disagreed, the source won and the disagreement is
recorded.

## Source of truth

| Fact | Value |
| --- | --- |
| App | `apps/mobile` (Expo, "AIVO Learning", slug `aivo-platform`) |
| Expo SDK | `~52.0.0` |
| React Native | `0.76.9` |
| React | `18.3.1` |
| Node | `v22.22.2` (`.nvmrc` at repo root) |
| Package manager | **npm** for `apps/mobile` (`package-lock.json`); **pnpm 10.26.1** for the workspace. `apps/mobile` is deliberately NOT in `pnpm-workspace.yaml` — `pnpm --filter aivo-mobile <cmd>` silently no-ops with exit 0 |
| iOS bundle id | `com.aivo.mobile` |
| Android application id | `com.aivo.mobile` |
| EAS project | `fb7fb48b-4d54-42f5-af77-eeaff23cb2e1`, owner `aivo-ai-learning-tech-inc` |
| EAS profiles | `development`, `preview`, `production` (+ `submit.production` / `submit.internal`) |
| Update channel | `production`, runtimeVersion policy `appVersion` |
| Associated domain | `applinks:app.aivolearning.com`; custom scheme `aivo` |
| New architecture | disabled (`newArchEnabled: false`) |
| Test commands | `npm run typecheck`, `npm test`, `npm run test:components`, `npm run audit:copy`, `npm run audit:design` |

### Shared-code topology

`apps/mobile` is **not** a standalone app. Babel + tsconfig alias it into the
rest of the monorepo:

- `@/*` → `apps/web/src/*` — the **same** typed API client, contracts and
  `useResult` the web app uses. There is one data layer, not two.
- `@messages` → `apps/web/messages/*` — the same ten locale catalogs.
- `@aivo/*` → `packages/*/src` — design tokens, nav registry, state contract,
  accessibility contract, i18n contract, lesson shell, stage engine, and others.

Consequence for CI: the root pnpm workspace must be installed *before*
`npm ci` in `apps/mobile`, or `tsc` fails on unresolved `react`. The Mobile
workflow already does this.

## Architecture as found

- **Navigation** was a single `screen: string` in `AppContext` with a `switch`
  in `App.tsx`. No history, no `BackHandler`. **Fixed** — see
  `02-navigation-and-deep-links.md`.
- **Data layer** is `useData(fetcher, deps, empty)` over the shared
  `useResult`. The scenario simulator that returns synthetic empty/error
  states is `__DEV__`-gated, so it cannot fabricate failures in a release
  build. Verified in `src/useData.ts`.
- **Auth** (`src/auth.ts`, 625 lines) uses `expo-secure-store` only — no
  `AsyncStorage` anywhere in the app. Refresh, MFA, PIN, invite-accept and
  role-switch all go through it. `useSessionUserId` / `useSessionTenantId`
  throw rather than substituting a demo identity.
- **State** is split across `AppContext` (session, role, active learner,
  navigation), `learnerProfile` (accessibility + tier theme), `LessonLock`,
  and `SwitchScan`. Not one god-provider.
- **Offline** is a real outbox (`src/lib/offline.ts` over
  `apps/web/src/lib/offline`) with SecureStore persistence and
  foreground auto-flush, wired into `TutorStage` and `LessonLockProvider`.

## Role navigation and reads

Generated from `packages/nav-registry` and `apps/mobile/src/routeParity.ts`
— the two files the parity audit checks — joined to the `api.*` calls each
component actually makes.

#### Learner

| Destination | Screen id | Component | Web route | Phone | Learner-scoped | Badge | Reads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home | `home` | LearnerHome | `/learner` | tab 1 | no | — | `getLearner`, `listLessonRuns` |
| tutors | `tutors` | Tutors | `/learner/stages` | tab 2 | no | — | `getLearnerUsage`, `listTutorsForLearner`, `requestParentUpgrade` |
| homework | `homework` | Homework | `/learner/homework` | tab 3 | no | — | `getLearnerEngagement`, `listHomework`, `listLessonRuns`, `startLessonSession`, `uploadHomework` |
| calm | `calm` | Calm | `/learner/calm` | tab 4 | no | — | `logBreak` |
| quizzes | `quizzes` | Quizzes | `/learner/quizzes` | More | no | — | `getQuizForTaking`, `listQuizzesForLearner`, `submitQuiz` |
| rewards | `rewards` | Rewards | `/learner/rewards` | More | no | — | `getEngagementState`, `getLearnerRewards` |
| play | `play` | — | `/learner` | More | no | — | — |
| surfaces | `surfaces` | LearnerSurfaces | `/learner/surfaces` | More | no | — | `autosaveScratchPad`, `captureSurface`, `createScratchPadSession`, `getLearnerSurfaces`, `submitScratchPad` |
| special-needs | `special-needs` | SpecialNeeds | `/learner/special-needs` | More | no | — | `getSlpDetail`, `getSpecialNeeds`, `recordSpecialNeeds` |
| settings | `settings` | Settings | `/learner/settings` | More | no | — | `getBilling`, `getNotificationPreferences`, `listAccountLinks`, `listAccountSessions`, `listInvoices`, `listPlans` +5 |

#### Parent

| Destination | Screen id | Component | Web route | Phone | Learner-scoped | Badge | Reads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home | `home` | ParentHome | `/parent/home` | tab 1 | no | — | `getActivityFeed`, `getIEPForLearner`, `getLearnerDashboard`, `getLearnerEntitlements`, `getLearnerUsage`, `getMasteryMap` +4 |
| progress | `progress` | GuardianProgress | `/parent/progress` | tab 2 | yes | — | `getMasteryMap` |
| iep | `iep-review` | ParentIepReview | `/parent/learners/[learnerId]/iep` | tab 3 | yes | iep.tasks | `addIepComment`, `captureIepSignature`, `decideIepRecommendation`, `getIepTeam`, `getLivingIep`, `listIepRecommendations` +2 |
| messages | `messages` | Messages | `/parent/messages` | tab 4 | no | messages.unread | `listConversations`, `listMessages`, `sendMessage` |
| learners | `learners` | ParentHome | `/parent/learners` | More | no | — | `getActivityFeed`, `getIEPForLearner`, `getLearnerDashboard`, `getLearnerEntitlements`, `getLearnerUsage`, `getMasteryMap` +4 |
| sessions | `sessions` | ParentSessions | `/parent/sessions` | More | yes | — | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `listHomework`, `listLessonRuns`, `listReports` +1 |
| calendar | `calendar` | ParentCalendar | `/parent/calendar` | More | yes | — | `listCalendarEvents`, `listSessions` |
| reports | `reports` | ParentReports | `/parent/reports` | More | yes | — | `getIEPForLearner`, `getMasteryMap`, `listLessonRuns`, `listReports` |
| notifications | `notifications` | ParentNotifications | `/parent/notifications` | More | no | notifications.unread | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `listHomework`, `listNotifications`, `listRecommendations` +4 |
| team | `care-team` | CareTeam | `/parent/team` | More | yes | — | `getLearner`, `getTeamEntitlements`, `listTeamMembers`, `remindTeamMember`, `revokeTeamMember`, `sendInvite` |
| privacy | `privacy` | Privacy | `/parent/privacy` | More | no | — | `eraseLearnerData`, `exportLearnerData`, `grantConsent`, `listAccountSessions`, `listLearnersForParent`, `revokeConsent` |
| resources | `resources` | Resources | `/parent/resources` | More | no | — | `getResourceLibrary`, `listRecommendations`, `setResourceSaved` |
| settings | `settings` | Settings | `/parent/settings` | More | no | — | `getBilling`, `getNotificationPreferences`, `listAccountLinks`, `listAccountSessions`, `listInvoices`, `listPlans` +5 |

#### Teacher

| Destination | Screen id | Component | Web route | Phone | Learner-scoped | Badge | Reads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home | `home` | TeacherHome | `/teacher` | tab 1 | no | attention.count | `getTeacherKpis`, `listStudentsForTeacher`, `listTeacherRoster` |
| students | `students` | TeacherHome | `/teacher/students` | tab 2 | no | — | `getTeacherKpis`, `listStudentsForTeacher`, `listTeacherRoster` |
| iep | `iep` | TeacherIep | `/teacher/iep` | tab 3 | no | iep.tasks | `listStudentsForTeacher` |
| messages | `messages` | Messages | `/teacher/messages` | tab 4 | no | messages.unread | `listConversations`, `listMessages`, `sendMessage` |
| assignments | `assignments` | TeacherAssignments | `/teacher/assignments` | More | no | — | `getAssignmentScores`, `getPointsGradebook`, `listGradeAssignments`, `listGradeCategories` |
| gradebook | `gradebook` | TeacherGradebook | `/teacher/gradebook` | More | no | — | `getPointsGradebook`, `getTeacherGradebook` |
| quizzes | `quizzes` | TeacherQuizzes | `/teacher/quizzes` | More | no | — | `getQuiz`, `getQuizResults`, `listQuizzes` |
| syllabus | `syllabus` | TeacherSyllabus | `/teacher/syllabus` | More | no | — | `listSyllabusUploads`, `uploadSyllabus` |
| calendar | `calendar` | TeacherCalendar | `/teacher/calendar` | More | no | — | `listTeacherCalendar` |
| reports | `reports` | RoleReports | `/teacher/reports` | More | no | — | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `getTeacherReportData`, `getTeacherReportKpis`, `listHomework` +4 |
| settings | `settings` | Settings | `/teacher/settings` | More | no | — | `getBilling`, `getNotificationPreferences`, `listAccountLinks`, `listAccountSessions`, `listInvoices`, `listPlans` +5 |

#### Therapist

| Destination | Screen id | Component | Web route | Phone | Learner-scoped | Badge | Reads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home | `home` | TherapistHome | `/therapist` | tab 1 | no | — | `getTherapistKpis`, `listCaseload`, `listTodaySessions` |
| caseload | `clients` | TherapistHome | `/therapist/caseload` | tab 2 | no | — | `getTherapistKpis`, `listCaseload`, `listTodaySessions` |
| sessions | `sessions` | TherapistSessions | `/therapist/sessions` | tab 3 | no | — | `createTherapySessionNote`, `listTherapySessionNotes`, `listTherapySessions` |
| messages | `messages` | Messages | `/therapist/messages` | tab 4 | no | messages.unread | `listConversations`, `listMessages`, `sendMessage` |
| goals | `goals` | TherapistGoals | `/therapist/goals` | More | no | — | `listCaseload`, `listTherapyGoals` |
| notes | `notes` | TherapistNotes | `/therapist/notes` | More | no | notes.due | `createObservation`, `listCaseload`, `listObservations` |
| reports | `reports` | RoleReports | `/therapist/reports` | More | no | — | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `getTeacherReportData`, `getTeacherReportKpis`, `listHomework` +4 |
| calendar | `calendar` | — | `/therapist` | More | no | — | — |
| access | `access` | TherapistAccess | `/therapist/access` | More | no | — | — |
| settings | `settings` | Settings | `/therapist/settings` | More | no | — | `getBilling`, `getNotificationPreferences`, `listAccountLinks`, `listAccountSessions`, `listInvoices`, `listPlans` +5 |

#### Caregiver

| Destination | Screen id | Component | Web route | Phone | Learner-scoped | Badge | Reads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home | `home` | CaregiverHome | `/caregiver` | tab 1 | yes | — | `getActivityFeed`, `getIEPForLearner`, `getLearner`, `getLearnerEngagement`, `getMasteryMap`, `getNotificationPreferences` +5 |
| progress | `progress` | GuardianProgress | `/caregiver/progress` | tab 2 | yes | — | `getMasteryMap` |
| assignments | `assignments` | CaregiverAssignments | `/caregiver/assignments` | tab 3 | yes | — | — |
| messages | `messages` | Messages | `/caregiver/messages` | tab 4 | no | messages.unread | `listConversations`, `listMessages`, `sendMessage` |
| learners | `home` | CaregiverHome | `/caregiver/learners` | More | no | — | `getActivityFeed`, `getIEPForLearner`, `getLearner`, `getLearnerEngagement`, `getMasteryMap`, `getNotificationPreferences` +5 |
| goals | `goals` | CaregiverGoals | `/caregiver/goals` | More | yes | — | — |
| brain | `brain` | ParentBrain | `/caregiver/brain` | More | yes | — | `completeBrainTask`, `listBrainTasks`, `markBrainTaskRead` |
| sessions | `sessions` | ParentSessions | `/caregiver/sessions` | More | yes | — | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `listHomework`, `listLessonRuns`, `listReports` +1 |
| calendar | `calendar` | ParentCalendar | `/caregiver/calendar` | More | yes | — | `listCalendarEvents`, `listSessions` |
| reports | `reports` | RoleReports | `/caregiver/reports` | More | yes | — | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `getTeacherReportData`, `getTeacherReportKpis`, `listHomework` +4 |
| notifications | `notifications` | ParentNotifications | `/caregiver/notifications` | More | no | notifications.unread | `getIEPForLearner`, `getMasteryMap`, `getNotificationPreferences`, `listHomework`, `listNotifications`, `listRecommendations` +4 |
| access | `access` | CaregiverAccess | `/caregiver/access` | More | no | — | — |
| resources | `resources` | Resources | `/caregiver/resources` | More | no | — | `getResourceLibrary`, `listRecommendations`, `setResourceSaved` |
| settings | `settings` | Settings | `/caregiver/settings` | More | no | — | `getBilling`, `getNotificationPreferences`, `listAccountLinks`, `listAccountSessions`, `listInvoices`, `listPlans` +5 |

Contextual screens (reachable from a destination or a deep link, never
orphaned): `learner-detail`, `learner-work`, `care-team`, `brain`,
`brain-clone-watch`, `adaptive`, `iep-living`, `iep-create`, `iep-import`,
`provision`, `onboarding`, `assessment`, `stage`, `complete`, `billing`,
`change-password`. Their navigability per role is derived in
`src/navigation/destinations.ts` from the same two files above — there is no
third hand-maintained list.

## Screen inventory by status

**Complete** (real reads, real writes, real states) — 55 of 60 screens.
Every screen listed in the tables above performs the reads named there against
the shared API layer, and every mutation surface (`IepLiving`, `Billing`,
`CareTeam`, `TherapistNotes`, `TherapistSessions`, `ProvisionLearner`,
`Privacy`, `Settings`, `Onboarding`, `IepCreate`, `IepImport`,
`ParentIepReview`, `CaregiverIepAdvisory`, `Quizzes`, `Homework`,
`LearnerSurfaces`, `Play`, `Complete`) writes through it.

**Fixed during this pass** — 5:

| Screen / area | Was | Now |
| --- | --- | --- |
| whole shell | single `screen` string, no history, no Android back | real stack, per-destination trails, hardware back, route persistence |
| `ParentHome` | at-a-glance strip read `learners[0]` | follows the active learner; switcher on the screen |
| `CareTeam` | `detail?.id ?? ""` — nav entry always dead-ended | falls back to the active learner |
| `ParentIepReview` | `detail` only, so the learner-scoped **tab** always showed a roster picker | opens the active learner's IEP |
| `LearnerDetail` | `detail?.id ?? ""` | same active-learner fallback |

**Placeholder / stub / disconnected**: none found. Greps for `TODO`, `FIXME`,
`placeholder`, `mock`, `stub`, `demo` return only: the `__DEV__`-gated scenario
simulator, `placeholderTextColor` props, jest mocks in `__tests__`, and comments
describing removed demo fallbacks.

**Obsolete**: none. Two stale *comments* were found and corrected — `ParentHome`
still described a "demo parent (sarah)" fallback that `useSessionUserId` had
already replaced with a throw, and a Maestro flow described the bottom tabs as
icon-only after labels were added.

## Known issues: verified, one by one

| Claim from the brief | Verdict | Evidence / action |
| --- | --- | --- |
| Navigation is one current-screen string | **CONFIRMED** | `AppContext.screen` + `switch` in `App.tsx`. Fixed. |
| Android hardware-back incomplete | **CONFIRMED — absent entirely** | `grep BackHandler` returned nothing. Fixed. |
| Parent home reads the first learner | **CONFIRMED** | `ParentHome.tsx:24` `firstLearnerId = r.data?.[0]?.id`. Fixed. |
| Parent mobile lacks the complete Living IEP | **NOT CONFIRMED** | `ParentIepReview` (385 lines) covers summary, PLAAFP, goals, accommodations, services, meetings, team, consent, signatures, recommendations, amendments, comments, change requests, export. `IepLiving` (985 lines) serves teacher/therapist. |
| Web and mobile role-nav inventories differ | **NOT CONFIRMED** | One `@aivo/nav-registry` drives both; `nav-registry-parity.test.ts` fails the build on drift. |
| Parent Team / Privacy / Notifications / Progress inconsistently placed | **NOT CONFIRMED as placement** | All four are declared destinations. But Team *was* unreachable in practice because `CareTeam` required a drill-in `detail`. Fixed. |
| Caregiver Learners and Notifications hard to discover | **NOT CONFIRMED** | Both in the caregiver registry; caregiver has 14 destinations, 4 tabs + More. |
| Therapist Caseload / Calendar / Reports inconsistent | **NOT CONFIRMED** | All three declared; `/therapist/clients` is a documented alias of the canonical `caseload`. |
| Static persona names or initials | **NOT CONFIRMED** | `shellIdentity(currentUser, role)` everywhere; `theme.ts` explicitly carries no persona initials table. |
| Bottom nav missing labels / selected semantics | **NOT CONFIRMED** | Labels, `accessibilityRole="tab"`, `accessibilityState.selected`, 48dp targets all present. **But** the registry's `badgeSource` was never rendered — fixed, and tabs now track the active *destination* rather than the raw screen id. |
| Localization exists but strings are hardcoded | **CONFIRMED** | Every screen imported `useTranslations` while 83 visible strings were English literals. Fixed + CI gate. |
| Adult typography uses learner typography | **CONFIRMED** | On native `FONT.body` is Quicksand (learner) and `FONT.adult*` is Nunito. Nine adult surfaces used the learner face. Fixed + CI gate. |
| Mobile learner path bypasses adaptive evidence | **NOT CONFIRMED** | `TutorStage` drives the shared `@aivo/lesson-shell` and queues completions through the idempotent outbox; scoring stays server-side. |
| Teacher / therapist / caregiver E2E stops at login | **CONFIRMED** | Three 16-line flows. Fixed — five new journey flows + a coverage floor test. |
| Parent Learning Brain / recommendation parity incomplete | **NOT CONFIRMED** | `ParentBrain` (task centre), `BrainCloneWatch`, `BrainInsights`, `LearnerDetail` brain tab all read the shared main-brain API. |
| Native external-switch support incomplete | **CONFIRMED** | Scanning was AIVO's own scanner plus a **web-only** key listener; `ScanTarget` rendered a bare `View`, invisible to iOS Switch Control / Android Switch Access. Fixed. |
| Offline does not preserve every state-changing op | **PARTIALLY CONFIRMED** | The outbox is real and idempotent but only two callers use it (lesson completion, lesson-lock). Everything else is online-required, which the UI states honestly. Recorded as residual work, not claimed as done. |

## Residual work (not done in this pass)

Stated plainly rather than implied complete:

1. **410 raw colour literals across 60 files** are not yet tokens.
   `npm run audit:design` reports the count and `--strict` lists them. Each
   needs a named semantic token plus a visual check on its screen.
2. **Offline write coverage** is two operations. Extending it needs a stable
   operation id and a server-side idempotency contract per operation type.
3. **Two declared badge sources have no server counter** — `attention.count`
   (teacher home) and `notes.due` (therapist notes). They render nothing rather
   than a number derived on-device, which would be the app inventing an
   "overdue" state the services never asserted.
4. **Scan order follows mount order**, not visual order. Correct for today's
   single-column learner screens; a reading-order pass is needed before any
   multi-column learner layout ships.
5. **Native iOS/Android binary builds and Maestro runs were not executed here**
   — this environment has no simulator, device or EAS credentials. See
   `IMPLEMENTATION-REPORT.md` for exactly what was and was not run.

## Implementation waves

- **Wave 1 (done)** — navigation stack + hardware back; active-learner
  correctness; nav badges.
- **Wave 2 (done)** — localization of all visible copy + CI gate; adult
  typeface; native switch-access pathway.
- **Wave 3 (done)** — E2E journeys for all five roles + coverage floor.
- **Wave 4 (next)** — colour-token migration; offline write coverage; server
  counters for the two dark badge sources.
