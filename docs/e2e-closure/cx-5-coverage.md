# CX-5 mobile screen coverage

This table maps learner and shared screens from `docs/journey-inventory.json` to runnable Maestro flows and outstanding evidence. Family and staff screen coverage has a companion table in `cx-5-adult-coverage.md`. The flows exercise an installed candidate against synthetic fixtures. Every new flow is awaiting a simulator receipt. Preserve the `Unverified` status in `docs/qa/completeness/LEDGER.csv` until the integration lead records a same-build receipt.

## Run the screen checks

Paths in the table are relative to `apps/mobile/.maestro/`. New flows in `screen-certification/` run by direct invocation. The recurring planner requires measured timing for new scheduled flows. The integration lead can enroll them after the first measurement and fixture review.

Run with an English-language candidate and the fixture variables below. The audit fixture must be synthetic. Supply credentials and the four-digit PIN from the local environment or secret store. Run the Android-only flow on Android. Run any flow that changes a fixture independently of other flows using that fixture.

```sh
node scripts/ci/run-maestro-with-secure-pin.mjs --require-pin -- \
  maestro test apps/mobile/.maestro/screen-certification/learner-work.yaml
```

Pass another learner flow path to run it. For flows without learner sign-in, omit `--require-pin`. The device build must use the same backend and authentication mode as the seeded accounts. Copy assertions match the English catalog. Use unique fixture text and escape any metacharacters in fixture values used as Maestro patterns.

The learner helper uses the legacy device handoff. Use the launch suite for the Clerk Account Entry v2 first-run and pairing path. For iOS, retarget a temporary copy of the Maestro workspace to the iOS bundle ID, preserving the helper paths.

```sh
cx5_ios_flows=$(mktemp -d)
cp -R apps/mobile/.maestro/. "$cx5_ios_flows/"
cx5_ios_bundle=$(node -p "require('./apps/mobile/app.json').expo.ios.bundleIdentifier")
find "$cx5_ios_flows" -name '*.yaml' -exec \
  sed -i '' "s/^appId: com[.]aivo[.]mobile$/appId: $cx5_ios_bundle/" {} +
node scripts/ci/run-maestro-with-secure-pin.mjs --require-pin -- \
  maestro test "$cx5_ios_flows/screen-certification/learner-work.yaml"
```

