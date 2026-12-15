# Staff journeys: can every team do its whole job? (D18)

Review of 2026-12-14, read in code on the integration branch at `2ac66de66`, with read-only GitHub reads of the open control-plane pull requests #578 to #590. Nothing was run against a live service.

The owner asked:

- whether the sales team can provision pilots, go through the whole sales journey, reach out to people and keep a log of that outreach in the system;
- whether the admin has a full view of what every team does (sales, marketing, DevOps, security and the rest);
- whether each team's features are designed and built through to the backend, so that each person can do their work when they sign in;
- whether customer service can do its work;
- how marketing creates coupons, and whether that works end to end.

Fixes must follow the new design, one product from the first screen to the last journey of each user.

The staff console is `apps/platform-admin`, with nine roles: super admin, DevOps, finance, sales, marketing, security, support, engineering and customer care (`apps/platform-admin/src/lib/rbac/roles.ts`).

| Review | File | Findings | P0 | P1 | P2 |
| --- | --- | --- | --- | --- | --- |
| Sales and pilots | `staff-journeys/sales.md` | SJ-1 to SJ-16 | 6 | 9 | 1 |
| Customer support and care | `staff-journeys/support.md` | CS-1 to CS-17 | 6 | 8 | 3 |
| Marketing and coupons | `staff-journeys/marketing.md` | MK-1 to MK-15 | 2 | 10 | 3 |
| Oversight, DevOps, engineering, security, finance | `staff-journeys/ops.md` | OPS-1 to OPS-14 | 3 | 9 | 2 |
| Design of the staff console | `staff-journeys/design.md` | SD-1 to SD-17 | 0 | 11 | 6 |
| **Total** | | **79** | **17** | **47** | **15** |

## The answer in short

1. **Sales can sell, but cannot keep a record of reaching out.**
   - **What works:** sales receive discovery and partner enquiries, assign a lead to themselves, move it through six stages, open a deal, price and save quotes, record acceptance, and request fulfilment, which creates the tenant, seats and the first admin invitation. Sales can create a pilot.
   - **What does not:**
     - Sales cannot see a lead's email or message (SJ-1).
     - Nothing records outreach: no contact person, note, call, meeting, email, task, reminder or timeline (SJ-2).
     - "Issue to customer" sends nothing (SJ-3).
     - Sales cannot open the pilots page (SJ-4), and the pilots list is empty for everyone because of a response-shape mismatch (SJ-5).
     - A pilot cannot be extended, ended or converted (SJ-6), and paying customers are counted as pilots (SJ-7).
     - There is no sales reporting (SJ-8).
2. **Customer service cannot do its work end to end.**
   - **What works:** the case queue is real, saved and audited.
   - **What does not:**
     - In production the help center's Contact Support stores nothing and reaches no one, while promising a reply within hours (CS-1).
     - The bridge to the queue is broken in code (CS-2), and in-product "Contact support" writes to a table no screen reads (CS-3).
     - Support cannot reply to the customer (CS-4), find the account behind a case (CS-5), or fix or hand off the common problems (CS-6).
3. **Marketing does not create coupons; finance and super do.**
   - **What works:** marketing can only draft a percent-off "price campaign" for finance to publish. Coupons are real in billing-svc, and discount codes become real Stripe coupons.
   - **What does not:**
     - On the parent plan page a discount code is reserved and the screen says it is "applied at checkout", but checkout never sends it, so the parent pays full price (MK-1).
     - The marketing role can read every transactional email, with parent addresses next to children's names (MK-2).
     - Coupons skip the controls campaigns have (MK-4), and codes made in the Stripe dashboard work outside Aivo (MK-6).
     - Attribution stops at the marketing site (MK-8), and marketing has no analytics (MK-9).
4. **The admin cannot see all activity in one place.**
   - **The audit page:** it is titled "Global audit" but reads one of six audit stores (OPS-1), and cannot filter by team or target (OPS-2).
   - **Two consoles:** password sign-in opens the nine-role console, and Okta sign-in opens a separate eight-role console with no security role (OPS-4). Production's Okta settings point at a trial org (OPS-6).
   - **Security:** its register APIs exist, but the console says they do not (OPS-9).
   - **DevOps:** has no incident, on-call or status-page write (OPS-7).
   - **Finance:** cannot refund, see invoices or report revenue on the default path (OPS-11).
   - **Sessions:** a suspended operator keeps access for up to 30 minutes (OPS-5).
5. **The staff console is not yet one product with the rest.**
   - **Three looks:** a staff member can meet three consoles with three looks (SD-1).
   - **D14 parts unused:** no staff page uses the D14 parts (SD-2).
   - **Below the visual system:** violet is the logo colour and appears everywhere (SD-3), text is mostly 12 to 14 px (SD-6), buttons are 40 px (SD-7), and field borders are at 1.3:1 contrast (SD-8). A page the role cannot open sends staff home with no message (SD-9).
   - **Patterns with no approved sample:** record detail, activity timeline, form or editor, compose-and-log, case thread, approval step, denied state and staff sign-in.

