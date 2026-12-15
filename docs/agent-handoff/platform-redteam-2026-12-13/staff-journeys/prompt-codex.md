# Prompt for Codex (design lead): one staff console in the new design (D18)

Hand this whole file to Codex.

---

You are Codex, the design lead, on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner asked whether each staff team can do its whole job in the system:

- sales, with pilots, outreach and a log of it;
- marketing, with coupons;
- customer service;
- an admin who sees what every team does.

Every gap is to be fixed through to the backend. The fixes must follow the new design: one product from the first screen to the last journey of each user.

**Your part.** You own:

- the samples for the staff work pages no sample covers yet;
- the new parts in `packages/admin-ui`;
- after the gate, the visual layer and catalogue copy of every staff page, so that one console, built from D14 parts, serves all nine roles;
- the staff glossary;
- the copy fixes in Phase 0.

Devin builds the data. Antigravity owns behaviour and tests. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `staff-journeys/BRIEF.md` in the same folder
3. `evidence/staff-journeys.md`, then `evidence/staff-journeys/design.md` in full. In the other four reviews, read the findings marked Codex:
   - SJ-1, SJ-3, SJ-5, SJ-6, SJ-8, SJ-9, SJ-11, SJ-13, SJ-15 and SJ-16;
   - CS-1, CS-4, CS-5, CS-7, CS-8, CS-10, CS-13, CS-14 and CS-16;
   - MK-1, MK-5, MK-8, MK-9, MK-12, MK-13 and MK-14;
   - OPS-1, OPS-2, OPS-7, OPS-9, OPS-10, OPS-11 and OPS-12.
4. `DECISIONS.md` D1, D14, D15 and D18
5. The approved samples: `design/samples/2026-12-admin/` (D14) and `design/samples/2026-12-clean/` (D1). Also `admin-dashboards/interaction-spec.md`. The D15 drafts in `design/samples/2026-12-one-product/` are not approved, but are the nearest drafts for several patterns (design review section 2).
6. `packages/admin-ui/src/**` and the console's own parts in `apps/platform-admin/src/components/**`

If the `staff-journeys` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Your open D14 to D17 items keep their order in `lead-status.md`. D18 Phase 0 copy comes after release work and before new samples.

## Phase 0: stop the harm (existing tokens and parts, no gate)

Every string goes through the catalogue in all ten locales. Each item needs a test that fails on the base, which Antigravity writes with you.

- **T1, fallback copy (MK-1).** Only if Devin's checkout fix cannot land before the next release: the plan-page code card (`apps/web/messages/en.json:34994`) stops saying the code is applied at checkout.
- **T5 (SJ-3, SJ-13).**
  - "Issue to customer" (`messages/en.json:4234`) becomes "Mark as issued".
  - The pilot failure message (`ProvisionWizard.tsx:123`) says the pilot may have been created, and to check the pilots list before retrying.
  - The pilot dialog stops saying the invitation is sent "atomically" (`messages/en.json:4513`).
- **T6, security copy (OPS-9).** `messages/en.json:3486` stops saying no API supplies vendor risk or vulnerability findings, once the lead allowlists the reads.
- **T7, the audit page (OPS-1, OPS-2).**
  - The title and subtitle say what the page reads, and name the stores it leaves out.
  - Add the actor's role.
  - Offer the filters admin-svc already accepts (`resourceId`, `tenantId`, `result`, `from`, `to`), and remove the line saying they are not available.
  - Show local times with the zone.
  - Remove the success and failure counts, or fill them.
- **T12 (OPS-10, CS-11).**
  - System health shows no "Operational 0, Degraded 0, Down 0" strip when its read failed (`system-health/page.tsx:33-47`).
  - Support's tiles say "in the newest 50" until Devin's counts read exists.
- **T13, the denied state (SD-9).** Write the copy: which page, that this role cannot open it, and which role can grant access. Antigravity builds the behaviour.
- **T15, the help center (CS-1).** Until the lead's production settings are approved and deployed, the contact page (`apps/help-center/messages/en.json:201`, `:264`) promises no reply time, no confirmation email and no reply by email.

## Phase A: samples (no product code)

