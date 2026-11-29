# CX-5 adult mobile screen coverage

The new flows under `apps/mobile/.maestro/screen-certification` exercise the installed app and its ordinary service reads. They use synthetic accounts and learners. Their device results are pending. The automated lanes continue to use their measured timing plan, so run these flows directly for AG-2 and record their measured durations before adding them to a scheduled lane.

Flow names in the table refer to a YAML file in `screen-certification/` unless marked `flows/`, which identifies an existing file. Existing coverage below records assertions found in the committed flows. Receipt status comes from the release candidate run.

## Running the adult flows

Use the staging build and the matching synthetic tenant. Export the existing `MAESTRO_*` credentials and identifiers through the fixture environment. In addition to the fixtures in the table, parent schedule and adaptive flows use `MAESTRO_LEARNER_ID` and `MAESTRO_LEARNER_A_NAME`. A class roster can legitimately lack `learner.alpha` when the teacher and learner belong to different tenants, so use a dedicated co-tenant enrolment for the teacher gradebook and live board flows.

| Variables | Synthetic fixture |
| --- | --- |
| `MAESTRO_CX5_EMPTY_LEARNER_ID` | A learner on the parent roster whose classwork, shared portfolio and support request reads all return successful empty results. Classroom Sync must be enabled. |
| `MAESTRO_CX5_CAREGIVER_GOAL_TITLE` | An exact goal title under the caregiver's assigned learner with an active IEP revision and `caregiver.goals.view`. |
| `MAESTRO_CX5_TEACHER_LEARNER_ID`, `MAESTRO_CX5_TEACHER_LEARNER_NAME`, `MAESTRO_CX5_TEACHER_LEARNER_GRADE` | A teacher-owned synthetic class enrolment with a mastery row and a scored assignment, the display name, and the resulting points grade as shown by the app, such as `90% A`. |
| `MAESTRO_CX5_TEACHER_ACCOMMODATION` | The exact classroom accommodation title for that learner. The plan must be canonical and in force, and the test teacher must have a live implementation responsibility. |
| `MAESTRO_CLASSROOM_ID`, `MAESTRO_CX5_CLASSROOM_OBJECTIVE_ID`, `MAESTRO_CX5_CLASS_SESSION_ID`, `MAESTRO_CX5_TEACHER_LEARNER_NAME` | The teacher's synthetic classroom with a selectable learning goal and a session readable from both live and review endpoints. Its live roster must include the named learner. |
| `MAESTRO_CX5_THERAPY_SESSION_ID` | The synthetic session ID from the `therapist.primary` fixture convergence for `learner.alpha`, readable from the therapist sessions endpoint. |

Run on a connected Android emulator, substituting the flow filename from the table. Restore the network before using an emulator for other work if the offline flow is interrupted outside Maestro's cleanup hook.

```sh
cd apps/mobile
maestro test .maestro/screen-certification/teacher-gradebook-detail.yaml
maestro test .maestro/screen-certification/parent-classwork-offline.yaml
```

On iOS, preserve the relative flow and helper paths in a temporary copy and target the iOS bundle identifier. Run `parent-classwork-offline.yaml` on Android, where Maestro supports the airplane mode command.

```sh
cd apps/mobile
aivo_flows_ios=$(mktemp -d)
cp -R .maestro/. "$aivo_flows_ios/"
aivo_ios_id=$(node -p 'require("./app.json").expo.ios.bundleIdentifier')
find "$aivo_flows_ios" -name '*.yaml' -exec sed -i.bak "s/^appId: com[.]aivo[.]mobile$/appId: $aivo_ios_id/" {} +
maestro test "$aivo_flows_ios/screen-certification/teacher-gradebook-detail.yaml"
```

## Screen and state assertions

Loading is timing-sensitive on a live candidate. The new component tests cover local control behavior and selected result states, while the flows use terminal states after service reads. Fault injection and restricted fixtures are still needed for states the table leaves open.

