# Gate B Proposal 4 — Sales Lead & Outreach Core (D18: SJ-1, SJ-2, SJ-9, SJ-10)

**Status:** Gate B proposal (no product code, no migration applied).
**Owner decisions applied:** **No external CRM** (`CRM_WEBHOOK_URL` stays unset; no new runtime dependency).

## 1. What the screen shows without it
- Sales cannot view a lead's contact email or enquiry message in the console, and has no place to log calls, meetings, emails, tasks, or follow-up reminders.
- Demo/contact/enterprise enquiries land across three separate tables instead of one lead queue, with no new-lead notification, search, stage filter, paging, reassign, or reopen.

## 2. Smallest option (recommended)
- Unify every public enquiry submission into `lead_submissions` (additive `source_form` column) and emit a new-lead alert to `/platform/notifications` for `SALES`.
- Add `sales_contacts`, `sales_activities` (`type`, `actor_id`, `occurred_at`, `outcome`, `next_step`, `due_at`), and `sales_tasks` (pushing due reminders into `/platform/notifications`).
- Extend `GET /api/admin-svc/sales/leads` with cursor pagination, search (`q`), `stage`, `ownerId`, and add `GET /api/admin-svc/sales/leads/:id` returning the full lead detail (email, message, contacts, activities, tasks) plus `PATCH` for reassign and reopen.

## 3. Schema changes (Gate B)
- Additive columns on `lead_submissions`: `source_form text`, `owner_id uuid`, `last_contacted_at timestamptz`, `reopened_at timestamptz`, `opted_out_at timestamptz`, `lawful_basis text`.
- New tables: `sales_contacts`, `sales_activities`, `sales_tasks` (indexed on `lead_id`, `owner_id`, `due_at`).

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `GET /api/admin-svc/sales/leads` & `GET /api/admin-svc/sales/leads/:id` | `sales.read` (`SALES`, `FINANCE`, `PLATFORM_ADMIN`) | Platform sales scope | `SUPPORT`/`MARKETING`/`CUSTOMER_CARE` -> `403`. |
| `POST /api/admin-svc/sales/leads/:id/activities` & `POST /api/admin-svc/sales/leads/:id/tasks` | `sales.manage` (`SALES`, `PLATFORM_ADMIN`) | Lead's record | `FINANCE`/`MARKETING` -> `403`. |
| `PATCH /api/admin-svc/sales/leads/:id` (stage, owner, reopen) | `sales.manage` | Lead's record | Reassigning to a non-sales operator -> `422`. |

## 5. Audit, personal data, and PR fit
- **Audit:** Every lead update, activity log entry, task creation, and reassignment writes to `admin_audit_log` + `audit_events` in the same transaction.
- **Personal data:** Lead email, phone, and message are personal data; readable only by `SALES`, `FINANCE` (deal context), and `PLATFORM_ADMIN`. Retention and erasure governed by Proposal 7 (24 months / 30-day erasure).
- **Fit with open PRs:** Extends RT-08 sales routes (`sales.ts`); no overlap with B1/B4/B5.