| Flow | Candidate fixture and extra variables |
| --- | --- |
| All learner flows | `MAESTRO_PARENT_EMAIL`, `MAESTRO_PARENT_PASSWORD`, `MAESTRO_LEARNER_ID`, `MAESTRO_LEARNER_NAME`, `MAESTRO_LEARNER_PIN` for a rostered learner. My work requires a profile with normal learner navigation enabled. |
| `learner-work`, `learner-work-offline` | `quiz.assigned_unsubmitted` as `MAESTRO_QUIZ_ID`, visible on Today under My work. Upcoming, Needs a look and Done have no rows for the work filter test. |
| `learner-calm` | A profile with the Breathing regulation tool in its group. The flow changes the view's local low-stimulation mode and resets it. |
| `learner-setup`, `learner-setup-offline` | Learner preferences read succeeds when online. The former flow changes and restores a session-only setting. The offline case checks a failed read and in-place retry. |
| `learner-homework-saved`, `learner-homework-offline` | `homework.ready` as `MAESTRO_ASSIGNMENT_ID`. Supply the English problem text pattern as `MAESTRO_CX5_HOMEWORK_PROBLEM_PATTERN` for the saved flow. The saved route may start or resume the fixture's workspace, so use a freshly converged assignment before running it. |
| `learner-quiz-list` | `quiz.assigned_unsubmitted` as `MAESTRO_QUIZ_ID` and its displayed `MAESTRO_CX5_QUIZ_TITLE`. |
| `learner-session-review` | `session.completed_alpha` as `MAESTRO_SESSION_ID`, its displayed title as `MAESTRO_CX5_SESSION_LESSON_TITLE`, a nonexistent UUID as `MAESTRO_CX5_MISSING_SESSION_ID`, and a known foreign learner session as `MAESTRO_CX5_FOREIGN_SESSION_ID` plus `MAESTRO_CX5_FOREIGN_SESSION_LESSON_TITLE`. |
| `learner-tutor-path` | A visible, accessible tutor identified by `MAESTRO_LESSON_TUTOR_SLUG` and an existing level whose delivery band is `MAESTRO_CX5_PATH_DELIVERY_BAND`. |
| `learner-projects` | Projects enabled. `MAESTRO_CX5_PROJECT_ID`, `MAESTRO_CX5_PROJECT_QUESTION` and `MAESTRO_CX5_PROJECT_REVISION` name an owned project and its saved text revision. `MAESTRO_CX5_MISSING_PROJECT_ID` is a nonexistent UUID. |
| `learner-portfolio` | One private portfolio entry as `MAESTRO_CX5_PORTFOLIO_TITLE`, pinned to the `MAESTRO_CX5_PROJECT_REVISION` above. |
| `learner-voice` | Voice enabled. An owned project as `MAESTRO_CX5_PROJECT_ID`, an active goal as `MAESTRO_CX5_VOICE_GOAL` and one non-empty support-card strength as `MAESTRO_CX5_SUPPORT_CARD_STRENGTH`. |
| `learner-downloads` | Offline packages enabled and verified downloads supported by the build. Seed a not-yet-downloaded grant under `MAESTRO_CX5_DOWNLOAD_ID` with `MAESTRO_CX5_DOWNLOAD_TITLE`. Use an independent device state for each run. |
| `learner-special-needs` | Saved reading and speech word strings (`MAESTRO_CX5_READING_WORD`, `MAESTRO_CX5_SPEECH_WORD`) and a focus task title (`MAESTRO_CX5_FOCUS_TASK`). |
| `learner-classwork-item` | A connected learner with current classwork, a working source link and `MAESTRO_CX5_CLASSWORK_ID`, `MAESTRO_CX5_CLASSWORK_TITLE`. Supply a known foreign record as `MAESTRO_CX5_FOREIGN_CLASSWORK_ID` and `MAESTRO_CX5_FOREIGN_CLASSWORK_TITLE`. The owned item writes its opened state. |
| `learner-rewards` | A learner with recognition evidence so the expected English win label (`MAESTRO_CX5_RECOGNITION_LABEL`) appears in the list for the device's presentation. |
| `learner-review-check` | A fresh review for `MAESTRO_CX5_REVIEW_CHECK_ID`, `MAESTRO_CX5_REVIEW_PROMPT`, `MAESTRO_CX5_REVIEW_CHOICE_INDEX` and the expected server `MAESTRO_CX5_REVIEW_OUTCOME`. Use a fresh occurrence for each run because answering consumes it. |
| `parent-privacy` | Parent credentials and a guarded learner's `MAESTRO_CX5_LEARNER_FULL_NAME`, plus a live account session. |
| `adult-change-password` | Run for parent, caregiver, teacher and therapist accounts on a build where the legacy password change is enabled. `MAESTRO_CX5_ADULT_ROLE` is the lowercase role slug, `MAESTRO_CX5_ADULT_ROLE_LABEL` the display label in the login helper, `MAESTRO_CX5_ADULT_EMAIL` and `MAESTRO_CX5_ADULT_PASSWORD` the corresponding credentials. The flow opens the form without submitting. |
| `adult-access-scope` | Run once each as caregiver and therapist with the same `MAESTRO_CX5_ADULT_*` variables. Use a single accessible synthetic learner (`MAESTRO_CX5_GRANT_LEARNER_ID`), an expected permission (`MAESTRO_CX5_GRANTED_PERMISSION`), a withheld permission (`MAESTRO_CX5_WITHHELD_PERMISSION`) and a nonexistent grant UUID (`MAESTRO_CX5_MISSING_GRANT_ID`). |
| `parent-resources` | Use a parent and an initially unsaved article that appears once in the resource library (`MAESTRO_CX5_RESOURCE_TITLE`). The flow saves then removes it. Restore the fixture if the flow stops between those actions. |
| `caregiver-resources` | Caregiver credentials with resource and Messages access, and a resource card expected under `MAESTRO_CX5_CAREGIVER_RESOURCE_CARD`. |
| `focus-device-setup` | Focus-enabled candidate with legacy entry and a fresh device without enrollment. The flow opens the pairing form without submitting a code. |

## Screen and state matrix

Roles describe the native paths found during the inventory pass. A flow name records the path asserted in source. A dash marks a missing flow for that screen. Existing flows listed here still require candidate receipts for CX-5.

