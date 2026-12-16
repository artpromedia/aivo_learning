# #607 review round 3: prompts for Devin and Codex, 16 Dec 2026

From the lead. #607 is at `f54bd279`. Every required check passes. It cannot merge while 12 review threads are open; GitHub requires every thread resolved. Ten threads were opened by the automated reviewer between 08:07 and 08:56 UTC on 16 Dec. The lead checked each against the code: **eight are real defects in this pull request, and two belong to your answer on B6.7** (the decisions guide, `switch-on/owner-decisions-2026-12-16.md`).

| # | Defect | Threads | Lane |
| --- | --- | --- | --- |
| F1 | The reviewer's lesson quotes are logged for every learner request | 4942579362 | Devin |
| F2 | IEP goal and present-level saves accept a stale edit (the version token is stripped) | 4942579171, 4942704525 | Devin |
| F3 | Two IEP saves with the same version token both succeed and overwrite each other | 4942579228, 4942704457, 4943091474 | Devin |
| F4 | A school admin can match a roster entry to a learner in another school | 4942579286 | Codex |
| F5 | A school admin with two schools sees only the first school's match queue | 4942579416 | Codex |
| F6 | A paraprofessional can reach student detail pages after an in-app navigation | 4942579055 | Codex |
| F7 | Report PDFs are always English and left to right | 4942579470 | Codex |
| (held) | Regulation widgets hidden in every served session; the R2 refusal rule | 4937901938, 4937739252 | Your answer on B6.7 and the clinical question |

**Status, 16 Dec about 13:35 UTC: F1–F7 are fixed and checked locally.** Codex pushed nothing, so the lead took F4–F7 over at the owner's request ("codex is slow can you take over the codex work or reassign it to devin?").

| # | Commit | Checked by the lead |
| --- | --- | --- |
| F1 | `f0389ba6` (Devin) | No quote in `ServedLessonGateTelemetry` or in any log call; quotes travel only in `fixtureFailureDetails`, read only on the fixture-diagnostics path. learning-svc gate suites with Postgres: 80/80; tsc clean |
| F2 | `cafea377` (Devin) | `expectedVersion` declared in both PATCH schemas; the stale-token route test fails on the old schema. api-client regenerated; `api:check` clean |
| F3 | `9a38011a` (Devin) | Version row then section row locked `FOR UPDATE` in one transaction on all three routes (same lock order everywhere); the three concurrent-save tests fail on the old routes. iep-svc with Postgres: 726/726, none skipped |
| F4, F5 | `05321f6d` (lead) | A roster match must sit in one of the actor's schools; `actorSchoolIds` reads every school the actor holds. Today's sessions: the same actor still matches in its own schools. 13/13, 2 fail without F4; integration-svc 704 passed |
| F6 | `e2983ce8` (lead) | Client gate on the full normalized path; new server layout on `students/[learnerId]`. Today's sessions: a teacher opens everything as before; a paraprofessional opens the list only. 13 new tests; the six paraprofessional denials (client and soft navigation) fail on the old gate; web 15,437 passed |
| F7 | `d30d8beb` (lead) | The request's language (Accept-Language, which the BFF forwards), checked against the PDF fonts, else English; the locale is in the PDF cache key. reports-svc has no account locale in its request context and reading one needs a new identity lookup, so the account locale is not used; scheduled runs stay English. 6/6. The 4 `role-exports.db` failures are the same before the change (that path renders `pdf-document.ts`) |

| F3 follow-up | `6ca8b53f` (lead) | Two threads opened at 13:13 UTC on Devin's push (4946420610, 4946420685). The new DB suite was missing from the db-certification manifest (`check-manifest` failed locally with `manifest.unlisted-db-suite`; now registered, minCases 6). Support DELETE locked the row before the version, the reverse of F3's PATCH: a forced interleaving deadlocks on the old order (40P01, a 500) and waits on the new one. Objective and measurement-plan POSTs take the version lock first too. iep-svc 728/728 with Postgres |

Also run: `node scripts/run-all-audits.mjs` 67/67 (with helm and kustomize on the path), web tsc, lint and internal-navigation.

The lead answers and resolves each thread once the fix is pushed and checked. Hand each lane its prompt below as it is written.

---

## Prompt for Devin

