# Staff journeys: shared brief (D18)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full. D14 (the admin dashboards) and D15 (one product) apply to every staff screen this work touches.

## 1. What the owner asked

On 2026-12-14 the owner asked whether each staff team can do its whole job in the system when it signs in, with every feature designed and built through to the backend:

- **Sales:** can they provision pilots, go through the whole sales journey, reach out to people, and keep a log of that outreach in the system?
- **Oversight:** does the admin have a full view of what every team does, including sales, marketing, DevOps and security?
- **Customer service:** can they do their work?
- **Marketing:** how are coupons created, and does that work all the way to the backend?

The owner asked for every gap to be shared among the four agents, with prompts. The fixes must follow the new design: one product from the first screen to the last journey of each user.

The review is `../evidence/staff-journeys.md`, with five detailed reviews in `../evidence/staff-journeys/`: sales (SJ), support (CS), marketing (MK), oversight and operations (OPS) and design (SD). It has 79 findings, 17 of them P0.

## 2. What is wrong today

1. **Sales cannot keep a record of reaching out.**
   - Sales cannot see a lead's email or message, and there is no lead page (SJ-1).
   - Nothing records outreach: no contact person, note, call, meeting, email, task, reminder or timeline (SJ-2).
   - "Issue to customer" sends nothing (SJ-3).
2. **Pilots stop at creation.**
   - Sales can create a pilot but cannot open the pilots page (SJ-4), and that page's list is empty for everyone (SJ-5).
   - A pilot cannot be extended, ended or converted, and is not linked to its lead (SJ-6). Paying customers are counted as pilots (SJ-7).
   - A failed invitation reads as a failed pilot and cannot be resent (SJ-13).
3. **Customer service cannot serve a customer end to end.**
   - In production the help center's Contact Support stores nothing and reaches no one, while promising a reply within hours (CS-1).
   - The bridge from the help center to the case queue is broken in code (CS-2). In-product "Contact support" writes to a table no screen reads (CS-3).
   - Support cannot reply to the customer (CS-4), find the account (CS-5), fix the common problems or hand them to the team that can (CS-6).
4. **Marketing's discount codes fail at checkout, and marketing sees family data it should not.**
   - A parent who enters a discount code is told it is "applied at checkout", but checkout never sends it. The parent pays full price (MK-1).
   - The marketing role can read every transactional email, with parent addresses next to children's names (MK-2).
   - Marketing cannot see or request coupons (MK-3). Coupon writes have no step-up, receipt or second person (MK-4), and codes made in the Stripe dashboard work outside Aivo (MK-6).
   - Any user of a tenant can redeem a pilot code that changes the tenant's seat limit (MK-7).
5. **The admin cannot see all activity.**
   - The page titled "Global audit" reads one of six audit stores (OPS-1) and cannot filter by team (OPS-2). The console's own high-risk events are refused by audit-svc (OPS-3).
   - The sign-in method decides which console a person gets: password sign-in opens the nine-role console, Okta opens an eight-role console with no security role (OPS-4). Production's Okta settings point at a trial org (OPS-6).
   - A suspended operator keeps access for up to 30 minutes (OPS-5).
6. **Teams other than sales, support and marketing are missing core work.**
   - **Security:** its register APIs exist, but the console says they do not (OPS-9).
   - **DevOps:** has no incident, on-call or status-page write (OPS-7). System health shows zeros when its read fails (OPS-10).
   - **Finance:** cannot refund, see invoices or report revenue on the default path (OPS-11).
7. **The staff console is not one product with the rest** (SD-1 to SD-17).
   - **Three consoles:** a staff member can meet three consoles with three looks, depending on a flag and the sign-in method (SD-1).
   - **No D14 parts:** no staff page uses `@aivo/admin-ui` (SD-2).
   - **Below the visual system:** violet everywhere (SD-3), 12 to 14 px text (SD-6), 40 px buttons (SD-7), and field borders at 1.3:1 contrast. Forms ask for IDs and JSON (SD-8).
   - **Denied pages:** a page the role cannot open sends staff home with no message (SD-9).
   - **Ten page types have no approved sample:** record detail, activity timeline, form or editor, wizard, compose and log, lead and deal pipeline, case thread, approval step, denied state, and staff sign-in.

