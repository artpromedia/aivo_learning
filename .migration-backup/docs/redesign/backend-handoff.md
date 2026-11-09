# Redesign R1–R7 — backend handoff (Claude Code / Codex)

**Copy/paste this file as the backend prompt.** The market-readiness redesign is frontend-only (Devin). Every screen in it was checked against existing routes and services; only the items in §2 need backend work. Everything in §3 is already backed and needs nothing from you.

- Base: `main` @ `4734b0db8`. The frontend redesign is uncommitted until Gate 2 review; these contracts do not depend on it.
- Ownership: you own `services/**`, `packages/db/**`, `infra/**`, wire schemas. Don't edit `apps/**`. If you must diverge from a shape below, publish the final shape in `docs/redesign/backend-handoff-response.md` with a server-produced fixture payload per route; that doc wins over this one.
- Defaults for new routes: follow "Default rules for NEW routes" in `docs/backend-redteam-2026-10-29/CLAUDE-CODE-HANDOFF.md` (session-derived tenant/actor, never client-sent; typed 403/404 codes; fail closed = 503 `temporarily_unavailable`, never empty-success; cursor pagination; audit log on reads of cross-tenant data).
- Until a route exists the frontend stays fail-closed: the screen/link is absent or shows an "unavailable" state — never an invented empty list.

## 1. Priority

| # | Item | Why | Service | Priority |
|---|---|---|---|---|
| B1 | Platform-scoped learner-evidence read | Move the internal "Learner Evidence Dashboard" out of the district console into platform-admin (F05, P1) | admin-svc (or analytics owner) | P1 |
| B2 | Operation-receipt list | `/admin/receipts` index page for district admins | admin-svc | P2 |
| B3 | Teacher "today" ranked queue | Teacher home's single primary action | family-svc | P2 |
| B4 | School attendance exceptions (today) | School-admin home primary action, after roster | reports-svc / learning-svc | P3 (optional) |

## 2. Contracts

### B1 — `GET /api/admin-svc/platform/learning-evidence`
Today: `apps/web/src/app/admin/evidence/page.tsx` and `GET /api/evidence` (web) compute the model in-process from web's `webLearnerEvents` via `buildEvidenceModels` + `buildEvidenceDashboardViewModel` (`apps/web/src/server/services/analytics/`), gated `audit:read`, **tenant-scoped**. platform-admin can't reach it (its BFF allowlist only has `/api/admin-svc/compliance/evidence*`, which is SOC 2 bundles, a different thing).
- Auth: platform staff only (same permission family as other `/platform/*` operator reads); every read audit-logged with operator id and `tenantId` filter.
- Query: `days` (1–400, default 42), optional `tenantId` (omit = all tenants), optional cohort filters `ageBand|profile|inputMethod|locale|deviceClass|context`.
- Response: the existing `EvidenceDashboardVM` shape unchanged (aggregates only, k-threshold suppression already applied, `releaseSha`/`buildNumber`, source-read time distinct from `generatedAt`). No event rows, learner ids or cohort keys.
- Errors: 403 `platform.forbidden`; 503 `temporarily_unavailable` when the event store can't be read.
- Frontend plan: district nav link kept until B1 ships, then removed; PA page `/platform/learning/evidence` reads this route through the PA BFF (allowlist entry added by frontend), fail-closed until it ships. The web `/admin/evidence` route is then restricted to platform staff or removed — tell us which once B1 lands.

### B2 — `GET /admin/receipts`
Today admin-svc has only `GET /admin/receipts/:operationId` and `POST …/:operationId/retry` (`services/admin-svc/src/routes/receipts.ts`). No list, so the customer console can't show an index.
- Auth: session tenant; district admin sees the district, school admin only their school's operations.
- Query: `cursor`, `limit` (≤100, default 25), `status`, `kind`, `actorId`, `from`, `to` (ISO).
- Response: `{ items: Array<{ operationId, kind, status, actor: { id, displayName }, scope: { schoolId? }, createdAt, completedAt|null, retryable }>, nextCursor|null, readAt }` — item fields are the same ones the single-receipt read already returns; `displayName` never an id.
- Errors: 403 typed; 503 fail-closed.

### B3 — `GET /api/family/teacher/today`
Today the teacher home has `GET /api/family/teacher/attention-count` (count only), domain-review list, calendar and students — no ranking. The design needs ONE primary action chosen server-side.
- Auth: teacher/therapist session; only their classes/caseload.
- Response: `{ items: Array<{ kind: "review" | "session" | "iep_task" | "assignment_due", id, learnerId?, title: { key, params }, dueAt|null, reasonKey, target: { route: string, params } }>, readAt }` ranked most-urgent first (overdue IEP task > review past SLA > session starting within 60 min > other). Ranking rule documented in the response doc so the UI can say "why this".
- Errors: 503 fail-closed (UI then shows "Open students" as the primary, never "nothing to do").