## Every P0

| ID | Finding | Status |
| --- | --- | --- |
| SJ-1 | Sales cannot see a lead's email or message; `GET /leads/:id` and the export are not allowlisted | Verified in code by the review |
| SJ-2 | No outreach log: no contact, note, call, meeting, email, task, reminder or timeline (`packages/db/src/schema/admin.ts:228-288`) | Verified in code by the review |
| SJ-3 | "Issue to customer" only changes the quote's status (`services/admin-svc/src/routes/sales.ts:886-919`) | Verified in code by the review |
| SJ-4 | `pilots` is missing from the sales row of `ROLE_ACCESS`, so sales cannot open the pilots it creates | Re-read for this summary (`roles.ts`) |
| SJ-5 | The pilots grid reads `rows`, `items` and other keys (`lib/platform-api/grid.ts:48`); billing-svc answers `{ pilots }` (`pilot-status.ts:181`) | Re-read for this summary |
| SJ-6 | The pilot lifecycle stops at creation; the pilot drawer is read-only | Verified in code by the review |
| CS-1 | The production help-center Deployment sets only `PORT`, with a read-only filesystem (`infra/k8s/web/base/web-help-center.yaml:35-48`); the page promises a reply within a few hours | Re-read for this summary. The runtime write failure is inferred |
| CS-2 | The help center sends a shared secret where admin-svc expects a signed token, and reads `json.id` (`apps/help-center/src/lib/support.ts:232`) while admin-svc returns `{ ticket }` (`routes/support.ts:433`) | Re-read for this summary |
| CS-3 | In-product "Contact support" writes `contact_submissions`, which no screen reads | Verified in code by the review |
| CS-4 | Support cannot reply to the customer; case comments are internal only | Verified in code by the review |
| CS-5 | Support cannot find the account: learner routes are retired, user search is super only | Verified in code by the review |
| CS-6 | No common fix is in support's hands and no hand-off exists; API036 and API037 are declared only | Verified in code by the review |
| MK-1 | The plan-page code card reserves a discount; `startLearnerCheckout` sends no `couponCode` (`apps/web/src/lib/api/index.ts:2720-2726`); billing-svc applies a discount only `if (body.couponCode)` (`plans.ts:590`). The card has no flag and shows for every family not sponsored by an organisation | Re-read for this summary. Whether discount codes are live in production is not confirmed |
| MK-2 | Marketing holds `emails: read`; the outbox route accepts any `platform.read` (`services/admin-svc/src/routes/settings.ts:172`); subjects carry the learner's name (`comms-svc/src/lib/templates.ts:444`) | Re-read for this summary |
| OPS-1 | `/platform/audit` reads only `admin_audit_log`; five other stores hold staff writes | Re-read for this summary (`admin-svc/src/routes/audit.ts`) |
| OPS-4 | The sign-in path decides which console a person gets (`app/platform/layout.tsx:20-28`) | Re-read for this summary |
| OPS-9 | admin-svc serves security controls, risks, vendors and vulnerabilities; only incidents are allowlisted (`bff-allowlist.ts:134-136`); the page says "No API supplies vendor risk or vulnerability findings" (`messages/en.json:3486`) | Re-read for this summary |

Also re-read for this summary: the Okta issuer `trial-7047755` in the production overlay (OPS-6), and no `@aivo/admin-ui` import in `apps/platform-admin` (SD-2). Two pieces of sample data seen in the console's data layer ("Riverside USD", "Jordan P.") are dev-only and refused in production builds, so they are not findings.

## What already works

The backend is not empty, and the fixes build on it:

- **The deal path:** quote revisions, acceptance, finance authorisation and fulfilment, each audited with receipts.
- **Pilot creation:** with step-up.
- **The case queue:** with version guards and a required resolution note.
- **Billing:** coupons and bulk codes in billing-svc; price campaigns with step-up publishing to Stripe.
- **Support view:** guarded by role, expiry and audit.
- **Security, privacy and operations:** security incidents, privacy requests and exports, jobs, service cost and payment recovery.

## What runs through every team

1. **One console.** The live console (flag off) is closest to D1. The `AIVO_PLATFORM_CONTROL_PLANE_V2` console is a monochrome design of its own and is set in no manifest. Okta sign-in replaces both with the workforce console. Open pull requests #578 to #590 add service work for the V2 screens. A choice is needed before more staff screens are built.
2. **One activity log.** Staff writes land in six stores. Without one read model, the admin cannot see what each team does.
3. **Samples first.** The staff work pages need patterns that D14 did not draw. They are drawn and approved before the screens are rebuilt.
4. **Production settings.** Several gaps are settings, not code: the help center's database and service URLs, the Okta org, and role grants. These need the owner's approval.

## What it takes

The brief `../staff-journeys/BRIEF.md` (D18) sets out the target, rules, lanes, phases, Phase 0 items and the owner's choices.
