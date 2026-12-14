# D15 · One product

## Owner approval · Invitation expansion and next phase

**Owner approval received on 13 December 2026, Chicago time.** The owner reviewed the original D15 samples at `5735ec2749d4f27dbe740db23192c173f4256152`, identified missing invitation journeys and gave advance approval to add those journeys in Phase A and proceed when complete. The owner’s instruction was “Yes proceed to add the missing journeys into Phase A once you complete proceed. record this as approval”. The owner has not claimed a separate inspection of the new files.

**Condition met in the design review.** The [invitation hub](../../../design/samples/2026-12-one-product/invitations.html), [Arabic hub](../../../design/samples/2026-12-one-product/invitations-ar.html), senders, recipients, management and onboarding are in `3f166563d1a9b0db35ce5a0e1c5f53a9084d09eb`. The lead may carry this approval into the D15 gate record without another request for design approval. This instruction does not select an unchosen sign-in variant, authorize new roles or data sharing, change legal terms, waive verification, enable flags or authorize deployment.

**For the fourth lead session.** Record the approval and the extension SHA in the D15 decision and status files. Apply the required integration review and open Phase B when the prerequisites are present. The first implementation step is shared primitives, their unit tests and design-system examples. The integration status at `b248b466` still schedules the review after the remaining Phase A data work. The release and service gates remain separate.

## Phase A extension · Invitation journeys

### 1. Revisions

Started from `d43c8baff0d4c017737cb14fac7ed8d44ff456bd`. The last design commit is `3f166563d1a9b0db35ce5a0e1c5f53a9084d09eb`. All 452 files in the sample folder were compared with the GitHub tree at that commit. All hashes matched.

### 2. Status and files

