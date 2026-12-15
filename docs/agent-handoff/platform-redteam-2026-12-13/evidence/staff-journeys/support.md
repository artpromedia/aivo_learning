# Customer Support and Customer Care (CS-)

Read-only review of the integration branch (`integration/platform-redteam-2026-12-13`) at `2ac66de66`. Production means `infra/k8s/web/overlays/production` (used by `.github/workflows/deploy-production.yml:1026`) and the platform-admin production overlay, where `AIVO_PLATFORM_CONTROL_PLANE_V2` is unset (legacy console live).

**Short answer: no.** In production a customer's request does not reach the support queue, support cannot write back to the customer, cannot find the account behind a case, cannot fix it, and cannot hand it to the team that can. The queue itself (`/platform/support` on admin-svc `support_tickets`) is real, persisted and audited.

## Support versus Care

- **Intended** (`apps/platform-admin/src/lib/rbac/roles.ts:15-19`, `:179-181`): Care is "Support minus impersonation".
- **Honoured for impersonation.** Care has no `impersonation` key (`roles.ts:182-185`), no `Permission.ImpersonationStart` (`packages/security/src/permissions.ts:278-285` versus `:286-294`), identity-svc refuses it before any lookup (`services/identity-svc/src/routes/impersonation.ts:208-223`), and the support-view proxy requires `impersonation.start` (`apps/platform-admin/src/app/api/support-view/[svc]/[...path]/route.ts:33-36`).
- **Not as documented elsewhere.** Care also loses `status-page`, `focus-ops` and `exports` read (`roles.ts:160-163` versus `:182-185`), and the help-center triage inbox excludes `CUSTOMER_CARE` (`apps/help-center/src/lib/auth.ts:50`, `src/lib/admin/permissions.ts:26-30`).
- **Support's own impersonation grant cannot be used in the UI** (CS-7).

## Journey maps

### J1 Intake

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Help center form | help-center `/contact` | `POST /api/support/requests` | help-center store: Postgres if `DATABASE_URL`, else JSONL in `HELP_DATA_DIR=/data` | Built in code; broken in production | `apps/help-center/src/app/api/support/requests/route.ts:27-147`; `src/lib/store.ts:15-39`; prod manifest sets only `PORT`, root FS read-only, no `/data` volume: `infra/k8s/web/base/web-help-center.yaml:35-48` |
| Request to ticket | none | help-center to admin-svc `POST /api/admin-svc/support/tickets` | `support_tickets` | Broken | `apps/help-center/src/lib/support.ts:208-232` (CS-2) |
| Acknowledgement email | none | comms-svc `/api/comms/internal/support-ack` | comms outbox | Built; not configured in production | `support.ts:246-250`; `services/comms-svc/src/routes/notifications.ts:906-954` |
| In-product "Contact support" (web, mobile) | web `/contact` | `/api/marketing/contact` | comms-svc `contact_submissions` type `contact` | Lands in a table no console reads | `apps/web/src/components/auth/clerk/ContextChooser.tsx:79`; `apps/mobile/src/screens/WorkspaceHandoff.tsx:58`; `apps/web/src/lib/api/index.ts:7300`; `notifications.ts:3515-3527` |
| Staff-created case | `/platform/support` New case | BFF `admin/api/admin-svc/support/tickets` | `support_tickets`, `support_ticket_comments`, `admin_audit_log` | Built | `SupportClient.tsx:258-344`; `services/admin-svc/src/routes/support.ts:375-435` |
| Email or chat | none | none | none | Missing | No inbound email handler in comms-svc (grep "inbound": none) |