What already works and stays:

- **Sales:** the deal path, with quotes, acceptance, finance authorisation and fulfilment, each audited with receipts.
- **Pilots:** pilot creation, with step-up.
- **Support:** the case queue, with version guards and a required resolution note.
- **Billing and marketing:** coupons in billing-svc, and price campaigns with step-up publishing.
- **Support view:** guarded by role, expiry and audit.
- **Security, privacy and operations:** security incidents, privacy requests and exports.

## 3. The target

### 3.1 One console, one sign-in

Every staff member signs in once and lands in the same console, whatever the sign-in method. That console is built from the D14 parts and follows D1, with one role model of nine roles. Every page a role cannot open shows a denied state in place, naming who can grant access. The owner's choice 1 settles which console this is. The recommendation is the live `PlatformShell`.

### 3.2 Every team's journey, end to end

| Role | Signs in and can, in the console, with every write saved and audited |
| --- | --- |
| **Sales** | See new leads as they arrive, with an alert. Open a lead record with the contact, message, source and UTM. Add contacts. Log a call, meeting, email or note, and set the next step with a due date and a reminder. Send an email from Aivo, logged on the record. Move the stage. Open a deal with the organisation, payer, recipients and kind. Quote, send the quote document, and record acceptance. Create a pilot from the lead with goals. Run check-ins; extend, end or convert the pilot to a deal. Resend a failed invitation. See the pipeline, conversion and their own activity |
| **Marketing** | Register a campaign. Request codes for it. See redemptions, and the funnel from the site through sign-up to a subscription. Export a consented audience. Review public claims on time. No family email, no learner name, no learning content edits (choice 5) |
| **Finance** | Approve or refuse code requests and price campaigns. A drafter never approves their own; above the owner's thresholds, a second person. Issue refunds. See invoices and revenue by currency. Authorise orders. Every money write has step-up, an idempotency key and a receipt |
| **Support** | Receive every help request, from the help center or the product, as a case with a number, the requester, the account and an age. Find the account. Reply to the customer by email, logged on the case. Resend an invitation, recover sign-in or reset MFA. Hand a refund, privacy request, Focus release or correction to the owning team, linked to the case. Open a support view from the case, with consent where the policy requires it. Resolve, and the customer is told |
| **Care** | The support journey without the support view, plus status and Focus read (choice 7) |
| **DevOps** | Declare and update an incident and post it to the status page, audited with the actor (choice 8). See health honestly. Manage flags and jobs |
| **Security** | Work the control, risk, vendor and vulnerability registers. Work incidents, access reviews and support-view reviews. Read the full activity log |
| **Engineering** | Receive escalations from support, linked to the case. Read health, jobs, flags and the activity log |
| **Super admin** | Everything above, plus one activity log across every store, filterable by team, person, action, target, tenant and time. A home with a panel for each team: support backlog and age, sales pipeline and pilots, marketing funnel, security registers, DevOps incidents, finance approvals. Grant super seats only through the privileged-seat process (choice 3) |

### 3.3 One activity log

Every staff write records the actor, the role (team), the action, the target, the tenant, the reason, the time and the outcome. The super admin, Security and Engineering read one log across every store: `admin_audit_log`, `audit_events`, `audit_events_v2`, `enterprise_audit_events`, `staff_audit_ledger` and `district_activity_log`. Devin's proposal chooses between a read model over the stores and routing every producer to one store. No audit write is fire-and-forget, and none comes back with no actor.

### 3.4 One design

- **Every staff page:**
  - built from `packages/admin-ui` parts;
  - in the D1 colours, with violet in one place;
  - 16 px body text and 44 px targets;
  - field borders at 3:1 or better, with pickers in place of typed IDs and JSON;
  - honest states: a failed read is never zero or empty, and a denied page says so;
  - one staff glossary, ten locales.
- **New patterns:** the ten patterns with no sample are drawn and approved before any screen is built on them.
- **Customer-facing surfaces that staff work reaches** follow D15: the help center's contact and status pages, the parent consent card, the plan-page code card and the quote email.

