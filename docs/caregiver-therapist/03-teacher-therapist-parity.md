# 03. Teacher ↔ Therapist feature parity matrix

Two therapist tracks resolve independently per learner:

- **District therapist (DT).** Provisioned through a district/school. Access
  flows from `organization_memberships` + `caseload_assignments`.
- **Parent-invited therapist (PIT).** Invited by a parent. Access flows from a
  `learner_access_grant` scoped to one learner with a parent-controlled
  permission set.

Legend: `F` full · `P` partial · `S` scoped to caseload · `X` not available · `D` denied by default.

| Feature                                 | Teacher | District therapist | Parent-invited therapist | Backend | Permission key                       |
| --------------------------------------- | ------- | ------------------ | ------------------------ | ------- | ------------------------------------ |
| Assigned learners list                  | F       | F (caseload)       | F (single learner)       | F       | scope-resolved                       |
| Learner profile                         | F       | S                  | P                        | F       | `therapist.profile.view`             |
| Progress                                | F       | S                  | P                        | F       | `therapist.progress.view`            |
| Assignments / activities                | F       | S                  | P                        | F       | `therapist.assignments.view`         |
| Assessments                             | F       | S                  | P                        | F       | `therapist.assessments.view`         |
| Goals (clinical and academic)           | F       | S                  | P                        | F       | `therapist.goals.view`               |
| Recommendations                         | F       | S                  | P                        | F       | `therapist.recommendations.view`     |
| Intervention information                | F       | S                  | P                        | F       | `therapist.interventions.view`       |
| Approved support plan                   | F       | S                  | P                        | F       | `therapist.support_plan.view`        |
| Approved accommodations                 | F       | S                  | P                        | F       | `therapist.accommodations.view`      |
| Caseload management                     | X       | F                  | X                        | F       | `district.caseload.manage`           |
| Schedules                               | F       | S                  | P                        | F       | `therapist.schedule.view`            |
| Reports                                 | F       | S                  | P                        | F       | `therapist.reports.view`             |
| Parent communication                    | F       | F                  | F                        | F       | `therapist.message.parent`           |
| Staff communication                     | F       | F (district)       | X                        | F       | `therapist.message.staff`            |
| Notes / documentation                   | F       | S                  | P                        | F       | `therapist.notes.write`              |
| Therapy session log                     | n/a     | S                  | P                        | F       | `therapist.sessions.write`           |
| Meetings                                | F       | S                  | P                        | F       | `therapist.meetings.attend`          |
| Alerts                                  | F       | S                  | P                        | F       | `therapist.alerts.receive`           |
| Classrooms / groups                     | F       | S (assigned)       | X                        | F       | `district.classrooms.view`           |
| District-approved resources             | F       | F                  | X                        | F       | `district.resources.view`            |
| Browse district roster                  | X       | D                  | X                        | F       | `district.roster.browse` (admin)     |
| Other-family learners                   | X       | X                  | X                        | F       | denied                               |

### Sensitive capabilities — separately classified

These are gated by an additional `sensitive_record_category` claim on the
permission grant, **not** by the general learner-access permission:

| Category               | Examples                                       | Default                                       |
| ---------------------- | ---------------------------------------------- | --------------------------------------------- |
| `clinical`             | clinical assessments, therapy notes            | DT: per caseload; PIT: explicit grant only    |
| `health`               | medication, allergies                          | DT/PIT: explicit grant + consent              |
| `iep_record`           | full IEP including consent, eligibility        | DT: per role + school; PIT: explicit grant    |
| `education_record`     | grades that fall under FERPA outside teaching  | DT: per role + school; PIT: explicit grant    |
| `legal_consent`        | guardianship, consents on file                 | always denied unless owner role               |

### Presets

| Preset                              | Includes                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `therapist.clinical_full`           | profile, progress, goals, recommendations, interventions, support_plan, schedule, reports, notes.write, sessions.write, meetings.attend, alerts.receive, message.parent, accommodations.view |
| `therapist.coaching_only`           | profile (limited), progress, goals, recommendations, message.parent                                                     |
| `therapist.observer`                | profile (limited), progress, goals (read only)                                                                          |
| `therapist.district_default`        | computed from caseload + district role; not parent-configurable                                                         |
| `therapist.custom`                  | parent ticks individually                                                                                               |

### Denials for parent-invited therapists

- Cannot view other learners.
- Cannot browse district rosters.
- Cannot access unrelated classrooms.
- Cannot manage school/district users.
- Cannot change family subscription settings.
- Cannot invite additional professionals unless `therapist.delegate_invite` is explicitly granted.
- Cannot grant themselves new permissions.
- Cannot view records outside the active grant.
- Cannot retain access after revocation.
- Cannot access learner data through stale cached responses or previously issued URLs.
