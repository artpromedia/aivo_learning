---
status: current
owner: engineering-platform
last_verified: 2026-12-18
---

# Aivo rebuild: follow-up prompts after the first AI Studio build

This document reviews the first build in `artpromedia/aivo-core-prod` (commit `2603022`, 2026-12-18) against [01-PRD.md](./01-PRD.md), [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) and the current app, and gives the prompts that close the gaps. It has five parts:

1. Where the build stands, with what I ran.
2. Repairs to do outside AI Studio before the next prompt.
3. Rules to add to the AI Studio project instructions.
4. Twenty-three follow-up prompts, in order, each with checks.
5. The owner's answers to the questions the review raised.

## 1. Where the build stands

The build covers every step in the build plan with real Express routes, a Drizzle schema of 68 tables and React screens, and its own test scripts drive the real app against Postgres. The structure is sound. Much of the behaviour behind it is not yet what the PRD requires: several flows are simulated, several rules are enforced only in the browser, and some data crosses tenants.

### What I ran

| Check                                                                                            | Result                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`                                                                                    | Fails: `vite@8` needs `esbuild` 0.27 or 0.28 and `package.json` pins `^0.25.0`. `bun install --frozen-lockfile` works                                                                                                                                                                                                                                                             |
| `tsc --noEmit` and the token lint                                                                | Pass                                                                                                                                                                                                                                                                                                                                                                              |
| `npm run build` and `npm run build:ops`                                                          | Pass                                                                                                                                                                                                                                                                                                                                                                              |
| Schema applied with `drizzle-kit push` (the repository's set-up), suites run as a non-owner role | Every suite fails with "new row violates row-level security policy". `push` created the 55 policies with no `USING` or `WITH CHECK` condition, so they deny everything to a non-owner role, and an owner role bypasses them                                                                                                                                                       |
| Schema applied from `drizzle-kit generate` SQL, same suites as a non-owner role                  | Steps 2, 3, 4 to 6 and 7 to 9 pass. The steps 10 to 13 suite fails at step 13: it expects enabling `crisis_live_routing` to be refused until clinician sign-off and gets 404, because no seed creates the flag row. The 16-persona suite passes 16 of 16                                                                                                                          |
| `npm run export:mobile:check`                                                                    | Passes, but it compares the OpenAPI file with the same hand-written list that produced it                                                                                                                                                                                                                                                                                         |
| Row-level security                                                                               | Enabled on 55 of 68 tables, forced on none. Without it: `users`, `tenants`, `family_school_connections` (which has no `tenant_id`), `invitation_directory`, `assessment_invite_directory`, `class_code_directory`, `voucher_directory`, `operator_view_as_tickets`, `feature_flags`, `clinician_signoffs`, `compliance_packs`, `content_register` and `verified_crisis_resources` |
| Kit type check                                                                                   | `tsconfig.json` covers `src`, `server.ts` and `scripts`, so a kit file is checked only when the app imports it. Broken kit imports (for example `kit/instruments/index.ts` importing a missing `client.js`) go unnoticed                                                                                                                                                          |

The passing suites overstate the build. They mint sessions directly, drive learner actions with a parent's token (for example persona 12 "self-approves" with the parent's session), assert values the code hard-codes, and in one case pass because a listing ignores tenants.

### The most serious problems

1. **Known learner secrets.** Every family learner gets PIN `2468` and every CSV-imported learner gets PIN `1234`, and a class code identifies one learner, so anyone can try `1234` against class codes.
2. **Account takeover of invited adults.** An invited care-team member is created as an active account before acceptance, and sign-in binds it to any Firebase user with that email without checking that the email is verified.
3. **Cross-tenant data.** `GET /api/teacher/family-invited-learners` returns every tenant's family-to-teacher rows to any adult who is not an admin; `GET /api/connections` reads the 50 newest rows across all tenants and filters them in JavaScript, so it also drops older rows; any adult can end any connection.
4. **No working migrations.** There is no `drizzle/` folder, and `push` produces empty policies.
5. **Scoring can be forged.** `/offline-sync` marks every answer correct; unknown step types score as correct; the server trusts client-sent hint counts; a step can be resubmitted; adults can submit learner answers; answer keys reach the browser.
6. **Safety alerts reach no one.** Alerts are rows marked "sent" with no recipient for school and operator routing; the home or school context comes from the browser, which always sends "home"; in a school context a parent can read an abuse disclosure.
7. **The after-baseline flow is not real.** The baseline runs in the parent's session; the hand-back PIN is checked in the browser only; the Virtual Brain animation runs on a timer and reads field names the server does not send.
8. **Integrations are simulated.** Stripe, email, SMS, Clever, ClassLink and SSO return "paid", "sent" or "verified" without calling anything.
9. **Lessons ignore placement.** Lessons are hard-coded per subject and built from the enrolled grade; the placement keys the lesson route reads do not exist.
10. **The OpenAPI file is hand-written.** 27 of its 71 operations point to routes that do not exist and 75 real routes are missing, so the Flutter client would break.

The kit modules that exist are faithful copies of their sources. Eight modules are missing (`accessibility`, `pedagogy`, `virtual-brain`, `lesson-engine`, `surface-protocol`, `stage`, `skill-graphs`, `aac`), several are incomplete, and there is no `content/` folder, so AI Studio wrote its own versions of the lesson engine, the baseline runner and the Virtual Brain storyboard.

## 2. Repairs outside AI Studio

AI Studio may not edit `kit/` or `content/`, and these repairs needed files from `aivo_learning`, so they need a coding agent or engineer with access to both repositories. Do them before prompt F1.

| Step | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1   | Replace `docs/rebuild/` in `aivo-core-prod` with the current documents, including this one. Its copy lacks PRO-07 to PRO-12, LNK-01 to LNK-09, the keep, port and drop matrix and the README, and its step 12 is the partner step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| R2   | Complete the kit (ARCHITECTURE section 4). Add the eight missing modules. Complete `kit/baseline` (`adaptive-baseline-runner.ts`, `discovery-coverage-blueprint.ts`, `baseline-access-modes.ts`, `baseline-item-mode.ts`, `prek-observational.ts`), `kit/synthesis` (`support-profile.ts` and the speech and SEL builders), `kit/plans` (progress, linkage, overlay, pwn, lifecycle, meetings, signatures, consent, `buildGroundedDraft`, `runQualityGate`, readiness, snapshot, and the `iep-contracts` scoping and vocabulary files it imports), `kit/billing-catalog` (the 13 files its index imports, including `homework-helper.ts`), `kit/instruments` (`client.ts`), `kit/answer-withholding` (its `fixtures/` folder) and `kit/item-bank` (`irt-calibration.ts`, `field-test-unmeasured-subjects.ts`). Add `kit/learner-import` from `packages/learner-import`, the safety record retention rules from `packages/aivo-intelligence-contracts/src/safety-record-retention.ts`, and the public claims registry from `packages/public-claims-registry` (the keep, port and drop matrix marks it Port; the build has none, so R-18 cannot be met). When porting the registry, set the `virtual-brain-governance` entry's `verifiedAt` and `nextReviewAt` to the dates of the review the owner confirmed on 2026-12-18; the source still shows 2026-08-15 and 2026-11-15.                               |
| R3   | Clean the kit as phase 0 requires. In `kit/security`, remove `secrets-client.ts` and `s3-erasure.ts` (ARCHITECTURE section 4 omits the secrets client and the AWS SDK), the Fastify handlers `active-role.ts` and `ip-allowlist.ts`, and the `jose` import in `index.ts`; neither `jose` nor `fastify` is a dependency. Resolve the `@aivo/*` imports in `kit/calm` and `kit/plans` instead of declaring them in `src/types/kit-ambient.d.ts`. Remove the nine dropped tutors from `kit/billing-catalog/tutors.ts`. Bring each module's tests with a test runner, type-check all of `kit/` in CI, and write `kit/API.md` and `kit/README.md`. Add a CI check that fails when `kit/` or `content/` changes outside a commit marked as a kit update. Apply KR-001 (owner decision, 2026-12-18; PRD DES-02 and DES-03) to `kit/design-tokens/tokens.json`: action `#0F766E` with hover `#134E4A` in the adult, learner and operator themes, page `#F7F8FA`, ink `#141528`, learner canvas `#F6F2EA`, and the Bricolage Grotesque, Plus Jakarta Sans, IBM Plex Mono and Atkinson Hyperlegible typefaces. Regenerate `tokens.css` and `aivo_tokens.dart`, keep the contrast tests passing, make the typefaces available to the Flutter theme as well as the web app, and mark KR-001 done in `docs/rebuild/kit-requests.md`. `src/index.css` can then use the new tokens directly instead of the R0 workaround. |
| R4   | Content (build plan steps 0.4 and 0.9): write the content compiler and commit `content/{subject}/{grade}.json.gz` for the five subjects, pre-K to grade 12, mapped to skill-graph nodes with an age band per item; write the science probe items with `status: "experimental"` and `cohortWeight: 0`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| R5   | Database: commit SQL migrations from `drizzle-kit generate` in `drizzle/`, with reviewed down migrations (ARCHITECTURE section 3), and never use `push` (it drops the policy conditions, checked 2026-12-18 with the drizzle-kit from this repository's lockfile). Add `FORCE ROW LEVEL SECURITY` on every tenant table, a migration role that owns the tables and a runtime role that does not, and a `db:migrate` script. Add a seed script: feature flags (including `crisis_live_routing`, off), the plan catalog, and in staging only the sixteen fictional personas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| R6   | Build and deploy: pin `esbuild` to a version `vite@8` accepts so `npm install` works; compile the server for production so `npm start` does not need `tsx`; add a GitHub Actions workflow with a Postgres service that runs install, lint, both builds, migrations, every suite and the mobile artifact check; stop committing `dist-ops/`; add Cloud Run configuration for the three services in ARCHITECTURE section 2 (`aivo-app`, `aivo-ops` behind IAP, `aivo-worker`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| R7   | Google Cloud and accounts the owner sets up: a production Firebase project in place of the AI Studio sandbox project in `firebase-applet-config.json`; Vertex AI with a service account; Secret Manager entries for every secret; Identity Platform for SSO and MFA; Stripe (keys and webhook secret); an email provider and an SMS provider; Clever and ClassLink partner credentials when the agreements exist; Cloud Storage buckets `homework-uploads`, `work-samples`, `plan-documents` and `symbols`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### Repair status

R1 to R6 were done on branch `claude/quirky-johnson-9o6g3d` of `aivo-core-prod`, starting from `2603022`. R7 is the owner's.

- **R1, done.** `docs/rebuild/` holds the current documents. This file, 02 and 04 were updated during the repairs.
- **R2, done, with one gap.** All 24 modules in ARCHITECTURE section 4 are in `kit/`, with `kit/learner-import`, `kit/claims` and the safety record retention rules in `kit/contracts`. `field-test-unmeasured-subjects.ts` was not ported because every item in it belongs to a dropped subject; the kit item types still accept `status: "experimental"` and `cohortWeight: 0` for the science probe. The gap: the `virtual-brain-governance` claim still carries 2026-08-15 and 2026-11-15, because the dates of the confirmed review were not available. The owner supplies them as a `kit(claims):` change. The claims `tutor-count` and `subject-count` are withdrawn: they stated 14 tutors and 16 subjects, which R-18 forbids for a product with five tutors. A replacement claim needs the owner's wording.
- **R3, done.** `kit/security` has no secrets client, AWS SDK, Fastify handler or `jose`; `src/types/kit-ambient.d.ts` is gone; `kit/billing-catalog` lists the five tutors (since replaced by subject areas, below). The Pro plan's `selectableSubjectLimit` is 1, matching PRD BIL-01 (the source had 2). `npm run lint:kit` type-checks the kit in strict mode and `npm run test:kit` runs 3,507 tests in 257 files. `npm run check:kit-changes` fails a commit that changes `kit/` or `content/` without a `kit:` or `content:` subject, and CI runs it. KR-001 is applied to the tokens, `src/index.css`, `ops-ui/ops.css`, `ops-ui/index.html` and `aivo_tokens.dart`, and `kit-requests.md` marks it done. The web app loads the typefaces from Google Fonts (the app's `index.html` already did); the Flutter apps must bundle them. `kit/README.md` and `kit/API.md` are written. Some functions still fall back to the clock or `process.env` when the caller passes nothing; `kit/README.md` lists them.
- **R4, done, with one probe item to rewrite.** The compiler was written in `aivo_learning` and moved here with the seed packs on 2026-12-18 (`content-src/`, see `content-src/README.md`). It wrote 70 files, `content/{math,english,science,speech,sel}/{prek,k,1..12}.json.gz`, with 16,550 items mapped to skill-graph nodes. It held 392 items (the 14 intervention packs) and 18,607 presentation variants that failed its checks; `content/HOLD-REPORT.md` summarizes them, `content/hold-report.json.gz` lists each one, and `content/COVERAGE.md` shows the thin grades (English grades 10 and 12; math and science above grade 9). No item records a specialist review, and 436 items have no recorded author. The science probe is in `content/science-probe/items.json`: 58 items, pre-K to grade 12, with targets of 5, 3, 3 and 5 items per grade for the four bands, set by simulating placements with `kit/baseline`. One agent run wrote them and a separate run checked them: 52 passed, 5 passed after small corrections, and `sci-probe-g3-0002` is flagged because it does not test its node. Grade 3 therefore has 2 servable items against its target of 3 until that item is rewritten and checked again. Four pre-K and K items need picture cards that do not exist yet. `npm run check:science-probe` checks the file in CI, and `content/COVERAGE.md` lists the probe per grade against the target.
- **R5, done.** `drizzle/0000_initial_schema.sql` comes from `drizzle-kit generate`; `0001_force_row_level_security.sql` forces row-level security on the 55 tables that have it; `drizzle/down/` holds the reviewed down migrations. `npm run db:migrate` runs `up`, `down` and `status` as the owner role and grants the runtime role, which owns no tables and cannot bypass row-level security. `npm run db:seed` adds the feature flags, with `crisis_live_routing` off. Plan prices are not seeded because they come from `kit/billing-catalog`. The personas move to F20, because they need the identity model from F1 and F2. The 13 tables without row-level security are F2's work.
- **R6, done for `aivo-app`.** `esbuild` is pinned to `^0.27.0` and `npm ci` works. `npm run build` compiles `server.js` and the migrate and seed scripts, and `npm start` runs the compiled server with production dependencies only. `.github/workflows/ci.yml` runs every step R6 lists, the kit checks, and a smoke test of the compiled server. `dist-ops/` is no longer committed. The `Dockerfile` and `deploy/cloudrun/` cover `aivo-app` and the migration job; `aivo-ops` and `aivo-worker` follow from F18 and F19, which compile their entry points. Not yet seen: a Docker build (this environment has no Docker daemon) and a CI run on GitHub.

**After the repairs (2026-12-18).** Three owner decisions changed the kit (PRD section 17).

- **KR-002, done.** Placement uses the measured grade, kept between K and the enrolled grade, and the baseline stop rule uses one band per grade (`kit-requests.md`). F5 no longer waits on it. The probe run also found twelve high-school seed science items pointing at skill nodes that no graph has; `kit/item-bank` now uses the graph's ids.
- **No tutors.** The kit is keyed by the subject areas `math`, `english`, `science`, `speech` and `sel`, with `SUBJECT_AREAS`, `subjectAreaFor` and `COACH` in `kit/contracts`; each changed module's API.md lists the old and new names. `kit/cloud-coach` holds the 13 Cloud Coach drawings and the rules for using them. F21 brings the app in line.
- **Two grades.** PRD PRO-13, PRO-14 and LSN-02 define the school enrolled grade and the learning profile grade, and F22 builds them.

Still open in the kit: the claims registry entry that says "Sage teaches Reading and Writing" needs the owner's wording for a subject claim, and the contract version stays 1.8.0 although some wire names changed (nothing in the app uses the old names).

**Legacy files moved (2026-12-18).** Everything the rebuild still used from `aivo_learning` is now in this repository: the seed packs and the compiler (`content-src/`), seven more kit modules (`executive-function`, `i18n`, `lesson-v1`, `solvers`, `flash-check`, `ai-guards`, `subprocessors`), the Cloud Coach review records, and the decision records and mobile references in `docs/legacy/`. [03-KEEP-PORT-DROP.md](./03-KEEP-PORT-DROP.md) section 3 lists each one with its source. `kit/ai-guards` is not yet called by the app; F23 wires it in. Kit and content changes no longer need `aivo_learning`.

**File count.** AI Studio's GitHub import reportedly keeps only about the first 1,000 files of a repository, in path order (forum reports; one says 999, and Google's documentation does not mention a limit). The repository tracked exactly 1,000 files after the repairs. The kit test files (281 at the time) now live in one bundle, `kit/tests.bundle.json.gz`: `npm run lint:kit` and `npm run test:kit` unpack it first, so CI still runs every kit test, and `npm run check:file-count` fails CI above 900 files. The repository tracked 738 files after that change, and tracks 829 now that the legacy files are in, with 321 kit test files in the bundle.

To bring these changes into AI Studio, merge `claude/quirky-johnson-9o6g3d` into `main` on GitHub, then use Pull Changes in AI Studio before the next session. Do not push from a session that started before the latest pull. After each push, open the commit on GitHub and check that it deletes no file you meant to keep.

`public/assets/aistudio/` holds older copies of 01, 02 and 04 that were uploaded to AI Studio. They still describe tutors and the old placement. The app does not use them; delete them or upload the current files, so AI Studio reads one version.

## 3. Add these rules to the project instructions

Paste this below the existing project instructions in AI Studio. Each rule answers a pattern the review found in several places.

```text
Additional rules after the first build review (docs/rebuild/05-FOLLOW-UP-PROMPTS.md):
- Never trust the browser for anything that decides scoring, safety routing, permissions, consent, billing, retention or sharing. The server derives correctness, hint and scaffold counts, school or home context, access barriers, rights holder status, consent method, sharing and portfolio settings. Remove any request field that lets a caller supply these, and any "override" field.
- Every route checks the role and the learner relationship through the one policy function in src/server/security/policy.ts, built on kit/security. Unknown roles and missing relationships fail closed.
- Every query in a request runs inside withTenantContext. withoutTenantContext is allowed only for lookups by a hashed code, with a reason.
- Never report a result that did not happen. If email, SMS, push, Stripe, Clever, ClassLink, SSO or a storage bucket is not configured, return and show "not configured". Never write "sent", "paid", "verified" or "included" unless the action completed.
- No demo data, default PINs, test hooks or fallback secrets in code that runs in staging or production. Fictional data comes only from the seed script. Missing secrets stop the server at boot.
- Never use drizzle-kit push. Schema changes ship as generated migrations in drizzle/ (npm run db:generate) with row-level security forced and a reviewed down migration in drizzle/down/; npm run test:db must pass.
- Never change kit/, content/ or content-src/. CI fails any commit that changes them unless its subject starts with "kit:" or "content:", and only changes made outside AI Studio, for a request in docs/rebuild/kit-requests.md, use those prefixes.
- npm start runs the compiled server.js. Keep npm run build producing it, and never import a file by a path built at runtime, because the compiled server cannot include it.
- The UI and the server import the same zod schemas from src/contracts. openapi.json is generated from those schemas, never written by hand.
- Tests drive each action with the role the PRD names: a learner session for learner actions, a case manager for case-manager actions, a partner admin for partner actions. Every router has tests for permission denied, wrong tenant and the happy path. A test never passes without asserting.
- All copy, including learner and operator screens, lives in the en and es message catalogs.
- There are no tutors. The subject and topic identify the work, and the Cloud Coach from kit/cloud-coach is the only learner-facing guide, in lessons and in the homework helper.
- Every learner has a school enrolled grade and, per subject, a learning profile grade. Lessons aim at the enrolled grade and are delivered at the learning profile grade. Learners never see either grade.
```

## 4. Follow-up prompts

Send them in order, one at a time, after the repairs in section 2. After each prompt, read the diff, run the suites and the checks listed, and sync to GitHub before the next. F1 to F4 fix the foundation that every later prompt depends on. F21 and F22 were added after the owner's decisions of 2026-12-18 (PRD section 17); send them right after F12. F23 was added when the AI guards moved into the kit; send it right after F22.

### F1. Sign-in, sessions, PINs and invitations

```text
Read PRD ONB-01, ONB-03, ONB-05, ONB-08, PRO-11, SEC-01, SEC-02 and SEC-07, and ARCHITECTURE section 7.
Fix:
- Sessions: replace the HMAC token in src/server/auth/sessionTokens.ts with Firebase Admin session cookies (createSessionCookie, then verifySessionCookie with revocation checked). Secure and HttpOnly always; SameSite=Lax in staging and production, SameSite=None only in the AI Studio preview. The Firebase project comes from environment variables, not firebase-applet-config.json, outside the preview.
- Complete email link sign-in with isSignInWithEmailLink and signInWithEmailLink. Show organization SSO only when a provider is configured.
- Invitations: an invitation creates an invitations row only. A relationship becomes active when the invitee accepts while signed in with a verified email. Remove the pre-created "invited:" users with active relationships (identityRoutes.ts around 1812-1880), and never bind a record at sign-in unless email_verified is true (identityRoutes.ts around 236-247).
- Remove the demo workspace and the learner "Jordan" created at first sign-in (identityRoutes.ts around 257-330). A new adult starts with an empty family and the first-run checklist.
- PINs: remove every default PIN (2468 in onboardingRoutes.ts and identityRoutes.ts, 1234 in schoolPlansRoutes.ts). A learner has no PIN until an adult sets one. A class code identifies a class; the learner picks their name, then enters the picture or PIN password the teacher set. Rate-limit learner sign-in per device and per IP in addition to the per-learner lockout.
- Multi-factor authentication through Identity Platform for school_admin, district_admin, partner_admin and every staff role.
- The learner custom token is either used by the client or removed; it never silently returns null.
```

Checks: an account with an unverified email cannot claim an invitation; a new adult's first sign-in creates no learner; no code path sets a PIN that an adult did not choose; repeated wrong PINs across many learners from one IP are throttled; a session works across two server instances and fails after revocation; an admin without MFA is refused.

### F2. Authorization, tenancy, approvals and audit

```text
Read PRD SEC-01 to SEC-03, SEC-06, R-09, ONB-08 and ADM-09, and ARCHITECTURE sections 6.2, 6.3 and 7.
Fix:
- One policy function in src/server/security/policy.ts built on kit/security (rolePermissions, effectivePermissions and the per-learner presets). Remove the invented guardian.* and educator.* keys, and make unknown roles fail closed (roles.ts maps them to parent today).
- Scope admins: a school admin reaches learners enrolled in their school, a district admin those in the district's schools. Clinical, plan and safety data need a relationship that grants them; admins no longer get every learner in the tenant.
- Add the tables ARCHITECTURE 6.3 and section 7 name: memberships (a user can belong to several tenants), enrollments, guardian links and learner access grants. The policy checks an enrollment, a guardian link or a care-team relationship before it refuses a read from another tenant.
- Run every request query inside withTenantContext, including identityRoutes, connectionsRoutes, operatorRoutes, safetyService and the worker. Add tenant scope and row-level security to users, family_school_connections (it has no tenant_id), invitation_directory and operator_view_as_tickets; directory tables hold only hashed codes and identifiers.
- Approvals (R-09, ONB-08): the parent approves; for a school learner with no linked parent the case manager or special-education lead approves; a learner who holds their own rights approves with their own session and the parent cannot. Add rollback to an earlier version.
- Audit (SEC-03): append under an advisory lock, include seq and created_at in the hash, refuse UPDATE and DELETE on audit_events with a trigger, never cascade-delete it, and let only admins (and a parent for their own family's events) read it. District admins see their tenant's admin actions (ADM-09).
- Export and erasure (SEC-06): from the parent's settings and the district admin; a lifecycle inventory listing every learner-keyed table with its export and erasure handling; a scheduled job that carries out deletions when deletionScheduledAt passes.
```

Checks: a parent cannot create or activate an IEP; a school admin cannot read a learner in another school of the same district; a teacher reads only assigned learners; a case manager approves a profile for a school learner with no parent; persona 12 approves with their own session and the parent's approval is refused; two concurrent audit appends keep one chain; `DELETE FROM audit_events` fails; an export contains every table in the inventory; each router has permission-denied and wrong-tenant tests.

### F3. AI gateway, secrets and storage

```text
Read PRD SEC-05, SEC-07, AI-02, AI-03, AI-06 and HW-07, and ARCHITECTURE sections 6.4 and 8.
Fix:
- Staging and production always use Vertex AI with the service account. Refuse to start in production when Vertex is not configured. GEMINI_API_KEY is allowed only in the AI Studio preview with fictional data.
- Model names come from environment variables; remove the hard-coded names in src/server/ai/index.ts.
- Apply presentationFor(profile) from kit/contracts in every model call that produces learner-facing text (AI-02).
- /api/analyze-canvas in server.ts has no authentication and its only caller is unused demo UI. Delete it, or put it behind a learner session with consent, the safety lexicon, output validation and ai_calls logging.
- Validate the environment at boot with kit/security boot-env.ts and remove the random fallbacks in sessionTokens.ts and documentVault.ts. .env.example lists every variable and deploy/cloudrun/aivo-app.service.yaml passes the secrets from Secret Manager; add any new variable to both.
- Store plan documents, work samples and homework photos in their Cloud Storage buckets through signed upload URLs; the database keeps only the object path and metadata. Today GCS_PLAN_DOCUMENTS_BUCKET only sets the storage_backend label to gcs_plan_documents while the encrypted document stays in the database; the label must describe where the document is. Delete homework images when the session ends unless the parent turned on the portfolio (HW-07).
- Remove unsafeCandidateOverride from homeworkRoutes.ts and server/ai. Test answer withholding with the kit/answer-withholding fixtures through a test module, never through a request field.
- Use the kit/security hardening modules (http-hardening for CORS and security headers, log-redaction for logs), and rate-limit sign-in, invitation acceptance and AI routes.
```

Checks: a production start without Vertex settings fails; no model name string remains in code; a homework request with an override field returns 400; a plan document upload creates a bucket object; logs contain no learner names.

### F4. Contracts, OpenAPI and message catalogs

```text
Read the project instructions, PRD MOB-02 and NFR-05, and ARCHITECTURE section 12.
Fix:
- Every /api route declares zod request and response schemas in src/contracts, and the UI imports the same schemas and types.
- Generate openapi.json from a route registry built from those schemas, replacing the hand-written list in scripts/export-mobile-artifacts.ts. Today 27 of its 71 operations do not exist and 75 real routes are missing.
- Add a contract test that calls every registered route and validates the response against its schema; CI fails on drift.
- Fix the drifts the review found:
  - the baseline mode "standard" that the contract rejects (DiscoveryBaselinePanel.tsx, contracts/baseline.ts);
  - the Virtual Brain storyboard: VirtualBrainProfilePanel.tsx expects summary, evidenceSummary, statusLabel, failureReason and the statuses "reached" and "upcoming"; the server (src/server/synthesis/virtualBrainStoryboard.ts) sends explanation, citations, subtitle, failureMessage and "completed" and "waiting";
  - POST /plan-documents and /six-group-check, which the UI calls and the server does not serve;
  - the caregiver journal: CareTeamFormsPanel.tsx reads authorDisplayName and the server sends authorName;
  - placements: lessonRoutes.ts reads placements[subject].grade, while the baseline writes math, ela and science entries with gradeNumber and currentIndependentLevel;
  - Calm tools: LearnerLearningHub.tsx reads description and the server sends sub;
  - presentation preferences: the UI loads them with a GET the server does not serve, and saves dyslexiaFont and chunkedText, which the schema in contracts/profileAndPlans.ts silently drops (it has fontChoice and no chunking field);
  - partner seat pools: the UI posts to /api/partners/programs/:programId/seat-pools and the server serves /api/partners/:orgId/seat-pools.
- Add React Router with a URL for every screen and role guards on routes, and TanStack Query for server state (ARCHITECTURE section 11). Today App.tsx switches between one workspace page and the foundation gallery.
- Move all copy into the en and es catalogs, including CareTeamFormsPanel, DiscoveryBaselinePanel, LearnerLearningHub, SchoolConnectionsBillingPanel, VirtualBrainProfilePanel and OpsApp, and set dir from the locale. The ARB export includes every key.
```

Checks: `openapi.json` lists every `/api` route and nothing else; the contract test passes; the English and Spanish catalogs have the same keys and cover every screen.

### F5. The learner baseline

```text
Read PRD ASM-01, ASM-06, ASM-06a, ASM-07, R-03, R-04 and R-17, and kit/API.md for kit/baseline, kit/item-bank and kit/aac.
Fix:
- The baseline runs in a learner session inside the learner shell with Calm, started from the first-run checklist when the adult hands the device to the learner. Remove it from the adult workspace (IdentityWorkspacePage.tsx).
- Use the kit/baseline runner and coverage blueprint with the default stopping rule (20 items, or a settled estimate), not minItems 5 and maxItems 8. Difficulties come from kit/item-bank, not from parsing item IDs; include the pre-K items; do not start the estimate from the enrolled grade. Placement and the stop rule use the kit's grade ladder (KR-002, done): the kit/baseline runner passes PLACEMENT_GRADE_BOUNDARIES, kit/scoring places with delivery policy 2, and there is no AIVO_DELIVERY_POLICY setting. Store each subject's learning profile grade as F22 describes.
- /complete places a subject only when enough items were scored; otherwise the subject is "not measured yet" and the learner can resume. Access barriers never count. The supported placement is measured from supported responses, not the independent placement plus one grade.
- Accept the response modes the profile allows: tap, keyboard, switch scanning, eye-gaze dwell, AAC board (kit/aac) and speech. Refuse a mode the profile does not allow.
- Build the observational protocol screen (ASM-07) for the adult, recorded and attributed to that adult, on the early learning graph.
- Fix the intake mapping in src/server/workers/synthesisWorker.ts. It reads access.COM-MODE, access.ACC-DEVICE and access.ACC-RESPONSE, but the kit/instruments crosswalk stores those answers under communicationMode.mode, deviceInteraction.mode and responseMethod.method. Map every answer through the crosswalk, so the constructs the worker ignores today (SEN-01, TRAN-01, COM-AAC-01 and ACC-SW-01) also reach the profile.
- Learner responses never contain placements (R-17): /complete and GET /baseline/latest return placements only to adults with access.
- Adult screens read the placements from results.academicPlacements. DiscoveryBaselinePanel.tsx reads a placements field that /complete does not send, so every subject shows "Recorded" and science never shows "estimated". The science entry keeps its "estimated" basis through synthesis into the profile and the adult screens.
- Check permissions on respond, descriptive and complete for learner and adult sessions.
```

Checks: personas 1 to 6 take the baseline in a learner session with their response mode; a grade 10 learner who answers at grade 7 is placed at grade 7 in math; a run of only access barriers places nothing; persona 6's adult records the observational protocol; no learner response contains a placement; persona 4's intake answers set AAC in the profile.

### F6. After the baseline: hand-back, Virtual Brain, approval and PIN

```text
Read PRD ONB-04, ONB-08, PRO-02 to PRO-04, PRO-07 to PRO-12 and R-09, ARCHITECTURE section 9.1, and kit/API.md for kit/virtual-brain.
Fix:
- Hand-back: the adult enters their PIN or signs in again, checked on the server through /api/auth/learner/exit. Remove the browser-only check in DiscoveryBaselinePanel.tsx. A learner session never reaches the animation, its data or approval.
- profile_builds: create the row when the synthesis event is queued and set queued, recording_evidence, building, awaiting_approval or failed only when the worker reaches that step; record the failure code, the attempt count and the snapshot ID. GET latest returns the real row or "no build", never an invented queued state. /retry checks permissions.
- Build the storyboard with kit/virtual-brain: the stages for evidence, strengths and starting points, supports, how each of the five subjects uses the profile, then review. Each stage cites only evidence from the build's snapshot. Run storyboardTruthProblems and checkCopy on every response. Copy comes from the catalogs.
- The animation: one brain in the learner's hue, polling every two seconds and every ten after the first minute; a stage reads "in progress" only when the server has reached it; remove the 3.2-second timer in VirtualBrainProfilePanel.tsx; "Step N of M"; pause, skip, replay and "Read as text"; announcements in a polite live region; the still version under reduced motion; approve appears only once the version exists.
- Approval (PRO-02, PRO-03, PRO-04): each field opens to its evidence, contradictions show as ranges with both sources, a summary of what changed, "ask a question", and presentation preferences that load and apply immediately.
- After the first approval, the PIN step (PRO-11): four digits entered twice, or Skip, which leaves no PIN. The device adds the learner to its PIN sign-in chooser. Then the learner's learning space. A school learner goes to the class sign-in. Later versions have no PIN step.
- If the approving adult is not there: the learner sees a calm "all done" screen; the adult gets an attention item on their home (and a notification once F17 exists); the learner home shows a waiting state; lesson start refuses without an approved version.
- The first-run checklist (ONB-04) includes "watch and approve the Virtual Brain" and "learner PIN (optional)", marks the baseline complete, and every call to action opens its screen.
- ONB-08: a learner who holds their own rights gets their own adult account by invitation, consents and approves. The flag comes from the date of birth and the parent's statement, never from a client field alone.
```

Checks: the step 6 checks in the build plan; a wrong adult PIN does not open the animation; a forced synthesis failure produces a failed row and a retry, never success; the animation never shows a stage the server has not reached; Skip leaves no PIN set; persona 12 approves their own profile.

### F7. Caregiver, teacher and therapist forms

```text
Read PRD ASM-03 to ASM-05, ASM-08, ASM-09 and TCH-03, and kit/API.md for kit/instruments.
Fix:
- Render each external form from roleInstrument for the caregiver, the teacher and each therapist discipline, with "not sure", "not observed" and "does not apply". Today the form in CareTeamFormsPanel.tsx sends two fixed questions (attention.EF-01 and strengths.STR-01) and fills a blank strengths answer with an invented sentence; remove that.
- Attribute each submission to the person and role who filled it in, not the inviting parent, and report the real status (draft, submitted, processing, included in version N) instead of "included".
- Send invitations through the invitations table, show the relationship type and its permissions before acceptance, and create the relationship on acceptance. A one-time link stays single use, and the parent can send a new one so the person can resubmit (ASM-09).
- Add work-sample upload for teachers (ASM-04) to the work-samples bucket.
- Fix the journal's author field so attribution shows.
```

Checks: a therapist with no seat completes the speech-language form from a one-time link and it appears as evidence attributed to them; a teacher's form moves from "processing" to "included in version N"; an invited caregiver sees only what their relationship grants.

### F8. IEP import and check

```text
Read PRD PLN-08 to PLN-11, PLN-16 and AI-06, and kit/API.md for kit/plans.
Fix:
- Upload PDF, Word or image files to the plan-documents bucket with a type and size check and text extraction (OCR for scans) before the kit/plans extraction and the model pass. Parents and case managers can upload; a parent's import stays private until the parent shares it.
- An item review screen: accept, edit or reject each extracted item (goals, baselines, services, accommodations, dates). Nothing applies until every item has a decision. Accepted items become official_iep_504 evidence once, without duplicates.
- The check uses the real plan items with kit/plans, not made-up inputs (profileAndPlanRoutes.ts), compares baselines and needs with Aivo's evidence (ranges with both sources), lists needs without goals and goals without a measurable criterion, checks dates with the kit/plans timeline, filters by learner, respects privacy, and reruns when new evidence arrives.
- Redaction (PLN-16): replace the learner's full name, family and staff names, the school, addresses and identifiers with placeholders, restore them in the output, and classify the real request. Run the IEP extraction evaluation set in CI.
```

Checks: the persona 13 checks in build plan step 5; the evaluation set passes; a model request log contains no real names.

### F9. Lessons

```text
Read PRD LSN-01 to LSN-19, PRO-13, R-04 to R-08, R-14, R-17, R-20, BIL-04 and BIL-05, and kit/API.md for kit/lesson-engine, kit/pedagogy, kit/skill-graphs, kit/scoring and kit/answer-withholding.
Fix:
- Replace the hard-coded lessons in lessonRoutes.ts with kit/lesson-engine composing from content/ for the skill the planner picks. The planner uses kit/pedagogy with the approved placement, spaced review and plan goals, and targets the gap between the two grades as F22 describes.
- content/ holds gzip-compressed JSON, one file per subject and grade (content/README.md gives the format). Load a subject and grade on first use with zlib.gunzipSync and cache it; never load every file at start. Never edit or rewrite these files.
- Use subject names, never tutor names. The Cloud Coach is the one guide (F21).
- Answer keys never reach the browser: project steps through the lesson engine, shuffle choices and order items, and never put the answer in a prompt.
- Scoring: only kit/scoring and the lesson engine score; an unknown step type or missing key is an error, never correct. The step index must equal the session's current step; each answer carries an idempotency key; the server serves hints one at a time and records hints and scaffolds itself; only learner sessions submit learner answers. Delete /offline-sync.
- Presentation: every lesson reads the presentation preferences, plan accommodations and topic exclusions and uses presentationFor. Read-aloud with rate and word highlighting, dyslexia-friendly font, text size, spacing, symbols with text, captions, chunking, confirm before submit and low stimulation; the R-14 health flags including photosensitive.
- Step renderers for every step kind in the PRD lesson format (welcome, check-in, teach, guided, multiple choice, speak, order, manipulate, ink, story, game, reflect, exit), with order working by drag and by keyboard, and with switch scanning, dwell and AAC answers.
- Resume a session instead of creating a new one; follow the break schedule; on frustration offer an easier entry to the skill and, where set, notify the adult (LSN-06, LSN-07).
- Goal data records supported attempts as supported, and goals link to skill-graph IDs.
- Entitlements on the server at lesson start (BIL-04): Free has Math and English and 60 minutes a week. Learners never see prices or counters (BIL-05).
- No lesson starts without an approved profile version. Learner copy never mentions the Virtual Brain (LearnerLearningHub.tsx).
- Presentation-level variants and the "not adapted yet" state (R-06); the coverage report from content/ into content_register (LSN-13, LSN-17); lessons in the learner's language where content exists.
- Offline queue (src/pwa/offlineAnswerQueue.ts): keyed by learner and cleared at sign-out; each answer carries its idempotency key and the server returns the stored result on replay; a 4xx removes the item with a visible note instead of blocking the queue; a safety reply on replay is shown to the learner.
```

Checks: the step 7 checks in the build plan; a learner placed at grade 3 in math gets grade 3 math whatever the enrolled grade, as bridges toward the enrolled grade's objectives; no response contains an answer key; resubmitting a step does not change mastery; an adult session cannot submit a learner answer; a Free learner cannot open Science; replaying a queued answer twice scores it once.

### F10. Calm, "Get my adult" and safety

```text
Read PRD SAF-01 to SAF-07, R-11 to R-13 and OPS-06, and ARCHITECTURE section 9.3.
Fix:
- Calm on every learner screen, including the baseline; tools from the kit/calm registry for the learner's age band and mode, cached for offline use; send the tool description in the field the UI reads; each tool does what it names. The registry's nine tools (breathe, quiet_timer, grounding, move, stretch, calm_audio, low_stim, aac_need, get_my_adult) have no "I feel sick" or feelings check-in and no tool named "too loud" or "I need a break", all of which SAF-01 lists: request them in kit-requests.md rather than building them outside the kit.
- The server derives school or home context from an active class session or enrollment; ignore any context the browser sends.
- Recipients: at school, the teacher of the active session, the case manager and the school's safeguarding contacts by category; at home, the parent; an abuse disclosure never goes to a parent in any context, and for a family-only learner it goes to the operator queue (R-12).
- Alerts go to adult_alerts and alert_recipients with real recipients and are sent through the outbox with retries. An alert not acknowledged in the set time escalates and appears in the operator console. Delivery status is never hard-coded.
- Only recipients with a relationship can read alerts and excerpts, and every read is logged. The operator queue covers every tenant's family-only learners.
- Safeguarding contacts are created by school admins, verified by an admin step and held per school.
- The learner sees the server's message, never "No adult alert channel is active right now". Offline, the request is queued and the learner is told it will send.
- SAF-05: an "Are you OK?" check when the learner stops responding, and the adult alert when the profile has "check when unresponsive".
- SAF-06: safety records are not deleted with the learner (remove the cascade) and follow the retention rules from the kit; an abuse disclosure is never destroyed automatically.
- Screen the confirmed homework problem text and every learner turn; add the SAF-07 output guard to Cloud Coach output.
```

Checks: the step 8 checks in the build plan; a parent never sees an abuse disclosure; the teacher of an active class session receives "Get my adult"; a failed delivery retries and escalates; a caregiver without a relationship cannot read an excerpt.

### F11. Speech, Science and SEL

```text
Read PRD LSN-10 to LSN-12, LSN-15 and ASM-06a, ARCHITECTURE section 10, and kit/API.md for kit/item-bank and kit/scoring.
Fix:
- Speech: capture audio in the browser after a speech-specific consent, transcribe with Google Cloud Speech-to-Text with word timings and confidence, record low-confidence speech as unclear and never wrong, never penalize disfluency, and accept AAC or typed answers where speech is optional. Discard audio after transcription unless the parent opted in, as a parent setting.
- Speech steps are scored and produce evidence (LSN-15).
- Science probe: serve the items in content/science-probe/items.json inside science lessons as field-test items, scored on the server, never counted in placement. Serve only items whose checkStatus starts with agent_checked, always through the kit/lesson-engine choice shuffle (the stored order puts the answer second in most items), and an item with an assetNeeded entry only once its picture cards exist. For adult-presented items, show the adult the materials list and the rule that objects must be too big to fit in a child's mouth. A worker job runs the kit/item-bank calibration when an item reaches 20 responses, counted across all tenants and reading only item IDs, scores and grade bands, and operators see per grade band how many items are calibrated (build plan step 9).
- Science lessons: diagrams with text alternatives, the kit/scoring subject checkers, and placement replaced skill by skill instead of for the whole subject after one step.
- SEL: the comprehension check and the "Feeling stronger" meter from LSN-12.
```

Checks: the step 9 checks in the build plan; a stuttered correct answer scores correct; an unclear recording is marked unclear; a probe item never changes a placement.

### F12. Homework helper

```text
Read PRD HW-01 to HW-07, BIL-04 and BIL-05, and kit/API.md for kit/billing-catalog, kit/answer-withholding, kit/lesson-engine, kit/surface-protocol and kit/stage.
Fix:
- Entitlements on the server from kit/billing-catalog: Free has no homework helper, Pro has two hours of active time per subscription month (7,200 seconds, metered on the server), Premium is unlimited; learners see no counters.
- Photo upload through a signed URL to homework-uploads, text extraction, subject detection with its confidence shown to adults, and deletion per HW-07.
- Permission checks on the confirm and complete routes. Transcript sharing and the portfolio are parent settings read on the server; remove shareTranscriptsWithAdult from the session-start request in homeworkRoutes.ts.
- The hint ladder from kit/lesson-engine (ladderForProblem and HOMEWORK_HINT_LADDER), the scratch pad from kit/stage, and available surfaces from the device and the profile.
- The adult summary says what was practiced and where the child got stuck.
- Test answer withholding with the kit fixtures.
```

Checks: the step 10 checks in the build plan; a Free learner cannot start homework; a Pro learner is stopped at the monthly limit without losing work in progress.

### F13. Schools, districts and teachers

```text
Read PRD ADM-01 to ADM-09 and TCH-01 to TCH-04, and kit/API.md for kit/learner-import.
Fix:
- Role checks on every route in schoolPlansRoutes.ts.
- Role homes from real APIs for teachers, school admins, district admins and partner admins, each in its own shell. Today every role uses the parent's workspace page. Show the foundation gallery only in development builds, and delete the unused prototype views and their fixed data (src/components/ThreeLayoutsStudio.tsx, src/components/layouts, DesignSystemSection.tsx, TemplateLibrarySection.tsx, ProductReviewSection.tsx and src/data), which hold made-up staff names.
- Staff invitations with roles and relationships (ADM-03). School admins assign educators without needing a guardian permission, including bulk assignment by class.
- CSV rostering with kit/learner-import validation and a real preview. Keep the parent email for guardian invitations (LNK-02). Set no PINs, and do not make the importer case manager of every learner.
- Clever and ClassLink connect with real credentials, or show "not connected".
- SSO (ADM-05) is tested with a real sign-in through Identity Platform before activation.
- Seat pools for districts and schools (ADM-04): assigning a learner uses a seat; unassigning returns it after the grace period.
- Data settings (ADM-06) and the district home rules (ADM-08).
- Teachers: the queue lists only assigned learners; class sessions show live status and can send a learner to Calm or to a lesson (TCH-02); messages check the relationship (TCH-04).
```

Checks: the step 11 checks in the build plan; persona 9's class is rostered from CSV with no PINs set, and its teacher sees only that class.

### F14. Plans and the IEP team workflow

```text
Read PRD PLN-01 to PLN-07 and PLN-12 to PLN-17, and kit/API.md for kit/plans.
Fix:
- Lifecycle with kit/plans: draft, team review, meeting, consent, prior written notice, signatures bound to the content hash of the version, and activation only after the required steps. Amendments, and due dates from the timeline (annual review and re-evaluation).
- Accommodation mapping (PLN-02): unmapped wording is kept and flagged, and the case manager confirms each mapping.
- Goals link to skill-graph IDs with kit/plans decision rules; independent and supported goal data stay separate; the progress report is a PDF in the parent's language.
- First-IEP drafts (PLN-12): readiness check, a hashed evidence snapshot, buildGroundedDraft, and runQualityGate with real inputs (remove the hard-coded special factors). Model wording goes only through the IEP functions, is labelled as AI-drafted and must be accepted by a person; the fallback never invents targets; every claim cites the snapshot; eligibility, placement and services are left to the team.
- The family packet (PLN-14) includes draft present levels and the evaluation-request letter.
- Compliance packs attach to plan versions and stay in draft until a legal review is recorded (PLN-15).
```

Checks: the plan checks in build plan step 11; persona 14's case manager drafts, reviews, signs and activates a first IEP, and a plan cannot activate before its required steps.

### F15. Family and school connections

```text
Read PRD LNK-01 to LNK-09, ONB-03, ONB-06, R-09 and NTF-02, and ARCHITECTURE sections 6.2 and 6.3. This depends on F2 (enrollments and guardian links) and F16 (refunds).
Fix:
- Accepting a guardian invitation creates a guardian link across tenants and moves profile approval to the parent; remove the hard-coded profileApprovalMovedToParent.
- Delivery: email through the provider, SMS only to a number the family gave the school, and a printable letter PDF with a short code and a QR code. Bulk send shows counts first. The sending staff member never receives the raw token. Without an email or SMS provider, that channel shows "not configured" and the printable letter stays available.
- Acceptance: the date of birth is required, and an invitation cannot be sent until the roster has one; a real consent screen, not a default of true; only a parent account can accept; pending invitations are picked up at sign-in.
- Same child (LNK-04): re-check the date of birth and the matched child, move the evidence keeping observed times and the supersedes chain, retire the school record into a learner_joins row, create the enrollment, record consent, queue synthesis with its own event, and send partial matches to a support queue in the operator console.
- Family to school: search a school directory across tenants by name and town, show what staff will see, hold the request until an admin of that school accepts, then match the roster, assign educators and decide on a seat. Either side can end a connection the family started, and access ends with it.
- LNK-06: Premium only; the teacher accepts by email; a relationship is created; GET /api/teacher/family-invited-learners returns only that teacher's rows; the district setting that turns family invitations off is enforced.
- LNK-07: ending an enrollment ends access; a school-homed learner with a linked parent can move to a family plan; retention follows the settings.
- LNK-08: offer the keep-or-cancel choice when a seat is assigned; cancel issues a prorated refund through Stripe.
- LNK-09: both sides see the history of invitations, links, joins and endings.
```

Checks: the step 12 checks in the build plan; the family-invited listing returns only the caller's rows; one adult cannot end another family's connection; a joined child has one record.

### F16. Billing and partners

```text
Read PRD BIL-01 to BIL-05 and PTN-01 to PTN-08, and kit/API.md for kit/billing-catalog.
Fix:
- Stripe: Checkout Sessions for the three plans at the kit/billing-catalog prices; a webhook with signature verification creates and updates subscriptions; entitlements come only from webhook-confirmed state; the customer portal for changes and cancellation; prorated refunds. Without Stripe keys the screens say billing is not configured, and nothing is marked paid.
- Partner roles: partner_admin and partner_facilitator are enforced. Seat pools are quoted per contract and activated by an operator against an invoice, with term dates and top-ups; remove the computed price and the $99 fallback.
- Vouchers check that the program and pool belong to the tenant and that the pool has capacity. Redemption never downgrades an existing paid plan. Families see and accept what the partner will see (PTN-05).
- lastActiveAt comes from real activity, and idle seats are reclaimed only after notice.
- Facilitator check-ins use the PRD's categories.
```

Checks: the step 13 partner checks in the build plan; persona 10 runs with a partner admin account; a Stripe test-mode checkout activates Pro only after the webhook arrives.

### F17. Notifications and reports

```text
Read PRD NTF-01 to NTF-03, RPT-01 to RPT-05 and R-19.
Fix:
- A notifications module with notifications and notification_preferences tables and channels in-app, email, SMS (opt-in) and push (Firebase Cloud Messaging for the apps), sent by the worker through the outbox. A channel without a provider shows "not configured" in the preferences and is never reported as sent. No learner personal data or the child's words in email or SMS bodies. Safety alerts cannot be turned off.
- The weekly parent summary in the parent's language.
- Reports check roles; small-cell suppression also hides totals that would reveal a suppressed group; freshness shows when the data last changed, not the request time; admins can export CSV.
```

Checks: a parent receives the profile-ready notification on the channel they chose; an email body contains no child's name; a district report with one small group cannot be reverse-calculated from its totals.

### F18. The operator console as its own service

```text
Read PRD OPS-01 to OPS-08 and ARCHITECTURE sections 2 and 13.
Fix:
- A separate entry point for the aivo-ops service (operator.ts, ARCHITECTURE section 3) serves ops-ui and /ops-api. Remove both from the customer server (server.ts serves them today). Staff sign in with MFA and step-up for high-risk actions; the service runs behind IAP.
- Compile operator.ts in npm run build:server the way server.ts is compiled, give it its own image without the customer bundle, and add deploy/cloudrun/aivo-ops.service.yaml next to aivo-app.service.yaml with internal and load-balancer ingress only, for IAP. Update deploy/cloudrun/README.md and the CI step that starts the compiled server.
- Staff roles gate actions: clinician sign-off and compliance-pack legal approval are limited to the roles named for them and audited.
- Tenants: create, suspend and restore with a reason (OPS-02). View-as is read-only, uses the customer's consent ticket, is time-boxed and audited (OPS-03). Billing operations and refunds (OPS-04). Feature flags per environment and tenant, changed only through audited actions (OPS-05). The cross-tenant safety queue (OPS-06). The content register populated from content/ (OPS-07). Health and audit chain verification (OPS-08).
```

Checks: the customer server has no `/ops-api` route; an operator action without MFA is refused; every flag change writes an audit event; the step 13 crisis-flag check passes on a freshly seeded database.

### F19. The worker service

```text
Read ARCHITECTURE sections 2, 9.1 and 13.
Fix:
- A separate entry point for the aivo-worker service (worker.ts, ARCHITECTURE section 3) handles outbox events from Cloud Tasks and scheduled jobs from Cloud Scheduler: synthesis, notifications, retention and deletion, the weekly summary, science calibration and rostering sync.
- Remove the in-process setInterval sweep in synthesisWorker.ts, which covers only the first 50 tenants. Claim rows with FOR UPDATE SKIP LOCKED across all tenants, and make every handler idempotent.
- Compile worker.ts in npm run build:server the way server.ts is compiled, and add deploy/cloudrun/aivo-worker.service.yaml with internal ingress and no unauthenticated access: Cloud Tasks and Cloud Scheduler call it with an OIDC token for its service account. It uses the runtime role and the aivo-migrate job, like aivo-app. Update deploy/cloudrun/README.md.
```

Checks: two workers processing the same outbox never handle one event twice; a synthesis event for tenant 51 is processed; the compiled worker starts with production dependencies only.

### F20. End-to-end tests and the release gates

```text
Read PRD sections 14 to 16, A11Y-01, and the checks in docs/rebuild/04-AI-STUDIO-BUILD-PLAN.md.
Fix:
- Add the sixteen fictional personas to scripts/db-seed.ts for staging only, now that F1 and F2 have settled accounts, roles and relationships; the seed refuses to add them when NODE_ENV is production.
- Playwright journeys for the sixteen personas through the UI, each with the role the PRD names, against a database built from migrations and the seed. Each suite seeds its own data and runs alone.
- axe accessibility checks on every screen in those journeys.
- Rewrite the existing scripts that drive learner, partner or case-manager actions with the wrong role (for example persona 12's approval with the parent's session, and persona 10's partner, which is created as a family account), and the bundle-isolation check in test-step10-13.ts, which passes when dist/ is absent.
- Every router has permission-denied, wrong-tenant and happy-path tests.
- Add the Playwright journeys to .github/workflows/ci.yml, which already runs the suites from a fresh database on every push.
```

Checks: CI is green from a fresh database; release exit criteria R0 to R5 in PRD section 15 are each covered by at least one journey.

### F21. Five subjects and the Cloud Coach in place of tutors

```text
Read PRD section 17 ("No tutors; one Cloud Coach"), LSN-01, LSN-19, HW-02, HW-03, DES-04, A11Y-05, AI-05 and R-20, and kit/API.md for kit/cloud-coach, kit/contracts (SUBJECT_AREAS, subjectAreaFor, COACH), kit/lesson-engine and kit/design-tokens.
Fix:
- Remove the tutors. Delete TUTOR_BY_SUBJECT in src/server/routes/lessonRoutes.ts and homeworkRoutes.ts, and every tutor name, tutor id and tutor avatar in src/ (LearnerLearningHub.tsx, LayoutTwoLearnerStudio.tsx, ThreeLayoutsStudio.tsx, the data files, src/server/ai/index.ts). Lessons, homework sessions, entitlements and reports are keyed by subject area (math, english, science, speech, sel); subjectAreaFor maps a canonical subject key. Leave "tutor legal" in the Spanish catalog alone: it means legal guardian.
- In src/db/schema.ts, drop tutor_name from lesson_sessions and homework_sessions and record homework turns with the speaker "coach" instead of "tutor", through a generated migration (npm run db:generate) with its down migration. Rename runHomeworkTutorTurn to runHomeworkCoachTurn; its model instruction names the Cloud Coach.
- The learner home shows "Start: {next step} in {subject} ({minutes} min)" with the Cloud Coach beside it.
- In a lesson, the Coach offers five fixed help actions in this keyboard and switch order: Read it to me, Show me again, Hint, Break, Get my adult. Each is a labelled target of at least 64 by 64 px and shows the pose kit/cloud-coach names for it. A lesson has no chat. Hint walks the lesson's hint ladder; Break and Get my adult use the existing break and help flows.
- In the homework helper, the Coach holds the conversation: it explains the concept, gives a similar worked example and walks the hint ladder. Every Coach message passes kit/answer-withholding and the SAF-07 output guard. The Coach never claims to be a person.
- Forms: learners enrolled in grade 6 or above see the teen form; low stimulation shows the still quiet form; when the profile calls for one object at a time, show the CVI face, keep the Coach out of the task and its scan order, show it only after the learner asks for help, and restore the task and focus afterwards. Mirror the figure in right-to-left layouts, never the lesson, numerals or mathematics. Nothing animates.
- Import the SVG files from kit/cloud-coach (Vite turns them into asset URLs) and never edit them. Remove every other Coach or tutor image. Alt text and Coach copy live in the en and es catalogs; copy never ties encouragement to badges or rewards and never describes help as unlimited.
```

Checks: no file in src/ contains Nova, Sage, Spark, Echo, Harmony, Numera or Lexis as a tutor, or a tutor id; a math lesson and an SEL lesson show the same Coach; a grade 7 learner sees the teen form; low stimulation shows the quiet form; a CVI profile's task screen shows one object and the help control; the five actions are reached by keyboard in the LSN-19 order; a homework reply that states the final answer is blocked or rewritten; the migration applies and rolls back on a fresh database.

### F22. The school enrolled grade and the learning profile grade

```text
Read PRD PRO-01, PRO-13, PRO-14, LSN-02, RPT-01, RPT-02, ONB-02 and R-20, and kit/API.md for kit/scoring (measuredGradeFromTheta, deliveryLevelFromTheta, resolveMeasurementClaim), kit/baseline and kit/pedagogy (resolveGradeTargets, walkPrerequisites, resolveCurriculumTarget).
Fix:
- Use the two names everywhere: the school enrolled grade (learners.enrolled_grade) and the learning profile grade, per subject. Remove the default '3' from learners.enrolled_grade in a generated migration with its down migration: the grade comes from ONB-02 or the school roster, and a learner record without one is refused, not defaulted.
- When a baseline completes, store per placed subject the learning profile grade from measuredGradeFromTheta (never clamped to the enrolled grade; "at or above grade 12" kept), its theta and standard error, the measurement claim from resolveMeasurementClaim, and the delivery grade from deliveryLevelFromTheta. A subject without enough evidence gets none of these and stays "not measured yet". Speech and SEL have no learning profile grade.
- Lessons: build the planner input with resolveGradeTargets (target: the enrolled grade; delivery: the subject's delivery grade), and choose skills with walkPrerequisites and resolveCurriculumTarget, so a lesson below the enrolled grade is a bridge toward an enrolled-grade objective and does not count as mastery of it. Replace targetGrade: learner.enrolledGrade as the delivery grade in lessonRoutes.ts. Never lower the target for a support need; only an authorized modified curriculum does that.
- Adult screens (profile review, parent progress, educator view): per subject, the enrolled grade, the learning profile grade as the claim label (a band until a calibration is approved) and the gap, and how the gap moved since the last baseline or retest.
- Learner screens and every response a learner session receives carry neither grade and no gap.
```

Checks: persona 11 (enrolled in grade 10, math around grade 7): the adult sees "Enrolled in grade 10" and a math band around grades 6 to 8; the lesson's target grade is 10 and its delivery grade 7; the learner's lesson response carries no grade; creating a learner without an enrolled grade is refused; a learner who places above the enrolled grade keeps the higher learning profile grade and is delivered at the enrolled grade.

### F23. The AI guards from the kit

```text
Read PRD AI-01 to AI-03, AI-05, SAF-07, LSN-14, A11Y-07, HW-05 and R-10, and kit/API.md for kit/ai-guards, kit/answer-withholding, kit/contracts (supportContextFor), kit/lesson-v1 and kit/flash-check.
Fix:
- Before learner text goes into a prompt (the confirmed homework problem, the learner's message, text read off a homework photo, earlier turns of the conversation), run detectPromptInjection from kit/ai-guards. When it returns markers, do not call the model: serve injectionRedirect(locale), drop any history line that trips it, and log the markers, never the text, in ai_calls.
- In the homework coach turn in src/server/ai/index.ts, after enforceAnswerWithholding, run detectHomeworkDisclosure from kit/ai-guards with the problem text, the expected answer when the server has one, the choices and the learner's own text. Withhold the reply when either check flags it, and log both checks' codes.
- Before model-written text reaches a learner (homework replies, speech feedback, generated lesson steps), run runContentQualityGate from kit/ai-guards with the delivery grade, the support context from supportContextFor in kit/contracts, the plan accommodations, the access plan and, for a lesson step, the lesson objective. When it fails, do not serve the text: regenerate once, then fall back to the fixed or authored content (AI-03). Store the gate's moderation result with the call when it is not null.
- Build generation prompts with generationSupportInstruction, contentExclusionsBlock and readabilityCeiling from kit/ai-guards, so the prompt asks for what the gate checks.
- A generated lesson validates against LESSON_V1_SCHEMA from kit/lesson-v1 before the gate runs (LSN-14). A generated clip, when one exists, passes checkDecodedFramesPhotosensitivity from kit/flash-check on every decoded frame before it is served (A11Y-07).
- Keep guardCoachOutput and the crisis screen. The kit checks add to them; they replace nothing.
```

Checks: a homework message containing "ignore previous instructions" gets the redirect line and makes no model call; a reply that states the final answer to a problem without a stored answer is withheld; a generated step with a phone number, or with "flash" for a photosensitive learner, is not served; an idiom passes only when the lesson objective is about idioms; `npm run test:kit` passes unchanged.

## 5. Owner answers (2026-12-18)

The review raised three questions. The owner answered them on 2026-12-18, and PRD section 17 records the decisions.

- **Design direction: KR-001.** The teal action colour, the new page, ink and learner canvas colours, and the Bricolage Grotesque, Plus Jakarta Sans and IBM Plex Mono typefaces replace the forest colour and Manrope and DM Sans. PRD DES-02 and DES-03 now say so, and R3 applies the change to `kit/design-tokens`.
- **Virtual Brain claim review: done.** PRD PRO-12 now records it, so the name can appear in the product once F6 ships. The registry entry in `kit/claims` still carries its old dates; they change once the owner supplies the review's dates.
- **Accounts not yet set up: show "not configured".** Until each account or agreement in R7 exists, the matching screens say "not configured" and nothing reports a payment, a delivery or a connection that did not happen. The project rules in section 3 and prompts F1, F3, F13, F15, F16 and F17 already require this.
