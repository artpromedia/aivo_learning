# Prompt for Claude Code (integration lead): every staff team's journey, end to end (D18)

Hand this whole file to the lead session.

---

You are the integration lead on `artpromedia/aivo_learning`, working on `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner asked whether each staff team can do its whole job in the system when it signs in. They named:

- sales: pilots, the whole sales journey, outreach and a log of it;
- marketing: coupons;
- customer service;
- an admin view of what every team does.

Every gap is to be fixed through to the backend, in the new design, as one product.

**Your role.** You own:

- order, gates and integration;
- the role grants and the BFF allowlist;
- flags, and the production settings list;
- CI for the platform browser tests.

You are the only agent that opens pull requests, runs or re-runs Actions, touches staging or deploys. Production needs the owner's approval each time.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/staff-journeys/BRIEF.md`
2. `evidence/staff-journeys.md`, then the five reviews in `evidence/staff-journeys/` (sales, support, marketing, ops, design)
3. `DECISIONS.md` D1, D14, D15 and D18
4. `apps/platform-admin/CONTROL_PLANE.md`, `docs/admin/platform-admin-backend-build-list.md` and `docs/admin/platform-admin-design-foundation.md` ("Session and access boundaries")
5. The open control-plane pull requests #578 to #590 (B1 to B10), read only
6. The three agent prompts in `staff-journeys/`
7. `lead-status.md`, for what is open now

The direction was written on `claude/laughing-ritchie-8qm4se`. If the integration branch lacks any commit of that branch (the `staff-journeys` folders or later owner answers in D18), merge it first.

## What the review found, for you

Several gaps are yours, because they sit in grants, the allowlist or production settings:

- **The pilots grant (SJ-4).** Sales can create pilots but `pilots` is missing from its row in `apps/platform-admin/src/lib/rbac/roles.ts`. The sales home's pilot figures are dropped for the same reason (SJ-8).
- **The email grant (MK-2).** Marketing holds `emails: read`, and the outbox shows parent addresses with learners' names in subjects.
- **The security allowlist (OPS-9).** admin-svc serves the control, risk, vendor and vulnerability registers, but only incidents are in `bff-allowlist.ts:134-136`.
- **The lead allowlist (SJ-1).** `GET /api/admin-svc/leads/:id`, `/leads/totals` and the export are not allowlisted.
- **The close, cancel and suspend routes (SJ-11)** exist in admin-svc with no allowlist entry.
- **Help center in production (CS-1).** `infra/k8s/web/base/web-help-center.yaml:35-48` sets only `PORT`, with a read-only filesystem. There is no database, admin-svc or comms-svc setting, so Contact Support stores nothing.
- **Okta (OPS-6).** The production overlay points `PLATFORM_SSO_ISSUER` at `trial-7047755.okta.com`.
- **Stripe (MK-6).** Plan and add-on checkouts set `allow_promotion_codes: true` (`billing-svc` `stripe.ts:635, 1104`).
- **Two consoles (OPS-4, SD-1).** Okta sign-in renders `WorkforceConsole` in place of every page (`app/platform/layout.tsx:20-28`). That console has eight roles, no Security mapping, no translations and its own hex CSS. V2's `PlaneFrame` console is a third look, behind a flag no manifest sets.
- **Grants that look wrong:** marketing can manage learning content (MK-11); Care lacks status and Focus read (CS-15); DevOps cannot write the status page (OPS-7).
- **No super seat process (OPS-14).**
- **No CI for the platform browser tests (AD-21).** Without it, none of the role journeys can be proven before merge.

## What must not slip

The release blockers in `lead-status.md` come first, including the run 1298 release pull request. Then schedule the Phase 0 items that touch money and family data: T1 (discount at checkout), T2 (marketing email access), T8 (pilot code role check) and T14 (coupon step-up). Then the rest of Phase 0. Do not take an agent off a release blocker without the owner's word.

## Your items

1. **Record and schedule.**
   - Add a "D18: Staff journeys" section to `lead-status.md`, with each agent's place in its order.
   - Confirm the lanes in BRIEF section 5 under a "D18 lanes" heading in `SHARED-BRIEF.md`, or change them and say so.
   - Open Phase 0 and Phase A.
2. **T2 and T3, the grants.**
   - Remove `emails` from the marketing row.
   - Add `pilots: manage` to the sales row.
   - Update the rbac test, the capability-parity test and any role matrix in docs in the same commit.
   - Confirm that the sales home now renders its pilot KPIs, and correct `admin-dashboards/data-inventory.md:107` if it still disagrees.