```text
You are Devin, on artpromedia/aivo_learning, branch integration/platform-redteam-2026-12-13 (read at f54bd279). Pull request #607 cannot merge until the review findings below are fixed. The lead checked each against the code. Fix them in this order, one commit each.

Rules:
- Push to the integration branch only, and push once, when every item here is done and checked: each push reruns all of #607's checks. Fetch and merge before you push; never rebase or force-push.
- No pull request, no Actions run, nothing on staging or production, no switch value changed.
- Commit subjects: one scope, or scopes joined with "/", e.g. fix(iep-svc): ... or fix(learning-svc/lesson-shell): ... A comma in the scope fails the commit-message check on #607.
- Trailer: Lane: devin.
- No new route, permission or migration. If a fix needs one, stop and say so.
- Before each push, run the affected service's whole suite with its database (iep-svc needs AIVO_TEST_DATABASE_URL, or 275 tests skip and prove nothing), its typecheck, and `node scripts/run-all-audits.mjs`. If you change a route schema, run `pnpm --filter @aivo/api-client api:generate` after building the services, and commit the regenerated client. CI fails on drift.

F1. Lesson quotes in the logs (services/learning-svc/src/services/served-lesson-gate.ts).
verdictFailureDetails is computed for every request and put into the gate telemetry (buildTelemetry, about line 885). lesson-shell.ts logs that telemetry with the learner id on every refusal (event lesson_envelope_gate_failed, about line 6850), and the measured-gate path logs it too. So ordinary learner traffic writes up to three 200-character lesson quotes to the central logs. The approved B6.9 part 4 allows the reviewer's quoted reason only for a rejected fixture lesson, and only in the fixture diagnostics answer.
Fix:
- Keep the quotes out of ServedLessonGateTelemetry entirely.
- Return them in a separate field that only the includeFixtureDiagnostics path reads (lesson-gate-refusal.ts:150).
- No log line may carry a quote.
Tests:
- an ordinary request that the review refuses: the telemetry, and every object passed to the logger, has no quote;
- a fixture request with diagnostics on: the refusal body still has the quote;
- the existing 4 diagnostic tests still pass.

F2. The IEP version token is stripped before it is checked (services/iep-svc).
updateIepGoalSchema and updateIepPresentLevelSchema (src/routes/schemas.ts) set additionalProperties: false and do not declare expectedVersion. Fastify removes the field before the handler runs, so checkSectionExpectedVersion (src/lib/section-version.ts) sees no token and accepts a stale edit as an unversioned write. The support PATCH schema already declares it.
Fix:
- Declare expectedVersion in both schemas, with the same type as the support schema.
- Check every section PATCH route the D15 B3 commit (99bcdd99) touched for the same gap.
Tests: at route level, through the registered routes, a stale body token on a goal PATCH and on a present-level PATCH answers 409 STALE_VERSION and changes nothing.

F3. Two saves with the same token both win (goals.ts about line 228, version-sections.ts about line 183, version-supports.ts about line 290).
The version is read and compared before the transaction, and the UPDATE matches only the row id. Two saves carrying the same valid token both pass, and the second silently overwrites the first.
Fix: make the comparison atomic with the write, either way:
- a conditional UPDATE ... WHERE id = $1 AND updated_at = $expected that returns 409 STALE_VERSION when no row changes; or
- lock the row (and the version row, when the token is the draft content hash) with SELECT ... FOR UPDATE inside the transaction and compare there.
The 409 body stays as section-version.ts builds it.
Tests: a database test per route: two concurrent saves with the same token give one 200 and one 409, and the row holds the winner's content.

Report: each commit hash, each suite's count, and anything you could not run and why. Then go on with B6.5 (switch-on/proposal-fixture-register-route.md, approved as written): the create-only route POST /api/__test__/fixture-register in identity-svc, test mode only, with the tests the proposal lists. Before building it, read the register transaction to its end and list every row it writes. The lead builds the controller side.
```

---

## Prompt for Codex

