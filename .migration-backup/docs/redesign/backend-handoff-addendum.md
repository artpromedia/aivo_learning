# Aivo redesign: backend handoff addendum (C1–C9)

Received from the frontend team (Devin) after B1–B4. Kept here verbatim in substance so backend work and its response (`backend-handoff-response.md`) can cite it.

**Base and ownership.** Base `main` @ `4734b0db8`; frontend patches uncommitted pending review. Backend owns `services/**`, `packages/db/**`, `infra/**` and wire schemas; `apps/**` is not edited. A changed shape is published with a server-produced fixture payload per route in `backend-handoff-response.md`.

**Default rules for every new or changed route** (per `docs/backend-redteam-2026-10-29/CLAUDE-CODE-HANDOFF.md`):
- Tenant and actor derived from the session, never client-sent.
- Typed 403/404 codes; fail closed with `503 temporarily_unavailable`, never an empty-success `[]`.
- Cursor pagination (`cursor`, `limit`, `nextCursor`).
- Every read returns `readAt`, plus `sourceAsOf` where derived.
- Mutations return a server-issued OperationReceipt `{ operationId, actor:{id,displayName}, at, result, auditStatus, auditRef }`.
- Privileged mutations enforce step-up on the server.

| # | Item | Service | Priority |
|---|---|---|---|
| C1 | Read-state contract: empty vs not configured vs failed on list reads | admin/mobile list endpoints | P1 |
| C2 | OperationReceipt on admin mutations | admin-svc, identity-svc, data-governance-svc, billing | P1 |
| C3 | Server-side step-up on privileged mutations not yet gated | admin-svc, commercial, identity-svc | P1 |
| C4 | Platform Admin Settings: typed per-resource read results | admin-svc settings | P1 |
| C5 | Freshness metadata (`readAt`/`sourceAsOf`) on district/school reads | admin-svc, identity-svc, reports-svc | P2 |
| C6 | Platform Admin console read gaps | admin-svc and owners | P2 |
| C7 | District/School admin read gaps | identity-svc, admin-svc, family-svc | P2 |
| C8 | Mobile read/write gaps | family-svc, learning-svc, identity-svc | P2 |
| C9 | Dev/non-prod fixtures for registry, readiness and trace reads | admin-svc, ai-svc | P3 |

## C1. Read-state contract (P1)
List reads return `[]` both for a real empty list and when unwired/unconfigured/failed. Ask: `{ items: [], state: "empty" }` when confirmed empty; `{ state: "not_configured", reason }` when not set up; `503 temporarily_unavailable` when the read failed.
- District lists (schools, learners, staff, families, classrooms) return `[]` for empty and for unwired services.
- Invitation counts: absent counts become `0`; return an explicit count or omit it with `state`.
- School staff: `SchoolStaffPageWire.pendingInvites` optional; always return `pendingInvites: []` on offset 0 (G2).
- School notification settings: add `channelConfigured: boolean` (G3).
- Mobile BrainInsights: success without `evidence` maps to `[]`; return a typed P05 evidence DTO with explicit `evidence: []` or a reason.
- Mobile listTeacherCalendar: fallbacks return `[]` on failure; return 503.
- Mobile getLearnerLevels: add `reason: "not_placed" | "not_configured"`.
- Mobile ParentSupportRequests: missing/non-array preview field reads as "no rows"; make it required or add a per-field error.
- Mobile PortfolioEntries: return 503 on failure, never `null`.

## C2. OperationReceipt on mutations (P1)
| Mutation | Service / route | Returns today |
|---|---|---|
| Platform config apply / rollback | admin-svc `routes/platform-config.ts` | `{version}`; schedule endpoint if scheduling is wanted |
| Collaboration limits PUT | `enterprise-contracts/:contractId/collaboration-limits` | provisioned caps; audit can fail independently; no reason/reference/effective-date persistence |
| Email retry | admin-svc `routes/settings.ts` | `{email}`, requeues the same record; no superseded record, reason or reference |
| Export job create | data-governance-svc `routes/export-jobs.ts` | `{id}`; audit emission async |
| District/school admin mutations (staff, invitations, curriculum policy, school settings) | identity-svc / admin-svc | `{success}`; curriculum policy also needs `version` + `operationId` |
| Provider registry publish, quote issue/authorize | admin-svc / commercial | no receipt |

## C3. Server-side step-up (P1)
Provider registry create/publish; lead deal quote issue/authorize; school-admin revoke (staff/learner access); collaboration limits PUT (currently `billing.manage` only).

## C4. Platform Admin Settings typed reads (P1)
Sessions, API keys, webhooks and notification-preference readers turn failures into `[]`. Each returns 503 on failure plus `readAt`. Optional `roleDisplayKey` on profile.

