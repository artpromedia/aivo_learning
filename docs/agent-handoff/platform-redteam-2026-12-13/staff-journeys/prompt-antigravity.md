# Prompt for Antigravity: behaviour and proof for every staff journey (D18)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner asked whether each staff team can do its whole job in the system:

- sales, with pilots, outreach and a log of it;
- marketing, with coupons;
- customer service;
- an admin who sees what every team does.

Every gap is to be fixed through to the backend, in the new design, as one product.

**Your part.** You own:

- the interaction specification for the new staff patterns;
- behaviour: the denied state, focus and keyboard, and the parent consent card on web and mobile;
- the proof: contract tests where two services disagree today, and a Playwright journey for each of the nine roles.

Codex designs the screens. Devin builds the services. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `staff-journeys/BRIEF.md` in the same folder, above all section 3.2 (each role's journey)
3. `evidence/staff-journeys.md`, then the findings marked Antigravity in the five reviews in `evidence/staff-journeys/`:
   - SJ-2, SJ-5 and SJ-9;
   - CS-2, CS-4, CS-8, CS-10 and CS-11;
   - MK-1, MK-7 and MK-13;
   - OPS-1, OPS-2, OPS-9 and OPS-10;
   - SD-7 to SD-10, SD-15 and SD-17.

   Each review ends with a "Tests that exist" list. Start from those tests.
4. `DECISIONS.md` D14, D15 and D18; `admin-dashboards/interaction-spec.md`
5. `apps/platform-admin/src/lib/auth/console.ts`, `src/lib/auth/session.ts`, `src/app/platform/layout.tsx` and the console's existing Playwright tests

If the `staff-journeys` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Your open D14 to D17 items keep their order in `lead-status.md`. D18 Phase 0 tests come after release work.

## Phase 0: stop the harm (no gate needed)

Write a test for every T item that fails on the base and passes after the owner's fix. Pair with Devin, Codex or the lead as the BRIEF names. Yours in particular:

- **T1 (MK-1).**
  - **Browser:** a parent reserves a discount code on the plan page and starts checkout. The checkout request carries the code, and the reservation is consumed.
  - **Unit:** `startLearnerCheckout` sends `couponCode`.
  - Both fail on the base today.
- **T4 (SJ-5).** A pilots grid test with the grid not mocked (`pilots/__tests__/PilotsClient.test.tsx:24` mocks it today). It fails while `adaptPage` ignores `pilots`.
- **T6 (OPS-9).** Security and super read each register through the BFF; every other role is refused.
- **T7 (OPS-1, OPS-2).** The audit page's filters reach admin-svc with the right parameters. Times show the zone.
- **T8 (MK-7).** Parent and teacher tokens are refused when redeeming a provisioning code. A tenant admin succeeds (`coupon-hardening.test.ts` uses only parent tokens today).
- **T12 (OPS-10, CS-11).** A failed health read shows no counts. Support tiles never claim a total they did not read.
- **T13, the denied state (SD-9).**
  - **The defect:** `requireConsole` redirects a role that cannot open a page to `/platform` (`lib/auth/console.ts:75`).
  - **The fix:** render the denied state in place, with the right HTTP status, Codex's copy and focus on the heading. No redirect.
  - **The tests:** one for each role, opening one page it cannot reach.
- **Contract test for the help-center bridge (CS-2).** Assert what the help center sends and what admin-svc accepts and returns: the credential, the body and `ticket.id`. Mark it as expected to fail until Devin's intake route lands. Do not skip it.

## Phase A: specification and plan (no product code)

1. **Interaction specification,** as `staff-journeys/interaction-spec.md`, for the ten patterns Codex is drawing:
   - **Record detail:** tab order, where focus goes after an action, how the timeline loads more, and how a stale record is shown.
   - **Compose and log:** required fields, draft keeping, what happens on a send failure, and how a logged entry appears without a reload.
   - **Case thread:** the customer-visible reply and the internal note told apart for screen readers, and confirmation before anything goes to a customer.
   - **Approval step:** reason, second approver, step-up and receipt. What the drafter sees when they try to approve their own.
   - **Forms and pickers:** search, keyboard selection, "none found", and errors tied to their field (SD-8).
   - **Wizard:** steps, back without loss, resume, and a partial success such as "pilot created, invitation not sent" (SJ-13).
   - **The lead and deal pipeline** on the D14 board: keyboard moves and the reason a move needs.
   - **The denied and read-only states,** and **staff sign-in and MFA** for both methods.
2. **The role journey test plan,** as `staff-journeys/test-plan.md`. For each of the nine roles, the steps in BRIEF section 3.2 as a Playwright test. For each step, say:
   - the fixture it needs (from Devin's fixture plan);
   - the write it makes;
   - the activity log entry it must leave under that role;
   - the refusals it checks: the role's own denied pages, and another tenant's record.

   Say which tests run hermetic in the lead's new CI lane and which only on staging.
3. **Accessibility plan.** Keyboard-only and screen reader passes for each new pattern; contrast checks for fields (3:1) and role chips; 44 px targets; Arabic mirroring.

Commit, write the Phase A section of `report-antigravity-staff-journeys.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (after the gate)

For each step in BRIEF section 6.3, after Devin's data and Codex's screens land:

1. **Behaviour** to the specification: focus, keyboard, live regions, drafts kept, confirmation before customer-facing sends, step-up and the approval part.
2. **The parent support-view consent card (CS-8)** on web and mobile. Accept, decline and revoke call the decision route, and an in-session banner shows while staff view the account. Pair with Codex for the look and Devin for the route.
3. **The role journey tests,** one step at a time, as each team's step lands: support, then sales and pilots, oversight, marketing and finance. Each test checks the activity log entry under its role.
4. **Regression tests for every finding fixed,** in the lane where it belongs:
   - the comment write is atomic (CS-17);
   - paid orders are not counted as pilots (SJ-7);
   - a suspended operator is refused within the stated bound (OPS-5);
   - the campaign form offers only what the backend accepts (MK-5).
5. **Shared parts:** the 44 px button (SD-7), `scope` on table headers and logical direction (SD-15), each with a test that keeps it.

## Phase C: verify

Run every role journey on staging on the lead's run, with the test operators. Report each step's result, and the activity log entries found and missing. Fix what is yours.

## Not yours in this work

- **Codex:** visual design, samples, parts' look and catalogue copy.
- **Devin:** services, routes, schema and the data adapters.
- **Lead:** grants, the BFF allowlist, flags, CI workflows and production settings.

## You are done when

- Each of the nine roles has a Playwright journey that passes on staging, and every write it makes appears in the activity log under that role.
- A role that opens a page it cannot reach sees a denied state, never a silent redirect.
- The help-center bridge, the pilots grid and checkout with a code each have a contract test that passes.
