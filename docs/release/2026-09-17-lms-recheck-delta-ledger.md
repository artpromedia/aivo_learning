# Delta ledger — production release recheck 2026-09-17 (R01–R19)

**Audit:** “AIVO Production Release Recheck and LMS Claude Prompts, 2026-09-17” (NO-GO at baseline).
**Baseline:** `518aad97` · **Work branch:** `claude/sleepy-mccarthy-u0c5pi` (25 commits, `c2f33502..95d5f515`).
**States** (per CC-00): `implemented` · `verified` (implemented + executed evidence in this environment) ·
`defective` · `environment-blocked` (needs live-provider/device/operator evidence this environment cannot
produce) · `excluded` (deliberately out of this release’s scope, enforcement noted).

Method: every state below is tied to files on this branch and to test suites that were actually executed
here (vitest / node:test against a real local Postgres with migrations applied). Nothing is closed from a
commit message or a test count alone; the Evidence column names the executed suite. Limits: no live LMS
tenant, no store/device lab, no staging operator access — findings needing those are `environment-blocked`,
not closed.

## R01–R19

| # | Finding (short) | State | Where (files on this branch) | Executed evidence |
|---|---|---|---|---|
| R01 | Platform admin cannot register/publish LMS providers | **verified** | `packages/db/drizzle/0272_provider_registry.sql` + schema; `services/integration-svc/src/routes/provider-registry.ts` (create/edit/test/publish/pause/retire, optimistic `version`, immutable published versions, test receipts, builtin backfill without changing connection identity, `adapter_not_installed` 422); console `apps/platform-admin/src/app/platform/integrations/providers/*` | `provider-registry.test.ts` (4 tests) — lifecycle, version conflict, publish impact preview, checks |
| R02 | Fresh district cannot complete the visible connection journey | **verified** | `apps/web/src/server/services/integrations/service.ts` (catalog-first `getIntegrations`, zero seeded rows required; `connectIntegration` creates the mirror row idempotently); `remote.ts` | `integrations-fresh-district.test.ts` (5), `security.test.ts` no-bleed assertions |
| R03 | Instructional consent / token refresh incomplete | **verified** | `services/integration-svc` instructional runner: shared credential refresh (single refresh path for jobs) | integration-svc suite (refresh-path tests in `00398536`) |
| R04 | Object relationships / teacher authority not enforced | **verified** | classroom-sync routes, review service and worker require class-relationship authority (`68032b60`); `teacher-class-sync.ts` overview re-checks teacher↔class and 404s without leaking | route auth tests incl. `teacher-class-sync-overview.test.ts` (4: authorized, unrelated-teacher 404, cross-tenant, internal-token) |
| R05 | Credentialed LMS requests lack destination controls | **verified** | safe LMS HTTP wrapper (origin allow-listing, no admin-defined unrestricted proxy) in integration-svc; registry `origins_valid` check enforces bare-https origins at publish | integration-svc suite; `provider-registry.test.ts` origin check |
| R06 | Notification dedup can lose sync work | **verified** | durable inbox for Google push notifications (`e9ef1106`) — work is persisted before ack, replay-safe | integration-svc inbox tests |
| R07 | Lesson path records external focus without consuming it | **verified** | `services/learning-svc/src/services/instructional-target.ts` (`canonicalTargetForPlanner` → `{target, source}`), `routes/lesson-shell.ts`, `routes/sessions.ts` (persisted pin returned verbatim), tutor-svc `chat.ts` re-applies the overlay every turn; machine alignment states replace the autoApprove/PENDING gate (`external_content_alignments.machine_state`, migration `0270`) | `why-lesson-descriptor.test.ts`; `alignment-machine-states.test.ts` (7) — state transitions, legacy backfill mapping, EXCLUDED preserved on re-pull |
| R08 | “Practice with AIVO” reaches an empty-problem path | **verified** | homework-svc validated-subject tutor routing; empty-problem path killed (`39d2e49b`) | homework-svc suite |
| R09 | Source withdrawal not checked uniformly | **verified** | one eligibility policy across detail/attachment/preview/session/generation; withdrawn/tombstoned source → `410`/`422 source_unavailable` (never a silent 404), machine-state aware | homework eligibility tests re-pinned to the 422 contract; `ClassworkItemClient.test.tsx` (4) |
| R10 | Fleet monitoring can misstate LMS health | **verified** | `services/admin-svc/src/routes/platform.ts` — exact enum maps (authorized/pending ≠ connected, unknown never guessed), true counts, last **successful** sync, DB outage → typed 503 `fleet_unavailable`, never empty-healthy; console renders the outage view | `platform-integrations-fleet.test.ts` (2, unique per-run connector ids) |
| R11 | Teachers need implementation IDs to correct alignment | **verified** | corrections ride the class-sync overview (`OptionalMatchCorrection` → `reviewItemAlignment(action:"edit")` by alignment id); one canonical provider-id alias map `canonical-provider.ts`; mobile handoff carries `?classId=` into the same surface | web class-sync component tests; mobile wiring test |
| R12 | Homework session actions omit learner authorization | **verified** | `requireLearnerAccess` on step/focus-check/complete (`c2f33502`) | homework-svc auth tests (foreign-session denial) |
| R13 | Therapy-note listing bypasses caseload authorization | **verified** | central viewer/learner/session policy on list/detail/history; bounded therapist caseload reads (`c2f33502`, `db15277c`) | family-svc note-auth tests |
| R14 | Legacy erasure omits canonical export cleanup | **verified** | legacy finalization purges retained subject exports (`cb02d0a3`); platform-admin privacy console claims “hard deleted” only when status=fulfilled **and** export-cleanup evidence confirms (`5b84b7e4`) | data-governance-svc erasure tests |
| R15 | Payment inbox recovery incomplete across rails | **verified** | per-rail replay dispatch + persisted reconciliation cursor (`0d3f1984`); `services/billing-svc/src/routes/ops-recovery.ts` (capability-honest rail stats, `never_ran/mid_sweep/tail_reached`, read failure → 503) + platform-admin recovery screen | `ops-recovery.test.ts` (3) |
| R16 | Mobile certification not complete and passing | **environment-blocked** | — (needs device lab / store artifacts) | What CAN run here does: mobile `tsc` clean, node suite 1086/1086, jest component suite (fixed at baseline `518aad97`), `audit:copy` + `audit:design` clean |
| R17 | Staging auth waiver; launch ledger unbound | **environment-blocked** | — (operator evidence: waiver removal + ledger binding in the promotion gate; maps to CC-13) | none producible here; must not be closed from source alone |
| R18 | Model/device capabilities not certified for the release | **environment-blocked** | — (live inference-provider / device evidence; maps to CC-11/12) | none producible here |
| R19 | Remaining task / therapist / IEP / copy gaps | **verified** | durable `role_task_requests` producers + feed (`db15277c`), IEP evidence resolution + preview (`b7e6cd91`), caregiver respond flow on mobile (`95d5f515`: `createObservation` → `completeTaskRequest`, coverage honesty) | role-task/family suites; mobile suite incl. `teacher-weekly-caregiver-tasks.test.ts` |

