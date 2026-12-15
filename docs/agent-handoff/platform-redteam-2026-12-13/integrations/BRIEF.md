# District integrations: shared brief (D20)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full. D15 (one product) applies to every screen here. D16 (classroom sync) owns the pipeline that turns a class plan into lessons; this work feeds that pipeline from the school's systems.

## 1. What the owner asked

On 2026-12-14 the owner asked:

1. **The goal.** Districts should be able to connect Aivo to Clever, Canva and Google Classroom. When a teacher pushes work there to students enrolled in Aivo, it should appear in Aivo easily and guide how Aivo teaches them, the same way as coursework a teacher uploads.
2. **The set-up.** Engineering should be able to obtain the integration credentials for these systems, put them in the backend, and so let districts connect.

The owner asked for prompts to finish what is not done. The review is `../evidence/integrations.md`, with findings IN-1 to IN-20.

## 2. What is true today

1. **A security hole comes first (IN-1).** The learner "instant login" route mints a session for any rostered learner from a tenant ID and an email or external ID, with no Clever check. The web BFF exposes it without a session. It has been in production code since the 2026-12-12 rollout.
2. **Credentials.** Engineering can put Google credentials in Vault today. Clever's are empty in production and not seeded in staging. Canvas needs no Aivo credential: each district pastes its own key. There is no Canva code.
3. **Connecting.** A district admin can connect Google Classroom and Canvas from the console, but not Clever (no button).
4. **Roster.** The import job sends only IDs, so a Clever, ClassLink or OneRoster roster creates nobody. There is no Clever sign-in. Roster upkeep, removals and guardians are missing.
5. **Running.** No sync worker is deployed, so queued syncs, the nightly pull and data deletion never run (inferred). The public route for the OAuth callback, LTI and Google push is not in the repository.
6. **Teaching.** Imported Google Classroom and Canvas work is shown as an extra item in the learner's Work list. It never becomes curriculum and never steers a lesson:
   - it is only word-matched to an already published syllabus;
   - students are not matched automatically;
   - the steering flag is off everywhere.
7. **Safety and privacy.** Course matching reads every tenant's classrooms. Families are not told. The privacy policy, sub-processor list and public claims do not match the code.

What works and stays:

- **OAuth.** The OAuth connect flow with state and PKCE, and encrypted token storage.
- **Pulls.** The real Google Classroom and Canvas pulls.
- **LTI.** LTI 1.3 launch, deep linking and grade passback.
- **Work feed.** The learner's Work feed with the provider chip.
- **Classroom sync.** The D16 upload, review and publish pipeline that this work feeds.

## 3. The target

1. **Credentials.** Engineering registers Aivo once with each provider and stores the credentials in Vault. The staff console shows which providers are configured, never the secret.
2. **Connecting.** A district admin connects Clever, Google Classroom or Canvas from one integrations page in the current design. They see what data flows, test the connection, sync, and disconnect. Disconnecting revokes the tokens and deletes imported data on the stated schedule.
3. **Roster.** Clever (and ClassLink and OneRoster) creates the district's teachers, classes and learners, keeps them current every night and removes those who leave. Each learner is linked to their guardians where the district provides them.
4. **Sign-in.** Students and teachers sign in with Clever or Google through a verified provider sign-in. No route mints a session without one.
5. **Assignments.** When a teacher posts work in Google Classroom or Canvas, it appears in that teacher's Aivo review within the stated time, marked "From Google Classroom" or "From Canvas":
   - it goes through the same review as an uploaded syllabus, with the same match, correct, ignore and confirm actions;
   - once the teacher confirms it, the learner's next lessons teach that objective at the learner's level;
   - the learner sees that the lesson is for their class work.
6. **Families.** Families see which school system feeds Aivo, since when, and how to ask the school to stop.
7. **Canva:** as the owner decides in D20 choice 1.

## 4. Rules for this work

- **Security first.** N1 (IN-1) goes ahead of every other item, release work included. No new sign-in path ships without a server-side check of a provider token.
- **One pipeline.** Imported work enters the D16 syllabus review pipeline. Do not build a second way for a class plan to steer lessons.
- **The teacher decides.** Imported work steers lessons only after a named adult confirms the match (D16 rule), unless the owner decides otherwise in choice 3.
- **No new data or scope without the owner.** No Google Drive, Canva or other scope, and no new learner or guardian field, without the owner's choice and Gate B. Remove scopes that nothing uses.
- **Tenant isolation.** Every query reads one tenant. A test proves it for each new read.
- **Production.** No flag is switched on in production except for one pilot district, by tenant override, with the owner's approval of that line. No production setting or secret changes without the owner's approval.
- **Provider branding.** Use each provider's official sign-in and logo assets under its brand rules. Never redraw them.
- **Tests.**
  - Do not remove, skip or loosen a test.
  - `e2e/tests/district-learner-adoption.spec.ts` is changed to sign in through a verified test assertion, not deleted.
  - New tests use the real route and the real receiver, with the provider faked only at the network boundary.
