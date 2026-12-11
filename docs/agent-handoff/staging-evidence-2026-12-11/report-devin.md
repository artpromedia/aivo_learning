# Collaborator report: Devin (DV-1, DV-2, DV-3, DV-4)

## Commit range

- **Base SHA started from:** `5871f34486359ebb1d6e66d73b3f8b778e08a765`
- **DV-1:** `98a5be593b1d97a3c23303abdd4fb7c1ab3ddc57` `fix(fixtures): lesson.servable counts only lessons the next start can claim`
- **DV-2:** `fd565e184` `fix(web): hide focus surfaces when the tenant's focus rollout is off`
- **DV-3:** `73bf12e42` `feat(ops): read back the effective production focus configuration, read-only`
- **DV-4:** `6de7e6ff59e776be0f92ba56a45b0bc19103809b` `feat(release): accept an approval-backed focus scope decision in ledger and certificate`
- **Final SHA:** the commit that adds this report (`docs(handoff): add collaborator report for dv-1 to dv-4`).

DV-2 to DV-4 were rebased onto Antigravity's `4c7cb12ba` with `git pull --rebase`. There were no conflicts.

## Work items

### DV-1 · `lesson.servable` counts only lessons the journey can claim

- **Status:** closed in lane. It **needs lead patch L-DV1 (below) in `lesson-shell.ts` to read non-zero on staging.**
- **What changed:**
  - `services/learning-svc/src/services/lesson-reserve.ts`: new read-only `countClaimableShellReserve(db, ctx)`. It builds the match with `shellReserveMatch(ctx)` and counts `readyRows` (the claim predicate) that pass `validateShellReserveItem`. It also returns the whole store's depth from `readyStoreRows`. Claim and fill code are unchanged.
  - `services/learning-svc/src/routes/test-helpers.ts`: `/api/__test__/lesson-reserve-depth` keeps `fixtureGuard` and returns `{ claimable, readyTotal, readyLessons: claimable, objectiveId, probe }`. `claimable` comes from an in-process lesson-shell prepare depth probe (`reserveShare: "depth"`, filler identity). That probe plans the learner's current cell the way a start does. A prepare that refuses the probe, or answers anything other than `reserve_depth`, reads **0 claimable**. It never falls back to the broad count.
  - `scripts/ops/staging-fixture-controller-core.mts`, `staging-fixture-controller.mts`: `lesson.servable` compares `LESSON_SERVABLE_FLOOR` (still 2) against `claimable`. It reports `readyTotal` beside it and keeps the ordinary prepare/fill path. It never writes rows. A route answering only legacy `readyLessons` fails closed. The last refusal code (for example `lesson_gate_failed objective_drift`) is carried into diagnostics.
  - `scripts/__tests__/staging-fixture-controller.test.mjs`: current-objective, next-objective, stale-prompt-version, transport and refusal-code cases.
  - `scripts/ops/staging-fixture-controller.md`, `e2e/fixtures/schema.ts`, `e2e/fixtures/required-state.yaml`: describe claimability rather than store depth. `journey-fixture.schema.json` has no count wording, so it is unchanged.
- **Proof:** `test-helpers.test.ts` passes 14/14 with DV-1 and 12/14 on base. The two failures on base are the depth tests: next-objective-only rows are not servable, and a prepare that cannot answer reads 0. The controller test passes 300/300 with DV-1 and 275/300 on base.

### DV-2 · Focus off on web

- **Status:** closed.
- **What changed:**
  - `apps/web/src/app/parent/layout.tsx` and `apps/web/src/app/parent/focus/focus-rollout-ui.ts`: resolve the tenant's Focus rollout once per parent request (kill > tenant override > default, `resolveFocusTenantRollout`) and wrap every parent page in `FocusRolloutProvider`.
  - `apps/web/src/components/shell/nav-config.tsx`: `webDestinationVisible` hides only `/parent/focus`, and only when `focusSessions` is off.
  - **Outside the listed lane (announced to the user before the change):** `ParentShell.tsx`, `ResponsiveNavigation.tsx`, `navPrimitives.tsx`, `DesktopSidebar.tsx`, `TabletRail.tsx`, `MobileBottomNav.tsx` and `MoreMenu.tsx` each got a one-line `visible` filter. These shell components read the registry directly, so the filter could not live in `nav-config.tsx` alone. `packages/nav-registry` and mobile are untouched.
  - `apps/web/src/app/parent/focus/page.tsx` and `components/parent/focus/FocusPausedView.tsx`: the route stays routable. When Focus is off it shows "Focus is paused" and keeps the `?learner=` deep link for an authorized learner. It keeps release controls for active and recovery-required sessions and the session history. Pairing, policy, entitlement and purchase are not shown.
  - `apps/web/src/components/parent/FocusAddonCard.tsx`: when Focus is off there is no price and no purchase action. A learner who holds Focus sees a paused note and the Focus Center link. When Focus is on, purchase also needs the v2 protocol and a configured Focus price.
  - `apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json`: `parent.focus.paused.{title,body,addonNote}`. The i18n audit reports 0 findings. Its regenerated `docs/i18n/platform-i18n-matrix.json` was reverted and not committed.
