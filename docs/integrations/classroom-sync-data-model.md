# Classroom Sync — data model & testing guide

## Entity diagram

```mermaid
erDiagram
    integration_connections ||--o{ external_courses : "connection_id"
    integration_connections ||--o{ integration_sync_cursors : "connection_id"
    integration_connections ||--o{ integration_notification_registrations : "connection_id"
    integration_connections ||--o{ integration_event_dedup : "connection_id (nullable)"
    external_courses ||--o{ external_course_mappings : "external_course_id"
    external_courses ||--o{ external_topics : "external_course_id"
    external_courses ||--o{ external_classwork_items : "external_course_id"
    external_course_mappings }o--|| classrooms : "aivo_class_id"
    external_course_mappings }o--o| schools : "school_id"
    external_topics |o--o{ external_classwork_items : "external_topic_id"
    external_classwork_items ||--o{ external_classwork_attachments : "classwork_item_id"
    external_classwork_items ||--o{ external_learner_assignments : "classwork_item_id"
    external_classwork_items ||--o{ external_submissions : "classwork_item_id"
    external_classwork_items ||--o| external_content_alignments : "classwork_item_id (1:1)"
    external_content_alignments }o--o| curriculum_versions : "curriculum_version_id"
    external_content_alignments }o--o| curriculum_version_units : "unit_id"
    external_learner_assignments }o--|| learners : "learner_id"
    external_submissions }o--|| learners : "learner_id"
    learner_instructional_queue }o--|| learners : "learner_id"
    learner_instructional_queue }o--o| external_classwork_items : "classwork_item_id"
    learner_instructional_queue }o--o| external_content_alignments : "alignment_id"
```

Identity/idempotency keys (unique indexes):

| Table | Natural key |
|---|---|
| external_courses | (tenant_id, connection_id, external_id) |
| external_course_mappings | (external_course_id, aivo_class_id) |
| external_topics | (tenant_id, connection_id, external_course_id, external_id) |
| external_classwork_items | (tenant_id, connection_id, external_course_id, external_id) |
| external_classwork_attachments | (classwork_item_id, external_ref) |
| external_learner_assignments | (tenant_id, classwork_item_id, learner_id) |
| external_submissions | (tenant_id, classwork_item_id, learner_id) |
| external_content_alignments | (classwork_item_id) |
| integration_sync_cursors | (connection_id, resource_type, course_key) |
| integration_notification_registrations | (connection_id, feed_type, course_key) |
| integration_event_dedup | (provider, event_id) |
| learner_instructional_queue | (learner_id, source_type, item_key) |

`course_key`/`item_key` are non-null text mirrors of the referenced id so
uniqueness never hits Postgres NULL-distinct semantics.

## Testing guide

Suites (all runnable without provider credentials):

| Suite | Command | Covers |
|---|---|---|
| Instructional unit + contract | `pnpm --filter @aivo/integration-svc test` | mappers, capability ladder, matching, focus priority, provider-contract parity (Google/Canvas/Schoology at the HTTP boundary), route auth/flag gating, existing roster/LTI regression |
| DB schema parity | `pnpm --filter @aivo/db test` | migration applies on clean Postgres, every mapped column exists (testcontainers; skips without Docker), RLS |
| Down migrations | `pnpm --filter @aivo/db run db:check:down` + CI `migration-cycle` | reviewed rollback for 0194 |
| family-svc states | `pnpm --filter @aivo/family-svc test` | TEACHER_CURRICULUM / LMS_* truth states |
| homework companion | `pnpm --filter @aivo/homework-svc test` | sourceItemId authorization + sourceContext |
| Web | `pnpm --filter web test` / `tsc --noEmit` | nav coverage, badge states, pages typecheck |

Provider mocking pattern: every adapter takes `ctx.fetchImpl` — tests
inject a fetch fake keyed by URL and never touch the network. A gated live
integration test against a real Classroom sandbox belongs behind explicit
CI secrets (`GC_SANDBOX_*`) and is intentionally absent until the sandbox
strategy provisions them.

## Environment variables (examples — no secrets)

```bash
# Feature gates (all default off)
AIVO_FEATURE_CLASSROOM_SYNC=true
AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS=false
AIVO_FEATURE_CLASSROOM_SYNC_FOCUS=false
AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS=false

# Existing Google OAuth client (unchanged)
GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=__set_in_secret_manager__

# Pub/Sub change notifications (only with _NOTIFICATIONS=true)
GC_PUBSUB_TOPIC=projects/my-project/topics/aivo-classroom-changes
GC_PUBSUB_PUSH_AUDIENCE=https://integration.example.com/api/classroom-sync/notifications/google
GC_PUBSUB_PUSH_SERVICE_ACCOUNT=classroom-push@my-project.iam.gserviceaccount.com
```

Reminder (CI-enforced): any flag the WEB app reads must also be mounted in
`infra/k8s/web/base/feature-flags-configmap.yaml`.
