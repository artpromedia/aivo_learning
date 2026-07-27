# Release decision — AIVO production readiness

- **Decision: `NO-GO`**
- Audited SHA: `57a8e6a7703c8bc7573d17314d8bef5d402339ea`
- Branch: `claude/prompt-implementation-0yh86y`
- Date: 2026-07-27
- Companion documents: [`deep-sweep-gap-ledger.md`](./deep-sweep-gap-ledger.md) ·
  [`deep-sweep-gap-ledger.json`](./deep-sweep-gap-ledger.json) ·
  [ADR 0012](../adr/0012-brain-clone-canonical-ownership.md)

## The decision in one paragraph

Seven P0 defects were reproduced against the audited SHA. Six are fixed in this
branch with regression tests that fail against the pre-fix code; the seventh
(item-bank coverage) is **mitigated but not resolved** — it now fails closed
instead of silently mis-measuring children, which is honest but not working.
Eight findings remain open, seven of them P1. Independently of the code, **no
claim in this branch has been verified against a deployed environment**: this
workspace has no cluster access, no staging credentials, and no deployed build to
probe. The prompt's own rule applies — a missing prerequisite is a red gate, not
a green one — so the decision is `NO-GO` on two separate grounds, either of which
is sufficient.

## Grounds for NO-GO

### 1. Production placement is impossible for grades 7–12

`packages/item-bank/data/assessment-bank-v1.json` holds **12 items** covering 12
of 78 K–12 subject × grade cells. Grades 7–12 hold **zero**. Before this branch,
item selection never filtered by grade at all, so a 9th grader's "adaptive
placement" was the same kindergarten counting item every other learner saw,
scored as though it measured them.

This branch adds a bank-readiness validator that refuses such a cell with an
explicit `503 bank_insufficient`. That removes the falsehood; it does not create
the capability. Until a defensible K–12 multidomain bank exists — authored with
human content review, answer-key validation, and reproducible calibration
evidence — the onboarding chain cannot serve secondary learners at all. This is
curriculum and psychometric work, not a code change.

Evidence: `services/assessment-svc/test/baseline-bank-readiness.test.ts` measures
the shipped bank and asserts grades 7–12 are refused, so this ground stays
evidence-backed rather than asserted.

### 2. Nothing here has been proven against a deployment

Every "fixed" status in the gap ledger rests on local typechecks and tests. That
is genuine evidence about code behaviour and nothing more. Specifically **not**
performed:

- no deploy to staging or production, and no probe of a running pod;
- no verification that the corrected ConfigMap actually renders into a pod's
  environment (the defect it fixes was invisible precisely because source was
  correct and only the rendered environment was wrong — so this fix is the one
  most in need of deployed confirmation);
- no authenticated persona journeys, no cross-tenant tests against a real
  deployment, no pod/worker restart durability runs;
- no migration upgrade/rollback/upgrade cycle against a real database;
- no accessibility, localization/RTL, or failure-injection passes.

The staging certification lane itself was one of the P0 findings: a run with no
credentials skipped its only authenticated journey, exited 0, and certified the
release. That hole is closed in this branch, but the lane still proves only
read-only surfaces (`AIVO-P1-13`), so even a green run would not establish
readiness.

## What is fixed, and how it was verified

| ID | Defect | Verification |
| --- | --- | --- |
| `AIVO-P0-01` | Enterprise flags never reached web pods; adaptive baseline and the district console were dark in production | New CI gate reports all three missing flags against the pre-fix ConfigMap and passes against the fixed one |
| `AIVO-P0-02` | Legacy client-scored quiz routable in production | 9 tests; route 404s in production/staging, still renders in dev |
| `AIVO-P0-03` | Client could seed its own ability estimate via `priorTheta` | Field removed from the schema; placement asserted byte-identical across all 12 access-preference combinations |
| `AIVO-P0-04` | Approval fabricated an approved clone; readiness inferred all evidence from row existence | 6 DB-backed tests; 5 fail against the pre-fix files |
| `AIVO-P0-05` | Mobile advanced onboarding past a failed finalize | 4 tests on the repo's supported RN stack; 3 fail against the pre-fix body |
| `AIVO-P0-07` | A skipped staging journey certified the release | Gate verified against five fixtures; only all-passed exits 0 |
| `AIVO-P2-15` | Dead CronJob would have served unreviewed LLM items to children | Manifest deleted; table marked retired |