```text
You are Codex, on artpromedia/aivo_learning, branch integration/platform-redteam-2026-12-13 (read at f54bd279). Pull request #607 cannot merge until the review findings below are fixed. The lead checked each against the code. One commit per item.

Rules:
- Push to the integration branch only, and push once, when every item here is done and checked: each push reruns all of #607's checks. Fetch and merge before you push; never rebase or force-push.
- No pull request, no Actions run, nothing on staging or production, no switch value changed.
- Commit subjects: one scope, or scopes joined with "/", e.g. fix(integration-svc): ... A comma in the scope fails the commit-message check on #607.
- Trailer: Lane: codex.
- No new route, permission or migration. If a fix needs one, stop and say so.
- F4, F5 and F6 change who can open or change something. Each needs a test of today's sessions: the people who could before still can, and only the case named here is refused.
- Before each push, run the affected package's whole suite and typecheck, and `node scripts/run-all-audits.mjs`. For web, run the whole web suite, including scripts/internal-navigation.test.ts.

F4. Cross-school roster matching (services/integration-svc/src/instructional/student-matching.ts, about line 255-290).
When allowedSchoolIds is set (a school admin), the queue item's school is checked, but the target learner is looked up by tenant only. A school-A admin can resolve their own queue item to a school-B learner in the same district, and the roster mapping is written.
Fix:
- When allowedSchoolIds is set, the target learner's schoolId must be in it.
- Otherwise answer the same error the queue item check gives (no hint that the learner exists), and write nothing.
- District and platform admins are unchanged.
Tests:
- school admin: own-school learner matched; other-school learner refused with nothing written; learner with no school refused;
- district admin: any school in the tenant still works.

F5. School admins with several schools (services/integration-svc/src/routes/connectors.ts, actorSchoolIds, about line 207).
identity-svc puts a school admin's assigned schools in the token as availableSchoolIds (identity-svc/src/routes/auth.ts, about line 887-923), with schoolId as the primary school. actorSchoolIds reads schoolIds and schoolId only, so an admin assigned to [A, B] sees only A's queue, and B's items are refused.
Fix: read availableSchoolIds first, then schoolIds, then fall back to schoolId. Deduplicate.
Tests: a token with schoolId A and availableSchoolIds [A, B] lists and resolves both schools' items, and nothing outside them; a legacy token with only schoolId still works.

F6. The paraprofessional gate after an in-app navigation (apps/web/src/app/teacher/TeacherRoleGate.tsx).
The client gate uses useSelectedLayoutSegment(), which is "students" for /teacher/students and for /teacher/students/[learnerId]/adaptive, /work and /corrections/... After the list is open, a soft navigation reuses TeacherLayout, so the layout's server pathname check (layout.tsx, isAllowedParaprofessionalTeacherPath) does not run again, and the gate admits the nested pages. The approved E7 scope is the read-only list only.
Fix both sides:
- the client gate checks the full, locale-normalized pathname and admits a paraprofessional only on /teacher/students exactly;
- add a server check that runs on every nested page under /teacher/students/[learnerId] (a layout there that refuses the paraprofessional role with the same RoleDenied screen), so admission never depends on a client component.
Tests:
- paraprofessional on the list: allowed;
- on each nested page, server-rendered and after a soft navigation from the list: denied;
- teacher: every page unchanged.

F7. Report PDF language (services/reports-svc).
renderReportHtml (src/runners/pdf.ts) reads branding.locale, but no caller of executeRun supplies it (routes/reports.ts lines 125, 202, 256; runners/queue.ts line 53). So every PDF is lang="en" dir="ltr", even for Arabic readers.
Fix:
- Carry a validated locale to the renderer, from the request's account locale (or the request's language, if the account has none).
- Only keys in REPORT_LOCALE_FONTS are accepted; anything else is English.
- Put the locale in the report cache identity, so an English PDF is never served to an Arabic request.
Tests: an Arabic request renders lang="ar" dir="rtl"; an unknown locale renders English; the same report in two locales gives two cache entries.
Separately: services/reports-svc/tests/role-exports.db.test.ts fails 4 of 7 locally (source_unavailable), also before this branch's pdf.ts change. Say whether F7 touches it.

Report: each commit hash, the suite counts, and anything you could not run and why.
```

---

## What the lead does

- Reviews each push against the item above and runs the suites again. Answers each thread with the commit and the test, then resolves it.
- Leaves the two B6.7 and clinical threads to your answer (decisions guide, section A2).
- Builds the B6.5 controller side on a branch from `main` (not in #607).
- Asks each lane to push once, so #607's checks run once per lane rather than once per fix.