| Screen | Reachable roles | Flow | Assertions and remaining states |
| --- | --- | --- | --- |
| AdultJourneyWorkspace | Adult roles | `launch/cold-invitation.yaml`, `launch/cold-request.yaml` | Launch and server-inspected invitation or request on the auth-entry build. Role workspace actions, in-flight decisions and negative outcomes still need fixtures. |
| BaselineReadiness | Parent | `flows/baseline-handoff.yaml` | Existing first start and handoff path. Already-completed readiness, read failure and denied roles need distinct cases. |
| Billing | Parent | `flows/billing-play-lifecycle.yaml`, `flows/billing-restore-empty.yaml`, `flows/parent-pro-subject-selection.yaml`, `flows/cross-tenant-denial.yaml` | Android store lifecycle, empty restore, Pro selection and foreign learner denial. Signed Apple purchase and error controls still need store or device fixtures. |
| BrainCloneWatch | Parent | — | Need ready, delayed and failed clone projections and a test of review controls. |
| BrainInsights | Parent and caregiver via Main Brain, teacher and therapist via adaptive route | — | Need scoped evidence, empty findings, retry and explicit denial for each role. |
| CareTeam | Parent | `flows/care-team-invitation-access.yaml` | Invitation, accepted seat, scoped access and revoke. Full control coverage and unavailable state remain. |
| CaregiverExtras | Caregiver | `flows/caregiver-journey.yaml`, `caregiver-iep-advisory.yaml` | Assignments navigation, goals navigation, exact released goal with fixture. Need populated assignments, activity state and errors. |
| CaregiverHome | Caregiver | `flows/caregiver-journey.yaml`, `caregiver-access-boundary.yaml` | Resolved grant and visible scope. Need no-grant, revoked-grant and action receipts. |
| CaregiverIepAdvisory | Caregiver | `caregiver-iep-advisory.yaml` | Existing goal projected, observer authority, untouched composer disabled, acknowledgment wording. Writes and authoritative rejection require disposable state. |
| CaregiverTasks | Caregiver | `caregiver-observation-request-missing.yaml` | Missing observation request is handled from the real request list, with a working scope switch. Populated request, confirmed empty, failure and retry cases remain. |
| CorrectionNotice | Parent, teacher | — | Requires issued correction and a denied role fixture. |
| EditLearner | Parent | `flows/deeplink-parent-edit-form-scheme.yaml` | Actual edit form and visible controls. Write, unsaved-change handling and error paths remain. |
| FacilitatorHome | Community facilitator | — | No facilitator cohort fixture is defined in the reviewed mobile seed. |
| GuardianPinReset | Parent with Clerk account entry | — | Needs linked Clerk guardian roster and secure-PIN exercise on a disposable account. |
| GuardianProgress | Parent, caregiver | `parent-schedule-and-progress.yaml`, `flows/caregiver-journey.yaml` | Parent selection follows the actual learner into the scoped screen. Caregiver tab coverage is entry only. Mastery content and remaining states need fixtures. |
| IepCreate | Teacher, therapist | `flows/iep-lifecycle.yaml` | Existing teacher draft flow. Its older post-save selector requires candidate confirmation. Therapist and non-draft states remain. |
| IepImport | Teacher, therapist | — | Requires synthetic source document, device-picker input and canonical outcome fixtures. |
| IepLivingCanonical | Teacher, therapist | — | Coordinate canonical activation, amendment, permission and service logs with CX-2/S12. |
| LearnerDetail | Parent, teacher, therapist, caregiver where granted | `flows/deeplink-parent-curriculum-tab.yaml`, `flows/cross-tenant-denial.yaml` | Parent curriculum tab and foreign learner denial. Need the other roles' detail paths and tab controls. |
| LearningProfile | Parent | — | Needs completed Discovery/family profile and acknowledgment fixtures. |
| ParentAdaptiveDetail | Parent | `parent-adaptive-views.yaml` | Routes for This Week, Plan Changes, Digest and Tutor Memory with real projection context. Seeded memory, deletion and negative outcomes remain. |
| ParentBrain | Parent and caregiver | `parent-main-brain.yaml` | Real parent task-count read and profile control. Caregiver task scope and task completion remain. |
| ParentBrainProfile | Parent | `parent-main-brain.yaml` | Opens and cancels a correction on a built synthetic learner profile. Submission and offline queue still need fixtures. |
| ParentCalendar | Parent, caregiver with schedule permission | `parent-schedule-and-progress.yaml` | Parent learner selection and server-returned scheduled-session count, including zero. Event fixtures, caregiver access and negative states remain. |
| ParentClasswork | Parent | `parent-sharing-empty.yaml`, `parent-classwork-offline.yaml` | Confirmed empty and Android offline service failure, retry after reconnect. Populated imported rows and denied learner access remain. The caregiver shell can render this component but has no registered route to it. |
| ParentCoLearningJoin | Parent | — | Needs active invitation and two authenticated participants. |
| ParentCoLearningSession | Parent | — | Needs co-learning session, confirm/decline and evidence/expiry fixtures. |
| ParentContinuity | Parent | `parent-continuity-review.yaml` | Canonical links and transition reads, school search is idle, cannot submit before selecting a destination. Search and approval outcomes remain. |
| ParentFocus | Parent and caregiver when enabled | `flows/parent-focus-center.yaml` | Parent pairing code and expiry. Requires post-v1 profile. Caregiver route and two-device confirmation need separate coverage. |
| ParentHome | Parent | `flows/parent-learner-switch.yaml`, `parent-schedule-and-progress.yaml` | Parent roster and learner isolation across the home and other learner-scoped screens. Care and activity dashboard state variants remain. |
| ParentIepFamilyActions | Parent | — | Needs released notice/report and signature-authority fixture. |
| ParentIepReviewCanonical | Parent | — | CX-2 owns S12 authoring. Active, scheduled, lapsed and consent states need device coverage. |
| ParentNotifications | Parent, caregiver | `flows/messages-notification-destinations.yaml` | Parent link to unread lesson notice, legacy notification and mark-read persistence. Caregiver and empty/error states remain. |
| ParentPortfolio | Parent | `parent-sharing-empty.yaml` | Service-confirmed empty shared work. Pinned revision, read failure and unshared state remain. |
| ParentReports | Parent | `parent-schedule-and-progress.yaml` | Report destination receives the selected learner. Preview, sharing, requests and confirmed empty states need report fixtures. |
| ParentSessions | Parent, caregiver with schedule permission | `parent-schedule-and-progress.yaml`, `flows/session-review.yaml` | Parent learner scoping. Existing Android flow loads older sessions, opens a server-completed session and checks a nonexistent session. Caregiver and iOS history need runs. |
| ParentSuggestionDetail | Parent | `pending-fixture/parent-suggestion-approve.yaml` | Existing flow awaits synthetic suggestion fixture. Mutation and error states still need device proof. |
| ParentSuggestions | Parent | `pending-fixture/parent-suggestion-approve.yaml` | Existing pending flow; empty, offline and disabled decisions remain. |
| ParentSupportRequests | Parent | `parent-sharing-empty.yaml` | Confirmed empty, refresh returns the empty state. Populated shares, acknowledgment, partial and denied states remain. |
| ProvisionLearner | Teacher | `teacher-provisioning-validation.yaml` | Opens live form, validates malformed guardian email and disables creation. Creation write, resulting roster and invitation need per-run synthetic identity. |
| RoleReports | Teacher, therapist, caregiver | `caregiver-access-boundary.yaml` | Caregiver grant deliberately withholds reports. Populated states, report actions and controlled outages remain for all roles. |
| SessionReview | Parent | `flows/session-review.yaml` | Completed fixture row and missing session. Other outcome, read error and iOS exercise remain. |
| SignedInAdultInvitation | Addressed adult; existing-account role depends on invitation | `flows/collaboration-invitation-acceptance.yaml` | Existing collaboration recipient flow. Wrong recipient, expired and declined branches remain. |
| TeacherAssignments | Teacher | `flows/teacher-journey.yaml` | Native assignment destination reached and read. Needs scoring, category and validation cases on isolated staging data. |
| TeacherCalendar | Teacher | — | Needs upcoming and empty classes with calendar event fixtures. |
| TeacherGradebook | Teacher | `teacher-gradebook-detail.yaml` | Mastery list details and close, independent points tab and known synthetic grade. Component tests cover loading, empty, unavailable and permission states. Candidate failure cases remain. |
| TeacherHome | Teacher | `flows/teacher-journey.yaml` | Teacher role shell, dashboard and roster navigation. Use CX-1 to verify exact roster counts and privilege removal. |
| TeacherIep | Teacher | `flows/teacher-journey.yaml`, `flows/iep-lifecycle.yaml` | IEP tab and staff draft entry. Canonical data and empty/error states remain. |
| TeacherImplementation | Teacher | `teacher-canonical-implementation.yaml` | Reads the named learner's canonical plan, exact classroom accommodation and required reason validation in the blocker form. Acknowledgment, submission and controlled write failures remain. |
| TeacherQuizzes | Teacher | — | Needs teacher-owned quiz and disposable submissions, plus create and cancel controls. |
| TeacherSyllabus | Teacher | `flows/teacher-curriculum-dirty-publish-blocked.yaml`, `flows/teacher-curriculum-web-handoff.yaml`, `flows/teacher-curriculum-revision-publish.yaml` | Per-run curriculum drafts, unsaved changes, publish, handoff and source. Additional empty and authority variants remain. |
| TeacherTeach | Teacher | `teacher-class-board.yaml` | Selects a real classroom and goal, enabling class session start. Group writes and start receipt require a per-run session. |
| TeacherTeachLive | Teacher | `teacher-class-board.yaml` | Exact real class session shows controls and synthetic learner roster. Command dispositions, stale/error and offline states remain. |
| TeacherTeachReview | Teacher | `teacher-class-board.yaml` | Exact session review loads real projection sections. Recommendation receipts and unavailable or forbidden states remain. |
| TeacherWeekly | Teacher | `flows/classroom-sync.yaml` | Existing Android assertion for exact classroom context, real integration freshness and open-web control. iOS, planning writes and repair paths remain. |
| TherapistAdaptiveCare | Therapist | `therapist-adaptive-care.yaml` | Caseload-scoped overview and observation evidence controls, submission disabled without data. Write, receipt and denied roles remain. |
| TherapistCalendar | Therapist | `therapist-session-detail.yaml` | Calendar shows same exact synthetic session as sessions history. Empty, error and insufficient history remain for simulator runs. |
| TherapistGoals | Therapist | `flows/therapist-journey.yaml` | Existing goals destination. Authority, real goal details and progress state remain. |
| TherapistHome | Therapist | `flows/therapist-journey.yaml` | Dashboard and caseload destination. Named caseload data and absence after relationship removal remain. |
| TherapistNotes | Therapist | `flows/therapist-journey.yaml` | Existing canonical learner's note composer and server-confirmed note save. Retry and duplicate submission variants remain. |
| TherapistSessions | Therapist | `therapist-session-detail.yaml`, `flows/therapist-journey.yaml` | Exact session row opens and closes the note area. Empty draft cannot submit. Provider service delivery and reconnect states still need receipts. |
| WorkspaceHandoff | Adults with a web-only workspace | — | Needs role-scoped workspace handoff fixture and browser return. |

The shared access scope also has a caregiver check in `caregiver-access-boundary.yaml`: the actual grant for `learner.alpha` displays as accepted before the restricted Reports route is opened.