### J2 Queue `/platform/support`

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| List, tabs, search | `SupportClient.tsx:211-228` | `GET .../support/tickets?tab=&q=&cursor=` | keyset over `support_tickets` | Built; no Closed or All tab, no priority, assignee or tenant filter in UI | `support.ts:256-372` |
| Stat strip | `support/page.tsx:34-41` | same, first page | default size 50 | Partial (CS-11) | `support.ts:289`; `lib/platform-api/server.ts:1462-1470` |
| Age, SLA | none | none | no due or first-response columns | Missing | `packages/db/src/schema/support.ts:11-35` |
| Detail and timeline | drawer `:346-621` | `GET .../tickets/:id` | read audited for cross-tenant operators | Built | `support.ts:448-494` |
| Assign | free-text UUID, "Assign to me" | `PATCH` | eligibility check, version guard, transaction with audit | Built; no picker, no notification | `SupportClient.tsx:539-558`; `support.ts:106-146`, `:631-652` |
| Status, priority, close, reopen | selects, Resolve, Close | `PATCH` | resolution note required; reopen clears note into timeline | Built | `support.ts:572-624` |
| Internal note | "Add an internal comment" | `POST .../comments` | `support_ticket_comments` | Built; not one transaction with audit (CS-17) | `support.ts:659-703` |
| Reply to customer | none | none | none | Missing (CS-4) | No comms call in `support.ts` |
| Satisfaction | none | none | none | Missing | grep "csat", "satisfaction": none |

### J3 Account lookup

| Step | Screen | API | Service | Status | Evidence |
|---|---|---|---|---|---|
| Tenant directory | `/platform/tenants` (read) | `GET /api/admin-svc/tenants` | `TenantRead` | Built | `owner-route-policy.ts:467-468` |
| Learner directory and profile | `/platform/learners` | `GET /api/admin-svc/learners[/:id/profile]` | Retired: always 403 `governed_workflow_required` | Missing in production; v2 shows `LearnerBoundary` (B4) | `services/admin-svc/src/lib/legacy-route-register.ts:136-139`; `src/lib/legacy-staff-boundary.ts:9-11`; `learners/page.tsx:19-20` |
| Find a parent or teacher by email | none for support | `GET /api/admin-svc/search` | PLATFORM_ADMIN only | Missing (B1) | `owner-route-policy.ts:504`; `routes/search.ts:14` |

### J4 Support view

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Start | Tenant and learner drawers | `POST identity/api/impersonation/start` `{tenantId|learnerId, reason}` | Needs `subject_user_id`, idempotency key, workforce bearer, case binding | Broken (CS-7) | `lib/platform-api/index.ts:138-139`, `:240-241`; `impersonation.ts:225-240`; `durable-impersonation.ts:118-131` |
| Consent request | none in console | identity `/api/staff/v1/support/cases/:id/consent-requests` | `support_view_consent_requests` and in-app notice | Service built, no UI on either side (CS-8) | `workforce-support.ts:197-279` |
| Expiry, read-only | n/a | n/a | at most 900 s, writes refused | Built | `impersonation.ts:238`, `:320`, `:333` |
| Self-stop, remote end | Impersonation grid "End session" | `/stop`, `/sessions/:id/end` | audited, step-up | Built | `ImpersonationClient.tsx:51-73`; `impersonation.ts:393-467` |
| Evidence view | `/platform/impersonation/support-view-state` | `/active`, `/history`, `/sessions/:id/consent` | read | Built | `d05-dependencies-server.ts:36-66` |
| Render the customer's view | none | `/api/support-view/...` | proxy exists | No caller | grep `x-aivo-support-token`: route only |

### J5 Common fixes

| Fix | Support can do it | Hand-off exists | Evidence |
|---|---|---|---|
| Password or sign-in recovery, MFA reset | No | No. API037 declared, not implemented | `packages/admin-contracts/src/staff-route-manifest.ts:68`; only staff reset at `index.ts:499` (super) |
| Resend invitation | No | No. API036 declared, not implemented; workforce task posts to it | `staff-route-manifest.ts:67`; `components/workforce/tasks.tsx:380-391` |
| Role or seat change | No (`tenants`, `seats` not manage) | No | `roles.ts:160-163` |
| Refund, credit, plan change, cancellation | No (no billing keys) | No; finance cannot see cases | `roles.ts:125-128` |
| Data export or deletion `/platform/privacy` | No (`compliance` gate) | No case link | `privacy/requests/page.tsx:11` |
| Focus unlock | Read only; release needs `DeviceManage` | No | `roles.ts:95-99`; `focus-ops/page.tsx:25` |
| Content correction | No | No | `roles.ts` support row has no `corrections` |