- **True statements.** Docs, help text, the privacy policy and marketing say only what production does. Counsel decides the privacy policy and the sub-processor wording.

## 5. Who does what

- **Lead (Claude Code):**
  - ships N1;
  - deploys the worker;
  - confirms or adds the public routes;
  - writes the credential and provider registration steps for the owner and seeds staging;
  - adds the CI lane that runs the queue;
  - runs the live sandbox tests and the pilot.
- **Devin:**
  - the identity and integration services: the closed route, then Clever sign-in;
  - the import job;
  - roster upkeep;
  - tenant filters and role checks;
  - student matching;
  - feeding imported work into the syllabus review;
  - disconnect and deletion;
  - the proposals for Gate B.
- **Antigravity:**
  - the refusal tests for N1;
  - behaviour of the connect, review and sign-in journeys;
  - the journey test from sync to lesson;
  - mobile parity;
  - accessibility;
  - the live sandbox test plan.
- **Codex (design lead):**
  - samples for the district integrations page, the teacher's imported-work review, the learner's "from your class" cue, the family notice and the Clever and Google sign-in buttons;
  - the Canva design if chosen.

## 6. Phases and gates

### 6.1 Phase 0 (no gate)

| Item | Owner | What | Finding |
|---|---|---|---|
| N1 | Devin, Antigravity, lead | **Close the unchecked learner sign-in now.**<br>• **Route:** the route refuses every request until a verified provider token exists (Devin).<br>• **BFF:** its allowlist entry is removed (lead).<br>• **Tests:** a request without a session or provider token is refused (Antigravity). `district-learner-adoption.spec.ts` is marked as expected to fail until Clever sign-in lands, with the reason, not deleted.<br>• **Ship:** the lead opens one narrow pull request into `main`; the owner merges it and approves the production deploy.<br>• **Status (15 Dec):** route, BFF and tests are written in commit `40b6dbaa3` on `claude/laughing-ritchie-8qm4se`. It awaits the pull request, the merge and the production deploy. | IN-1 |
| N2 | Devin | **Tenant isolation and role checks.**<br>• **Filter:** course matching filters classrooms and enrollments by the connection's tenant, with a test using two tenants.<br>• **Role check:** `POST /api/sis/import-export` requires a district or platform admin. | IN-17, IN-9 |
| N3 | Devin | **Fix the import job.** It sends full records: role, names, grade, school, class, term and enrollment. A test runs the job against the real identity-svc and tenant-svc receivers on Postgres. | IN-8 |
| N4 | Lead | **Deploy the sync worker** (`ROLE=worker`) as its own Helm component in staging and production. A CI lane starts the API and the worker with Redis and proves a queued sync is consumed. | IN-4 |
| N5 | Lead | **Public routes.** Confirm, or add, the public routes for the OAuth callback, the LTI endpoints and the Google push receiver in staging and production. Record where they are defined. | IN-5 |
| N6 | Lead with the owner | **The credential list** (`integrations/credentials.md`): for each provider, what to register, where, with which redirect URI and scopes, which Vault path and key, and who holds the account.<br>• **Staging:** seed the staging Vault once the owner provides the values.<br>• **Visibility:** Devin adds a "configured" flag per provider to the staff posture view, never the value. | IN-3 |
| N7 | Devin, Antigravity | **Clever controls in the district console.** Connect, Reconnect and Sync now call the existing routes, built from today's parts. They are restyled in Phase B. | IN-2 |
| N8 | Devin | **Smaller fixes.**<br>• **Watchdog:** a connection the watchdog marked `error` can be synced again.<br>• **Retry:** Retry runs a full sync.<br>• **Canvas targeting:** a Canvas assignment limited to some students is assigned to no one until their IDs are read, never to the whole class.<br>• **Scope:** drop the unused `announcements.readonly` scope. | IN-9, IN-15, IN-16, IN-18 |
| N9 | All four, as named | **Correct every false statement.**<br>• **Docs:** the Clever setup guide's Connect button, and the setup guides' placeholder URLs.<br>• **Product copy:** the district checklist's Clever SSO line, and the two unused Clever strings.<br>• **Write-back:** the setup guides' "no write-back" text.<br>• **Public claims:** soften them until Phase C passes (choice 10).<br>• **Counsel:** the privacy policy and sub-processor items, drafted for counsel. | IN-6, IN-18, IN-19 |

### 6.2 Phase A (no product code)

- **Codex:** samples in `design/samples/2026-12-integrations/`:
  - the district integrations page: connect, status, what data flows, test, sync, disconnect;
  - the teacher's imported work in the syllabus review, marked by source;
  - the learner's "from your class" cue in a lesson;
  - the family notice;
  - the Clever and Google sign-in buttons on the learner and adult sign-in;
  - the Canva entry, if choice 1 asks for one.