## C5. Freshness metadata (P2)
Add `readAt` (+ `sourceAsOf` for derived data) to district reads: schools, learners, staff, families, classrooms, usage, readiness, corrections, measurement, activity; and the school-admin equivalents.

## C6. Platform Admin console gaps (P2)
| Console | Gap | Need |
|---|---|---|
| AI costs | `GET /api/admin-svc/platform/ai-costs`: tenant summaries + recent sample only | cursor/search/type filters; full-window spend by model family; model registry/version mutation contract |
| Moderation | `GET /api/admin-svc/moderation` page/perPage only | cursor + `q` + sort; global incident totals |
| Audit log | no tenant/result params; no per-event receipt; missing `outcome` | `tenantId`, `result` filters; always `outcome`; per-event receipt link |
| Audit verify | `GET /api/admin-svc/audit-log/verify` not in PA allowlist | confirm exposable to platform staff |
| Compliance | `/compliance/controls` no category/evidence filters, vendor-risk, vulnerability | filters; vendor/vulnerability API + authz policy |
| Exports | 100-job scoped list | cursor + status/dataset filters |
| Emails | no template filter/sort, no daily aggregate | template filter/sort; daily aggregate |
| Impersonation | no history total/cursor | cursor history + snapshot total |
| Support-view state | consent read not proxied; no revocation history | operator-scoped consent/revocation read |
| Integrations | no per-tenant drill-down; freshness optional | tenant-scoped detail; required freshness |
| Item bank | no summary | draft/review/approved summary |
| Jobs | run lifecycle only "requested" | explicit run lifecycle states |
| Leads | no assigned-to-me total | per-owner/filter total |
| Notifications | no exact unread count > 50 | unread-count endpoint |
| Pad waitlist | no server search/filter | search/filter |
| Privacy jobs | no global list | permission-scoped cursor list |
| Privacy requests | no KPI summary/search/cursor | summary + search + cursor |
| Privacy detail | not-found vs unavailable | typed 404 |
| Provision | no read-only operator role | view-only grant + read contract |
| Security | "Resolved (90 days)" window undefined | server count with explicit range |
| Status | no public-page preview | preview read |
| Support | `?record=` deep-link auth | authorized case-detail read (typed 404/403/503) |
| Deployments | no search/cursor; raw JSON config | search/cursor; typed config schema |
| Deployment detail | no audit history / device signal | audit history; device signal with provenance |
| Tutor ops / detail / trace | no outcome aggregates or lifecycle audit history; typed not-found | aggregates; lifecycle audit; typed 404 |
| Learning evidence | = B1 | |

## C7. District / School admin gaps (P2)
| Area | Gap | Need |
|---|---|---|
| Staff | no MFA or dormant fields; no deactivate endpoint | `mfaEnrolled`, `lastActiveAt`/dormant; `POST …/staff/:id/deactivate` (step-up + receipt) |
| Staff KPI | total includes deactivated | `activeTotal` (G4) |
| Families | no total | `total` |
| Classrooms | teacher ids only; no capacity | `teacher:{id,displayName}`; `capacity` (G1) |
| Learner grade filter | derived from returned page | district grade-options endpoint |
| Activity | no search/filter, cursor or total | `q`, filters, cursor, total |
| Receipts index | = B2 | |
| School home primary action | = B4 | |

## C8. Mobile gaps (P2)
| Screen | Gap | Need |
|---|---|---|
| Settings (staff/caregiver) | no profile read | `GET /me/profile` (name, email) |
| TherapistGoals | no goal-write API | goal create/update (+ receipt) |
| Messages | no offline outbox contract; no weekly highlights | idempotency-keyed send with delivery status; learner-scoped weekly summary |
| TeacherCalendar | date-only events | time, duration, location |
| TeacherHome | no ranked today queue | = B3 |
| WebHandoff | no completion receipt | receipt / completion callback |
| RoleReports | no KPI or PDF export | KPI read + export job |
| TherapistSessions | no conflict/offline replay | session revision + conflict response |
| Classwork | no provider-connection status | `providerConnection: connected|disconnected|unknown` |
| ChangePassword | no stable incorrect-current-password code | typed error code |
| LearnerHome | no step/minute data | step + minutes on mission next-action |
| Parent Privacy | no consent-state read | per-learner consent-state read |
| LearnerDetail / ParentReports | no engagement/trend figures | engagement + trend read (aggregates) |
| Project templates | failure vs empty | per C1 |

## C9. Dev / non-prod fixtures (P3)
Provider registry; model readiness; tutor-ops readiness and traces — populated in local fixture mode.

## Not backend
Signed-in native mobile testing needs approved staging test accounts (parent, learner, teacher, therapist, caregiver), provided by the user.
