# 02. Parent ↔ Caregiver feature parity matrix

Legend for status columns:
`F` fully wired · `P` partial · `FE` frontend only · `BE` backend only ·
`M` mocked · `L` legacy only · `X` missing · `N` not for migration.

| Feature                              | Parent web | Parent mobile | Caregiver web | Caregiver mobile | Backend | Permission key                         |
| ------------------------------------ | ---------- | ------------- | ------------- | ---------------- | ------- | -------------------------------------- |
| Learner dashboard                    | F          | F             | P             | P                | F       | `caregiver.dashboard.view`             |
| Learners list (multi-learner)        | F          | F             | X             | X                | F       | (scoped per grant)                     |
| Learning progress                    | F          | F             | P             | P                | F       | `caregiver.progress.view`              |
| Assignments / homework               | F          | F             | X             | X                | F       | `caregiver.assignments.view`           |
| Assessment results                   | F          | F             | X             | X                | F       | `caregiver.assessments.view`           |
| Recommendations and insights         | F          | F             | X             | X                | F       | `caregiver.recommendations.view`       |
| Learning goals                       | F          | F             | X             | X                | F       | `caregiver.goals.view`                 |
| Intervention information             | F          | F             | X             | X                | F       | `caregiver.interventions.view`         |
| Schedules and reminders              | F          | F             | P             | X                | F       | `caregiver.schedule.view`              |
| Messages and notifications           | F          | F             | P             | X                | F       | `caregiver.notifications.receive`      |
| Teacher communications               | F          | F             | X             | X                | F       | `caregiver.message.teacher`            |
| Therapist communications             | F          | F             | X             | X                | F       | `caregiver.message.therapist`          |
| Activities and resources             | F          | F             | P             | X                | F       | `caregiver.resources.view`             |
| Reports and progress summaries       | F          | F             | X             | X                | F       | `caregiver.reports.view`               |
| Learner support plans                | F          | F             | X             | X                | F       | `caregiver.support_plan.view`          |
| Parent-approved profile info         | F          | F             | X             | X                | F       | `caregiver.profile.view`               |
| Upcoming meetings/appointments       | F          | F             | X             | X                | F       | `caregiver.meetings.view`              |
| Notification preferences             | F          | F             | P             | X                | F       | `caregiver.notifications.manage`       |
| Accessibility features               | F          | F             | P             | P                | F       | (inherited from learner)               |
| Acknowledge assignments/notices      | F          | F             | X             | X                | F       | `caregiver.acknowledge`                |
| Update approved profile info         | F          | F             | X             | X                | F       | `caregiver.profile.update`             |
| Manage routines/schedules            | F          | F             | X             | X                | F       | `caregiver.schedule.manage`            |
| Upload documents                     | F          | F             | X             | X                | F       | `caregiver.documents.upload`           |
| Download reports                     | F          | F             | X             | X                | F       | `caregiver.reports.download`           |

### Sensitive capabilities — DENIED by default for caregivers

| Capability                                | Caregiver default | Reason                                                                  |
| ----------------------------------------- | ----------------- | ----------------------------------------------------------------------- |
| Subscription/billing management           | denied            | family billing belongs to the account owner                             |
| Family account ownership transfer         | denied            | identity-level control reserved for parent                              |
| Password/identity for other users         | denied            | per-account self-service only                                           |
| Invite additional caregivers              | denied            | parent retains gatekeeping                                              |
| Invite teachers or therapists             | denied            | parent retains gatekeeping                                              |
| Grant permissions to other users          | denied            | permission delegation requires explicit parent action                   |
| Delete the learner                        | denied            | irreversible                                                            |
| Transfer account ownership                | denied            | identity-level                                                          |
| Access other learners in the family       | denied            | per-grant scope                                                         |
| Export complete family account            | denied            | privacy boundary                                                        |
| Provide/withdraw legal consent for parent | denied            | only legal guardian can issue / revoke                                  |

### Presets

| Preset                              | Includes                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `caregiver.full_support`            | dashboard, progress, assignments, assessments, recommendations, goals, interventions, schedule, notifications, message teacher/therapist, resources, reports, support plan, profile.view, meetings, acknowledge, profile.update, schedule.manage, documents.upload, reports.download, notifications.manage |
| `caregiver.academic_only`           | dashboard, progress, assignments, assessments, goals, recommendations, message teacher, resources, reports, acknowledge                                                   |
| `caregiver.view_only`               | dashboard, progress, assignments, assessments, recommendations, goals, schedule, reports, notifications.receive                                                            |
| `caregiver.schedule_and_transport`  | dashboard, schedule, meetings, schedule.manage, notifications.receive                                                                                                      |
| `caregiver.custom`                  | inviting parent ticks individual permissions                                                                                                                              |

### Non-goals for caregiver parity

- Caregiver does not get a separate billing UI.
- Caregiver does not see other family members' caregivers.
- Caregiver does not see another parent's profile, only the inviting parent's name in the access banner.
