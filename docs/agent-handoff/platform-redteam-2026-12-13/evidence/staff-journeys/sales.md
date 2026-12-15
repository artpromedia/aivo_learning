# Sales and pilot journey (SJ)

Read-only review of the integration branch (`integration/platform-redteam-2026-12-13`) at `2ac66de66`, as `sales` (and `super` where sales cannot). Nothing was run. The pages reviewed (`/platform/leads`, `/platform/leads/[leadId]/deal`, `/platform/leads/district-launch/*`, `/platform/provision`, `/platform/pilots`) are not behind `AIVO_PLATFORM_CONTROL_PLANE_V2`, so they are live wherever the console is deployed. `CRM_WEBHOOK_URL` is set in no manifest, Helm values file or production ExternalSecret, so the CRM handoff reads "skipped" and the console is the only place sales can work a lead.

**Short answer to the owner:** sales can receive public discovery and partner enquiries, assign a lead to themselves, move it forward through six stages, open a deal, price and issue quotes, record acceptance, and request fulfilment, which creates the tenant, seats and first-admin invitation. Sales can also create a pilot. Sales cannot read a lead's email or message, cannot log any outreach (no notes, calls, meetings, tasks, reminders or contact records), cannot send email, cannot see the pilots they create, and cannot extend, end or convert a pilot. Pipeline reporting does not exist.

## 1. Journey map

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Discovery or partner enquiry lands in the inbox | web `IntakeForm` on the discovery and partner pages | web `/api/marketing/enquiry` to comms `/api/comms/public/demo-request`, `/partner-enquiry` | comms-svc `recordIntakeLead`: `contact_submissions` + `lead_submissions` + outbox, one transaction | Built | `services/comms-svc/src/routes/notifications.ts:3536-3593`; `packages/db/src/lead-intake.ts:191`; test `e2e/tests/public-enquiry-platform-lead.e2e.spec.ts` |
| General contact form | web contact page | comms `/api/comms/public/contact` | `contact_submissions` only | Missing from inbox; no console reads it | `notifications.ts:3515-3530` |
| Enterprise "contact sales" | no caller found | billing `POST /api/sales/enterprise-leads` | `enterprise_sales_leads`, email to `SALES_EMAIL` | Orphan: no form posts to it, no console reads it | `services/billing-svc/src/routes/sales-leads.ts:36-104` |
| Pad waitlist | web reserve flow | web `/api/waitlist` | `pad_waitlist_signups` | Separate console (sales: read), not linked to leads | `apps/web/src/app/api/waitlist/route.ts:1-8`; `roles.ts:131` |
| Marketing collector | n/a | web `/api/marketing/collect` | stdout log + counters | Not a lead source, by design | `apps/web/src/app/api/marketing/collect/route.ts:24-28` |
| Inbox list and filters | `/platform/leads` | `GET /api/admin-svc/leads` | `lead_submissions` | Partial: type, mine, attention chips; no search, no stage filter, first 100 rows | `LeadsInboxClient.tsx:186-190,371-380`; `admin-svc/src/routes/leads.ts:360-394` |
| Lead record | none | `GET /leads/:id` exists, not in BFF allowlist | `lead_submissions` | Missing | `leads.ts:528-538`; `bff-allowlist.ts:83-88` |
| Assign owner | inbox row | `PATCH /leads/:id/owner` | audit `lead.assigned` | Built, "assign to me" only | `LeadsInboxClient.tsx:308`; `leads.ts:542-589` |
| Move stage | inbox row | `PATCH /leads/:id/status` | audit `lead.status_changed` | Built, forward only, no reopen | `leads.ts:63-71,646-686` |
| Note, call, meeting, task, reminder, next action, contact person | none | none | no table | Missing | `packages/db/src/schema/admin.ts:228-288` |
| Outbound email to a lead | none | none | comms-svc has no sales send | Missing | grep of comms-svc routes |
| Open deal, save quote revision | `/platform/leads/[leadId]/deal` | `POST /deals`, `POST /deals/:id/quotes` | `sales_deals`, `sales_quotes`, audit + receipt | Built | `admin-svc/src/routes/sales.ts:509-630,632`; tests `DealWorkspaceAndOrdersQueue.test.tsx`, `tests/s1-sales-workflow.test.ts` |
| Issue quote | deal page | `POST /quotes/:id/issue` + step-up | status flips to `issued`, nothing sent | Built, label overclaims | `sales.ts:875-920`; `DealWorkspaceClient.tsx:700` |
| Record acceptance | deal page | `POST /quotes/:id/accept` | `sales_orders` | Built (sales types the signatory) | `sales.ts:928` |
| Authorize order | deal page (finance, super); `/platform/billing` queue | `POST /orders/:id/authorize` + step-up | verifies a Stripe invoice already in `invoices` | Built; finance or super only, by design | `sales.ts:1113-1141` |
| Close lost, cancel, suspend | none | routes exist, not allowlisted | | Missing in console | `sales.ts:1535,1612`; `bff-allowlist.ts:62-132` |
| Fulfilment: tenant, contract, seats, entitlement | deal page; OPS2 | `POST /orders/:id/fulfillment` | identity internal sales tenant + invite; billing seat pool and entitlement | Built | `admin-svc/src/lib/sales/fulfillment.ts:190-317,660-747` |
| District readiness, invitation receipt | OPS3, OPS2 | `GET /deployments/:id/readiness` | needs `districtId`, never published | Always "unavailable" | `launch-client.ts:19`; `launch-model.ts:39-53`; `sales/store.ts:131-194` |
| Create pilot | `/platform/provision` (sales manage); `/platform/pilots` dialog (super) | identity `POST /api/admin/pilots` + step-up `pilot:create` | tenant + billing coupon and subscription + admin invite | Built | `identity-svc/src/routes/pilots.ts:64-240`; `ProvisionWizard.tsx:102-136`; tests `ProvisionWizard.test.tsx`, `identity-svc/tests/pilot-create.test.ts` |
| See pilots | `/platform/pilots` (super only) | billing `GET /api/billing/admin/pilots` | live SQL | Sales: no access. Super: list empty by construction | `roles.ts:130-138`; `grid.ts:48`; `pilot-status.ts:181` |
| Extend, end, convert, success criteria, check-ins | none | none (B10d is a draft) | | Missing | `PilotsClient.tsx:195-262` (drawer is read-only) |
| Sales reporting | `/platform` home (sales) | tenants, seats, trends | | Partial: no leads or deals; pilot KPIs dropped | `lib/dashboard/registry.ts:52,69,77-86` |
| Super sees sales activity | `/platform/audit` | admin-svc audit | `admin_audit_log`: `lead.*`, `sales.*`, `admin.data.exported`, receipts | Built, raw trail only | `leads.ts:421,578,675`; `admin-svc/src/routes/audit.ts:174-176` |

