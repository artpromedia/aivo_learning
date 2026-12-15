# Adult, administration and communication samples

> The [current adult, email and family document samples](../2026-12-one-product/index.html) supersede this review. The earlier layouts and typed wordmarks below are historical references only.

Open any page locally. The samples use existing test cases and the approved Studio review data. No page reads an account, retrieves live data, stores decisions or sends a message.

## How to review

| View | What to try |
| --- | --- |
| [Parent Home](parent.html) and [progress](parent-progress.html) | Compare the help recorded during practice with the later check and the return after a break. Open a data table. Select either decision, go back or confirm the preview. No trial starts. |
| [Teacher Home](teacher.html) and [learner progress](teacher-progress.html) | Compare assigned class coverage with the separate individual practice example. A proposed syllabus match requires a teacher decision. |
| [Therapist Home](therapist.html) and [communication progress](therapist-progress.html) | Review the scheduled visit, then expand the shared work. A gesture or a cue during one step is separate from the series of attempts on the board. No action links a clinical goal to an education plan. |
| [District](district.html) | Review curriculum sources. Set the table preview to Empty, Error, Loading or Offline. Change the date window to inspect a request. The displayed figures stay tied to the 30-day sample. |
| [School](school.html) | Search for “Assigned learner” or try a string with no matches. Change the sort direction and restore defaults. Test all four alternate table states without hiding other readouts. |
| [Customer Care](operator.html) and [case detail](operator-detail.html) | The active case list puts the unassigned urgent case first. Open Case B and inspect what is withheld. A closed case remains in the status distribution and stays out of the active queue. |
| [Email](email.html) and [family progress PDF](progress-report.pdf) | The email keeps names and results out of the subject and message. It opens the family preview. The print example pairs patterns with text and counts. A real report would require fresh authority before generation and download. |

Each HTML page has review controls after the sample. Switch from the default ink button to violet, compare the warm canvas, or inspect a whole-page loading, empty, error or offline view. The review controls would be omitted from a customer build.

## Evidence and boundaries

Repository references below use `artpromedia/aivo_learning` revision `8771b9f1a2de0dd5bbf902fa3867b87250166149`. Studio paths refer to the approved Aivo Studio v15 handoff. These are display examples. Dates and metrics from separate fixtures do not describe one person or one connected organization.

| Surface | Source and transformation |
| --- | --- |
| Family and print report | Studio `Prototype/adult/app.js`, functions `evidence`, `proposal` and `report`. The second practice example supplies reading counts 4/1/1 and graphing counts 3/2/1, a later 2/0/1 reading check and 1/0/1 return to graphing. Identity omitted. No score is inferred. |
| Teacher | `packages/ui-state-contracts/src/payloads.ts`, `FIXTURE_TEACHER_OBJECTIVE_COVERAGE` and `FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN`. Names on the assigned class list are fixture display strings returned with `studentRowsVisible`. Without that grant, use only the aggregate counts. The syllabus example uses `model_proposal` and `steering: false`. Studio `Prototype/circle/teacher.js` supplies the separately dated reading and graphing observations. |
| Therapy | Studio `Prototype/circle/therapist.js`, second speech example in `home`, `work`, `evidence` and `profile`. The Dec 5 and Dec 8 results are 2/2/0 and 3/1/0. No new therapy session, approval, clinical claim or learner identity is asserted. |
| District | `packages/ui-state-contracts/src/payloads.ts`, `FIXTURE_DISTRICT_RESOLUTION_SUMMARY`, `FIXTURE_DISTRICT_RESOLUTION_INVALID_WINDOW`. The row groups use `byRoster`, `byZip` and `other`. Curriculum bars share the roster denominator. Subjects overlap and must never be summed as distinct learners. District identifiers and names omitted. |
| School | `apps/web/src/lib/admin-dashboard/__tests__/registry.test.ts`, school `baseBag` and `IEP_WINDOWS`. Zero unassigned learners is reported. The completion rate is missing because there are no sessions in that window. The separately dated directory is the three-row example in `apps/web/src/components/admin/SchoolLearnerDirectory.test.tsx`. Unknown plan coverage is distinct from a refused seat. Sorting follows `SchoolLearnerDirectory.tsx`. |
| Operator | `apps/platform-admin/CONTROL_PLANE.md` and `apps/platform-admin/src/lib/dashboard/{command.ts,__tests__/command.test.ts}`. The care fixture has three cases with one closed and two in progress. One active case is unassigned. Case identifiers are capitalized for display. The read time is provided and the source refresh time is absent. The period applies to the in-scope case set. No impersonation, grants or session actions appear. |
| Email | Studio `Reference/Adults/authority.md` and `Backend-dependencies.md` set privacy and export boundaries. The notification copy is a design proposal. No delivery or enrollment is implied. |

The sample role and scope labels describe presentation only. The server must independently verify the current role, assignment, decision authority and field access before any read or change. A teacher receiving a denied response must get a generic denial without retry. A transport error can offer retry. A missing measure remains missing.

The three support fills are ink, muted ink and boundary grey on white, with solid, striped and dotted patterns, respectively. Direct counts, labels and keyboard-accessible tables preserve meaning in monochrome. In forced colors the patterns use solid, dashed and dotted outlines. The operator chart also prints the values next to each label.
