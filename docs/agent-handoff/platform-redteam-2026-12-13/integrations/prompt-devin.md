# Prompt for Devin: the integration and identity services (D20)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request or start a workflow; the lead does both.

**What the owner wants.**

- **Connecting.** Districts connect Aivo to Clever, Google Classroom and Canvas.
- **Teachers' work steers lessons.** A teacher's assignments there appear in Aivo and steer what Aivo teaches, like uploaded coursework.
- **Engineering can set it up.** It can register each provider and put the credentials in the backend.

**Your part.** You own the services:

- identity-svc sign-in;
- the integration-svc import, roster, matching, review feed and disconnect;
- the Gate B proposals.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `integrations/BRIEF.md`, above all sections 4 and 6
3. `evidence/integrations.md` (every IN finding marked for services)
4. `DECISIONS.md` D16 and D20; `classroom-sync/BRIEF.md` (the pipeline imported work must join)
5. **The code:**
   - **identity-svc:** `services/identity-svc/src/routes/learner-sso.ts` and `src/services/learner-sso.ts`, `src/routes/internal-roster.ts`;
   - **integration-svc import:** `services/integration-svc/src/services/sis-import-job.ts`, `src/pipeline/load.ts`, `src/routes/connectors.ts`, `src/routes/sis.ts`;
   - **integration-svc Classroom Sync:** `src/instructional/` (matching, alignment, convergence, ingest), `src/connectors/`, `src/routes/classroom-sync.ts`;
   - **tenant-svc:** `services/tenant-svc` roster receivers.

If the `integrations` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## Phase 0 (no gate). N1 first, today.

- **N1: close the instant login (IN-1).**
  - **The change.** Make `POST /api/sso/instant/:provider/login` refuse every request with a coded 403 (`provider_assertion_required`) until a verified provider sign-in exists (proposal 1). Keep the badge and QR login and the other learner routes unchanged.
  - **The test.** A route test, with the real app on Postgres, proves a body with a tenant ID and a learner's email is refused and mints no session.
  - **Hand-off.** Push and tell the lead at once. The lead removes the BFF entry and ships it.
- **N2: tenant isolation and role checks.**
  - **Matching (IN-17).** `instructional/matching.ts` reads classrooms and enrollments with no tenant filter (`:143-147`). Filter by the connection's tenant. A test with two tenants proves no other tenant's class is scored or named.
  - **Import route (IN-9).** `POST /api/sis/import-export` requires a district or platform admin.
- **N3: the import job (IN-8).** `toCanonical` reduces every record to `{ sourcedId }`. Send full canonical records:
  - **What to send:** role, given and family names, email where provided, grade, school, class, term and enrollment.
  - **What the receivers need:** identity-svc and tenant-svc define the shapes (`internal-roster.ts`).
  - **The test:** runs the job against the real receivers on Postgres, for Clever, ClassLink and the OneRoster CSV path, and checks that teachers, classes, learners and enrollments exist afterwards.
  - **Keep the consent rule:** students are skipped and audited when the district has no consent basis.
- **N6 (part): configured flag.** A "configured" flag per provider (Clever, Google, ClassLink, Canva if chosen) in the staff posture endpoint, from whether the env values are present. Never the value.
- **N7 (backend part): Clever sync.** Make sure the Clever connect, reconnect and roster sync routes are callable from the district console through the BFF (allowlist entries for the lead to add). Write route tests.
- **N8: smaller fixes.**
  - **Watchdog:** a connection the watchdog marked `error` can be synced again.
  - **Retry:** runs a full sync.
  - **Canvas targeting:** an assignment with `only_visible_to_overrides` fetches its override student IDs, and is assigned to no one if they cannot be read, never to the whole class.
  - **Scope:** drop the unused `announcements.readonly` scope.
  - Each fix comes with a test.
- **N9 (your part): false statements.** Correct `docs/integrations/` where it is wrong:
  - the Clever Connect button;
  - the placeholder URLs, replaced with the real callback URLs from the Helm values;
  - "no write-back".

  Draft the privacy policy and sub-processor changes as a note for counsel. Do not change the legal pages yourself.

## Phase A: Gate B proposals (no product code)

Write each as `integrations/proposal-<n>-<name>.md`, giving:

- the tables and an additive migration;
- the routes, with their roles;
- the scopes;
- the audit events;
- the tests;
- what stays out.

The proposals:

1. **Clever sign-in** for students and teachers: OAuth with Clever, the token checked server-side, the Clever user ID bound to the Aivo account, and no account created at sign-in. It replaces the instant login. Include Google sign-in for students if the district uses Google.
2. **Imported work into the syllabus review.** Run the convergence step (`instructional/convergence.ts`) after each sync, on confirmed course mappings. The teacher's review shows the source. Confirmed objectives reach the planner through the same D16 path as an upload.
3. **Automatic student matching.** By roster SIS ID, then email, then existing LTI user links. Unmatched students go to a school admin queue.
4. **Roster upkeep.** A nightly roster sync per connection, with reconcile and soft-delete of those who leave, 429 and timeout handling, and paging. Fix the Clever user shape under `roles` (inferred mismatch, IN-10) against Clever's documentation.
5. **Guardians.** Import Clever contacts and their student links, with the family notice that says which system feeds Aivo.
6. **Disconnect.**
   - **The route:** a disconnect route for the district console.
   - **Revoke:** revoke the tokens at Google and Canvas.
   - **Delete:** delete the imported roster and coursework on the schedule counsel sets, not keep them, with a receipt.
7. **Encryption key.** A dedicated key for provider tokens, with a key ID and rotation, and a boot check that refuses to start without it.
8. **Attachments,** only if the owner's choice 5 allows it: read Google Drive files attached to assignments through the syllabus parse pipeline, with the scope and its Google review stated.
9. **Canva,** only if the owner's choice 1 asks for it: reading Canva links in assignments, or an "Import from Canva" flow with Canva's Connect API. State Canva's registration and scopes from Canva's developer documentation, with links.

## Phase B (after the gate)

- **Order.** Build the approved proposals in the order of BRIEF 6.4.
- **Tests.** Each change has a route test on Postgres, with the provider faked only at the network boundary.
- **The journey test.** Pair with Antigravity on the test from provider pull to lesson planner.

## Report

Write `report-devin-integrations.md` (sections as in SHARED-BRIEF): each item's commit and tests, and each proposal's status. Push, and tell the owner the SHA.

## Not yours

- **Lead:** BFF allowlist, deploys, Helm, Vault, routes, CI and pull requests.
- **Antigravity:** UI behaviour and journey tests.
- **Codex:** design.

## You are done when

- The instant login refuses every unverified request.
- A Clever roster creates, updates and removes teachers, classes and learners.
- Students and teachers sign in with Clever through a verified token.
- A confirmed Google Classroom or Canvas assignment reaches the planner through the D16 pipeline.
- Every read is tenant-scoped, with a test.
