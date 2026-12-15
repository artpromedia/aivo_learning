# District integrations: Clever, Google Classroom, Canvas and Canva (D20)

Reviewed on 2026-12-15 at `main` 7eaba0228 and `integration/platform-redteam-2026-12-13` 6773d42df. On every path below the two branches are identical, so each finding applies to both. Production runs the 8771b9f1a release: Deploy — Production run 125 on 2026-12-12 rolled out the services and `web-learner` before its smoke step failed. Paths are relative to the repository root. "Inferred" marks what the code suggests but this review could not confirm, such as a gateway outside the repository or what is stored in Vault. No staging or production host was called.

## The owner's question

On 2026-12-14 the owner asked two things:

1. **The goal.** Can school districts connect Aivo to Clever, Canva and Google Classroom, so that when a teacher pushes work there to students enrolled in Aivo, the work appears in Aivo and guides what Aivo teaches them, the same way as a teacher's uploaded coursework?
2. **The set-up.** Can engineering obtain the integration credentials for these systems, put them in the backend, and so let districts connect?

## Short answer

No, not end to end, in any environment. A large integration service exists (`services/integration-svc`, about 38,000 lines, with connectors for Clever, Google Classroom, Canvas, Schoology, ClassLink, OneRoster, Ed-Fi and LTI 1.3), but the chain breaks at every stage:

| Stage | Clever | Google Classroom | Canvas | Canva |
|---|---|---|---|---|
| **App credentials** | Vault `aivo-{env}/integration` as `CLEVER_CLIENT_ID` and `CLEVER_CLIENT_SECRET`. **Empty in production**, not seeded in staging | Vault `aivo-{env}/identity`, the same OAuth client as Google sign-in. Classroom scopes not verified with Google | No Aivo credential for the REST API: each district pastes its own Developer Key. LTI 1.3 keys are generated | Nothing |
| **District connects** | **No Connect button** in the district console | Connect button works for a district admin | Connect dialog works for a district admin | Nothing |
| **Roster arrives** | Real calls to Clever, but **the import job drops every field**, so no account or class is created | Roster read; same import job | Same import job | n/a |
| **Sign-in** | **No Clever sign-in.** The learner "instant login" route checks nothing from Clever (IN-1) | Google sign-in exists for adults; not checked here | n/a | n/a |
| **Assignments arrive** | Clever carries none | Real pull of courseWork, nightly; **no worker runs the jobs** | Real pull, nightly; **no worker** | A Canva link inside an assignment arrives as a plain link |
| **Work steers lessons** | n/a | **No.** Only word-matched against an already published syllabus; steering flag off everywhere | **No**, same | n/a |
| **Production flags** | `sisSync` on | `classroomSync` **off** | `classroomSync` and `lti13` **off** | n/a |

**What engineering can do today:**

- **Google Classroom.** Engineering can put Google credentials in Vault, and a district admin can then press Connect in staging. Nothing would be taught differently.
- **Clever.** Engineering can fill the empty Clever secrets, but no district can connect, because the button is missing. If one could, the import would create nobody.
- **Canvas.** A district can paste its own key, with the same result as Google.
- **Canva.** Aivo has no Canva code.

## IN-1. Anyone can get a learner session without signing in to Clever (P0, security, in production code)

