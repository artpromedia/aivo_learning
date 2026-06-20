# Service Contract — Route Catalog (REPO-MIGRATION PROMPT 3)

The frozen public HTTP contract of the migrated backend, captured from each service's
`@fastify/swagger` OpenAPI output (committed under `packages/api-client/openapi/`). The typed
client + zod schemas the frontend imports are generated from these same specs
(`@aivo/api-client`); its `schema-pinning.test.ts` fails CI if a captured shape drifts.

**711 public routes across 13 services.** (The other TS services are internal/
event-driven and expose no public OpenAPI surface.)

| Service | Routes |
|---|---|
| `admin-svc` | 118 |
| `assessment-svc` | 81 |
| `billing-svc` | 35 |
| `comms-svc` | 50 |
| `engagement-svc` | 43 |
| `family-svc` | 74 |
| `i18n-svc` | 8 |
| `identity-svc` | 187 |
| `integrations-svc` | 16 |
| `learning-svc` | 18 |
| `research-svc` | 7 |
| `status-page-svc` | 26 |
| `tutor-svc` | 48 |

---

## admin-svc (118 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/__governance/erase` | ? |  |
| POST | `/__governance/export` | ? |  |
| GET | `/admin/schools/{schoolId}/classrooms` | ? | GET /admin/schools/:schoolId/classrooms |
| POST | `/admin/schools/{schoolId}/classrooms` | ? | POST /admin/schools/:schoolId/classrooms |
| GET | `/admin/schools/{schoolId}/classrooms/{id}` | ? | GET /admin/schools/:schoolId/classrooms/:id |
| PATCH | `/admin/schools/{schoolId}/classrooms/{id}` | ? | PATCH /admin/schools/:schoolId/classrooms/:id |
| DELETE | `/admin/schools/{schoolId}/classrooms/{id}` | ? | DELETE /admin/schools/:schoolId/classrooms/:id |
| POST | `/admin/schools/{schoolId}/classrooms/{id}/roster` | ? | POST /admin/schools/:schoolId/classrooms/:id/roster |
| POST | `/admin/schools/{schoolId}/learners/import/run` | ? | POST /admin/schools/:schoolId/learners/import/run |
| GET | `/admin/schools/{schoolId}/learners/import/template` | ? | GET /admin/schools/:schoolId/learners/import/template |
| POST | `/admin/schools/{schoolId}/learners/import/validate` | ? | POST /admin/schools/:schoolId/learners/import/validate |
| GET | `/admin/schools/{schoolId}/learners/import/{jobId}` | ? | GET /admin/schools/:schoolId/learners/import/:jobId |
| GET | `/admin/schools/{schoolId}/notifications` | ? | GET /admin/schools/:schoolId/notifications |
| PUT | `/admin/schools/{schoolId}/notifications` | ? | PUT /admin/schools/:schoolId/notifications |
| GET | `/admin/schools/{schoolId}/overview` | ? |  |
| GET | `/admin/schools/{schoolId}/reports` | ? | GET /admin/schools/:schoolId/reports |
| POST | `/admin/schools/{schoolId}/reports/{reportId}/run` | ? | POST /admin/schools/:schoolId/reports/:reportId/run |
| GET | `/api/admin-svc/activity` | ? | GET /api/admin-svc/activity |
| POST | `/api/admin-svc/ai/playground` | ? | POST /api/admin-svc/ai/playground |
| GET | `/api/admin-svc/api-keys` | ? | GET /api/admin-svc/api-keys |
| POST | `/api/admin-svc/api-keys` | ? | POST /api/admin-svc/api-keys |
| POST | `/api/admin-svc/api-keys/{id}/revoke` | ? | POST /api/admin-svc/api-keys/:id/revoke |
| POST | `/api/admin-svc/api-keys/{id}/rotate` | ? | POST /api/admin-svc/api-keys/:id/rotate |
| GET | `/api/admin-svc/audio/pronunciation` | auth |  |
| POST | `/api/admin-svc/audio/pronunciation` | auth |  |
| DELETE | `/api/admin-svc/audio/pronunciation/{id}` | auth |  |
| GET | `/api/admin-svc/audit-log` | ? | GET /api/admin-svc/audit-log |
| GET | `/api/admin-svc/audit-log/export.csv` | ? | GET /api/admin-svc/audit-log/export.csv |
| POST | `/api/admin-svc/audit-log/read-events` | ? | POST /api/admin-svc/audit-log/read-events |
| GET | `/api/admin-svc/audit-log/verify` | ? | GET /api/admin-svc/audit-log/verify |
| GET | `/api/admin-svc/baseline/metrics` | auth |  |
| GET | `/api/admin-svc/baseline/recalibration` | auth |  |
| GET | `/api/admin-svc/billing/accounts` | ? | GET /api/admin-svc/billing/accounts |
| GET | `/api/admin-svc/billing/coupons` | ? |  |
| POST | `/api/admin-svc/billing/coupons` | ? |  |
| GET | `/api/admin-svc/billing/coupons/{code}` | ? |  |
| DELETE | `/api/admin-svc/billing/coupons/{code}` | ? |  |
| GET | `/api/admin-svc/billing/trials/conversion` | ? |  |
| GET | `/api/admin-svc/compliance/controls` | ? | GET /api/admin-svc/compliance/controls |
| GET | `/api/admin-svc/compliance/evidence` | ? | GET /api/admin-svc/compliance/evidence |
| POST | `/api/admin-svc/compliance/evidence/run` | ? | POST /api/admin-svc/compliance/evidence/run |
| GET | `/api/admin-svc/compliance/evidence/{date}` | ? | GET /api/admin-svc/compliance/evidence/:date |
| GET | `/api/admin-svc/config` | ? | GET /api/admin-svc/config |
| PUT | `/api/admin-svc/config` | ? | PUT /api/admin-svc/config |
| GET | `/api/admin-svc/config/history` | ? | GET /api/admin-svc/config/history |
| GET | `/api/admin-svc/feature-flags` | auth |  |
| GET | `/api/admin-svc/health` | ? | GET /api/admin-svc/health |
| GET | `/api/admin-svc/iep/evaluations` | auth |  |
| GET | `/api/admin-svc/iep/profiles` | auth |  |
| POST | `/api/admin-svc/internal/moderation` | ? | POST /api/admin-svc/internal/moderation |
| GET | `/api/admin-svc/jobs` | ? | GET /api/admin-svc/jobs |
| DELETE | `/api/admin-svc/jobs/discovery/{jobName}` | ? | DELETE /api/admin-svc/jobs/discovery/:jobName |
| GET | `/api/admin-svc/jobs/freshness` | ? | GET /api/admin-svc/jobs/freshness |
| GET | `/api/admin-svc/jobs/runs.csv` | ? | GET /api/admin-svc/jobs/runs.csv |
| POST | `/api/admin-svc/jobs/{jobName}/run-now` | ? | POST /api/admin-svc/jobs/:jobName/run-now |
| GET | `/api/admin-svc/jobs/{jobName}/runs` | ? | GET /api/admin-svc/jobs/:jobName/runs |
| GET | `/api/admin-svc/jobs/{jobName}/runs.csv` | ? | GET /api/admin-svc/jobs/:jobName/runs.csv |
| POST | `/api/admin-svc/leads` | ? | POST /api/admin-svc/leads |
| GET | `/api/admin-svc/leads` | ? |  |
| GET | `/api/admin-svc/leads/export.csv` | ? |  |
| GET | `/api/admin-svc/leads/{id}` | ? |  |
| PATCH | `/api/admin-svc/leads/{id}/status` | ? |  |
| GET | `/api/admin-svc/learners` | ? | GET /api/admin-svc/learners |
| GET | `/api/admin-svc/learners/export.csv` | ? | GET /api/admin-svc/learners/export.csv |
| GET | `/api/admin-svc/learners/{id}` | ? | GET /api/admin-svc/learners/:id |
| GET | `/api/admin-svc/moderation` | ? | GET /api/admin-svc/moderation |
| GET | `/api/admin-svc/moderation/stats` | ? | GET /api/admin-svc/moderation/stats |
| GET | `/api/admin-svc/moderation/{id}` | ? | GET /api/admin-svc/moderation/:id |
| PATCH | `/api/admin-svc/moderation/{id}` | ? | PATCH /api/admin-svc/moderation/:id |
| POST | `/api/admin-svc/newsletter` | ? | POST /api/admin-svc/newsletter |
| GET | `/api/admin-svc/platform/ai-activity` | ? | GET /api/admin-svc/platform/ai-activity |
| GET | `/api/admin-svc/platform/ai-costs` | ? | GET /api/admin-svc/platform/ai-costs |
| GET | `/api/admin-svc/platform/system-health` | ? | GET /api/admin-svc/platform/system-health |
| GET | `/api/admin-svc/platform/usage-trends` | ? | GET /api/admin-svc/platform/usage-trends |
| GET | `/api/admin-svc/scim-activity` | ? | GET /api/admin-svc/scim-activity |
| GET | `/api/admin-svc/scim-tokens` | ? | GET /api/admin-svc/scim-tokens |
| POST | `/api/admin-svc/scim-tokens` | ? | POST /api/admin-svc/scim-tokens |
| POST | `/api/admin-svc/scim-tokens/{id}/revoke` | ? | POST /api/admin-svc/scim-tokens/:id/revoke |
| GET | `/api/admin-svc/scim-unmapped-groups` | ? | GET /api/admin-svc/scim-unmapped-groups |
| POST | `/api/admin-svc/scim-unmapped-groups/{id}/resolve` | ? | POST /api/admin-svc/scim-unmapped-groups/:id/resolve |
| GET | `/api/admin-svc/search` | ? | GET /api/admin-svc/search |
| GET | `/api/admin-svc/security/controls` | auth |  |
| POST | `/api/admin-svc/security/controls` | auth |  |
| GET | `/api/admin-svc/security/controls/{id}` | auth |  |
| PATCH | `/api/admin-svc/security/controls/{id}` | auth |  |
| GET | `/api/admin-svc/security/incidents` | auth |  |
| POST | `/api/admin-svc/security/incidents` | auth |  |
| PATCH | `/api/admin-svc/security/incidents/{id}` | auth |  |
| GET | `/api/admin-svc/security/risks` | auth |  |
| POST | `/api/admin-svc/security/risks` | auth |  |
| PATCH | `/api/admin-svc/security/risks/{id}` | auth |  |
| GET | `/api/admin-svc/security/vendors` | auth |  |
| POST | `/api/admin-svc/security/vendors` | auth |  |
| PATCH | `/api/admin-svc/security/vendors/{id}` | auth |  |
| GET | `/api/admin-svc/security/vulnerabilities` | auth |  |
| POST | `/api/admin-svc/security/vulnerabilities` | auth |  |
| PATCH | `/api/admin-svc/security/vulnerabilities/{id}` | auth |  |
| GET | `/api/admin-svc/settings/emails` | auth |  |
| POST | `/api/admin-svc/settings/emails/{id}/retry` | auth |  |
| GET | `/api/admin-svc/settings/webhooks` | auth |  |
| PATCH | `/api/admin-svc/settings/webhooks/{id}` | auth |  |
| GET | `/api/admin-svc/stats` | ? | GET /api/admin-svc/stats |
| GET | `/api/admin-svc/support/tickets` | auth |  |
| POST | `/api/admin-svc/support/tickets` | auth |  |
| PATCH | `/api/admin-svc/support/tickets/{id}` | auth |  |
| GET | `/api/admin-svc/tenants` | ? | GET /api/admin-svc/tenants |
| GET | `/api/admin-svc/tenants/export.csv` | ? | GET /api/admin-svc/tenants/export.csv |
| GET | `/api/admin-svc/tenants/{id}` | ? | GET /api/admin-svc/tenants/:id |
| GET | `/api/admin-svc/users` | ? | GET /api/admin-svc/users |
| GET | `/api/admin-svc/users/export.csv` | ? | GET /api/admin-svc/users/export.csv |
| GET | `/api/admin-svc/users/{id}` | ? | GET /api/admin-svc/users/:id |
| GET | `/api/admin/content-cms/packs` | auth |  |
| POST | `/api/admin/content-cms/packs` | auth |  |
| POST | `/api/admin/content-cms/packs/validate` | auth |  |
| GET | `/api/admin/content-cms/packs/{id}` | auth |  |
| POST | `/api/admin/content-cms/packs/{id}/publish` | auth |  |
| GET | `/health` | ? | GET /health |
| POST | `/internal/jobs/{jobName}/run-now` | ? | POST /internal/jobs/:jobName/run-now |