Put the samples in `design/samples/2026-12-staff/`, under the D15 sample rules: the official logo embedded, the logo gate, and D1 colours with violet in one place besides the brand. Use 16 px body text, 14 px metadata and 44 px targets. Field borders are at least 3:1 (the samples use `#817D94`), and the focus ring is 3 px at 3 px offset. Each sample comes at 1440, 1024, 768 and 390 px, with an Arabic version.

1. **The ten missing patterns** (design review section 2), each with loading, empty, partial, failed and denied states:
   - **record detail:** header, facts, timeline and actions, for a lead, a case and a tenant;
   - **activity timeline:** events and comments told apart, local time with zone;
   - **form or editor:** a coupon or code request, a price campaign, a pilot, a deployment with pickers in place of IDs and JSON, a status incident;
   - **wizard:** provision, export;
   - **compose and log:** email, call, meeting and note on a lead or a case, with a "next step" and a due date;
   - **lead and deal pipeline:** on the D14 board;
   - **case thread:** customer-visible replies against internal notes, told apart without colour alone;
   - **approval step:** reason, second approver, step-up and receipt, one part for every approval (SD-17);
   - **denied and read-only states;**
   - **staff sign-in and MFA,** for both sign-in methods, landing in the same console.
2. **One screen per team,** showing the journey in BRIEF section 3.2:
   - the sales lead record with its outreach log;
   - the support case with the reply and a hand-off;
   - the marketing campaign with the code request and its funnel;
   - finance approving a code request;
   - the Security registers;
   - a DevOps incident with its status post;
   - the super admin activity log filtered by team.
3. **Customer-facing pieces that staff work reaches,** following D15:
   - the help center contact and request status pages;
   - the parent support-view consent card, with accept, decline, revoke and the in-session banner (CS-8);
   - the plan-page code card;
   - the quote email.
4. **The shell question.** Draw the internal band both ways, with and without, for choice 14.
5. **The staff glossary** in the catalogue: one term each for people (staff), customers (organisation, district, school, family), sales (lead, deal, order, contract), support (case) and pilot, the product (SD-14). Add a plain-language rule for service names, reason codes and enums (SD-13).
6. **The migration list.** Every staff page in `apps/platform-admin/src/app/platform/**`, with the `admin-ui` parts it will use, the local parts it drops and its order. This covers the 21 local field styles, 15 hand-built dialogs and two `ReadFailure` parts (SD-2).

Commit, write the Phase A section of `report-codex-staff-journeys.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (after the gate)

Build each step in BRIEF section 6.3 after Devin's data for it has landed, matching the approved samples:

1. **New parts in `packages/admin-ui`:** field, dialog, record header, timeline, compose and log, approval step, denied state and status pill with an icon. Each has an Arabic story and a contrast check.
2. **Support:** the case page with thread, reply, hand-off and support view; the queue with case number, age and assignee picker; the consent card's look.
3. **Sales and pilots:** the lead record, outreach log, inbox controls, deal setup, quote sending, the pilot page with its lifecycle, district launch in the catalogue with its codes removed (SD-12), and the sales home.
4. **Oversight:** the activity log with team filters, the super home panels, the Security registers, DevOps incidents and status writes, and the one sign-in frame.
5. **Marketing and finance:** the campaign form offering only what the backend accepts and showing the server's field message (MK-5); code requests and approvals; the funnel; refunds, invoices and revenue by currency.
6. **Every other staff page,** from the migration list.

These changes apply on every page you touch:

- **Colour (SD-3):** interface violet maps to D1's `#6331C8` through `--access-accent`; secondary actions get an ink outline; violet only for the selected item.
- **Status (SD-4):** status colours from tokens, and the ratchet counts raw hues.
- **Role chips (SD-5):** the catalogue role name in ink on a neutral chip.
- **Type and targets (SD-6, SD-7):** 16 px body, 44 px buttons.
- **Tables and direction (SD-15):** `scope` on every header; logical direction properties.
- **No hex values** (SJ-15, CS-16, MK-13).

## Not yours in this work

- **Devin:** services, routes, schema and the data adapters.
- **Antigravity:** behaviour, focus, keyboard and the tests.
- **Lead:** grants, the BFF allowlist, flags and production settings.

## You are done when

- Every staff page is built from `admin-ui` parts and matches an approved sample, in ten locales.
- A staff member meets one console with one look, whatever their role or sign-in method.
- No staff screen shows a service name, a raw code or a typed ID where a person should be.