## 4. Rules for this work

1. **Gates as in D15.**
   - Phase 0 uses existing tokens and parts and needs no gate.
   - Visual changes wait for the owner's approval of the samples.
   - A migration, new route or changed contract waits for Gate B.
2. **One console from now on.** No new screen is built in `PlaneFrame` or `WorkforceConsole`. Phase 0 fixes go where the defect is. After choice 1, new staff screens go only into the chosen console.
3. **Every write is saved and audited** as in section 3.3, in the same transaction as the write where the store allows it (CS-17).
4. **Least access to personal data.**
   - A role sees a family's or learner's personal data only for a reason it holds: a case, a lead it owns, or a record it manages.
   - Everywhere else the data is masked on the server, not in the browser.
   - No marketing view shows a learner's name.
   - Widening any role's access to personal data waits for the owner.
5. **Money writes** carry step-up, an idempotency key and a receipt. The drafter cannot approve or publish. A second person is needed above the owner's thresholds (choice 6).
6. **Buttons say what they do.** A label promises only what the code does ("Mark as issued", not "Issue to customer", until the quote is sent).
7. **No gate is weakened.** No test is removed, skipped or loosened to get green. The rbac and capability-parity tests change only with the grant they describe.
8. **Grants, the allowlist and flags are the lead's.** These change only by the lead's commit:
   - `ROLE_ACCESS` and `packages/security` permissions;
   - the BFF allowlist (`apps/platform-admin/src/lib/platform-api/bff-allowlist.ts`);
   - the flags `AIVO_PLATFORM_CONTROL_PLANE_V2`, `AIVO_PLATFORM_HOME_V3` and `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`.
9. **Production settings change only through the lead, with the owner's approval.** These are manifests, secrets, the Okta org, Stripe settings and email relays.
10. **No new runtime dependency** (SHARED-BRIEF rule 9). An inbound email provider or a CRM needs the lead's approval first.

## 5. Who does what

| Agent | Owns in this work |
| --- | --- |
| Codex | Samples in `design/samples/2026-12-staff/**` for the ten missing patterns and one screen per team, with the official logo embedded and the logo gate. The new parts in `packages/admin-ui` (field, dialog, record header, timeline, compose and log, approval step, denied state). After the gate: the visual layer and catalogue copy of `apps/platform-admin/src/app/platform/**` and its components, the help center's contact and status copy, the plan-page code card copy in `apps/web`, and the staff glossary |
| Devin | The services: admin-svc (leads, deals, support, audit, security, settings), billing-svc (coupons, pilots, refunds, invoices), identity-svc (pilots, invitations, recovery, sessions, support view), comms-svc (outbound email, templates, suppression), status-page-svc, audit-svc and the help-center server (`apps/help-center/src/lib/**`, `src/app/api/**`). The schema in `packages/db`. The wires: `apps/platform-admin/src/lib/platform-api/**` (adapters, not the allowlist) and the checkout call in `apps/web/src/lib/api`. The Gate B proposals |
| Antigravity | The interaction specification for the new patterns. Behaviour: the denied state, focus, keyboard and the parent consent card on web and mobile. The tests: unit, contract (help center to admin-svc, the pilots grid unmocked, checkout with a code), a Playwright journey for each role, and accessibility checks |
| Lead | Grants and their tests, the BFF allowlist, flags, the one-console plan and the role model, production settings for the owner's approval, CI for the platform browser tests (AD-21), the gate page, integration, pull requests and release |

## 6. Phases and gates

