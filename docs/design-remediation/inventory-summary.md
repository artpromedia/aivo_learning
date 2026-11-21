# Route and native screen inventory

Source HEAD (informational): 463963b01ea3e9f54b5ca79abc03369a62fda331

Baseline: 1915c731c11388bd4f6ccb2b15505769e3090196; web 484, native 142.
Current pages: 484; ledger rows (including retired): 484.
Native rows (including aliases/native-only/retired): 168.

Row source_sha: fefc5f1f46183258b9556bb468feeaee08a36c93 — last commit touching apps/{web,shop,help-center,platform-admin,mobile}, from git log -1 --format=%H -- those paths. This stable source revision is not the generator/docs commit; uncommitted application edits are inventoried but not identified by a new commit SHA. baseline_sha remains the handoff revision.

## Current pages by app

| app            | Count |
| -------------- | ----: |
| help-center    |    15 |
| platform-admin |    81 |
| shop           |     7 |
| web            |   381 |

## Web classifications (including retired)

| classification | Count |
| -------------- | ----: |
| authenticated  |   233 |
| feature-gated  |    53 |
| internal       |    80 |
| public         |    99 |
| redirect       |    19 |

## Web roles

| role           | Count |
| -------------- | ----: |
| caregiver      |    17 |
| learner        |    28 |
| org_admin      |    74 |
| parent         |    53 |
| platform_admin |    81 |
| public         |    93 |
| shared         |    94 |
| teacher        |    31 |
| therapist      |    13 |

## web classifications

| classification | Count |
| -------------- | ----: |
| authenticated  |   233 |
| feature-gated  |    53 |
| public         |    77 |
| redirect       |    18 |

## shop classifications

| classification | Count |
| -------------- | ----: |
| public         |     7 |

## help-center classifications

| classification | Count |
| -------------- | ----: |
| public         |    15 |

## platform-admin classifications

| classification | Count |
| -------------- | ----: |
| internal       |    80 |
| redirect       |     1 |

## Native roles

| role       | Count |
| ---------- | ----: |
| caregiver  |    22 |
| learner    |    30 |
| parent     |    60 |
| teacher    |    37 |
| therapist  |    18 |
| unassigned |     1 |

## Native mapping kinds

| mapping_kind | Count |
| ------------ | ----: |
| alias        |    25 |
| native-only  |     1 |
| primary      |   142 |

## Web diff (retired = deleted)

| diff_status | Count |
| ----------- | ----: |
| redirect    |    19 |
| unchanged   |   465 |

## Native diff (retired = deleted)

| diff_status | Count |
| ----------- | ----: |
| added       |    26 |
| unchanged   |   142 |

Web: added 0; deleted 0; renamed 0; redirect 19.

Native: added 26; deleted 0; renamed 0; redirect 0.

## Web changes

- redirect: web /features — apps/web/src/app/(marketing)/features/page.tsx
- redirect: web /for-districts — apps/web/src/app/(marketing)/for-districts/page.tsx
- redirect: web /for-families — apps/web/src/app/(marketing)/for-families/page.tsx
- redirect: web /for-iep-integration — apps/web/src/app/(marketing)/for-iep-integration/page.tsx
- redirect: web /for-schools — apps/web/src/app/(marketing)/for-schools/page.tsx
- redirect: web /for-special-education — apps/web/src/app/(marketing)/for-special-education/page.tsx
- redirect: web /functioning-levels — apps/web/src/app/(marketing)/functioning-levels/page.tsx
- redirect: web /virtual-brain — apps/web/src/app/(marketing)/virtual-brain/page.tsx
- redirect: web /family — apps/web/src/app/family/page.tsx
- redirect: web /learner/classwork — apps/web/src/app/learner/(app)/classwork/page.tsx
- redirect: web /learner/settings — apps/web/src/app/learner/(app)/settings/page.tsx
- redirect: web /legal/coppa — apps/web/src/app/legal/coppa/page.tsx
- redirect: web /legal/ferpa — apps/web/src/app/legal/ferpa/page.tsx
- redirect: web /legal/privacy — apps/web/src/app/legal/privacy/page.tsx
- redirect: web /legal/terms — apps/web/src/app/legal/terms/page.tsx
- redirect: web /onboarding — apps/web/src/app/onboarding/page.tsx
- redirect: web /parent — apps/web/src/app/parent/page.tsx
- redirect: web /therapist/clients — apps/web/src/app/therapist/clients/page.tsx
- redirect: platform-admin / — apps/platform-admin/src/app/page.tsx

## Native changes

- added: parent `/parent/learners/[learnerId]?recommendation=*` → parent-suggestion-detail (ParentSuggestionDetail)
- added: learner `/quiz/[id]` → quizzes (Quizzes)
- added: teacher `/quiz/[id]` → quizzes (TeacherQuizzes)
- added: parent `/accept-invite` → accept-invite (AcceptInvite)
- added: caregiver `/accept-invite` → accept-invite (AcceptInvite)
- added: teacher `/accept-invite` → accept-invite (AcceptInvite)
- added: therapist `/accept-invite` → accept-invite (AcceptInvite)
- added: parent `/welcome/[token]` → accept-invite (AcceptInvite)
- added: caregiver `/welcome/[token]` → accept-invite (AcceptInvite)
- added: teacher `/welcome/[token]` → accept-invite (AcceptInvite)
- added: therapist `/welcome/[token]` → accept-invite (AcceptInvite)
- added: parent `/invite/[token]` → accept-invite (AcceptInvite)
- added: caregiver `/invite/[token]` → accept-invite (AcceptInvite)
- added: teacher `/invite/[token]` → accept-invite (AcceptInvite)
- added: therapist `/invite/[token]` → accept-invite (AcceptInvite)
- added: learner `/reset-password` → reset-password (ResetPassword)
- added: parent `/reset-password` → reset-password (ResetPassword)
- added: caregiver `/reset-password` → reset-password (ResetPassword)
- added: teacher `/reset-password` → reset-password (ResetPassword)
- added: therapist `/reset-password` → reset-password (ResetPassword)
- added: parent `/assessment/[learnerId]` → assessment (Assessment)
- added: caregiver `/assessment/[learnerId]` → assessment (Assessment)
- added: teacher `/assessment/[learnerId]` → assessment (Assessment)
- added: therapist `/assessment/[learnerId]` → assessment (Assessment)
- added: parent `/profile-review/[learnerId]` → brain-clone-watch (BrainCloneWatch)
- added: unassigned `(native-only)` → (unknown) (ParentSuggestions)

## Config redirects/rewrites (separate from page counts)

- web: `/help/onboarding` → `${HELP_CENTER_URL}/getting-started` (apps/web/next.config.mjs)
- web: `/help/:path*` → `${HELP_CENTER_URL}/:path*` (apps/web/next.config.mjs)
- web: `/virtual-brain` → `/platform/learner-profile` (apps/web/next.config.mjs)
- web: `/features` → `/platform` (apps/web/next.config.mjs)
- web: `/functioning-levels` → `/institutions/special-education` (apps/web/next.config.mjs)
- web: `/for-families` → `/families/iep-support` (apps/web/next.config.mjs)
- web: `/families/iep-neurodiverse` → `/families/iep-support` (apps/web/next.config.mjs)
- web: `/for-schools` → `/institutions/schools-districts` (apps/web/next.config.mjs)
- web: `/for-districts` → `/institutions/schools-districts` (apps/web/next.config.mjs)
- web: `/for-special-education` → `/institutions/special-education` (apps/web/next.config.mjs)
- web: `/for-iep-integration` → `/platform/iep-support` (apps/web/next.config.mjs)
- web: `/pricing/family` → `/families/pricing` (apps/web/next.config.mjs)
- web: `/platform/tutors` → `/tutors` (apps/web/next.config.mjs)
- web: `/platform/focus` → `/focus` (apps/web/next.config.mjs)
- web: `/legal/privacy` → `/privacy` (apps/web/next.config.mjs)
- web: `/legal/terms` → `/terms` (apps/web/next.config.mjs)
- web: `/legal/cookie` → `/cookie` (apps/web/next.config.mjs)
- web: `/legal/coppa` → `/coppa` (apps/web/next.config.mjs)
- web: `/legal/ferpa` → `/ferpa` (apps/web/next.config.mjs)
- web: `/legal/delete-account` → `/delete-account` (apps/web/next.config.mjs)
- web: `/api/__test__/:path*` → `/api/e2e-fixtures/:path*` (apps/web/next.config.mjs)
- web: `/admin/investor-teaser` → `/investor-teaser` (apps/web/next.config.mjs)

## Separate surfaces (file counts; categories may overlap)

| App            | Category               | Count |
| -------------- | ---------------------- | ----: |
| web            | UI route handlers      |     2 |
| web            | API route handlers     |   293 |
| web            | Embedded widgets       |     0 |
| web            | Print/export templates |    16 |
| web            | Error boundaries       |     3 |
| web            | Loading boundaries     |     3 |
| shop           | UI route handlers      |     0 |
| shop           | API route handlers     |     4 |
| shop           | Embedded widgets       |     0 |
| shop           | Print/export templates |     0 |
| shop           | Error boundaries       |     1 |
| shop           | Loading boundaries     |     0 |
| help-center    | UI route handlers      |     0 |
| help-center    | API route handlers     |    10 |
| help-center    | Embedded widgets       |     1 |
| help-center    | Print/export templates |     1 |
| help-center    | Error boundaries       |     3 |
| help-center    | Loading boundaries     |     0 |
| platform-admin | UI route handlers      |     0 |
| platform-admin | API route handlers     |    17 |
| platform-admin | Embedded widgets       |     0 |
| platform-admin | Print/export templates |     7 |
| platform-admin | Error boundaries       |     4 |
| platform-admin | Loading boundaries     |     1 |

## Separate surface files

### web: UI route handlers