Test totals on this branch: `apps/web` 160 files / 1258 tests pass;
`assessment-svc` 272 tests, 213 pass, 0 fail (59 skipped are the pre-existing
DB-gated suites); `apps/mobile` 7 component suites / 28 tests pass. `tsc --noEmit`
is clean for `apps/web`, `apps/mobile` and `assessment-svc`.

Every fix above was checked in both directions: each new test was run against the
original code and confirmed to fail, so the suites pin the behaviour rather than
merely passing.

## What remains open

Seven P1 findings and one P2, detailed in the gap ledger. The load-bearing ones:

- **`AIVO-P1-08`** — baseline start loads no care-team, IEP, or evidence-ledger
  context. The ledger that reads exactly these sources exists but is only
  reachable from a separate endpoint that runs *after* a baseline. A learner with
  an IEP read-aloud accommodation is served the same run as anyone else.
- **`AIVO-P1-09`** — finalization commits the baseline and profile revision but
  enqueues no outbox event, so the chain to a built clone is not durable.
- **`AIVO-P1-10`/`AIVO-P1-11`** — `brain-svc` gates on a retired prerequisite and
  serves latest-not-approved; no tutor, lesson, homework or path record persists
  the revision it used. There is no queryable provenance linking instruction to
  the revision that justified it.
- **`AIVO-P1-12`** — the review UI cannot initiate a missing build. Because
  approval now correctly refuses to fabricate a clone, a learner whose build
  never ran sees an honest refusal with no in-product recovery path. Strictly
  better than silent fabrication, still not recoverable.
- **`AIVO-P1-14`** — lesson-shell speak steps simulate recording: the mic lights
  up, a `setTimeout` elapses, and `{ saidAloud: true }` is submitted as the
  child's spoken answer. **This must not be "fixed" by enabling the flag** —
  real capture without the (nonexistent) guardian-consent flow would record a
  child's voice with no consent basis. The fix is the consent flow.

Two architectural decisions are recorded but **not implemented**: ADR 0012
designates `brain-svc` the canonical Brain Clone owner and lays out a
seven-step migration. Only step 1 (registry reachability) is done. Until the rest
lands, two Brain Clone stores coexist and `family-svc` still performs a
best-effort cross-store approval upsert on the web's behalf.

## Exact steps to clear this gate

1. **Author a defensible item bank.** Cover the supported grade bands, domains,
   difficulty bins, languages and response modalities, with content-review
   provenance and answer-key validation. Then update the coverage assertion in
   `services/assessment-svc/test/baseline-bank-readiness.test.ts` with the new
   measured numbers.
2. **Provision isolated staging test tenants and credentials** for parent,
   learner, caregiver, teacher, therapist, school admin, district admin and
   platform admin, and set `E2E_STAGING_PARENT_EMAIL`/`_PASSWORD` (plus the
   per-persona equivalents as journeys are added). With
   `E2E_REQUIRE_STAGING_CREDS=1` already wired, an unprovisioned credential now
   fails the lane instead of silently skipping.
3. **Deploy this candidate to staging by immutable digest** and confirm from a
   running pod that `AIVO_FEATURE_ADAPTIVE_BASELINE_V2` and
   `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE` are present in the environment:
   `kubectl -n aivo-staging exec deploy/web-learner -- printenv | grep AIVO_FEATURE_`.
   This is the direct confirmation the local fix cannot supply.
4. **Add the write-path staging journeys** (`AIVO-P1-13`): baseline adaptation,
   clone build/review/approval, first lesson, reload-and-reassert persistence, one
   IEP mutation, one invite, one billing/entitlement assertion, and negative
   cross-tenant cases. Raise `MIN_JOURNEYS` accordingly.
5. **Close the remaining P1s**, in the dependency order in the gap ledger.
6. **Run the durability and safety passes**: pod/worker restart, migration
   upgrade/rollback/upgrade, cross-tenant, accessibility, localization/RTL, and
   failure injection.

## Standing instruction

Do not convert missing evidence into a pass. If any step above cannot be
completed, the honest outcome is that the gate stays red and this document keeps
saying `NO-GO`. The gates added in this branch are deliberately un-relaxable
without an obvious, reviewable diff — that is their purpose.