### J6 to J8

| Step | Status | Evidence |
|---|---|---|
| Escalate to engineering or security | Status `escalated` only; engineering, security, finance have no `support` key | `roles.ts:125-178` |
| Status page | Support reads `/platform/status`; writes super only | `roles.ts:76-79`; `status/page.tsx:29-30` |
| Known-issue banner in product | Missing; no web consumer of status-page-svc summary | `apps/web/src/lib/services/registry.ts:39` declares URL only |
| Knowledge base | Help-center articles from seed files; editorial admin gated by `aivo_session` | `apps/help-center/src/app/admin/layout.tsx:23-56` |
| Macros, saved replies | Missing | grep "macro", "canned": none |
| Super admin view | No `support` source on super home; no support report | `lib/dashboard/registry.ts:64-65` |

## Findings

**CS-1 · P0 · Contact Support in production stores nothing and reaches no one.**
What: the production help-center Deployment sets only `PORT`, with a read-only root filesystem and no volume (`infra/k8s/web/base/web-help-center.yaml:35-48`; no patch in `web/overlays/production/kustomization.yaml`). With no `DATABASE_URL`, `appendRecord` writes JSONL under `/data` (`store.ts:15-39`, Dockerfile `HELP_DATA_DIR=/data`). `SUPPORT_SVC_URL` and `COMMS_SVC_URL` are unset, so no ticket and no acknowledgement. The page promises "We usually reply within a few hours. You'll get a confirmation email" (`apps/help-center/messages/en.json:201`). The `infra/k8s/overlays/hetzner/help-center.yaml:54-66` copy has the same settings commented out.
Who: every parent, teacher, admin or learner who asks for help.
Fix: deliver database, admin-svc and comms settings and secrets in the production overlay; fail health when support persistence is not durable; until then remove the promise.
Lane: Lead (manifests), Devin (health check), Codex (copy). Verified config; runtime failure (write error on a read-only filesystem) Inferred.

**CS-2 · P0 · The help-center to admin-svc bridge cannot work even when configured.**
What: help-center sends `Authorization: Bearer ${INTERNAL_SERVICE_TOKEN}` (`support.ts:219`), a shared secret (`packages/security/src/internal-service-token.ts:1-20`). admin-svc verifies a JWT and requires `support.manage` (`services/admin-svc/src/lib/auth.ts:44-60`; `routes/support.ts:386-389`), so the call is refused. On success it reads `json.id` (`support.ts:231-232`) but admin-svc returns `{ ticket }` (`routes/support.ts:433`). The ticket carries no requester email, user or tenant (`support.ts:221-224`). No test covers it (`src/lib/__tests__/support.test.ts` has no ticket assertion).
Fix: an internal-service route on admin-svc for intake with requester email, request ID, topic and role; store the ticket ID back; contract test.
Lane: Devin; Antigravity (test). Verified.

**CS-3 · P0 · In-product "Contact support" goes to an unread table.**
What: web and mobile send users to `/contact` (`ContextChooser.tsx:79`, `WorkspaceHandoff.tsx:58`), whose form posts to comms-svc `contact_submissions` type `contact` (`notifications.ts:3515-3527`). No console or service reads that row; the only other code paths are erasure and a backfill script. The `topic=access` parameter is ignored by `ContactForm`.
Fix: route signed-in help requests to the support intake with account context.
Lane: Devin, Codex. Verified.

**CS-4 · P0 · Support cannot answer the customer.**
What: the drawer has only internal comments ("Add an internal comment", `messages/en.json` `platformB.support.drawer.commentPlaceholder`); `support.ts` has no comms-svc call; status changes and resolution notify no one; comms-svc has no inbound email. The help center says "We'll reply by email. You can reply to that email to add more details" (`help-center/messages/en.json:264`). The customer's status page shows only `received` or `ticket_created` from the help-center store (`apps/help-center/src/lib/support.ts:64`).
Fix: requester fields on the case; "Reply to customer" through a comms-svc template, logged as a customer-visible timeline entry; status notices; inbound reply threading.
Lane: Devin, Codex, Antigravity. Verified.

