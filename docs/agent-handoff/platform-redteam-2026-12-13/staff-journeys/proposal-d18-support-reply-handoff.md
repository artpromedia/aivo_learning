# Gate B Proposal 2 — Support Reply, Fixes, and Hand-Offs (D18: CS-4, CS-6, CS-14)

**Status:** Gate B proposal (no product code, no migration applied).
**Owner decisions applied:**
- **Choice 9:** Support resends invitations, recovers sign-in, and resets MFA itself (API036 / API037). Refunds, privacy requests, Focus releases, and content corrections are hand-offs to the owning team linked to the case.
- **Choice 10:** Support replies via outbound email through `comms-svc`, logged on the case as a customer-visible timeline entry. Inbound email threading is deferred (no new inbound email runtime dependency).

## 1. What the screen shows without it
- Support comments stay internal; clicking "Reply to customer" cannot email the requester or send status notices.
- Support has no one-click resend-invitation, sign-in-recovery, or MFA-reset action on the case, and no structured hand-off record linking a case to Finance, Security, DevOps, or Content.

## 2. Smallest option (recommended)
- Add customer-visible reply delivery (`POST /api/admin-svc/support/tickets/:id/replies`) that writes a `support_ticket_comments` row (`visibility = 'customer'`), enqueues a `comms-svc` templated email (`support_case_reply`), and records delivery status on the timeline entry — all with comment insert + version bump + audit in one DB transaction (CS-17).
- Wire existing `identity-svc` internal/admin recovery endpoints for API036 (resend invitation) and API037 (sign-in recovery link + MFA reset with step-up), logging each action as an event on the case.
- Add a `support_case_handoffs` table linking `(case_id, target_team, target_record_type, target_record_id, status, reason, created_by, resolved_by)` so Finance/Security/DevOps/Content see inbound hand-offs in their console.

## 3. Schema changes (Gate B)
- Additive column on `support_ticket_comments`: `visibility text NOT NULL DEFAULT 'internal'` (`'internal' | 'customer'`), `comms_outbox_id uuid`.
- New table `support_case_handoffs (id uuid PK, ticket_id uuid FK, target_team text, reason text, linked_record_type text, linked_record_id text, status text, created_by uuid, created_at timestamptz, resolved_by uuid, resolved_at timestamptz)`.

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `POST /api/admin-svc/support/tickets/:id/replies` | `support.manage` (`SUPPORT`, `CUSTOMER_CARE`, `PLATFORM_ADMIN`) | Case's tenant | `MARKETING`/`SALES` -> `403`; case without `requester_email` -> `422`; `comms-svc` failure records `deliveryStatus: "failed"` honestly without fabricating sent. |
| `POST /api/admin-svc/support/tickets/:id/actions/resend-invite` (API036) | `support.manage` | Case's tenant | Non-support role -> `403`; cross-tenant target -> `403`. |
| `POST /api/admin-svc/support/tickets/:id/actions/recover-signin` & `reset-mfa` (API037) | `support.manage` + step-up (`mfa:reset` for MFA reset) | Case's tenant; never targets `PLATFORM_ADMIN` | Missing step-up -> `401`; targeting a platform staff account -> `403`. |
| `POST /api/admin-svc/support/tickets/:id/handoffs` & `GET /api/admin-svc/support/handoffs?team=...` | `support.manage` (create), owning team's read permission (list/resolve) | Target team | Non-owning team cannot resolve hand-off -> `403`. |

## 5. Audit, personal data, and PR fit
- **Audit:** Every reply, API036/037 action, and hand-off writes an atomic transaction row in `admin_audit_log` + `audit_events` with actor, role, action, target, tenant, reason, timestamp, outcome.
- **Personal data:** Reply body and `requester_email` stay masked to non-support roles (enforced by T2 outbox masking).
- **Fit with open PRs:** Builds directly on `support_tickets` and B10g mandate links; no overlap with B1/B4/B5/B10d.
