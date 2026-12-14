# Prompt for Devin: the services behind every staff journey (D18)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner asked whether each staff team can do its whole job in the system:

- sales, with pilots, outreach and a log of it;
- marketing, with coupons;
- customer service;
- an admin who sees what every team does.

Every gap is to be fixed through to the backend, in the new design, as one product.

**Your part.** You own the services, the schema and the wires behind those journeys:

- admin-svc, billing-svc, identity-svc, comms-svc, status-page-svc and audit-svc;
- the help-center server;
- `packages/db`;
- the console's data adapters in `apps/platform-admin/src/lib/platform-api/**`, except the allowlist, which is the lead's;
- the checkout call in `apps/web/src/lib/api`.

Codex designs the screens. Antigravity owns behaviour and tests. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `staff-journeys/BRIEF.md` in the same folder
3. `evidence/staff-journeys.md`, then every finding marked Devin in the five reviews in `evidence/staff-journeys/`:
   - `sales.md`: SJ-1, SJ-2, SJ-3 and SJ-5 to SJ-14;
   - `support.md`: CS-1 to CS-11, CS-13, CS-14 and CS-17;
   - `marketing.md`: MK-1, MK-2, MK-4 to MK-10, MK-14 and MK-15;
   - `ops.md`: OPS-1 to OPS-5, OPS-7, OPS-8, OPS-11 and OPS-13;
   - `design.md`: SD-8 (the lookup reads).
4. `DECISIONS.md` D14, D15 and D18; `apps/platform-admin/CONTROL_PLANE.md`; `docs/admin/platform-admin-backend-build-list.md`
5. The open control-plane pull requests #578 to #590, read only. Their service work is kept, and you build on it rather than beside it.

If the `staff-journeys` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Anything that returns from the release comes first, then your open items from D15 to D17 in the order `lead-status.md` gives. Of D18's Phase 0, T1, T2, T8 and T14 come first, because they touch money and family data.

## Phase 0: stop the harm (no gate needed)

Each item needs a hermetic test that fails on the base and passes after your commit.

- **T1, the discount at checkout (MK-1).**
  - **The defect:** the plan-page card reserves a code, but `startLearnerCheckout` (`apps/web/src/lib/api/index.ts:2720-2726`) sends no `couponCode`, and billing-svc applies a discount only `if (body.couponCode)` (`services/billing-svc/src/routes/plans.ts:590`).
  - **The fix:** carry the reserved code into the checkout body, and consume the reservation (`discount-reservations.ts`) when the session is created or the webhook confirms it.
  - **The test:** from the card's reservation through the wire to the Stripe session body. Antigravity writes the browser half.
- **T2, outbox masking (MK-2).** In admin-svc's outbox read (`services/admin-svc/src/routes/settings.ts:105, 172, 207`), mask the recipient and the subject on the server for every role except super and support, including the search by email. The lead removes marketing's grant in the same window.
- **T4, the pilots list (SJ-5).** Add `pilots` to `adaptPage` in `apps/platform-admin/src/lib/platform-api/grid.ts:48`; billing-svc returns `{ pilots }` (`pilot-status.ts:181`). Make the Active and Expired tabs filter correctly, or tell Codex to remove them until the service supports them. Antigravity adds a grid test without the mock.
- **T8, pilot code roles (MK-7).** In billing-svc's coupon redeem (`coupons.ts:677, 714`), a PROVISIONING code needs a tenant admin role. Validate tier and plan against the catalogue before `provision-tenant.ts:55` writes them. Test with parent and teacher tokens refused.
- **T9, console audit delivery (OPS-3).**
  - `emitPlatformAuditAcked` (`apps/platform-admin/src/lib/auth/audit.ts:114-116`) sends the service credential audit-svc requires (`services/audit-svc/src/server.ts:41-56`).
  - The deprecated wrapper stops discarding the delivery status.
  - The learner-view audit records the operator's reason, not a fixed string (`learners/[id]/profile/route.ts:136`).
- **T10, live sessions (OPS-5).**
  - **The defect:** the BFF re-mints backend tokens from the cookie with no check (`api/bff/[svc]/[...path]/route.ts:258-268`).
  - **The fix:** refuse a session whose staff member is suspended or whose role changed, within a bound you state, for example a short cache. Legacy deactivate also revokes sessions (`staff.ts:436-465`).
  - **If identity-svc has no read for this today:** write the proposal first and say so; it goes to the head of the Gate B list.
- **T11, status page actor (OPS-8).** `status-page-svc/src/statuspage/audit.ts:42` records the actor, not `null`.
- **T12, support counts (CS-11).** Give Codex the service's `total`. If counts by status and priority need a new read, propose it (proposal 3), and Codex labels the tiles honestly in the meantime.
- **T14, coupon writes (MK-4, first half).**
  - Coupon create and bulk create (`coupons.ts:280-332, 334-425`) need step-up and an idempotency key, as price campaign publish does.
  - The campaign gate (`price-campaigns.ts:525-527`) applies to every DISCOUNT code, with or without a campaign row.
  - The audit write is awaited and its result returned, so the console stops saying "Audit confirmation is unavailable".

## Phase A: proposals (no product code)

1. **The twelve Gate B proposals** in BRIEF section 6.2, each as `proposal-d18-<topic>.md`. Put the smallest option first, and say what the screen shows without it. Write proposal 1 (support intake) first: the lead may take it to the owner ahead of the rest. For each proposal:
   - **Tables and columns,** with migrations that only add.
   - **Routes,** with their permission and tenant scope, and the refusal test for each.
   - **Audit:** what each write records (actor, role, action, target, tenant, reason, outcome), and in which store.
   - **Personal data:** which fields are personal, who may read them unmasked and why, and how long they are kept.
   - **Receipts and idempotency** for every money write.
   - **Fit with the open pull requests:** where B1 (record search), B4 (learner context), B5 (workforce reads), B10d (pilot decisions) and B10g (support mandate) already cover part of it.
