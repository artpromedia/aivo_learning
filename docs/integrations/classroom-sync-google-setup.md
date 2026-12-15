# Google Classroom — Classroom Sync setup guide

Audience: platform operators + district admins enabling instructional sync
(ADR 0016). Roster-only Google Classroom connections keep working without
any of this.

## 1. Google Cloud project prerequisites

1. Enable the **Google Classroom API** (and, if change notifications are
   wanted, the **Cloud Pub/Sub API**) on the OAuth client's project, with OAuth
   redirect URI `https://api.aivolearning.com/api/integrations/oauth/callback`
   (from Helm values).
2. OAuth consent screen must list every scope below that the district's
   mode requires. Scopes are requested **incrementally** — roster-only
   connections never prompt for classwork or submission scopes.

## 2. Scopes by district mode

| Mode (`syncMode` on the connection policy) | Scopes added on top of roster scopes |
|---|---|
| `roster` (default) | none — existing roster scopes only |
| `classwork` | `classroom.courses.readonly`, `classroom.topics.readonly`, `classroom.coursework.students.readonly`, `classroom.courseworkmaterials.readonly` |
| `classwork_submissions` | all of the above + `classroom.student-submissions.students.readonly` |
| change notifications (flag-gated) | + `classroom.push-notifications` |

Full URIs live in `services/integration-svc/src/instructional/google-classroom.ts`
(`GC_SCOPES`). Do not request Drive content scopes — attachment sync is
metadata-only by design.

## 3. Environment variables

| Var | Purpose |
|---|---|
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | existing OAuth client (unchanged) |
| `AIVO_FEATURE_CLASSROOM_SYNC` | master gate (default off) |
| `AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS` | submission-state read |
| `AIVO_FEATURE_CLASSROOM_SYNC_FOCUS` | instructional-focus influence |
| `AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS` | Pub/Sub change feeds |
| `GC_PUBSUB_TOPIC` | full topic name Classroom publishes to, e.g. `projects/<p>/topics/aivo-classroom-changes` |
| `GC_PUBSUB_PUSH_AUDIENCE` | OIDC audience of the push subscription |
| `GC_PUBSUB_PUSH_SERVICE_ACCOUNT` | (optional) expected `email` claim of the push identity |

## 4. Pub/Sub change notifications (optional; polling always remains)

1. Create the topic and grant `classroom-notifications@system.gserviceaccount.com`
   the `roles/pubsub.publisher` role on it.
2. Create a **push** subscription to
   `https://api.aivolearning.com/api/classroom-sync/notifications/google`
   with OIDC token auth (service account of your choosing; set its email
   as `GC_PUBSUB_PUSH_SERVICE_ACCOUNT` and the configured audience as
   `GC_PUBSUB_PUSH_AUDIENCE`).
3. Registrations are per-course, created/renewed by the
   `instructional.notifications` job (cron
   `integration.classroom-sync-notification-renewal`, which re-registers
   anything expiring within 24 h). Deleting a connection deletes its
   registrations.
4. Important limitations (by provider design):
   - a registration is created under a **user grant that can view the
     course's coursework** — domain-wide delegation alone is not assumed;
     an ineligible grant surfaces as `SCOPE_MISSING` on the registration
     row, and polling covers the course instead;
   - notification payloads are never trusted as the item — the handler
     dedupes `messageId` and enqueues a course delta that re-fetches state;
   - registrations expire (~1 week); expiry + renewal state is visible in
     the connection health endpoint.

## 5. District flow

1. District admin opens **Admin → Integrations**, picks Google Classroom,
   chooses the data mode (roster / + classwork / + submission status), and
   completes OAuth (incremental consent).
2. **Discover courses** pulls the course list and produces deterministic
   mapping suggestions (name/teacher/grade/roster evidence). Confirm or
   ignore each; near-ties are parked as conflicts and never auto-resolve.
3. Set the review policy (teacher review required by default; optional
   high-confidence auto-approval with a threshold; whether AUTO_MATCHED
   courses count as authority).
4. Trigger the initial instructional sync. Teachers then review incoming
   items in **Teacher → Classroom Sync**; approved items reach learner
   feeds; parents get the read-only view.

## 6. Verification checklist

- `GET /api/classroom-sync/connections/:id/capabilities` shows the modes
  you expect (`ACTIVE` vs `NOT_GRANTED` with the missing scopes listed).
- `GET /api/classroom-sync/connections/:id/health` shows courses, mapped
  count, last success, cursor states, and registration expiries.
- By default (`classroomSyncSubmissions` off), Classroom Sync is read-only and
  grade passback / submission write show `NOT_SUPPORTED`. Optional gated
  write-back (`assignment_create`, `grade_passback`, requesting
  `classroom.coursework.students`) exists in code only when both
  `classroomSync` and `classroomSyncSubmissions` are enabled for the tenant and
  allowed by provider policy.
