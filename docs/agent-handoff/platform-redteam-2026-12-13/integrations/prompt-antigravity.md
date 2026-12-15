# Prompt for Antigravity: integration behaviour and proof (D20)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request or start a workflow; the lead does both.

**What the owner wants.** Districts connect Aivo to Clever, Google Classroom and Canvas. When a teacher posts work there to students enrolled in Aivo, it appears in Aivo and steers what Aivo teaches, like uploaded coursework.

**Your part.** You own:

- the refusal tests for the learner sign-in hole;
- the behaviour of the connect, review and sign-in journeys on web and mobile;
- the journey test from provider pull to lesson;
- accessibility;
- the live sandbox test plan.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `integrations/BRIEF.md`, above all sections 3, 4 and 6
3. `evidence/integrations.md`, above all IN-1, IN-2, IN-13, IN-15 and "Tests that exist"
4. `DECISIONS.md` D15, D16 and D20; `classroom-sync/BRIEF.md`
5. **The code:**
   - **Sign-in:** `e2e/tests/district-learner-adoption.spec.ts`;
   - **Classroom sync tests:** `e2e/tests/classroom-sync.spec.ts`, `e2e/utils/lms-stack/`;
   - **District console:** `apps/web/src/app/admin/district/integrations/page.tsx`, `CanvasConnectDialog.tsx`;
   - **Teacher:** `apps/web/src/components/` (`ClassSyncOverview.tsx`, `OptionalMatchCorrection.tsx`);
   - **Learner:** `WorkFeedClient.tsx`; on mobile, `LearnerMyWork.tsx`, `TeacherWeekly.tsx` and `Login.tsx`.

If the `integrations` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## Phase 0 (no gate). N1 first, today.

- **N1: refusal tests (IN-1).**
  - **Already written: commit `40b6dbaa3` on `claude/laughing-ritchie-8qm4se`.** It covers:
    - every provider and body shape (email, external ID, both, empty), refused with no token, no cookie and no database access;
    - a real rostered learner on Postgres, with no session row and no `lastLoginAt`;
    - the BFF path with and without a session, for every method and encoded variants;
    - the existing "no entry is shadowed by a hard denial" test, which fails if the route is allowlisted again.
  - **Your part.** Review these tests; do not write them again. Report any gap to the lead.
  - **The e2e spec.** `district-learner-adoption.spec.ts` signs in this way today. Mark the affected test as expected to fail, with the reason and a pointer to D20 proposal 1. Do not delete or skip it. It returns to green when Clever sign-in lands.
  - **Hand-off.** Push, and tell the lead at once.
- **N7: Clever controls in the district console (IN-2).** Connect, Reconnect and Sync for the Clever row, using the existing console parts and the routes Devin confirms.
  - **States:** not configured (the provider's credentials are missing), not connected, connecting, connected, sync running, sync failed with its reason, and needs re-authorization.
  - **Tests:** a Playwright test for each state, with the provider faked.
- **N9 (your part): correct product copy.**
  - The district checklist's "Clever SSO" line (`DistrictFirstRunChecklist.tsx:36`): say what works.
  - Delete the two unused Clever strings (`apps/web/messages/en.json:13915`, `:14458`) in every catalogue.

## Phase A (no product code)

1. **Interaction spec,** as `integrations/interaction-spec.md`:
   - **Connect.** The district admin's connect journey for Clever, Google Classroom and Canvas:
     - the order of steps;
     - what the admin sees while the provider page is open;
     - errors such as a denied consent, a provider not configured, or a Canvas Developer Key with the wrong redirect URI (show the exact URI);
     - test connection, sync and disconnect with its confirmation.
   - **Teacher review.** The teacher's review of imported work in the syllabus review: the source chip; match, correct the objective, ignore, and confirm; what happens to work that matches nothing; keyboard and screen reader order.
   - **Learner cue.** The learner's cue that a lesson is for their class work: where it shows and what it says at each functioning level (D13). It must not add pressure or a deadline the teacher did not set.
   - **Clever sign-in.** On web and mobile, for students (including the youngest, who may not read) and for teachers.
   - **Family notice.** Where it appears and what it says.
2. **Journey test plan,** as `integrations/test-plan.md`: one test that chains these steps against a stubbed provider in the lead's CI lane, plus the refusals at each step (another tenant, a school admin, a teacher of another class):
   1. a provider pull;
   2. the queue and worker;
   3. ingest and student matching;
   4. the item in the teacher's review;
   5. the teacher's confirmation;
   6. the lesson planner choosing that objective for the learner.
3. **Live sandbox test plan:** what each live test checks with a real Clever sandbox district, a Google Workspace for Education test domain and a Canvas test instance, and the accounts the owner must create.

Commit and push. Tell the owner the SHA.

## Phase B (after the gate)

1. **Behaviour.** Build each journey to the spec as Codex's screens and Devin's routes land:
   - focus after every action;
   - live regions for sync status;
   - confirmation before disconnect;
   - drafts kept in the teacher's review.
2. **Mobile parity.** Clever sign-in, the learner cue, and the teacher's planned-focus view with imported work.
3. **The journey test,** green in CI. Then the live sandbox tests, on the lead's runs.
4. **Regression tests** for every IN finding fixed:
   - the Canvas override targeting;
   - co-teacher access to the class overview;
   - Retry running a full sync;
   - a push received with no queue returning 503.
5. **Accessibility.** Keyboard-only and screen reader passes on each journey, 44 px targets, contrast, and Arabic mirroring.

## Not yours

- **Devin:** services, routes and proposals.
- **Lead:** BFF, deploys, Vault, CI lanes and runs.
- **Codex:** design and copy tone.

## You are done when

- A bare email can never open a learner session, and a test keeps it so.
- A district admin can connect, test, sync and disconnect each provider, with every state handled.
- The journey test from provider pull to lesson passes in CI, and the live sandbox tests pass on staging.
- Teachers and learners see where class work came from, on web and mobile.
