# D15 · One product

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