## 2. Findings

**SJ-1. P0. Sales cannot read who a lead is or what they asked.**
What: an inbox row shows type, name, company, reference, date, owner, stage and handoff (`LeadsInboxClient.tsx:564-627`). The email reaches the browser but is never rendered; `message`, `role`, `schoolSize` and the UTM fields are not even adapted (`lib/platform-api/leads.ts:53-74,100-122`). There is no lead page: `GET /api/admin-svc/leads/:id` exists (`leads.ts:528`) but is not in the BFF allowlist, and neither is `export.csv` (`bff-allowlist.ts:83-88`). The CRM is off (see header), so the email and the enquiry text exist nowhere a salesperson can open them.
Who: every salesperson and super.
Fix direction: a lead record page with contact fields, message, source and UTM; allowlist `GET /leads/:id` and the audited export.
Lane: Codex (screen), Devin (allowlist, wire). Verified.

**SJ-2. P0. No outreach log at all.**
What: `lead_submissions` (`schema/admin.ts:228-288`) has no notes, next action, due date or activity. No table, route or screen exists for calls, meetings, emails, tasks or follow-up reminders. There is no contact (person) record apart from the lead row; a deal holds organisation names only (`sales.ts:363-377`). Nothing in comms-svc lets staff send an email to a lead, and there are no templates or sequences. The only "timeline" is the deal's history, built from audit rows of deal, quote and order events (`sales/store.ts:233-276`).
Who: sales; super, who cannot see outreach that is never captured.
Fix direction: contacts linked to an organisation and lead; an activity table (type, actor, time, outcome, next action, due date) with a per-lead timeline; outbound email through comms-svc, logged on the timeline and honouring suppression; reminders in `/platform/notifications`.
Lane: Devin (tables, routes, comms-svc send), Codex (timeline), Antigravity (spec, tests). Verified.