### B4 — school attendance exceptions (optional)
The school dashboard has roster health only; attendance exists just as the `attendance-proxy` report in `services/reports-svc/src/registry/school.reports.ts`. If you want attendance as the school-admin primary action, expose a today read (`{ absentUnexplained, lateCount, classesNotTaken, readAt }`, school-scoped). Otherwise we ship roster/attention items as the primary and this can wait.

## 3. Checked — no backend needed

| Screen / behaviour | Existing source |
|---|---|
| Learner "Start: {next step} · {min}" | learning-svc mission (`apps/web/src/lib/api/learner-home.ts`: `MissionNextAction`, `estimatedMinutesRemaining`) |
| District admin primary action | attention items in `apps/web/src/lib/admin-dashboard/district-builders.ts` (IEP overdue, not rostered, …) |
| Parent "next setup step" / today | existing parent home reads |
| Caregiver merged into parent shell | caregiver pages already use the same reads (`getMasteryMap`, `listSessions`) under grant scope (`CaregiverScope`). **Verification ask:** confirm each parent-shell read returns a typed 403 (not 500/empty) for a caregiver without the grant. |
| Names never shown as ids | frontend fallback (`lib/auth/session.ts` name → email → id today); fix is in `@aivo/identity-display` |
| Language switch persists to account | account preference API already used by `LanguageSwitcher` |
| "Book a discovery call" | `POST /api/marketing/enquiry` / `contact` |
| Mobile sign-in order (identity before role) | server already decides the role; picker is presentational |
| `/onboarding`, `/family`, `/admin/compliance` index pages | redirects / link hubs over existing routes |
| Pricing Families/Schools switch, header, home, OG cards, noindex | frontend + existing `AIVO_DEPLOY_ENV` |

Not backend, but blocking verification: signed-in native mobile screens need approved staging parent and learner test accounts (provided by the user, not created by an agent).

---

## 4. Addendum: C1–C9 (from the admin, platform-admin and mobile units)

B1–B4 above are unchanged. Wherever C items overlap them, the B contracts win.


**What this is.** These are the backend and data gaps found while coding the redesigned Platform Admin, District/School Admin and Mobile screens. The frontend never invents data. Until each item below ships, the screen shows an honest **Unavailable** state with Retry, or leaves the control out.

**Companion doc.** This extends `backend-handoff.md` (B1 to B4), which still applies:
- **B1:** `GET /api/admin-svc/platform/learning-evidence`.
- **B2:** `GET /admin/receipts` list.
- **B3:** `GET /api/family/teacher/today`.
- **B4:** school attendance exceptions.

**Base and ownership:**
- Base: `main` @ `4734b0db8`. The frontend patches are uncommitted, pending review.
- You own `services/**`, `packages/db/**`, `infra/**` and the wire schemas. Don't edit `apps/**`.
- If you change a shape below, publish the final shape with a server-produced fixture payload per route in `docs/redesign/backend-handoff-response.md`. Devin will wire the frontend to it.

**Default rules for every new or changed route.** These follow `docs/backend-redteam-2026-10-29/CLAUDE-CODE-HANDOFF.md`:
- **Tenant and actor:** derived from the session; never sent by the client.
- **Errors:** typed 403/404 codes. Fail closed with `503 temporarily_unavailable`, never an empty-success `[]`.
- **Pagination:** cursor based (`cursor`, `limit`, `nextCursor`).
- **Freshness:** every read returns `readAt`, plus `sourceAsOf` where the data is derived.
- **Mutations:** return a server-issued **OperationReceipt**: `{ operationId, actor:{id,displayName}, at, result, auditStatus, auditRef }`.
- **Privileged mutations:** enforce step-up on the server.

### Priority summary

| # | Item | Service | Priority |
|---|---|---|---|
| C1 | Read-state contract: "empty" vs "not configured" vs "failed" on list reads | all list endpoints used by admin/mobile | P1 |
| C2 | OperationReceipt on admin mutations | admin-svc, identity-svc, data-governance-svc, billing | P1 |
| C3 | Server-side step-up on privileged mutations not yet gated | admin-svc, commercial, identity-svc | P1 |
| C4 | Platform Admin Settings: typed per-resource read results | admin-svc (settings) | P1 |
| C5 | Freshness metadata (`readAt`/`asOf`) on district/school reads | admin-svc, identity-svc, reports-svc | P2 |
| C6 | Platform Admin console read gaps (table below) | admin-svc and owners listed | P2 |
| C7 | District/School admin read gaps (table below) | identity-svc, admin-svc, family-svc | P2 |
| C8 | Mobile read/write gaps (table below) | family-svc, learning-svc, identity-svc | P2 |
| C9 | Dev/non-prod fixtures for registry, readiness and trace reads | admin-svc, ai-svc | P3 |