| Phase | Codex | Devin | Antigravity | Lead |
| --- | --- | --- | --- | --- |
| **0 · Stop the harm** (now) | T5, T6, T7, T12, T13 copy and states | T1, T2 masking, T4, T8, T9, T10, T11, T14 | Tests for every T item; T13 behaviour | T2 and T3 grants, T6 allowlist, T15 settings list |
| **A · Design, maps, proposals** (no product code) | Samples for the ten patterns and one screen per team, four widths and Arabic; the staff glossary; the migration list onto `admin-ui` | Gate B proposals (section 6.2); the activity log proposal; a fixture plan for each role | Interaction specification for the new patterns; the role journey test plan | The one-console plan and role model (choice 1); the production settings list; the CI lane for platform browser tests; the gate page |
| **Gate (owner)** | | | | Samples, proposals and the choices in section 8 |
| **B · Build** (in the order of section 6.3) | Screens for each step, after Devin's data | Data and routes for each step, ahead of Codex | Behaviour and the role journey tests for each step | Grants, allowlist and integration after each step |
| **C · Verify** | Fixes | Fixes | Every role journey passes on staging | Staging evidence; the owner switches the console on, team by team |

### 6.1 Phase 0 items

Each item needs a test that fails on the base and passes after the fix.

| Item | Finding | Owner | What |
| --- | --- | --- | --- |
| T1 | MK-1 | Devin, Antigravity (test), Codex (copy) | Plan checkout sends the parent's reserved code. `startLearnerCheckout` carries `couponCode`, which billing-svc already reads (`plans.ts:590`), and the reservation is consumed. A test runs from the card through the wire to the Stripe session body. If this cannot land before the next release, the card stops saying the code is applied at checkout. The lead asks finance whether any discount code is live in production |
| T2 | MK-2 | Lead (grant), Devin (masking) | `emails` leaves the marketing row. The outbox route masks recipient and subject on the server for every role except super and support. Support's unmasked read becomes case-bound in Phase B |
| T3 | SJ-4 | Lead | Sales gets `pilots: manage`; the rbac and capability-parity tests change with it. The sales home's pilot KPIs then render (SJ-8, first half) |
| T4 | SJ-5 | Devin, Antigravity (test) | `adaptPage` reads `pilots` (no contract change). The Active and Expired tabs filter correctly, or are removed until the service supports them. A grid test runs without the grid mocked |
| T5 | SJ-3, SJ-13 | Codex | "Issue to customer" becomes "Mark as issued". The pilot failure message says the pilot may exist and to check the pilots list before retrying. The "atomically" sentence goes. Ten locales |
| T6 | OPS-9 | Lead (allowlist), Codex (copy), Antigravity (test) | The admin-svc read routes for controls, risks, vendors and vulnerabilities enter the allowlist for Security and super. `messages/en.json:3486` and its nine translations stop saying no API supplies them. A test shows Security reads and other roles are refused. The screens follow in Phase B |
| T7 | OPS-1, OPS-2 | Codex, Antigravity | The audit page is titled for what it reads and names the stores it leaves out. It shows the actor's role. It offers the filters admin-svc already accepts (`resourceId`, `tenantId`, `result`, `from`, `to`), and the "not available here" line goes. The success and failure counts show or are removed. Times are local, with the zone |
| T8 | MK-7 | Devin, Antigravity | Redeeming a provisioning (pilot) code needs a tenant admin role. Tier and plan are checked against the catalogue. A teacher token is refused in a test |
| T9 | OPS-3 | Devin | The console's audit posts carry the service credential audit-svc expects. A failed delivery is reported. The learner-view reason is the operator's reason |
| T10 | OPS-5 | Devin | The BFF refuses a session whose staff member is suspended or whose role changed, within a bound the proposal states. If identity-svc has no read for this today, the item moves to the head of the Gate B list |
| T11 | OPS-8 | Devin | Status page incident audit records the actor |
| T12 | OPS-10, CS-11 | Codex, Antigravity; Devin (counts) | System health shows no counts when its read fails. Support's tiles use the service's `total`, or say "in the newest 50" until a counts read exists |
| T13 | SD-9 | Antigravity (behaviour), Codex (copy) | A page the role cannot open renders a denied state in place, with no redirect, naming the role that can grant access. With existing parts |
| T14 | MK-4 (first half) | Devin | Coupon create and bulk create need step-up and an idempotency key. The campaign gate applies to every DISCOUNT code, with or without a campaign row. The audit write is awaited, and its result is shown. Receipts and the second person follow in Phase B |
| T15 | CS-1, OPS-6, MK-6 | Lead, Codex (copy) | The lead writes the production settings list for the owner: the help center's database, admin-svc and comms-svc settings and secrets; the Okta org; Stripe `allow_promotion_codes`. Until the help-center settings are approved and deployed, its contact page promises no reply time and no confirmation email, and a request that was not stored never shows a confirmation |