**CS-5 · P0 · Support and Care cannot find the account behind a case.**
What: admin-svc learner list, detail and profile are retired (`legacy-route-register.ts:136-139`, always 403 at `legacy-staff-boundary.ts:9-11`); user search is PLATFORM_ADMIN only (`owner-route-policy.ts:504`); the case has free-text tenant and user IDs and the grid shows tenant as a UUID (`SupportClient.tsx:47`). The legacy learners page renders the 403 as "permission limited", which reads as a role problem, not a retired route.
Fix: B1 record search and B4 case-bound learner context, available to the live console, keyed from the case's requester.
Lane: Devin; Codex (state copy). Verified. Partly tracked as B1, B4.

**CS-6 · P0 · No fix is in support's hands and no hand-off exists.**
What: see J5. Recovery, MFA reset and invite resend are support's own rights in the staff policy (`packages/security/src/staff-policy-catalog.ts:68-70`) but API036 and API037 are declared only (`staff-route-manifest.ts:67-68`; no service registers them). Billing, privacy, Focus and corrections have no case link and their owners cannot see cases.
Fix: build API036 and API037; add a hand-off on the case (target team, linked record such as refund, privacy request, Focus release, correction) visible in the owning console.
Lane: Devin; Lead (role grants). Verified.

**CS-7 · P1 · Support cannot start a support view.**
What: "Log in to account" is disabled unless the role manages `tenants` or `learners` (`TenantDrawer.tsx:63-76`, `tenants/page.tsx:26`, `learners/page.tsx:21`); support holds read on both, so only super sees it enabled. The client sends `{tenantId}` or `{learnerId}` (`index.ts:138-139`, `:240-241`); identity-svc needs `subject_user_id`, an idempotency key, a workforce bearer and a case (`impersonation.ts:225-240`, `durable-impersonation.ts:118-131`). The returned token is discarded and nothing calls `/api/support-view`. The case drawer offers no "view as" action. Fails closed.
Fix: start from the case drawer with the case ID and subject, then render through the support-view proxy.
Lane: Devin, Codex; Lead (flag and mandate, B10g). Verified.

**CS-8 · P1 · The customer cannot answer a consent request.**
What: identity-svc sends an in-app notice saying "Nothing is shown unless you agree" (`workforce-support.ts:247-266`), but no web or mobile screen calls `/api/impersonation/consent-requests/:id/decision`; it appears only in `apps/web/src/lib/services/bff-allowlist.ts:665-668` (service route `support-consents.ts:532`). No console screen calls the staff consent routes either.
Fix: a parent consent card with accept, decline and revoke; an in-session banner.
Lane: Codex, Antigravity. Verified. What the customer sees during a platform view: not confirmed.

**CS-9 · P1 · The v2 workforce path has no support backend.**
What: with a workforce session the BFF refuses every route except three config reads (`bff/[svc]/[...path]/route.ts:207`; `workforce-session.ts:44-50`), so the support queue is unreachable; the workforce console's support tasks call API033 to API039 (`tasks.tsx:380-405`), which no service implements.
Fix: implement the support routes in admin-svc and identity-svc before the flag is enabled.
Lane: Devin, Lead. Verified. Related to B5.

**CS-10 · P1 · Queue lacks working-day basics.**
What: no age or SLA (schema `support.ts:11-35`); no case number beyond an 8-character UUID prefix; `q` searches subject only, so a customer's `AIVO-HC-…` ID cannot be found; assignee is a typed UUID and the timeline reads "Assigned to <uuid>" (`support.ts:597`); no Closed or All tab; no priority, assignee or "mine" filter; no assignment notification; no satisfaction.
Lane: Codex, Devin, Antigravity. Verified.