3. **T6, the security allowlist.**
   - Allowlist the admin-svc read routes for controls, risks, vendors and vulnerabilities for Security and super.
   - Leave the write routes until Codex's screens and Antigravity's tests are ready in Phase B.
   - Check each route's server permission before you add it. The allowlist never admits a role the service refuses.
4. **T15, the production settings list.** Write `staff-journeys/production-settings.md` for the owner. For each setting, give the file, the current value, the proposed value, what breaks without it, and who supplies the secret:
   - **Help center:** `DATABASE_URL`, `SUPPORT_SVC_URL`, `COMMS_SVC_URL`, `INTERNAL_SERVICE_TOKEN` and `COOKIE_SECRET`, or a volume, in the production overlay. Also the commented-out copy in `infra/k8s/overlays/hetzner/help-center.yaml:54-66`.
   - **Okta:** the issuer, client and ACR values in the production overlay and `values-production-identity-svc.yaml`.
   - **Stripe:** `allow_promotion_codes`. Ask finance first whether any Stripe-dashboard promotion code exists.
   - **CRM:** `CRM_WEBHOOK_URL`, unset today.

   Apply nothing to production until the owner approves each line.
5. **The one-console plan (choice 1).** Write `staff-journeys/one-console-plan.md`. It covers:
   - **The workforce console:** which of its screens and routes move into `PlatformShell` (approvals, refunds, access reviews, offboarding, config changes, reports, sessions).
   - **V2:** how its records, scoped feed and intel wiring move.
   - **Sessions:** how an Okta session and a password session produce the same session and the same nine roles, with Security mapped.
   - **Retiring the old consoles:** what retires, and when (`PlaneFrame`, the V2 sign-in branch, the monochrome remap, `workforce.css`).
   - **PRs #578 to #590:** how each one's service work is kept.

   Recommend the order. Build nothing before the owner answers.
6. **CI for the platform browser tests (AD-21).** Add a lane that runs `apps/platform-admin`'s Playwright tests on pull requests that touch the console, its services or `packages/admin-ui`. It is hermetic, with no staging. Make it required once it has passed 10 runs.
7. **Phase 0 review.** Check T1 to T15 as they land: each has a test that fails on the base. Run T1, T4, T8 and T13 yourself.
8. **Phase A and the gate.**
   - Check Codex's samples against BRIEF section 3.4 and the design review's pattern table (`evidence/staff-journeys/design.md` section 2).
   - Check Devin's twelve proposals, and Antigravity's interaction specification and journey test plan.
   - Put the samples, proposals and the 14 choices in BRIEF section 8 on the gate page, with the recommendation first. Choice 12 is for the owner or counsel; send it as soon as Phase A opens.
   - Proposal 1 (support intake) may go to the owner ahead of the rest.
9. **Phase B grants and allowlist, step by step.** For each step Devin and Codex finish, add only the grants and allowlist entries it needs, with tests. Expected, subject to the owner's answers:
   - **Care:** status and Focus read (choice 7).
   - **DevOps:** status-page write (choice 8).
   - **Marketing:** content read only (choice 5); coupons read and code requests (choice 4).
   - **Hand-off readers:** finance, Engineering and Security read the cases handed to them.
   - **Sales:** the lead, totals, close, cancel and suspend routes.
   - **Export:** the lead export, once retention is decided.
10. **The super seat process (OPS-14, choice 3).** Once the owner answers, write the process and the script that records both approvals in the activity log.
11. **Claims review (MK-12).** Add a CODEOWNERS entry for the public claims file, run the claims gate on pull requests into `main`, and fail it on an overdue `nextReviewAt`. 20 of 37 records are overdue today, so agree with the owner which claims are withdrawn and which are re-reviewed before the gate goes red on `main`.
12. **Integration.** Integrate after each step with the full checks. Keep `AIVO_PLATFORM_CONTROL_PLANE_V2` unset. `AIVO_PLATFORM_HOME_V3` and `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` change only by your commit, and in production only with the owner's approval.
13. **Phase C.** Run each role's journey on staging with a test operator for that role. Record which steps pass and which writes appear in the activity log under that role. The owner then switches the rebuilt console on, team by team.

## What to tell the owner, and when

- **When T1, T2, T8 and T14 land:** that discount codes now reach checkout, marketing no longer sees family email, pilot codes need a tenant admin, and coupon writes need step-up.
- **When the settings list is ready:** each production line to approve, starting with the help center.
- **When Phase A is in:** the gate page, the samples, the proposals and the 14 choices.
- **After each Phase B step:** which team can now do which step end to end, proven by which test.

## Reports

Write your own section in `lead-status.md` after each phase: what you checked, the commands, run ids and counts, and anything not checked.