- **The route.** `POST /api/sso/instant/:provider/login` in identity-svc (`services/identity-svc/src/routes/learner-sso.ts:142-205`) reads `tenantId`, and `email` or `externalId`, from the request body. It looks up a rostered learner with those values (`services/identity-svc/src/services/learner-sso.ts:51-131`) and mints a learner session (`learner-sso.ts:198`).
- **What it never checks.** It receives no Clever, ClassLink or Google token and verifies no assertion. No identity-svc hook guards the path, and the district-admin hook covers only `/api/district/*` (`services/identity-svc/src/hooks/require-district-admin.ts:62-68`).
- **How it is reached.** The web BFF allowlists the route (`apps/web/src/lib/services/bff-allowlist.ts:698`). The BFF forwards requests that carry no session (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:163-183`: identity headers are added only when a session exists).
- **Where it runs.**
  - Present on `main` and in 8771b9f1a.
  - Run 125 rolled out `identity-svc` (job 150494323535) and `web-learner` (job 150493980656) to production at that commit. The last fully green production deploy (2026-09-16, 4b35f09ac) did not have the file.
  - The commit awaiting the owner's production approval, ef4731fa, also has it.
- **Impact.** Anyone who knows a district's tenant ID and a rostered learner's email or external ID can open a session as that child. This review did not check how easily tenant IDs can be found, and did not try the route against any environment.
- **Tests.** The staging end-to-end test signs in this way with only a tenant ID and email (`e2e/tests/district-learner-adoption.spec.ts:55-67`). No route test checks that a request without a provider assertion is refused.
- **Fix.**
  1. **Now:** remove the BFF allowlist entry and make the route refuse every request (404 or 403). Ship that with the owner's approval.
  2. **Later:** accept only a provider token verified server-side (see IN-7). Change the end-to-end test to use a verified test assertion; do not delete it.

## Credentials and connection (IN-2 to IN-6)

**IN-2. No district can connect Clever (P0).**
- **No control.** The district console shows a status pill for Clever but no Connect, Reconnect or Sync control (`apps/web/src/app/admin/district/integrations/page.tsx:262-289`).
- **The backend is ready.** It already handles Clever OAuth: authorize at `services/integration-svc/src/routes/connectors.ts:678-766`, and the callback exchange, district token and encrypted storage at `connectors.ts:843-858` and `src/lib/provider-oauth.ts:107-167`.
- **The docs are wrong.** The setup guide says a Connect button exists (`docs/integrations/clever-setup.md:22`). The district checklist advertises Clever SSO that does not exist (`DistrictFirstRunChecklist.tsx:36`).

**IN-3. The app credentials are not in place (P0, set-up).**
- **Clever and ClassLink.** In production their secrets are empty: run 125 warned that the service secrets carry empty `CLEVER_CLIENT_ID`, `CLEVER_CLIENT_SECRET`, `CLASSLINK_CLIENT_ID` and `CLASSLINK_CLIENT_SECRET`. The seed script asks for them only in production (`scripts/ops/vault-seed-paths.sh:525-528`). Connect answers 503 without them (`connectors.ts:737-741`).
- **Google Classroom** reuses the Google sign-in OAuth client (`connectors.ts:298-299`; `infra/vault/README.md:29`). Google verification of the Classroom scopes and the Canvas developer key items are still unchecked in `docs/integrations/lms-certification-checklist.md:39-40`.
- **Push notifications.** `GC_PUBSUB_TOPIC` and `GC_PUBSUB_PUSH_AUDIENCE`, which Google Classroom push needs, are set nowhere (`google-classroom.ts:543`).
- **Callback URL.** The URL registered with providers is `https://api.aivolearning.com/api/integrations/oauth/callback` (`infra/helm/aivo-service/values-production.yaml:224-226`).
- **No screen for credentials.** There is no screen to paste platform credentials. The platform-admin "Secret references" field is never read by the OAuth code (`ProviderEditor.tsx:498-511`; `connectors.ts:293-331`), and no screen shows staff whether the credentials are configured.

**IN-4. No sync worker runs (P0, inferred from the manifests).**
- **The worker never starts.** The queue consumer starts only with `ROLE=worker` (`services/integration-svc/src/index.ts:47-62`). The Helm values for integration-svc set no `ROLE` (`infra/helm/aivo-service/values-production-integration-svc.yaml`, `values-staging-integration-svc.yaml`). The worker manifest exists only in a kustomize base that no workflow applies; only the flags ConfigMap from that folder is applied (`deploy-from-manifest.sh:774-780`).
- **Jobs pile up.** With `REDIS_URL` set, these are queued and never run:
  - connector syncs (`connectors.ts:1215-1246`);
  - Classroom Sync (`classroom-sync.ts:310-343`);
  - the nightly reconcile (`index.ts:105-114`);
  - "delete imported data" (`classroom-sync.ts:1429-1443`).
- **CI misses it.** CI never sees this, because its LMS stack runs with no queue (`e2e/utils/lms-stack/launcher.ts:141-142`).
- **Cannot confirm.** This review cannot see whether a worker was started by hand in the cluster.

**IN-5. The public route to integration-svc is not in the repository (P0 if true, inferred).**
- **Ingress.** Helm ingress is off, with the note "Using Kong gateway instead" (`values-production.yaml:528-529`), and no Kong configuration is in the repository.
- **Paths without a route.** The staging ingress has no `api.staging` host. The OAuth callback, the LTI endpoints (`/api/lti/login`, `/jwks`, `/launch`) and the Google push receiver all need a public route.
- **Fix.** Confirm the gateway outside the repository, or add the routes.

**IN-6. Connection management is incomplete (P1).**
- **No disconnect.** Districts cannot disconnect from the product: there is no web route, and the BFF allows only GET (`bff-allowlist.ts:738`).
- **No revoke.** Disconnect wipes stored tokens but does not revoke them at Google or Canvas (`connectors.ts:1147-1180`).
- **Data stays.** Imported roster and coursework rows survive a disconnect (`connectors.ts:1167-1176`; `clever-setup.md:38-39`). The privacy policy says otherwise (`apps/web/src/content/legal/privacy.md:114,446`).
- **Canvas redirect URI.** The Canvas dialog never shows the redirect URI a district must enter on its Developer Key, and the guides use a placeholder (`classroom-sync-canvas-setup.md:15-16`).
- **One admin's grant (inferred).** A Google connection is one admin's personal grant. It sees what that account sees and breaks when the admin leaves.
- **Encryption key.** Tokens are encrypted with the MFA key, with no key id. Staging falls back to a fixed development key if that key is unset (`mfa-crypto.ts:15-37,62-72`).
- **Role mismatch.** The web grants `school_admin` `integrations:manage` (`rbac.ts:107`), but the backend refuses SCHOOL_ADMIN (`connectors.ts:192-206`).

## Roster and sign-in (IN-7 to IN-10)

**IN-7. No Clever sign-in for teachers or students (P0).**
- **Nothing exists.** There is no Clever OAuth login route. `packages/sso` has no Clever preset, and the district SSO page offers only OIDC and SAML (`admin/district/sso/page.tsx:241`). The mobile sign-in has none either (`apps/mobile/src/screens/Login.tsx:228-235`).
- **Inferred.** A click from the Clever portal would arrive at the connector callback without a valid `state` and fail (`connectors.ts:778`).

**IN-8. The import job sends only an ID, so a roster creates nobody (P0).**
- **The cause.** `toCanonical` reduces every record to `{ sourcedId }` (`services/integration-svc/src/services/sis-import-job.ts:198-220`), and the writer posts only that (`src/pipeline/load.ts:111-117`).
- **What fails.**
  - identity-svc answers "Unsupported primaryRole" for every user (`services/identity-svc/src/routes/internal-roster.ts:329-337`).
  - tenant-svc creates no school without a type and refuses classes and enrollments without their fields.
- **Who it affects.** Clever, ClassLink and the web OneRoster CSV import, which share the job. The admin-svc CSV learner import sends full records and is not affected (`learner-import-store.ts:144-154`).
- **Tests.** The tests use a recording writer or a fake that answers 200 to anything (`sis-import-job.test.ts:121-141`), so they never see this.

**IN-9. Roster upkeep is missing (P1).**
- **No schedule.** There is no scheduled roster sync. A district or platform admin starts each one by hand (`connectors.ts:199`).
- **Lockout.** After 48 hours the watchdog marks the connection `error` (`connector-sync-watchdog.ts:13-30`), and manual sync then refuses `error` (`connectors.ts:1201`).
- **No removals.** Reconcile and soft-delete are imported only by tests, so a student who leaves the district stays.
- **Unchecked route.** `POST /api/sis/import-export` has no role check: any signed-in user of the tenant can call it (`routes/sis.ts:124-135`).

**IN-10. The Clever data is mapped wrongly or dropped (P1).**
- **The user mapper (inferred).** It reads `school`, `grade` and `sis_id` at the top of the user (`connectors/clever/index.ts:80-115`). The repository's own web mapper reads them under `roles` (`apps/web/src/server/services/integrations/connectors/clever.ts:13`).
- **Guardians.** Clever contacts are dropped before import (`snapshot-export.ts:14-17,53`). Each student gets a placeholder parent with no contact details (`roster-core.ts:334-343`).
- **IDs.** IDs are namespaced as `clever:student:<id>` (`sis-import-job.ts:204`), so they would not match a Clever sign-in subject.
- **Fetching.** There is no 429 or timeout handling, the staging fetch reads one page only, and fetch failures are swallowed (`connectors.ts:1535`).

## Assignments to lessons (IN-11 to IN-16)

**What works.**
- **Google Classroom.** Real calls to `classroom.googleapis.com` for courses, topics, published courseWork, courseWorkMaterials and submissions (`google-classroom.ts:447-540`). A real, OIDC-checked push receiver exists (`classroom-sync.ts:2445-2647`).
- **Canvas REST.** Real calls for courses, modules, assignments and submissions, with an SSRF guard (`canvas.ts:95-142,337-457`).
- **Canvas LTI 1.3.** Launch, deep linking (a teacher picks an Aivo activity) and grade passback are real (`lti.ts:322-356,679-718`; `lti-deep-linking.ts`; `passback/writers.ts:165-221`). LTI carries only Aivo activities, never work the teacher wrote.
- **Where imported work lands.** In `external_classwork_items` and `external_learner_assignments` (`ingest.ts:185-590`). The learner sees it in `/learner/work` with a provider chip and a "Check in Google Classroom" link (`WorkFeedClient.tsx:248,311-324`), on web and mobile.

**IN-11. Imported work never becomes curriculum (P0).**
- **No parsing.** Imported items are not parsed into objectives. They are word-matched against a syllabus the class has already published (`instructional/alignment.ts:144-169`). With no syllabus, every item is UNRESOLVED, which means extra practice only (`alignment.ts:262-290`).
- **The bridge exists but is unused.** Code turns a course into a draft in the teacher's syllabus workspace for review (`instructional/convergence.ts:1-27`), the same review as an upload. Only an admin route calls it (`classroom-sync.ts:1326-1357`), and no screen calls that route.

**IN-12. Students are not matched automatically (P0).**
- **The gap.** Roster sync writes student rows with no Aivo learner ID (`connectors.ts:1667-1684`). Only a school admin linking each student by hand fills it (`classroom-sync.ts:2319-2388`).
- **The result.** An unmatched student gets nothing: the item syncs, but no assignment row is created (`ingest.ts:489-506`). LTI user links are not reused.

**IN-13. Steering is off everywhere (P0).**
- **The flags.** `classroomSync` is off in production and on in staging. `classroomSyncFocus` is off in both (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:143-147`; `infra/helm/aivo-service/values-staging.yaml:106-111`).
- **Even when on.** A matched item only reorders objectives inside the published syllabus (`services/learning-svc/.../instructional-target.ts:827-865`). With the flag off, the focus route returns nothing (`internal-instructional-focus.ts:118-121`).
- **No end-to-end test.** No test chains sync, then queue, then lesson planner.

**IN-14. New work is found late (P1).**
- **Google.** Push notifications never start: Pub/Sub is not provisioned, and the first registration needs a "notifications" sync that no screen sends (`integrations/page.tsx:440`).
- **Canvas.** Canvas has no change feed (`canvas.ts:15-18`).
- **The result.** New work is found at the nightly reconcile at best, and that needs the worker (IN-4).

**IN-15. The teacher's view and control are thin (P1).**
- **One correction.** The teacher can only "pick a unit" (`OptionalMatchCorrection.tsx:44-47`). The server keeps the machine-picked objectives (`alignment.ts:517`), and the planner uses the first one (`instructional-target.ts:833-842`), so a correction can steer the wrong objective.
- **Unused actions.** Ignore, reject, pin and supplemental exist on the server (`classroom-sync.ts:1625`) but not in the UI.
- **No link for the learner.** The lesson stores which class item it serves (`lesson-shell.ts:3864-3876`), but no screen tells the learner "this is from your class".
- **Co-teachers** get 404 on the class overview (`teacher-class-sync.ts:131-133`).
- **Retry** in the admin console always fails (`integrations/page.tsx:487,494`; `sync-runner.ts:441`).

**IN-16. Assignment content and targeting (P1).**
- **Attachments.** These are stored as metadata only (`ingest.ts:371-413`). No Drive API call exists, so the substance of a worksheet in a Drive file is never read. Canvas attachments are always empty (`canvas.ts:207`), and links in descriptions are stripped (`contract.ts:349-364`).
- **Canvas targeting.** Canvas assignments meant for some students go to the whole class. `only_visible_to_overrides` is noted, but no student IDs are fetched (`canvas.ts:199`), and ingest falls back to everyone (`ingest.ts:524-535`). This matters for IEP and differentiated work.

## Safety, privacy and claims (IN-17 to IN-20)

**IN-17. Course matching reads every tenant's classrooms (P1, security).**
- **The read.** `matching.ts` selects all classrooms and all enrollments with no tenant filter (`services/integration-svc/src/instructional/matching.ts:143-147`), although its header says it never crosses tenants (`:5-7`).
- **The leak.** Class names from other tenants can enter the match reason (`:81`), which admins read (`classroom-sync.ts:493`).
- **Inferred.** Row-level security does not prevent this, because integration-svc sets no tenant context.

**IN-18. Families are not told, and the policy does not match the code (P1).**
- **No notice to families.** No parent notice exists when a school's LMS feeds a child's work to Aivo (D16 finding PJ-8, still open). No authorization record is checked before a connect (`coppa.md:225`).
- **Sub-processor register.** It has no entry for Google, Clever, Instructure, PowerSchool or ClassLink (`packages/subprocessor-registry/registry.json:7-181`), while the privacy policy promises an itemised list (`privacy.md:226`).
- **Grade write-back is not disclosed.** Aivo sends scores to Classroom, Canvas and Schoology for Aivo-created assignments (`passback/writers.ts:12-14,290-340`). The policy and the setup guides say there is no write-back (`privacy.md:214`; `classroom-sync-google-setup.md:86-87`).
- **Unused scope.** The Google grant asks for `announcements.readonly`, which nothing reads (`connectors.ts:249`).

**IN-19. Public statements say more than production does (P1).**
- **The statements.** The marketing and help-center copy says "SSO and automated class rostering that fit your district's identity and SIS", "roster sync at scale", "Does Aivo integrate with our SIS and SSO? Yes." and "in sync automatically":
  - `apps/web/messages/en.json:17838,17868,17943-17944,22984`;
  - `apps/help-center/src/content/articles/schools.ts:177`.
- **No registry record.** None of these has a claims registry record.
- **What production does.** In production only file import works.
- **Unused strings.** Two strings mention Clever: `en.json:13915` and `:14458`.

**IN-20. Live checks have never run (P2).**
- **Never dispatched.** The live provider workflows (`lms-connector-live.yml`, `p07-live-classroom.yml`) have never been dispatched.
- **Auth skipped.** The gated live tests use tokens issued in advance, so they skip the connect flow.
- **No integration smoke.** Smoke checks only `/health`, which checks no dependency (`connectors-health.ts:5-13`).

## Canva

- **Not in the code.** There is no Canva code or mention anywhere in the repository.
- **Links.** A Canva share link inside a Google Classroom or Canvas assignment arrives as a plain link (inferred from `google-classroom.ts:267-315`). Its content is not read.
- **Canva's own integrations.** Canva's help pages describe connecting Canva to an LMS (Canvas, Schoology, D2L, Moodle and Blackboard) as an LTI 1.3 tool inside that LMS. Canva's Connect API lets an integration registered with a client ID and secret read and export a user's designs with OAuth. These are from Canva's public pages and were not tested; the lead checks them before Phase A:
  - [Connect Canva to LMS](https://www.canva.com/help/connect-canva-to-lms/)
  - [Canva Connect API](https://canva.dev/docs/connect/)
- **Canva or Canvas?** The owner may have meant Canvas (Instructure), which Aivo already partly supports. D20 choice 1 asks.

## Clever and assignments

- **Not a source of work.** Clever in this code is roster only: the connector advertises no coursework (`connectors.ts:88-98`).
- **LMS Connect.** Clever documents LMS Connect, through which an app creates its own assignments in the district's LMS (API v3.1, under a Clever Complete agreement): [Clever LMS Connect](https://dev.clever.com/docs/clever-lms-connect). That runs from Aivo to the LMS, the opposite of the owner's request.
- **Where teachers' work comes from.** So teachers' work reaches Aivo through Google Classroom or Canvas. Clever gives the roster and the sign-in.

## Tests that exist

- **Connection.** `lms-oauth-connect-routes.test.ts` runs the real routes on Postgres with Canvas, Clever and bad-state cases, and fakes the providers at fetch. Also `connection-credential-refresh-retry.test.ts` and `connection-disconnect-data-delete.test.ts`.
- **Import pipeline.** `workstream1-classroom-sync.test.ts`, `classroom-sync-convergence.test.ts` (skips with no database) and `alignment-machine-states.test.ts`.
- **Outbound journeys.** `ix04-journey-*.test.ts` and `passback-journey.test.ts`, with a real database and stubbed providers, cover the outbound grade path.
- **LTI.** `__tests__/lti-dynamic-registration.test.ts`, against a stub platform.
- **Browser.** `e2e/tests/classroom-sync.spec.ts` checks security only and accepts 409 and 503. `e2e/tests/district-learner-adoption.spec.ts` uses the unchecked instant login (IN-1).
- **Live.** `clever-live.gated`, `canvas-live.gated` and `google-classroom-live.gated` run only by manual dispatch.
