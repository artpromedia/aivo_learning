# GitHub source

repo: artpromedia/AIVO-LEARNING-ENTERPRISE-READY
branch: main

## Last sync
date: 2026-09-15T14:24:38Z
commit: f5f0ec0bfba2ea903fde3e5e00a40fd433883c89

### Updated in this project
- Fidelity pass: D01–D06 updated from shipped component source (TodayPlanCard/TodayScreen, TeamView, TeacherHomeV2, TherapistHomeV2, CaregiverHomeV2, RecommendationReview)
- Designs now mark observed vs proposed behavior per component gap (G2c–G5d)
- D00 matrix counts reconciled against HEAD (exact match)

## Screen map
| Project screen | Repo files |
|---|---|
| D00 Interface State Matrix.dc.html | apps/web/src/app/**/page.tsx, apps/platform-admin/src/app/**/page.tsx, apps/help-center/src/app/**/page.tsx, apps/mobile/src/screens/*.tsx |
| D01 Parent Account Journeys.dc.html | apps/web/src/app/onboarding/*, apps/web/src/app/parent/learners/[learnerId]/team/page.tsx, apps/web/src/app/parent/privacy/*, apps/web/src/app/parent/billing/*, apps/web/src/app/accept-invite/page.tsx, apps/web/src/app/invite/[token]/page.tsx |
| D02 Learner Today.dc.html | apps/web/src/components/learner/today/TodayGate.tsx, TodayScreen.tsx, TodayPlanCard.tsx, apps/web/src/components/learner/LearnerHomeV2.tsx, apps/web/src/app/learner/(app)/* |
| D03 Teacher Workspace.dc.html | apps/web/src/components/teacher/TeacherHomeV2.tsx, apps/mobile/src/screens/TeacherHome.tsx, services/family-svc/src/routes/teacher.ts, apps/web/src/app/teacher/* |
| D04 Therapist Workspace.dc.html | apps/web/src/components/therapist/TherapistHomeV2.tsx, apps/mobile/src/screens/TherapistHome.tsx, TherapistNotes.tsx, services/family-svc/src/routes/therapist.ts, apps/web/src/app/therapist/* |
| D05 Caregiver Messaging.dc.html | apps/web/src/components/caregiver/CaregiverHomeV2.tsx, apps/mobile/src/screens/CaregiverHome.tsx, apps/web/src/lib/api/useResult.ts, apps/web/src/app/caregiver/* |
| D06 IEP Review.dc.html | apps/web/src/components/iep-canonical/RecommendationReview.tsx, apps/web/src/app/(staff)/*, apps/web/src/app/family/[learnerId]/* |
| D07 Admin Operations.dc.html | apps/web/src/app/admin/district/*, apps/web/src/app/admin/school/*, apps/platform-admin/src/app/platform/* |
| D08 Focus Devices Trust.dc.html | apps/mobile/src/screens/FocusDeviceSetup.tsx, apps/web/src/app/parent/focus/page.tsx, apps/web/src/app/(marketing)/focus/page.tsx, apps/help-center/src/app/(site)/*, docs/release/focus-*.json |