- apps/web/src/app/api/iep/[learnerId]/artifact/[versionId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/export/route.ts

### web: API route handlers

- apps/web/src/app/.well-known/apple-app-site-association/route.ts
- apps/web/src/app/.well-known/assetlinks.json/route.ts
- apps/web/src/app/(staff)/staff/district/route.ts
- apps/web/src/app/(staff)/staff/school/route.ts
- apps/web/src/app/api/account/deletion-request/route.ts
- apps/web/src/app/api/account/language-preferences/route.ts
- apps/web/src/app/api/admin/baseline-policies/[templateId]/activate/route.ts
- apps/web/src/app/api/admin/baseline-policies/[templateId]/archive/route.ts
- apps/web/src/app/api/admin/baseline-policies/[templateId]/audit/route.ts
- apps/web/src/app/api/admin/baseline-policies/[templateId]/route.ts
- apps/web/src/app/api/admin/baseline-policies/route.ts
- apps/web/src/app/api/admin/brain-status/route.ts
- apps/web/src/app/api/admin/events/dead-letters/[id]/replay/route.ts
- apps/web/src/app/api/admin/events/dead-letters/route.ts
- apps/web/src/app/api/admin/learners/[id]/brain-status/route.ts
- apps/web/src/app/api/assessments/[learnerId]/[section]/route.ts
- apps/web/src/app/api/assessments/[learnerId]/route.ts
- apps/web/src/app/api/assessments/[learnerId]/submit/route.ts
- apps/web/src/app/api/assessments/accessibility-preferences/[learnerId]/route.ts
- apps/web/src/app/api/audit/route.ts
- apps/web/src/app/api/auth/capabilities/route.ts
- apps/web/src/app/api/auth/clerk/accept-invite/route.ts
- apps/web/src/app/api/auth/clerk/exchange/route.ts
- apps/web/src/app/api/auth/clerk/review/route.ts
- apps/web/src/app/api/auth/clerk/session/route.ts
- apps/web/src/app/api/auth/forgot-password/route.ts
- apps/web/src/app/api/auth/impersonate/route.ts
- apps/web/src/app/api/auth/impersonate/stop/route.ts
- apps/web/src/app/api/auth/learner-profiles/route.ts
- apps/web/src/app/api/auth/login/route.ts
- apps/web/src/app/api/auth/register/route.ts
- apps/web/src/app/api/auth/reset-password/route.ts
- apps/web/src/app/api/auth/session/status/route.ts
- apps/web/src/app/api/auth/switch-workspace/route.ts
- apps/web/src/app/api/auth/token/route.ts
- apps/web/src/app/api/auth/verify-email/route.ts
- apps/web/src/app/api/bff/[svc]/[...path]/route.ts
- apps/web/src/app/api/billing/checkout/route.ts
- apps/web/src/app/api/billing/checkout/session/route.ts
- apps/web/src/app/api/billing/learners/[learnerId]/plan/route.ts
- apps/web/src/app/api/billing/learners/[learnerId]/subjects/route.ts
- apps/web/src/app/api/billing/learners/[learnerId]/usage/route.ts
- apps/web/src/app/api/billing/portal/session/route.ts
- apps/web/src/app/api/billing/subscription/cancel/route.ts
- apps/web/src/app/api/billing/subscription/resume/route.ts
- apps/web/src/app/api/billing/webhook/[gateway]/route.ts
- apps/web/src/app/api/brain/[learnerId]/approve/route.ts
- apps/web/src/app/api/brain/[learnerId]/changes/[changeId]/ack/route.ts
- apps/web/src/app/api/brain/[learnerId]/changes/route.ts
- apps/web/src/app/api/brain/[learnerId]/clone/route.ts
- apps/web/src/app/api/brain/[learnerId]/profile/route.ts
- apps/web/src/app/api/brain/[learnerId]/readiness/route.ts
- apps/web/src/app/api/brain/[learnerId]/regenerate/route.ts
- apps/web/src/app/api/brain/[learnerId]/turn/route.ts
- apps/web/src/app/api/brain/fleet/route.ts
- apps/web/src/app/api/brain/health/route.ts
- apps/web/src/app/api/brain/improvements/[id]/decide/route.ts
- apps/web/src/app/api/brain/improvements/route.ts
- apps/web/src/app/api/brain/master/route.ts
- apps/web/src/app/api/brain/personalization/[learnerId]/lora-export/route.ts
- apps/web/src/app/api/brain/personalization/[learnerId]/lora-train/route.ts
- apps/web/src/app/api/brain/personalization/[learnerId]/route.ts
- apps/web/src/app/api/care/adaptive/learners/[learnerId]/evidence/route.ts
- apps/web/src/app/api/care/adaptive/learners/[learnerId]/overview/route.ts
- apps/web/src/app/api/client-errors/route.ts
- apps/web/src/app/api/compliance/consent/route.ts
- apps/web/src/app/api/compliance/consent/speech-capture/route.ts
- apps/web/src/app/api/content/[lessonId]/generate-items/route.ts
- apps/web/src/app/api/content/lesson/[id]/publish/route.ts
- apps/web/src/app/api/content/lesson/[id]/review/route.ts
- apps/web/src/app/api/content/route.ts
- apps/web/src/app/api/devices/[deviceId]/action/route.ts
- apps/web/src/app/api/devices/[deviceId]/revoke-enrollment/route.ts
- apps/web/src/app/api/devices/enroll/route.ts
- apps/web/src/app/api/devices/enrollments/[id]/cancel/route.ts
- apps/web/src/app/api/devices/enrollments/route.ts
- apps/web/src/app/api/devices/focus/enroll/route.ts
- apps/web/src/app/api/devices/focus/pair/route.ts
- apps/web/src/app/api/devices/focus/recovery/verify/route.ts
- apps/web/src/app/api/devices/focus/release/[id]/ack/route.ts
- apps/web/src/app/api/devices/focus/release/[id]/verify/route.ts
- apps/web/src/app/api/devices/focus/sessions/route.ts
- apps/web/src/app/api/devices/focus/sessions/terminal/route.ts
- apps/web/src/app/api/devices/focus/sync/route.ts
- apps/web/src/app/api/devices/lock-sessions/[id]/complete/route.ts
- apps/web/src/app/api/devices/lock-sessions/[id]/override/route.ts
- apps/web/src/app/api/devices/lock-sessions/route.ts
- apps/web/src/app/api/devices/ota/route.ts
- apps/web/src/app/api/devices/policies/route.ts
- apps/web/src/app/api/devices/route.ts
- apps/web/src/app/api/devices/sync/route.ts
- apps/web/src/app/api/district/analytics/engagement-report/route.ts
- apps/web/src/app/api/e2e-fixtures/analytics-probe/route.ts
- apps/web/src/app/api/e2e-fixtures/brain-state/route.ts
- apps/web/src/app/api/e2e-fixtures/focus-entitlement/route.ts
- apps/web/src/app/api/e2e-fixtures/learner-readiness/route.ts
- apps/web/src/app/api/e2e-fixtures/learner-remove/route.ts
- apps/web/src/app/api/e2e-fixtures/lesson-shell/[sessionId]/keys/route.ts
- apps/web/src/app/api/e2e-fixtures/pro-entitlement/route.ts
- apps/web/src/app/api/e2e-fixtures/status/route.ts
- apps/web/src/app/api/evidence/route.ts
- apps/web/src/app/api/family/adaptive/learners/[learnerId]/digest/route.ts
- apps/web/src/app/api/family/adaptive/learners/[learnerId]/overview/route.ts
- apps/web/src/app/api/family/adaptive/learners/[learnerId]/plan-changes/route.ts
- apps/web/src/app/api/family/language/cascade/preview/route.ts
- apps/web/src/app/api/family/language/cascade/route.ts
- apps/web/src/app/api/family/language/route.ts
- apps/web/src/app/api/goal-bank/route.ts
- apps/web/src/app/api/handoffs/[id]/complete/route.ts
- apps/web/src/app/api/handoffs/[id]/route.ts
- apps/web/src/app/api/handoffs/route.ts
- apps/web/src/app/api/health/route.ts
- apps/web/src/app/api/homework/assignments/[assignmentId]/items/[itemIndex]/events/route.ts
- apps/web/src/app/api/homework/assignments/[assignmentId]/items/route.ts
- apps/web/src/app/api/iep/[learnerId]/access-plan/route.ts
- apps/web/src/app/api/iep/[learnerId]/accommodation/[accommodationId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/accommodation/route.ts
- apps/web/src/app/api/iep/[learnerId]/activate/route.ts
- apps/web/src/app/api/iep/[learnerId]/amend/route.ts
- apps/web/src/app/api/iep/[learnerId]/comments/[commentId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/comments/route.ts
- apps/web/src/app/api/iep/[learnerId]/decision/route.ts
- apps/web/src/app/api/iep/[learnerId]/generation/route.ts
- apps/web/src/app/api/iep/[learnerId]/goal/[goalId]/progress/route.ts
- apps/web/src/app/api/iep/[learnerId]/goal/[goalId]/timeline/route.ts
- apps/web/src/app/api/iep/[learnerId]/goal/route.ts
- apps/web/src/app/api/iep/[learnerId]/meeting/route.ts
- apps/web/src/app/api/iep/[learnerId]/plaafp/[plaafpId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/promote/route.ts
- apps/web/src/app/api/iep/[learnerId]/proposal/[proposalId]/agree/route.ts
- apps/web/src/app/api/iep/[learnerId]/pwn/[meetingId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/pwn/route.ts
- apps/web/src/app/api/iep/[learnerId]/readiness/route.ts
- apps/web/src/app/api/iep/[learnerId]/readiness/waive/route.ts
- apps/web/src/app/api/iep/[learnerId]/review/route.ts
- apps/web/src/app/api/iep/[learnerId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/signature/route.ts
- apps/web/src/app/api/iep/[learnerId]/team/route.ts
- apps/web/src/app/api/iep/[learnerId]/timeline/route.ts
- apps/web/src/app/api/iep/[learnerId]/versions/[versionId]/route.ts
- apps/web/src/app/api/iep/[learnerId]/versions/route.ts
- apps/web/src/app/api/iep/admin/analytics/route.ts
- apps/web/src/app/api/iep/authorable-learners/route.ts
- apps/web/src/app/api/iep/create/route.ts
- apps/web/src/app/api/iep/district/evaluations/route.ts
- apps/web/src/app/api/iep/district/learners/route.ts
- apps/web/src/app/api/iep/district/summary/route.ts
- apps/web/src/app/api/iep/ingestion/[ingestionId]/finalize/route.ts
- apps/web/src/app/api/iep/notifications/[notificationId]/route.ts
- apps/web/src/app/api/iep/notifications/route.ts
- apps/web/src/app/api/iep/people/route.ts
- apps/web/src/app/api/iep/recommendations/[recommendationId]/route.ts
- apps/web/src/app/api/iep/recommendations/route.ts
- apps/web/src/app/api/iep/tasks/[taskId]/route.ts
- apps/web/src/app/api/iep/tasks/route.ts
- apps/web/src/app/api/iep-canonical/[...path]/route.ts
- apps/web/src/app/api/integrations/[id]/connect/route.ts
- apps/web/src/app/api/integrations/[id]/sync/route.ts
- apps/web/src/app/api/integrations/analytics/emit/route.ts
- apps/web/src/app/api/integrations/export/route.ts
- apps/web/src/app/api/integrations/lti/[lineItemId]/score/route.ts
- apps/web/src/app/api/integrations/lti/session/route.ts
- apps/web/src/app/api/integrations/oauth/complete/route.ts
- apps/web/src/app/api/integrations/route.ts
- apps/web/src/app/api/internal/enrollment-runtime/route.ts
- apps/web/src/app/api/internal/pad-deposits/[id]/reconcile/route.ts
- apps/web/src/app/api/internal/pad-deposits/[id]/refund/route.ts
- apps/web/src/app/api/learn/enrichment/[contentId]/done/route.ts
- apps/web/src/app/api/learn/enrichment/[contentId]/progress/route.ts
- apps/web/src/app/api/learn/enrichment/route.ts
- apps/web/src/app/api/learn/focus/browser-session/[id]/reconcile/route.ts
- apps/web/src/app/api/learn/focus/browser-session/[id]/release-request/route.ts
- apps/web/src/app/api/learn/focus/browser-session/[id]/terminal/route.ts
- apps/web/src/app/api/learn/focus/browser-session/route.ts
- apps/web/src/app/api/learn/focus/session/route.ts
- apps/web/src/app/api/learn/plan/today/items/[itemId]/choose/route.ts
- apps/web/src/app/api/learn/plan/today/items/[itemId]/start/route.ts
- apps/web/src/app/api/learn/plan/today/route.ts
- apps/web/src/app/api/learn/retention/checks/[checkId]/respond/route.ts
- apps/web/src/app/api/learn/retention/checks/[checkId]/route.ts
- apps/web/src/app/api/learn/retention/skills/route.ts
- apps/web/src/app/api/learn/scratch-pad/learners/[learnerId]/history/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/autosave/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/confirm/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/feedback/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/preview/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/recognize/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/[sessionId]/submit/route.ts
- apps/web/src/app/api/learn/scratch-pad/sessions/route.ts
- apps/web/src/app/api/learn/slp/[learnerId]/route.ts
- apps/web/src/app/api/learn/special-needs/[learnerId]/route.ts
- apps/web/src/app/api/learn/surfaces/[learnerId]/route.ts
- apps/web/src/app/api/learner/lesson-runs/[learnerId]/route.ts
- apps/web/src/app/api/learner/mission/route.ts
- apps/web/src/app/api/learner/stage/speech-attempts/route.ts
- apps/web/src/app/api/learner/stage-config/route.ts
- apps/web/src/app/api/learner-analytics/route.ts
- apps/web/src/app/api/learners/[learnerId]/baseline/route.ts
- apps/web/src/app/api/learners/[learnerId]/data-rights/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/abandon/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/answer/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/complete/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/event/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/explainer/events/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/explainer/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/pause/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/response-method/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/route.ts
- apps/web/src/app/api/lesson-shell/[sessionId]/summary/route.ts
- apps/web/src/app/api/lesson-shell/homework/intake/[intakeId]/confirm/route.ts
- apps/web/src/app/api/lesson-shell/homework/intake/[intakeId]/reject/route.ts
- apps/web/src/app/api/lesson-shell/homework/intake/route.ts
- apps/web/src/app/api/lesson-shell/ledger/[learnerId]/route.ts
- apps/web/src/app/api/lesson-shell/prepare/route.ts
- apps/web/src/app/api/lesson-shell/summaries/[learnerId]/route.ts
- apps/web/src/app/api/lesson-shell/tutors/route.ts
- apps/web/src/app/api/marketing/collect/route.ts
- apps/web/src/app/api/marketing/contact/route.ts
- apps/web/src/app/api/marketing/enquiry/route.ts
- apps/web/src/app/api/marketing/newsletter/route.ts
- apps/web/src/app/api/metrics/auth/route.ts
- apps/web/src/app/api/onboarding/baseline-config/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/baseline-contributors/[requirementId]/remind/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/baseline-contributors/[requirementId]/replace/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/baseline-contributors/[requirementId]/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/baseline-contributors/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/baseline-readiness/history/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/browser-sessions/[id]/release/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/browser-sessions/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/devices/[deviceId]/recovery/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/devices/[deviceId]/release/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/devices/[deviceId]/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/devices/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/entitlement/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/pairing/[pairingId]/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/pairing/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/policy/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/focus/sessions/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/pin/route.ts
- apps/web/src/app/api/parent/learners/[learnerId]/route.ts
- apps/web/src/app/api/parent/learners/grade-suggestion/route.ts
- apps/web/src/app/api/parent/learners/route.ts
- apps/web/src/app/api/parent/onboarding/confirmations/route.ts
- apps/web/src/app/api/parent/onboarding-context/route.ts
- apps/web/src/app/api/parent/resources/route.ts
- apps/web/src/app/api/parent/resources/saved/route.ts
- apps/web/src/app/api/parent/tasks/route.ts
- apps/web/src/app/api/product-analytics/experiment/route.ts
- apps/web/src/app/api/product-analytics/funnel/route.ts
- apps/web/src/app/api/product-analytics/route.ts
- apps/web/src/app/api/progress/[learnerId]/bkt/route.ts
- apps/web/src/app/api/progress/[learnerId]/probe/route.ts
- apps/web/src/app/api/progress/[learnerId]/route.ts
- apps/web/src/app/api/progress/[learnerId]/trace/[traceId]/flag/route.ts
- apps/web/src/app/api/progress/[learnerId]/trace/[traceId]/override/route.ts
- apps/web/src/app/api/progress/[learnerId]/trace/export/route.ts
- apps/web/src/app/api/public/locale-options/route.ts
- apps/web/src/app/api/public/workspace-theme/route.ts
- apps/web/src/app/api/quiz-sessions/[quizId]/route.ts
- apps/web/src/app/api/ready/route.ts
- apps/web/src/app/api/release/route.ts
- apps/web/src/app/api/residency/evaluate/route.ts
- apps/web/src/app/api/residency/route.ts
- apps/web/src/app/api/safety/notice/[reviewId]/ack/route.ts
- apps/web/src/app/api/teach/adaptive/class-overview/route.ts
- apps/web/src/app/api/teach/adaptive/queue/action/route.ts
- apps/web/src/app/api/teach/adaptive/queue/route.ts
- apps/web/src/app/api/teach/adaptive/report/route.ts
- apps/web/src/app/api/team/learners/[learnerId]/brain-summary/route.ts
- apps/web/src/app/api/therapist/session-notes/route.ts
- apps/web/src/app/api/transition/[learnerId]/activity/route.ts
- apps/web/src/app/api/transition/[learnerId]/exit-outcome/route.ts
- apps/web/src/app/api/transition/[learnerId]/route.ts
- apps/web/src/app/api/transition/compliance/route.ts
- apps/web/src/app/api/trust/audit/export/route.ts
- apps/web/src/app/api/trust/audit/verify/route.ts
- apps/web/src/app/api/trust/guardrail/[key]/route.ts
- apps/web/src/app/api/trust/moderation/[id]/appeal/resolve/route.ts
- apps/web/src/app/api/trust/moderation/[id]/appeal/route.ts
- apps/web/src/app/api/trust/moderation/[id]/decide/route.ts
- apps/web/src/app/api/trust/moderation/route.ts
- apps/web/src/app/api/trust/review/[id]/resolve/route.ts
- apps/web/src/app/api/trust/route.ts
- apps/web/src/app/api/trust/vpat/route.ts
- apps/web/src/app/api/waitlist/deposit/route.ts
- apps/web/src/app/api/waitlist/deposit/webhook/[gateway]/route.ts
- apps/web/src/app/api/waitlist/reservations/[id]/refund/route.ts
- apps/web/src/app/api/waitlist/reservations/route.ts
- apps/web/src/app/api/waitlist/route.ts
- apps/web/src/app/learner/home/route.ts
- apps/web/src/app/learner/tutors/[tutorId]/route.ts
- apps/web/src/app/learner/tutors/route.ts

### web: Embedded widgets

None.

### web: Print/export templates

- apps/web/scripts/export-legacy-iep-snapshot.ts
- apps/web/src/app/investor-teaser/InvestorTeaserClient.tsx
- apps/web/src/components/adaptive/ReceiptToast.tsx
- apps/web/src/components/admin/MutationReceiptPanel.tsx
- apps/web/src/components/admin/OperationReceipt.tsx
- apps/web/src/components/iep-canonical/ReceiptChip.tsx
- apps/web/src/components/learner/SurfaceReceiptReview.tsx
- apps/web/src/components/learner/work/PracticeReceipt.tsx
- apps/web/src/components/marketing/inner-pages/MarketingSurface.module.css
- apps/web/src/components/parent/views/PrintGuideButton.tsx
- apps/web/src/lib/admin-dashboard/sources/operation-receipt.ts
- apps/web/src/lib/api/admin-exports.ts
- apps/web/src/lib/api/mutation-receipt.ts
- apps/web/src/lib/comprehension-language/receipt.ts
- apps/web/src/server/core/export.ts
- apps/web/src/server/services/iep/legacyExport.ts

### web: Error boundaries

- apps/web/src/app/error.tsx
- apps/web/src/app/global-error.tsx
- apps/web/src/app/not-found.tsx

### web: Loading boundaries

- apps/web/src/app/(iep-workspace)/loading.tsx
- apps/web/src/app/(staff)/loading.tsx
- apps/web/src/app/admin/loading.tsx

### shop: UI route handlers

None.

### shop: API route handlers

- apps/shop/src/app/api/catalog/route.ts
- apps/shop/src/app/api/checkout/route.ts
- apps/shop/src/app/api/health/route.ts
- apps/shop/src/app/api/webhooks/stripe/route.ts

### shop: Embedded widgets

None.

### shop: Print/export templates

None.

### shop: Error boundaries

- apps/shop/src/app/not-found.tsx

### shop: Loading boundaries

None.

### help-center: UI route handlers

None.

### help-center: API route handlers

- apps/help-center/src/app/api/feedback/route.ts
- apps/help-center/src/app/api/health/route.ts
- apps/help-center/src/app/api/search/failure/route.ts
- apps/help-center/src/app/api/search/route.ts
- apps/help-center/src/app/api/support/attachments/[id]/download/route.ts
- apps/help-center/src/app/api/support/attachments/[id]/route.ts
- apps/help-center/src/app/api/support/attachments/[id]/status/route.ts
- apps/help-center/src/app/api/support/attachments/maintenance/route.ts
- apps/help-center/src/app/api/support/attachments/route.ts
- apps/help-center/src/app/api/support/requests/route.ts

### help-center: Embedded widgets

- apps/help-center/src/components/FeedbackWidget.tsx

### help-center: Print/export templates

- apps/help-center/src/app/globals.css

### help-center: Error boundaries

- apps/help-center/src/app/error.tsx
- apps/help-center/src/app/global-error.tsx
- apps/help-center/src/app/not-found.tsx

### help-center: Loading boundaries

None.

### platform-admin: UI route handlers

None.

### platform-admin: API route handlers

- apps/platform-admin/src/app/api/auth/login/route.ts
- apps/platform-admin/src/app/api/auth/logout/route.ts
- apps/platform-admin/src/app/api/auth/mfa/resend/route.ts
- apps/platform-admin/src/app/api/auth/mfa/route.ts
- apps/platform-admin/src/app/api/auth/mfa/webauthn/options/route.ts
- apps/platform-admin/src/app/api/auth/mfa/webauthn/verify/route.ts
- apps/platform-admin/src/app/api/auth/sso/callback/route.ts
- apps/platform-admin/src/app/api/auth/sso/start/route.ts
- apps/platform-admin/src/app/api/auth/step-up/route.ts
- apps/platform-admin/src/app/api/bff/[svc]/[...path]/route.ts
- apps/platform-admin/src/app/api/health/route.ts
- apps/platform-admin/src/app/api/platform/learners/[id]/profile/route.ts
- apps/platform-admin/src/app/api/platform/learners/[id]/profile-revisions/[revisionId]/review/route.ts
- apps/platform-admin/src/app/api/platform/learners/[id]/profile-revisions/route.ts
- apps/platform-admin/src/app/api/ready/route.ts
- apps/platform-admin/src/app/api/support-view/[svc]/[...path]/route.ts
- apps/platform-admin/src/app/health/route.ts

### platform-admin: Embedded widgets

None.

### platform-admin: Print/export templates

- apps/platform-admin/src/app/platform/corrections/[incidentId]/ReceiptsPanel.tsx
- apps/platform-admin/src/app/platform/exports/ExportsClient.tsx
- apps/platform-admin/src/components/export/ExportJobCard.tsx
- apps/platform-admin/src/components/export/ExportWizard.tsx
- apps/platform-admin/src/components/ui/OperationReceipt.tsx
- apps/platform-admin/src/lib/auth/receipts.ts
- apps/platform-admin/src/lib/platform-api/mutation-receipt.ts

### platform-admin: Error boundaries

- apps/platform-admin/src/app/error.tsx
- apps/platform-admin/src/app/global-error.tsx
- apps/platform-admin/src/app/not-found.tsx
- apps/platform-admin/src/app/platform/error.tsx

### platform-admin: Loading boundaries

- apps/platform-admin/src/app/platform/loading.tsx

## Interpretation and reproducibility

Run `npm run design:inventory` and `npm run design:inventory:check` with Node 24. Static heuristics and rename policy are documented in the script header. Surviving baseline routes are checked on every run. No application code/config is executed. Middleware has no public route allowlist: see apps/web/src/middleware.ts (composition), public group layouts, and lib/admin-isolation.ts. Org-admin is authenticated, not internal; (staff) includes parents. Feature gates inspect ancestor layouts as well as pages, not imported components. Config parsing covers literal source/destination entries; computed entries require review. Contract-only native rows do not prove a reachable screen. Historical content similarity is deliberately not inferred. canonical_origin is the production ingress origin; staging runtime overrides and conflicting Helm/env defaults are traced in the host ledger. Theme/fixture eligibility and runtime checks remain integrator work. HEAD is excluded from --check, all counts and other content are compared byte-for-byte.

## Host ledger

362 origin/environment/kind rows from 8788 tracked source files, including explicit manual traces. Multiple kinds/protocols for one hostname are separate rows; counts are not unique DNS hosts. All rows have file:line evidence. canonical_origin in the route ledger is **production**; staging targets live here.

| Kind              | Count |
| ----------------- | ----: |
| admin             |     9 |
| api               |   142 |
| app               |    31 |
| app-link          |     3 |
| auth-callback     |    74 |
| cdn               |     6 |
| checkout-return   |     5 |
| email-link        |     5 |
| external-provider |    59 |
| help              |     8 |
| marketing         |     6 |
| shop              |     4 |
| status            |     9 |
| support-widget    |     1 |

| Environment | Count |
| ----------- | ----: |
| external    |   122 |
| local       |   109 |
| production  |    85 |
| staging     |    46 |

### Configured canonical targets

- Production: app `https://app.aivolearning.com`, marketing `https://aivolearning.com`, shop `https://shop.aivolearning.com`, help `https://help.aivolearning.com`, admin `https://admin.aivolearning.com`.
- Staging runtime overlay: app `https://staging.aivolearning.com`, marketing `https://staging-marketing.aivolearning.com`, www `https://staging-www.aivolearning.com`, shop `https://shop-staging.aivolearning.com`; help ingress `https://help.staging.aivolearning.com`. Admin staging allowlist is separate; no canonical staging-admin ingress established by this trace.

### Inconsistent / unclassified origins and unresolved handoffs

- Staging runtime AIVO_APP_HOST selects staging.aivolearning.com; deploy-staging.yml uses that same gate URL. Helm values and .env.staging.example still reference app.staging.aivolearning.com, which is an ingress alias, NOT the runtime canonical target (see host-ledger source lines).
- The staging ingress explicitly warns the origin certificate needs additional SANs (infra/k8s/web/overlays/staging/ingress.yaml:56). Nested `*.staging.aivolearning.com` names are not covered by a one-label `*.aivolearning.com` wildcard; the actual deployed secret/certificate and Cloudflare edge cert were NOT inspected. Full/non-strict mode is documented, not verified live.
- Production origins are inferred from committed ingress and middleware defaults, not active DNS or environment secrets. Staging SEO/email defaults can still emit production links unless overridden.
- Local includes loopback and environment-unspecified cluster/internal service references; explicit aivo-staging/aivo-prod namespaces follow that environment. It does NOT assert those services run locally. External-provider rows include configured SDK/API/CDN vendors and illustrative defaults, not proof of an enabled integration.
- Entry/return route unions are source candidates, not a fully paired journey graph. Content-driven iframe URLs, tenant SSO redirect allowlists, request-origin checkout returns, QR payloads and secret-supplied store URLs cannot be enumerated from literals alone. QR traces: identity-svc routes/auth.ts QRCode.toDataURL encodes an otpauth enrollment secret (not a first-party HTTP origin); web server/services/focus/enrollment.ts takes apiBase from the caller for provisioning, and Focus recovery QR payloads are signed tokens. No token/secret payloads are exported.

First-party literal origins without a matching ingress/Terraform/runtime-proxy hostname reference (review, not proof of missing infrastructure):

- `admin-staging.aivolearning.com`
- `admin.staging.aivolearning.com`
- `aivo.ai`
- `api.aivo.ai`
- `app.aivo.dev`
- `clerk.aivolearning.com`
- `clerk.staging.aivolearning.com`
- `https://api.staging.aivolearning.com`
- `https://assets.aivolearning.com`
- `https://clerk.aivolearning.com`
- `https://clerk.staging.aivolearning.com`
- `https://contracts.aivolearning.com`
- `https://docs.aivolms.com`
- `https://hooks.aivolearning.com`
- `https://identity.aivolearning.com`
- `https://media.aivo.dev`
- `https://staging-app.aivolearning.com`
- `https://staging-help.aivolearning.com`
- `https://staging-identity.aivolearning.com`
- `https://trust.aivolearning.com`
- `parent.staging.aivolearning.com`
- `placeholder.aivolearning.com`
- `release-nnamdi.at.aivolearning.com`
- `staging-admin.aivolearning.com`
- `staging-app.aivolearning.com`
- `teacher.staging.aivolearning.com`

Nested staging origins requiring certificate/routing review:

- `admin.staging.aivolearning.com`
- `app.staging.aivolearning.com`
- `clerk.staging.aivolearning.com`
- `help.staging.aivolearning.com`
- `https://api.staging.aivolearning.com`
- `https://app.staging.aivolearning.com`
- `https://clerk.staging.aivolearning.com`
- `https://help.staging.aivolearning.com`
- `parent.staging.aivolearning.com`
- `teacher.staging.aivolearning.com`

Environment URL/HOST references (runtime values unresolved by static extraction; examples/defaults do not establish deployed values):

- `AAC_SYMBOL_BASE_URL`: `packages/aac-bridge/src/vocabulary/coreWords.ts:75`; `services/family-svc/src/lib/aac-board.ts:22`
- `ADDON_ALREADY_ACTIVE_OTHER_ORIGIN`: `services/billing-svc/src/lib/focus-addons.ts:733`; `services/billing-svc/src/lib/focus-addons.ts:754`; `services/billing-svc/src/lib/focus-addons.ts:90`; `services/billing-svc/src/routes/focus-addons.ts:342`; `services/billing-svc/src/routes/focus-addons.ts:391`; `services/billing-svc/src/routes/focus-addons.ts:457`; `services/billing-svc/src/routes/focus-addons.ts:526`; `services/billing-svc/src/routes/focus-addons.ts:72`
- `ADDON_ENTITLEMENT_ORIGINS`: `packages/billing-entitlements/src/addons.ts:41`; `packages/billing-entitlements/src/addons.ts:50`
- `ADMIN_SVC_URL`: `.github/workflows/e2e.yml:266`; `apps/mobile/WIRING_PLAN.md:106`; `apps/platform-admin/.env.example:45`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:8`; `apps/platform-admin/src/lib/serve-mode/parse.ts:86`; `apps/web/.env.example:13`; `apps/web/src/lib/services/registry.ts:15`; `docs/devops/environment-credential-matrix.json:3619`; `infra/k8s/web/base/svc-urls-configmap.yaml:23`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:43`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:30`; `services/ai-svc/src/ai_svc/services/moderation_client.py:136`; `services/ai-svc/src/ai_svc/services/moderation_client.py:27`; `services/data-governance-svc/src/orchestrator/subscribers.ts:71`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:66`; `services/status-page-svc/src/routes/status.ts:106`
- `AGENT_CERT_MODEL_GATEWAY_URL`: `.github/workflows/agent-certification.yml:105`; `.github/workflows/agent-certification.yml:155`; `.github/workflows/build-artifacts.yml:778`
- `AGENT_EVAL_AI_SVC_URL`: `.github/workflows/build-artifacts.yml:188`; `.github/workflows/ci.yml:2965`; `.github/workflows/secret-preflight.yml:344`; `.github/workflows/secret-preflight.yml:90`; `docs/devops/environment-credential-matrix.json:3389`; `docs/devops/environment-credential-matrix.json:3402`; `docs/devops/environment-credential-matrix.json:3415`
- `AGENT_EVAL_DATABASE_URL`: `.github/workflows/ci.yml:2822`; `.github/workflows/ci.yml:2864`; `.github/workflows/ci.yml:2920`
- `AGENT_EVAL_EVIDENCE_ENDPOINT_URL`: `.github/workflows/agent-certification.yml:127`; `.github/workflows/agent-certification.yml:589`; `.github/workflows/agent-certification.yml:603`; `.github/workflows/agent-certification.yml:627`; `.github/workflows/build-artifacts.yml:789`
- `AGENT_EVAL_TARGET_URL`: `.github/workflows/agent-certification.yml:510`; `.github/workflows/agent-certification.yml:523`; `.github/workflows/agent-certification.yml:548`; `services/ai-svc/src/ai_svc/certification/scorecard.py:397`; `services/ai-svc/src/ai_svc/certification/scorecard.py:76`
- `AI_SVC_URL`: `.github/workflows/agent-certification.yml:153`; `.github/workflows/agent-certification.yml:457`; `.github/workflows/agent-certification.yml:485`; `.github/workflows/ci.yml:2828`; `.github/workflows/ci.yml:2952`; `.github/workflows/ci.yml:2958`; `.github/workflows/ci.yml:2965`; `.github/workflows/content-certification.yml:160`; `apps/platform-admin/messages/ar.json:2782`; `apps/platform-admin/messages/de.json:2782`; `apps/platform-admin/messages/en.json:2782`; `apps/platform-admin/messages/es.json:2782`; `apps/platform-admin/messages/fr.json:2782`; `apps/platform-admin/messages/hi.json:2782`; `apps/platform-admin/messages/ja.json:2782`; `apps/platform-admin/messages/ko.json:2782`; `apps/platform-admin/messages/pt.json:2782`; `apps/platform-admin/messages/zh.json:2782`; `apps/platform-admin/src/lib/serve-mode/server.ts:58`; `apps/web/src/server/brain/aiSvcClient.ts:259`; `apps/web/src/server/brain/llm.ts:13`; `apps/web/src/server/brain/llm.ts:179`; `apps/web/src/server/brain/llm.ts:306`; `apps/web/src/server/brain/llm.ts:8`; `apps/web/src/server/brain/orchestrator.ts:6`; `apps/web/src/server/services/iep/drafter.ts:498`; `apps/web/src/server/services/iep/drafter.ts:6`; `apps/web/src/server/services/learner-stage-config.ts:121`; `docs/devops/environment-credential-matrix.json:284`; `docs/devops/environment-credential-matrix.json:286`; `docs/devops/environment-credential-matrix.json:313`; `infra/helm/aivo-service/values-production-brain-svc.yaml:11`; `infra/helm/aivo-service/values-production-brain-svc.yaml:37`; `infra/helm/aivo-service/values-production.yaml:261`; `infra/helm/aivo-service/values-staging-brain-svc.yaml:11`; `infra/helm/aivo-service/values-staging-brain-svc.yaml:37`; `infra/k8s/web/base/svc-urls-configmap.yaml:24`; `packages/content-variants/src/server/translate/gateway-provider.ts:103`; `packages/content-variants/src/server/translate/gateway-provider.ts:104`; `packages/content-variants/src/server/translate/gateway-provider.ts:31`; `services/admin-svc/scripts/generate-draft-packs.ts:25`; `services/admin-svc/scripts/generate-draft-packs.ts:60`; `services/admin-svc/scripts/generate-draft-packs.ts:64`; `services/admin-svc/src/routes/platform.ts:79`; `services/assessment-svc/scripts/generate-bank-candidates.ts:52`; `services/assessment-svc/src/boot-env.ts:9`; `services/assessment-svc/src/routes/iep-evaluations.ts:366`; `services/assessment-svc/src/routes/iep-evaluations.ts:65`; `services/assessment-svc/src/routes/learner-baseline.ts:1594`; `services/assessment-svc/src/routes/learner-baseline.ts:1784`; `services/assessment-svc/src/routes/learner-baseline.ts:267`; `services/assessment-svc/src/routes/learner-baseline.ts:985`; `services/assessment-svc/src/services/baseline-item-presenter.ts:351`; `services/assessment-svc/src/services/baseline-item-presenter.ts:352`; `services/assessment-svc/src/services/baseline-item-presenter.ts:8`; `services/assessment-svc/src/services/baseline-personalizer.ts:226`; `services/assessment-svc/src/services/baseline-personalizer.ts:28`; `services/brain-svc/src/brain_svc/main.py:129`; `services/brain-svc/src/brain_svc/services/ai_svc_client.py:378`; `services/brain-svc/src/brain_svc/services/ai_svc_client.py:435`; `services/brain-svc/src/brain_svc/services/ai_svc_client.py:447`; `services/brain-svc/src/brain_svc/services/ai_svc_client.py:658`; `services/data-governance-svc/src/orchestrator/subscribers.ts:115`; `services/engagement-svc/src/boot-env.ts:8`; `services/engagement-svc/src/routes/lessonPlans.ts:149`; `services/engagement-svc/src/routes/lessonPlans.ts:24`; `services/family-svc/src/lib/curriculum-parse.ts:312`; `services/family-svc/src/lib/curriculum-parse.ts:55`; `services/family-svc/src/lib/objective-mapping.ts:545`; `services/family-svc/src/lib/planning-assistant/orchestrator.ts:219`; `services/family-svc/src/lib/planning-assistant/orchestrator.ts:33`; `services/iep-svc/src/lib/ai-client.ts:26`; `services/iep-svc/src/lib/ai-client.ts:74`; `services/learning-svc/evals/cli.ts:114`; `services/learning-svc/evals/cli.ts:12`; `services/learning-svc/evals/cli.ts:138`; `services/learning-svc/evals/cli.ts:213`; `services/learning-svc/evals/cli.ts:215`; `services/learning-svc/evals/live-generator.ts:21`; `services/learning-svc/evals/live-generator.ts:24`; `services/learning-svc/evals/runner.ts:18`; `services/learning-svc/src/services/content-generator.ts:11`; `services/learning-svc/src/services/content-generator.ts:153`; `services/learning-svc/src/services/content-generator.ts:263`; `services/speech-eval-svc/README.md:54`; `services/speech-eval-svc/src/boot-env.ts:26`; `services/speech-eval-svc/src/services/asr-provider.ts:202`; `services/status-page-svc/src/routes/status.ts:52`; `services/tutor-svc/src/lib/aiSvc.ts:17`; `services/tutor-svc/src/lib/aiSvc.ts:197`; `services/tutor-svc/src/lib/aiSvc.ts:37`; `services/tutor-svc/src/lib/tutorTools.ts:202`; `services/tutor-svc/src/lib/tutorTools.ts:32`; `services/tutor-svc/src/lib/tutorTools.ts:59`; `services/tutor-svc/src/routes/agentSession.ts:283`; `services/tutor-svc/src/routes/agentSession.ts:426`; `services/tutor-svc/src/routes/agentSession.ts:445`; `services/tutor-svc/src/routes/chat.ts:102`; `services/tutor-svc/src/routes/chat.ts:668`; `services/tutor-svc/src/routes/curriculum.ts:288`; `services/tutor-svc/src/routes/curriculum.ts:36`; `services/tutor-svc/src/routes/homework.ts:1265`; `services/tutor-svc/src/routes/homework.ts:1343`; `services/tutor-svc/src/routes/homework.ts:139`; `services/tutor-svc/src/routes/homework.ts:2892`; `services/tutor-svc/src/routes/homework.ts:2957`
- `AI_URL`: `services/admin-svc/src/routes/platform.ts:418`; `services/admin-svc/src/routes/platform.ts:79`
- `AIRWATCH_URL`: `apps/web/src/server/services/devices/mdm.ts:117`; `apps/web/src/server/services/devices/mdm.ts:121`; `apps/web/src/server/services/devices/mdm.ts:137`; `apps/web/src/server/services/devices/service.ts:233`
- `AIVO_APP_HOST`: `apps/web/src/middleware.ts:138`; `apps/web/src/middleware.ts:154`; `infra/k8s/web/overlays/staging/kustomization.yaml:40`
- `AIVO_APP_STORE_URL`: `.env.example:255`; `.env.production.example:145`; `.env.staging.example:112`; `.github/workflows/deploy-production.yml:1047`; `.github/workflows/deploy-staging.yml:502`; `.github/workflows/e2e.yml:439`; `.github/workflows/e2e.yml:81`; `.github/workflows/reusable-deploy.yml:357`; `.github/workflows/reusable-deploy.yml:372`; `.github/workflows/reusable-deploy.yml:399`; `.github/workflows/reusable-deploy.yml:402`; `.github/workflows/reusable-smoke.yml:191`; `apps/web/.env.example:66`; `apps/web/src/lib/app-stores.ts:13`; `docs/devops/environment-credential-matrix.json:230`; `packages/mobile-store-contract/src/index.ts:239`; `packages/public-claims-registry/src/records.json:991`
- `AIVO_C02_PG_RUNTIME_URL`: `.github/workflows/ci.yml:1714`; `.github/workflows/ci.yml:1737`
- `AIVO_CANARY_CONTEXT_ISSUER`: `services/model-serving-svc/src/model_serving_svc/canary_context.py:54`
- `AIVO_CAPACITY_CONTEXT_ISSUER`: `services/ai-svc/src/ai_svc/services/capacity_context.py:73`; `services/model-serving-svc/src/model_serving_svc/canary_context.py:55`; `services/model-serving-svc/src/model_serving_svc/capacity_context.py:36`
- `AIVO_CC08_RECONCILE_DATABASE_URL`: `.github/workflows/ci.yml:2424`
- `AIVO_CC09_PG_ADMIN_URL`: `.github/workflows/ci.yml:2542`
- `AIVO_CERTIFICATION_NONCE_REDIS_URL`: `packages/billing-entitlements/src/qualification.ts:129`; `packages/billing-entitlements/src/qualification.ts:286`; `packages/billing-entitlements/src/qualification.ts:288`
- `AIVO_CERTIFICATION_SSH_HOST`: `.github/workflows/agent-certification-access.yml:19`; `.github/workflows/agent-certification.yml:159`; `.github/workflows/agent-certification.yml:279`
- `AIVO_CERTIFICATION_TEST_REDIS_URL`: `.github/workflows/ci.yml:2652`; `.github/workflows/migrations.yml:230`
- `AIVO_EVAL_GATEWAY_URL`: `.github/workflows/model-runtime-qualification.yml:418`; `apps/platform-admin/src/components/intel/execution/tokens.ts:300`
- `AIVO_MODEL_GATEWAY_URL`: `.github/workflows/agent-certification.yml:155`; `.github/workflows/agent-certification.yml:292`; `.github/workflows/agent-certification.yml:294`; `.github/workflows/agent-certification.yml:412`; `.github/workflows/ci.yml:2911`; `.github/workflows/content-certification.yml:100`; `.github/workflows/content-certification.yml:248`; `.github/workflows/content-certification.yml:66`; `infra/helm/aivo-service/values-production-ai-svc.yaml:88`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:10`; `infra/helm/aivo-service/values-staging-ai-svc.yaml:77`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:10`; `services/ai-svc/.env.example:50`; `services/ai-svc/src/ai_svc/main.py:90`; `services/ai-svc/src/ai_svc/main.py:94`; `services/ai-svc/src/ai_svc/services/self_hosted_route.py:162`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:191`
- `AIVO_MODEL_PROGRAM_URL`: `.github/workflows/model-runtime-qualification.yml:417`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:16`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:16`; `infra/k8s/training-campaign-job.yaml:102`; `infra/runpod/aivo_runpod/inventory.py:708`; `infra/runpod/aivo_runpod/release_target.py:125`
- `AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL`: `infra/helm/aivo-service/values-production-model-serving-svc.yaml:156`; `infra/runpod/README.md:304`; `infra/runpod/balancer/k8s.yaml:25`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:717`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:724`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:785`
- `AIVO_MODEL_RUNTIME_AIVO_KT_URL`: `services/model-serving-svc/README.md:25`; `services/model-serving-svc/src/model_serving_svc/routes/invoke.py:13`
- `AIVO_MODEL_RUNTIME_AIVO_REASONER_URL`: `.env.example:148`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:170`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:137`; `infra/runpod/README.md:346`; `infra/runpod/balancer/k8s-dual-model.yaml:31`
- `AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL`: `.env.example:147`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:169`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:136`; `infra/runpod/README.md:345`; `infra/runpod/balancer/k8s-dual-model.yaml:29`
- `AIVO_MODEL_RUNTIME_AIVO_VISION_URL`: `infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml:34`
- `AIVO_MODEL_RUNTIME_URL`: `infra/runpod/aivo_runpod/release_target.py:1367`
- `AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL`: `infra/helm/aivo-service/values-production-model-serving-svc.yaml:157`; `infra/runpod/README.md:306`; `infra/runpod/balancer/k8s.yaml:27`
- `AIVO_MODEL_SHADOW_RUNTIME_AIVO_REASONER_URL`: `infra/helm/aivo-service/values-production-model-serving-svc.yaml:172`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:139`
- `AIVO_MODEL_SHADOW_RUNTIME_AIVO_TUTOR_URL`: `infra/helm/aivo-service/values-production-model-serving-svc.yaml:171`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:138`; `infra/runpod/README.md:347`; `infra/runpod/balancer/k8s-dual-model.yaml:33`
- `AIVO_MONITOR_AGENT_URL`: `services/recommendation-svc/src/services/monitor-agent.ts:62`; `services/recommendation-svc/src/services/monitor-agent.ts:66`
- `AIVO_OBJECT_STORE_ENDPOINT_HOST`: `infra/runpod/deployments/aivo-ali-training-a100.json:49`; `infra/runpod/deployments/dual-model/aivo-ali-training-reasoner-a100.json:49`; `infra/runpod/model-stack-2026-11/aivo-omniedu-training-window-a100.json:68`; `infra/runpod/scripts/run_pod_qualification.sh:179`; `infra/runpod/scripts/run_pod_qualification.sh:180`; `infra/runpod/scripts/upload_repository.py:236`
- `AIVO_PAD_APK_URL`: `.github/workflows/aivoos-ci.yml:214`; `.github/workflows/aivoos-ci.yml:225`; `apps/web/messages/ar.json:18468`; `apps/web/messages/de.json:18468`; `apps/web/messages/en.json:14310`; `apps/web/messages/es.json:18468`; `apps/web/messages/fr.json:18468`; `apps/web/messages/hi.json:18468`; `apps/web/messages/ja.json:18468`; `apps/web/messages/ko.json:18468`; `apps/web/messages/pt.json:18468`; `apps/web/messages/zh.json:18468`; `apps/web/src/server/services/devices/enrollment.ts:107`; `apps/web/src/server/services/devices/enrollment.ts:113`
- `AIVO_PLAY_STORE_URL`: `.env.example:256`; `.env.production.example:146`; `.env.staging.example:113`; `.github/workflows/deploy-production.yml:1048`; `.github/workflows/deploy-staging.yml:503`; `.github/workflows/e2e.yml:440`; `.github/workflows/e2e.yml:82`; `.github/workflows/reusable-deploy.yml:357`; `.github/workflows/reusable-deploy.yml:372`; `.github/workflows/reusable-deploy.yml:409`; `.github/workflows/reusable-deploy.yml:412`; `.github/workflows/reusable-smoke.yml:192`; `apps/web/.env.example:67`; `apps/web/src/lib/app-stores.ts:13`; `docs/devops/environment-credential-matrix.json:230`; `packages/mobile-store-contract/src/index.ts:241`; `packages/public-claims-registry/src/records.json:991`
- `AIVO_PROD_WEB_URL`: `.github/workflows/deploy-production.yml:1071`
- `AIVO_PUBLIC_HOST`: `apps/web/src/middleware.ts:150`; `infra/k8s/web/overlays/staging/kustomization.yaml:36`
- `AIVO_PUBLIC_WWW_HOST`: `apps/web/src/middleware.ts:153`; `infra/k8s/web/overlays/staging/kustomization.yaml:38`
- `AIVO_ROUTE_DATABASE_URL`: `.github/workflows/enrollment-route-certification.yml:55`
- `AIVO_SECRET_CLERK_ISSUER`: `.github/workflows/seed-clerk-vault.yml:153`; `.github/workflows/seed-clerk-vault.yml:197`; `.github/workflows/seed-clerk-vault.yml:252`
- `AIVO_SERVICE_ASSERTION_ISSUER`: `services/model-serving-svc/src/model_serving_svc/internal_context.py:279`
- `AIVO_TEST_DATABASE_URL`: `.github/workflows/ci.yml:1238`; `.github/workflows/ci.yml:1239`; `.github/workflows/ci.yml:1265`; `.github/workflows/ci.yml:1579`; `.github/workflows/ci.yml:1662`; `.github/workflows/ci.yml:3026`; `.github/workflows/ci.yml:3059`; `.github/workflows/ci.yml:3064`; `.github/workflows/ci.yml:3076`; `.github/workflows/migrations.yml:223`; `packages/db/scripts/verify-finalize-objects.mjs:145`; `packages/db/scripts/verify-finalize-objects.mjs:147`; `services/iep-svc/vitest.config.ts:8`
- `AIVO_VLLM_URL`: `infra/runpod/serving/adapter.py:88`
- `AIVO_WEB_DATABASE_URL`: `services/admin-svc/src/lib/web-focus-projections.ts:125`
- `ALERTS_PROXY_HEALTH_URL`: `infra/k8s/ops-alerts-external-monitor.yaml:149`; `infra/k8s/ops-alerts-external-monitor.yaml:218`; `infra/k8s/ops-alerts-external-monitor.yaml:57`; `infra/k8s/ops-alerts-external-monitor.yaml:67`
- `ALERTS_PROXY_SVC_URL`: `infra/k8s/web/base/svc-urls-configmap.yaml:25`
- `ALERTS_PROXY_URL`: `packages/ops-alerts/src/bootstrap.ts:54`; `packages/ops-alerts/src/bootstrap.ts:64`
- `ALERTS_SLACK_WEBHOOK_URL`: `services/alerts-proxy-svc/src/channels.ts:16`
- `APNS_HOST`: `.env.production.example:101`; `.env.staging.example:85`; `docs/devops/environment-credential-matrix.json:2440`; `docs/devops/environment-credential-matrix.json:2445`; `scripts/env/staging-readiness.mjs:51`; `scripts/env/staging-readiness.mjs:52`; `services/comms-svc/.env.example:45`; `services/comms-svc/src/providers/apns.ts:15`; `services/comms-svc/src/providers/apns.ts:58`
- `APP_BASE_URL`: `.github/workflows/seed-clerk-vault.yml:277`; `.github/workflows/seed-clerk-vault.yml:96`; `apps/web/src/server/services/safety/notify.ts:53`; `docs/devops/environment-credential-matrix.json:3638`; `services/billing-svc/.env.example:49`; `services/billing-svc/src/lib/subscription-emails.ts:50`; `services/billing-svc/src/lib/upgrade-requests.ts:184`; `services/comms-svc/src/lib/email-layout.ts:18`; `services/comms-svc/src/lib/email-layout.ts:21`; `services/comms-svc/src/lib/email-layout.ts:22`; `services/comms-svc/src/lib/in-app-notifications.ts:14`; `services/comms-svc/src/routes/baseline-readiness-notifications.ts:228`; `services/comms-svc/src/routes/lesson-readiness-subscriptions.ts:332`; `services/identity-svc/src/lib/learner-release.ts:455`; `services/identity-svc/src/lib/school-year-rollover.ts:107`
- `APP_BILLING_CANCEL_URL`: `infra/helm/aivo-service/values-production.yaml:322`; `services/billing-svc/.env.example:51`; `services/billing-svc/src/lib/return-urls.ts:18`; `services/billing-svc/src/lib/return-urls.ts:61`; `services/billing-svc/src/lib/stripe.ts:112`
- `APP_BILLING_SUCCESS_URL`: `infra/helm/aivo-service/values-production.yaml:321`; `services/billing-svc/.env.example:50`; `services/billing-svc/src/lib/return-urls.ts:17`; `services/billing-svc/src/lib/return-urls.ts:60`; `services/billing-svc/src/lib/stripe.ts:111`
- `APP_LINKS_HOST`: `packages/mobile-store-contract/src/index.ts:41`
- `APP_STORE_LISTING_HOST`: `packages/mobile-store-contract/src/index.ts:101`; `packages/mobile-store-contract/src/index.ts:54`
- `APP_STORE_URL`: `.github/workflows/reusable-deploy.yml:367`; `.github/workflows/reusable-deploy.yml:371`; `.github/workflows/reusable-deploy.yml:397`; `.github/workflows/reusable-deploy.yml:398`; `.github/workflows/reusable-deploy.yml:402`
- `APP_URL`: `apps/shop/.env.example:21`; `apps/web/src/app/api/billing/checkout/session/route.ts:100`; `apps/web/src/app/api/billing/portal/session/route.ts:26`; `docs/devops/environment-credential-matrix.json:3488`; `docs/devops/environment-credential-matrix.json:3510`; `docs/devops/environment-credential-matrix.json:3514`; `docs/devops/environment-credential-matrix.json:3519`; `infra/helm/aivo-service/values-production.yaml:232`; `infra/helm/aivo-service/values-staging.yaml:222`; `packages/enterprise-core/src/cors.ts:10`; `packages/enterprise-core/src/cors.ts:21`; `packages/enterprise-core/src/cors.ts:55`; `packages/enterprise-core/src/cors.ts:67`; `packages/security/src/cors-origins.ts:106`; `packages/security/src/cors-origins.ts:14`; `packages/security/src/cors-origins.ts:92`; `packages/security/src/http-hardening.ts:10`; `packages/security/src/http-hardening.ts:38`; `packages/security/src/http-hardening.ts:52`; `packages/ui-state-contracts/src/payloads.ts:3820`; `services/admin-svc/src/index.ts:115`; `services/alerts-proxy-svc/src/index.ts:51`; `services/assessment-svc/src/boot-env.ts:9`; `services/assessment-svc/src/index.ts:108`; `services/assessment-svc/src/routes/iep-collab.ts:181`; `services/assessment-svc/src/routes/iep-collab.ts:457`; `services/assessment-svc/src/routes/iep-collab.ts:58`; `services/assessment-svc/src/routes/iep-evaluations.ts:20`; `services/assessment-svc/src/routes/iep-evaluations.ts:679`; `services/assessment-svc/src/routes/iep-evaluations.ts:710`; `services/assessment-svc/src/routes/iep-evaluations.ts:729`; `services/assessment-svc/src/routes/iep-updates.ts:265`; `services/assessment-svc/src/routes/iep-updates.ts:346`; `services/assessment-svc/src/routes/iep-updates.ts:56`; `services/assessment-svc/src/routes/iep-updates.ts:997`; `services/audit-svc/src/server.ts:34`; `services/billing-svc/.env.example:54`; `services/billing-svc/src/index.ts:107`; `services/billing-svc/src/lib/return-urls.ts:15`; `services/billing-svc/src/lib/return-urls.ts:55`; `services/comms-svc/src/index.ts:107`; `services/comms-svc/src/lib/unsubscribe.ts:92`; `services/data-governance-svc/src/server.ts:45`; `services/engagement-svc/src/index.ts:34`; `services/family-svc/src/boot-env.ts:8`; `services/family-svc/src/index.ts:84`; `services/family-svc/src/lib/curriculum-notify.ts:13`; `services/family-svc/src/lib/curriculum-notify.ts:33`; `services/family-svc/src/routes/collaboration.ts:150`; `services/family-svc/src/routes/collaboration.ts:165`; `services/family-svc/src/routes/collaboration.ts:166`; `services/family-svc/src/routes/collaboration.ts:198`; `services/family-svc/src/routes/guardian-and-pin-help.ts:115`; `services/family-svc/src/routes/guardian-and-pin-help.ts:153`; `services/family-svc/src/routes/guardian-and-pin-help.ts:69`; `services/family-svc/src/routes/learner-team.ts:120`; `services/family-svc/src/routes/whole-learner-consents.ts:136`; `services/family-svc/src/routes/whole-learner-consents.ts:142`; `services/homework-svc/src/server.ts:34`; `services/i18n-svc/src/index.ts:22`; `services/identity-svc/src/boot-env.ts:17`; `services/identity-svc/src/index.ts:336`; `services/identity-svc/src/lib/auth-abuse.ts:8`; `services/identity-svc/src/lib/auth-abuse.ts:9`; `services/identity-svc/src/routes/auth.ts:438`; `services/iep-svc/src/index.ts:75`; `services/integration-svc/.env.example:23`; `services/integration-svc/.env.example:24`; `services/integration-svc/src/boot-env.ts:46`; `services/integration-svc/src/lib/oauth-transactions.ts:21`; `services/integration-svc/src/routes/connectors.ts:69`; `services/integration-svc/src/routes/connectors.ts:775`; `services/integration-svc/src/routes/connectors.ts:908`; `services/integration-svc/src/routes/lms-assignments.ts:100`; `services/integration-svc/src/routes/lti-deep-linking.ts:18`; `services/integration-svc/src/routes/lti-deep-linking.ts:297`; `services/integration-svc/src/routes/lti-deep-linking.ts:340`; `services/integration-svc/src/routes/lti-dynamic-registration.ts:88`; `services/integration-svc/src/routes/lti.ts:118`; `services/integration-svc/src/routes/lti.ts:123`; `services/integration-svc/src/routes/lti.ts:152`; `services/integration-svc/src/routes/lti.ts:153`; `services/integration-svc/src/routes/lti.ts:158`; `services/integration-svc/src/routes/lti.ts:167`; `services/integration-svc/src/routes/lti.ts:174`; `services/integration-svc/src/routes/lti.ts:179`; `services/integration-svc/src/routes/lti.ts:180`; `services/integration-svc/src/routes/lti.ts:188`; `services/integration-svc/src/routes/lti.ts:478`; `services/learning-svc/src/index.ts:97`; `services/math-recognizer-svc/src/server.ts:34`; `services/problem-session-svc/src/server.ts:45`; `services/recommendation-svc/src/server.ts:55`; `services/reports-svc/src/server.ts:37`; `services/research-svc/src/index.ts:23`; `services/responsible-ai-svc/src/server.ts:30`; `services/science-solver-svc/src/server.ts:17`; `services/speech-eval-svc/src/index.ts:34`; `services/status-page-svc/src/index.ts:40`; `services/subject-brain-svc/src/server.ts:38`; `services/tenant-svc/src/server.ts:47`; `services/tutor-svc/src/index.ts:70`
- `ASSESSMENT_SVC_URL`: `apps/platform-admin/messages/ar.json:2729`; `apps/platform-admin/messages/de.json:2729`; `apps/platform-admin/messages/en.json:2729`; `apps/platform-admin/messages/es.json:2729`; `apps/platform-admin/messages/fr.json:2729`; `apps/platform-admin/messages/hi.json:2729`; `apps/platform-admin/messages/ja.json:2729`; `apps/platform-admin/messages/ko.json:2729`; `apps/platform-admin/messages/pt.json:2729`; `apps/platform-admin/messages/zh.json:2729`; `apps/platform-admin/src/app/api/support-view/[svc]/[...path]/route.ts:15`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:21`; `apps/platform-admin/src/lib/serve-mode/parse.ts:86`; `apps/web/.env.example:18`; `apps/web/src/app/api/onboarding/baseline-config/route.ts:18`; `apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx:17`; `apps/web/src/lib/api/baseline-new.ts:11`; `apps/web/src/lib/services/registry.ts:20`; `apps/web/src/server/services/brain/careTeam.ts:11`; `docs/devops/environment-credential-matrix.json:3627`; `infra/k8s/base/enterprise/feature-flags-configmap.yaml:87`; `infra/k8s/web/base/svc-urls-configmap.yaml:11`; `infra/k8s/web/base/svc-urls-configmap.yaml:26`; `infra/k8s/web/base/web-learner.yaml:58`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:44`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:31`; `infra/prometheus/baseline-readiness-alerts.yaml:236`; `infra/prometheus/baseline-readiness-alerts.yaml:74`; `packages/feature-flags/src/enterprise-flags.ts:756`; `services/assessment-svc/src/routes/governance.ts:24`; `services/brain-svc/src/brain_svc/services/clone_job_worker.py:147`; `services/data-governance-svc/src/orchestrator/subscribers.ts:105`; `services/family-svc/src/index.ts:211`; `services/family-svc/src/index.ts:215`; `services/family-svc/src/index.ts:248`; `services/family-svc/src/lib/relationship-outbox.ts:13`; `services/family-svc/src/lib/relationship-outbox.ts:199`; `services/identity-svc/src/routes/district.ts:130`; `services/identity-svc/src/routes/district.ts:3159`; `services/learning-svc/src/services/mastery-signal-emitter.ts:37`; `services/learning-svc/src/services/placement-deferral.ts:231`; `services/learning-svc/src/services/placement-deferral.ts:242`; `services/learning-svc/src/services/placement-deferral.ts:243`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:53`; `services/status-page-svc/src/routes/status.ts:46`; `services/tutor-svc/src/lib/outbox-drain.ts:74`; `services/tutor-svc/src/lib/prek-probe-observations.ts:42`
- `ASSET_BASE_URL`: `services/comms-svc/src/lib/email-layout.ts:17`; `services/comms-svc/src/lib/email-layout.ts:19`; `services/comms-svc/src/lib/email-layout.ts:20`
- `AUDIT_SVC_URL`: `apps/help-center/.env.example:63`; `apps/help-center/README.md:20`; `apps/help-center/src/lib/audit.ts:2`; `apps/help-center/src/lib/audit.ts:21`; `apps/platform-admin/.env.example:46`; `apps/platform-admin/src/lib/auth/audit.ts:111`; `apps/platform-admin/src/lib/auth/receipts.ts:60`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:9`; `docs/devops/environment-credential-matrix.json:3620`; `infra/k8s/base/enterprise/data-governance-svc.yaml:27`; `infra/k8s/base/enterprise/problem-session-svc.yaml:39`; `infra/k8s/base/enterprise/recommendation-svc.yaml:27`; `infra/k8s/base/enterprise/tenant-svc.yaml:27`; `infra/k8s/overlays/hetzner/help-center.yaml:61`; `infra/k8s/web/base/svc-urls-configmap.yaml:27`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:45`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:32`; `packages/audit-client/src/service.ts:10`; `packages/audit-client/src/service.ts:29`; `packages/audit-client/src/service.ts:39`; `packages/audit-client/src/service.ts:5`; `services/ai-svc/.env.example:36`; `services/ai-svc/src/ai_svc/audit.py:29`; `services/audit-svc/src/services/audit-client.ts:15`; `services/brain-svc/src/brain_svc/audit.py:14`; `services/brain-svc/src/brain_svc/audit.py:36`; `services/data-governance-svc/src/orchestrator/subscribers.ts:83`; `services/homework-svc/src/boot-env.ts:19`; `services/homework-svc/src/lib/audit.ts:16`; `services/homework-svc/src/lib/audit.ts:61`; `services/identity-svc/src/index.ts:321`; `services/integration-svc/src/server.ts:84`; `services/reports-svc/src/audit.ts:40`; `services/reports-svc/src/audit.ts:7`; `services/responsible-ai-svc/src/boot-env.ts:19`; `services/responsible-ai-svc/src/lib/audit.ts:16`; `services/responsible-ai-svc/src/lib/audit.ts:62`; `services/responsible-ai-svc/src/lib/impersonation-audit.ts:12`; `services/responsible-ai-svc/src/lib/impersonation-audit.ts:38`; `services/responsible-ai-svc/src/lib/registry-audit.ts:13`; `services/responsible-ai-svc/src/lib/registry-audit.ts:55`; `services/status-page-svc/src/boot-env.ts:16`; `services/status-page-svc/src/statuspage/audit.ts:11`; `services/status-page-svc/src/statuspage/audit.ts:49`; `services/subject-brain-svc/src/server.ts:28`; `services/subject-brain-svc/src/server.ts:49`; `services/tutor-svc/src/lib/rai-gateway.ts:21`
- `AUDIT_URL`: `services/tutor-svc/src/lib/rai-gateway.ts:21`; `services/tutor-svc/src/lib/rai-gateway.ts:77`
- `BASE_URL`: `.github/workflows/e2e-realinfra.yml:213`; `.github/workflows/ops-drill-capacity-cost.yml:117`; `.github/workflows/provision-staging-e2e-fixtures.yml:109`; `.github/workflows/provision-staging-e2e-fixtures.yml:147`; `.github/workflows/provision-staging-e2e-fixtures.yml:184`; `.github/workflows/provision-staging-e2e-fixtures.yml:80`; `.github/workflows/provision-staging-e2e-fixtures.yml:99`; `.github/workflows/reusable-smoke.yml:116`; `.github/workflows/reusable-smoke.yml:130`; `.github/workflows/reusable-smoke.yml:131`; `.github/workflows/reusable-smoke.yml:174`
- `BILLING_DAILY_WATCHDOG_WEBHOOK_URL`: `services/admin-svc/src/lib/watchdog.ts:11`
- `BILLING_RETURN_URL_ORIGINS`: `services/billing-svc/.env.example:56`; `services/billing-svc/src/lib/return-urls.ts:19`; `services/billing-svc/src/lib/return-urls.ts:63`
- `BILLING_SVC_URL`: `.env.example:168`; `.env.production.example:74`; `apps/mobile/WIRING_PLAN.md:106`; `apps/platform-admin/.env.example:47`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:10`; `apps/shop/.env.example:22`; `apps/web/.env.example:14`; `apps/web/src/app/api/billing/checkout/session/route.ts:202`; `apps/web/src/app/api/billing/checkout/session/route.ts:210`; `apps/web/src/app/api/billing/checkout/session/route.ts:437`; `apps/web/src/app/api/billing/checkout/session/route.ts:52`; `apps/web/src/app/api/billing/checkout/session/route.ts:6`; `apps/web/src/app/api/billing/learners/[learnerId]/usage/route.ts:5`; `apps/web/src/app/api/billing/learners/[learnerId]/usage/route.ts:64`; `apps/web/src/app/api/billing/portal/session/route.ts:48`; `apps/web/src/app/api/billing/portal/session/route.ts:5`; `apps/web/src/app/api/billing/subscription/cancel/route.ts:36`; `apps/web/src/app/api/billing/subscription/cancel/route.ts:5`; `apps/web/src/app/api/billing/subscription/resume/route.ts:32`; `apps/web/src/lib/api/index.ts:2210`; `apps/web/src/lib/api/index.ts:2536`; `apps/web/src/lib/api/index.ts:2593`; `apps/web/src/lib/services/registry.ts:16`; `apps/web/src/server/bootstrap.ts:56`; `apps/web/src/server/services/billing/focusAddonProjector.ts:21`; `apps/web/src/server/services/billing/publicCatalog.ts:8`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:3617`; `infra/k8s/web/base/svc-urls-configmap.yaml:28`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:46`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:33`; `services/admin-svc/src/lib/school-deployments/billing.ts:28`; `services/admin-svc/src/lib/school-deployments/billing.ts:30`; `services/admin-svc/src/routes/billing-coupons.ts:37`; `services/data-governance-svc/src/orchestrator/subscribers.ts:77`; `services/family-svc/src/services/continuity/transport.ts:7`; `services/family-svc/src/services/continuity/transport.ts:72`; `services/identity-svc/.env.example:46`; `services/identity-svc/src/index.ts:630`; `services/identity-svc/src/lib/staff-invite-operations.ts:145`; `services/identity-svc/src/lib/staff-invite-operations.ts:206`; `services/identity-svc/src/routes/pilots.ts:149`; `services/identity-svc/src/routes/pilots.ts:31`; `services/reports-svc/.env.example:18`; `services/reports-svc/src/registry/data-source.ts:92`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:58`; `services/status-page-svc/src/routes/status.ts:82`
- `BILLING_URL`: `services/admin-svc/src/routes/billing-coupons.ts:37`; `services/admin-svc/src/routes/billing-coupons.ts:46`
- `BRAIN_SVC_URL`: `.github/workflows/agent-certification.yml:458`; `apps/web/src/lib/services/registry.ts:22`; `apps/web/src/lib/services/registry.ts:28`; `apps/web/src/server/services/brain/canonicalWrites.ts:65`; `docs/devops/environment-credential-matrix.json:3639`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:69`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:71`; `infra/k8s/base/enterprise/integration-svc.yaml:64`; `infra/k8s/base/enterprise/integration-svc.yaml:66`; `infra/k8s/web/base/svc-urls-configmap.yaml:29`; `packages/scheduling/src/index.ts:516`; `services/admin-svc/src/lib/watchdog.ts:190`; `services/admin-svc/src/lib/watchdog.ts:192`; `services/admin-svc/src/routes/platform.ts:80`; `services/assessment-svc/src/boot-env.ts:9`; `services/assessment-svc/src/index.ts:245`; `services/assessment-svc/src/lib/curriculum-context.ts:23`; `services/assessment-svc/src/routes/learner-baseline.ts:1427`; `services/assessment-svc/src/routes/learner-baseline.ts:268`; `services/assessment-svc/src/routes/learner-baseline.ts:840`; `services/assessment-svc/src/services/outbox-delivery.ts:192`; `services/assessment-svc/src/services/outbox-delivery.ts:196`; `services/engagement-svc/src/boot-env.ts:8`; `services/engagement-svc/src/routes/lessonPlans.ts:133`; `services/engagement-svc/src/routes/lessonPlans.ts:25`; `services/engagement-svc/src/routes/xp.ts:186`; `services/engagement-svc/src/routes/xp.ts:32`; `services/family-svc/src/lib/curriculum-context-client.ts:21`; `services/family-svc/src/lib/curriculum-context-client.ts:9`; `services/family-svc/src/lib/planning-assistant/tools-parent.ts:193`; `services/family-svc/src/lib/planning-assistant/tools-parent.ts:249`; `services/family-svc/src/lib/planning-assistant/tools-parent.ts:43`; `services/family-svc/src/lib/planning-assistant/tools-teacher.ts:336`; `services/family-svc/src/lib/planning-assistant/tools-teacher.ts:35`; `services/family-svc/src/lib/relationship-outbox.ts:194`; `services/family-svc/src/lib/unit-pacing.ts:58`; `services/family-svc/src/routes/curriculum-workspace.ts:2467`; `services/family-svc/src/routes/holiday-plans.ts:85`; `services/family-svc/src/routes/holiday-plans.ts:91`; `services/identity-svc/src/lib/staff-invite-operations.ts:168`; `services/integration-svc/src/boot-env.ts:42`; `services/integration-svc/src/instructional/calendar-sync.ts:364`; `services/integration-svc/src/instructional/calendar-sync.ts:487`; `services/integration-svc/src/routes/classroom-sync.ts:1148`; `services/integration-svc/src/routes/classroom-sync.ts:1150`; `services/learning-svc/README.md:26`; `services/learning-svc/src/routes/lesson-shell.ts:462`; `services/learning-svc/src/routes/lesson-shell.ts:674`; `services/learning-svc/src/routes/sessions.ts:125`; `services/learning-svc/src/routes/sessions.ts:167`; `services/learning-svc/src/services/content-generator.ts:12`; `services/learning-svc/src/services/content-generator.ts:75`; `services/learning-svc/src/services/instructional-target.ts:116`; `services/learning-svc/src/services/instructional-target.ts:91`; `services/learning-svc/src/services/mastery-signal-emitter.ts:25`; `services/learning-svc/src/services/mastery-signal-emitter.ts:477`; `services/recommendation-svc/src/server.ts:218`; `services/recommendation-svc/src/services/brain-command-delivery.ts:18`; `services/status-page-svc/src/routes/status.ts:40`; `services/tutor-svc/src/lib/brain.ts:104`; `services/tutor-svc/src/lib/brain.ts:25`; `services/tutor-svc/src/lib/curriculum-context.ts:19`; `services/tutor-svc/src/lib/curriculum-context.ts:63`; `services/tutor-svc/src/routes/chat.ts:103`; `services/tutor-svc/src/routes/homework.ts:140`
- `BRAIN_URL`: `services/admin-svc/src/routes/platform.ts:2542`; `services/admin-svc/src/routes/platform.ts:80`
- `CANONICAL_APP_HOST`: `apps/web/src/lib/marketing-links.ts:7`; `apps/web/src/middleware.ts:140`; `apps/web/src/middleware.ts:145`
- `CANONICAL_PUBLIC_HOST`: `apps/web/src/middleware.ts:123`; `apps/web/src/middleware.ts:124`; `apps/web/src/middleware.ts:141`; `apps/web/src/middleware.ts:146`; `apps/web/src/middleware.ts:151`
- `CANVAS_SANDBOX_URL`: `.github/workflows/lms-connector-live.yml:78`
- `CLAMAV_HOST`: `.env.example:210`; `.env.example:227`; `apps/help-center/.env.example:54`; `apps/help-center/src/lib/attachments/scan.ts:32`; `apps/help-center/src/lib/attachments/scan.ts:48`; `apps/help-center/src/lib/attachments/service.ts:167`; `docs/devops/environment-credential-matrix.json:2723`; `docs/devops/environment-credential-matrix.json:2744`; `infra/k8s/base/clamav.yaml:18`; `infra/k8s/base/clamav.yaml:19`; `infra/k8s/base/clamav.yaml:24`; `infra/k8s/base/clamav.yaml:8`; `services/assessment-svc/src/lib/av-scan.ts:15`; `services/assessment-svc/src/lib/av-scan.ts:166`; `services/assessment-svc/src/lib/av-scan.ts:17`; `services/assessment-svc/src/lib/av-scan.ts:20`; `services/assessment-svc/src/lib/av-scan.ts:54`; `services/assessment-svc/src/lib/av-scan.ts:71`; `services/family-svc/src/boot-env.ts:10`; `services/family-svc/src/lib/curriculum-storage.ts:79`; `services/family-svc/src/lib/curriculum-storage.ts:90`; `services/learning-svc/src/lib/boot-env.ts:130`; `services/learning-svc/src/services/projects/media-validation.ts:108`; `services/learning-svc/src/services/projects/media-validation.ts:7`
- `CLERK_AUTHORIZED_PARTIES`: `.env.example:68`; `.env.production.example:49`; `.env.staging.example:51`; `docs/devops/environment-credential-matrix.json:1656`; `docs/devops/environment-credential-matrix.json:1683`; `infra/helm/aivo-service/values-production.yaml:142`; `infra/helm/aivo-service/values-production.yaml:147`; `infra/helm/aivo-service/values-staging.yaml:161`; `infra/helm/aivo-service/values-staging.yaml:162`; `infra/prometheus/clerk-auth-alerts.yaml:53`; `services/identity-svc/src/boot-env.ts:21`; `services/identity-svc/src/lib/clerk/config.ts:124`; `services/identity-svc/src/lib/clerk/config.ts:94`; `services/identity-svc/src/lib/clerk/verify.ts:12`
- `CLERK_IMG_ORIGIN`: `apps/web/src/lib/auth/clerk-csp.ts:108`; `apps/web/src/lib/auth/clerk-csp.ts:32`
- `CLERK_ISSUER`: `.env.example:67`; `.env.production.example:48`; `.env.staging.example:50`; `.github/workflows/clerk-legacy-migration.yml:115`; `.github/workflows/clerk-legacy-migration.yml:135`; `.github/workflows/clerk-legacy-migration.yml:23`; `.github/workflows/clerk-legacy-migration.yml:96`; `.github/workflows/seed-clerk-vault.yml:131`; `.github/workflows/seed-clerk-vault.yml:252`; `.github/workflows/seed-clerk-vault.yml:308`; `.github/workflows/seed-clerk-vault.yml:39`; `apps/web/src/lib/auth/clerk-csp.ts:16`; `apps/web/src/lib/auth/clerk-csp.ts:61`; `docs/devops/environment-credential-matrix.json:1656`; `docs/devops/environment-credential-matrix.json:1683`; `infra/helm/aivo-service/values-production.yaml:122`; `infra/helm/aivo-service/values-production.yaml:131`; `infra/helm/aivo-service/values-staging.yaml:149`; `infra/helm/aivo-service/values-staging.yaml:157`; `infra/prometheus/clerk-auth-alerts.yaml:53`; `services/identity-svc/scripts/clerk-migrate-lib.ts:1039`; `services/identity-svc/scripts/clerk-migrate.ts:668`; `services/identity-svc/scripts/clerk-migrate.ts:673`; `services/identity-svc/scripts/clerk-migrate.ts:780`; `services/identity-svc/scripts/clerk-migrate.ts:787`; `services/identity-svc/src/boot-env.ts:21`; `services/identity-svc/src/lib/clerk/config.ts:118`; `services/identity-svc/src/lib/clerk/config.ts:119`; `services/identity-svc/src/lib/clerk/config.ts:87`
- `CLERK_ORIGINS`: `apps/web/src/middleware.ts:54`; `apps/web/src/middleware.ts:73`
- `CLERK_PRODUCTION_HOST`: `apps/web/src/lib/auth/clerk-csp.ts:28`; `apps/web/src/lib/auth/clerk-csp.ts:86`; `apps/web/src/lib/auth/clerk-csp.ts:98`
- `CLERK_STAGING_HOST`: `apps/web/src/lib/auth/clerk-csp.ts:27`; `apps/web/src/lib/auth/clerk-csp.ts:85`; `apps/web/src/lib/auth/clerk-csp.ts:97`
- `CLEVER_TOKENS_URL`: `services/integration-svc/src/lib/provider-oauth.ts:133`; `services/integration-svc/src/lib/provider-oauth.ts:35`
- `COMMS_SERVICE_URL`: `services/identity-svc/src/routes/auth.ts:398`
- `COMMS_SVC_URL`: `.github/workflows/e2e.yml:268`; `.github/workflows/email-rail-diagnose.yml:170`; `apps/help-center/.env.example:60`; `apps/help-center/README.md:20`; `apps/help-center/src/lib/support.ts:246`; `apps/mobile/WIRING_PLAN.md:105`; `apps/web/.env.example:15`; `apps/web/src/app/api/marketing/contact/route.ts:5`; `apps/web/src/app/api/marketing/contact/route.ts:65`; `apps/web/src/app/api/marketing/enquiry/route.ts:13`; `apps/web/src/app/api/marketing/enquiry/route.ts:145`; `apps/web/src/app/api/marketing/newsletter/route.ts:5`; `apps/web/src/app/api/marketing/newsletter/route.ts:61`; `apps/web/src/lib/api/index.ts:7133`; `apps/web/src/lib/services/registry.ts:17`; `docs/devops/environment-credential-matrix.json:284`; `docs/devops/environment-credential-matrix.json:286`; `docs/devops/environment-credential-matrix.json:310`; `docs/devops/environment-credential-matrix.json:3618`; `infra/k8s/overlays/hetzner/help-center.yaml:59`; `infra/k8s/web/base/svc-urls-configmap.yaml:30`; `packages/scheduling/src/index.ts:516`; `packages/scheduling/src/index.ts:517`; `services/admin-svc/src/routes/leads.ts:105`; `services/admin-svc/src/routes/leads.ts:107`; `services/admin-svc/src/routes/school-actions.ts:225`; `services/admin-svc/src/routes/staff-school-import.ts:44`; `services/admin-svc/src/routes/staff-school-import.ts:59`; `services/admin-svc/src/routes/staff-school-import.ts:63`; `services/ai-svc/.env.example:38`; `services/ai-svc/src/ai_svc/services/moderation_client.py:217`; `services/ai-svc/src/ai_svc/services/moderation_client.py:30`; `services/ai-svc/src/ai_svc/speech_buddy/events.py:324`; `services/assessment-svc/src/boot-env.ts:9`; `services/assessment-svc/src/index.ts:245`; `services/assessment-svc/src/routes/iep-collab.ts:57`; `services/assessment-svc/src/routes/iep-evaluations.ts:17`; `services/assessment-svc/src/routes/iep-updates.ts:55`; `services/assessment-svc/src/services/outbox-delivery.ts:75`; `services/billing-svc/.env.example:58`; `services/billing-svc/src/boot-env.ts:65`; `services/billing-svc/src/lib/expiryReminderService.ts:77`; `services/billing-svc/src/lib/outbox.ts:48`; `services/billing-svc/src/lib/trialEndingReminderService.ts:71`; `services/comms-svc/src/lib/brainChangeReminderService.ts:73`; `services/comms-svc/src/lib/inviteReminderService.ts:97`; `services/family-svc/src/boot-env.ts:7`; `services/family-svc/src/lib/curriculum-notify.ts:12`; `services/family-svc/src/lib/curriculum-notify.ts:61`; `services/family-svc/src/lib/curriculum-notify.ts:65`; `services/family-svc/src/routes/collaboration.ts:149`; `services/family-svc/src/routes/guardian-and-pin-help.ts:68`; `services/family-svc/src/routes/learner-team.ts:113`; `services/family-svc/src/routes/learner-team.ts:117`; `services/family-svc/src/routes/learner-team.ts:119`; `services/family-svc/src/routes/learner-team.ts:331`; `services/family-svc/src/routes/learner-team.ts:332`; `services/family-svc/src/routes/learner-team.ts:333`; `services/family-svc/src/routes/learner-team.ts:335`; `services/family-svc/src/routes/learner-team.ts:431`; `services/family-svc/src/routes/learner-team.ts:437`; `services/family-svc/src/routes/learner-team.ts:441`; `services/family-svc/src/routes/learner-team.ts:444`; `services/family-svc/src/routes/learner-team.ts:450`; `services/identity-svc/.env.example:47`; `services/identity-svc/src/boot-env.ts:36`; `services/identity-svc/src/boot-env.ts:7`; `services/identity-svc/src/index.ts:625`; `services/identity-svc/src/lib/district-onboarding.ts:131`; `services/identity-svc/src/lib/district-onboarding.ts:19`; `services/identity-svc/src/lib/district-onboarding.ts:53`; `services/identity-svc/src/lib/district-onboarding.ts:92`; `services/identity-svc/src/routes/admin.ts:106`; `services/identity-svc/src/routes/admin.ts:92`; `services/identity-svc/src/routes/auth.ts:398`; `services/identity-svc/src/routes/auth.ts:400`; `services/identity-svc/src/routes/district-admins.ts:166`; `services/identity-svc/src/routes/district-admins.ts:68`; `services/identity-svc/src/routes/district-invitations.ts:149`; `services/identity-svc/src/routes/district-invitations.ts:76`; `services/identity-svc/src/routes/district.ts:131`; `services/identity-svc/src/routes/district.ts:1360`; `services/identity-svc/src/routes/district.ts:3489`; `services/identity-svc/src/routes/parents.ts:131`; `services/identity-svc/src/routes/parents.ts:52`; `services/identity-svc/src/routes/school.ts:80`; `services/identity-svc/src/routes/staff.ts:159`; `services/identity-svc/src/routes/staff.ts:42`; `services/identity-svc/src/routes/step-up.ts:70`; `services/learning-svc/src/services/mastery-signal-emitter.ts:448`; `services/learning-svc/src/services/whole-learner-share.ts:244`; `services/recommendation-svc/src/boot-env.ts:22`; `services/recommendation-svc/src/services/notification-retry.ts:39`; `services/recommendation-svc/src/services/notification-retry.ts:79`; `services/status-page-svc/src/routes/maintenances.ts:55`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:59`; `services/status-page-svc/src/routes/status.ts:88`; `services/status-page-svc/src/routes/statuspage-incidents.ts:113`; `services/status-page-svc/src/statuspage/notifier.ts:13`; `services/status-page-svc/src/statuspage/notifier.ts:55`; `services/status-page-svc/src/statuspage/notifier.ts:60`; `services/status-page-svc/src/statuspage/ops-alert.ts:29`; `services/status-page-svc/src/statuspage/ops-alert.ts:7`
- `COMMS_URL`: `services/assessment-svc/src/routes/iep-collab.ts:155`; `services/assessment-svc/src/routes/iep-collab.ts:57`; `services/assessment-svc/src/routes/iep-evaluations.ts:17`; `services/assessment-svc/src/routes/iep-evaluations.ts:26`; `services/assessment-svc/src/routes/iep-evaluations.ts:48`; `services/assessment-svc/src/routes/iep-updates.ts:164`; `services/assessment-svc/src/routes/iep-updates.ts:191`; `services/assessment-svc/src/routes/iep-updates.ts:55`; `services/family-svc/src/routes/collaboration.ts:149`; `services/family-svc/src/routes/collaboration.ts:167`; `services/family-svc/src/routes/collaboration.ts:199`; `services/family-svc/src/routes/guardian-and-pin-help.ts:116`; `services/family-svc/src/routes/guardian-and-pin-help.ts:154`; `services/family-svc/src/routes/guardian-and-pin-help.ts:68`; `services/identity-svc/src/routes/auth.ts:2519`; `services/identity-svc/src/routes/auth.ts:3538`; `services/identity-svc/src/routes/auth.ts:403`; `services/identity-svc/src/routes/auth.ts:5001`; `services/identity-svc/src/routes/auth.ts:5130`; `services/identity-svc/src/routes/auth.ts:554`; `services/identity-svc/src/routes/auth.ts:604`; `services/identity-svc/src/routes/step-up.ts:321`; `services/identity-svc/src/routes/step-up.ts:70`
- `CONTENT_REVIEW_PACKET_URL`: `services/learning-svc/src/services/content-review/notifications.ts:60`
- `CORS_ORIGINS`: `.env.example:25`; `.env.production.example:19`; `.env.staging.example:21`; `.github/workflows/secret-preflight.yml:310`; `docs/devops/environment-credential-matrix.json:108`; `docs/devops/environment-credential-matrix.json:115`; `docs/devops/environment-credential-matrix.json:82`; `infra/helm/aivo-service/values-production.yaml:94`; `infra/helm/aivo-service/values-staging.yaml:122`; `infra/vault/README.md:42`; `packages/enterprise-core/src/cors.ts:19`; `packages/enterprise-core/src/cors.ts:54`; `packages/enterprise-core/src/cors.ts:67`; `packages/enterprise-core/src/cors.ts:9`; `packages/security/src/cors-origins.ts:105`; `packages/security/src/cors-origins.ts:12`; `packages/security/src/cors-origins.ts:14`; `packages/security/src/cors-origins.ts:56`; `packages/security/src/cors-origins.ts:61`; `packages/security/src/cors-origins.ts:66`; `packages/security/src/cors-origins.ts:73`; `packages/security/src/cors-origins.ts:77`; `packages/security/src/cors-origins.ts:82`; `packages/security/src/cors-origins.ts:90`; `packages/security/src/http-hardening.ts:21`; `packages/security/src/http-hardening.ts:36`; `packages/security/src/http-hardening.ts:43`; `packages/security/src/http-hardening.ts:49`; `packages/security/src/http-hardening.ts:8`; `services/admin-svc/src/index.ts:115`; `services/ai-svc/.env.example:8`; `services/ai-svc/src/ai_svc/main.py:55`; `services/ai-svc/src/ai_svc/main.py:60`; `services/alerts-proxy-svc/src/index.ts:51`; `services/assessment-svc/src/index.ts:108`; `services/audit-svc/src/server.ts:34`; `services/billing-svc/.env.example:54`; `services/billing-svc/src/index.ts:107`; `services/billing-svc/src/lib/return-urls.ts:15`; `services/billing-svc/src/lib/return-urls.ts:55`; `services/brain-svc/src/brain_svc/main.py:154`; `services/brain-svc/src/brain_svc/main.py:158`; `services/brain-svc/src/brain_svc/main.py:162`; `services/brain-svc/src/brain_svc/main.py:165`; `services/brain-svc/src/brain_svc/main.py:169`; `services/brain-svc/src/brain_svc/main.py:174`; `services/brain-svc/src/brain_svc/main.py:182`; `services/comms-svc/src/index.ts:107`; `services/curriculum-svc/src/curriculum_svc/main.py:70`; `services/curriculum-svc/src/curriculum_svc/main.py:74`; `services/curriculum-svc/src/curriculum_svc/main.py:78`; `services/curriculum-svc/src/curriculum_svc/main.py:81`; `services/curriculum-svc/src/curriculum_svc/main.py:85`; `services/curriculum-svc/src/curriculum_svc/main.py:90`; `services/curriculum-svc/src/curriculum_svc/main.py:93`; `services/data-governance-svc/src/server.ts:45`; `services/engagement-svc/src/index.ts:34`; `services/family-svc/src/index.ts:84`; `services/homework-svc/src/server.ts:34`; `services/i18n-svc/src/index.ts:22`; `services/identity-svc/.env.example:9`; `services/identity-svc/src/index.ts:329`; `services/identity-svc/src/index.ts:330`; `services/iep-svc/src/index.ts:75`; `services/integration-svc/src/boot-env.ts:49`; `services/learning-svc/src/index.ts:97`; `services/mastery-svc/src/mastery_svc/main.py:103`; `services/mastery-svc/src/mastery_svc/main.py:107`; `services/mastery-svc/src/mastery_svc/main.py:110`; `services/mastery-svc/src/mastery_svc/main.py:114`; `services/mastery-svc/src/mastery_svc/main.py:119`; `services/mastery-svc/src/mastery_svc/main.py:122`; `services/mastery-svc/src/mastery_svc/main.py:99`; `services/math-recognizer-svc/src/server.ts:34`; `services/problem-session-svc/src/server.ts:45`; `services/recommendation-svc/src/server.ts:55`; `services/reports-svc/src/server.ts:37`; `services/research-svc/src/index.ts:23`; `services/responsible-ai-svc/src/server.ts:30`; `services/science-solver-svc/src/server.ts:17`; `services/speech-eval-svc/src/index.ts:34`; `services/status-page-svc/src/index.ts:40`; `services/subject-brain-svc/src/server.ts:38`; `services/tenant-svc/src/server.ts:47`; `services/tutor-svc/src/index.ts:70`
- `CRM_WEBHOOK_URL`: `services/admin-svc/src/lib/crm-webhook.ts:4`; `services/admin-svc/src/lib/crm-webhook.ts:62`; `services/admin-svc/src/lib/crm-webhook.ts:69`; `services/admin-svc/src/routes/leads.ts:520`
- `CURRICULUM_DATABASE_URL`: `.github/workflows/ci.yml:2724`; `.github/workflows/ci.yml:2730`; `docs/devops/environment-credential-matrix.json:402`; `services/curriculum-svc/README.md:239`; `services/curriculum-svc/scripts/import_authority_graph.py:30`; `services/curriculum-svc/scripts/import_authority_graph.py:33`; `services/curriculum-svc/src/curriculum_svc/store.py:15`; `services/curriculum-svc/src/curriculum_svc/store.py:845`; `services/curriculum-svc/src/curriculum_svc/store.py:855`; `services/curriculum-svc/src/curriculum_svc/store.py:858`
- `CURRICULUM_SVC_URL`: `docs/devops/environment-credential-matrix.json:3621`; `infra/k8s/web/base/svc-urls-configmap.yaml:31`; `services/admin-svc/src/routes/curriculum-mappings.ts:46`; `services/ai-svc/.env.example:37`; `services/ai-svc/src/ai_svc/services/curriculum_client.py:43`; `services/ai-svc/src/ai_svc/services/curriculum_client.py:54`; `services/ai-svc/src/ai_svc/services/curriculum_client.py:56`; `services/brain-svc/src/brain_svc/services/next_grade.py:32`; `services/brain-svc/src/brain_svc/services/next_grade.py:41`; `services/brain-svc/src/brain_svc/services/next_grade.py:44`; `services/family-svc/src/lib/standards-validation.ts:575`; `services/family-svc/src/routes/curriculum-workspace.ts:123`; `services/family-svc/src/routes/curriculum-workspace.ts:1655`; `services/identity-svc/src/services/curriculum-lookup.ts:1286`; `services/identity-svc/src/services/curriculum-lookup.ts:1308`; `services/learning-svc/src/services/curriculum-version-client.ts:34`; `services/learning-svc/src/services/curriculum-version-client.ts:60`
- `CYCLE_DB_URL`: `.github/workflows/migrations.yml:126`; `.github/workflows/migrations.yml:178`; `.github/workflows/migrations.yml:207`; `.github/workflows/migrations.yml:218`; `.github/workflows/migrations.yml:223`; `.github/workflows/migrations.yml:228`
- `CYCLE_WEB_DB_URL`: `.github/workflows/migrations.yml:127`; `.github/workflows/migrations.yml:191`
- `DATA_GOVERNANCE_SVC_URL`: `apps/platform-admin/src/lib/platform-api/service-registry.ts:16`; `apps/web/src/lib/services/registry.ts:44`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:3640`; `infra/k8s/web/base/svc-urls-configmap.yaml:32`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:47`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:34`; `services/family-svc/src/routes/whole-learner-consents.ts:149`; `services/family-svc/src/routes/whole-learner-consents.ts:365`; `services/reports-svc/.env.example:22`; `services/reports-svc/src/registry/data-source.ts:96`
- `DATA_ORIGINS`: `services/model-serving-svc/src/model_serving_svc/model_program.py:156`
- `DATABASE_URL`: `.env.example:29`; `.env.production.example:23`; `.env.staging.example:25`; `.github/workflows/agent-certification.yml:350`; `.github/workflows/agent-certification.yml:384`; `.github/workflows/agent-certification.yml:391`; `.github/workflows/agent-certification.yml:441`; `.github/workflows/agent-certification.yml:452`; `.github/workflows/ci.yml:1050`; `.github/workflows/ci.yml:1156`; `.github/workflows/ci.yml:1157`; `.github/workflows/ci.yml:1265`; `.github/workflows/ci.yml:1292`; `.github/workflows/ci.yml:1324`; `.github/workflows/ci.yml:1325`; `.github/workflows/ci.yml:1369`; `.github/workflows/ci.yml:1371`; `.github/workflows/ci.yml:1410`; `.github/workflows/ci.yml:1411`; `.github/workflows/ci.yml:1458`; `.github/workflows/ci.yml:1511`; `.github/workflows/ci.yml:1552`; `.github/workflows/ci.yml:1578`; `.github/workflows/ci.yml:1580`; `.github/workflows/ci.yml:1631`; `.github/workflows/ci.yml:1661`; `.github/workflows/ci.yml:1663`; `.github/workflows/ci.yml:1716`; `.github/workflows/ci.yml:1737`; `.github/workflows/ci.yml:1738`; `.github/workflows/ci.yml:2259`; `.github/workflows/ci.yml:2311`; `.github/workflows/ci.yml:2337`; `.github/workflows/ci.yml:2404`; `.github/workflows/ci.yml:2424`; `.github/workflows/ci.yml:2583`; `.github/workflows/ci.yml:2651`; `.github/workflows/ci.yml:2920`; `.github/workflows/ci.yml:3064`; `.github/workflows/ci.yml:3183`; `.github/workflows/ci.yml:3209`; `.github/workflows/ci.yml:3284`; `.github/workflows/ci.yml:3389`; `.github/workflows/ci.yml:6`; `.github/workflows/ci.yml:796`; `.github/workflows/clerk-legacy-migration.yml:84`; `.github/workflows/clerk-legacy-migration.yml:93`; `.github/workflows/deploy-production.yml:752`; `.github/workflows/deploy-production.yml:771`; `.github/workflows/deploy-production.yml:790`; `.github/workflows/deploy-staging.yml:384`; `.github/workflows/deploy-staging.yml:402`; `.github/workflows/deploy-staging.yml:428`; `.github/workflows/e2e-realinfra.yml:190`; `.github/workflows/e2e.yml:1049`; `.github/workflows/e2e.yml:7`; `.github/workflows/import-assessment-bank.yml:104`; `.github/workflows/import-assessment-bank.yml:180`; `.github/workflows/import-assessment-bank.yml:190`; `.github/workflows/import-assessment-bank.yml:198`; `.github/workflows/import-assessment-bank.yml:302`; `.github/workflows/import-assessment-bank.yml:311`; `.github/workflows/import-assessment-bank.yml:312`; `.github/workflows/import-assessment-bank.yml:338`; `.github/workflows/launch-backend-completion.yml:59`; `.github/workflows/migrations.yml:178`; `.github/workflows/migrations.yml:191`; `.github/workflows/migrations.yml:207`; `.github/workflows/migrations.yml:218`; `.github/workflows/migrations.yml:228`; `.github/workflows/migrations.yml:302`; `.github/workflows/migrations.yml:377`; `.github/workflows/migrations.yml:395`; `.github/workflows/next-stage-contracts.yml:30`; `.github/workflows/perf-district-overview.yml:66`; `.github/workflows/provision-staging-e2e-fixtures.yml:260`; `.github/workflows/provision-staging-e2e-fixtures.yml:265`; `.github/workflows/provision-staging-e2e-fixtures.yml:287`; `.github/workflows/provision-staging-e2e-fixtures.yml:292`; `.github/workflows/reusable-db-migrate.yml:177`; `.github/workflows/reusable-db-migrate.yml:187`; `.github/workflows/reusable-db-migrate.yml:188`; `.github/workflows/reusable-db-migrate.yml:236`; `.github/workflows/reusable-db-migrate.yml:239`; `.github/workflows/reusable-db-migrate.yml:246`; `.github/workflows/reusable-db-migrate.yml:250`; `.github/workflows/reusable-db-migrate.yml:263`; `.github/workflows/reusable-db-migrate.yml:271`; `.github/workflows/reusable-db-migrate.yml:357`; `.github/workflows/reusable-db-migrate.yml:377`; `.github/workflows/reusable-db-migrate.yml:62`; `.github/workflows/secret-preflight.yml:100`; `.github/workflows/secret-preflight.yml:241`; `.github/workflows/secrets-infra.yml:6`; `apps/help-center/.env.example:35`; `apps/help-center/README.md:19`; `apps/help-center/src/lib/admin/metrics.ts:3`; `apps/help-center/src/lib/attachments/service.ts:22`; `apps/help-center/src/lib/db/client.ts:17`; `apps/help-center/src/lib/db/client.ts:19`; `apps/help-center/src/lib/db/client.ts:2`; `apps/help-center/src/lib/db/client.ts:28`; `apps/help-center/src/lib/db/repos.ts:2`; `apps/help-center/src/lib/store.ts:2`; `apps/help-center/src/lib/store.ts:61`; `apps/shop/.env.example:8`; `apps/shop/.env.example:9`; `apps/shop/README.md:55`; `apps/shop/docs/platform-requirements.md:18`; `apps/shop/scripts/check-platform-env.mjs:4`; `apps/shop/scripts/seed-catalog.mjs:3`; `apps/shop/scripts/seed-catalog.mjs:4`; `apps/shop/src/lib/commerce.ts:9`; `apps/shop/src/lib/platform-contract.mjs:44`; `apps/web/drizzle.config.ts:12`; `apps/web/next.config.mjs:37`; `apps/web/scripts/backfill-learner-pins.ts:22`; `apps/web/scripts/export-legacy-iep-snapshot.ts:8`; `apps/web/scripts/pad-refund-audit.ts:18`; `apps/web/src/server/db/client.ts:105`; `apps/web/src/server/db/client.ts:117`; `apps/web/src/server/db/client.ts:5`; `apps/web/src/server/db/client.ts:96`; `apps/web/src/server/db/client.ts:98`; `docs/devops/environment-credential-matrix.json:327`; `docs/devops/environment-credential-matrix.json:354`; `docs/devops/environment-credential-matrix.json:357`; `docs/devops/environment-credential-matrix.json:360`; `docs/devops/environment-credential-matrix.json:363`; `docs/devops/environment-credential-matrix.json:366`; `docs/devops/environment-credential-matrix.json:369`; `docs/devops/environment-credential-matrix.json:372`; `docs/devops/environment-credential-matrix.json:375`; `docs/devops/environment-credential-matrix.json:378`; `docs/devops/environment-credential-matrix.json:381`; `docs/devops/environment-credential-matrix.json:384`; `docs/devops/environment-credential-matrix.json:387`; `docs/devops/environment-credential-matrix.json:390`; `docs/devops/environment-credential-matrix.json:394`; `docs/devops/environment-credential-matrix.json:397`; `infra/backup/restore-verify-cronjob.yaml:97`; `infra/backup/verify-restore.sh:30`; `infra/backup/verify-restore.sh:553`; `infra/helm/aivo-service/values-production-brain-svc.yaml:43`; `infra/helm/aivo-service/values-production-identity-svc.yaml:6`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:178`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:478`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:52`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:56`; `infra/helm/aivo-service/values-production.yaml:18`; `infra/helm/aivo-service/values-production.yaml:20`; `infra/helm/aivo-service/values-production.yaml:366`; `infra/helm/aivo-service/values-production.yaml:367`; `infra/helm/aivo-service/values-staging-brain-svc.yaml:43`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:150`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:277`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:279`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:451`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:52`; `infra/helm/aivo-service/values-staging.yaml:19`; `infra/helm/aivo-service/values-staging.yaml:21`; `infra/helm/aivo-service/values-staging.yaml:24`; `infra/helm/aivo-service/values-staging.yaml:314`; `infra/helm/aivo-service/values-staging.yaml:315`; `infra/helm/aivo-service/values.yaml:213`; `infra/k8s/base/enterprise/audit-svc.yaml:24`; `infra/k8s/base/enterprise/audit-svc.yaml:26`; `infra/k8s/base/enterprise/data-governance-svc.yaml:24`; `infra/k8s/base/enterprise/data-governance-svc.yaml:26`; `infra/k8s/base/enterprise/homework-svc.yaml:24`; `infra/k8s/base/enterprise/homework-svc.yaml:26`; `infra/k8s/base/enterprise/pre-migrate-job.yaml:34`; `infra/k8s/base/enterprise/problem-session-svc.yaml:34`; `infra/k8s/base/enterprise/problem-session-svc.yaml:38`; `infra/k8s/base/enterprise/recommendation-svc.yaml:24`; `infra/k8s/base/enterprise/recommendation-svc.yaml:26`; `infra/k8s/base/enterprise/tenant-svc.yaml:24`; `infra/k8s/base/enterprise/tenant-svc.yaml:26`; `infra/k8s/base/identity-school-year-rollover.yaml:26`; `infra/k8s/overlays/hetzner/help-center.yaml:5`; `infra/k8s/overlays/hetzner/help-center.yaml:55`; `infra/k8s/overlays/hetzner/help-center.yaml:96`; `infra/k8s/web/base/web-learner.yaml:95`; `infra/k8s/web/base/web-learner.yaml:99`; `infra/prometheus/clerk-auth-alerts.yaml:73`; `infra/prometheus/dual-model-routing-alerts.yaml:156`; `infra/terraform/README.md:65`; `infra/terraform/envs/production/main.tf:116`; `infra/terraform/envs/staging/main.tf:115`; `infra/terraform/modules/postgres-cnpg/outputs.tf:19`; `infra/vault/README.md:27`; `packages/api-client/README.md:213`; `packages/api-client/scripts/dump-openapi.mjs:20`; `packages/api-client/scripts/dump-openapi.mjs:34`; `packages/db/README.md:120`; `packages/db/README.md:137`; `packages/db/README.md:23`; `packages/db/README.md:8`; `packages/db/drizzle.config.ts:8`; `packages/db/scripts/backfill-drizzle-journal.mjs:58`; `packages/db/scripts/backfill-drizzle-journal.mjs:617`; `packages/db/scripts/backfill-drizzle-journal.mjs:618`; `packages/db/scripts/curriculum-legacy-reconcile.mjs:27`; `packages/db/scripts/curriculum-legacy-reconcile.mjs:424`; `packages/db/scripts/curriculum-legacy-reconcile.mjs:426`; `packages/db/scripts/import-assessment-bank.ts:11`; `packages/db/scripts/import-assessment-bank.ts:16`; `packages/db/scripts/import-assessment-bank.ts:37`; `packages/db/scripts/import-assessment-bank.ts:632`; `packages/db/scripts/import-assessment-bank.ts:633`; `packages/db/scripts/import-assessment-bank.ts:652`; `packages/db/scripts/import-assessment-bank.ts:653`; `packages/db/scripts/import-scale-artifact.ts:15`; `packages/db/scripts/import-scale-artifact.ts:54`; `packages/db/scripts/import-scale-artifact.ts:55`; `packages/db/scripts/make-sanitized-snapshot.mjs:106`; `packages/db/scripts/make-sanitized-snapshot.mjs:107`; `packages/db/scripts/make-sanitized-snapshot.mjs:19`; `packages/db/scripts/report-consent-invalid-references.mjs:280`; `packages/db/scripts/report-consent-invalid-references.mjs:44`; `packages/db/scripts/report-consent-invalid-references.mjs:86`; `packages/db/scripts/report-consent-invalid-references.mjs:88`; `packages/db/scripts/report-family-journey-backfill.mjs:21`; `packages/db/scripts/report-family-journey-backfill.mjs:49`; `packages/db/scripts/report-family-journey-backfill.mjs:51`; `packages/db/scripts/run-journal-down.mjs:128`; `packages/db/scripts/run-journal-down.mjs:130`; `packages/db/scripts/run-journal-down.mjs:21`; `packages/db/scripts/verify-finalize-objects.mjs:145`; `packages/db/scripts/verify-finalize-objects.mjs:147`; `packages/db/scripts/verify-finalize-objects.mjs:23`; `packages/db/scripts/verify-migration-cycle.mjs:131`; `packages/db/scripts/verify-migration-cycle.mjs:240`; `packages/db/scripts/verify-migration-cycle.mjs:32`; `packages/db/scripts/verify-postgres-rows.mjs:19`; `packages/db/scripts/verify-postgres-rows.mjs:21`; `packages/db/scripts/verify-postgres-rows.mjs:7`; `packages/db/scripts/verify-postgres-rows.mjs:8`; `packages/db/scripts/verify-reversibility.mjs:24`; `packages/db/scripts/verify-reversibility.mjs:553`; `packages/db/scripts/verify-reversibility.mjs:57`; `packages/db/scripts/verify-reversibility.mjs:59`; `packages/db/scripts/verify-sql-migrations-cycle.mjs:27`; `packages/db/scripts/verify-sql-migrations-cycle.mjs:349`; `packages/db/scripts/verify-sql-migrations-cycle.mjs:351`; `packages/db/src/local-fixture-guard.ts:101`; `packages/db/src/local-fixture-guard.ts:78`; `packages/db/src/migrate-down.ts:11`; `packages/db/src/migrate-down.ts:188`; `packages/db/src/migrate-down.ts:190`; `packages/db/src/migrate.ts:36`; `packages/db/src/migrate.ts:40`; `packages/db/src/migrate.ts:5`; `packages/db/src/seed-demo.ts:32`; `packages/db/src/seed-demo.ts:34`; `packages/db/src/seed-district-overview.ts:160`; `packages/db/src/seed-district-overview.ts:21`; `packages/db/src/seed-domain-items.ts:117`; `packages/db/src/seed-domain-items.ts:118`; `packages/db/src/seed-domain-items.ts:8`; `packages/db/src/seed-enterprise-qa.ts:17`; `packages/db/src/seed-enterprise-qa.ts:46`; `packages/db/src/seed-enterprise-qa.ts:48`; `packages/db/src/seed-objective-pin.ts:38`; `packages/db/src/seed-objective-pin.ts:40`; `packages/db/src/seed-objective-pin.ts:9`; `packages/db/src/seed-ops-fixtures.ts:148`; `packages/db/src/seed-ops-fixtures.ts:376`; `packages/db/src/seed-ops-fixtures.ts:378`; `packages/db/src/seed-pilots.ts:342`; `packages/db/src/seed-pilots.ts:344`; `packages/db/src/seed-pilots.ts:35`; `packages/db/src/seed-quests.ts:41`; `packages/db/src/seed-quests.ts:43`; `packages/db/src/seed-quests.ts:8`; `packages/db/src/seed-release-certification.ts:18`; `packages/db/src/seed-release-certification.ts:42`; `packages/db/src/seed-release-certification.ts:44`; `packages/db/src/seed.ts:7`; `packages/db/src/seed.ts:9`; `packages/db/src/tenant-context.ts:26`; `packages/db/src/test-helpers.ts:31`; `packages/db/src/test-helpers.ts:40`; `packages/db/src/test-helpers.ts:44`; `packages/serving-coverage/data/model-program-truth.json:212`; `packages/stage-runtime/src/learner/README.md:199`; `scripts/env/staging-readiness.mjs:55`; `scripts/env/staging-readiness.mjs:56`; `scripts/env/staging-readiness.mjs:57`; `services/admin-svc/scripts/backfill-intake-leads.ts:40`; `services/admin-svc/scripts/backfill-intake-leads.ts:52`; `services/admin-svc/scripts/backfill-intake-leads.ts:53`; `services/admin-svc/scripts/generate-draft-packs.ts:124`; `services/admin-svc/scripts/generate-draft-packs.ts:125`; `services/admin-svc/scripts/generate-draft-packs.ts:128`; `services/admin-svc/scripts/generate-draft-packs.ts:22`; `services/admin-svc/scripts/perf/bench-district-overview.mts:16`; `services/admin-svc/scripts/perf/bench-district-overview.mts:54`; `services/admin-svc/scripts/perf/seed-district-scale.mts:19`; `services/admin-svc/scripts/perf/seed-district-scale.mts:34`; `services/admin-svc/src/boot-env.ts:10`; `services/admin-svc/src/boot-env.ts:18`; `services/admin-svc/src/index.ts:239`; `services/admin-svc/src/index.ts:240`; `services/admin-svc/src/index.ts:304`; `services/admin-svc/src/index.ts:306`; `services/admin-svc/src/index.ts:98`; `services/admin-svc/src/lib/web-focus-projections.ts:124`; `services/admin-svc/src/lib/web-focus-projections.ts:127`; `services/admin-svc/src/lib/web-focus-projections.ts:22`; `services/admin-svc/src/lib/web-learner-evidence.ts:11`; `services/admin-svc/src/routes/classrooms.ts:90`; `services/admin-svc/src/routes/health.ts:146`; `services/admin-svc/src/routes/health.ts:149`; `services/admin-svc/src/routes/health.ts:23`; `services/admin-svc/src/routes/learner-import.ts:75`; `services/admin-svc/src/routes/notifications.ts:54`; `services/admin-svc/src/routes/platform.ts:598`; `services/admin-svc/src/stores/classroom-store.ts:203`; `services/admin-svc/src/stores/classroom-store.ts:208`; `services/admin-svc/src/stores/classroom-store.ts:211`; `services/admin-svc/src/stores/classroom-store.ts:6`; `services/admin-svc/src/stores/learner-import-store.ts:366`; `services/admin-svc/src/stores/learner-import-store.ts:369`; `services/admin-svc/src/stores/notification-store.ts:113`; `services/admin-svc/src/stores/notification-store.ts:116`; `services/ai-svc/src/ai_svc/auth.py:276`; `services/ai-svc/src/ai_svc/auth.py:296`; `services/ai-svc/src/ai_svc/auth.py:343`; `services/ai-svc/src/ai_svc/auth.py:347`; `services/ai-svc/src/ai_svc/auth.py:353`; `services/ai-svc/src/ai_svc/routes/brain_generate.py:162`; `services/ai-svc/src/ai_svc/services/budget_caps.py:14`; `services/ai-svc/src/ai_svc/services/budget_caps.py:474`; `services/ai-svc/src/ai_svc/services/budget_caps.py:481`; `services/ai-svc/src/ai_svc/services/budget_caps.py:500`; `services/ai-svc/src/ai_svc/services/routing_receipts.py:12`; `services/ai-svc/src/ai_svc/services/routing_receipts.py:145`; `services/ai-svc/src/ai_svc/services/third_party_ai_permission.py:49`; `services/ai-svc/src/ai_svc/speech_buddy/events.py:187`; `services/ai-svc/src/ai_svc/speech_buddy/events.py:275`; `services/ai-svc/src/ai_svc/speech_buddy/events.py:287`; `services/ai-svc/src/ai_svc/speech_buddy/events.py:303`; `services/alerts-proxy-svc/scripts/reconcile-slo.mjs:16`; `services/alerts-proxy-svc/scripts/reconcile-slo.mjs:17`; `services/alerts-proxy-svc/scripts/reconcile-slo.mjs:18`; `services/alerts-proxy-svc/scripts/reconcile-slo.mjs:38`; `services/alerts-proxy-svc/scripts/reconcile-slo.mjs:40`; `services/alerts-proxy-svc/src/boot-env.ts:7`; `services/alerts-proxy-svc/src/index.ts:34`; `services/alerts-proxy-svc/src/index.ts:69`; `services/alerts-proxy-svc/src/index.ts:70`; `services/alerts-proxy-svc/src/index.ts:75`; `services/assessment-svc/scripts/bank-inventory.ts:10`; `services/assessment-svc/scripts/bank-inventory.ts:76`; `services/assessment-svc/scripts/bank-inventory.ts:77`; `services/assessment-svc/scripts/calibrate-v3-items.ts:14`; `services/assessment-svc/scripts/calibrate-v3-items.ts:6`; `services/assessment-svc/scripts/calibrate-v3-items.ts:97`; `services/assessment-svc/scripts/calibrate-v3-items.ts:99`; `services/assessment-svc/scripts/verify-baseline-chain.ts:21`; `services/assessment-svc/scripts/verify-baseline-chain.ts:42`; `services/assessment-svc/scripts/verify-baseline-chain.ts:43`; `services/assessment-svc/src/boot-env.ts:16`; `services/assessment-svc/src/index.ts:222`; `services/assessment-svc/src/index.ts:63`; `services/audit-svc/src/boot-env.ts:7`; `services/audit-svc/src/index.ts:42`; `services/audit-svc/src/index.ts:52`; `services/audit-svc/src/index.ts:59`; `services/billing-svc/.env.example:8`; `services/billing-svc/scripts/backfill-legacy-grace-ends-at.ts:17`; `services/billing-svc/scripts/backfill-legacy-grace-ends-at.ts:37`; `services/billing-svc/scripts/backfill-legacy-grace-ends-at.ts:39`; `services/billing-svc/scripts/repair-legacy-invoice-rows.ts:12`; `services/billing-svc/scripts/repair-legacy-invoice-rows.ts:31`; `services/billing-svc/scripts/repair-legacy-invoice-rows.ts:33`; `services/billing-svc/src/boot-env.ts:38`; `services/billing-svc/src/index.ts:203`; `services/billing-svc/src/index.ts:328`; `services/billing-svc/src/index.ts:74`; `services/billing-svc/src/index.ts:91`; `services/brain-svc/src/brain_svc/jobs/iep_progress_sync.py:48`; `services/brain-svc/src/brain_svc/jobs/iep_progress_sync.py:50`; `services/brain-svc/src/brain_svc/models/database.py:10`; `services/brain-svc/src/brain_svc/models/database.py:11`; `services/brain-svc/src/brain_svc/models/database.py:16`; `services/brain-svc/src/brain_svc/models/database.py:6`; `services/brain-svc/src/brain_svc/models/database.py:9`; `services/comms-svc/.env.example:8`; `services/comms-svc/src/boot-env.ts:19`; `services/comms-svc/src/index.ts:104`; `services/comms-svc/src/index.ts:183`; `services/comms-svc/src/index.ts:64`; `services/comms-svc/src/lib/postmark.ts:61`; `services/data-governance-svc/src/index.ts:32`; `services/data-governance-svc/src/routes/dpa.ts:13`; `services/data-governance-svc/src/routes/dpa.ts:17`; `services/data-governance-svc/src/routes/export-jobs.ts:748`; `services/data-governance-svc/src/server.ts:72`; `services/data-governance-svc/src/server.ts:75`; `services/data-governance-svc/src/server.ts:78`; `services/data-governance-svc/src/server.ts:79`; `services/data-governance-svc/src/services/catalog-store.ts:339`; `services/data-governance-svc/src/services/consent-store.ts:542`; `services/data-governance-svc/src/services/deletion-store.ts:197`; `services/data-governance-svc/src/services/deletion-store.ts:205`; `services/data-governance-svc/src/services/dpa-store.ts:120`; `services/data-governance-svc/src/services/dpa-store.ts:133`; `services/data-governance-svc/src/services/dpa-store.ts:32`; `services/data-governance-svc/src/services/dpa-store.ts:80`; `services/data-governance-svc/src/services/dsar-store.ts:177`; `services/data-governance-svc/src/services/dsar-store.ts:368`; `services/data-governance-svc/src/services/dsar-store.ts:5`; `services/data-governance-svc/src/services/dsar-store.ts:550`; `services/data-governance-svc/src/services/dsar-store.ts:558`; `services/data-governance-svc/src/services/export-artifact-store.ts:322`; `services/data-governance-svc/src/services/export-job-store.ts:318`; `services/engagement-svc/src/boot-env.ts:15`; `services/engagement-svc/src/index.ts:31`; `services/engagement-svc/src/index.ts:78`; `services/engagement-svc/src/seed-avatar-items.ts:6`; `services/family-svc/scripts/check-openapi-coverage.ts:15`; `services/family-svc/src/boot-env.ts:19`; `services/family-svc/src/index.ts:77`; `services/homework-svc/src/boot-env.ts:7`; `services/homework-svc/src/index.ts:30`; `services/homework-svc/src/server.ts:22`; `services/homework-svc/src/server.ts:49`; `services/homework-svc/src/server.ts:52`; `services/homework-svc/src/server.ts:55`; `services/homework-svc/src/server.ts:56`; `services/homework-svc/src/server.ts:60`; `services/i18n-svc/src/boot-env.ts:11`; `services/i18n-svc/src/index.ts:19`; `services/identity-svc/.env.example:45`; `services/identity-svc/scripts/clerk-migrate-lib.ts:1037`; `services/identity-svc/scripts/clerk-migrate.ts:1037`; `services/identity-svc/scripts/clerk-migrate.ts:1039`; `services/identity-svc/scripts/grade-backfill-report.ts:40`; `services/identity-svc/scripts/grade-backfill-report.ts:41`; `services/identity-svc/scripts/grade-backfill-report.ts:44`; `services/identity-svc/scripts/grade-backfill-report.ts:7`; `services/identity-svc/scripts/school-year-rollover.ts:8`; `services/identity-svc/scripts/verify-clerk-schema.ts:29`; `services/identity-svc/scripts/verify-clerk-schema.ts:31`; `services/identity-svc/scripts/verify-clerk-schema.ts:44`; `services/identity-svc/scripts/verify-clerk-schema.ts:5`; `services/identity-svc/scripts/verify-clerk-schema.ts:9`; `services/identity-svc/src/boot-env.ts:35`; `services/identity-svc/src/index.ts:212`; `services/identity-svc/src/index.ts:219`; `services/identity-svc/src/index.ts:248`; `services/identity-svc/src/index.ts:578`; `services/identity-svc/src/jobs/school-year-rollover.ts:28`; `services/identity-svc/src/jobs/school-year-rollover.ts:83`; `services/identity-svc/src/jobs/school-year-rollover.ts:84`; `services/identity-svc/src/jobs/school-year-rollover.ts:87`; `services/identity-svc/src/routes/health.ts:17`; `services/identity-svc/src/services/zip-district-resolver.ts:14`; `services/identity-svc/src/services/zip-district-resolver.ts:88`; `services/iep-svc/scripts/reconcile-observation-events.ts:13`; `services/iep-svc/scripts/reconcile-observation-events.ts:159`; `services/iep-svc/scripts/reconcile-observation-events.ts:161`; `services/iep-svc/scripts/reconcile-plan-heads.ts:13`; `services/iep-svc/scripts/reconcile-plan-heads.ts:30`; `services/iep-svc/scripts/reconcile-plan-heads.ts:32`; `services/iep-svc/src/boot-env.ts:16`; `services/iep-svc/src/boot-env.ts:8`; `services/iep-svc/src/index.ts:181`; `services/iep-svc/src/index.ts:59`; `services/integration-svc/.env.example:7`; `services/integration-svc/src/boot-env.ts:20`; `services/integration-svc/src/index.ts:30`; `services/integration-svc/src/lti/store.ts:10`; `services/integration-svc/src/routes/sis.ts:135`; `services/integration-svc/src/server.ts:30`; `services/integration-svc/src/server.ts:58`; `services/integration-svc/src/server.ts:90`; `services/learning-svc/evals/coverage-matrix.ts:6`; `services/learning-svc/evals/coverage-matrix.ts:70`; `services/learning-svc/evals/coverage-matrix.ts:71`; `services/learning-svc/evals/coverage-matrix.ts:98`; `services/learning-svc/scripts/backfill-graph-skill-evidence.ts:45`; `services/learning-svc/scripts/backfill-graph-skill-evidence.ts:47`; `services/learning-svc/scripts/backfill-graph-skill-evidence.ts:7`; `services/learning-svc/scripts/measure-scaffold-support.mjs:3`; `services/learning-svc/scripts/pregenerate-lessons.ts:448`; `services/learning-svc/scripts/pregenerate-lessons.ts:449`; `services/learning-svc/scripts/pregenerate-lessons.ts:474`; `services/learning-svc/scripts/promote-lesson-scripts.ts:164`; `services/learning-svc/scripts/promote-lesson-scripts.ts:165`; `services/learning-svc/scripts/promote-lesson-scripts.ts:169`; `services/learning-svc/scripts/task-support-seed.ts:10`; `services/learning-svc/scripts/task-support-seed.ts:12`; `services/learning-svc/scripts/task-support-seed.ts:2`; `services/learning-svc/src/index.ts:86`; `services/learning-svc/src/lib/boot-env.ts:142`; `services/learning-svc/src/workers/explainer-render-worker.ts:250`; `services/learning-svc/src/workers/explainer-render-worker.ts:252`; `services/mastery-svc/scripts/train_dkt.py:10`; `services/mastery-svc/scripts/train_dkt.py:56`; `services/mastery-svc/scripts/train_dkt.py:58`; `services/mastery-svc/src/mastery_svc/models/database.py:10`; `services/mastery-svc/src/mastery_svc/models/database.py:11`; `services/mastery-svc/src/mastery_svc/models/database.py:15`; `services/mastery-svc/src/mastery_svc/models/database.py:6`; `services/mastery-svc/src/mastery_svc/models/database.py:9`; `services/model-serving-svc/src/model_serving_svc/canary.py:978`; `services/model-serving-svc/src/model_serving_svc/canary_roster_store.py:555`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:452`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:458`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:62`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:705`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:716`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:813`; `services/model-serving-svc/src/model_serving_svc/db.py:103`; `services/model-serving-svc/src/model_serving_svc/db.py:118`; `services/model-serving-svc/src/model_serving_svc/db.py:121`; `services/model-serving-svc/src/model_serving_svc/db.py:276`; `services/model-serving-svc/src/model_serving_svc/db.py:4`; `services/model-serving-svc/src/model_serving_svc/db.py:472`; `services/model-serving-svc/src/model_serving_svc/db.py:552`; `services/model-serving-svc/src/model_serving_svc/shared_state.py:156`; `services/problem-session-svc/src/boot-env.ts:7`; `services/problem-session-svc/src/index.ts:21`; `services/problem-session-svc/src/index.ts:25`; `services/problem-session-svc/src/index.ts:28`; `services/problem-session-svc/src/services/drizzle-problem-session-store.ts:10`; `services/problem-session-svc/src/services/drizzle-problem-session-store.ts:8`; `services/recommendation-svc/src/boot-env.ts:7`; `services/recommendation-svc/src/server.ts:132`; `services/recommendation-svc/src/server.ts:39`; `services/recommendation-svc/src/server.ts:43`; `services/recommendation-svc/src/server.ts:90`; `services/recommendation-svc/src/server.ts:94`; `services/recommendation-svc/src/server.ts:97`; `services/recommendation-svc/src/services/support-cases/store.ts:22`; `services/recommendation-svc/src/services/support-cases/store.ts:441`; `services/reports-svc/src/repository.ts:12`; `services/reports-svc/src/server.ts:22`; `services/reports-svc/src/server.ts:59`; `services/reports-svc/src/server.ts:60`; `services/reports-svc/src/server.ts:64`; `services/research-svc/src/boot-env.ts:11`; `services/research-svc/src/index.ts:20`; `services/responsible-ai-svc/src/boot-env.ts:7`; `services/responsible-ai-svc/src/registry/repository.ts:10`; `services/responsible-ai-svc/src/registry/repository.ts:314`; `services/responsible-ai-svc/src/registry/repository.ts:596`; `services/responsible-ai-svc/src/registry/store.ts:11`; `services/responsible-ai-svc/src/server.ts:23`; `services/responsible-ai-svc/src/server.ts:35`; `services/responsible-ai-svc/src/server.ts:39`; `services/responsible-ai-svc/src/server.ts:42`; `services/responsible-ai-svc/src/server.ts:45`; `services/responsible-ai-svc/src/server.ts:46`; `services/speech-eval-svc/src/index.ts:64`; `services/speech-eval-svc/src/index.ts:68`; `services/status-page-svc/src/boot-env.ts:7`; `services/status-page-svc/src/index.ts:68`; `services/status-page-svc/src/index.ts:71`; `services/status-page-svc/src/index.ts:74`; `services/status-page-svc/src/index.ts:75`; `services/status-page-svc/src/index.ts:79`; `services/status-page-svc/src/statuspage/repository.ts:474`; `services/status-page-svc/src/statuspage/repository.ts:9`; `services/subject-brain-svc/src/routes/misconceptions.ts:58`; `services/subject-brain-svc/src/server.ts:20`; `services/subject-brain-svc/src/server.ts:54`; `services/tenant-svc/src/boot-env.ts:7`; `services/tenant-svc/src/server.ts:34`; `services/tenant-svc/src/server.ts:65`; `services/tenant-svc/src/server.ts:66`; `services/tenant-svc/src/server.ts:69`; `services/tutor-svc/scripts/pf-historical-impact.ts:10`; `services/tutor-svc/scripts/pf-historical-impact.ts:19`; `services/tutor-svc/scripts/pf-historical-impact.ts:20`; `services/tutor-svc/src/index.ts:62`; `services/tutor-svc/src/tools/coverage-matrix-cli.ts:17`; `services/tutor-svc/src/tools/coverage-matrix-cli.ts:19`; `services/tutor-svc/src/tools/coverage-matrix-cli.ts:7`
- `DEFAULT_AI_SVC_URL`: `services/brain-svc/src/brain_svc/services/ai_svc_client.py:383`; `services/brain-svc/src/brain_svc/services/ai_svc_client.py:90`
- `DEFAULT_BASE_URL`: `services/problem-session-svc/src/services/problem-session-client.ts:13`; `services/problem-session-svc/src/services/problem-session-client.ts:47`
- `DEFAULT_ISSUER`: `services/curriculum-svc/src/curriculum_svc/jwt_verifier.py:36`; `services/curriculum-svc/src/curriculum_svc/jwt_verifier.py:77`
- `DEFAULT_MATH_RECOGNIZER_URL`: `services/learning-svc/src/services/scratch-pad-recognizer.ts:21`; `services/learning-svc/src/services/scratch-pad-recognizer.ts:26`
- `DEFAULT_PROD_ORIGINS`: `services/identity-svc/src/services/mfa-webauthn.ts:31`; `services/identity-svc/src/services/mfa-webauthn.ts:55`
- `DEFAULT_URL`: `services/assessment-svc/src/services/responsible-ai-client.ts:16`; `services/assessment-svc/src/services/responsible-ai-client.ts:19`
- `DEV_ASSESSMENT_SVC_URL`: `services/tutor-svc/src/lib/outbox-drain.ts:48`; `services/tutor-svc/src/lib/outbox-drain.ts:76`
- `DEV_INTEGRATION_SVC_URL`: `services/tutor-svc/src/lib/outbox-drain.ts:47`; `services/tutor-svc/src/lib/outbox-drain.ts:69`
- `DEV_LEARNING_SVC_URL`: `services/tutor-svc/src/lib/outbox-drain.ts:50`; `services/tutor-svc/src/lib/outbox-drain.ts:62`
- `DISTRICT_HOST`: `infra/cloudflare/apply.sh:47`
- `E2E_APEX_URL`: `.github/workflows/deploy-staging.yml:853`; `.github/workflows/deploy-staging.yml:944`
- `E2E_APEX_WWW_URL`: `.github/workflows/deploy-staging.yml:854`; `.github/workflows/deploy-staging.yml:945`
- `E2E_BASE_URL`: `.github/workflows/deploy-staging.yml:1105`; `.github/workflows/deploy-staging.yml:1122`; `.github/workflows/deploy-staging.yml:726`; `.github/workflows/deploy-staging.yml:730`; `.github/workflows/deploy-staging.yml:737`; `.github/workflows/deploy-staging.yml:812`; `.github/workflows/deploy-staging.yml:851`; `.github/workflows/deploy-staging.yml:910`
- `E2E_NATS_MONITOR_URL`: `.github/workflows/ci.yml:3030`
- `E2E_PUBLIC_ENQUIRY_DATABASE_URL`: `.github/workflows/ci.yml:3389`; `.github/workflows/e2e.yml:1055`
- `E2E_PUBLIC_ENQUIRY_REDIS_URL`: `.github/workflows/ci.yml:3391`; `.github/workflows/e2e.yml:1057`
- `EAS_UPDATES_URL`: `packages/mobile-store-contract/src/index.ts:35`
- `EMAIL_APP_BASE_URL`: `services/comms-svc/.env.example:28`; `services/comms-svc/src/lib/email-layout.ts:18`; `services/comms-svc/src/lib/unsubscribe.ts:92`
- `EMAIL_ASSET_BASE_URL`: `services/comms-svc/src/lib/email-layout.ts:11`; `services/comms-svc/src/lib/email-layout.ts:17`
- `EMAIL_WEBHOOK_URL`: `apps/web/src/server/services/iep/notify.ts:11`; `apps/web/src/server/services/iep/notify.ts:172`; `apps/web/src/server/services/iep/notify.ts:173`
- `ENDPOINT_URL`: `.github/workflows/agent-certification.yml:589`; `.github/workflows/agent-certification.yml:603`
- `ENGAGEMENT_SVC_URL`: `apps/web/.env.example:19`; `apps/web/src/lib/services/registry.ts:29`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:3631`; `infra/k8s/web/base/svc-urls-configmap.yaml:33`; `services/ai-svc/src/ai_svc/speech_buddy/tools_impl.py:114`; `services/learning-svc/src/services/mastery-signal-emitter.ts:27`; `services/learning-svc/src/services/mastery-signal-emitter.ts:386`; `services/learning-svc/src/services/mastery-signal-emitter.ts:479`; `services/recommendation-svc/src/server.ts:229`; `services/reports-svc/.env.example:19`; `services/reports-svc/src/registry/data-source.ts:93`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:57`; `services/status-page-svc/src/routes/status.ts:76`
- `EVALUATION_DATA_ORIGINS`: `packages/aivo-intelligence-contracts/src/model-plane.ts:106`; `packages/aivo-intelligence-contracts/src/model-plane.ts:107`; `packages/aivo-intelligence-contracts/src/schema.ts:527`; `packages/aivo-intelligence-contracts/src/schema.ts:54`; `packages/aivo-intelligence-contracts/src/schema.ts:621`; `services/model-serving-svc/src/model_serving_svc/contracts.py:319`; `services/model-serving-svc/src/model_serving_svc/contracts.py:73`; `services/model-serving-svc/src/model_serving_svc/scorecard_authority.py:731`; `services/model-serving-svc/src/model_serving_svc/scorecard_authority.py:791`; `services/model-serving-svc/src/model_serving_svc/scorecard_authority.py:799`; `services/model-serving-svc/src/model_serving_svc/scorecard_authority.py:84`
- `EXPO_PUBLIC_API_URL`: `.env.example:250`; `.env.production.example:138`; `.env.staging.example:106`; `.github/workflows/mobile-build.yml:187`; `.github/workflows/mobile-e2e.yml:1128`; `.github/workflows/mobile-e2e.yml:1232`; `.github/workflows/mobile-e2e.yml:1335`; `.github/workflows/mobile-e2e.yml:3227`; `.github/workflows/mobile-release.yml:437`; `.github/workflows/mobile.yml:34`; `.github/workflows/mobile.yml:499`; `.github/workflows/mobile.yml:555`; `apps/mobile/.env.example:10`; `apps/mobile/.env.example:15`; `apps/mobile/.env.example:16`; `apps/mobile/.env.example:17`; `apps/mobile/.maestro/README.md:5`; `apps/mobile/DEPLOYMENT.md:119`; `apps/mobile/README.md:92`; `apps/mobile/WIRING_PLAN.md:104`; `apps/mobile/WIRING_PLAN.md:13`; `apps/mobile/WIRING_PLAN.md:20`; `apps/mobile/eas.json:13`; `apps/mobile/eas.json:27`; `apps/mobile/eas.json:40`; `apps/mobile/eas.json:53`; `apps/mobile/src/buildInfo.ts:29`; `apps/mobile/src/lib/offline.ts:177`; `apps/web/src/lib/api/locale.ts:73`; `apps/web/src/lib/api/wire/base.ts:13`; `apps/web/src/lib/api/wire/base.ts:39`; `apps/web/src/lib/api/wire/base.ts:46`; `apps/web/src/lib/api/wire/base.ts:5`; `docs/devops/environment-credential-matrix.json:203`; `docs/devops/environment-credential-matrix.json:3655`
- `EXPO_PUBLIC_STAGING_API_URL`: `.github/workflows/mobile-e2e.yml:1013`; `.github/workflows/mobile-e2e.yml:1128`; `.github/workflows/mobile-e2e.yml:1204`; `.github/workflows/mobile-e2e.yml:1232`; `.github/workflows/mobile-e2e.yml:1249`; `.github/workflows/mobile-e2e.yml:1335`; `.github/workflows/mobile-e2e.yml:1885`; `.github/workflows/mobile-e2e.yml:1981`; `.github/workflows/mobile-e2e.yml:2084`; `.github/workflows/mobile-e2e.yml:2208`; `.github/workflows/mobile-e2e.yml:2230`; `.github/workflows/mobile-e2e.yml:2842`; `.github/workflows/mobile-e2e.yml:2907`; `.github/workflows/mobile-e2e.yml:2951`; `.github/workflows/mobile-e2e.yml:2966`; `.github/workflows/mobile-e2e.yml:3227`; `.github/workflows/mobile-e2e.yml:3802`; `.github/workflows/mobile-e2e.yml:3892`; `.github/workflows/mobile-e2e.yml:3991`; `.github/workflows/mobile-e2e.yml:4052`; `.github/workflows/mobile-e2e.yml:4074`; `.github/workflows/mobile-e2e.yml:4751`; `.github/workflows/mobile-e2e.yml:4811`; `.github/workflows/mobile-e2e.yml:4849`; `.github/workflows/mobile-e2e.yml:4864`; `.github/workflows/mobile-e2e.yml:806`; `.github/workflows/mobile-e2e.yml:82`; `.github/workflows/mobile-e2e.yml:841`; `.github/workflows/mobile-e2e.yml:975`
- `EXPO_PUBLIC_WEB_ORIGIN`: `apps/mobile/src/clerkErrors.ts:23`; `apps/mobile/src/clerkErrors.ts:28`; `apps/mobile/src/screens/TeacherSyllabus.tsx:741`; `apps/mobile/src/screens/TeacherWeekly.tsx:28`; `apps/mobile/src/screens/WebHandoff.tsx:13`
- `FAMILY_SVC_URL`: `.github/workflows/agent-certification.yml:460`; `apps/mobile/WIRING_PLAN.md:105`; `apps/platform-admin/.env.example:49`; `apps/platform-admin/src/app/api/support-view/[svc]/[...path]/route.ts:13`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:11`; `apps/platform-admin/src/lib/serve-mode/parse.ts:86`; `apps/web/.env.example:12`; `apps/web/src/lib/api/index.ts:481`; `apps/web/src/lib/services/registry.ts:14`; `apps/web/src/server/services/brain/approvalSync.ts:21`; `apps/web/src/server/services/brain/clone.ts:146`; `apps/web/src/server/services/compliance/consent.ts:669`; `apps/web/src/server/services/safety/authority.ts:177`; `apps/web/src/server/services/safety/authority.ts:32`; `apps/web/src/server/services/safety/authority.ts:35`; `docs/devops/environment-credential-matrix.json:3630`; `infra/k8s/web/base/svc-urls-configmap.yaml:34`; `infra/k8s/web/platform-admin/base/web-platform-admin.yaml:43`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:51`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:35`; `services/ai-svc/src/ai_svc/services/capture_upload_policy.py:38`; `services/reports-svc/src/role-exports/family-source.ts:35`; `services/reports-svc/src/role-exports/family-source.ts:54`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:56`; `services/status-page-svc/src/routes/status.ts:70`; `services/tutor-svc/src/lib/familyConsent.ts:34`; `services/tutor-svc/src/lib/familyConsent.ts:63`; `services/tutor-svc/src/lib/familyConsent.ts:68`
- `GITHUB_SERVER_URL`: `.github/workflows/model-intake-gpu-qualification.yml:575`; `.github/workflows/model-runtime-balancer-supply-chain.yml:328`; `.github/workflows/model-runtime-proxy-supply-chain.yml:348`; `.github/workflows/model-serving-image-supply-chain.yml:482`
- `GOOGLE_CLASSROOM_API_ORIGIN`: `services/integration-svc/src/instructional/lms-write.ts:143`; `services/integration-svc/src/instructional/lms-write.ts:24`; `services/integration-svc/src/instructional/lms-write.ts:25`
- `GRAPHQL_URL`: `infra/runpod/aivo_runpod/serverless_control.py:190`; `infra/runpod/aivo_runpod/serverless_control.py:272`; `infra/runpod/aivo_runpod/serverless_control.py:40`
- `GROUNDING_ORIGINS`: `packages/aivo-intelligence-contracts/src/grounding.ts:42`; `packages/aivo-intelligence-contracts/src/grounding.ts:43`; `packages/aivo-intelligence-contracts/src/schema.ts:1793`; `packages/aivo-intelligence-contracts/src/schema.ts:2090`
- `HEALTH_URL`: `infra/k8s/ops-alerts-external-monitor.yaml:148`; `infra/k8s/ops-alerts-external-monitor.yaml:67`; `infra/k8s/ops-alerts-external-monitor.yaml:95`
- `HELP_BASE_URL`: `.github/workflows/help-center-e2e.yml:101`; `.github/workflows/help-center-e2e.yml:46`; `apps/help-center/e2e/playwright.config.ts:17`; `apps/help-center/e2e/playwright.config.ts:33`
- `HELP_CANONICAL_HOST`: `apps/help-center/.env.example:13`; `apps/help-center/src/middleware.ts:59`; `apps/help-center/src/middleware.ts:7`; `infra/k8s/overlays/hetzner/help-center.yaml:42`
- `HELP_CENTER_URL`: `apps/web/next.config.mjs:13`; `apps/web/next.config.mjs:68`; `apps/web/next.config.mjs:70`
- `HELP_URL`: `services/comms-svc/src/lib/email-layout.ts:21`; `services/comms-svc/src/lib/email-layout.ts:241`; `services/comms-svc/src/lib/templates.ts:282`; `services/comms-svc/src/lib/templates.ts:333`; `services/comms-svc/src/lib/templates.ts:385`; `services/comms-svc/src/lib/templates.ts:4`; `services/comms-svc/src/lib/templates.ts:401`; `services/comms-svc/src/lib/templates.ts:578`; `services/comms-svc/src/lib/templates.ts:611`; `services/comms-svc/src/lib/templates.ts:618`
- `HOMEWORK_EVENTS_NATS_URL`: `services/homework-svc/src/lib/homework-events.ts:20`; `services/homework-svc/src/routes/homework-sessions.ts:597`
- `HOMEWORK_SVC_URL`: `apps/web/src/lib/services/registry.ts:35`; `docs/devops/environment-credential-matrix.json:3625`; `infra/k8s/web/base/svc-urls-configmap.yaml:35`
- `HTTPS_URL`: `packages/curriculum-source-contract/src/schema.ts:118`; `packages/curriculum-source-contract/src/schema.ts:131`; `packages/curriculum-source-contract/src/schema.ts:153`; `packages/curriculum-source-contract/src/schema.ts:169`; `packages/curriculum-source-contract/src/schema.ts:224`; `packages/curriculum-source-contract/src/schema.ts:225`
- `HUMAN_DELEGATION_ISSUER`: `apps/platform-admin/src/lib/auth/mint.ts:156`; `apps/platform-admin/src/lib/auth/mint.ts:231`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:489`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:499`; `services/model-serving-svc/src/model_serving_svc/human_delegation.py:538`; `services/model-serving-svc/src/model_serving_svc/human_delegation.py:542`; `services/model-serving-svc/src/model_serving_svc/human_delegation.py:545`; `services/model-serving-svc/src/model_serving_svc/human_delegation.py:88`; `services/model-serving-svc/src/model_serving_svc/workload_identity.py:129`; `services/model-serving-svc/src/model_serving_svc/workload_identity.py:1811`; `services/model-serving-svc/src/model_serving_svc/workload_identity.py:362`
- `I18N_SVC_URL`: `apps/web/.env.example:26`; `apps/web/src/lib/services/registry.ts:36`; `docs/devops/environment-credential-matrix.json:3632`; `infra/k8s/web/base/svc-urls-configmap.yaml:36`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:60`; `services/status-page-svc/src/routes/status.ts:94`
- `IDENTITY_PUBLIC_URL`: `services/identity-svc/src/routes/oidc-provider.ts:54`; `services/identity-svc/src/routes/oidc-rp.ts:55`; `services/identity-svc/src/routes/org-sso.ts:336`; `services/identity-svc/src/routes/sso.ts:59`
- `IDENTITY_SVC_URL`: `.github/workflows/e2e.yml:267`; `apps/mobile/WIRING_PLAN.md:105`; `apps/platform-admin/.env.example:37`; `apps/platform-admin/src/app/api/auth/mfa/resend/route.ts:19`; `apps/platform-admin/src/app/api/auth/sso/callback/route.ts:78`; `apps/platform-admin/src/app/api/auth/step-up/route.ts:98`; `apps/platform-admin/src/lib/auth/identity.ts:70`; `apps/platform-admin/src/lib/auth/sso.ts:35`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:12`; `apps/platform-admin/src/lib/serve-mode/parse.ts:86`; `apps/web/.env.example:11`; `apps/web/scripts/backfill-learner-pins.ts:145`; `apps/web/scripts/backfill-learner-pins.ts:22`; `apps/web/src/app/(auth)/context/page.tsx:30`; `apps/web/src/app/accept-invite/page.tsx:64`; `apps/web/src/app/api/auth/clerk/accept-invite/route.ts:26`; `apps/web/src/app/api/auth/clerk/exchange/route.ts:21`; `apps/web/src/app/api/auth/clerk/review/route.ts:32`; `apps/web/src/app/api/auth/clerk/review/route.ts:34`; `apps/web/src/app/api/auth/clerk/session/route.ts:143`; `apps/web/src/app/api/auth/clerk/session/route.ts:144`; `apps/web/src/app/api/auth/clerk/session/route.ts:28`; `apps/web/src/app/api/auth/forgot-password/route.ts:12`; `apps/web/src/app/api/auth/forgot-password/route.ts:15`; `apps/web/src/app/api/auth/impersonate/route.ts:12`; `apps/web/src/app/api/auth/impersonate/route.ts:52`; `apps/web/src/app/api/auth/login/route.ts:32`; `apps/web/src/app/api/auth/login/route.ts:35`; `apps/web/src/app/api/auth/login/route.ts:4`; `apps/web/src/app/api/auth/register/route.ts:16`; `apps/web/src/app/api/auth/register/route.ts:19`; `apps/web/src/app/api/auth/reset-password/route.ts:12`; `apps/web/src/app/api/auth/reset-password/route.ts:15`; `apps/web/src/app/api/auth/switch-workspace/route.ts:14`; `apps/web/src/app/api/auth/switch-workspace/route.ts:56`; `apps/web/src/app/api/auth/token/route.ts:18`; `apps/web/src/app/api/auth/token/route.ts:21`; `apps/web/src/app/api/auth/token/route.ts:9`; `apps/web/src/app/api/auth/verify-email/route.ts:12`; `apps/web/src/app/api/auth/verify-email/route.ts:15`; `apps/web/src/app/api/parent/learners/route.ts:159`; `apps/web/src/app/parent/home/page.tsx:19`; `apps/web/src/lib/auth/actions.ts:136`; `apps/web/src/lib/auth/actions.ts:169`; `apps/web/src/lib/auth/actions.ts:280`; `apps/web/src/lib/auth/actions.ts:366`; `apps/web/src/lib/auth/actions.ts:432`; `apps/web/src/lib/auth/actions.ts:481`; `apps/web/src/lib/auth/actions.ts:547`; `apps/web/src/lib/auth/actions.ts:714`; `apps/web/src/lib/auth/actions.ts:771`; `apps/web/src/lib/auth/demo-login.ts:5`; `apps/web/src/lib/auth/learner-pin-remote.ts:106`; `apps/web/src/lib/auth/learner-pin-remote.ts:33`; `apps/web/src/lib/auth/learner-pin-remote.ts:7`; `apps/web/src/lib/auth/learner-pin-remote.ts:8`; `apps/web/src/lib/auth/readiness.ts:15`; `apps/web/src/lib/auth/readiness.ts:92`; `apps/web/src/lib/auth/readiness.ts:94`; `apps/web/src/lib/auth/session.ts:314`; `apps/web/src/lib/services/registry.ts:13`; `apps/web/src/server/services/language/user-language-repository.ts:11`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:284`; `docs/devops/environment-credential-matrix.json:286`; `docs/devops/environment-credential-matrix.json:316`; `docs/devops/environment-credential-matrix.json:3616`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:60`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:62`; `infra/k8s/base/enterprise/integration-svc.yaml:55`; `infra/k8s/base/enterprise/integration-svc.yaml:57`; `infra/k8s/web/base/svc-urls-configmap.yaml:37`; `infra/k8s/web/base/web-learner.yaml:111`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:48`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:36`; `infra/prometheus/clerk-auth-alerts.yaml:363`; `packages/security/src/support-read.ts:54`; `services/admin-svc/src/lib/sales/fulfillment.ts:277`; `services/admin-svc/src/lib/sales/fulfillment.ts:279`; `services/admin-svc/src/lib/step-up-internal.ts:24`; `services/admin-svc/src/lib/step-up-internal.ts:27`; `services/admin-svc/src/routes/evidence.ts:63`; `services/admin-svc/src/routes/platform.ts:78`; `services/ai-svc/.env.example:35`; `services/ai-svc/src/ai_svc/auth.py:29`; `services/ai-svc/src/ai_svc/auth.py:69`; `services/billing-svc/.env.example:57`; `services/billing-svc/src/boot-env.ts:64`; `services/billing-svc/src/jobs/utilization.ts:33`; `services/billing-svc/src/lib/step-up-internal.ts:23`; `services/billing-svc/src/lib/step-up-internal.ts:26`; `services/billing-svc/src/routes/admin-subscriptions.ts:48`; `services/billing-svc/src/routes/seats.ts:140`; `services/brain-svc/src/brain_svc/auth.py:17`; `services/brain-svc/src/brain_svc/auth.py:42`; `services/data-governance-svc/src/lib/step-up-internal.ts:21`; `services/data-governance-svc/src/orchestrator/subscribers.ts:59`; `services/family-svc/src/lib/iep-cutover.ts:31`; `services/family-svc/src/lib/iep-cutover.ts:46`; `services/family-svc/src/services/continuity/preview.ts:168`; `services/family-svc/src/services/continuity/preview.ts:200`; `services/family-svc/src/services/continuity/preview.ts:207`; `services/family-svc/src/services/continuity/transport.ts:113`; `services/family-svc/src/services/continuity/transport.ts:13`; `services/family-svc/src/services/continuity/transport.ts:56`; `services/iep-svc/src/lib/step-up.ts:43`; `services/integration-svc/.env.example:44`; `services/integration-svc/src/boot-env.ts:27`; `services/integration-svc/src/lib/step-up-internal.ts:18`; `services/integration-svc/src/lti/jit.ts:190`; `services/integration-svc/src/lti/jit.ts:200`; `services/integration-svc/src/server.ts:51`; `services/integration-svc/src/services/sis-import-job.ts:152`; `services/integration-svc/src/services/sis-import-job.ts:161`; `services/integration-svc/src/services/sis-import-job.ts:87`; `services/mastery-svc/src/mastery_svc/auth.py:27`; `services/mastery-svc/src/mastery_svc/auth.py:52`; `services/model-serving-svc/src/model_serving_svc/config_validator.py:74`; `services/model-serving-svc/src/model_serving_svc/human_delegation.py:108`; `services/reports-svc/.env.example:20`; `services/reports-svc/src/registry/data-source.ts:94`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:52`; `services/status-page-svc/src/routes/status.ts:34`
- `IDENTITY_URL`: `services/admin-svc/src/routes/evidence.ts:63`; `services/admin-svc/src/routes/evidence.ts:74`; `services/admin-svc/src/routes/platform.ts:121`; `services/admin-svc/src/routes/platform.ts:1965`; `services/admin-svc/src/routes/platform.ts:78`; `services/billing-svc/src/jobs/utilization.ts:33`; `services/billing-svc/src/jobs/utilization.ts:42`; `services/billing-svc/src/jobs/utilization.ts:45`; `services/billing-svc/src/routes/admin-subscriptions.ts:105`; `services/billing-svc/src/routes/admin-subscriptions.ts:48`; `services/billing-svc/src/routes/seats.ts:140`; `services/billing-svc/src/routes/seats.ts:158`
- `IEP_SVC_URL`: `apps/web/src/app/api/iep-canonical/[...path]/route.ts:4`; `apps/web/src/lib/services/registry.ts:56`; `services/assessment-svc/src/services/outbox-delivery.ts:141`; `services/integration-svc/src/boot-env.ts:36`; `services/integration-svc/src/connectors/edfi_sedm/source-client.ts:61`; `services/integration-svc/src/routes/edfi-sedm.ts:81`; `services/integration-svc/src/routes/edfi-sedm.ts:83`; `services/learning-svc/src/services/mastery-signal-emitter.ts:399`
- `INTEGRATION_OAUTH_CALLBACK_URL`: `.github/workflows/secret-preflight.yml:332`; `docs/devops/environment-credential-matrix.json:3421`; `infra/helm/aivo-service/values-production.yaml:224`; `infra/helm/aivo-service/values-staging.yaml:214`; `services/integration-svc/src/lib/oauth-transactions.ts:23`
- `INTEGRATION_OAUTH_COMPLETE_URL`: `.github/workflows/secret-preflight.yml:333`; `docs/devops/environment-credential-matrix.json:3421`; `infra/helm/aivo-service/values-production.yaml:225`; `infra/helm/aivo-service/values-staging.yaml:215`; `services/integration-svc/src/routes/connectors.ts:907`
- `INTEGRATION_OAUTH_REDIRECT_URIS`: `.github/workflows/secret-preflight.yml:334`; `docs/devops/environment-credential-matrix.json:3421`; `infra/helm/aivo-service/values-production.yaml:226`; `infra/helm/aivo-service/values-staging.yaml:216`; `services/integration-svc/src/lib/oauth-transactions.ts:35`
- `INTEGRATION_PUBLIC_URL`: `services/integration-svc/src/routes/lti-dynamic-registration.ts:93`
- `INTEGRATION_SVC_URL`: `apps/platform-admin/src/lib/platform-api/service-registry.ts:40`; `apps/web/.env.example:20`; `apps/web/src/lib/services/registry.ts:30`; `apps/web/src/server/services/integrations/remote.ts:10`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:3628`; `infra/k8s/web/base/svc-urls-configmap.yaml:38`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:49`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:37`; `packages/scheduling/src/index.ts:516`; `services/assessment-svc/src/index.ts:242`; `services/assessment-svc/src/index.ts:245`; `services/assessment-svc/src/services/outbox-delivery.ts:118`; `services/assessment-svc/src/services/outbox-delivery.ts:26`; `services/data-governance-svc/src/orchestrator/subscribers.ts:90`; `services/family-svc/src/lib/planning-assistant/tools-parent.ts:341`; `services/family-svc/src/lib/planning-assistant/tools-parent.ts:44`; `services/family-svc/src/lib/planning-assistant/tools-teacher.ts:36`; `services/family-svc/src/lib/planning-assistant/tools-teacher.ts:444`; `services/family-svc/src/routes/syllabus-link.ts:178`; `services/homework-svc/src/lib/outbox-drain.ts:15`; `services/homework-svc/src/lib/outbox-drain.ts:43`; `services/learning-svc/src/services/instructional-target.ts:167`; `services/learning-svc/src/services/instructional-target.ts:92`; `services/learning-svc/src/services/mastery-signal-emitter.ts:51`; `services/reports-svc/.env.example:21`; `services/reports-svc/src/registry/data-source.ts:95`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:63`; `services/status-page-svc/src/routes/status.ts:100`; `services/tutor-svc/src/lib/curriculum-context.ts:20`; `services/tutor-svc/src/lib/curriculum-context.ts:280`; `services/tutor-svc/src/lib/outbox-drain.ts:17`; `services/tutor-svc/src/lib/outbox-drain.ts:67`
- `JAMF_URL`: `apps/web/src/server/services/devices/mdm.ts:101`; `apps/web/src/server/services/devices/mdm.ts:80`; `apps/web/src/server/services/devices/mdm.ts:84`; `apps/web/src/server/services/devices/service.ts:231`
- `JWT_ISSUER`: `services/ai-svc/src/ai_svc/auth.py:103`; `services/ai-svc/src/ai_svc/auth.py:30`; `services/curriculum-svc/src/curriculum_svc/jwt_verifier.py:18`; `services/curriculum-svc/src/curriculum_svc/jwt_verifier.py:77`
- `KUBERNETES_SERVICE_HOST`: `infra/backup/verify-restore.sh:424`; `infra/backup/verify-restore.sh:425`
- `LEARNING_SVC_URL`: `.github/workflows/agent-certification.yml:459`; `apps/mobile/WIRING_PLAN.md:106`; `apps/platform-admin/.env.example:48`; `apps/platform-admin/messages/ar.json:2729`; `apps/platform-admin/messages/ar.json:2797`; `apps/platform-admin/messages/ar.json:2849`; `apps/platform-admin/messages/de.json:2729`; `apps/platform-admin/messages/de.json:2797`; `apps/platform-admin/messages/de.json:2849`; `apps/platform-admin/messages/en.json:2729`; `apps/platform-admin/messages/en.json:2797`; `apps/platform-admin/messages/en.json:2849`; `apps/platform-admin/messages/es.json:2729`; `apps/platform-admin/messages/es.json:2797`; `apps/platform-admin/messages/es.json:2849`; `apps/platform-admin/messages/fr.json:2729`; `apps/platform-admin/messages/fr.json:2797`; `apps/platform-admin/messages/fr.json:2849`; `apps/platform-admin/messages/hi.json:2729`; `apps/platform-admin/messages/hi.json:2797`; `apps/platform-admin/messages/hi.json:2849`; `apps/platform-admin/messages/ja.json:2729`; `apps/platform-admin/messages/ja.json:2797`; `apps/platform-admin/messages/ja.json:2849`; `apps/platform-admin/messages/ko.json:2729`; `apps/platform-admin/messages/ko.json:2797`; `apps/platform-admin/messages/ko.json:2849`; `apps/platform-admin/messages/pt.json:2729`; `apps/platform-admin/messages/pt.json:2797`; `apps/platform-admin/messages/pt.json:2849`; `apps/platform-admin/messages/zh.json:2729`; `apps/platform-admin/messages/zh.json:2797`; `apps/platform-admin/messages/zh.json:2849`; `apps/platform-admin/src/app/api/support-view/[svc]/[...path]/route.ts:14`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:22`; `apps/platform-admin/src/lib/serve-mode/parse.ts:86`; `apps/web/.env.example:17`; `apps/web/src/lib/api/adaptive-learning.ts:10`; `apps/web/src/lib/services/registry.ts:19`; `docs/devops/environment-credential-matrix.json:3622`; `infra/k8s/web/base/svc-urls-configmap.yaml:11`; `infra/k8s/web/base/svc-urls-configmap.yaml:39`; `infra/k8s/web/platform-admin/base/web-platform-admin.yaml:42`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:50`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:38`; `services/admin-svc/src/routes/domain-items.ts:32`; `services/admin-svc/src/routes/domain-items.ts:34`; `services/brain-svc/src/brain_svc/routes/brain.py:54`; `services/brain-svc/src/brain_svc/routes/brain.py:827`; `services/brain-svc/src/brain_svc/services/clone_pipeline.py:16`; `services/brain-svc/src/brain_svc/services/clone_pipeline.py:784`; `services/data-governance-svc/src/orchestrator/subscribers.ts:96`; `services/engagement-svc/src/routes/levels.ts:159`; `services/engagement-svc/src/routes/levels.ts:165`; `services/engagement-svc/src/routes/levels.ts:24`; `services/engagement-svc/src/routes/levels.ts:25`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:54`; `services/status-page-svc/src/routes/status.ts:58`; `services/tutor-svc/src/lib/outbox-drain.ts:60`; `services/tutor-svc/src/routes/surfaceSubmit.ts:100`; `services/tutor-svc/src/routes/surfaceSubmit.ts:82`
- `LOGIN_URL`: `services/identity-svc/src/routes/staff.ts:171`; `services/identity-svc/src/routes/staff.ts:43`
- `LOGO_URL`: `services/comms-svc/src/lib/email-layout.ts:19`; `services/comms-svc/src/lib/email-layout.ts:90`
- `LORA_SERVING_URL`: `infra/lora/.env.example:22`; `infra/lora/README.md:33`; `infra/lora/README.md:60`; `infra/lora/serving/README.md:6`
- `LORA_TRAINER_URL`: `apps/web/messages/ar.json:25110`; `apps/web/messages/de.json:25110`; `apps/web/messages/en.json:28038`; `apps/web/messages/es.json:25110`; `apps/web/messages/fr.json:25110`; `apps/web/messages/hi.json:25110`; `apps/web/messages/ja.json:25110`; `apps/web/messages/ko.json:25110`; `apps/web/messages/pt.json:25110`; `apps/web/messages/zh.json:25110`; `apps/web/src/app/api/brain/personalization/[learnerId]/lora-train/route.ts:11`; `apps/web/src/server/services/brain/personalization.ts:294`; `apps/web/src/server/services/brain/personalization.ts:322`; `apps/web/src/server/services/brain/personalization.ts:326`; `apps/web/src/server/services/brain/personalization.ts:392`; `apps/web/src/server/services/brain/personalization.ts:439`; `infra/lora/.env.example:20`; `infra/lora/README.md:59`
- `LTI_LAUNCH_URL`: `services/integration-svc/src/routes/lti.ts:117`; `services/integration-svc/src/routes/lti.ts:121`
- `LTI_TOOL_ISSUER`: `services/integration-svc/.env.example:20`; `services/integration-svc/src/lti/keys.ts:128`
- `LTI_TOOL_TARGET_ORIGINS`: `services/integration-svc/.env.example:22`; `services/integration-svc/src/routes/lti.ts:456`; `services/integration-svc/src/routes/lti.ts:469`
- `LTI_WEB_SESSION_EXCHANGE_URL`: `services/integration-svc/.env.example:23`; `services/integration-svc/src/routes/lti.ts:2070`
- `MAIN_SITE_URL`: `apps/help-center/src/components/Footer.tsx:21`; `apps/help-center/src/components/Footer.tsx:22`; `apps/help-center/src/components/Footer.tsx:23`; `apps/help-center/src/components/Footer.tsx:24`; `apps/help-center/src/components/Footer.tsx:25`; `apps/help-center/src/components/Footer.tsx:28`; `apps/help-center/src/components/Footer.tsx:29`; `apps/help-center/src/components/Footer.tsx:30`; `apps/help-center/src/components/Footer.tsx:31`; `apps/help-center/src/components/Footer.tsx:33`; `apps/help-center/src/components/Footer.tsx:34`; `apps/help-center/src/components/Footer.tsx:35`; `apps/help-center/src/components/Footer.tsx:6`; `apps/help-center/src/components/Footer.tsx:60`; `apps/help-center/src/components/Header.tsx:19`; `apps/help-center/src/components/Header.tsx:20`; `apps/help-center/src/components/Header.tsx:21`; `apps/help-center/src/components/Header.tsx:22`; `apps/help-center/src/components/Header.tsx:24`; `apps/help-center/src/components/Header.tsx:29`; `apps/help-center/src/components/Header.tsx:6`; `apps/help-center/src/lib/links.ts:1`; `apps/help-center/src/lib/links.ts:19`; `apps/help-center/src/lib/site.ts:14`; `apps/help-center/src/lib/site.ts:15`; `apps/shop/src/app/page.tsx:5`; `apps/shop/src/app/page.tsx:6`; `apps/shop/src/components/shell.tsx:11`; `apps/shop/src/components/shell.tsx:33`; `apps/shop/src/components/shell.tsx:38`; `apps/shop/src/components/shell.tsx:41`; `apps/shop/src/components/shell.tsx:42`; `apps/shop/src/components/shell.tsx:7`; `apps/shop/src/components/shell.tsx:77`; `apps/shop/src/components/shell.tsx:79`; `apps/shop/src/lib/site.ts:3`
- `MASCOT_URL`: `services/comms-svc/src/lib/email-layout.ts:20`; `services/comms-svc/src/lib/email-layout.ts:98`
- `MASTERY_SVC_URL`: `docs/devops/environment-credential-matrix.json:3623`; `infra/k8s/web/base/svc-urls-configmap.yaml:40`; `services/brain-svc/src/brain_svc/services/clone_pipeline.py:551`; `services/brain-svc/src/brain_svc/services/clone_pipeline.py:595`; `services/learning-svc/src/lib/boot-env.ts:145`; `services/learning-svc/src/lib/scratch-pad-mastery.ts:12`; `services/learning-svc/src/lib/scratch-pad-mastery.ts:31`; `services/learning-svc/src/services/corrections/jobs.ts:37`; `services/learning-svc/src/services/corrections/jobs.ts:86`; `services/learning-svc/src/services/mastery-model-client.ts:16`; `services/learning-svc/src/services/mastery-model-client.ts:48`; `services/learning-svc/src/services/mastery-signal-emitter.ts:22`; `services/learning-svc/src/services/mastery-signal-emitter.ts:475`
- `MATH_RECOGNIZER_SVC_URL`: `infra/k8s/web/base/svc-urls-configmap.yaml:41`; `services/tutor-svc/src/agent/tools.ts:95`; `services/tutor-svc/src/routes/homework.ts:157`; `services/tutor-svc/src/routes/homework.ts:198`
- `MATH_RECOGNIZER_URL`: `services/learning-svc/src/lib/boot-env.ts:147`; `services/learning-svc/src/services/scratch-pad-recognizer.ts:26`
- `MODEL_SCORECARD_DATA_ORIGINS`: `packages/db/src/schema/main-brain.ts:379`; `packages/db/src/schema/main-brain.ts:380`
- `MODEL_SERVING_SVC_URL`: `apps/platform-admin/messages/ar.json:7151`; `apps/platform-admin/messages/de.json:7151`; `apps/platform-admin/messages/en.json:7151`; `apps/platform-admin/messages/es.json:7151`; `apps/platform-admin/messages/fr.json:7151`; `apps/platform-admin/messages/hi.json:7151`; `apps/platform-admin/messages/ja.json:7151`; `apps/platform-admin/messages/ko.json:7151`; `apps/platform-admin/messages/pt.json:7151`; `apps/platform-admin/messages/zh.json:7151`; `apps/platform-admin/src/lib/platform-api/operator-status.ts:37`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:26`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:12`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:12`; `infra/k8s/web/base/svc-urls-configmap.yaml:47`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:56`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:39`
- `NAMESPACE_HOST`: `apps/platform-admin/src/lib/serve-mode/parse.ts:57`; `apps/platform-admin/src/lib/serve-mode/parse.ts:95`
- `NATS_URL`: `.env.example:33`; `.env.production.example:27`; `.env.staging.example:30`; `.github/workflows/agent-certification.yml:441`; `.github/workflows/agent-certification.yml:453`; `.github/workflows/ci.yml:3029`; `.github/workflows/ci.yml:3107`; `.github/workflows/ci.yml:3285`; `.github/workflows/e2e-realinfra.yml:34`; `.github/workflows/e2e-realinfra.yml:81`; `.github/workflows/secret-preflight.yml:104`; `.github/workflows/secret-preflight.yml:243`; `apps/web/src/app/api/ready/route.ts:48`; `apps/web/src/instrumentation.ts:4`; `apps/web/src/server/bootstrap.ts:67`; `apps/web/src/server/bootstrap.ts:69`; `apps/web/src/server/db/client.ts:156`; `apps/web/src/server/events/PORT-NOTES.md:147`; `apps/web/src/server/events/PORT-NOTES.md:19`; `apps/web/src/server/events/PORT-NOTES.md:20`; `apps/web/src/server/events/PORT-NOTES.md:26`; `apps/web/src/server/events/PORT-NOTES.md:34`; `apps/web/src/server/events/eager-boot.ts:19`; `apps/web/src/server/events/transport.ts:10`; `apps/web/src/server/events/transport.ts:164`; `apps/web/src/server/events/transport.ts:4`; `apps/web/src/server/events/transport.ts:483`; `apps/web/src/server/events/transport.ts:572`; `apps/web/src/server/events/transport.ts:586`; `apps/web/src/server/events/transport.ts:588`; `apps/web/src/server/events/transport.ts:665`; `apps/web/src/server/events/transport.ts:701`; `apps/web/src/server/events/transport.ts:743`; `apps/web/src/server/events/transport.ts:8`; `apps/web/src/server/events/transport.ts:801`; `apps/web/src/server/events/transport.ts:9`; `docs/devops/environment-credential-matrix.json:498`; `docs/devops/environment-credential-matrix.json:524`; `docs/devops/environment-credential-matrix.json:527`; `docs/devops/environment-credential-matrix.json:531`; `docs/devops/environment-credential-matrix.json:534`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:502`; `infra/helm/aivo-service/values-production.yaml:370`; `infra/helm/aivo-service/values-production.yaml:371`; `infra/helm/aivo-service/values-production.yaml:72`; `infra/helm/aivo-service/values-production.yaml:75`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:475`; `infra/helm/aivo-service/values-staging.yaml:318`; `infra/helm/aivo-service/values-staging.yaml:319`; `infra/helm/aivo-service/values-staging.yaml:57`; `infra/helm/aivo-service/values-staging.yaml:60`; `infra/k8s/base/nats/nats.yaml:20`; `infra/k8s/external-secrets/production/externalsecrets.yaml:80`; `infra/k8s/external-secrets/staging/externalsecrets.yaml:80`; `infra/terraform/README.md:18`; `infra/terraform/README.md:65`; `infra/terraform/envs/production/main.tf:118`; `infra/terraform/envs/staging/main.tf:117`; `infra/terraform/modules/nats/main.tf:10`; `infra/terraform/modules/nats/main.tf:11`; `infra/terraform/modules/nats/main.tf:9`; `infra/terraform/modules/nats/outputs.tf:9`; `infra/vault/README.md:27`; `services/ai-svc/.env.example:40`; `services/ai-svc/src/ai_svc/speech_buddy/events.py:348`; `services/assessment-svc/src/realtime/bus.ts:141`; `services/assessment-svc/src/realtime/bus.ts:153`; `services/comms-svc/.env.example:9`; `services/comms-svc/src/boot-env.ts:11`; `services/comms-svc/src/realtime/bus.ts:10`; `services/comms-svc/src/realtime/bus.ts:177`; `services/comms-svc/src/realtime/bus.ts:181`; `services/comms-svc/src/realtime/bus.ts:193`; `services/comms-svc/src/realtime/bus.ts:211`; `services/comms-svc/src/routes/inbox-stream.ts:5`; `services/engagement-svc/src/boot-env.ts:18`; `services/engagement-svc/src/routes/events.ts:109`; `services/engagement-svc/src/routes/events.ts:111`; `services/family-svc/src/boot-env.ts:9`; `services/family-svc/src/realtime/bus.ts:140`; `services/family-svc/src/realtime/bus.ts:152`; `services/family-svc/src/realtime/bus.ts:170`; `services/family-svc/src/realtime/bus.ts:6`; `services/iep-svc/src/boot-env.ts:19`; `services/iep-svc/src/boot-env.ts:8`; `services/iep-svc/src/realtime/bus.ts:135`; `services/iep-svc/src/realtime/bus.ts:147`; `services/learning-svc/scripts/provision-durable-events.ts:2`; `services/learning-svc/scripts/provision-durable-events.ts:20`; `services/learning-svc/scripts/provision-durable-events.ts:22`; `services/learning-svc/src/realtime/bus.ts:148`; `services/learning-svc/src/realtime/bus.ts:160`; `services/learning-svc/src/realtime/bus.ts:178`; `services/learning-svc/src/services/durable-events.ts:80`; `services/learning-svc/src/services/whole-learner-safety.ts:41`; `services/recommendation-svc/src/boot-env.ts:8`; `services/recommendation-svc/src/realtime/bus.ts:139`; `services/recommendation-svc/src/realtime/bus.ts:151`; `services/recommendation-svc/src/realtime/bus.ts:169`; `services/recommendation-svc/src/realtime/bus.ts:6`; `services/tutor-svc/src/realtime/bus.ts:136`; `services/tutor-svc/src/realtime/bus.ts:148`; `services/tutor-svc/src/realtime/bus.ts:166`; `services/tutor-svc/src/realtime/bus.ts:5`
- `NEXT_PUBLIC_API_URL`: `.env.example:243`; `.env.production.example:132`; `.env.staging.example:100`; `apps/web/src/lib/api/wire/base.ts:14`; `apps/web/src/lib/api/wire/base.ts:6`; `docs/devops/environment-credential-matrix.json:149`; `docs/devops/environment-credential-matrix.json:3647`
- `NEXT_PUBLIC_APP_HOST`: `apps/web/src/lib/marketing-links.ts:12`; `apps/web/src/lib/marketing-links.ts:7`; `apps/web/src/middleware.ts:141`
- `NEXT_PUBLIC_APP_SIGNIN_URL`: `apps/help-center/.env.example:19`; `apps/help-center/src/lib/site.ts:15`; `docs/devops/environment-credential-matrix.json:3650`; `infra/k8s/overlays/hetzner/help-center.yaml:46`
- `NEXT_PUBLIC_APP_STORE_URL`: `apps/web/src/lib/app-store-links.ts:51`
- `NEXT_PUBLIC_APP_URL`: `apps/web/src/app/api/billing/checkout/session/route.ts:100`; `apps/web/src/app/api/billing/portal/session/route.ts:26`; `apps/web/src/lib/security/request-gate.ts:14`; `apps/web/src/lib/security/request-gate.ts:77`; `apps/web/src/lib/security/request-gate.ts:90`; `apps/web/src/server/services/safety/notify.ts:53`
- `NEXT_PUBLIC_CLERK_ISSUER`: `apps/web/src/lib/auth/clerk-csp.ts:16`; `apps/web/src/lib/auth/clerk-csp.ts:61`
- `NEXT_PUBLIC_HELP_CENTER_URL`: `apps/web/next.config.mjs:13`
- `NEXT_PUBLIC_MAIN_SITE_URL`: `apps/help-center/.env.example:16`; `apps/help-center/src/lib/site.ts:14`; `apps/shop/src/lib/site.ts:3`; `docs/devops/environment-credential-matrix.json:3649`; `infra/k8s/overlays/hetzner/help-center.yaml:44`
- `NEXT_PUBLIC_PLATFORM_ADMIN_LOGIN_URL`: `apps/web/src/app/api/auth/clerk/session/route.ts:230`; `apps/web/src/app/platform-handoff/page.tsx:30`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:85`
- `NEXT_PUBLIC_PLAY_STORE_URL`: `apps/web/src/lib/app-store-links.ts:52`
- `NEXT_PUBLIC_SITE_URL`: `.env.example:244`; `.env.example:248`; `.env.production.example:133`; `.env.production.example:137`; `.env.staging.example:101`; `.env.staging.example:105`; `.github/workflows/help-center-e2e.yml:102`; `.github/workflows/help-center-e2e.yml:47`; `apps/help-center/.env.example:9`; `apps/help-center/src/lib/site.ts:7`; `apps/web/src/lib/seo.ts:9`; `docs/devops/environment-credential-matrix.json:176`; `docs/devops/environment-credential-matrix.json:3648`; `infra/k8s/overlays/hetzner/help-center.yaml:40`
- `NEXT_PUBLIC_STATUS_PAGE_URL`: `apps/web/src/app/(marketing)/families/recover/page.tsx:14`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:76`
- `NEXT_PUBLIC_STATUS_URL`: `apps/help-center/.env.example:22`; `apps/help-center/src/app/(site)/status/page.tsx:60`; `apps/help-center/src/lib/site.ts:16`; `docs/devops/environment-credential-matrix.json:3651`; `infra/k8s/overlays/hetzner/help-center.yaml:48`; `infra/k8s/overlays/hetzner/status-ingress.yaml:6`
- `NEXT_PUBLIC_WEB_SITE_URL`: `.env.example:245`; `.env.production.example:134`; `.env.staging.example:102`; `apps/web/src/lib/seo.ts:19`; `apps/web/src/lib/seo.ts:8`
- `OCR_SVC_URL`: `.env.example:234`; `apps/mobile/WIRING_PLAN.md:236`; `services/assessment-svc/src/lib/ocr-client.ts:37`; `services/assessment-svc/src/lib/ocr-client.ts:4`; `services/assessment-svc/src/lib/ocr-client.ts:8`
- `OIDC_ISSUER`: `.env.example:47`; `.env.production.example:34`; `.env.staging.example:36`; `docs/devops/environment-credential-matrix.json:1244`; `services/identity-svc/.env.example:25`; `services/identity-svc/src/routes/oidc-provider.ts:53`
- `OIDC_PROVIDER_CLIENTS`: `services/identity-svc/src/routes/oidc-provider.ts:21`; `services/identity-svc/src/routes/oidc-provider.ts:94`
- `OPENAI_API_BASE_URL`: `.env.production.example:62`; `docs/devops/environment-credential-matrix.json:1922`; `docs/devops/environment-credential-matrix.json:1925`; `docs/devops/environment-credential-matrix.json:1935`; `docs/devops/environment-credential-matrix.json:1959`; `docs/devops/environment-credential-matrix.json:1962`; `infra/helm/aivo-service/values-production.yaml:202`; `infra/helm/aivo-service/values-staging.yaml:192`; `services/ai-svc/.env.example:13`; `services/learning-svc/evals/cli.ts:18`; `services/learning-svc/evals/cli.ts:82`
- `OPS_ALERTS_SLACK_WEBHOOK_URL`: `services/alerts-proxy-svc/src/channels.ts:16`
- `OPSGENIE_URL`: `services/alerts-proxy-svc/src/forwarders.ts:148`; `services/alerts-proxy-svc/src/forwarders.ts:19`
- `PAGERDUTY_URL`: `services/alerts-proxy-svc/src/forwarders.ts:132`; `services/alerts-proxy-svc/src/forwarders.ts:18`
- `PG_ADMIN_URL`: `packages/db/README.md:65`
- `PLAN_URL`: `apps/web/src/lib/api/adaptive-plan.ts:166`; `apps/web/src/lib/api/adaptive-plan.ts:170`; `apps/web/src/lib/api/adaptive-plan.ts:174`; `apps/web/src/lib/api/adaptive-plan.ts:27`
- `PLATFORM_HOST`: `infra/cloudflare/apply.sh:47`
- `PLATFORM_LOGIN_GATE_BASE_URL`: `.github/workflows/deploy-production.yml:1367`
- `PLATFORM_LOGIN_URL`: `apps/web/src/app/platform-handoff/page.tsx:29`; `apps/web/src/app/platform-handoff/page.tsx:55`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:427`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:84`
- `PLATFORM_SESSION_ISSUER`: `apps/platform-admin/.env.example:32`; `apps/platform-admin/src/lib/env.ts:31`; `infra/k8s/web/platform-admin/base/web-platform-admin.yaml:57`
- `PLATFORM_SSO_AUTHORIZE_URL`: `apps/platform-admin/src/app/api/auth/sso/start/route.ts:39`; `apps/platform-admin/src/lib/auth/sso.ts:27`
- `PLATFORM_SSO_ISSUER`: `apps/platform-admin/src/app/api/auth/sso/callback/route.ts:76`; `apps/platform-admin/src/lib/auth/sso.ts:31`
- `PLATFORM_SSO_JWKS_URL`: `apps/platform-admin/src/app/api/auth/sso/callback/route.ts:75`; `apps/platform-admin/src/lib/auth/sso.ts:30`
- `PLATFORM_SSO_TOKEN_URL`: `apps/platform-admin/src/app/api/auth/sso/callback/route.ts:72`; `apps/platform-admin/src/lib/auth/sso.ts:28`
- `PLAY_STORE_LISTING_HOST`: `packages/mobile-store-contract/src/index.ts:104`; `packages/mobile-store-contract/src/index.ts:55`
- `PLAY_STORE_URL`: `.github/workflows/reusable-deploy.yml:368`; `.github/workflows/reusable-deploy.yml:371`; `.github/workflows/reusable-deploy.yml:404`; `.github/workflows/reusable-deploy.yml:408`; `.github/workflows/reusable-deploy.yml:412`
- `PREFERENCES_URL`: `services/comms-svc/src/lib/email-layout.ts:22`; `services/comms-svc/src/lib/templates.ts:283`; `services/comms-svc/src/lib/templates.ts:4`; `services/comms-svc/src/lib/templates.ts:456`; `services/comms-svc/src/lib/templates.ts:484`; `services/comms-svc/src/lib/templates.ts:512`; `services/comms-svc/src/lib/templates.ts:635`
- `PRIVACY_URL`: `apps/mobile/src/features/activation-v2/ActivationWelcome.tsx:16`; `apps/mobile/src/features/activation-v2/ActivationWelcome.tsx:36`
- `PROBE_ORIGIN`: `apps/platform-admin/src/lib/auth/safe-next.ts:21`; `apps/platform-admin/src/lib/auth/safe-next.ts:29`
- `PROBLEM_SESSION_SVC_URL`: `infra/k8s/web/base/svc-urls-configmap.yaml:48`; `services/assessment-svc/src/boot-env.ts:22`; `services/assessment-svc/src/routes/learner-baseline.ts:83`; `services/learning-svc/README.md:29`; `services/learning-svc/src/lib/boot-env.ts:148`; `services/learning-svc/src/routes/sessions.ts:215`; `services/learning-svc/src/routes/sessions.ts:2901`; `services/learning-svc/src/routes/sessions.ts:2930`; `services/learning-svc/src/routes/sessions.ts:368`; `services/problem-session-svc/src/services/problem-session-client.ts:13`; `services/tutor-svc/src/lib/problem-session-ledger.ts:39`
- `PRODUCTION_DATABASE_URL`: `.github/workflows/clerk-legacy-migration.yml:20`; `.github/workflows/clerk-legacy-migration.yml:84`; `.github/workflows/deploy-production.yml:771`; `.github/workflows/deploy-production.yml:790`; `.github/workflows/import-assessment-bank.yml:302`; `.github/workflows/import-assessment-bank.yml:338`; `.github/workflows/migrations.yml:377`; `.github/workflows/migrations.yml:395`; `.github/workflows/secret-preflight.yml:234`; `.github/workflows/secret-preflight.yml:76`; `docs/devops/environment-credential-matrix.json:341`
- `PURCHASE_ORIGINS`: `packages/billing-entitlements/src/status.ts:228`; `packages/billing-entitlements/src/status.ts:229`; `packages/billing-entitlements/src/status.ts:232`
- `RAI_URL`: `services/tutor-svc/src/lib/rai-gateway.ts:20`; `services/tutor-svc/src/lib/rai-gateway.ts:52`
- `RECOMMENDATION_SVC_URL`: `apps/web/src/components/parent/RecommendationApprovalsCard.tsx:19`; `apps/web/src/lib/api/recommendation-approvals.ts:8`; `apps/web/src/lib/services/registry.ts:37`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:3624`; `infra/k8s/web/base/svc-urls-configmap.yaml:49`; `packages/security/src/service-client.ts:10`; `services/brain-svc/src/brain_svc/routes/brain.py:55`; `services/brain-svc/src/brain_svc/routes/brain.py:56`; `services/brain-svc/src/brain_svc/services/outbox.py:89`; `services/family-svc/src/boot-env.ts:30`; `services/family-svc/src/routes/recommendations.ts:107`; `services/family-svc/src/routes/recommendations.ts:155`; `services/family-svc/src/routes/recommendations.ts:41`; `services/family-svc/src/routes/recommendations.ts:94`; `services/family-svc/src/services/continuity/preview.ts:173`; `services/family-svc/src/services/continuity/preview.ts:225`; `services/family-svc/src/services/continuity/transport.ts:143`; `services/family-svc/src/services/continuity/transport.ts:18`; `services/family-svc/src/services/continuity/transport.ts:58`; `services/learning-svc/src/lib/boot-env.ts:146`; `services/learning-svc/src/routes/adult-oversight.ts:90`; `services/learning-svc/src/services/co-learning/support.ts:26`; `services/learning-svc/src/services/co-learning/support.ts:30`; `services/learning-svc/src/services/mastery-signal-emitter.ts:21`; `services/learning-svc/src/services/mastery-signal-emitter.ts:473`; `services/problem-session-svc/src/boot-env.ts:15`; `services/problem-session-svc/src/services/recommendation-signal-emitter.ts:163`; `services/problem-session-svc/src/services/recommendation-signal-emitter.ts:203`; `services/problem-session-svc/src/services/recommendation-signal-emitter.ts:23`; `services/reports-svc/.env.example:23`; `services/reports-svc/src/registry/data-source.ts:97`; `services/tutor-svc/src/routes/agentSession.ts:462`; `services/tutor-svc/src/routes/agentSession.ts:508`
- `REDIS_URL`: `.env.example:32`; `.env.production.example:26`; `.env.staging.example:29`; `.github/workflows/ci.yml:3023`; `.github/workflows/ci.yml:3069`; `.github/workflows/ci.yml:3071`; `.github/workflows/e2e.yml:818`; `.github/workflows/e2e.yml:942`; `.github/workflows/help-center-e2e.yml:103`; `.github/workflows/help-center-e2e.yml:48`; `.github/workflows/secret-preflight.yml:102`; `.github/workflows/secret-preflight.yml:242`; `apps/help-center/src/lib/rate-limit.ts:113`; `apps/help-center/src/lib/rate-limit.ts:117`; `apps/help-center/src/lib/rate-limit.ts:118`; `apps/help-center/src/lib/rate-limit.ts:132`; `apps/help-center/src/lib/rate-limit.ts:136`; `apps/help-center/src/lib/rate-limit.ts:142`; `apps/help-center/src/lib/rate-limit.ts:3`; `apps/help-center/src/lib/rate-limit.ts:7`; `apps/shop/.env.example:16`; `apps/shop/docs/platform-requirements.md:16`; `apps/shop/scripts/check-platform-env.mjs:2`; `apps/shop/src/lib/checkout-rate-limit.ts:12`; `apps/shop/src/lib/checkout-rate-limit.ts:9`; `apps/shop/src/lib/platform-contract.mjs:46`; `apps/web/src/app/safety/notice/[reviewId]/page.tsx:43`; `apps/web/src/server/core/PORT-NOTES.md:24`; `apps/web/src/server/core/PORT-NOTES.md:27`; `apps/web/src/server/core/PORT-NOTES.md:38`; `apps/web/src/server/core/PORT-NOTES.md:4`; `apps/web/src/server/core/PORT-NOTES.md:43`; `apps/web/src/server/core/PORT-NOTES.md:5`; `apps/web/src/server/core/PORT-NOTES.md:9`; `apps/web/src/server/core/cache.ts:3`; `apps/web/src/server/core/cache.ts:6`; `apps/web/src/server/core/cache.ts:8`; `apps/web/src/server/core/cache.ts:91`; `apps/web/src/server/core/cache.ts:98`; `apps/web/src/server/core/ratelimit.ts:177`; `apps/web/src/server/core/ratelimit.ts:197`; `apps/web/src/server/core/ratelimit.ts:201`; `apps/web/src/server/core/ratelimit.ts:202`; `apps/web/src/server/core/ratelimit.ts:216`; `apps/web/src/server/core/ratelimit.ts:220`; `apps/web/src/server/core/ratelimit.ts:226`; `apps/web/src/server/core/ratelimit.ts:4`; `apps/web/src/server/core/ratelimit.ts:8`; `apps/web/src/server/services/safety/notice-budget.ts:20`; `apps/web/src/server/services/safety/notice-budget.ts:96`; `docs/devops/environment-credential-matrix.json:457`; `docs/devops/environment-credential-matrix.json:483`; `docs/devops/environment-credential-matrix.json:486`; `docs/devops/environment-credential-matrix.json:490`; `docs/devops/environment-credential-matrix.json:493`; `infra/helm/aivo-service/values-production-model-serving-svc.yaml:501`; `infra/helm/aivo-service/values-production.yaml:368`; `infra/helm/aivo-service/values-production.yaml:369`; `infra/helm/aivo-service/values-staging-model-serving-svc.yaml:474`; `infra/helm/aivo-service/values-staging.yaml:316`; `infra/helm/aivo-service/values-staging.yaml:317`; `infra/hetzner/redis-recovery/README.md:30`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:31`; `infra/k8s/external-secrets/production/externalsecrets.yaml:65`; `infra/k8s/external-secrets/staging/externalsecrets.yaml:65`; `infra/k8s/web/base/web-shop.yaml:47`; `infra/terraform/README.md:65`; `infra/terraform/envs/production/main.tf:117`; `infra/terraform/envs/staging/main.tf:116`; `infra/terraform/modules/redis/main.tf:9`; `infra/terraform/modules/redis/outputs.tf:9`; `infra/vault/README.md:27`; `services/identity-svc/src/index.ts:349`; `services/identity-svc/src/index.ts:352`; `services/identity-svc/src/index.ts:356`; `services/identity-svc/src/index.ts:357`; `services/integration-svc/.env.example:8`; `services/integration-svc/src/boot-env.ts:21`; `services/integration-svc/src/index.ts:39`; `services/integration-svc/src/index.ts:44`; `services/integration-svc/src/index.ts:49`; `services/integration-svc/src/index.ts:52`; `services/integration-svc/src/queue/bullmq-adapter.ts:10`; `services/integration-svc/src/queue/bullmq-adapter.ts:57`; `services/integration-svc/src/queue/bullmq-adapter.ts:62`; `services/integration-svc/src/server.ts:37`; `services/reports-svc/src/runners/engine.ts:6`; `services/reports-svc/src/runners/queue.ts:27`; `services/reports-svc/src/runners/queue.ts:34`; `services/reports-svc/src/runners/queue.ts:44`; `services/reports-svc/src/runners/queue.ts:5`
- `REPORTS_SVC_URL`: `apps/web/src/lib/services/registry.ts:40`; `infra/k8s/web/base/svc-urls-configmap.yaml:50`
- `RESEARCH_SVC_URL`: `apps/web/.env.example:27`; `apps/web/src/lib/services/registry.ts:38`; `docs/devops/environment-credential-matrix.json:3633`; `infra/k8s/web/base/svc-urls-configmap.yaml:51`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:67`; `services/status-page-svc/src/routes/status.ts:118`
- `RESPONSIBLE_AI_SVC_URL`: `.github/workflows/agent-certification.yml:158`; `.github/workflows/agent-certification.yml:292`; `.github/workflows/agent-certification.yml:295`; `.github/workflows/agent-certification.yml:411`; `.github/workflows/agent-certification.yml:456`; `docs/devops/environment-credential-matrix.json:3626`; `infra/k8s/web/base/svc-urls-configmap.yaml:52`; `services/ai-svc/.env.example:39`; `services/ai-svc/src/ai_svc/services/responsible_ai_client.py:26`; `services/assessment-svc/src/boot-env.ts:23`; `services/assessment-svc/src/services/responsible-ai-client.ts:19`; `services/learning-svc/README.md:28`; `services/learning-svc/src/lib/boot-env.ts:149`; `services/learning-svc/src/routes/sessions.ts:288`; `services/learning-svc/src/routes/sessions.ts:311`; `services/responsible-ai-svc/src/lib/rai-gateway.ts:66`; `services/tutor-svc/src/lib/rai-gateway.ts:20`; `services/tutor-svc/src/routes/chat.ts:171`; `services/tutor-svc/src/routes/chat.ts:193`; `services/tutor-svc/src/routes/homework.ts:246`; `services/tutor-svc/src/routes/homework.ts:273`
- `REVIEW_URL`: `apps/web/src/lib/api/adaptive-plan.ts:180`; `apps/web/src/lib/api/adaptive-plan.ts:188`; `apps/web/src/lib/api/adaptive-plan.ts:28`
- `RUNBOOK_BASE_URL`: `services/admin-svc/src/routes/compliance.ts:66`
- `SAFETY_DELIVERY_LOOKUP_URL`: `apps/web/src/server/services/safety/delivery.ts:275`; `apps/web/src/server/services/safety/delivery.ts:278`
- `SAFETY_DELIVERY_WEBHOOK_URL`: `apps/web/src/server/services/safety/delivery.ts:238`
- `SCHOOLOGY_AUTH_URL`: `services/integration-svc/src/boot-env.ts:70`; `services/integration-svc/src/routes/connectors.ts:325`
- `SCHOOLOGY_TOKEN_URL`: `services/integration-svc/src/boot-env.ts:71`; `services/integration-svc/src/routes/connectors.ts:326`
- `SCIENCE_SOLVER_SVC_URL`: `infra/k8s/web/base/svc-urls-configmap.yaml:53`; `services/tutor-svc/src/agent/tools.ts:96`; `services/tutor-svc/src/routes/homework.ts:158`; `services/tutor-svc/src/routes/homework.ts:233`
- `SEED_DATABASE_URL`: `services/family-svc/src/routes/test-helpers.ts:10`; `services/family-svc/src/routes/test-helpers.ts:187`
- `SHOP_APP_URL`: `apps/shop/.env.example:4`; `apps/shop/scripts/check-platform-env.mjs:2`; `apps/shop/src/lib/platform-contract.mjs:45`; `infra/k8s/web/base/web-shop.yaml:37`; `infra/k8s/web/overlays/staging/kustomization.yaml:61`
- `SHOP_DATABASE_URL`: `apps/shop/.env.example:7`; `apps/shop/README.md:55`; `apps/shop/docs/platform-requirements.md:18`; `apps/shop/scripts/check-platform-env.mjs:2`; `apps/shop/scripts/check-platform-env.mjs:4`; `apps/shop/scripts/seed-catalog.mjs:3`; `apps/shop/scripts/seed-catalog.mjs:4`; `apps/shop/src/lib/commerce.ts:9`; `apps/shop/src/lib/platform-contract.mjs:44`
- `SHOP_ORIGIN`: `apps/shop/.env.example:5`; `apps/shop/src/lib/platform-contract.mjs:45`
- `SHOP_URL`: `apps/web/src/components/marketing/home/ShopBandSection.tsx:22`; `apps/web/src/components/marketing/home/ShopBandSection.tsx:6`; `apps/web/src/components/marketing/nav/nav-model.ts:44`; `apps/web/src/components/marketing/nav/nav-model.ts:94`
- `SIGNIN_URL`: `apps/help-center/src/app/(site)/requests/[requestId]/page.tsx:11`; `apps/help-center/src/app/(site)/requests/[requestId]/page.tsx:30`; `apps/help-center/src/app/admin/layout.tsx:40`; `apps/help-center/src/app/admin/layout.tsx:9`; `apps/help-center/src/components/Header.tsx:37`; `apps/help-center/src/components/Header.tsx:39`; `apps/help-center/src/components/Header.tsx:6`; `apps/help-center/src/lib/links.ts:1`; `apps/help-center/src/lib/links.ts:20`; `apps/help-center/src/lib/site.ts:15`
- `SITE_URL`: `apps/help-center/src/app/layout.tsx:17`; `apps/help-center/src/app/layout.tsx:9`; `apps/help-center/src/app/robots.ts:15`; `apps/help-center/src/app/robots.ts:16`; `apps/help-center/src/app/robots.ts:2`; `apps/help-center/src/app/sitemap.ts:10`; `apps/help-center/src/app/sitemap.ts:11`; `apps/help-center/src/app/sitemap.ts:2`; `apps/help-center/src/app/sitemap.ts:29`; `apps/help-center/src/app/sitemap.ts:37`; `apps/help-center/src/app/sitemap.ts:45`; `apps/help-center/src/lib/seo.ts:104`; `apps/help-center/src/lib/seo.ts:105`; `apps/help-center/src/lib/seo.ts:15`; `apps/help-center/src/lib/seo.ts:16`; `apps/help-center/src/lib/seo.ts:17`; `apps/help-center/src/lib/seo.ts:25`; `apps/help-center/src/lib/seo.ts:3`; `apps/help-center/src/lib/seo.ts:36`; `apps/help-center/src/lib/seo.ts:39`; `apps/help-center/src/lib/seo.ts:49`; `apps/help-center/src/lib/seo.ts:50`; `apps/help-center/src/lib/seo.ts:52`; `apps/help-center/src/lib/seo.ts:55`; `apps/help-center/src/lib/seo.ts:7`; `apps/help-center/src/lib/seo.ts:9`; `apps/help-center/src/lib/site.ts:20`; `apps/help-center/src/lib/site.ts:7`; `apps/web/src/app/(marketing)/about/page.tsx:10`; `apps/web/src/app/(marketing)/about/page.tsx:43`; `apps/web/src/app/(marketing)/about/page.tsx:46`; `apps/web/src/app/(marketing)/about/page.tsx:56`; `apps/web/src/app/(marketing)/about/page.tsx:57`; `apps/web/src/app/(marketing)/about/page.tsx:60`; `apps/web/src/app/(marketing)/about/page.tsx:61`; `apps/web/src/app/(marketing)/aivo-pad/page.tsx:126`; `apps/web/src/app/(marketing)/aivo-pad/page.tsx:127`; `apps/web/src/app/(marketing)/aivo-pad/page.tsx:130`; `apps/web/src/app/(marketing)/aivo-pad/page.tsx:131`; `apps/web/src/app/(marketing)/aivo-pad/page.tsx:84`; `apps/web/src/app/(marketing)/aivo-pad/page.tsx:9`; `apps/web/src/app/(marketing)/blog/[slug]/page.tsx:11`; `apps/web/src/app/(marketing)/blog/[slug]/page.tsx:57`; `apps/web/src/app/(marketing)/blog/[slug]/page.tsx:61`; `apps/web/src/app/(marketing)/blog/[slug]/page.tsx:62`; `apps/web/src/app/(marketing)/blog/[slug]/page.tsx:65`; `apps/web/src/app/(marketing)/blog/[slug]/page.tsx:66`; `apps/web/src/app/(marketing)/blog/page.tsx:47`; `apps/web/src/app/(marketing)/blog/page.tsx:48`; `apps/web/src/app/(marketing)/blog/page.tsx:51`; `apps/web/src/app/(marketing)/blog/page.tsx:52`; `apps/web/src/app/(marketing)/blog/page.tsx:9`; `apps/web/src/app/(marketing)/careers/page.tsx:10`; `apps/web/src/app/(marketing)/careers/page.tsx:44`; `apps/web/src/app/(marketing)/careers/page.tsx:45`; `apps/web/src/app/(marketing)/careers/page.tsx:48`; `apps/web/src/app/(marketing)/careers/page.tsx:49`; `apps/web/src/app/(marketing)/contact/page.tsx:10`; `apps/web/src/app/(marketing)/contact/page.tsx:40`; `apps/web/src/app/(marketing)/contact/page.tsx:43`; `apps/web/src/app/(marketing)/contact/page.tsx:51`; `apps/web/src/app/(marketing)/contact/page.tsx:52`; `apps/web/src/app/(marketing)/contact/page.tsx:55`; `apps/web/src/app/(marketing)/contact/page.tsx:56`; `apps/web/src/app/(marketing)/families/welcome-back/page.tsx:7`; `apps/web/src/app/(marketing)/how-it-works/page.tsx:14`; `apps/web/src/app/(marketing)/how-it-works/page.tsx:74`; `apps/web/src/app/(marketing)/how-it-works/page.tsx:75`; `apps/web/src/app/(marketing)/how-it-works/page.tsx:78`; `apps/web/src/app/(marketing)/how-it-works/page.tsx:79`; `apps/web/src/app/(marketing)/page.tsx:33`; `apps/web/src/app/(marketing)/page.tsx:51`; `apps/web/src/app/(marketing)/page.tsx:52`; `apps/web/src/app/(marketing)/page.tsx:55`; `apps/web/src/app/(marketing)/page.tsx:56`; `apps/web/src/app/(marketing)/page.tsx:6`; `apps/web/src/app/(marketing)/pricing/page.tsx:109`; `apps/web/src/app/(marketing)/pricing/page.tsx:110`; `apps/web/src/app/(marketing)/pricing/page.tsx:113`; `apps/web/src/app/(marketing)/pricing/page.tsx:114`; `apps/web/src/app/(marketing)/pricing/page.tsx:13`; `apps/web/src/app/(marketing)/tutors/[slug]/page.tsx:16`; `apps/web/src/app/(marketing)/tutors/[slug]/page.tsx:65`; `apps/web/src/app/(marketing)/tutors/[slug]/page.tsx:66`; `apps/web/src/app/(marketing)/tutors/[slug]/page.tsx:69`; `apps/web/src/app/(marketing)/tutors/[slug]/page.tsx:70`; `apps/web/src/app/(marketing)/tutors/page.tsx:14`; `apps/web/src/app/(marketing)/tutors/page.tsx:57`; `apps/web/src/app/(marketing)/tutors/page.tsx:58`; `apps/web/src/app/(marketing)/tutors/page.tsx:61`; `apps/web/src/app/(marketing)/tutors/page.tsx:62`; `apps/web/src/app/layout.tsx:85`; `apps/web/src/app/layout.tsx:9`; `apps/web/src/app/robots.ts:19`; `apps/web/src/app/robots.ts:2`; `apps/web/src/app/robots.ts:20`; `apps/web/src/app/sitemap.ts:10`; `apps/web/src/app/sitemap.ts:2`; `apps/web/src/app/sitemap.ts:50`; `apps/web/src/app/sitemap.ts:57`; `apps/web/src/app/sitemap.ts:9`; `apps/web/src/components/marketing/AudiencePage.tsx:11`; `apps/web/src/components/marketing/AudiencePage.tsx:44`; `apps/web/src/components/marketing/AudiencePage.tsx:68`; `apps/web/src/components/marketing/AudiencePage.tsx:69`; `apps/web/src/components/marketing/AudiencePage.tsx:72`; `apps/web/src/components/marketing/AudiencePage.tsx:73`; `apps/web/src/components/marketing/JsonLd.tsx:10`; `apps/web/src/components/marketing/JsonLd.tsx:2`; `apps/web/src/components/marketing/PlatformPage.tsx:12`; `apps/web/src/components/marketing/PlatformPage.tsx:38`; `apps/web/src/components/marketing/PlatformPage.tsx:62`; `apps/web/src/components/marketing/PlatformPage.tsx:63`; `apps/web/src/components/marketing/PlatformPage.tsx:66`; `apps/web/src/components/marketing/PlatformPage.tsx:67`; `apps/web/src/components/marketing/gtm/GtmSubPage.tsx:170`; `apps/web/src/components/marketing/gtm/GtmSubPage.tsx:231`; `apps/web/src/components/marketing/gtm/GtmSubPage.tsx:232`; `apps/web/src/components/marketing/gtm/GtmSubPage.tsx:235`; `apps/web/src/components/marketing/gtm/GtmSubPage.tsx:236`; `apps/web/src/components/marketing/gtm/GtmSubPage.tsx:9`; `apps/web/src/components/marketing/inner/InnerPage.tsx:10`; `apps/web/src/components/marketing/inner/InnerPage.tsx:163`; `apps/web/src/components/marketing/inner/InnerPage.tsx:164`; `apps/web/src/components/marketing/inner/InnerPage.tsx:167`; `apps/web/src/components/marketing/inner/InnerPage.tsx:168`; `apps/web/src/components/marketing/inner/PlatformFeaturePage.tsx:23`; `apps/web/src/components/marketing/inner/PlatformFeaturePage.tsx:71`; `apps/web/src/components/marketing/inner/PlatformFeaturePage.tsx:72`; `apps/web/src/components/marketing/inner/PlatformFeaturePage.tsx:75`; `apps/web/src/components/marketing/inner/PlatformFeaturePage.tsx:76`; `apps/web/src/lib/seo.ts:106`; `apps/web/src/lib/seo.ts:182`; `apps/web/src/lib/seo.ts:19`; `apps/web/src/lib/seo.ts:195`; `apps/web/src/lib/seo.ts:24`; `apps/web/src/lib/seo.ts:310`; `apps/web/src/lib/seo.ts:321`; `apps/web/src/lib/seo.ts:35`; `apps/web/src/lib/seo.ts:36`; `apps/web/src/lib/seo.ts:37`; `apps/web/src/lib/seo.ts:4`; `apps/web/src/lib/seo.ts:50`; `apps/web/src/lib/seo.ts:61`; `apps/web/src/lib/seo.ts:64`; `apps/web/src/lib/seo.ts:75`; `apps/web/src/lib/seo.ts:76`; `apps/web/src/lib/seo.ts:78`; `apps/web/src/lib/seo.ts:94`; `apps/web/src/server/services/marketing/pad-waitlist.ts:53`
- `SLACK_WEBHOOK_URL`: `docs/devops/environment-credential-matrix.json:3131`; `docs/devops/environment-credential-matrix.json:3144`
- `SMOKE_TARGET_URL`: `services/alerts-proxy-svc/scripts/smoke-test.ts:13`; `services/alerts-proxy-svc/scripts/smoke-test.ts:33`; `services/alerts-proxy-svc/scripts/smoke-test.ts:35`
- `SPEECH_EVAL_SVC_URL`: `apps/web/src/app/api/learner/stage/speech-attempts/route.ts:55`; `apps/web/src/server/services/compliance/consent.ts:797`; `apps/web/src/server/services/learner-stage-config.ts:120`; `apps/web/src/server/services/learner-stage-config.ts:74`; `apps/web/src/server/services/special-needs/PORT-NOTES.md:31`; `apps/web/src/server/services/special-needs/service.ts:80`; `infra/k8s/web/base/svc-urls-configmap.yaml:54`; `services/assessment-svc/src/services/baseline-access-modes.ts:347`; `services/data-governance-svc/src/orchestrator/subscribers.ts:129`; `services/data-governance-svc/src/orchestrator/subscribers.ts:319`; `services/data-governance-svc/src/orchestrator/subscribers.ts:325`; `services/learning-svc/src/services/speech-response.ts:82`; `services/learning-svc/src/services/speech-response.ts:90`; `services/tutor-svc/src/agent/tools.ts:97`
- `STAGING_APEX_URL`: `.github/workflows/deploy-staging.yml:853`; `.github/workflows/deploy-staging.yml:944`
- `STAGING_APEX_WWW_URL`: `.github/workflows/deploy-staging.yml:854`; `.github/workflows/deploy-staging.yml:945`
- `STAGING_BASE_URL`: `.github/workflows/deploy-staging.yml:1105`; `.github/workflows/deploy-staging.yml:638`; `.github/workflows/deploy-staging.yml:726`; `.github/workflows/deploy-staging.yml:737`; `.github/workflows/deploy-staging.yml:788`; `.github/workflows/deploy-staging.yml:812`; `.github/workflows/deploy-staging.yml:851`; `.github/workflows/deploy-staging.yml:910`; `.github/workflows/ops-drill-capacity-cost.yml:117`; `.github/workflows/seed-clerk-vault.yml:96`
- `STAGING_DATABASE_URL`: `.env.staging.example:26`; `.github/workflows/clerk-legacy-migration.yml:20`; `.github/workflows/clerk-legacy-migration.yml:84`; `.github/workflows/deploy-staging.yml:402`; `.github/workflows/deploy-staging.yml:428`; `.github/workflows/import-assessment-bank.yml:302`; `.github/workflows/import-assessment-bank.yml:338`; `.github/workflows/migrations.yml:302`; `.github/workflows/provision-staging-e2e-fixtures.yml:258`; `.github/workflows/provision-staging-e2e-fixtures.yml:26`; `.github/workflows/provision-staging-e2e-fixtures.yml:260`; `.github/workflows/provision-staging-e2e-fixtures.yml:266`; `.github/workflows/provision-staging-e2e-fixtures.yml:292`; `.github/workflows/secret-preflight.yml:232`; `.github/workflows/secret-preflight.yml:72`; `docs/devops/environment-credential-matrix.json:341`
- `STAGING_DB_HOST`: `infra/backup/verify-restore.sh:553`
- `STAGING_DB_URL`: `infra/backup/verify-restore.sh:553`
- `STATUS_PAGE_SVC_URL`: `apps/help-center/.env.example:28`; `apps/help-center/src/app/(site)/status/page.tsx:27`; `apps/help-center/src/lib/status.ts:158`; `apps/help-center/src/lib/status.ts:8`; `apps/platform-admin/.env.example:53`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:35`; `apps/web/.env.example:28`; `apps/web/src/lib/services/registry.ts:39`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:3634`; `infra/k8s/overlays/hetzner/help-center.yaml:52`; `infra/k8s/web/base/svc-urls-configmap.yaml:55`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:52`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:40`; `services/alerts-proxy-svc/src/boot-env.ts:14`; `services/alerts-proxy-svc/src/routes.ts:233`; `services/reports-svc/.env.example:24`; `services/reports-svc/src/registry/data-source.ts:98`; `services/status-page-svc/src/routes/status.ts:112`
- `STATUS_PAGE_URL`: `apps/web/src/app/(marketing)/families/recover/page.tsx:13`; `apps/web/src/app/(marketing)/families/recover/page.tsx:43`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:462`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:75`
- `STATUS_PUBLIC_URL`: `.env.example:189`; `.env.production.example:90`; `.env.staging.example:84`; `services/status-page-svc/src/boot-env.ts:19`; `services/status-page-svc/src/statuspage/notifier.ts:46`
- `STATUS_URL`: `apps/help-center/src/app/(site)/page.tsx:138`; `apps/help-center/src/app/(site)/page.tsx:18`; `apps/help-center/src/app/(site)/page.tsx:80`; `apps/help-center/src/app/(site)/page.tsx:82`; `apps/help-center/src/components/Footer.tsx:17`; `apps/help-center/src/components/Footer.tsx:6`; `apps/help-center/src/lib/site.ts:16`
- `STORE_LISTINGS_PAGE_URL`: `.github/workflows/reusable-smoke.yml:193`
- `STRIPE_CUSTOMER_PORTAL_RETURN_URL`: `infra/helm/aivo-service/values-production.yaml:323`; `services/billing-svc/.env.example:30`; `services/billing-svc/src/lib/return-urls.ts:18`; `services/billing-svc/src/lib/return-urls.ts:62`; `services/billing-svc/src/lib/stripe.ts:113`
- `SUBJECT_BRAIN_SVC_URL`: `infra/k8s/web/base/svc-urls-configmap.yaml:56`; `services/learning-svc/README.md:27`; `services/learning-svc/src/lib/boot-env.ts:150`; `services/learning-svc/src/routes/sessions.ts:227`; `services/learning-svc/src/routes/sessions.ts:253`; `services/tutor-svc/src/routes/chat.ts:115`; `services/tutor-svc/src/routes/chat.ts:142`
- `SUPPORT_SVC_URL`: `apps/help-center/.env.example:39`; `apps/help-center/README.md:20`; `apps/help-center/src/lib/support.ts:208`; `infra/k8s/overlays/hetzner/help-center.yaml:57`
- `SWAGGER_SERVER_URL`: `services/admin-svc/src/index.ts:125`; `services/admin-svc/src/index.ts:126`; `services/assessment-svc/src/index.ts:123`; `services/assessment-svc/src/index.ts:124`; `services/billing-svc/src/index.ts:124`; `services/billing-svc/src/index.ts:125`; `services/comms-svc/src/index.ts:114`; `services/comms-svc/src/index.ts:115`; `services/engagement-svc/src/index.ts:41`; `services/engagement-svc/src/index.ts:42`; `services/family-svc/src/index.ts:101`; `services/family-svc/src/index.ts:102`; `services/i18n-svc/src/index.ts:29`; `services/i18n-svc/src/index.ts:30`; `services/identity-svc/src/index.ts:416`; `services/identity-svc/src/index.ts:417`; `services/iep-svc/src/index.ts:88`; `services/iep-svc/src/index.ts:89`; `services/learning-svc/src/index.ts:104`; `services/learning-svc/src/index.ts:105`; `services/research-svc/src/index.ts:30`; `services/research-svc/src/index.ts:31`; `services/speech-eval-svc/src/index.ts:47`; `services/speech-eval-svc/src/index.ts:48`; `services/status-page-svc/src/index.ts:47`; `services/status-page-svc/src/index.ts:48`; `services/tutor-svc/src/lib/api-docs.ts:100`; `services/tutor-svc/src/lib/api-docs.ts:101`
- `TENANT_SVC_URL`: `apps/web/src/lib/services/registry.ts:46`; `apps/web/src/lib/services/registry.ts:48`; `docs/devops/environment-credential-matrix.json:257`; `docs/devops/environment-credential-matrix.json:284`; `docs/devops/environment-credential-matrix.json:286`; `docs/devops/environment-credential-matrix.json:317`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:63`; `infra/k8s/base/enterprise/integration-svc-worker.yaml:65`; `infra/k8s/base/enterprise/integration-svc.yaml:58`; `infra/k8s/base/enterprise/integration-svc.yaml:60`; `infra/k8s/web/base/svc-urls-configmap.yaml:57`; `services/data-governance-svc/src/orchestrator/subscribers.ts:65`; `services/integration-svc/.env.example:45`; `services/integration-svc/src/boot-env.ts:28`; `services/integration-svc/src/lti/jit.ts:190`; `services/integration-svc/src/lti/jit.ts:201`; `services/integration-svc/src/passback/course-link-client.ts:39`; `services/integration-svc/src/passback/course-link-client.ts:9`; `services/integration-svc/src/server.ts:51`; `services/integration-svc/src/services/sis-import-job.ts:153`; `services/integration-svc/src/services/sis-import-job.ts:161`; `services/integration-svc/src/services/sis-import-job.ts:87`; `services/reports-svc/.env.example:17`; `services/reports-svc/src/registry/data-source.ts:91`
- `TOBII_WS_URL`: `packages/aac-bridge/src/adapters/TobiiAdapter.ts:18`; `packages/aac-bridge/src/adapters/TobiiAdapter.ts:54`
- `TOTP_ISSUER`: `.env.example:48`; `docs/devops/environment-credential-matrix.json:1340`; `services/identity-svc/.env.example:33`; `services/identity-svc/src/services/mfa-totp.ts:22`; `services/identity-svc/src/services/mfa-totp.ts:55`; `services/identity-svc/src/services/mfa-totp.ts:72`; `services/identity-svc/src/services/mfa-totp.ts:9`
- `TURNSTILE_ORIGIN`: `apps/web/src/lib/auth/clerk-csp.ts:106`; `apps/web/src/lib/auth/clerk-csp.ts:109`; `apps/web/src/lib/auth/clerk-csp.ts:30`
- `TUTOR_SVC_URL`: `.github/workflows/agent-certification.yml:154`; `.github/workflows/agent-certification.yml:486`; `apps/mobile/WIRING_PLAN.md:106`; `apps/platform-admin/src/lib/platform-api/service-registry.ts:31`; `apps/platform-admin/src/lib/platform-api/tutor-ops.ts:24`; `apps/web/.env.example:16`; `apps/web/src/lib/api/tutor-memories.ts:11`; `apps/web/src/lib/api/tutor-session-review.ts:14`; `apps/web/src/lib/services/registry.ts:18`; `apps/web/src/server/brain/agentGovernance.ts:26`; `apps/web/src/server/brain/agentGovernance.ts:83`; `apps/web/src/server/brain/agentGovernance.ts:85`; `apps/web/src/server/services/lesson-shell/agentic.ts:11`; `apps/web/src/server/services/lesson-shell/agentic.ts:39`; `apps/web/src/server/services/lesson-shell/agentic.ts:40`; `docs/devops/environment-credential-matrix.json:3629`; `infra/k8s/web/base/svc-urls-configmap.yaml:58`; `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:53`; `infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:41`; `services/learning-svc/src/routes/lesson-representations.ts:112`; `services/learning-svc/src/routes/lesson-representations.ts:89`; `services/learning-svc/src/services/agentic-discovery.ts:14`; `services/learning-svc/src/services/agentic-discovery.ts:44`; `services/learning-svc/src/services/agentic-discovery.ts:46`; `services/learning-svc/src/services/code-run-client.ts:44`; `services/learning-svc/src/services/code-run-client.ts:52`; `services/learning-svc/src/services/code-run-client.ts:9`; `services/learning-svc/src/services/k-progress.ts:89`; `services/learning-svc/src/services/k-progress.ts:93`; `services/learning-svc/src/services/teaching-personalization.ts:53`; `services/status-page-svc/src/routes/ops-alerts-outbox.ts:55`; `services/status-page-svc/src/routes/status.ts:64`
- `VARIANT_ORIGINS`: `packages/content-variants/src/server/validate.ts:31`; `packages/content-variants/src/server/validate.ts:64`; `packages/content-variants/src/types.ts:44`; `packages/content-variants/src/types.ts:45`
- `VLLM_URL`: `infra/runpod/serving/adapter.py:222`; `infra/runpod/serving/adapter.py:88`
- `WEB_ADMIN_LOGIN_URL`: `services/identity-svc/src/lib/platform-links.ts:13`; `services/identity-svc/src/routes/auth.ts:151`; `services/identity-svc/src/routes/auth.ts:156`
- `WEB_APP_URL`: `docs/devops/environment-credential-matrix.json:3635`; `infra/helm/aivo-service/values-production-identity-svc.yaml:25`; `infra/helm/aivo-service/values-staging-identity-svc.yaml:17`; `services/billing-svc/.env.example:52`; `services/billing-svc/.env.example:55`; `services/billing-svc/src/lib/expiryReminderService.ts:59`; `services/billing-svc/src/lib/return-urls.ts:16`; `services/billing-svc/src/lib/return-urls.ts:59`; `services/billing-svc/src/lib/trialEndingReminderService.ts:58`; `services/comms-svc/src/lib/unsubscribe.ts:92`; `services/comms-svc/src/routes/notifications.ts:1321`; `services/comms-svc/src/routes/notifications.ts:2377`; `services/comms-svc/src/routes/notifications.ts:2445`; `services/comms-svc/src/routes/notifications.ts:2509`; `services/comms-svc/src/routes/notifications.ts:2576`; `services/comms-svc/src/routes/notifications.ts:2646`; `services/identity-svc/src/boot-env.ts:17`; `services/identity-svc/src/boot-env.ts:37`; `services/identity-svc/src/lib/auth-abuse.ts:12`; `services/identity-svc/src/lib/auth-abuse.ts:13`; `services/identity-svc/src/lib/auth-abuse.ts:14`; `services/identity-svc/src/lib/auth-abuse.ts:7`; `services/identity-svc/src/lib/auth-abuse.ts:9`; `services/identity-svc/src/routes/auth.ts:431`; `services/identity-svc/src/routes/auth.ts:437`
- `WEB_BASE_URL`: `.github/workflows/deploy-production.yml:1071`; `docs/devops/environment-credential-matrix.json:3637`; `infra/k8s/base/identity-school-year-rollover.yaml:27`; `services/admin-svc/src/routes/staff-school-import.ts:335`; `services/admin-svc/src/routes/staff-school-import.ts:45`; `services/identity-svc/src/jobs/school-year-rollover.ts:96`; `services/identity-svc/src/lib/district-onboarding.ts:209`; `services/identity-svc/src/lib/district-onboarding.ts:419`; `services/identity-svc/src/lib/learner-release.ts:455`; `services/identity-svc/src/lib/school-year-rollover.ts:107`; `services/identity-svc/src/routes/admin.ts:1250`; `services/identity-svc/src/routes/district-admins.ts:372`; `services/identity-svc/src/routes/district-admins.ts:436`; `services/identity-svc/src/routes/district-invitations.ts:442`; `services/identity-svc/src/routes/district.ts:1346`; `services/identity-svc/src/routes/parents.ts:266`; `services/identity-svc/src/routes/parents.ts:495`; `services/identity-svc/src/routes/school.ts:176`; `services/identity-svc/src/routes/staff-v1.ts:193`; `services/identity-svc/src/routes/users.ts:982`
- `WEB_DATABASE_URL`: `services/admin-svc/src/lib/school-deployments/devices.ts:31`; `services/admin-svc/src/lib/school-deployments/devices.ts:7`; `services/admin-svc/src/lib/school-deployments/devices.ts:76`; `services/admin-svc/src/lib/school-deployments/devices.ts:87`; `services/admin-svc/src/lib/web-focus-projections.ts:121`; `services/admin-svc/src/lib/web-focus-projections.ts:125`; `services/admin-svc/src/lib/web-focus-projections.ts:21`; `services/admin-svc/src/lib/web-focus-projections.ts:22`; `services/admin-svc/src/lib/web-learner-evidence.ts:11`; `services/admin-svc/src/routes/focus-ops.ts:13`; `services/identity-svc/scripts/grade-backfill-report.ts:34`; `services/identity-svc/scripts/grade-backfill-report.ts:8`; `services/identity-svc/src/lib/grade-backfill.ts:13`; `services/identity-svc/src/lib/grade-backfill.ts:222`
- `WEB_DISTRICT_LOGIN_URL`: `services/identity-svc/src/routes/auth.ts:151`; `services/identity-svc/src/routes/auth.ts:156`; `services/identity-svc/src/routes/auth.ts:171`; `services/identity-svc/src/routes/sso.ts:423`
- `WEB_INTERNAL_URL`: `docs/devops/environment-credential-matrix.json:3636`; `services/admin-svc/src/routes/pad-waitlist.ts:122`
- `WEB_SVC_URL`: `services/brain-svc/src/brain_svc/routes/brain.py:61`; `services/brain-svc/src/brain_svc/routes/brain.py:802`
- `WEB_V2_INTERNAL_URL`: `services/admin-svc/src/lib/creator-weekly.ts:14`; `services/admin-svc/src/lib/creator-weekly.ts:58`
- `WEBAUTHN_ORIGINS`: `.env.example:50`; `.env.production.example:36`; `.env.staging.example:38`; `.github/workflows/secret-preflight.yml:312`; `docs/devops/environment-credential-matrix.json:1307`; `docs/devops/environment-credential-matrix.json:1336`; `infra/helm/aivo-service/values-production.yaml:98`; `infra/helm/aivo-service/values-staging.yaml:126`; `services/identity-svc/.env.example:31`; `services/identity-svc/src/index.ts:167`; `services/identity-svc/src/index.ts:169`; `services/identity-svc/src/services/mfa-webauthn.ts:42`; `services/identity-svc/src/services/mfa-webauthn.ts:52`
- `WORKER_ISSUER`: `services/model-serving-svc/src/model_serving_svc/worker_credentials.py:368`; `services/model-serving-svc/src/model_serving_svc/worker_credentials.py:448`; `services/model-serving-svc/src/model_serving_svc/worker_credentials.py:69`
- `WWW_HOST`: `apps/web/src/middleware.ts:124`; `apps/web/src/middleware.ts:153`

Discovery scope: tracked apps/services/infra/deploy configuration/env examples, excluding tests, migration fixtures and generated/vendor assets. HTTP/WS literals and first-party bare domains are scanned; computed authorities and relative handoffs require a manual trace. Query strings are omitted to avoid recording transient credentials. No claim of exhaustive runtime destinations or active deployment verification.

Next config review: no basePath or assetPrefix declarations in the four current app configs; literal redirects/rewrites are traced above and in host-ledger.csv. Shop has no sitemap.ts/robots.ts discovered; platform-admin robots disallows all and has no sitemap.ts. Mobile app.config.js preserves the app.json link configuration while toggling capture permissions. OIDC relying-party redirects come from OIDC_PROVIDER_CLIENTS (services/identity-svc/src/routes/oidc-provider.ts:94); per-tenant SAML ACS is /api/sso/saml/:slug/acs (services/identity-svc/src/routes/sso.ts:200), so the tenant/issuer database and deployed public URL are required to enumerate final origins.