### C1. Read-state contract (P1)

**Problem:** several list reads return `[]` both for a real empty list and when the service is unwired, unconfigured or failed. The UI can't say "none yet" truthfully.

**Ask:** on these reads, return either:
- `{ items: [], state: "empty" }` when the list is confirmed empty;
- `{ state: "not_configured", reason }` when the feature isn't set up;
- `503 temporarily_unavailable` when the read failed.

**Known cases:**
- **District lists (schools, learners, staff, families, classrooms):** these return `[]` for empty *and* for unwired services.
- **Invitation counts:** absent counts become `0`. Always return an explicit count or omit it with `state`.
- **School staff:** `SchoolStaffPageWire.pendingInvites` is optional. Always return `pendingInvites: []` on offset 0 (G2).
- **School notification settings:** add `channelConfigured: boolean` so "email channel not configured" is distinguishable from "nothing to configure" (G3).
- **Mobile `BrainInsights`:** a successful response without `evidence` is mapped to `[]`. Return a typed P05 evidence DTO with explicit `evidence: []` or a reason.
- **Mobile `listTeacherCalendar`:** shared fallbacks return `[]` on failure. Return 503 instead.
- **Mobile `getLearnerLevels`:** add `reason: "not_placed" | "not_configured"` so the two cases can be told apart.
- **Mobile `ParentSupportRequests`:** a missing or non-array preview field in a successful response reads as "no rows". Make the field required, or add a per-field error.
- **Mobile `PortfolioEntries`:** the endpoint should return 503 on failure, never `null`. The frontend will add a `loading | unavailable | ready` state.

### C2. OperationReceipt on mutations (P1)

These mutations currently return `{success}`, `{id}`, `{version}`, `{email}` or a provisioned body, with no receipt. The UI shows an explicit "no server receipt" gap instead of a fabricated one.

| Mutation | Service / route | Returns today |
|---|---|---|
| Platform config apply / rollback | admin-svc `routes/platform-config.ts` | `{version}`; also needs a schedule endpoint if scheduling is wanted |
| Collaboration limits PUT | `enterprise-contracts/:contractId/collaboration-limits` | provisioned caps; audit write can fail independently; no reason/reference/effective-date persistence |
| Email retry | admin-svc `routes/settings.ts` | `{email}`, requeues the same record; no superseded-record, reason or reference |
| Export job create | data-governance-svc `routes/export-jobs.ts` | `{id}`; audit emission is async |
| District/school admin mutations (staff, invitations, curriculum policy, school settings) | identity-svc / admin-svc | `{success}`; curriculum policy also needs `version` + `operationId` |
| Provider registry publish, quote issue/authorize | admin-svc / commercial | no receipt |

### C3. Server-side step-up (P1)

These privileged actions are not step-up gated on the server, and the frontend won't fake a client-only step-up:
- Provider registry create/publish.
- Lead deal quote issue/authorize.
- School-admin revoke (staff/learner access).
- Collaboration limits PUT (currently `billing.manage` only).

### C4. Platform Admin Settings: typed read results (P1)

**Problem:** the sessions, API keys, webhooks and notification-preference readers turn read failures into empty arrays. Only integrations returns a typed failed-read result.

**Ask:** each of these reads returns 503 on failure, never `[]` + 200, plus `readAt`. Devin will then add typed `read*Source` results in the PA BFF.

**Also:** Settings › Profile shows the raw wire role (e.g. `PLATFORM_ADMIN`). Devin will humanise this on the frontend, so no backend change is needed unless you want to return a `roleDisplayKey`.

### C5. Freshness metadata (P2)

**Problem:** most district read clients return bare payloads without `asOf`/source metadata, and usage has no `asOf`. The UI therefore omits freshness claims.

**Ask:** add `readAt` (and `sourceAsOf` for derived/aggregated data) to the district reads for schools, learners, staff, families, classrooms, usage, readiness, corrections, measurement and activity, and to the school-admin equivalents.

### C6. Platform Admin console gaps (P2)