- **Devin:** Gate B proposals, one each:
  1. Clever sign-in for students and teachers (OAuth with Clever, binding the Clever ID), replacing the instant login.
  2. Imported work into the syllabus review: the convergence step after each sync on confirmed course mappings.
  3. Automatic student matching by SIS ID, then email, into a school admin review queue.
  4. Roster upkeep: a nightly sync, reconcile and removal, with 429 and timeout handling.
  5. Guardians from Clever contacts, with the family notice.
  6. Disconnect, with token revoke and data deletion on the stated schedule.
  7. A dedicated encryption key with a key ID for provider tokens.
  8. Reading attachment content, if choice 5 allows it.
  9. The Canva path, if choice 1 asks for one.

  Each proposal states its tables, routes, scopes, migration (additive) and tests.
- **Antigravity:** interaction spec and test plan:
  - each provider's connect journey;
  - the teacher's review of imported work;
  - Clever sign-in on web and mobile;
  - one journey test chaining provider pull, queue, review, confirm and the lesson planner, against a stubbed provider;
  - the live sandbox test plan.
- **Lead:**
  - the CI lane from N4;
  - the provider sandbox plan: which test accounts the owner must create;
  - the pilot plan: one district, one provider, flags by tenant override on staging, then production after the owner's approval.

### 6.3 Gate

The owner approves the samples and proposals and answers the D20 choices.

### 6.4 Phase B order

1. Clever roster and Clever sign-in (proposals 1, 4, 5).
2. Google Classroom: student matching, imported work into review, steering on for the pilot tenant on staging (proposals 2, 3).
3. Canvas, the same.
4. Disconnect and deletion, the family notice, and the encryption key (proposals 5 to 7).
5. Attachments and Canva, if chosen (proposals 8, 9).
6. Every integration screen on the current design.

### 6.5 Phase C

Live sandbox tests on staging for each provider, with test accounts the owner creates. Then one pilot district in production, with flags on for that tenant only after the owner's approval. The lead reports each step of the target in section 3 with its evidence.

## 7. Done means

- **No unchecked sign-in.** No route anywhere mints a session without a verified credential or provider token, and a test proves the instant login refuses a bare email.
- **Setup is written down.** Engineering can register each provider by following `integrations/credentials.md`, and the staff console shows which providers are configured.
- **Clever works end to end.** In the staging sandbox, a district admin connects Clever from the console. The nightly sync creates, updates and removes teachers, classes and learners. Students and teachers sign in with Clever on web and mobile.
- **Assignments steer lessons.** In the staging sandbox, a teacher posts an assignment in Google Classroom (and in Canvas). It appears in the teacher's Aivo review, marked by source, within the stated time. After the teacher confirms, the learner's next lesson teaches that objective, and the learner sees it is for their class work.
- **Families are told.** Families see which system feeds Aivo.
- **Disconnect is clean.** Disconnect revokes the tokens and deletes imported data on the stated schedule.
- **Audited and isolated.** Every connect, sync, match, confirm and disconnect is audited, and every read is tenant-scoped.
- **True statements.** Docs, help text and claims match production.

## 8. Open choices for the owner

1. **Canva or Canvas.** Did you mean Canva (the design tool) or Canvas (the Instructure LMS)? Canvas is already partly supported.
   - **If Canva:** (a) read Canva links that teachers attach to Google Classroom or Canvas assignments (recommended first); (b) later, an "Import from Canva" button using Canva's Connect API, which needs Aivo registered with Canva; (c) nothing for now.
2. **Who connects.** The district admin (recommended). School admins see status. Teachers see whether their class is connected and whom to ask (as D16 choice 5).
3. **Teacher review.** Imported work steers lessons only after the teacher confirms it (recommended), or automatically.
4. **Student matching.** Automatic by SIS ID, then email, with unmatched students in a school admin queue (recommended), or by hand only.
5. **Attachments.** Use titles and descriptions first, and read Drive files later after a review of the Google scope it needs (recommended). Or read them now. Google treats broad Drive access as a sensitive scope that can need extra review; the lead checks the current rule.
6. **Clever sign-in.** Build Clever sign-in for students and teachers and retire the instant login (recommended).
7. **Families.** A notice, not a consent change, as D16 choice 17 recommends. The district records its authorization basis before connecting, which the code already supports.
8. **Grade write-back.** Off for teacher-written work. For Aivo-created assignments, keep it and disclose it (recommended).
9. **Google connection.** One admin's grant for the pilot, with the limit documented (recommended). Domain-wide access later.
10. **Public claims.** Softened to what production does until Phase C passes (recommended).
11. **The pilot.** Which district and which provider go first.
12. **Sub-processors.** List Clever, Google, Instructure, PowerSchool and ClassLink as sub-processors, or describe them as systems the district directs. For counsel.

## 9. Relation to other work

- **N1 goes first,** ahead of D0 release items: it is a live child-safety and security fix.
- **The rest of Phase 0** follows the release blockers, in the order the lead sets in `lead-status.md`.
- **D16 (classroom sync)** is on the branch and not yet open. Its LMS findings (TJ-4, PJ-8) and choices 5, 6 and 17 are carried here. When D16 opens, its LMS items follow this brief.
- **D15 and D18:** integration screens follow the D15 visual system. The staff console's integration views follow D18.
- **D19:** unaffected. Clever sign-in on mobile ships with a later store release.