**SJ-3. P0. "Issue to customer" sends nothing.**
What: the button reads "Issue to customer" (`DealWorkspaceClient.tsx:700`, `messages/en.json:4234`). The route only sets `status: issued`, the expiry and the deal stage, and records audit and receipt (`sales.ts:886-919`). No email, document or customer-facing view exists; `sales_quotes` is read only by admin-svc. Acceptance is typed in by sales (`DealWorkspaceClient.tsx:704-750`). There is no proposal, order form or contract document, and invoices must be created in Stripe outside the system (`sales.ts:1113-1124`).
Who: sales and the customer.
Fix direction: rename to "Mark as issued" now; then render a quote document and send it through comms-svc with a delivery receipt on the deal.
Lane: Codex (copy now), Devin (document, delivery). Verified.

**SJ-4. P0. Sales can create pilots but cannot see them.**
What: sales holds `provision: manage` (`roles.ts:132`) and `TenantWrite` (`packages/security/src/permissions.ts:246-260`), which identity-svc's gate (`pilots.ts:66`, `tenants.manage`) and the `pilot.create` step-up (`packages/security/src/platform.ts:94`) accept. `pilots` is absent from the sales row (`roles.ts:130-138`), so `/platform/pilots` redirects to `/platform` (`lib/auth/console.ts:75`). billing-svc already admits any platform role with `TenantRead` (`pilot-status.ts:164`).
Who: sales; finance is in the same position.
Fix direction: grant `pilots` to sales (manage) and update the rbac and capability-parity tests.
Lane: Lead (role grant). Verified.

**SJ-5. P0. The pilots list is empty even when pilots exist.**
What: the grid uses `cursorFetcher` (`PilotsClient.tsx:331`), whose `adaptPage` looks for `rows`, `items`, `staff` and other keys, but not `pilots` (`grid.ts:48`). billing-svc answers `{ pilots }` (`pilot-status.ts:181`). The stat strip reads `pilots` server-side (`server.ts:402`) and shows a count, while the grid shows "No pilots yet". The test mocks the grid away (`pilots/__tests__/PilotsClient.test.tsx:24`). The Active and Expired tabs are not understood by the service.
Who: super (the only role that can open the page).
Fix direction: return `{ items, nextCursor }` from billing-svc, or add `pilots` to the adapter; add an unmocked grid test.
Lane: Devin, Antigravity (test). Verified in code, not run.