## Design-slice coverage (D01–D07 → commits)

| Slice | Web/platform | Mobile | Commits |
|---|---|---|---|
| D01 provider administration | provider catalog + editor console, fleet truth view | n/a (platform-only) | `de674236`, `30f7ccba`, `6c8c171b` |
| D02 district first connect | catalog-first integrations page, outage = last-known mirror, canonical ids | n/a | `bbc4f971` |
| D03 syllabus → automatic sync → preview | class-sync overview, syllabus-link flow (published/upload/LMS), durable parse status, corrections, effective-lesson preview (same resolver as delivery) | `TeacherWeekly` focus card + working `?classId=` web handoff with refresh-on-return | `16dd7393`, `06029ba3`, `73aea949`, `a0859d10`, `95d5f515` |
| D04 learner classwork practice | source-unavailable / preparation / receipt states, 410/422 launch machine | learner `ClassworkItem` consumes the SAME shared client and eligibility contract (type-checked); dedicated native practice-state components not re-drawn — the shared contract is the behavior | `cf3b64b4` |
| D05 teacher/therapist/caregiver/IEP workflows | task producers, IEP evidence preview, reviewed copy | `CaregiverTasks` respond flow; `TherapistNotes` already session-keyed (GL-F06); `CareTeam` already localized inline states — both satisfy the handoff rows unchanged | `db15277c`, `b7e6cd91`, `95d5f515` |
| D06 truthful ops screens | billing recovery, privacy requests + completion timeline, fleet outage view | n/a | `c833ede9`, `5b84b7e4`, `6c8c171b` |
| D07 direct upload / weekly learning | learning contexts, weekly plans (durable states, conflict by explicit pick, LEARNER > CLASSROOM), resolver consumption, teacher weekly page | `TeacherWeekly` quick add + plan list with the same durable states | `652cb08e`, `1c45ca12`, `eeeb992a`, `95d5f515` |

## Deferred / not in this branch (recorded, not hidden)

- **CC-11 / CC-12 / CC-13 (release-gating backends) and the D06 `ReleaseScopeMatrix`:** no evidence
  store exists in the repo to bind launch-ledger artifacts to; building one is a distinct slice needing
  the team’s promotion-gate decision (see `e99b6adb`, which deliberately left the gate-listing decision
  to the team). R16/R17/R18 stay open as `environment-blocked` above.
- **CC-00 release profile:** defining the single release profile (LMS vendors, inference providers,
  Focus/AivoOS, commerce, roles) is a product decision this session did not take; the mobile release
  scope that DOES exist (`packages/mobile-store-contract`, `releaseScope.ts`) is enforced in both
  navigability sets, per the audit’s requirement that exclusions are enforced, not hidden.
