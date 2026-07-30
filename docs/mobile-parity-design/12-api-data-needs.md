# 12 · API & data needs (R=ready, E=extension, N=new)

- R Most reads exist via the shared api layer (getLearner, listLessonRuns, getQuizForTaking, submitQuiz, listTeamMembers, getCurriculumHub, report lists…).
- N Parent gradebook read: GET /learners/:id/gradebook → subjects[{grade, pct, categories[{name,weight}], ungradedCount}] (P-16 — web computes this from teacher grade rows; expose the same projection).
- N Homework session API: GET/PUT session cursor {assignmentId, problemIndex, captures[]}; submit with idempotency; attachment upload with size/type errors named.
- E Quiz take: availability/assignment gates already server-side; add resume (persisted partial answers) if web lacks it — verify in assessment-svc.
- N Teacher quiz writes from mobile: create/update/delete/reorder questions, publish/unpublish, duplicate/archive, share-link mint, results reads — web routes exist; ensure they're app-token accessible (mobile uses the same api layer).
- N Assignment/score writes: bulk score transaction with per-row echo; category weights validate to 100 server-side; excused flag; conflict detection via updatedAt precondition (409 → ConflictCard).
- E Curriculum editor: reuses term_syllabi lifecycle from the curriculum package (docs/curriculum-alignment-design/11); mobile needs the same draft/validate/publish endpoints + source-doc download URL.
- N Resource detail: GET /resources/:slug (article body, related), bookmark PUT, progress PUT.
- E Reports: report job create/status/file endpoints exist for web; add signed file URLs suitable for native download/share; caregiver download permission flag in the list read.
- N Onboarding cursor: GET/PUT /parent/onboarding {step, stepStates{}} (server-held).
- N Web-handoff token: POST /auth/handoff → short-lived signed URL opening an authenticated web session (PE-01/02/05).
- E assetlinks.json + AASA: extend path patterns (P-13). E navState v2 persistence (intent payload).