| Console | Gap | Need |
|---|---|---|
| AI costs | `GET /api/admin-svc/platform/ai-costs` returns tenant summaries + a recent-event sample only | cursor/search/type filters; full-window spend-by-model-family aggregate; model registry/version mutation contract |
| Moderation | `GET /api/admin-svc/moderation` has page/perPage + filters, no cursor/q/sort | cursor + `q` + sort; global incident totals (counts are page-scoped today) |
| Audit log | no tenant/result params; no per-event OperationReceipt; missing `outcome` | `tenantId`, `result` filters; always return `outcome`; per-event receipt link |
| Audit verify | `GET /api/admin-svc/audit-log/verify` exists but isn't in the PA BFF allowlist | confirm it may be exposed to platform staff (frontend adds the allowlist entry) |
| Compliance | `/compliance/controls` has no category/evidence-level filters, vendor-risk or vulnerability findings | filters; vendor/vulnerability API + authorization policy |
| Exports | 100-job scoped list, no cursor/filter | cursor + status/dataset filters |
| Emails | no template filter/sort, no daily aggregate | template filter/sort; daily aggregate read |
| Impersonation | no history total/cursor | cursor history + snapshot total |
| Support-view state | consent read not BFF-proxied; no revocation history | operator-scoped consent/revocation read |
| Integrations | no per-tenant drill-down; freshness optional | tenant-scoped detail; required freshness |
| Item bank | no summary endpoint | draft/review/approved summary |
| Jobs | run lifecycle only "requested" | explicit run lifecycle states |
| Leads | no assigned-to-me server total | per-owner/filter total |
| Notifications | no exact unread count > 50 | unread-count endpoint (exact or lower-bound flag) |
| Pad waitlist | no server search/filter | search/filter params |
| Privacy jobs | no global job list | permission-scoped cursor list |
| Privacy requests | no KPI summary/search/cursor | summary + search + cursor |
| Privacy detail | not-found vs unavailable indistinguishable | typed 404 |
| Provision | no read-only operator role | view-only grant + read contract |
| Security | "Resolved (90 days)" window undefined | server count with explicit range |
| Status | no public-page preview | preview read |
| Support | `?record=` deep-link auth contract | authorized case-detail read (typed 404/403/503) |
| Deployments | no search/cursor; raw JSON config | search/cursor; typed config schema |
| Deployment detail | no audit history / device signal | audit history; device signal with provenance |
| Tutor ops / detail / trace | no outcome aggregates or lifecycle audit history; typed not-found | aggregates; lifecycle audit; typed 404 |
| Learning evidence | = B1 | see `backend-handoff.md` |

### C7. District / School admin gaps (P2)

| Area | Gap | Need |
|---|---|---|
| Staff | no MFA or dormant fields; no deactivate endpoint | `mfaEnrolled`, `lastActiveAt`/dormant; `POST …/staff/:id/deactivate` (step-up + receipt) |
| Staff KPI | total includes deactivated | `activeTotal` (G4) |
| Families | no total count | `total` |
| Classrooms | teacher ids only, no display names; no capacity | `teacher:{id,displayName}`; `capacity`/seat limit (G1) |
| Learner grade filter | derived from the returned page | district grade-options endpoint |
| Activity | no search/filter, cursor or total | `q`, filters, cursor, total |
| Receipts index | = B2 | see `backend-handoff.md` |
| School home primary action | roster/attention for now; attendance = B4 (optional) | see `backend-handoff.md` |

### C8. Mobile gaps (P2)

| Screen | Gap | Need |
|---|---|---|
| Settings (staff/caregiver) | no profile read; fields start blank | `GET /me/profile` (name, email) |
| TherapistGoals | no goal-write API; read-only | goal create/update API (+ receipt) |
| Messages | no offline outbox/optimistic-delivery contract; no weekly-highlights read | idempotency-keyed send with delivery status; learner-scoped weekly summary |
| TeacherCalendar | events are date-only | time, duration, location fields |
| TeacherHome | no ranked today queue | = B3 |
| WebHandoff | no completion receipt after browser handoff | receipt / completion callback (relates to B2) |
| RoleReports | no KPI or PDF export contract | KPI read + export job |
| TherapistSessions | no conflict comparison or offline replay contract | session revision/version + conflict response |
| Classwork | no provider-connection status | `providerConnection: connected|disconnected|unknown` |
| ChangePassword | no stable "incorrect current password" code | typed error code |
| LearnerHome | no step/minute data in mission inputs | expose step + minutes on the mission next-action |
| Parent Privacy | no current consent-state read before Grant/Revoke | per-learner consent-state read |
| LearnerDetail / ParentReports | richer engagement/trend figures not provided | engagement + trend read (aggregates only) |
| Project templates | failure vs empty | per C1 |

### C9. Dev / non-prod fixtures (P3)

To let the frontend show populated screens in local fixture mode without real data:
- the provider registry;
- model readiness;
- tutor-ops readiness and traces.

### Not backend (for the user)

**Signed-in mobile testing:** native signed-in screens can't be checked visually or on a device without approved **staging test accounts**: parent, learner, teacher, therapist and caregiver. Please provide these; agents won't create accounts.