| Screen | Roles | Flow file | Assertions present | Remaining states or blockers |
| --- | --- | --- | --- | --- |
| AccessScope | Caregiver, therapist | `screen-certification/adult-access-scope.yaml`, `flows/caregiver-restricted-section.yaml`, `flows/care-team-invitation-access.yaml` | Effective permissions, missing and withheld grants, caregiver restricted access and actual invitation/revocation | Empty and denied grants, pending invites and offline retry |
| AccountEntry | Signed out | `launch/account-and-learner.yaml` | Clerk account entry, real password, restored parent session and learner handoff | Address mismatch, credential migration, recovery and passkeys |
| AccountInvitation | Invited adult | `launch/cold-invitation.yaml` | Cold invitation entry | Address mismatch, role-by-role completion, used/expired token and service failure |
| AccountSecurity | Signed-in adults | `launch/account-and-learner.yaml` | Parent explicitly pairs device before the learner profile becomes available | Remaining roles and password, phone, passkey, permissions and error states |
| AccountStepUp | Signed-in adults with a protected operation | — | — | Step-up provider and protected action fixtures |
| Assessment | Parent, caregiver, teacher, therapist | `pending-fixture/fd2-assessment-discovery.yaml` | Parent assessment card opens with synthetic learner | Remaining contributors, denied link, errors and saved exit |
| AuthScreens | Signed out | `flows/login-parent.yaml`, `flows/login-caregiver.yaml`, `flows/login-teacher.yaml`, `flows/login-therapist.yaml` | Legacy credentials and expected role shell | Wrong credentials, upstream unavailable, optional method states |
| Badges | Learner | — | — | Learner shell has a `badges` case. Establish any current entry and seed earned badge, empty and failed reads. |
| Baseline | Parent, learner via wrapper | `flows/baseline-handoff.yaml` | Parent readiness to learner baseline resume | Other eligible contributors, all result states and injected read/write failures |
| BrainCloneWatch | Parent | — | — | Approved replay, real build stages, delayed/failed jobs, pause and adjustments require brain job fixtures |
| BrainInsights | Teacher, therapist | — | — | Learner-scoped mastery and findings with corresponding grants, plus empty, denial and failed reads |
| Calm | Learner | `screen-certification/learner-calm.yaml` | Regulation grid, low-stimulation toggle, breathing, AAC needs board selection and clearing, back to grid and home | Audio, request-adult paths and profile-gated tools. Loading and empty regulation catalog are inapplicable to the local grid. |
| ChangePassword | Parent, caregiver, teacher, therapist with legacy password | `screen-certification/adult-change-password.yaml` | Opens all three password fields and submit | Isolated change and restoration, invalid credentials, upstream error |
| Classwork | Learner | — | — | Public `/learner/classwork` resolves to My work. Find a current entry to the legacy component before expecting a receipt. |
| ClassworkItem | Learner | `screen-certification/learner-classwork-item.yaml` | Own classwork data, companion and provider controls, foreign record does not leak | Consent-denied, empty and offline states, companion write and provider handoff |
| ClerkAuth | Signed out | `flows/clerk-adult-signin.yaml`, `flows/clerk-email-wrong-code.yaml`, `flows/clerk-navigation-back.yaml` | Clerk OTP and wrong-code state, back navigation | Provider-debt social states, offline recovery, every adult role |
| Complete | Learner | `flows/learner-lesson-complete.yaml`, `flows/learner-lesson-complete-recovery.yaml` | Lesson-shell completion and recovery | Verify the legacy native completion screen independently where still mounted, plus reward and regulation follow-through |
| CorrectionNotice | Parent, teacher | — | — | Correctable incident with scoped access, no-record, permission, ack and error fixtures |
| EntryCheck | Learner | `flows/entry-check-rhythm.yaml` | Profile and tutor fixture opens bounded cadence check and exercises task | Other check outcomes, offline read and reconnect |
| FacilitatorHome | Community facilitator | — | — | Seed a facilitator with an eligible local workspace |
| FocusDeviceSetup | Learner device before sign-in and eligible signed-in adults | `screen-certification/focus-device-setup.yaml` | Signed-out entry and pairing form | Signed-in entries, actual Android and iOS authorization, safe test pairing, denied hardware permissions |
| Gradebook | Learner | — | — | Learner shell has a legacy gradebook case. Confirm its current entry, and seed learner mastery and runs. |
| Homework | Learner | `screen-certification/learner-homework-saved.yaml`, `screen-certification/learner-homework-offline.yaml`, `flows/deeplink-stage-homework-mode.yaml` | Saved work opens exact workspace, Android offline list and recovery, existing mode selection | Intake actions and typed/photo outcomes await CC-1 and candidate model/consent fixtures. iOS offline requires device controls. |
| HomeworkSession | Learner | `screen-certification/learner-homework-saved.yaml`, `flows/deeplink-homework-assignment-scheme.yaml` | Assignment-specific session with real problem, missing assignment does not substitute work | Typed/photo outcomes, separate forbidden/expired recovery and offline chat retry |
| InviteGate | Signed-out invited adult | `flows/collaboration-invitation-acceptance.yaml`, `flows/push-deeplink-open.yaml` | Addressed invite acceptance and consumed replay | Other token types and roles, offline/unavailable preview |
| LearnerBaseline | Learner | `flows/baseline-handoff.yaml`, `pending-fixture/lj-ws3-discovery-child.yaml` | In-progress baseline resumes | All discovery outcomes, offline persistence and finished state |
| LearnerDownloads | Learner | `screen-certification/learner-downloads.yaml` | Real package title, download control and ready result | Offline launch and refresh, denied/expired grant, empty catalog, failed verification |
| LearnerHome | Learner | `screen-certification/learner-calm.yaml`, `flows/learner-stage-today.yaml` | Return to the learner home, optional Today branch | Distinct fixture per presentation level and Today error states |
| LearnerMyWork | Learner | `screen-certification/learner-work.yaml`, `screen-certification/learner-work-offline.yaml` | Four filters, honest empty, seeded quiz handoff, Android offline unavailable and retry | Device receipt for iOS resilience, explicit forbidden and full per-source data. Loading state is exercised in RNTL until a slow fixture read is available. |
| LearnerPortfolio | Learner | `screen-certification/learner-portfolio.yaml` | Private item, preview action and pinned content | Empty/unavailable, permission changes, share/revoke and offline variants |
| LearnerProjectWorkspace | Learner | `screen-certification/learner-projects.yaml` | Saved question and revision, save action present, nonexistent project unavailable | Save and conflicting edits, photo access, milestones, feedback and offline draft |
| LearnerProjects | Learner | `screen-certification/learner-projects.yaml` | Owned project renders and opens its workspace | Reviewed templates, create result, empty and unavailable/offline states |
| LearnerSessionReview | Learner | `screen-certification/learner-session-review.yaml` | Own summary title, missing and foreign provider outcomes without leakage | Transient failure, offline retry, scored and unscored summary variants |
| LearnerSetup | Learner | `screen-certification/learner-setup.yaml`, `screen-certification/learner-setup-offline.yaml`, `screen-certification/learner-rewards.yaml` | Support floor, preferences and device-local toggle, adult panel, entry from Rewards, Android failed read and retry | Persisted edits, granted/required supports, offline queue/replay and iOS offline |
| LearnerSurfaces | Learner | `pending-fixture/lj-scratchpad-turnin-touch.yaml` | Pending scratch-pad turn-in path | Surface registry, all permitted tools and typed offline/denied results |
| LearnerVoice | Learner | `screen-certification/learner-voice.yaml` | Active goal and support-card content, goal and sharing controls | Goal and card writes, refused share, empty, loading, offline and retry states |
| LearnerWork | Teacher, therapist | `pending-fixture/lj-scratchpad-turnin-touch.yaml` | Pending adult scratch history, preview, step and verdict | Repeat as each authorized role, and prove access denial, empty and offline list |
| LearningProfile | Parent | — | — | Scoped learner profile, allowed edit and acceptance, verified offline content and wrong learner |
| LinkRecovery | Learner, parent, caregiver, teacher, therapist | `flows/deeplink-wrong-role-recovery-scheme.yaml`, `flows/deeplink-wrong-role-recovery.yaml` | Wrong-role recovery for learner to parent link | Every other role, malformed and unsupported link, and retry after a role switch |
| LinkedAssessment | Parent, teacher, learner | — | — | Linked discovery assignment through each role, learner consent and denial fixtures |
| Login | Signed out | `flows/login-parent.yaml`, `flows/login-learner.yaml`, `flows/login-caregiver.yaml`, `flows/login-teacher.yaml`, `flows/login-therapist.yaml` | Canonical logins to real role shells | Fresh/empty learner profile on all device classes, failed network and alternate auth methods |
| Messages | Parent, caregiver, teacher, therapist | `flows/messages-notification-destinations.yaml`, `flows/offline-resume.yaml` | Parent notification entry, destination, offline unavailable and retry | Role-specific inboxes, send and attachments, selected thread errors and permission |
| NativeDiscoveryReview | Parent, teacher | — | — | Discovery-session, non-overlapping parent/teacher reviewer records and authority-required correction |
| NativePreparation | Signed out by assessment request, parent, teacher, learner after sign-in | `launch/cold-request.yaml` | Synthetic private request opens from cold process and reaches server-inspected state | Each signed-in role with active and gated Discovery handoff, plus failed reads |
| Onboarding | Parent | `flows/onboarding-school-district-control.yaml`, `flows/onboarding-school-external-only.yaml` | Real school searches and district/external control state | Other modes, partial save, denied or offline continuation |
| Path | Learner | `screen-certification/learner-tutor-path.yaml` | Tutor-specific path and server delivery band | Empty/new learner, loading, failed levels and subsequent retry |
| PinGate | Learner | `flows/login-learner.yaml`, `flows/language-pin-gate.yaml`, `launch/account-and-learner.yaml` | Profile tile, given name, real PIN, translated gate and explicit post-pairing sign-in | Wrong PIN, limits, lockout and connectivity errors |
| Play | Learner | — | — | Quest/shop/challenge evidence uses seeded engagement and adequate test currency, without purchasing real items |
| Privacy | Parent | `screen-certification/parent-privacy.yaml` | Family learner, actual sessions and published policy list | Export file, deletion receipt, consent writes, empty/denied states await dedicated fixtures |
| Quizzes | Learner | `screen-certification/learner-quiz-list.yaml`, `screen-certification/learner-work.yaml`, `flows/deeplink-learner-quiz-cold-scheme.yaml` | Assigned quiz in My work and My quizzes opens exact take view and submit control | Submission and duplicate, denied, empty and no network |
| ResourceDetail | Parent, caregiver | `flows/deeplink-resource-slug.yaml`, `flows/deeplink-resource-slug-scheme.yaml` | Parent real article slug and missing slug case | Caregiver path, offline and role permission where applicable |
| Resources | Parent, caregiver | `screen-certification/parent-resources.yaml`, `screen-certification/caregiver-resources.yaml` | Parent real article save and removal, caregiver live resource card and Messages handoff | Empty, permission and error states, offline retry |
| ReviewCheck | Learner | `screen-certification/learner-review-check.yaml` | Real prompt and server outcome after one response | Retry without connectivity, answered/reopen, invalid ID and other outcome variants |
| Rewards | Learner | `screen-certification/learner-rewards.yaml` | Real recognition evidence and preferences handoff | Quiet-mode write, empty, unavailable and denied reads |
| Settings | Parent, caregiver, teacher, therapist | `screen-certification/adult-change-password.yaml`, `flows/language-settings-change.yaml`, `flows/language-settings-restart-later.yaml` | Adult password entry where enabled, parent language changes and restart | Account details, device session control, feature-gated security, failed saves and remaining role-specific controls |
| SpecialNeeds | Learner | `screen-certification/learner-special-needs.yaml` | Real reading, speech and focus data, all four tabs, feelings UI | Isolated recording for every sub-mode, loading, offline, denied and retry states |
| StudioSequence | Learner | `acceptance/persona-s8-reserve.yaml`, `acceptance/persona-s13-high-support.yaml` | Configured reserve and accessibility persona checks | Broader generated-lesson fixtures, supported task types and durable reconnect receipts |
| TutorPreview | Learner | `screen-certification/learner-tutor-path.yaml`, `flows/lesson-explainer-preview.yaml` | Exact tutor preview from a real entry and existing start control | Locked/unready circuits, consent and unavailable retry |
| TutorStage | Learner | `flows/learner-lesson-complete.yaml`, `flows/learner-lesson-complete-recovery.yaml`, `flows/learner-stage-v1.yaml` | Full lesson completion, recovery and stage variant | Generated lessons with additional task kinds, broad error and entitlement variants |
| Tutors | Learner | `screen-certification/learner-tutor-path.yaml`, `flows/lesson-explainer-preview.yaml` | All-tutor query, selected tutor from the live registry and route to preview | Paused serving, empty registry, loading and isolated retry |
| WebHandoff | Learner, parent, caregiver, teacher, therapist as permitted by route | `flows/teacher-curriculum-web-handoff.yaml` | Existing teacher handoff | Route-specific adult and learner recovery, receipt and unavailable confirmation |
| WelcomeAccept | Invited adult | `flows/push-deeplink-open.yaml`, `launch/cold-invitation.yaml` | Invitation link enters supported invitation surface | Confirm which invitation disposition reaches this component on candidate, acceptance for all roles and provider failures |
| WorkspaceHandoff | Authorized admin/staff web-only roles | — | — | Staff test accounts and account-entry build needed to reach native-to-web handoff |