- **Proof:** the four new test files (`focus-nav-rollout`, `focus-addon-card`, `focus-page-rollout`, `FocusPausedView`) give 14/14 with DV-2. On base they give 7 failed and 5 passed (12), with all 4 files failing; `FocusPausedView` and `focus-rollout-ui` do not exist there. Every Focus-off case fails on base and every Focus-on case passes.

### DV-3 · Read-only production Focus read-back

- **Status:** closed. It was never run against a real cluster or database.
- **What changed:** `scripts/ops/focus-production-readback.mjs` and `scripts/ops/__tests__/focus-production-readback.test.mjs`.
  - Usage: `node scripts/ops/focus-production-readback.mjs --context <kube-context> [--namespace aivo-prod] --database-url-env <ENV_NAME> [--json]`.
  - It allowlists `kubectl get deployment|configmap` only (never `secret`). It resolves `env`/`envFrom` precedence for `AIVO_FEATURE_FOCUS_SESSIONS` and `AIVO_KILL_FOCUS` on web and billing.
  - It reads `district_settings.feature_overrides->'focusSessions'` in `BEGIN TRANSACTION READ ONLY … ROLLBACK` with `default_transaction_read_only=on`.
  - The database URL is taken only from a named environment variable, never from argv, and is scrubbed from every output.
  - Output is flag values, effective on/off, source, and tenant ids and tenant types only, never tenant names.
- **Proof:** 7/7 against fixture `kubectl`/`psql` binaries. Base: the module does not exist (1/1 fail, `ERR_MODULE_NOT_FOUND`).

### DV-4 · Inert, approval-backed Focus scope decision

- **Status:** closed. The decision record itself (`docs/release/focus-scope-decision.json`) was **not** created. A test asserts that the repository tracks no such file.
- **What changed:**
  - `scripts/release/production-certificate-core.mjs`: `focusScopeDecisionProblems` defines the complete record: `aivo.focus-scope-decision/v1`, `focus-out-of-scope`, product, legal and accessibility approvers, `approvalRef`, and an ISO `approvedAt` that is not in the future. `focus.candidate-certification` is NOT_APPLICABLE only when the ledger's `focus` block is bound to the candidate, is `inclusive:false` and carries a complete `scopeDecision`. The condition then records `focusScope` and a `scope-decision` reason naming the decision. The outcome is at most PARTIAL_SCOPED. Any other block keeps the observation required.
  - `scripts/release/produce-launch-ledger-block.mjs`: `--block focus` reads the record from the candidate commit (`git ls-tree`/`git show`) and ignores an uncommitted file. A complete record writes `inclusive:false` with `scopeDecision {path, sha256, approvers, approvalRef, approvedAt}`. An incomplete record, invalid JSON, or a record supplied together with `AIVO_FOCUS_EVIDENCE_JSON` fails and writes nothing. With no record, the existing path runs unchanged.
  - `docs/release/production-certificate-requirements.json`: a `scopeDecision` binding on `focus.candidate-certification`. `validateRequirements` rejects it on any other condition or path.
  - `docs/focus/rollout.md`: new §6. Two small pointers were also added to the existing kill-switch section: the read-back command (DV-3), and "the only path to `inclusive=false` is §6".
  - Tests: `scripts/release/__tests__/produce-launch-ledger-block.test.mjs` (+14) and `production-certificate.test.mjs` (+15).
- **Proof:** the ledger test passes 34/34 with DV-4 and 22/34 on base. The 12 base failures are the complete record, 9 incomplete variants, invalid JSON, and record plus evidence; base ignores the file. The certificate test passes 315/315 with DV-4 and 313/315 on base. The 2 base failures are "complete decision → NOT_APPLICABLE + named" and the requirements binding. The 13 fail-closed and no-record cases pass on base too, so the change keeps today's behaviour.