- **D03 upload parsing** composes the existing curriculum parse pipeline: AI-drafted syllabi remain
  human-published per the curriculum truth rules. That is distinct from — and unaffected by — the
  removal of per-item alignment approvals (R07): item alignment is automatic; curriculum *versions*
  still have a publisher.
- **Weekly-plan file upload on the phone** ships as typed goals (quick add); attaching a file rides the
  web surface via the working handoff. The backend accepts both (`documentId` upload path is live on web).

## Environment notes for re-verification

Suites executed against local Postgres 16 (`DATABASE_URL=postgres://postgres@localhost:5433/aivo_test`)
with migrations `0270`–`0272` applied; web/platform-admin/mobile typechecks clean at `95d5f515`. Web
vitest, service node:test and mobile node suites all pass at that head. Live-provider, device and staging
evidence remain outstanding exactly where marked `environment-blocked`.

---

## Correction — 2026-09-17 final pack recheck (appended; history above unchanged)

The final production prompt pack (HOLD at `08c8d5d3`) adversarially re-checked this ledger and found
several `verified` rows **broader than their evidence**: the state was earned by the named suites for
the named paths, but the row's phrasing implied the whole finding was closed while reachable sibling
paths still failed. Per CC-00 the original rows above are preserved as written; this section narrows
them. Dispositions marked *(fixed on `claude/modest-ritchie-cr6mu4`)* are closed at source with
executed evidence in `docs/release/2026-09-17-final-pack-closure-ledger.md` — which also keeps
`source-fixed` / `integration-proven` / `candidate-qualified` distinct. Nothing here is
candidate-qualified.

| Row above | What `verified` actually covered | What it did NOT cover (final-pack finding) | Disposition |
|---|---|---|---|
| R01 | Registry CRUD, versioning, console | Runtime consumers still on fixed definitions; publish not bound to a passing receipt for the current digest (**B01**) | open |
| R02 | Catalog-first page, idempotent mirror row | Credential/token collection, Schoology OAuth branch, `authorized` projection, first-connect uniqueness (**B02**) | open |
| R03 | Instructional runner invokes refresh | Consent scope derivation, serialized/version-checked broker shared with roster/probe paths (**B03**) | open |
| R04 | Item-detail/review/bulk class authority | The sibling `items/:itemId/learners` roster read; unbound scheduled producers + permanent legacy fallback (**B04**) | *(fixed on `claude/modest-ritchie-cr6mu4`)* |
| R05 | Off-origin pagination/redirect guards | First-request destination policy; roster clients outside the guard (**B03**) | open |
| R07 | Planner prioritizes same-version alignment | Complete objective resolution (mixed tuples), consumed-flag truth, all entry points, receipts (**B05/B08**) | source-fixed for the resolver/fold/progression *(this branch)*; entry-point consumers still open |
| R08 | Subject routing | Empty extracted/adapted arrays persisted as ready companion homework (**B09**) | *(fixed on `claude/modest-ritchie-cr6mu4`)* |
| R09 | Detail/companion eligibility checks | Queue/tutor consumption trusting stale ACTIVE rows and future `availableAt` (**B05**) | *(fixed at the planner + internal-focus read on this branch)* |
| R10 | Enum mapping, counts, outage view | Rollup masking never-synced/stale peers behind one fresh peer; partial/unrelated jobs as freshness (**B16**) | *(fixed on `claude/modest-ritchie-cr6mu4`)* |
| R11 | Correction selectors, canonical ids, handoffs | Upload→plan convergence, context preservation, stale previews (**B06/B10**) | parser bridge + preview binding fixed *(this branch)*; D01-editor and native-intake edges open |
| R14 | Existing-object purge + honest console claim | A paused exporter recreating bytes after completion (**B14**, P0) | *(fixed on `claude/modest-ritchie-cr6mu4`: durable fence + atomic fenced publish)* |
| R15 | Wired hooks, partial status, durable cursor | Rejected `markApplied` still counted replayed; `ok:true` over unknown cursor (**B15**) | *(fixed on `claude/modest-ritchie-cr6mu4`)* |
| R19 | Producers, feed, respond flow, evidence preview | Reads/completion without CURRENT grants; completion without linked work; unregistered destinations; evidence Retry defect (**B12/B13**) | B12 + the Retry defect *(fixed on this branch)*; B13's remaining evidence kinds/copy open |

Also corrected by the final pack and fixed on this branch: **B11** (P0 — revoked canonical grants
resurrected by legacy links; R13's row above was about note filtering and made no claim over the
policy bridge, so no row is narrowed, but the finding is recorded here) and **B19** (frontend deploys
bypassed the migration gate; discovered from the staging run, not claimed above). **B07** (weekly
extraction/timezone/races) narrows the D07 row in the design table: the durable states existed, but
extraction accepted headings as objectives and transitions were not atomic — fixed on this branch.