2. **The activity log (proposal 8).**
   - Compare a read model over the six stores with routing every producer to one store: `admin_audit_log`, `audit_events`, `audit_events_v2`, `enterprise_audit_events`, `staff_audit_ledger` and `district_activity_log`.
   - Name every producer and which store it writes today (`billing-svc/src/lib/audit.ts:152`, `identity-svc/src/routes/auth.ts:1555`, `packages/audit-client/src/emit.ts:34`, `status-page-svc/src/statuspage/audit.ts:49`, and the rest).
   - Say how the team filter is derived, and how audit-svc's refusal of platform staff (`audit-svc/src/routes/events.ts:39-48`) is resolved.
3. **Lookup reads (SD-8).** The reads Codex's pickers need in place of typed IDs and JSON: operators by role for case and lead assignment, tenants, schools, contracts and subscriptions for the deployment form.
4. **Fixture plan.** How the hermetic lanes and the staging test tenant get one test operator for each of the nine roles, and the records each journey needs: leads in each stage, a pilot near expiry, an open case with a requester, a pending code request, an incident. Use the smallest mechanism a production build refuses (SHARED-BRIEF rule 5).

Commit, write the Phase A section of `report-devin-staff-journeys.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (after the gate)

Build each step in BRIEF section 6.3 as the owner approved it, landing your part before Codex starts the screen:

1. **Support.**
   - **Intake:** the internal intake route; the help center reads `ticket.id` (`apps/help-center/src/lib/support.ts:232`) and sends requester fields; in-product requests reach the same intake, with account context (CS-3).
   - **Health:** the help center fails its health check when support persistence is not durable (CS-1).
   - **Reply and notices** through comms-svc (CS-4).
   - **Fixes and hand-offs:** API036 and API037; the hand-off record (CS-6).
   - **Case basics:** case number, age, counts, and assignee lookup (CS-10, CS-11).
   - **Support view:** started from the case with the subject and case ID, rendered through the support-view proxy (CS-7); the customer consent decision route wired for Antigravity's card (CS-8).
   - **One queue (CS-12):** retire the help center's triage inbox once its requests reach admin-svc.
   - **Atomic comments:** the comment insert, version bump and audit in one transaction (CS-17).
2. **Sales and pilots.**
   - **The lead:** the lead read on the wire (SJ-1).
   - **Outreach:** contacts, activities, tasks and reminders; outbound email through comms-svc honouring suppression (SJ-2).
   - **Leads in one place:** every enquiry type into `lead_submissions`, with a new-lead alert (SJ-10).
   - **The quote:** the document and its delivery receipt (SJ-3).
   - **The deal:** setup fields; close, cancel and suspend on the wire; lead stage set when the deal closes (SJ-11).
   - **District launch:** `districtId` and the masked invitation receipt on the order view (SJ-12).
   - **Pilot lifecycle,** built on B10d (SJ-6). An engagement type, so paid orders stop being stamped as pilots (`sales/fulfillment.ts:228`, `pilot-provisioning.ts:154,177,193`), and conversion measured honestly (`trial-conversion.ts:73-77`) (SJ-7).
   - **Invitations:** a result separate from the pilot result, and resend (SJ-13).
   - **Reporting:** the sales home and report reads (SJ-8).
   - **Lead privacy** as the owner decided (SJ-14).
3. **Oversight.**
   - **The activity log** and its filters (OPS-1, OPS-2).
   - **Super home panels:** support, sales, marketing, security, DevOps and finance (CS-13, SJ-8, MK-9).
   - **Security:** register writes on the wire (OPS-9).
   - **DevOps:** incident and status writes (OPS-7).
   - **Sign-in:** one session whatever the method (OPS-4), with the lead's plan; the Cloudflare identity bound to the session (OPS-13).
4. **Marketing and finance.**
   - **Coupons:** code requests and maker-checker; receipts and the second person (MK-3, MK-4); publisher different from drafter for price campaigns (MK-15).
   - **The campaign form:** field-level errors returned for refused draft options; edit and delete for drafts (MK-5).
   - **Stripe codes** as decided (MK-6).
   - **Attribution:** UTM and code through sign-up to the subscription; a campaign registry; stored events (MK-8, MK-9).
   - **Consent:** inputs for the audience export (MK-10).
   - **Newsletter and pad consent** (MK-14).
   - **Finance:** refunds, invoices and revenue on the default path (OPS-11); currency on MRR (OPS-12).

**Authorisation.** Every new or changed route keeps a tenant or role scope, and a test proves the refusal outside it. No route returns family or learner personal data to a role without a reason it holds (BRIEF rule 4). Every write records the fields in BRIEF section 3.3.

Every item needs a hermetic test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-devin.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## Not yours in this work

- **Codex:** components, CSS, samples and catalogue copy for screens.
- **Antigravity:** behaviour, the parent consent card's screens and the Playwright tests.
- **Lead:** grants, the BFF allowlist, flags, manifests, secrets and other production settings.

You add a message key only for a string your code owns, in all ten locale files, without reordering the file.

## You are done when

- A help request from anywhere becomes a case with its requester, and support's reply reaches the customer.
- Every sales and support write is saved, audited and visible in one activity log under its team.
- A discount code reduces the price at checkout.
- No role reads family email or a learner's name without a reason it holds.