**CS-11 · P1 · `/platform/support` totals count only the newest 50 cases.**
What: Open, Escalated, Urgent and Closed are computed from the first page (`support/page.tsx:34-41`; default size 50 at `support.ts:289`) while the service returns `total`. The labels claim totals.
Fix: a counts endpoint by status and priority.
Lane: Devin, Antigravity. Verified. The same cap on the role home is tracked in `data-inventory.md:118`.

**CS-12 · P1 · Two support inboxes, neither reachable by Care.**
What: help-center has its own triage at `/admin/requests` for SUPPORT and PLATFORM_ADMIN only (`permissions.ts:26-30`). It reads the `aivo_session` cookie with `COOKIE_SECRET`, which the production manifest does not set, so `sessionSecret` throws and every viewer is public (`cookie-crypto.ts:27-37`). Whether platform staff can hold that cookie at all is not confirmed.
Fix: one queue in admin-svc; help-center keeps attachments only.
Lane: Lead, Devin. Verified.

**CS-13 · P1 · The super admin cannot see support activity.**
What: the super home has no `support` source (`registry.ts:64-65`); there is no aggregate of volume, backlog age, time to resolve or outcome anywhere (`support_tickets` is read only by `support.ts` and identity-svc). The only view is `/platform/support` (CS-11) and per-event audit rows (`support_ticket_*` in `admin_audit_log`).
Fix: add support volume, age and resolution to the super home under D14.
Lane: Devin, Codex. Verified.

**CS-14 · P1 · Escalation and incidents are not connected.**
What: `escalated` has no target team, and engineering, security and finance cannot open the queue (`roles.ts:125-178`). Cases cannot link to a security incident or status incident. Support cannot post a status update, and no in-product banner reads status-page-svc.
Fix: escalation target and link fields; read access for the target team; a known-issue banner from status-page-svc.
Lane: Devin, Codex, Lead. Verified.

**CS-15 · P2 · Care's console map is narrower than "Support minus impersonation".**
What: Care lacks `status-page` and `focus-ops` read (`roles.ts:182-185`), so it cannot answer "is it down?" or "why is the device locked?". Server permissions would allow the read (`NAV_PERMISSION` `status-page`, `focus-ops`: `PlatformRead`).
Lane: Lead. Verified.

**CS-16 · P2 · Older visual layer.**
What: raw palette in the support console (`SupportClient.tsx:196` `border-red-200 bg-red-50 text-red-700`); hand-rolled dialog (`:305-307`); unstyled `SupportViewState.tsx`; `shadow-purple` on start buttons (`TenantDrawer.tsx:74`); violet gradient and English "Brain Clone" in the learner drawer (`LearnerProfileDrawer.tsx:126-127`). `packages/admin-ui` offers dashboard parts only.
Lane: Codex. Verified.

**CS-17 · P2 · Comment write is not atomic with its audit.**
What: insert, version bump and audit are three statements outside a transaction (`support.ts:680-700`), unlike PATCH (`:631-652`).
Lane: Devin. Verified.

## Tests that exist

`apps/platform-admin/src/app/platform/support/__tests__/` (4 files); `services/admin-svc/tests/support.test.ts`, `support-patch-rules.test.ts`, `ws3-support-case-detail.test.ts`, `b06-support-compliance-authz.test.ts`; `LearnerProfileDrawer.test.tsx` mocks the start call, so the contract mismatch in CS-7 is not caught; help-center support tests do not cover ticket creation; no browser test of the queue runs in CI (AD-21).

## Already tracked elsewhere

- Learner context and record search: B4, B1 (`CONTROL_PLANE.md:50`; `data-inventory.md:288`).
- Support mandate before enabling view-as: B10g (`CONTROL_PLANE.md:51`); support session review row (`CONTROL_PLANE.md:40`).
- Workforce reads: B5.
- Role-home support counts capped at 50: `data-inventory.md:118`.
- Redesigned home off everywhere: AD-14; platform console browser tests not in CI: AD-21.

## Counts

P0: 6 (CS-1 to CS-6). P1: 8 (CS-7 to CS-14). P2: 3 (CS-15 to CS-17).