### 6.2 Gate B proposals (Phase A)

Devin writes `proposal-d18-<topic>.md` for each topic, smallest option first, saying what the screen shows without it. The lead may put the first proposal to the owner ahead of the rest, because the help center promises replies today.

1. **Support intake** (CS-1 to CS-3, first). An internal-service intake route on admin-svc for help-center and in-product requests. Requester email, request ID, topic, role and account on the case. The ticket ID stored back, and a contract test.
2. **Support reply and hand-off** (CS-4, CS-6, CS-14). "Reply to customer" through a comms-svc template, as a customer-visible timeline entry. Status notices. API036 (resend invitation) and API037 (sign-in recovery, MFA reset). A hand-off record with target team and linked record, visible in the owning console. Escalation targets.
3. **Case basics** (CS-10, CS-11, CS-13). Case number, first response and age, assignee picker read, counts by status and priority, and a support panel read for the super home.
4. **CRM core** (SJ-1, SJ-2, SJ-9, SJ-10). Contacts linked to organisation and lead; an activity table (type, actor, time, outcome, next step, due date); tasks and reminders into `/platform/notifications`; one lead store for every enquiry type; a new-lead alert; search, stage filter, paging, reassign and reopen.
5. **Outbound sales email** (SJ-2, SJ-3, choice 11). Send from a lead or deal through comms-svc, logged, honouring suppression. The quote document and its delivery receipt.
6. **Pilot lifecycle** (SJ-6, SJ-7, SJ-12, SJ-13). Lead and deal link, goals, check-ins, extend, end and convert, with B10d (PR #582). An engagement type (pilot or paid). The district ID and a masked invitation receipt on the order view. An invitation result separate from the pilot result, and resend.
7. **Lead privacy** (SJ-14, choice 12). Notice, consent and lawful basis, retention and purge, erasure across the three lead stores, and outreach blocked when someone has opted out.
8. **The activity log** (OPS-1, OPS-2, OPS-3, CS-17). The read model or single store, the team filter, the per-team views, and the transaction rule.
9. **Coupons and money** (MK-3, MK-4, MK-15, OPS-11, choices 4 and 6). Code requests from marketing; maker-checker and second person; receipts; publisher different from drafter. Refunds, invoices and revenue on the console's default path.
10. **Attribution and analytics** (MK-8, MK-9, MK-10). UTM and code kept through sign-up to the subscription; a campaign registry in place of the code constant; stored events; the funnel read; consent inputs from product opt-ins.
11. **Security, DevOps and identity** (OPS-4, OPS-7, OPS-9 writes, OPS-13, OPS-14). Register writes in the console; incident and status-page writes for DevOps; one session whatever the sign-in method; Cloudflare identity binding; the super seat process.
12. **Account lookup and support view** (CS-5, CS-7, CS-8, CS-9). Record search (B1) and case-bound learner context (B4) for the chosen console. Starting a support view from the case. The consent decision for the customer.

### 6.3 Phase B order

1. **Support:** intake, reply, account lookup, fixes and hand-offs, case basics, support view and consent card, one queue (CS-12), Care's map (CS-15).
2. **Sales and pilots:** lead record, outreach log, outbound email, inbox controls, deal setup with close, cancel and suspend (SJ-11), quote sending, pilot lifecycle, district readiness, sales home and reports, lead privacy, wizard links (SJ-16).
3. **Oversight:** the activity log and its screen, team views, the super home panels, the security registers, DevOps incidents and status writes, the one sign-in.
4. **Marketing and finance:** coupon scope and maker-checker, an honest campaign form (MK-5), Stripe codes (choice 13), attribution and analytics, consent inputs, content seat (choice 5), claims review (MK-12), refunds, invoices, revenue and currency (OPS-12), newsletter and pad consent (MK-14).
5. **Every remaining staff page** moves onto `admin-ui` parts and the glossary, page by page, from Codex's migration list (SD-2 to SD-17).

## 7. Done means

- [ ] Every Phase 0 item has a test that fails on the base and passes after the fix.
- [ ] Each of the nine roles signs in by either method and lands in the same console.
- [ ] Each role's journey in section 3.2 passes as a Playwright test on staging, with every write found in the activity log under that role.
- [ ] The super admin filters the activity log by team and sees every store's staff writes.
- [ ] A help request from the help center or the product becomes a case. The customer gets a confirmation and support's reply by email.
- [ ] A parent's discount code reduces the price at checkout, and a test pins it.
- [ ] No role without a reason sees a family email or a learner name, and a test pins it.
- [ ] Every money write has step-up, a receipt and, above threshold, a second person.
- [ ] Every staff page is built from `admin-ui` parts, matches an approved sample, and is in ten locales.
- [ ] The platform browser tests run in CI.
- [ ] No gate was weakened, and every production setting changed with the owner's approval.

## 8. Open choices for the owner

The lead asks these at the gate, recommendation first, and records each answer in `../DECISIONS.md` D18.

**One console and identity**

1. **Which console.** Recommended: the live `PlatformShell`, rebuilt on D14 parts, for both sign-in methods. V2's `PlaneFrame` and the workforce console are retired as screens. Their services and records (PRs #578 to #590, the workforce routes) are kept and shown inside `PlatformShell` pages. `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset.
2. **The Okta org.** Production points at a trial org. Recommended: a production Okta org (or the identity provider the owner already pays for) before any team is told to use SSO for daily work.
3. **The super admin seat.** Recommended: a written process in which two existing super admins approve, run by a script that records both approvals in the activity log. No self-service in the product.

**Who can do what**

4. **Marketing and coupons.** Recommended: maker-checker. Marketing drafts campaigns and code requests and sees redemption analytics. Finance approves and issues. No one person creates a live discount.
5. **Marketing and learning content.** Marketing can author and approve items that learners see. Recommended: content, item bank, curriculum and corrections move to a content seat, held by super until that seat exists. Marketing keeps read.
6. **Second-person thresholds.** Recommended: a second person for every 100% code, every provisioning code batch, and every refund or code batch above an amount the owner sets.
7. **Care's scope.** Recommended: as documented, Support without the support view. Care gets status and Focus read.
8. **DevOps and the status page.** Recommended: DevOps declares and updates incidents and posts them to the status page, audited with the actor. Super keeps the right.
9. **Support's own fixes.** Recommended: support resends invitations, recovers sign-in and resets MFA itself, which the staff policy already grants. Refunds, privacy requests, Focus releases and content corrections are hand-offs to the owning team, linked to the case.

**Customer contact and data**

10. **Support's reply channel.** Recommended: outbound email through comms-svc now, logged on the case. Inbound replies threaded later, once a provider is chosen (a new dependency, the lead's approval).
11. **Sales email from Aivo.** Recommended: yes, one email at a time from a lead or deal, logged, honouring suppression. No sequences or bulk sends in this work.
12. **How long unconverted leads are kept.** For the owner or counsel to set. Recommended: a fixed period with a purge job, and erasure across all three lead stores.
13. **Stripe dashboard promotion codes.** Recommended: off, so every code goes through Aivo's roles, audit and ledger. Finance first confirms whether any such code exists.

**Design**

14. **The internal band.** The live console shows a red band on every page; the approved D14 platform sample has none. Recommended: follow the approved sample.

## 9. Relation to other work

- **D14.** The rebuilt homes and the queue, pipeline and settings patterns are D14's. This brief adds the work pages, the role journeys and the missing patterns, and moves every staff page onto the same parts.
- **PRs #578 to #590 (B1 to B10).** Their service work continues, because the work in this brief needs it: record search, learner context, pilot decisions, support mandate and workforce reads. Their screens move into `PlatformShell` if the owner picks choice 1 as recommended.
- **Priority.** The release blockers come first, then the Phase 0 items that touch money and family data (T1, T2, T8, T14), then the rest of Phase 0. Phase A and the rest follow D15 to D17 in the order the owner sets at the gate.