## assessment-svc (81 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/api/ai/generate-baseline` | auth |  |
| POST | `/api/assessments` | auth |  |
| POST | `/api/assessments/accessibility-preferences` | ? |  |
| GET | `/api/assessments/accessibility-preferences/{learnerId}` | ? |  |
| GET | `/api/assessments/adaptive-baseline/{learnerId}/active` | auth |  |
| POST | `/api/assessments/adaptive-baseline/{learnerId}/finalize` | auth |  |
| POST | `/api/assessments/adaptive-baseline/{learnerId}/respond` | auth |  |
| POST | `/api/assessments/adaptive-baseline/{learnerId}/start` | auth |  |
| GET | `/api/assessments/health` | ? |  |
| GET | `/api/assessments/learner-profile/{learnerId}` | auth |  |
| GET | `/api/assessments/learner/baseline/{learnerId}` | auth |  |
| POST | `/api/assessments/learner/discovery/{learnerId}/chapter` | auth |  |
| POST | `/api/assessments/learner/discovery/{learnerId}/complete` | auth |  |
| GET | `/api/assessments/learner/discovery/{learnerId}/status` | auth |  |
| GET | `/api/assessments/learner/{learnerId}` | auth |  |
| POST | `/api/assessments/parent` | auth |  |
| GET | `/api/assessments/parent/{learnerId}/status` | auth |  |
| POST | `/api/assessments/sensory-profile` | ? | POST /api/assessments/sensory-profile |
| GET | `/api/assessments/sensory-profile/{learnerId}` | ? | GET /api/assessments/sensory-profile/:learnerId |
| POST | `/api/assessments/teacher` | auth |  |
| GET | `/api/assessments/teacher/{learnerId}/status` | auth |  |
| POST | `/api/assessments/therapist` | auth |  |
| GET | `/api/assessments/therapist/{learnerId}/status` | auth |  |
| POST | `/api/assessments/{id}/complete` | auth |  |
| POST | `/api/assessments/{id}/responses` | auth |  |
| POST | `/api/iep/amendments/{aid}/respond` | ? |  |
| POST | `/api/iep/drafts` | auth |  |
| GET | `/api/iep/drafts/learner/{learnerId}` | auth |  |
| GET | `/api/iep/drafts/{id}` | auth |  |
| PATCH | `/api/iep/drafts/{id}` | auth |  |
| DELETE | `/api/iep/drafts/{id}` | auth |  |
| GET | `/api/iep/drafts/{id}/amendments` | ? | GET /api/iep/drafts/:id/amendments |
| POST | `/api/iep/drafts/{id}/amendments` | ? |  |
| GET | `/api/iep/drafts/{id}/comments` | ? | GET /api/iep/drafts/:id/comments |
| POST | `/api/iep/drafts/{id}/comments` | ? |  |
| PATCH | `/api/iep/drafts/{id}/comments/{cid}` | ? |  |
| POST | `/api/iep/drafts/{id}/goals` | auth |  |
| PATCH | `/api/iep/drafts/{id}/goals/{goalId}` | auth |  |
| DELETE | `/api/iep/drafts/{id}/goals/{goalId}` | auth |  |
| GET | `/api/iep/drafts/{id}/notes` | ? | GET /api/iep/drafts/:id/notes |
| POST | `/api/iep/drafts/{id}/notes` | ? |  |
| POST | `/api/iep/drafts/{id}/notify-in-review` | ? | POST /api/iep/drafts/:id/notify-in-review |
| PUT | `/api/iep/drafts/{id}/present-levels/{area}` | auth |  |
| GET | `/api/iep/drafts/{id}/reports` | ? | GET /api/iep/drafts/:id/reports |
| POST | `/api/iep/drafts/{id}/reports` | ? |  |
| GET | `/api/iep/drafts/{id}/reports/seed` | ? | GET /api/iep/drafts/:id/reports/seed |
| PATCH | `/api/iep/drafts/{id}/reports/{rid}` | ? |  |
| POST | `/api/iep/drafts/{id}/reports/{rid}/send` | ? | POST /api/iep/drafts/:id/reports/:rid/send |
| GET | `/api/iep/drafts/{id}/revisions` | ? | GET /api/iep/drafts/:id/revisions |
| POST | `/api/iep/drafts/{id}/revisions` | ? |  |
| POST | `/api/iep/drafts/{id}/services` | auth |  |
| PATCH | `/api/iep/drafts/{id}/services/{serviceId}` | auth |  |
| DELETE | `/api/iep/drafts/{id}/services/{serviceId}` | auth |  |
| POST | `/api/iep/drafts/{id}/share-links` | auth |  |
| GET | `/api/iep/drafts/{id}/share-links` | auth |  |
| POST | `/api/iep/drafts/{id}/share-links/{linkId}/revoke` | auth |  |
| GET | `/api/iep/drafts/{id}/signatures` | ? | GET /api/iep/drafts/:id/signatures |
| POST | `/api/iep/drafts/{id}/signatures` | ? |  |
| GET | `/api/iep/drafts/{id}/team` | ? | GET /api/iep/drafts/:id/team |
| POST | `/api/iep/drafts/{id}/team` | ? |  |
| DELETE | `/api/iep/drafts/{id}/team/{memberId}` | ? | DELETE /api/iep/drafts/:id/team/:memberId |
| POST | `/api/iep/drafts/{id}/transition` | auth |  |
| POST | `/api/iep/evaluations` | auth |  |
| GET | `/api/iep/evaluations/learner/{learnerId}` | ? | GET /api/iep/evaluations/learner/:learnerId |
| GET | `/api/iep/evaluations/{id}` | ? | GET /api/iep/evaluations/:id |
| PATCH | `/api/iep/evaluations/{id}` | ? | PATCH /api/iep/evaluations/:id |
| POST | `/api/iep/evaluations/{id}/decision` | auth |  |
| POST | `/api/iep/evaluations/{id}/submit` | ? | POST /api/iep/evaluations/:id/submit |
| POST | `/api/iep/evaluations/{id}/suggest` | ? | POST /api/iep/evaluations/:id/suggest |
| POST | `/api/iep/internal/run-review-reminders` | ? | POST /api/iep/internal/run-review-reminders |
| GET | `/api/iep/internal/unread-parent-updates` | ? | GET /api/iep/internal/unread-parent-updates |
| GET | `/api/iep/learner/{learnerId}` | auth |  |
| GET | `/api/iep/learner/{learnerId}/packet` | auth |  |
| GET | `/api/iep/learners/{learnerId}/timeline` | ? | GET /api/iep/learners/:learnerId/timeline |
| POST | `/api/iep/parse` | auth |  |
| GET | `/api/iep/preferences` | ? | GET /api/iep/preferences |
| PUT | `/api/iep/preferences` | ? |  |
| GET | `/api/iep/share/{token}` | ? |  |
| POST | `/api/iep/upload` | auth |  |
| POST | `/api/iep/upload-pdf` | auth |  |
| GET | `/health` | ? |  |