The requested design extension is complete. The [per-page directory](../../../design/samples/2026-12-one-product/README.md#page-and-capture-directory) shows the four sizes in both directions. Each HTML change below includes its Arabic counterpart.

| File under `design/samples/2026-12-one-product/` | Coverage |
| --- | --- |
| `index.html` | Show all three invitation routes next to the first review action. |
| `access.html` | Add a visible invitation link outside the example selector. |
| `family-account.html` | Add family invite, activity and family-owned school-link actions to the care team. |
| `teacher-class.html` | Open the guardian request from My class. |
| `invitations.html` | Provide separate send, manage and recipient entries for each sender. |
| `invitation-hub.css` | Keep group labels and actions visible on phone, tablet and desktop. |
| `family-invitations.html` | Choose one learner and a co-parent, caregiver, teacher or therapist, permissions and duration. |
| `district-invitations.html` | Invite a school through its administrator, choose staff at a school, or invite a district administrator. |
| `school-link.html` | Show the roster request separately from the family’s own sharing request. |
| `invitations.css` | Style account, confirmation, activity and recovery states with shared tokens. |
| `invitations.js` | Connect sender review, sample delivery, account verification and registration, decision and scoped workspace. Track pending, replaced, failed, expired, withdrawn, declined and accepted cases in memory. |
| `invitation-roster.js` | Match a verified guardian, show correction, current parent and stale record cases, then require the recipient’s own confirmation. |
| `invitation-link.js` | Require the family owner and destination administrator to approve the same sharing preview before final confirmation. |
| `iep-workspace.html` | Show plan history, including reason, actor, change, date and unavailable or empty records. |
| `clinical.js` | Add a temporary history entry after the sample confirmation and support history recovery. |
| `README.md` | Document the routes, real source distinctions, privacy limits, walkthrough and checks. |
| `verify.cjs` | Require four more destinations with linked captures. |
| `verify-invitations.cjs` | Test positive and negative paths, including privacy before matching and old links after a resend. |
| `shots/` | Add 32 bilingual first screens and refresh affected existing views. |

### 3. Verification

The new journey check against the previous review failed at the absent hub. Now `node verify-invitations.cjs` passes 1,408 state checks, including 96 complete paths. The first integrated run exposed a previously accepted invitation when switching directly to an email preview. The link now selects an active example. `node verify.cjs` passed 336 of 336 layouts. Both use local Playwright and Chromium with `CHROMIUM_PATH=/tmp/chromium`. No service is contacted. All 1,588 static links and fragments resolve.

Chromium checked the hub, sender, activity and email views in both directions at 390, 834, 1112 and 1440 px. All 80 cases passed, with 984 keyboard stops and zero violations reported by axe. All 18 direct hub links were reached by keyboard. The accommodation history passed 50 fixture checks. `node scripts/ci/check-official-logo.mjs` passed for 72 HTML files, with the eight existing application exceptions still listed. These are sample checks, not authenticated device evidence.

### 4. Requests for the lead

The Phase B dependency to resolve first is guardian confirmation. At the inspected revision, `services/family-svc/src/lib/adult-journeys.ts` returns the matched subject and source. The confirmation in `packages/adult-journeys/src/invitations.ts` also requires issuer and permission data. Have the service and presenter owners agree on the source for these fields. Keep every unmatched response redacted. Confirm service support for refusal, delivery and onboarding on each district path before binding those screens. Route changes and new contracts remain separately governed.

### 5. Predicted behaviour and failure indicators

The owner review should work offline. A real email, persistent grant, change in live admission or access on a copied fragment would invalidate the result. A review that exposes the learner before a match or completes a record link before both parties decide fails the design. The future builds must continue to pass role-specific and disabled-flag checks.

### 6. Remaining gaps

These samples demonstrate the invited user’s first workspace. They simulate authentication, provider delivery, permissions and acceptance. No district is created. The interaction review at `850c1147` covers the original samples. Carry forward its cancel-focus, table semantics, disclosure and safe-area notes and apply them to this extension. Live role checks, mail delivery, native input, invitation replay and concurrent acceptance still need evidence from the appropriate implementation lanes.

## Phase 0 follow-up · Integration review

### 1. Revisions

Work resumed after `d43c8baff0d4c017737cb14fac7ed8d44ff456bd`. The invitation review and owner instruction above are on the branch at `8d8a270da13b97e48c2f4a1557b3c7e06d68744c`. The last two fixes follow `c21fd6f80ef80348f126898bfc9590f27aaf0f22`. Finding 27 and its follow-up notes are in `1ed179e5de5f65ae19fc5cc37cbbd6426548b54d`. Finding 28 is in `720bf5dc3adefd175f32e8bd4ed479fc6a6c326d`. All 37 file hashes match the remote commits.

### 2. Status and files

The lead closed 15, 20 and 23 and both display changes in 21. The pairing data in 21 stays with the server lane. The S5 follow-up is implemented, with history shown in the sample only. Findings 27 and 28 are delivered for lead verification. The access cases still depend on 19. Paths start under `apps/web/src/` except the script ledger.

| Item | File | Change |
| --- | --- | --- |
| 20 · d748e129 | `components/iep/parent/ParentIepReview.test.tsx` | Assert call count and arguments with supported Vitest matchers. |
| S5 · 414a87a4 | `components/iep/LivingIEP.tsx` | Retain the typed reason after a refresh of the same revision. Discard it on a real change and remove unsupported switch semantics. |
| S5 | `components/iep/LivingIEP.accommodation.test.tsx` | Exercise refresh, stale versions and the switch attributes. |
| 21 · 50dc7445 | `components/parent/views/SettingsView.tsx` | Scope access styles to the account security panel. |
| 21 | `app/account/security/page.tsx` | Return to the current role’s home. |
| 21 | `app/account/security/__tests__/page.test.tsx` | Check parent settings and four destinations. |
| 23 · ae77ccd7 | `app/teacher/students/page.tsx` | Make teacher roster and related reads explicit. |
| 27 | `components/parent/views/CalendarView.tsx` | Carry roster and event errors to the calendar controls. |
| 27 | `components/parent/views/LearnersView.tsx` | Preserve roster and combined learner statistics errors. |
| 27 | `components/parent/views/TeamView.tsx` | Distinguish a failed family invitation or grant request from an empty team. Keep HTTP access errors when a service code is also present. |
| 27 | `components/parent/views/ReportsView.tsx` | Keep access errors on reports, lesson totals and partial plan statistics. |
| 27 | `components/parent/views/SessionsView.tsx` | Forward roster, ready lesson and session errors. |
| 27 | `components/parent/ParentHomeV2.tsx` | Handle expired parent sessions and distinguish partial plan and insight errors. |
| 27 | `components/parent/ParentReadStates.test.tsx` | Check the six roster paths, family invitations, mixed failures and selective homework recovery. |
| 27 | `app/parent/progress/page.tsx` | Check roster access before showing progress or onboarding. |
| 27 | `app/parent/learners/[learnerId]/page.tsx` | Keep successful metrics visible and classify failed sources. |
| 27 | `app/parent/learners/[learnerId]/homework/page.tsx` | Retry only failed homework and learner reads. |
| 27 | `app/teacher/reports/page.tsx` | Expose report and KPI calls to the parity scan. |
| 27 | `app/therapist/__tests__/therapist-destinations.test.tsx` | Use the actual goals name lookup when testing destinations. |
| 27 | `app/therapist/__tests__/s3-read-states.test.tsx` | Exercise unavailable names, both session routes, denied access and scope selection. |
| 27 | `app/therapist/goals/page.tsx` | Load the heading independently and authorize goals and contributions from the active scope. |
| 27 | `app/therapist/sessions/page.tsx` | Surface failed names with and without a selected learner. |
| 27 | `app/therapist/caseload/page.tsx` | Preserve the no-access state ahead of a failed profile read. |
| 27 | `app/therapist/access/page.tsx` | Show access recovery for a failed scope. |
| 27 | `app/therapist/notes/page.tsx` | Use the scope error for recovery. |
| 27 | `components/therapist/TherapistContextSwitcher.tsx` | Present failed name reads separately from access. |
| 27 | `components/therapist/TherapistScope.tsx` | Report access codes and avoid a duplicate profile read on Goals. |
| 27 | `components/parent/ParentLearnerContext.tsx` | Expose the roster error code alongside the existing status. |
| 27 | `components/parent/focus/FocusPausedView.tsx` | Keep recovery available when Focus is paused. |
| 27 | `components/parent/focus/FocusReadStates.test.tsx` | Cover ten Focus scenarios across both views. |
| 27 | `components/parent/views/FocusCenterView.tsx` | Retry unavailable roster, session and device reads independently. |
| 27 | `components/prelearner/PreparationInvites.tsx` | Show translated errors for both assessment inboxes and preserve a genuinely empty inbox. |
| 27 | `components/prelearner/PreparationInvites.test.tsx` | Exercise Spanish recovery, successful empty, private errors and sign-in. |
| 27 | `components/caregiver/CaregiverViews.tsx` | Preserve codes across all six caregiver views and make plan and report reads explicit. |
| 27 | `components/caregiver/CaregiverViews.reads.test.tsx` | Exercise both access failures on each caregiver view. |
| 27 | `components/states/ErrorState.tsx` | Offer sign-in for an expired session and suppress invalid retries. |
| 27 | `components/states/ReadAccess.tsx` | Distinguish a session failure from a refusal and prioritize them over a transient error. |
| 27 | `components/states/ReadAccess.test.tsx` | Check four components, mixed failures and Arabic sign-in. |
| 27 | `components/teacher/TeacherListRead.tsx` | Render the sign-in link when the teacher session has ended. |
| 27 | `components/care-workspace/CarePage.tsx` | Use access-specific copy and actions in the care workspace. |
| 27 | `components/home/HomeBits.tsx` | Use access-specific actions when a partial read fails. |
| 27 | `scripts/adult-surface-copy-ratchet.json` | Lower the prelearner count from 120 to 117. |
| 28 | `app/teacher/quizzes/__tests__/delete-heading-focus.test.tsx` | Provide the number formatter on the quiz deletion test. |
| 28 | `app/teacher/assignments/__tests__/score-sheet.test.tsx` | Provide the number formatter on the assignment score sheet test. |

The caregiver, therapist and related test rows above include the earlier changes in `ae77ccd7`. The goals page now owns the heading read. No service, authorization rule, flag, route, audit script or threshold was relaxed.

### 3. Verification

Used web Vitest 2.1.9 with source aliases for the partial checkout. The combined run passed 281 tests in 24 files, with zero failures or skips. From the web package the file filters are as follows.

```sh
pnpm exec vitest run therapist-destinations.test PublicPages.disclosure.test LessonButton.test ParentHomeV2.mastery.test WelcomeScreen.consent.test IepStatusCopy.test ParentIepReview.test LivingIEP.accommodation.test ag8-iep-screens.test LearnerOverviewCanonical.test ParentReadStates.test CaregiverViews.reads.test TeacherReads.test s3-read-states.test dashboard-shell.test OrgChrome.test AdminJumpPalette.test AdminAccountAvatar.test SponsorDashboard.test PreparationInvites.test ReadAccess.test FocusReadStates.test score-sheet.test delete-heading-focus.test
```

| Focused run | Before | After |
| --- | --- | --- |
| Parent IEP review | 13 passed, 4 failed | 17 passed |
| Living IEP | 15 passed, 2 failed | 17 passed |
| Security page | 5 failed | 5 passed, plus 7 existing security tests in a separate run |
| Security browser cases with test data | 40 failed | 40 passed, 24 keyboard links |
| Shared error presentation | 6 passed, 32 failed | 38 passed |
| Parent reads before the extra three invitation cases | 16 passed, 9 failed | 25 passed, 28 with the extra cases |
| Three family invitation and six preparation cases only | 2 passed, 7 failed | 9 passed |
| Focus | 10 failed | 10 passed |
| Caregiver views | 9 passed, 12 failed | 21 passed |
| Therapist destinations and read states | 18 passed, 10 failed including four obsolete fixture assumptions | 28 passed, 31 including two additional scope and switcher files |
| Teacher deletion and score sheet | 3 failed | 3 passed, no assertions removed |
| `node scripts/check-mobile-parity-strict.mjs` | 6 P1 | 0 findings across 147 entries in five roles |
| `node scripts/check-language-surface-copy.mjs` | 1 stale record after replacing three literals | 0 findings across 33 folders after regenerating the ledger |
| `node scripts/run-all-audits.mjs` in the partial tree | 7 passed, 60 failed | 8 passed, 59 failed. 58 missing findings files and a nonzero mutation audit. |

`node scripts/check-i18n-call-sites.mjs` scanned 862 files with zero findings. `node scripts/i18n-audit.mjs` returned zero findings. Comparing only the changed sources with the originals using the design scanner found identical focus and raw colour counts. Targeted TypeScript checks passed on the parent read files, shared controls and preparation inbox. A repository-wide typecheck and release certification require the full checkout. The focused tests use sample data with mocked API responses.

### 4. Requests for the lead

Rerun the full web tests, static checks and the 67 release audits on the integrated checkout. Verify 27 and 28 with 19. The owner instruction at the top of this report covers the Phase A extension and permission to proceed once integrated. Record the D15 gate outcome when the remaining lane review is complete.

### 5. Predicted behaviour and failure indicators

A transient inbox failure has a translated retry. A 401 opens the sign-in path. A 403 offers no retry. If access becomes an empty list in transit, inspect the read adapter before evaluating the screen. An unavailable name leaves authorized therapist goals usable. The two teacher tests should collect and run without a formatter error. Mobile parity should remain at zero.

### 6. Remaining gaps

A successful check with a mocked 401 or 403 cannot establish that the adapter passes the code through. The guardian confirmation contract, live delivery, role checks, native tests and the lead’s integration review remain open as described above. No workflow, pull request, deployment or feature flag change was initiated.

## Phase 0 · Screen corrections

### 1. Revisions

Started from `519d74084b016c96be69356bb7d2259ef262318a` on `integration/platform-redteam-2026-12-13`. Last screen correction in this pass is `a04e6dbcfcb8dec9878a1641b9caeb2002ec4c27`. The [administrator report](report-codex-admin-dashboards.md) covers findings 9, 10, 16, the shared components and the gated frames. No D15 area flag was changed.

### 2. Status and files

The lead accepted finding 13, S2 and S8. S4 and S6 include the follow-ups for findings 14 and 15. S3 and S5 now include the screen work after the reads in `85560ef3` and the accommodation write in `e16f92cc`. Integration review remains open. The following paths are relative to `apps/web/src/` unless specified.

| Item | File | Change |
| --- | --- | --- |
| 13 · df907896 | `components/gate3/PublicPages.tsx` | Use the registered public disclosure and approved engine name. |
| 13 | `components/gate3/PublicPages.disclosure.test.tsx` | Assert the registry text on all three trust variants. |
| S4 · 9d83d6bd | `components/iep/LivingIEP.tsx` | Show the recorded change time and source. |
| S4 | `components/staff-iep/author/StaffIepDraftSections.tsx` | Distinguish a suggestion from a confirmed mapping without promising delivery. |
| S4, 14 · add7929c | `components/iep-canonical/LearnerOverviewCanonical.tsx` | Use the confirmed mapping key in the second caller. |
| 14 | `components/iep-canonical/__tests__/ag8-iep-screens.test.tsx` | Verify English and Spanish mapping text, provenance and confirmation transitions. |
| S4, 14 | `components/iep/IepStatusCopy.test.ts` | Check ten catalogues, the caseload heading and both badge callers. |
| S8 · d4734745 | `components/gate3/LessonButton.tsx` | Add the preview label and accessible description without changing the launch name. |
| S8 | `components/gate3/LessonButton.test.tsx` | Verify every locale and the open preview. |
| S2 · 1a2342fe | `components/parent/ParentHomeV2.tsx` | Divide supported mastery alone by all assessed skills. |
| S2 | `components/parent/ParentHomeV2.mastery.test.tsx` | Cover independent, supported and unassessed cases. |
| S6 · 7769d875, 15 · a1083e50 | `components/iep/parent/ParentIepReview.tsx` | List the full change set with Show all, identify AI proposals and give each choice equal weight. Approval waits for an available, complete and current preview. A family can decline with an explanation despite missing details. Describe changed links without rendering their identifiers. |
| S6, 15 | `components/iep/parent/ParentIepReview.test.tsx` | Cover review completeness, unavailable, stale, empty and loading previews, linked references, profile directives and consent controls. |
| S6 | `apps/web/messages/iep/parent-review/en.json` | Move English review, signature and consent text into the English source. Other languages await decision 18. |
| S6 | `components/auth/clerk/ConsentCheck.tsx` | Use an existing border with 3.97 to 1 contrast on white. |
| S6 | `components/auth/clerk/WelcomeScreen.tsx` | Warn visibly on each agreement link that opens a new tab. |
| S6 | `components/auth/clerk/WelcomeScreen.consent.test.tsx` | Check separate attestations and warnings in all ten locales. |
| S3 · c943a833 | `app/parent/progress/page.tsx` | Distinguish roster failure from a valid first learner prompt. |
| S3 | `app/parent/learners/[learnerId]/page.tsx` | Keep successful figures, mark missing sources unavailable and retry. Remove the inaccurate 30-day label from a limited result set. |
| S3 | `app/parent/learners/[learnerId]/homework/page.tsx` | Handle the failed learner lookup. |
| S3 | `components/parent/views/LearnersView.tsx` | Avoid failed reads appearing as zero counts on learner cards. |
| S3 | `components/parent/views/CalendarView.tsx` | Keep unavailable calendar data separate from an empty calendar. |
| S3 | `components/parent/views/ReportsView.tsx` | Offer a retry before empty report presentation. |
| S3 | `components/parent/views/SessionsView.tsx` | Distinguish failure from a successful session list. |
| S3 | `components/parent/views/TeamView.tsx` | Surface a failed read with recovery. |
| S3 | `components/parent/ParentReadStates.test.tsx` | Check the roster, individual sources and partial results. |
| S3 | `components/caregiver/CaregiverViews.tsx` | Retry failed goals and reports. Treat a degraded IEP as unavailable. |
| S3 | `components/caregiver/CaregiverViews.reads.test.tsx` | Check permissions, missing data, real empty, retry and recovery. |
| S3 | `app/teacher/assignments/page.tsx` | Separate unknown graded counts from zero. |
| S3 | `app/teacher/gradebook/page.tsx` | Keep missing observations distinct from measured values. |
| S3 | `app/teacher/quizzes/page.tsx` | Preserve the known side of incomplete counts and refresh a missing question count before publishing. |
| S3 | `app/teacher/reports/page.tsx` | Retry the failed summary or list separately. |
| S3 | `app/teacher/students/page.tsx` | Distinguish an unavailable roster from an empty roster. |
| S3 | `app/teacher/students/[learnerId]/adaptive/TeacherAdaptiveView.tsx` | Recover the failed student read. |
| S3 | `components/teacher/AssignmentEditModal.tsx` | Keep the confirmation when a scored count is unknown. |
| S3 | `components/teacher/MasteryChip.tsx` | Preserve a measured value when its observation count is unknown. |
| S3 | `components/teacher/TeacherListRead.tsx` | Share successful-array checks, permissions and retry. |
| S3 | `components/teacher/useTeacherCount.ts` | Localize individual counts even when the combined plural message cannot be used. |
| S3 | `components/teacher/TeacherReads.test.tsx` | Check lists, counts, editing and publishing. |
| S3 | `app/therapist/access/page.tsx` | Report unavailable learner names. |
| S3 | `app/therapist/caseload/page.tsx` | Retry the correct scope or profile source and distinguish missing goal counts. |
| S3 | `app/therapist/goals/page.tsx` | Separate access and profile failures from goal results. |
| S3 | `app/therapist/notes/page.tsx` | Retain independent notes when a name is missing and pass the session failure code. |
| S3 | `app/therapist/reports/page.tsx` | Supply the report error code for the recovery state. |
| S3 | `app/therapist/sessions/page.tsx` | Separate name and session errors. |
| S3 | `components/therapist/TherapistScope.tsx` | Share the authorized caseload result and its reload across name consumers. |
| S3 | `components/therapist/TherapistContextSwitcher.tsx` | Provide a local profile retry. |
| S3 | `app/therapist/__tests__/s3-read-states.test.tsx` | Test independent source failures, counts and access. |
| S5 · 838429fd, a04e6dbc | `components/iep/LivingIEP.tsx` | Name the learner and accommodation in the existing Modal. Require a trimmed reason before disabling, wait for the matching saved row and preserve a failed draft. Wrap add controls to keep the 44 px switch inside the phone. |
| S5 | `components/iep/LivingIEP.accommodation.test.tsx` | Check read-only mode, cancellation, stale responses, failure, retry, enable, disable, required explanation and wrapping. |
| S3, S4, S5, S6, S8 | `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json` | In each file update IEP and caseload text, teacher counts, switch confirmation, new-tab warning and preview copy. |
| S4, S5, S6 | `scripts/ci/design-ratchets.json` | Lower the IEP color count from 236 to 234 and focus count from 104 to 101 then 100. |
| S6 | `scripts/adult-surface-copy-ratchet.json` | Lower the IEP copy count from 178 to 100, bringing the total to 1,007. |

The existing adult callers of `PreparationInvites` pass no learner ID and already receive a retry on failure. The learner-specific branch is separate. The current teacher and therapist homes no longer call the older KPI helpers. No new API, schema or permissions were introduced.

### 3. Verification

The standard Git transport had no private-repository credentials. I checked content hashes through the GitHub connection and used a partial file mirror. Vitest ran with local aliases to the relevant sources and mocked service results. Red runs used the new tests on the previous implementation. The follow-up counts refer to the preceding revision, so they are not additional tests to add to the final total.

| Check | Before | After |
| --- | --- | --- |
| Trust page Vitest | 0 passed, 3 failed | 3 passed |
| `node scripts/check-public-claims.mjs` | 2 blocking findings, 8 held | 0 blocking, 8 held |
| `node --test scripts/release/__tests__/public-scope-claims.test.mjs` | 102 passed, 2 failed | 104 passed |
| Parent mastery | 1 passed, 2 failed | 3 passed |
| Initial IEP status copy | 1 passed, 11 failed | 12 passed |
| Finding 14, expanded status, canonical overview and AG8 | 13 passed, 16 failed | 29 passed |
| S5 accommodation switch, then phone layout | 12 failed initially. The follow-up had 12 passes and 1 failure. | 13 passed |
| Parent review, then finding 15 | 6 passed, 5 failed initially. Follow-up 11 passed, 6 failed. | 17 passed |
| Sign-up consent and new tabs | 11 failed | 11 passed |
| Lesson preview | 10 failed | 10 passed |
| Parent reads | 1 passed, 15 failed | 16 passed |
| Caregiver reads | 4 passed, 5 failed | 9 passed |
| Teacher reads | 1 passed, 10 failed | 11 passed |
| Therapist reads | 1 passed, 11 failed | 12 passed |
| Final combined Vitest run including existing admin shell tests and sponsor | Individual red runs above and in the administrator report | 18 files, 180 tests passed, 0 failed. Separately 117 passed for the shared dashboard parts and gallery. |
| `node scripts/check-i18n-call-sites.mjs` | 5 missing keys on the follow-up | 0 defects in 495 scanned files |
| `node scripts/i18n-audit.mjs` | Full catalogue coverage initially unavailable | 0 findings and no missing, empty or English-identical backlog |
| `node scripts/check-language-surface-copy.mjs` | 1,085 recorded | 1,007 across 33 folders, 0 failures |
| `node scripts/run-all-audits.mjs` | Initial invocation failed all 67 under the package runner's automatic install. | 7 passed, 60 failed in the partial checkout. Of those 60, 59 lacked fresh evidence and the mutation command also failed. |

The final web test selection used the following command with the temporary mirror configuration. In a complete install, run the same file filters in the web workspace with its standard configuration.

```sh
vitest run -c ../tmp/together.mts PublicPages.disclosure.test LessonButton.test ParentHomeV2.mastery.test WelcomeScreen.consent.test IepStatusCopy.test ParentIepReview.test LivingIEP.accommodation.test ag8-iep-screens.test LearnerOverviewCanonical.test ParentReadStates.test CaregiverViews.reads.test TeacherReads.test s3-read-states.test dashboard-shell.test OrgChrome.test AdminJumpPalette.test AdminAccountAvatar.test SponsorDashboard.test
```

The final aggregate run used `pnpm_config_verify_deps_before_run=false` to prevent automatic installation in this mirror. All 67 audits were invoked. The seven passing commands were `prod:gaps`, `check:admin-e2e-wiring`, `i18n:audit`, `i18n:single-registry`, `i18n:surface-copy`, `i18n:call-sites` and `audit:public-claims`. Missing programs, sources and dependencies prevent a full release verdict. The earlier production scan found 55 problems with routes and navigation missing from the mirror. After fetching their sources, `node scripts/check-prod-gaps.mjs` reported zero across 1,252 files, three API routes and 114 navigation entries. The admin wiring check passed with all 254 admin TypeScript files present.

`pnpm turbo lint` could not resolve the partial workspace and reported root script recursion. `node packages/design-tokens/scripts/check-raw-colours.mjs` passed all 76 paths and its three self-tests passed. The design and copy counts above use the repository scanners on complete affected folders. The whole-tree design ratchet needs a complete checkout.

The accommodation control was checked in Chromium with simulated reads and writes. In English and Arabic at 320, 390, 834 and 1112 px, and in all ten locales at 390 px, it stayed in view at 44 by 44 px. Focus went to the reason field and returned after Escape. This check caught the phone overflow fixed in `a04e6dbc`.

### 4. Requests for the lead

Run the frozen install, package builds, full application typecheck, lint, all unit suites, design ratchets and release audits on the complete integration tree. Recheck findings 10, 14, 15 and 16. Verify the S5 reason on a persisted write and reload with the authorized role. Exercise service outage and session expiry independently for S3. Coordinate the authenticated browser, device and assistive technology checks with the input and service owners. Keep the existing consent wording and direct accommodation change policy under choices 18 and 19.

### 5. Predicted behaviour and failure indicators

| Item | Expected result | Evidence against it |
| --- | --- | --- |
| 13, S8 | Trust pages use the registered disclosure. The public lesson is labelled in each language. | A blocking claims finding, a changed launch name or an unlabelled dialog. |
| S2 | Independent work contributes only to the denominator of the supported share. | An independent-only result raises the supported bar or an unassessed week has a bar. |
| S3 | A failed source offers recovery without losing independent results. | An outage shows zero, an empty roster, or a first-learner prompt. Check the response for finding 19 on expiry. |
| S4, 14, 16 | Both IEP callers resolve the updated key and console tests accept the scoped messages. | A missing-key diagnostic, an automatic delivery claim or either catalogue type error. |
| S5 | Cancelling writes nothing. A failed request preserves the draft. A successful removal records the reason and survives reload. | The switch changes before confirmation, a reason is lost or a failed save looks complete. |
| S6, 15 | An unavailable change list blocks agreement. The parent can still decline. | Both actions are blocked together, a changed link is omitted or an internal ID appears. |

### 6. Remaining gaps

S2 and S8 are closed on the lead's review. S4 and S6 corrections and the S3 and S5 screen halves are complete locally and pending integration review. The end-to-end result remains partial. The screen cannot distinguish an expired session that the API already turned into an empty success. Finding 19 and role admission are with the service lane. Database, mobile and authenticated end-to-end checks remain outstanding here. The sponsor repeat-read policy is separate from display. D14 step 6 depends on the dashboard view models. The live authoring picker depends on DV2-11.

## Phase A · Owner review

### 1. Revisions

Started on the same branch at `519d74084b016c96be69356bb7d2259ef262318a`. The complete sample commit is `5735ec2749d4f27dbe740db23192c173f4256152`. The last implementation commit before this report is `a04e6dbcfcb8dec9878a1641b9caeb2002ec4c27`. The latter changes only the Phase 0 phone layout and its regression test.

### 2. Status and files

The sample set is ready for owner review. Open the [English index](../../../design/samples/2026-12-one-product/index.html) or [Arabic index](../../../design/samples/2026-12-one-product/index-ar.html) from disk. The [guide and per-page directory](../../../design/samples/2026-12-one-product/README.md#page-and-capture-directory) links each page, its findings, language variants and 304 first-screen captures. The guide records the measured contrast pairs, sources, proposed departures from earlier samples and Arabic reading order.

| Files in `design/samples/2026-12-one-product/` | Delivered behaviour |
| --- | --- |
| `shared.js`, `system.css`, `assets/` | Common navigation, focus, official logo treatment, local fonts, licences and directional layout. |
| `directory.js`, `directory.css` | Decision comparisons and navigation to every destination. |
| `access.js`, `access.css` | Entry, invitation, recovery, consent, learner PIN, role choice, status screens, admin entry, onboarding and adult assessment. |
| `family.js`, `family.css` | Family workspace, caregiver restrictions, practice evidence, decisions, messages and account pages. |
| `educator.js`, `educator.css` | Teacher and therapist queues, roster and caseload tables, record views, review, sessions and observation entry. |
| `clinical.js`, `clinical.css` | Case workspace, evidence, amendment draft, lesson skills and proposal review. |
| `patterns.js`, `patterns.css` | Eleven shared patterns, D14 reuse decisions and exceptional states for a card, table and form. |
| `documents.js`, `documents.css` | Three email layouts and printable family documents in two directions. |
| `marketing/public.js`, `marketing/public.css`, `marketing/media/` | Twelve public pages with local photography, portrait comparisons, claims and an interactive lesson preview. |
| `verify.cjs` | Repeatable local browser checks without a build. |

The earlier `2026-12-clean/ADULTS.md`, `MARKETING.md` and `README.md` point readers to the replacement review. The learner tablet reference informed the header, page, spacing and subject-first treatment. The adult default uses ink primary actions. The alternative sign-in action is available for comparison. The learner home implementation is unchanged.

The role map and data inventory at `7af5eed9` limit what can be connected. Three support categories use fictional classroom observations from the adult prototype. No observation is separate. No combined read supplies four disjoint categories, so a live supported total must never be split by inference. The authoring example uses seven actual skill-graph entries for goal and objective selection, search, replacement, undo, retry and conflict handling. It has no access to signed records. The two new public statements for `subject-count` and `tutor-count` remain proposals. All four limits accompany the 47-learner pilot results. Unverified parent quotations are withheld.

### 3. Verification

The sample directory was absent on the starting tree. The main check was `CHROMIUM_PATH=/tmp/chromium node design/samples/2026-12-one-product/verify.cjs`. Additional browser checks and the logo check are recorded below. During testing, an open account menu obscured focus and an avatar exposed stale accessible state. Both were corrected before capture.

| Check | Result |
| --- | --- |
| English and Arabic at 390, 834, 1112 and 1440 px | 38 destinations × 2 languages × 4 widths, 304 passed, 0 failed. No external requests or page overflow. |
| Links and fragments | 1,494 resolved, 0 broken. |
| Non-public pages | 208 page checks, 3,600 keyboard stops, 152 menu walks and 268 additional views. No violations reported in the final automated accessibility scan. |
| Interactions | 98 dialog and keyboard assertions, 36 picker assertions and 620 entry panel checks passed. |
| Public pages | 120 layout checks, 786 keyboard stops, four lesson walks and 24 accessibility scans. No violations reported under the selected rules. |
| Documents | 40 layouts and 24 print checks passed, including Letter and A4 in both directions. |
| `node scripts/ci/check-official-logo.mjs` | All 64 HTML files passed. Eight existing product exceptions remain tracked. |
| Remote contents | All 406 sample file hashes matched GitHub. Three earlier review notices are outside that directory. |

### 4. Requests for the lead

Review the samples against the [interaction specification](one-product/interaction-spec.md) and [mobile parity map](one-product/mobile-parity.md) delivered in `bfd13abb` with Antigravity. Reconcile that review with the service inventory and put [the design choices](../../../design/samples/2026-12-one-product/index.html#choices) before the owner. They cover sign-in colour, family navigation, educator tables and destinations, type, shared components, portrait variants and public wording. Carry forward the recorded legal and clinical decisions. Keep unapproved claims out of the registry.

### 5. Predicted behaviour and failure indicators

Opening the files locally should need no remote asset or sign-in. Any external request, lost phone data, inaccessible decision, missing source or falsely empty error state fails the review. The sample commit changes only design files. It should have no effect on authenticated routes, flags, scoring, role admission, emails, PDFs or mobile flows. A changed product route caused by this commit would invalidate that expectation.

### 6. Remaining gaps

Phase B is pending the owner gate. The public shell shows ten locales. Eight use English body copy for layout review. Arabic is sample copy and the operative consent stays in English. Real mail clients, device input, provider sign-in, service persistence, a full accessibility assessment and production performance remain unverified. The offline samples embed the required logo, which alone exceeds the earlier inline HTML budget. Measure the shared asset on the approved build. No D15 visual rollout, pull request, workflow or deployment was started.

## Phase A review follow-up · Findings 29 and 32

### 1. Integration revisions

Review base `d40c6a0620543341869d36295240da561db3fe2f`. The session test correction is `9039897fff3d7bed74edf00f7a2f7730cea058b8`. The revised samples are `be00703c8d2bc1a69d57056a9c91ddc9b1bf7948`. The owner's invitation approval above remains in the record.

### 2. Work items

Finding 32 is closed in the targeted suite. Finding 29 is partial. Items 1, 2, 3, 7 and all six invitation defects under 10 are addressed in the offline samples. Files under `design/samples/2026-12-one-product/` unless shown in full.

| File | Change |
| --- | --- |
| `apps/web/src/app/therapist/sessions/__tests__/session-note-request-id.test.tsx` | Provide the successful empty caseload expected by the real context switcher. No assertion or application logic changed. |
| `onboarding.html` | Name the plans Free, Pro and Premium and route all proposal actions to confirmation. |
| `onboarding-ar.html` | Mirror those names and decisions in Arabic. |
| `onboarding.js` | Require confirmation on Approve, Ask the team and Decline. Return focus on Escape or cancel. |
| `iep-workspace.html` | Use the dated, attributed observations and levels from case progress on both tabs. |
| `iep-workspace-ar.html` | Show the same evidence and source in Arabic. |
| `teacher-class.html` | Show restricted status for both rows without plan permission. |
| `teacher-class-ar.html` | Distinguish restricted status in Arabic. |
| `invitation-link.js` | Restore the withdrawal reason after Back to the request and clear it on completion. |
| `invitation-roster.js` | Give confirmation and decline equal weight for guardians. |
| `invitations.js` | Keep unsent drafts across Manage, use list semantics, announce filtered counts including empty results and restore keyboard focus after cancellation. |
| `invitations.css` | Preserve layout and spacing of the semantic list. |
| `verify-invitation-activity.cjs` | Exercise the six invitation regressions across all languages and widths. |
| `verify-onboarding-evidence.cjs` | Check plan naming, proposal confirmation, dated evidence and restricted status. |
| `shots/family-invitations-1112-ar.webp` | Refresh the first viewport from the corrected example. |
| `shots/family-invitations-1440.webp` | Refresh the first viewport from the corrected example. |
| `shots/iep-workspace-1112.webp` | Refresh the first viewport from the corrected example. |
| `shots/iep-workspace-1440-ar.webp` | Refresh the first viewport from the corrected example. |
| `shots/iep-workspace-1440.webp` | Refresh the first viewport from the corrected example. |
| `shots/iep-workspace-834-ar.webp` | Refresh the first viewport from the corrected example. |
| `shots/iep-workspace-834.webp` | Refresh the first viewport from the corrected example. |
| `shots/teacher-class-1112-ar.webp` | Refresh the first viewport from the corrected example. |
| `shots/teacher-class-1112.webp` | Refresh the first viewport from the corrected example. |
| `shots/teacher-class-1440-ar.webp` | Refresh the first viewport from the corrected example. |
| `shots/teacher-class-1440.webp` | Refresh the first viewport from the corrected example. |
| `shots/teacher-class-834-ar.webp` | Refresh the first viewport from the corrected example. |
| `shots/teacher-class-834.webp` | Refresh the first viewport from the corrected example. |

### 3. Verification

| Command | Baseline | Final |
| --- | --- | --- |
| `vitest run session-note-request-id.test.tsx` using the isolated application config | 3 passed before the page change, 3 failed with the incomplete mock | 3 passed, 0 failed |
| `CHROMIUM_PATH=/tmp/chromium node verify-onboarding-evidence.cjs` | 56 failed, 0 passed | 56 passed, 0 failed |
| `CHROMIUM_PATH=/tmp/chromium node verify-invitation-activity.cjs` | 128 failed, 0 passed | 128 passed, 0 failed |
| `CHROMIUM_PATH=/tmp/chromium node verify.cjs` | 336 layouts passed | 336 passed, 0 failed |
| `CHROMIUM_PATH=/tmp/chromium node verify-invitations.cjs` | 1,408 views with no errors | 1,408 views, 96 completed paths, 0 errors |
| `node scripts/ci/check-official-logo.mjs` | 72 pages checked | 72 passed, 8 previous exceptions across the wider audit |

Regenerated 48 relevant screenshots with no errors. Only 13 changed by digest. Use the interactive steps to inspect changes beyond the first viewport. The single-file invitation export passed 72 route checks with zero external requests.

### 4. Requests for the lead

Refresh the D15 review from the revised samples. Carry forward the owner's approval of the invitation extension separately from decisions on account permissions, shell placement and production changes. Review the Arabic pilot wording against the registry before publication. Include the therapist suite in the complete web run.

### 5. Predicted behaviour

The three therapist tests should now make it past the context switcher and exercise request IDs. A new failure reading caseload would indicate a second mock or a changed scope shape. Drafts and keyboard focus should survive Manage and cancellation. A reset, hidden selection or stale count is a regression in the sample.

### 6. Open gaps

The case-manager shell still awaits choice 7. Dedicated message and account destinations, per-read states and unavailable data bindings remain as described in items 5, 6 and 8. Date and token consistency in item 9 and the claims record in item 11 remain open. No invitation was sent and no access grant, learner record or backend was changed.

## December 14 follow-up · Release checks and finding 34

### 1. Integration revisions

I started at `6f74dec6ec18b18f36e02f4e7d7d68cd4461d093` and reviewed the service-only advance to `07a4880359106e5082fc07895d1e9f3229451193`. The assignment editor test fix is `89819c0643bf6b5d6794ac4f9ff67b8de44dc11b`. I ran both checks after the console correction at `e74045416ed02b537aa16ddacc979f4d3cd55d97` on `integration/platform-redteam-2026-12-13`.

### 2. Work items

**22 and 23 · Both checks pass.** The three inventory outputs already included `/signin/workspace-not-set-up` on the reported revision `15d2dbd44225f315b71d74968a7625c83487b34b`. The patch at `c943c117a4e9116c945d97c7967e324119d0de44` added it to each. Both check scripts and all three committed inventory outputs match the reported revision byte for byte. I changed none of them.

I reproduced both failures by substituting only the three earlier web sources into a disposable copy of the current inputs. The scanners recognize direct API calls. The inventory generator lost two calls on each of six caregiver routes and one call on the teacher students route. All 408 web routes remained present. The parity check groups the teacher roster call under the teacher home entry and also catches the missing therapist call. The inventory still sees the caseload read through the shared scope.

| File from the earlier revision | Effect of restoring that file alone |
| --- | --- |
| `apps/web/src/components/caregiver/CaregiverViews.tsx` | Lost `getIEPForLearner` and `listReports` on assignments, goals, learners, notifications, reports and sessions. Four parity errors on assignments and goals. |
| `apps/web/src/app/teacher/students/page.tsx` | Lost `listTeacherRoster` in the inventory and one parity error under teacher home. |
| `apps/web/src/app/therapist/goals/page.tsx` | One parity error for `listCaseload`. No inventory count change. |

The direct calls restored by `ae77ccd7d69e4204bc79689cc16b170dae33a194` resolve the scanner failures. These files needed no further edit.

**34 · Fixed in the focused suite.** `apps/web/src/components/teacher/AssignmentEditModal.test.tsx` now provides the number formatter used by the teacher count hook. This is the only edit for 34. The six test bodies, assertions, production code and hook are unchanged.

### 3. Verification

I ran `node scripts/check-mobile-parity-strict.mjs` and `node scripts/generate-journey-inventory.mjs` without changing their definitions. I verified the source inputs against Git blob digests in a partial checkout. For the comparison only, I used the generator's write mode inside a disposable copy to identify the missing calls. No generated file was committed.

| Inputs | Parity P1 | Web routes | Web controls | Inventory P1 |
| --- | ---: | ---: | ---: | ---: |
| All three earlier files | 6 | 408 | 781 | 3 |
| Earlier caregiver file only | 4 | 408 | 782 | 3 |
| Earlier teacher file only | 1 | 408 | 793 | 3 |
| Earlier therapist file only | 1 | 408 | 794 | 0 |
| Integration source at `e7404541` | 0 | 408 | 794 | 0 |

The final parity run checked 147 entries across five roles. Both final runs had zero findings at every severity. The current inventory reports 563 service controls, 231 local controls and 33 audited handlers. An initial sparse run lacked the platform and help middleware files. Including both unchanged sources resolved those two JSON metadata differences before the comparisons above.

From the web package, `vitest run src/components/teacher/AssignmentEditModal.test.tsx` with the repository Vitest config, real editor and English catalogue failed all six tests on the old mock with the missing formatter error. The corrected mock passed all six tests twice, with no assertion changes.

### 4. Requests for the lead

Please review 34 and update the attribution for 22. The missing call sites reproduce the three stale outputs with the sign-in route present. Run the full web and release suites on the integrated checkout before the PR.

### 5. Predicted behaviour

Both checks should stay green with the direct reads. Replacing either the caregiver calls or the teacher roster call with a bare function reference should make all three inventory files stale again. The assignment editor suite should exercise its save, error and conflict behaviour without crashing at the formatter hook.

### 6. Remaining gaps

I verified the two reported checks, not the entire set of 67 audits. The comparison isolates the three earlier files and does not reconstruct every file at the historical commit. Whole-workspace typecheck and tests, staging and native certification remain unverified in this run. The backend fixes submitted at `6f74dec6` and `07a48803` require lead review. The staff skill picker still depends on the DV2-11 list.

### Pre-handoff rerun

After `bb1b4d4f8110421590d7ba8004ca406988409b5c` changed authentication, the shared API and parent settings, I refreshed its 16 files and reran both unchanged checks. Strict parity still passed across 147 entries in five roles with zero findings. The journey inventory still passed with 408 web routes, 794 controls and zero findings. That revision did not change any of the three generated inventory files. Other changes from that revision need their separate lead review.
