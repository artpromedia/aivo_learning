# Route and native screen inventory

Source HEAD (informational): de69a746ad1b50c7f4c2b9e6e62239665f0b700c

Baseline: 1915c731c11388bd4f6ccb2b15505769e3090196; web 484, native 142.
Current pages: 484; ledger rows (including retired): 484.
Native rows (including aliases/native-only/retired): 168.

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

Run `npm run design:inventory` and `npm run design:inventory:check` with Node 24. Static heuristics and rename policy are documented in the script header. Surviving baseline routes are checked on every run. No application code/config is executed. Middleware has no public route allowlist: see apps/web/src/middleware.ts (composition), public group layouts, and lib/admin-isolation.ts. Org-admin is authenticated, not internal; (staff) includes parents. Feature gates inspect ancestor layouts as well as pages, not imported components. Config parsing covers literal source/destination entries; computed entries require review. Contract-only native rows do not prove a reachable screen. Historical content similarity is deliberately not inferred. Staging origins follow infra/helm/aivo-service/values-staging.yaml; unknown shop origin left blank. Theme/fixture eligibility and runtime checks remain integrator work. HEAD is excluded from --check, all counts and other content are compared byte-for-byte.
