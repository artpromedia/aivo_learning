# Teacher app

Four labelled tabs: **Home, My class, IEPs, Messages**; seven more behind More.

| Surface | Screen | Reads / writes |
| --- | --- | --- |
| Home (needs attention) | `TeacherHome` | `getTeacherKpis`, `listStudentsForTeacher`, `listTeacherRoster` |
| Roster | `TeacherHome` (`students`) | same |
| IEP queue | `TeacherIep` → `IepLiving` / `IepCreate` / `IepImport` | `getLivingIep`, `editIepPlaafp`, `addIepGoal`, `addIepAccommodation`, `logIepGoalProgress`, `scheduleIepMeeting`, `captureIepSignature`, `amendIep`, `activateIep`, `exportIep`, `generatePwn`, `auditLog`, `createIepDraft`, `createIepIngestion`, `finalizeIepIngestion` |
| Assignments | `TeacherAssignments` | `listGradeAssignments`, `listGradeCategories`, `getAssignmentScores`, `getPointsGradebook` |
| Gradebook | `TeacherGradebook` | `getTeacherGradebook`, `getPointsGradebook` |
| Quizzes | `TeacherQuizzes` | `listQuizzes`, `getQuiz`, `getQuizResults` |
| Syllabus | `TeacherSyllabus` | `uploadSyllabus`, `listSyllabusUploads` |
| Calendar | `TeacherCalendar` | `listTeacherCalendar` |
| Reports | `RoleReports` | `listTeacherReports`, `getTeacherReportData`, `getTeacherReportKpis` |
| Adaptive learner detail | `BrainInsights` | `listFindings`, `listMasteryEvidence` |
| Provisioning | `ProvisionLearner` | `previewCurriculum`, `provisionLearner` |

## Living IEP

Teacher and case-manager work runs through the **shared** `IepLiving` vertical
(985 lines), not a teacher-only reimplementation. Field- and role-level
permissions are enforced server-side on every `/api/iep/*` call, and per-learner
access is re-verified per request. An active signed IEP is never mutated
directly — changes go through amendments.

## Badge

`attention.count` on teacher home reads
`GET /api/family/teacher/attention-count`. The service applies the **same
`flag` rule the roster already returns** — a learner who has never started, or
one working below 40% mastery — so the badge and the needs-attention list can
never disagree, and the number is the service's assertion rather than the
device's reading of a list. A failed read shows no badge rather than a 0.