## billing-svc (35 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/__governance/erase` | ? |  |
| POST | `/__governance/export` | ? |  |
| GET | `/api/billing/admin/coupons` | ? | List coupons (platform admin) |
| POST | `/api/billing/admin/coupons` | ? | Create a discount, subscription, or provisioning coupon |
| GET | `/api/billing/admin/coupons/{code}` | ? |  |
| DELETE | `/api/billing/admin/coupons/{code}` | ? | Deactivate a coupon by code |
| GET | `/api/billing/admin/daily-jobs/history.csv` | ? | CSV export of filtered daily-job run history |
| GET | `/api/billing/admin/daily-jobs/status` | ? | Latest tick + filtered run history for the daily expiry-remi |
| GET | `/api/billing/admin/pilots` | ? |  |
| GET | `/api/billing/admin/pilots/{tenantId}` | ? |  |
| POST | `/api/billing/checkout/session` | ? | Create a Stripe Checkout Session for a plan subscription |
| POST | `/api/billing/coupons/redeem` | ? | Authenticated coupon redemption (PARENT minimum) |
| POST | `/api/billing/coupons/validate` | ? | Public coupon validation (no auth) |
| GET | `/api/billing/entitlements/{tenantId}` | ? | Effective tutor entitlements for a tenant |
| GET | `/api/billing/health` | ? |  |
| POST | `/api/billing/internal/pilots/provision` | ? | Internal: mint + redeem a PROVISIONING coupon for an Enterpr |
| GET | `/api/billing/invoices/{tenantId}` | ? | List invoices for a tenant |
| GET | `/api/billing/plans` | ? | List subscription plans and add-ons |
| POST | `/api/billing/portal/session` | ? | Create a Stripe Customer Portal Session |
| POST | `/api/billing/subscription` | ? | Create or upgrade a subscription |
| GET | `/api/billing/subscription/{tenantId}` | ? | Get subscription state for a tenant |
| POST | `/api/billing/subscription/{tenantId}/cancel` | ? | Schedule subscription cancellation at period end |
| POST | `/api/billing/subscription/{tenantId}/resume` | ? | Undo cancel-at-period-end on the current subscription |
| GET | `/api/billing/usage/{tenantId}` | ? | Get current period usage counters |
| POST | `/api/billing/webhooks/stripe` | ? | Stripe webhook receiver — signature-verified |
| POST | `/api/billing/{tenantId}/allocate` | ? | Reassign seats between child tenants (or grant from the pool |
| GET | `/api/billing/{tenantId}/invoices` | ? | List cached invoices for a tenant within a date window |
| GET | `/api/billing/{tenantId}/invoices/{id}.pdf` | ? | Stream (or sign a URL for) a cached invoice PDF |
| POST | `/api/billing/{tenantId}/plan/change` | ? | Change a tenant's plan (platform admin only; step-up MFA req |
| GET | `/api/billing/{tenantId}/pool` | ? | Seat pool plus per-child-tenant allocations |
| GET | `/api/billing/{tenantId}/summary` | ? | District/tenant billing summary — totals, MRR/ARR, plan, ren |
| GET | `/api/billing/{tenantId}/usage` | ? | Seat utilization time series (day|month granularity) |
| GET | `/health` | ? |  |
| GET | `/healthz` | ? |  |
| POST | `/internal/jobs/{jobName}/run-now` | ? | Internal: trigger a scheduled job once (admin-svc → billing- |

## comms-svc (50 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/api/comms/devices` | ? | Register or refresh the caller's push device token |
| DELETE | `/api/comms/devices/{token}` | ? | Unregister one of the caller's push device tokens |
| POST | `/api/comms/email` | ? | Send a single transactional email (template optional) |
| POST | `/api/comms/email/batch` | ? | Send up to 500 emails in one batch (admin only) |
| GET | `/api/comms/health` | ? |  |
| GET | `/api/comms/in-app-notifications` | ? | List the signed-in parent's in-app notifications |
| POST | `/api/comms/in-app-notifications/mark-read` | ? | Mark notifications as read (specific ids or all) |
| POST | `/api/comms/internal/admin-alert` | ? | Internal: dispatch an admin safety alert email |
| POST | `/api/comms/internal/billing-alert` | ? | Internal: dispatch a billing alert (e.g. seat-self-service) |
| POST | `/api/comms/internal/brain-change-reminder` | ? | Internal: send a brain-profile structural-change review remi |
| POST | `/api/comms/internal/contribution-acknowledged` | ? | Internal: send a contributor 'your input shaped X' acknowled |
| POST | `/api/comms/internal/contribution-nudge` | ? | Internal: send a team-contribution nudge email |
| POST | `/api/comms/internal/district-admin-invite` | ? | Internal: send a district-admin invite email |
| POST | `/api/comms/internal/iep-notify` | ? | Internal: send an IEP-related email to a parent or team memb |
| POST | `/api/comms/internal/in-app-notify` | ? | Internal: create an in-app notification for a parent |
| POST | `/api/comms/internal/invite-expiry-warning` | ? | Internal: send a teacher→parent invite expiry-warning email |
| POST | `/api/comms/internal/mfa-code` | ? | Internal: deliver an MFA code email |
| POST | `/api/comms/internal/newsletter-confirm` | ? | Internal: send a newsletter subscription confirmation email |
| POST | `/api/comms/internal/parent-invite` | ? | Internal: send a parent invite email (into a district tenant |
| POST | `/api/comms/internal/password-reset` | ? | Internal: send a password-reset email |
| POST | `/api/comms/internal/recommendation-pending` | ? |  |
| POST | `/api/comms/internal/school-admin-invite` | ? | Internal: send a school-admin invite email |
| POST | `/api/comms/internal/speech-buddy-safety` | ? | Internal: dispatch a Speech Buddy safety alert (no transcrip |
| POST | `/api/comms/internal/staff-credentials` | ? | Internal: send a staff temp-password welcome email |
| POST | `/api/comms/internal/teacher-invite` | ? | Internal: send a teacher invite email |
| POST | `/api/comms/internal/teacher-invite-parent` | ? | Internal: send a teacher → parent invitation email |
| POST | `/api/comms/internal/team-invite` | ? | Internal: send a learning-team invite email |
| POST | `/api/comms/internal/trial-ending` | ? | Internal: send a trial-ending reminder (email + in-app) |
| POST | `/api/comms/notifications/{id}/read` | ? |  |
| GET | `/api/comms/notifications/{userId}` | ? |  |
| GET | `/api/comms/outbox/stats` | ? |  |
| GET | `/api/comms/preferences/{userId}` | ? | Get a user's notification preferences |
| PUT | `/api/comms/preferences/{userId}` | ? | Update a user's notification preferences |
| POST | `/api/comms/public/contact` | ? | Public website contact form |
| POST | `/api/comms/public/demo-request` | ? | Public website demo request form |
| POST | `/api/comms/public/newsletter` | ? | Public website newsletter signup |
| POST | `/api/comms/push` | ? | Queue a push notification (admin only, currently a stub) |
| POST | `/api/comms/push/send` | ? |  |
| POST | `/api/comms/send` | ? | Send a notification through a channel + template |
| GET | `/api/comms/status` | ? | Provider connectivity snapshot for comms-svc backends |
| GET | `/api/comms/templates` | ? | List available rendered email templates |
| GET | `/api/comms/threads` | ? |  |
| POST | `/api/comms/threads` | ? |  |
| GET | `/api/comms/threads/{threadId}/messages` | ? |  |
| POST | `/api/comms/threads/{threadId}/messages` | ? |  |
| POST | `/api/comms/threads/{threadId}/read` | ? |  |
| GET | `/api/comms/threads/{threadId}/stream` | ? |  |
| POST | `/api/comms/webhook/email-events` | ? | Email provider webhook (Postmark / Mailgun / SES) — signatur |
| GET | `/health` | ? |  |
| GET | `/healthz` | ? |  |

## engagement-svc (43 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/api/engagement/badge/award` | ? | POST /api/engagement/badge/award |
| POST | `/api/engagement/break/log` | ? | POST /api/engagement/break/log |
| GET | `/api/engagement/breaks/catalog` | ? | GET /api/engagement/breaks/catalog |
| GET | `/api/engagement/breaks/{learnerId}` | ? | GET /api/engagement/breaks/:learnerId |
| POST | `/api/engagement/challenges/create` | ? | POST /api/engagement/challenges/create |
| POST | `/api/engagement/challenges/join` | ? | POST /api/engagement/challenges/join |
| GET | `/api/engagement/challenges/learner/{learnerId}` | ? | GET /api/engagement/challenges/learner/:learnerId |
| GET | `/api/engagement/challenges/{challengeId}` | ? | GET /api/engagement/challenges/:challengeId |
| POST | `/api/engagement/challenges/{challengeId}/answer` | ? | POST /api/engagement/challenges/:challengeId/answer |
| GET | `/api/engagement/currency/{learnerId}` | ? | GET /api/engagement/currency/:learnerId |
| POST | `/api/engagement/events` | ? |  |
| GET | `/api/engagement/health` | ? | Service health probe |
| GET | `/api/engagement/leaderboard/{scope}` | ? | GET /api/engagement/leaderboard/:scope |
| GET | `/api/engagement/learners/{learnerId}/state` | ? |  |
| POST | `/api/engagement/lesson-plans/create` | ? | POST /api/engagement/lesson-plans/create |
| POST | `/api/engagement/lesson-plans/generate` | ? | POST /api/engagement/lesson-plans/generate |
| GET | `/api/engagement/lesson-plans/learner/{learnerId}` | ? | GET /api/engagement/lesson-plans/learner/:learnerId |
| GET | `/api/engagement/lesson-plans/teacher` | ? | GET /api/engagement/lesson-plans/teacher |
| GET | `/api/engagement/lesson-plans/{planId}` | ? | GET /api/engagement/lesson-plans/:planId |
| PUT | `/api/engagement/lesson-plans/{planId}` | ? | PUT /api/engagement/lesson-plans/:planId |
| GET | `/api/engagement/profile/{learnerId}` | ? | GET /api/engagement/profile/:learnerId |
| GET | `/api/engagement/quests/chapter/{questId}` | ? | GET /api/engagement/quests/chapter/:questId |
| POST | `/api/engagement/quests/complete` | ? | POST /api/engagement/quests/complete |
| GET | `/api/engagement/quests/progress/{learnerId}` | ? | GET /api/engagement/quests/progress/:learnerId |
| POST | `/api/engagement/quests/start` | ? | POST /api/engagement/quests/start |
| GET | `/api/engagement/quests/worlds` | ? | GET /api/engagement/quests/worlds |
| GET | `/api/engagement/quests/worlds/{slug}` | ? | GET /api/engagement/quests/worlds/:slug |
| GET | `/api/engagement/quests/{worldKey}` | ? | GET /api/engagement/quests/:worldKey |
| POST | `/api/engagement/sel/checkin` | ? | POST /api/engagement/sel/checkin |
| GET | `/api/engagement/sel/checkins/{learnerId}` | ? | GET /api/engagement/sel/checkins/:learnerId |
| GET | `/api/engagement/sel/exercises/{emotion}` | ? | GET /api/engagement/sel/exercises/:emotion |
| POST | `/api/engagement/shop/equip` | ? | POST /api/engagement/shop/equip |
| GET | `/api/engagement/shop/inventory/{learnerId}` | ? | GET /api/engagement/shop/inventory/:learnerId |
| GET | `/api/engagement/shop/items` | ? | GET /api/engagement/shop/items |
| POST | `/api/engagement/shop/purchase` | ? | POST /api/engagement/shop/purchase |
| POST | `/api/engagement/siblings/link` | ? | POST /api/engagement/siblings/link |
| DELETE | `/api/engagement/siblings/unlink` | ? | DELETE /api/engagement/siblings/unlink |
| GET | `/api/engagement/siblings/{learnerId}` | ? | GET /api/engagement/siblings/:learnerId |
| GET | `/api/engagement/siblings/{learnerId}/leaderboard` | ? | GET /api/engagement/siblings/:learnerId/leaderboard |
| POST | `/api/engagement/streak/freeze` | ? | POST /api/engagement/streak/freeze |
| POST | `/api/engagement/streak/update` | ? | POST /api/engagement/streak/update |
| POST | `/api/engagement/xp/award` | ? | POST /api/engagement/xp/award |
| GET | `/health` | ? | Service health probe (root liveness/readiness path) |

## family-svc (74 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/family/activity-feed/{parentId}` | ? | GET /api/family/activity-feed/:parentId |
| POST | `/api/family/collaboration/accept-invite` | ? | POST /api/family/collaboration/accept-invite |
| GET | `/api/family/collaboration/connected-learners` | ? | GET /api/family/collaboration/connected-learners |
| POST | `/api/family/collaboration/invite-parent` | ? | POST /api/family/collaboration/invite-parent |
| GET | `/api/family/collaboration/invite-parent` | ? | GET /api/family/collaboration/invite-parent (teacher's outgo |
| DELETE | `/api/family/collaboration/invite-parent/{id}` | ? | DELETE /api/family/collaboration/invite-parent/:id |
| POST | `/api/family/collaboration/invite-parent/{id}/resend` | ? | POST /api/family/collaboration/invite-parent/:id/resend |
| DELETE | `/api/family/collaboration/invites/{kind}/{id}` | ? | DELETE /api/family/collaboration/invites/:kind/:id |
| POST | `/api/family/collaboration/invites/{kind}/{id}/contribution-opt-out` | ? | POST /api/family/collaboration/invites/:kind/:id/contributio |
| POST | `/api/family/collaboration/invites/{kind}/{id}/resend` | ? | POST /api/family/collaboration/invites/:kind/:id/resend |
| GET | `/api/family/collaboration/pending-invites` | ? | GET /api/family/collaboration/pending-invites |
| GET | `/api/family/collaboration/{learnerId}/brain/caregiver` | ? | GET /api/family/collaboration/:learnerId/brain/caregiver |
| GET | `/api/family/collaboration/{learnerId}/brain/teacher` | ? | GET /api/family/collaboration/:learnerId/brain/teacher |
| GET | `/api/family/collaboration/{learnerId}/brain/therapist` | ? | GET /api/family/collaboration/:learnerId/brain/therapist |
| GET | `/api/family/collaboration/{learnerId}/contributions` | ? | GET /api/family/collaboration/:learnerId/contributions |
| POST | `/api/family/collaboration/{learnerId}/insight` | ? | POST /api/family/collaboration/:learnerId/insight |
| POST | `/api/family/collaboration/{learnerId}/invite/caregiver` | ? | POST /api/family/collaboration/:learnerId/invite/caregiver |
| POST | `/api/family/collaboration/{learnerId}/invite/teacher` | ? | POST /api/family/collaboration/:learnerId/invite/teacher |
| POST | `/api/family/collaboration/{learnerId}/invite/therapist` | ? | POST /api/family/collaboration/:learnerId/invite/therapist |
| DELETE | `/api/family/collaboration/{learnerId}/member/{memberId}` | ? | DELETE /api/family/collaboration/:learnerId/member/:memberId |
| GET | `/api/family/collaboration/{learnerId}/members` | ? | GET /api/family/collaboration/:learnerId/members |
| GET | `/api/family/compliance/disclosures/{learnerId}` | ? |  |
| GET | `/api/family/consent` | ? |  |
| POST | `/api/family/consent` | ? |  |
| GET | `/api/family/data-export/{learnerId}` | ? | GET /api/family/data-export/:learnerId |
| GET | `/api/family/health` | ? | GET /api/family/health |
| GET | `/api/family/iep-goals` | ? | GET /api/family/iep-goals |
| GET | `/api/family/iep/{learnerId}/dape/activity` | ? | GET /api/family/iep/:learnerId/dape/activity |
| GET | `/api/family/iep/{learnerId}/dape/profile` | ? | GET /api/family/iep/:learnerId/dape/profile |
| GET | `/api/family/iep/{learnerId}/dape/progress` | ? | GET /api/family/iep/:learnerId/dape/progress |
| GET | `/api/family/iep/{learnerId}/documents` | ? | GET /api/family/iep/:learnerId/documents |
| GET | `/api/family/iep/{learnerId}/goals` | ? | GET /api/family/iep/:learnerId/goals |
| GET | `/api/family/iep/{learnerId}/goals/{goalId}` | ? | GET /api/family/iep/:learnerId/goals/:goalId |
| GET | `/api/family/iep/{learnerId}/profile` | ? | GET /api/family/iep/:learnerId/profile |
| GET | `/api/family/iep/{learnerId}/progress` | ? | GET /api/family/iep/:learnerId/progress |
| GET | `/api/family/iep/{learnerId}/report` | ? | GET /api/family/iep/:learnerId/report |
| PUT | `/api/family/inbox/{notificationId}/dismiss` | ? | PUT /api/family/inbox/:notificationId/dismiss |
| PUT | `/api/family/inbox/{notificationId}/read` | ? | PUT /api/family/inbox/:notificationId/read |
| GET | `/api/family/inbox/{parentId}` | ? | GET /api/family/inbox/:parentId |
| GET | `/api/family/interests/{learnerId}` | ? | GET /api/family/interests/:learnerId |
| POST | `/api/family/interests/{learnerId}` | ? | POST /api/family/interests/:learnerId |
| DELETE | `/api/family/interests/{learnerId}/{signalId}` | ? | DELETE /api/family/interests/:learnerId/:signalId |
| POST | `/api/family/internal/speech-buddy/consent/verify` | ? | POST /api/family/internal/speech-buddy/consent/verify |
| POST | `/api/family/language-profile/{learnerId}` | ? | POST /api/family/language-profile/:learnerId |
| GET | `/api/family/language-profile/{learnerId}` | ? | GET /api/family/language-profile/:learnerId |
| POST | `/api/family/language-profile/{learnerId}/coughdrop-sync` | ? | POST /api/family/language-profile/:learnerId/coughdrop-sync |
| GET | `/api/family/language-profile/{learnerId}/coughdrop-sync/status` | ? | GET /api/family/language-profile/:learnerId/coughdrop-sync/s |
| GET | `/api/family/learner-settings/{learnerId}` | ? | GET /api/family/learner-settings/:learnerId |
| PUT | `/api/family/learner-settings/{learnerId}` | ? | PUT /api/family/learner-settings/:learnerId |
| GET | `/api/family/milestones/{learnerId}` | ? | GET /api/family/milestones/:learnerId |
| GET | `/api/family/observations` | ? | GET /api/family/observations |
| POST | `/api/family/observations` | ? | POST /api/family/observations |
| PATCH | `/api/family/observations/{id}` | ? | PATCH /api/family/observations/:id |
| GET | `/api/family/recommendations/{learnerId}` | ? | GET /api/family/recommendations/:learnerId |
| GET | `/api/family/recommendations/{learnerId}/conflicts` | ? | GET /api/family/recommendations/:learnerId/conflicts |
| GET | `/api/family/recommendations/{learnerId}/history` | ? | GET /api/family/recommendations/:learnerId/history |
| POST | `/api/family/recommendations/{learnerId}/{recId}/respond` | ? | POST /api/family/recommendations/:learnerId/:recId/respond |
| GET | `/api/family/speech-buddy/consent/{learnerId}` | ? | GET /api/family/speech-buddy/consent/:learnerId |
| POST | `/api/family/speech-buddy/consent/{learnerId}` | ? | POST /api/family/speech-buddy/consent/:learnerId |
| POST | `/api/family/speech-buddy/consent/{learnerId}/revoke` | ? | POST /api/family/speech-buddy/consent/:learnerId/revoke |
| GET | `/api/family/streaks/{learnerId}` | ? | GET /api/family/streaks/:learnerId |
| POST | `/api/family/suggestions` | ? |  |
| GET | `/api/family/summary/{parentId}` | ? | GET /api/family/summary/:parentId |
| POST | `/api/family/teacher-insights` | ? | POST /api/family/teacher-insights |
| GET | `/api/family/teacher/whats-working/{learnerId}` | ? | GET /api/family/teacher/whats-working/:learnerId |
| GET | `/api/family/therapy-goals` | ? | GET /api/family/therapy-goals |
| POST | `/api/family/therapy-goals` | ? | POST /api/family/therapy-goals |
| POST | `/api/family/therapy-sessions` | ? | POST /api/family/therapy-sessions |
| POST | `/api/family/transition/{learnerId}` | ? | POST /api/family/transition/:learnerId |
| GET | `/api/family/transition/{learnerId}` | ? | GET /api/family/transition/:learnerId |
| GET | `/api/family/whats-working/{learnerId}` | ? | GET /api/family/whats-working/:learnerId |
| POST | `/api/family/whats-working/{learnerId}` | ? | POST /api/family/whats-working/:learnerId |
| GET | `/api/teacher/roster` | ? | GET /api/teacher/roster |
| GET | `/health` | ? | GET /health |

## i18n-svc (8 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/i18n/content/{contentId}/{locale}` | ? | Look up a localized content payload for a given content id |
| GET | `/api/i18n/detect` | ? | Detect best-matching locale from the Accept-Language header |
| GET | `/api/i18n/health` | ? | Service health probe |
| GET | `/api/i18n/locales` | ? | List supported locales and human-readable names |
| GET | `/api/i18n/translations/{locale}` | ? | Get all translation keys for a locale |
| GET | `/api/i18n/translations/{locale}/{namespace}` | ? | Get translations scoped to a specific namespace |
| GET | `/health` | ? |  |
| GET | `/healthz` | ? |  |

## identity-svc (187 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/.well-known/openid-configuration` | ? |  |
| POST | `/__governance/erase` | ? |  |
| POST | `/__governance/export` | ? |  |
| POST | `/api/admin/create-district` | ? |  |
| POST | `/api/admin/create-team-member` | ? |  |
| GET | `/api/admin/district-invites` | ? |  |
| POST | `/api/admin/district-invites/{id}/resend` | ? |  |
| POST | `/api/admin/district-invites/{id}/revoke` | ? |  |
| POST | `/api/admin/impersonate` | ? |  |
| POST | `/api/admin/impersonate/end` | ? | POST /api/admin/impersonate/end |
| GET | `/api/admin/learners` | ? | GET /api/admin/learners |
| GET | `/api/admin/learners/{id}` | ? | GET /api/admin/learners/:id |
| POST | `/api/admin/pilots` | ? |  |
| GET | `/api/admin/staff` | ? |  |
| POST | `/api/admin/staff` | ? |  |
| POST | `/api/admin/staff/{id}/deactivate` | ? |  |
| POST | `/api/admin/staff/{id}/reactivate` | ? |  |
| POST | `/api/admin/staff/{id}/reset-password` | ? |  |
| GET | `/api/admin/stats` | ? | GET /api/admin/stats |
| GET | `/api/admin/tenants` | ? | GET /api/admin/tenants |
| GET | `/api/admin/tenants/{id}` | ? | GET /api/admin/tenants/:id |
| PUT | `/api/admin/tenants/{id}` | ? | PUT /api/admin/tenants/:id |
| GET | `/api/admin/tenants/{tenantId}/flags` | auth |  |
| PATCH | `/api/admin/tenants/{tenantId}/flags/{flagKey}` | auth |  |
| GET | `/api/admin/users` | ? | GET /api/admin/users |
| GET | `/api/admin/users/{id}` | ? | GET /api/admin/users/:id |
| PUT | `/api/admin/users/{id}` | ? | PUT /api/admin/users/:id |
| DELETE | `/api/admin/users/{id}` | ? | DELETE /api/admin/users/:id |
| POST | `/api/admin/users/{id}/reactivate` | ? | POST /api/admin/users/:id/reactivate |
| POST | `/api/admin/users/{id}/reset-password` | ? | POST /api/admin/users/:id/reset-password |
| GET | `/api/admin/users/{userId}/roles` | ? |  |
| POST | `/api/admin/users/{userId}/roles` | ? |  |
| DELETE | `/api/admin/users/{userId}/roles/{role}` | ? |  |
| POST | `/api/auth/accept-invite` | ? |  |
| DELETE | `/api/auth/account` | ? |  |
| POST | `/api/auth/admin-login` | ? |  |
| POST | `/api/auth/discover` | ? |  |
| POST | `/api/auth/district-login` | ? |  |
| POST | `/api/auth/forgot-password` | ? |  |
| POST | `/api/auth/google` | ? |  |
| GET | `/api/auth/health` | ? |  |
| GET | `/api/auth/invite/{token}` | ? |  |
| DELETE | `/api/auth/learner/{learnerId}` | ? |  |
| POST | `/api/auth/login` | ? |  |
| POST | `/api/auth/logout` | ? |  |
| POST | `/api/auth/mfa/confirm-enable` | ? |  |
| POST | `/api/auth/mfa/disable` | ? |  |
| POST | `/api/auth/mfa/enable` | ? |  |
| POST | `/api/auth/mfa/recovery/regenerate` | ? |  |
| GET | `/api/auth/mfa/recovery/status` | ? |  |
| POST | `/api/auth/mfa/resend` | ? |  |
| GET | `/api/auth/mfa/status` | ? |  |
| POST | `/api/auth/mfa/totp/confirm` | ? |  |
| POST | `/api/auth/mfa/totp/disable` | ? |  |
| POST | `/api/auth/mfa/totp/enroll` | ? |  |
| GET | `/api/auth/mfa/webauthn/credentials` | ? |  |
| PATCH | `/api/auth/mfa/webauthn/credentials/{id}` | ? |  |
| DELETE | `/api/auth/mfa/webauthn/credentials/{id}` | ? |  |
| POST | `/api/auth/mfa/webauthn/login/options` | ? |  |
| POST | `/api/auth/mfa/webauthn/login/verify` | ? |  |
| POST | `/api/auth/mfa/webauthn/register/options` | ? |  |
| POST | `/api/auth/mfa/webauthn/register/verify` | ? |  |
| PUT | `/api/auth/password` | ? |  |
| POST | `/api/auth/pin-login` | ? |  |
| PUT | `/api/auth/profile` | ? |  |
| GET | `/api/auth/public-key` | ? | GET /api/auth/public-key |
| POST | `/api/auth/refresh` | ? |  |
| POST | `/api/auth/register` | ? |  |
| POST | `/api/auth/reset-password` | ? |  |
| PUT | `/api/auth/session/heartbeat` | ? | PUT /api/auth/session/heartbeat |
| POST | `/api/auth/step-up/initiate` | ? |  |
| POST | `/api/auth/step-up/verify` | ? |  |
| POST | `/api/auth/step-up/verify-internal` | ? | POST /api/auth/step-up/verify-internal |
| POST | `/api/auth/verify-mfa` | ? |  |
| GET | `/api/branding/public/{tenantId}` | ? | GET /api/branding/public/:tenantId |
| GET | `/api/consent` | auth |  |
| POST | `/api/consent` | auth |  |
| DELETE | `/api/consent/{id}` | auth |  |
| GET | `/api/curriculum/districts/by-zip` | ? |  |
| GET | `/api/curriculum/districts/search` | ? |  |
| GET | `/api/curriculum/lookup` | ? |  |
| GET | `/api/district/activity` | ? | GET /api/district/activity |
| GET | `/api/district/activity/export` | ? | GET /api/district/activity/export |
| GET | `/api/district/activity/verify` | ? | GET /api/district/activity/verify |
| GET | `/api/district/admins` | ? | GET /api/district/admins |
| POST | `/api/district/admins` | ? | POST /api/district/admins |
| PUT | `/api/district/admins/force-mfa` | ? | PUT /api/district/admins/force-mfa |
| DELETE | `/api/district/admins/invites/{id}` | ? | DELETE /api/district/admins/invites/:id |
| POST | `/api/district/admins/invites/{id}/resend` | ? | POST /api/district/admins/invites/:id/resend |
| GET | `/api/district/admins/mfa-stats` | ? | GET /api/district/admins/mfa-stats |
| POST | `/api/district/admins/{id}/deactivate` | ? | POST /api/district/admins/:id/deactivate |
| POST | `/api/district/admins/{id}/reactivate` | ? | POST /api/district/admins/:id/reactivate |
| POST | `/api/district/admins/{id}/reset-password` | ? | POST /api/district/admins/:id/reset-password |
| GET | `/api/district/analytics/cohorts` | ? | GET /api/district/analytics/cohorts |
| GET | `/api/district/analytics/engagement` | ? | GET /api/district/analytics/engagement |
| GET | `/api/district/analytics/mastery` | ? | GET /api/district/analytics/mastery |
| GET | `/api/district/classrooms` | ? | GET /api/district/classrooms |
| POST | `/api/district/classrooms` | ? | POST /api/district/classrooms |
| GET | `/api/district/families` | ? | GET /api/district/families |
| POST | `/api/district/iep` | ? | POST /api/district/iep |
| GET | `/api/district/iep/evaluations-in-progress` | ? | GET /api/district/iep/evaluations-in-progress |
| GET | `/api/district/iep/learners` | ? | GET /api/district/iep/learners |
| GET | `/api/district/iep/summary` | ? | GET /api/district/iep/summary |
| GET | `/api/district/interventions` | ? | GET /api/district/interventions |
| POST | `/api/district/interventions` | ? | POST /api/district/interventions |
| GET | `/api/district/learners` | ? | GET /api/district/learners |
| GET | `/api/district/learners/{id}` | ? | GET /api/district/learners/:id |
| POST | `/api/district/parents` | ? |  |
| GET | `/api/district/parents` | ? |  |
| POST | `/api/district/parents/bulk` | ? |  |
| DELETE | `/api/district/parents/invites/{id}` | ? |  |
| POST | `/api/district/parents/invites/{id}/resend` | ? |  |
| GET | `/api/district/roster.csv` | ? | GET /api/district/roster.csv |
| GET | `/api/district/schools` | ? | GET /api/district/schools |
| POST | `/api/district/schools` | ? | POST /api/district/schools |
| GET | `/api/district/schools/{id}` | ? | GET /api/district/schools/:id |
| PUT | `/api/district/schools/{id}` | ? | PUT /api/district/schools/:id |
| POST | `/api/district/seats/request` | ? | POST /api/district/seats/request |
| GET | `/api/district/seats/requests` | ? | GET /api/district/seats/requests |
| GET | `/api/district/settings` | ? | GET /api/district/settings |
| PUT | `/api/district/settings` | ? | PUT /api/district/settings |
| POST | `/api/district/settings/branding/logo` | ? | POST /api/district/settings/branding/logo |
| PATCH | `/api/district/settings/complete` | ? |  |
| GET | `/api/district/setup` | ? |  |
| GET | `/api/district/sso` | ? | GET /api/district/sso |
| PUT | `/api/district/sso` | ? | PUT /api/district/sso |
| POST | `/api/district/sso/oidc/test` | ? | POST /api/district/sso/oidc/test |
| GET | `/api/district/staff` | ? | GET /api/district/staff |
| POST | `/api/district/staff` | ? | POST /api/district/staff |
| GET | `/api/district/staff/{id}` | ? | GET /api/district/staff/:id |
| PUT | `/api/district/staff/{id}` | ? | PUT /api/district/staff/:id |
| DELETE | `/api/district/staff/{id}` | ? | DELETE /api/district/staff/:id |
| GET | `/api/district/stats` | ? | GET /api/district/stats |
| GET | `/api/district/tenant` | ? | GET /api/district/tenant |
| GET | `/api/district/usage` | ? | GET /api/district/usage |
| GET | `/api/impersonation/active` | ? |  |
| GET | `/api/impersonation/history` | ? |  |
| POST | `/api/impersonation/start` | ? |  |
| POST | `/api/impersonation/stop` | ? |  |
| GET | `/api/rostering/teacher-grant` | ? |  |
| GET | `/api/school/learners` | ? |  |
| POST | `/api/school/learners` | ? |  |
| GET | `/api/school/learners/{learnerId}` | ? |  |
| POST | `/api/school/parents` | ? |  |
| GET | `/api/school/parents` | ? |  |
| GET | `/api/school/teachers` | ? |  |
| POST | `/api/school/teachers` | ? |  |
| DELETE | `/api/school/teachers/invites/{id}` | ? |  |
| GET | `/api/sso/oidc/{slug}/callback` | ? |  |
| GET | `/api/sso/oidc/{slug}/login` | ? |  |
| POST | `/api/sso/saml/{slug}/acs` | ? | POST /api/sso/saml/:slug/acs |
| GET | `/api/sso/saml/{slug}/login` | ? | GET /api/sso/saml/:slug/login |
| GET | `/api/sso/saml/{slug}/metadata` | ? | GET /api/sso/saml/:slug/metadata |
| GET | `/api/sso/saml/{slug}/slo` | ? | GET /api/sso/saml/:slug/slo |
| POST | `/api/sso/saml/{slug}/slo` | ? | POST /api/sso/saml/:slug/slo |
| GET | `/api/users/learners` | auth |  |
| POST | `/api/users/learners` | auth |  |
| PUT | `/api/users/learners/{learnerId}` | auth |  |
| GET | `/api/users/me` | auth |  |
| POST | `/api/users/me/avatar` | auth |  |
| DELETE | `/api/users/me/avatar` | auth |  |
| GET | `/api/users/me/flags` | auth |  |
| PATCH | `/api/users/me/timezone` | auth |  |
| GET | `/health` | ? |  |
| GET | `/healthz` | ? |  |
| POST | `/internal/roster/users/deactivate` | ? | POST /internal/roster/users/deactivate |
| POST | `/internal/roster/users/upsert` | ? | POST /internal/roster/users/upsert |
| GET | `/oidc/authorize` | ? |  |
| GET | `/oidc/jwks.json` | ? |  |
| POST | `/oidc/rotate` | ? |  |
| POST | `/oidc/token` | ? |  |
| GET | `/oidc/userinfo` | ? |  |
| GET | `/scim/v2/Groups` | ? | GET /scim/v2/Groups |
| POST | `/scim/v2/Groups` | ? |  |
| GET | `/scim/v2/Groups/{id}` | ? | GET /scim/v2/Groups/:id |
| PATCH | `/scim/v2/Groups/{id}` | ? |  |
| PUT | `/scim/v2/Groups/{id}` | ? |  |
| DELETE | `/scim/v2/Groups/{id}` | ? |  |
| GET | `/scim/v2/ResourceTypes` | ? | GET /scim/v2/ResourceTypes |
| GET | `/scim/v2/Schemas` | ? | GET /scim/v2/Schemas |
| GET | `/scim/v2/ServiceProviderConfig` | ? | GET /scim/v2/ServiceProviderConfig |
| GET | `/scim/v2/Users` | ? | GET /scim/v2/Users |
| POST | `/scim/v2/Users` | ? | POST /scim/v2/Users |
| GET | `/scim/v2/Users/{id}` | ? | GET /scim/v2/Users/:id |
| PUT | `/scim/v2/Users/{id}` | ? | PUT /scim/v2/Users/:id |
| PATCH | `/scim/v2/Users/{id}` | ? | PATCH /scim/v2/Users/:id |
| DELETE | `/scim/v2/Users/{id}` | ? | DELETE /scim/v2/Users/:id |

## integrations-svc (16 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/api/integrations/connect` | ? | Establish a non-OAuth connection (or finalize a manual one) |
| GET | `/api/integrations/connection/{connectionId}` | ? | Fetch a single connection by id (credentials redacted) |
| GET | `/api/integrations/connections/{tenantId}` | ? | List all integration connections for a tenant |
| GET | `/api/integrations/connectors` | ? | List all available integration connectors |
| GET | `/api/integrations/connectors/{connectorId}` | ? | Get connector metadata by id |
| DELETE | `/api/integrations/disconnect/{connectionId}` | ? | Mark a connection as disconnected and clear stored credentia |
| GET | `/api/integrations/health` | ? | Service health probe |
| GET | `/api/integrations/oauth/callback` | ? | OAuth provider redirect target — always responds 302 |
| GET | `/api/integrations/oauth/{connectorId}/authorize` | ? | Build the OAuth authorization URL for a connector |
| GET | `/api/integrations/roster-mappings/{connectionId}` | ? | List external→internal roster id mappings for a connection |
| GET | `/api/integrations/sync-logs/{connectionId}` | ? | List recent sync log entries for a connection |
| POST | `/api/integrations/sync/{connectionId}` | ? | Kick off a sync (full or incremental) on a connection |
| GET | `/api/integrations/sync/{syncId}/status` | ? | Get a single sync log entry |
| POST | `/api/integrations/waitlist` | ? | Join the early-access waitlist for a connector that is not y |
| GET | `/api/integrations/waitlist` | ? | List waitlist signups for the caller's tenant (or all, for p |
| GET | `/health` | ? |  |

## learning-svc (18 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/__governance/erase` | ? |  |
| POST | `/__governance/export` | ? |  |
| GET | `/api/learning/assignments` | ? |  |
| POST | `/api/learning/assignments` | ? |  |
| POST | `/api/learning/gradebook/update` | ? | Upsert a single gradebook skill |
| GET | `/api/learning/gradebook/{learnerId}` | ? | Fetch gradebook entries for a learner |
| GET | `/api/learning/health` | ? | Service health probe |
| GET | `/api/learning/path/{learnerId}/{subject}` | ? | Get (or initialize) a subject learning path |
| POST | `/api/learning/path/{learnerId}/{subject}/advance` | ? | Advance a learner along their subject learning path |
| POST | `/api/learning/path/{learnerId}/{subject}/init` | ? | Initialize a subject learning path |
| POST | `/api/learning/path/{learnerId}/{subject}/refresh-topics` | ? | Refresh a learning path's topic sequence from the curriculum |
| POST | `/api/learning/sessions` | ? | Start a learning session |
| GET | `/api/learning/sessions` | ? | List recent sessions for a learner |
| GET | `/api/learning/sessions/{learnerId}/stream` | ? |  |
| GET | `/api/learning/sessions/{sessionId}` | ? | Get a single learning session including its stage plan |
| POST | `/api/learning/sessions/{sessionId}/complete` | ? | Complete a learning session |
| POST | `/api/learning/surface-telemetry` | ? |  |
| GET | `/health` | ? | Service health probe (root) |

## research-svc (7 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/research/cohorts` | ? | List learner cohorts with counts |
| GET | `/api/research/export/anonymized` | ? | Download an anonymized research dataset |
| GET | `/api/research/health` | ? | Service health probe |
| GET | `/api/research/metrics/engagement` | ? | Aggregate engagement metrics for the configured period |
| GET | `/api/research/metrics/mastery` | ? | Aggregate mastery metrics with per-subject breakdown |
| GET | `/api/research/reports` | ? | List saved research reports |
| GET | `/health` | ? |  |

## status-page-svc (26 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/status/health` | ? | Service health probe |
| GET | `/api/status/incidents` | ? | List active and recent incidents |
| POST | `/api/status/incidents` | ? | Open a new incident (admin only) |
| GET | `/api/status/ops-alerts-outbox` | ? | Aggregate ops-alerts outbox state across services |
| GET | `/api/status/overview` | ? | Aggregated health snapshot across all monitored services |
| GET | `/api/status/service/{serviceName}` | ? | Per-service health probe result |
| GET | `/api/status/uptime` | ? | Aggregate uptime over a fixed period |
| GET | `/api/statuspage/components` | ? |  |
| POST | `/api/statuspage/components` | ? |  |
| PATCH | `/api/statuspage/components/{id}` | ? |  |
| DELETE | `/api/statuspage/components/{id}` | ? |  |
| GET | `/api/statuspage/incidents` | ? |  |
| POST | `/api/statuspage/incidents` | ? |  |
| GET | `/api/statuspage/incidents/{id}` | ? |  |
| PATCH | `/api/statuspage/incidents/{id}` | ? |  |
| POST | `/api/statuspage/incidents/{id}/updates` | ? |  |
| GET | `/api/statuspage/maintenances` | ? |  |
| POST | `/api/statuspage/maintenances` | ? |  |
| PATCH | `/api/statuspage/maintenances/{id}` | ? |  |
| GET | `/api/statuspage/public/summary` | ? |  |
| GET | `/api/statuspage/rss` | ? |  |
| GET | `/api/statuspage/subscribers` | ? |  |
| POST | `/api/statuspage/subscribers` | ? |  |
| DELETE | `/api/statuspage/subscribers/{id}` | ? |  |
| GET | `/api/statuspage/updates` | ? |  |
| GET | `/health` | ? | Service health probe (root) |

## tutor-svc (48 routes)

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/ef/best-window/{learnerId}` | auth |  |
| POST | `/api/ef/breakdown` | auth |  |
| POST | `/api/ef/breakdown/{id}/step/{stepId}/complete` | auth |  |
| GET | `/api/ef/breakdown/{learnerId}/{taskId}` | auth |  |
| POST | `/api/ef/session-outcome` | auth |  |
| GET | `/api/tutor/agent/memories/{learnerId}` | ? | GET /api/tutor/agent/memories/:learnerId |
| DELETE | `/api/tutor/agent/memories/{learnerId}/{memoryId}` | ? | DELETE /api/tutor/agent/memories/:learnerId/:memoryId |
| POST | `/api/tutor/agent/session/open` | ? | POST /api/tutor/agent/session/open |
| POST | `/api/tutor/agent/session/{sessionId}/close` | ? | POST /api/tutor/agent/session/:sessionId/close |
| POST | `/api/tutor/agent/session/{sessionId}/turn` | ? | POST /api/tutor/agent/session/:sessionId/turn |
| POST | `/api/tutor/recommendation-candidates` | ? |  |
| POST | `/api/tutor/session/start` | ? | POST /api/tutor/session/start |
| GET | `/api/tutor/session/{sessionId}` | ? | GET /api/tutor/session/:sessionId |
| POST | `/api/tutor/session/{sessionId}/co-learn` | ? | POST /api/tutor/session/:sessionId/co-learn |
| POST | `/api/tutor/session/{sessionId}/complete` | ? | POST /api/tutor/session/:sessionId/complete |
| POST | `/api/tutor/session/{sessionId}/message` | ? | POST /api/tutor/session/:sessionId/message |
| GET | `/api/tutor/sessions/{learnerId}` | ? | GET /api/tutor/sessions/:learnerId |
| POST | `/api/tutor/surface-submit` | ? |  |
| POST | `/api/tutor/{tutorKey}/surface-beats` | ? |  |
| GET | `/api/tutors` | ? | GET /api/tutors |
| GET | `/api/tutors/active/{userId}` | ? | GET /api/tutors/active/:userId |
| GET | `/api/tutors/catalog` | ? | GET /api/tutors/catalog |
| GET | `/api/tutors/curriculum/learner/{learnerId}` | ? | GET /api/tutors/curriculum/learner/:learnerId |
| GET | `/api/tutors/curriculum/learner/{learnerId}/active` | ? | GET /api/tutors/curriculum/learner/:learnerId/active |
| GET | `/api/tutors/curriculum/mine` | ? | GET /api/tutors/curriculum/mine |
| POST | `/api/tutors/curriculum/parse-preview` | ? | POST /api/tutors/curriculum/parse-preview |
| POST | `/api/tutors/curriculum/upload` | ? | POST /api/tutors/curriculum/upload |
| DELETE | `/api/tutors/curriculum/{id}` | ? | DELETE /api/tutors/curriculum/:id |
| GET | `/api/tutors/entitlements/{learnerId}` | ? | GET /api/tutors/entitlements/:learnerId |
| GET | `/api/tutors/health` | ? | GET /api/tutors/health |
| GET | `/api/tutors/homework/learner/{learnerId}` | ? | GET /api/tutors/homework/learner/:learnerId |
| GET | `/api/tutors/homework/parent/{parentId}` | ? | GET /api/tutors/homework/parent/:parentId |
| POST | `/api/tutors/homework/session/start` | ? | POST /api/tutors/homework/session/start |
| POST | `/api/tutors/homework/session/{sessionId}/complete` | ? | POST /api/tutors/homework/session/:sessionId/complete |
| POST | `/api/tutors/homework/session/{sessionId}/message` | ? | POST /api/tutors/homework/session/:sessionId/message |
| GET | `/api/tutors/homework/session/{sessionId}/state` | ? | GET /api/tutors/homework/session/:sessionId/state |
| POST | `/api/tutors/homework/upload` | ? | POST /api/tutors/homework/upload |
| GET | `/api/tutors/homework/{assignmentId}` | ? | GET /api/tutors/homework/:assignmentId |
| POST | `/api/tutors/subscribe` | ? | POST /api/tutors/subscribe |
| POST | `/api/tutors/subscribe-bundle` | ? | POST /api/tutors/subscribe-bundle |
| POST | `/api/tutors/unsubscribe` | ? | POST /api/tutors/unsubscribe |
| GET | `/api/tutors/version` | ? |  |
| GET | `/api/tutors/{tutorKey}` | ? | GET /api/tutors/:tutorKey |
| POST | `/api/tutors/{tutorKey}/plan` | ? | POST /api/tutors/:tutorKey/plan |
| GET | `/health` | ? | GET /health |
| POST | `/speech-buddy/sessions` | ? | POST /speech-buddy/sessions |
| POST | `/speech-buddy/sessions/{id}/end` | ? | POST /speech-buddy/sessions/:id/end |
| POST | `/speech-buddy/sessions/{id}/turn` | ? | POST /speech-buddy/sessions/:id/turn |