**SJ-6. P0. The pilot lifecycle stops at creation.**
What: the pilot drawer is read-only (`PilotsClient.tsx:195-262`). No extend, end, convert-to-paid, success criteria, check-in or outcome exists in any service. A pilot is not linked to its lead or deal: `createPilot` sends no lead id (`ProvisionWizard.tsx:102-109`), and the lead stage `pilot` is only a label (`leads.ts:670-673`). Conversion is possible only by opening a new deal and typing the pilot tenant's UUID at fulfilment (`OrderHandoff.tsx:121-124`).
Who: sales, customer success, super.
Fix direction: a pilot record keyed to lead and tenant, with goals, check-ins, extend, end and convert (to a deal), each audited.
Lane: Devin, Codex. Partly tracked as B10d (PR #582, open draft behind the V2 flag; its own description says conversion and end remain blocked). Verified.

**SJ-7. P1. Pilot data cannot tell a pilot from a paying customer.**
What: paid-order fulfilment provisions the entitlement through the pilot endpoint (`sales/fulfillment.ts:228`), which stamps `provisionedBy: "pilot"` (`billing-svc/src/routes/pilot-provisioning.ts:154,177,193`). The pilot list also takes every active `enterprise` plan (`pilot-status.ts:171`). `computeTrialConversion` counts every ACTIVE coupon subscription as "converted" (`admin-svc/src/lib/trial-conversion.ts:73-77`), so the pilot conversion rate is close to 100% by construction (inferred). Its endpoint (`platform.ts:2681`) has no console caller.
Who: super, sales, finance.
Fix direction: an explicit engagement type (pilot or paid) on the subscription or contract; conversion measured as pilot followed by a paid order for the same tenant.
Lane: Devin. Verified (the rate is inferred).

**SJ-8. P1. No sales reporting; the sales home loses its pilot figures.**
What: the sales home asks for `pilots` (`registry.ts:69`), but `sourcesForRole` drops any source whose console the role cannot see (`registry.ts:52,77-86`). The active-pilots and pilots-expiring KPIs, the pilot pipeline queue and the expiry attention item (`registry.ts:977,1025-1060`) therefore never render for sales. `data-inventory.md:107` says sales gets them. No role's home reads leads or deals; `/leads/totals` (`leads.ts:397`, by stage and owner) is not allowlisted. No pipeline value, win/loss, conversion, forecast or per-salesperson activity exists. Super sees sales work only as raw audit rows.
Who: sales, super.
Fix direction: after SJ-4, a sales home with leads by stage, deals by pipeline with quoted value, orders awaiting finance, pilots expiring and conversion; the same figures on the super home.
Lane: Devin (reads), Codex (home), Lead (grant). Verified.

**SJ-9. P1. The inbox lacks the basic controls.**
What: there is no search box, although the client and server support `search` (`lib/platform-api/leads.ts:163-177`, `leads.ts:196-206`). There is no stage filter, only 100 rows with no paging (`LeadsInboxClient.tsx:189`), assignment to yourself only (no reassign or unassign in the console), and no reopen of a lost lead.
Who: sales.
Fix direction: search, stage filter, paging, assign to a named colleague, reopen with a reason.
Lane: Codex, Antigravity. The queue and board layout is already tracked (see section 3); these controls and data are not.

**SJ-10. P1. Leads arrive in three stores and nobody is told.**
What: contact-form enquiries go to `contact_submissions` only (`notifications.ts:3515-3530`). `enterprise_sales_leads` has a route but no caller or reader (`sales-leads.ts:36`). Neither reaches `/platform/leads`. With the CRM off, nothing alerts sales to a new discovery or partner lead, while the public page promises "we reply within one business day" (`apps/web/messages/en.json:22297`). The inbox has no age or overdue marker.
Who: sales, prospects.
Fix direction: route all enquiry types into `lead_submissions`; retire or wire `enterprise_sales_leads`; notify the owner or a sales queue on a new lead; add an overdue state.
Lane: Devin, Lead (notification config). Verified.

**SJ-11. P1. Gaps between deal and tenant.**
What: "Open deal" sends only `leadId` (`commercial/deals.ts:283-284`), so sales cannot set the contracting organisation, payer, recipients (district, school or partner) or kind (new, expansion, renewal). Close as lost, cancel order, and suspend or resume have server routes (`sales.ts:1535,1612,1702`) but no client and no allowlist entry. Deal pipeline and lead stage are separate and never synchronised (`sales.ts:27-29`). History shows raw codes such as `sales.quote.issued` (`DealWorkspaceClient.tsx:361`).
Who: sales.
Fix direction: a deal setup form; expose close, cancel and suspend; set the lead to won or lost when the deal closes; word the history.
Lane: Codex, Devin. Verified.

**SJ-12. P1. District launch readiness and invitation are always "unavailable".**
What: OPS3 asks for readiness only with a `districtId` taken from `deal.order.districtId` (`launch-client.ts:19`, `launch-model.ts:39-42`). `orderView` publishes neither that field nor `firstAdminInvite` (`sales/store.ts:131-194`; `launch-model.ts:52` says so). The invitation delivery is stored in the step outcome, but `adaptOrder` drops it (`commercial/deals.ts`, `adaptOrder`). An existing-tenant handoff needs a typed UUID (`OrderHandoff.tsx:121-124`).
Who: sales, implementation.
Fix direction: publish `districtId` and a masked invitation receipt on the order view; add a tenant picker.
Lane: Devin. Verified.

**SJ-13. P1. A failed pilot invitation reads as a failed pilot, and cannot be resent.**
What: identity-svc returns 502 after the tenant and entitlement exist, when only the invitation email failed (`pilots.ts:221-240`). The wizard shows "Provisioning failed (...)" (`ProvisionWizard.tsx:123`). A retry is refused because the admin email is now taken (`pilots.ts:121`, inferred). The resend route exists (`identity-svc/src/routes/admin.ts:1006-1008`) but no console client calls it. The pilot dialog copy says the invitation is emailed "atomically" (`messages/en.json:4513`).
Who: sales; the customer, who never gets access.
Fix direction: show "Pilot created; invitation not sent" with a Resend button; correct the copy.
Lane: Codex, Devin. Verified.

**SJ-14. P1. Data protection for lead and contact data.**
What: the intake form shows no privacy notice and collects no consent (no match for privacy or consent in `IntakeForm.tsx` or its copy). `lead_submissions` has no consent, lawful-basis or opt-out field. No retention, purge, erasure or export-to-subject path covers `lead_submissions`, `contact_submissions` or `enterprise_sales_leads`; no grep hit in data-governance-svc or docs. A configured CRM receives name, email and message (`admin-svc/src/lib/crm-webhook.ts`). The audited CSV export carries emails (`leads.ts:412-488`).
Who: prospects.
Fix direction: a privacy notice on the form; a consent and lawful-basis field; a retention period for unconverted leads with a purge job; erasure across all three stores; outreach blocked when opted out.
Lane: Devin, Codex (notice), Lead (policy). Verified absence in code; legal requirement not assessed.

**SJ-15. P1. The sales pages are outside the one-product design.**
What: no sales page imports `@aivo/admin-ui`; only `apps/web` does. District-launch screens are English-only, with internal codes as eyebrows (`district-launch/page.tsx:8`, `[orderId]/page.tsx:11`) and raw status words (`ContractRegister.tsx:54`). `PilotsClient.tsx:27,241` uses a hex palette and `#7C3AED`. The session-ended card is violet (`LeadsInboxClient.tsx:726`), beyond D1's one place.
Who: all operators.
Fix direction: rebuild on the D14 queue and pipeline parts; localise; remove hex values.
Lane: Codex. Partly tracked (D14 BRIEF section 3).

**SJ-16. P2. Provision wizard links and copy.**
What: the result screen links to `/admin/district/schools/import` and `/admin/district/teachers/import`, which do not exist on the console host (no route or rewrite), and to `/platform/curriculum-mappings`, which sales cannot open (`ProvisionWizard.tsx:155-156`). The subtitle says "pilot or subscription", but the wizard only creates pilots. "Open signed subscriptions" is hard-coded English (`ProvisionWizard.tsx:192`).
Lane: Codex. Verified.

**Tests that exist:** inbox (`leads/__tests__/leads-inbox.test.tsx`, four d01 probes), admin-svc leads and C12 handoff (`tests/leads.test.ts`, `c12-*`, `lead-handoff-*`), the deal workflow (`s1-sales-workflow.test.ts`, `DealWorkspaceAndOrdersQueue.test.tsx`), district launch (`launch-model.test.ts`, `launch-screens.test.tsx`, `district-launch-ops.test.ts`), and pilots (`PilotsClient.test.tsx` with the grid mocked, `ProvisionWizard.test.tsx`, identity `pilot-create.test.ts`, billing `pilot-status.test.ts`, `pilot-provisioning.test.ts`). None covers a lead record, outreach, the pilots list shape or the sales home.

## 3. Already tracked elsewhere

- The leads queue and board layout (count tiles, search, table, "Move to" board): D14 `admin-dashboards/BRIEF.md` section 3, `interaction-spec.md` section 11, and `data-inventory.md:119` (Phase B item 4). The data behind it (SJ-1, SJ-2, SJ-9) is not tracked.
- Pilot end and convert decisions with a transition ledger: B10d, PR #582 (open draft, behind `AIVO_PLATFORM_CONTROL_PLANE_V2`, which `infra/k8s/web/platform-admin/base/web-platform-admin.yaml:69-70` says stays unset). Extend, success criteria, check-ins and the lead link are not in it.
- Rebuilt homes behind `AIVO_PLATFORM_HOME_V3` (off in production, same file line 74): D14. The missing sales sources (SJ-8) are not tracked, and `data-inventory.md:107` is wrong for sales.

## 4. Counts

P0: 6 (SJ-1 to SJ-6). P1: 9 (SJ-7 to SJ-15). P2: 1 (SJ-16).
