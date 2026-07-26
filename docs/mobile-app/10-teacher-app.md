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

`attention.count` is declared on teacher home but **renders nothing**: no
server endpoint returns that count, and deriving one on-device would be the app
asserting an attention state the services never produced. Tracked as residual
work.