## Verification commands (baseline `5871f344` vs final)

| Command | Baseline | Final |
|---|---|---|
| `pnpm --filter @aivo/learning-svc test` | 2388 tests, 2385 pass, 3 fail (`ahead-of-time clips …`, `worker assembles and delivers signed mixed renditions …`, `tests/problem-session-ledger-service-auth.test.ts`; none touch reserve or fixtures) | running; counts land in a follow-up commit to this report |
| `node --test scripts/__tests__/staging-fixture-controller.test.mjs` | 297/297 | 300/300 |
| `pnpm --filter @aivo/web test -- focus` (runs the whole web suite) | 1292 files passed, 13 skipped; 13677 tests passed, 48 skipped | running; counts land in a follow-up commit (the four DV-2 files alone: 14/14) |
| `NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @aivo/web typecheck` | exit 0 | exit 0 |
| `pnpm release:certificate:test` | 428/428 | 443/443 |
| `node --test scripts/release/__tests__/produce-launch-ledger-block.test.mjs` | 20/20 | 34/34 |
| `pnpm audit:focus-truth` | PASS, 0 findings | PASS, 0 findings |
| `pnpm audit:release-scope` | PASS, 0 findings | PASS, 0 findings |
| `pnpm ci:flag-parity` | OK, 61 flags | OK, 61 flags |
| `pnpm ci:web-feature-flags` | exit 0 | exit 0 |
| `node --test scripts/ops/__tests__/focus-production-readback.test.mjs` | module missing | 7/7 |

## Requests for the lead

1. **L-DV1, apply in `services/learning-svc/src/routes/lesson-shell.ts` (your lane).** Without it, staging `lesson.servable` reads `claimable: 0`, `probe: invalid_reserve_fill_request` and fails closed. The patch accepts `reserveShare: "depth"` for the filler and answers it at the top of `reserveFillAnswer`, after planning and gating, by calling `countClaimableShellReserve`. It stores nothing and starts no session. The diff is against `5871f344` and touches only the prepare reserve-share parse, `reserveFillAnswer` and one import, so it should apply beside L-1. I verified it locally: `tests/lesson-reserve.integration.test.ts` passes 35/35 with the added test. I then reverted it, so it is not committed:

```diff
diff --git a/services/learning-svc/src/routes/lesson-shell.ts b/services/learning-svc/src/routes/lesson-shell.ts
index f730c795a..594603f2b 100644
--- a/services/learning-svc/src/routes/lesson-shell.ts
+++ b/services/learning-svc/src/routes/lesson-shell.ts
@@ -429,6 +429,7 @@ import {
   fillShellReserve,
   freshGenerationHealthy,
   hasReadyShellReserve,
+  countClaimableShellReserve,
   lessonFreshDeadlineMs,
   readyTutorsFor,
   recordFreshOutcome,
@@ -2335,14 +2336,14 @@ export function registerLessonShellRoutes(app: FastifyInstance, db: any) {
     // CC9: `reserveOn` (an ISO date after today) resolves the target as it
     // will stand that day, so the filler can prepare the next unit's lessons
     // before the class reaches it. The rows record the day and wait for it.
-    let reserveShare: "current" | "next" | null = null;
+    let reserveShare: "current" | "next" | "depth" | null = null;
     let reserveAssumeMastered: string[] = [];
     let reserveOn: string | null = null;
     if (reserveFillRequest) {
       const rawShare = (request.body as { reserveShare?: unknown }).reserveShare;
       const rawAssumed = (request.body as { reserveAssumeMastered?: unknown }).reserveAssumeMastered;
       const rawOn = (request.body as { reserveOn?: unknown }).reserveOn;
-      const shareOk = rawShare === undefined || rawShare === "current" || rawShare === "next";
+      const shareOk = rawShare === undefined || rawShare === "current" || rawShare === "next" || rawShare === "depth";
       const assumedOk =
         rawAssumed === undefined ||
         (Array.isArray(rawAssumed) &&
@@ -2360,7 +2361,7 @@ export function registerLessonShellRoutes(app: FastifyInstance, db: any) {
       if (!shareOk || !assumedOk || !onOk) {
         return reply.code(400).send({ error: "invalid_reserve_fill_request", code: "invalid_reserve_fill_request" });
       }
-      reserveShare = (rawShare as "current" | "next" | undefined) ?? null;
+      reserveShare = (rawShare as "current" | "next" | "depth" | undefined) ?? null;
       reserveAssumeMastered = [...new Set(((rawAssumed as string[] | undefined) ?? []).map((id) => id.trim()))];
       reserveOn = (rawOn as string | undefined) ?? null;
     }
@@ -3200,6 +3201,12 @@ export function registerLessonShellRoutes(app: FastifyInstance, db: any) {
       opts: { planned: boolean; certified: boolean },
     ) => {
       const objectiveId = ctx.cell.skillCode;
+      // Depth probe (fixture controller): count what this start's claim would accept; store nothing.
+      if (reserveShare === "depth") {
+        if (!opts.planned) return { status: "reserve_depth", claimable: 0, objectiveId: null };
+        const { claimable } = await countClaimableShellReserve(db, ctx);
+        return { status: "reserve_depth", claimable, objectiveId };
+      }
       // CC9: the class unit this cell was planned for (and the day a fill
       // ahead is due), so the filler can look ahead to the next unit.
       const share = { ...(reserveShare ? { share: reserveShare } : {}), curriculumPin: ctx.curriculumPin ?? null };
diff --git a/services/learning-svc/tests/lesson-reserve.integration.test.ts b/services/learning-svc/tests/lesson-reserve.integration.test.ts
index f9180b528..ec60f7fd9 100644
--- a/services/learning-svc/tests/lesson-reserve.integration.test.ts
+++ b/services/learning-svc/tests/lesson-reserve.integration.test.ts
@@ -504,6 +504,22 @@ test("[stub generation] the lookahead fields are honoured only for the internal
   assert.equal((await items(fam)).length, 5, "a refused request stores nothing");
 });
 
+test("[stub generation] a depth probe counts only what the next lesson start would claim, for the current objective, and stores nothing", { skip: SKIP }, async () => {
+  const fam = await seedLearner();
+  const r = await fill(fam);
+  assert.equal(r.filled, 5);
+  const { expectedInternalServiceToken } = await import("../src/lib/tenant.js");
+  const filler = { "x-internal-service": reserve.RESERVE_FILL_SERVICE_NAME, "x-service-token": expectedInternalServiceToken(), "x-tenant-id": fam.tenantId };
+  const depth = await h.app.inject({
+    method: "POST", url: "/api/learning/lesson-shell/prepare", headers: filler,
+    payload: { learnerId: fam.learnerId, tutorSlug: TUTOR, mode: "lesson", reserveFill: true, reserveShare: "depth" },
+  });
+  assert.equal(depth.statusCode, 200, depth.body.slice(0, 300));
+  assert.deepEqual(depth.json(), { status: "reserve_depth", claimable: reserve.RESERVE_CURRENT_OBJECTIVE_LESSONS, objectiveId: r.objectiveId });
+  assert.equal((await items(fam)).length, 5, "the probe stores nothing");
+  assert.equal(await sessionCount(h, fam.learnerId), 0, "the probe starts no session");
+});
+
 test("[stub generation] a stored lesson is served first, even with the model down: 200, serveState reserve, its own generation, an ordinary session, no model call", { skip: SKIP }, async () => {
   const fam = await seedLearner();
   await fill(fam);
```

2. Production Focus read-back (DV-3) and the scope decision (DV-4) need humans. An operator with production read access runs the read-back. Product, legal and accessibility owners decide whether to commit `focus-scope-decision.json`. Neither was done here.

## Predicted staging behaviour

- With L-DV1 and L-1, `lesson.servable` passes only when the learner's current lesson start can claim at least 2 rows. Next-objective rows no longer satisfy it, so the old converge-pass / journey-503 split disappears. The controller then waits on `claimable` through the ordinary fill.
- Without L-DV1, `lesson.servable` fails closed with `probe: invalid_reserve_fill_request`. That is honest but red.
- On a tenant with Focus off, parent navigation has no Focus entry, and `/parent/focus` shows "Focus is paused" with release and history only. The add-on card shows no price or purchase. Any staging journey that expects the Focus entry or purchase must run on a tenant with Focus on.
- The ledger and certificate behave exactly as before unless a decision record is committed.

## Unresolved gaps

- I did not run a staging, cluster or database read-back (forbidden by the brief).
- L-DV1 is not applied; it is the lead's lane.
- The DV-2 parent layout now calls `resolveFocusTenantRollout` on every parent page request (one `district_settings` read).
