# Handoff: Devin (lesson.servable fixture honesty, Focus off on web, scope-decision path)

You are a collaborator. Claude Code is the lead. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence: `docs/redteam-staging-journey-evidence-2026-12-11.md`, prompts P2 and P5.

- **Branch:** `integration/staging-evidence-2026-12-11` (see `SHARED-BRIEF.md` for the only git commands you may run).
- **Commit trailer:** `Lane: devin`
- **Order:** DV-1 first (the lead needs it with L-1 for the Focus journeys), then DV-2, DV-3, DV-4. Push after each.

## Your file lane

- DV-1: `services/learning-svc/src/routes/test-helpers.ts` and `src/routes/__tests__/test-helpers.test.ts`; `services/learning-svc/src/services/lesson-reserve.ts` (add a counting helper only; do not change claim or fill behaviour); `scripts/ops/staging-fixture-controller-core.mts`, `scripts/ops/staging-fixture-controller.mts`, `scripts/ops/staging-fixture-controller.md`, `scripts/__tests__/staging-fixture-controller.test.mjs`; `e2e/fixtures/schema.ts`, `e2e/fixtures/required-state.yaml`, `e2e/fixtures/journey-fixture.schema.json`
- DV-2: `apps/web/src/components/parent/FocusAddonCard.tsx`, `apps/web/src/app/parent/focus/**`, `apps/web/src/components/parent/focus/**`, `apps/web/src/components/shell/nav-config.tsx`, `packages/nav-registry/**` (only if the filter cannot live in the web shell), the `parent.focus` subtree of `apps/web/messages/*.json`, and tests beside each
- DV-3: a new read-only script `scripts/ops/focus-production-readback.mjs` and its test
- DV-4: `scripts/release/produce-launch-ledger-block.mjs`, `scripts/release/production-certificate-core.mjs`, `docs/release/production-certificate-requirements.json`, `scripts/release/__tests__/**`, a new section in `docs/focus/rollout.md`
- `docs/agent-handoff/staging-evidence-2026-12-11/report-devin.md`

Out of lane: `services/learning-svc/src/services/{objective-alignment-gate,served-lesson-gate,lesson-generation-topic,lesson-script-generator}.ts` and `src/routes/lesson-shell.ts` (lead, L-1); `scripts/ci/**` and `.github/**` (lead); `e2e/utils/**`, `e2e/tests/staging/**`, `apps/web/src/components/auth/**` (Antigravity); `infra/**` and `apps/mobile/**` (no changes in this round).

## DV-1 · `lesson.servable` must count only lessons the journey can claim (prompt P2)

**Evidence.** The converge reported `lesson.servable` verified, then the Focus journey got a 503 from lesson prepare because no reserve row matched.

**Diagnosis to confirm.**

- `POST /api/__test__/lesson-reserve-depth` (`services/learning-svc/src/routes/test-helpers.ts:361`) counts every ready row for the learner and tutor.
- A claim needs an exact match from `shellReserveMatch` (`services/learning-svc/src/services/lesson-reserve.ts:909`): objectiveId, grade target, profile revision, learner-context digest, prompt, model and safety versions, groundingKey.
- A fill stocks up to 3 rows for the current objective and 2 for the next; the next-objective fill runs even after the current one is refused twice.
- `LESSON_SERVABLE_FLOOR` is 2 (`scripts/ops/staging-fixture-controller-core.mts:1545`, checked around 5011-5034). Two next-objective rows can satisfy it while the current objective has none.

**Change.**

1. Make the depth read return the count of rows a shell claim would accept for the learner's current plan, using the same match the claim uses (reuse `shellReserveMatch`; do not restate it). Return both numbers, for example `{ claimable, readyTotal }`, and keep `readyLessons` as an alias of `claimable` if the controller or tests read it.
2. The controller's `lesson.servable` alias compares the floor against `claimable`. On failure its diagnostics name the last refusal code from the fill (for example `lesson_gate_failed objective_drift`).
3. Update `staging-fixture-controller.md` and the fixture schema files that describe the alias.
4. Tests: 2 next-objective rows and 0 current-objective rows report not servable; 2 current-objective matching rows report servable; a row with a stale prompt version does not count.

**Must still hold.** The route stays behind `fixtureGuard`. The floor stays 2. The alias stocks only through the existing fill request, which runs the served-lesson gate; it never writes reserve rows directly.

## DV-2 · Web must not advertise Focus when it is off (prompt P5, Task A)

**Context.** Production web runs with `AIVO_FEATURE_FOCUS_SESSIONS="false"` (`infra/k8s/web/base/feature-flags-configmap.yaml:78`); staging runs it on, and `scripts/ci/__tests__/staging-focus-flag-lockstep.test.mjs` keeps it that way. Mobile already excludes Focus; do not touch `apps/mobile`.

**Verify, then fix each.**

1. Parent navigation: the shared registry lists `/parent/focus` for parents (`packages/nav-registry/src/registry.ts:205`), consumed by `apps/web/src/components/shell/nav-config.tsx`. Hide the entry when the tenant's resolved rollout (`resolveFocusTenantRollout`, `apps/web/src/server/services/focus/rollout.ts:77`) has Focus off. Prefer a filter in the web shell over a registry change. Mobile's release-scope nav tests must stay green.
2. `FocusAddonCard.tsx`: with Focus off, show no price and no purchase action. Check what `canOfferWebPurchase` and `deriveFocusDisplayState` already cover before adding a second check.
3. `/parent/focus` (`apps/web/src/app/parent/focus/page.tsx`): it already resolves the rollout. With Focus off it must show a "Focus is paused" state that still lists any active session with its release control and history. Do not 404 it: notifications and Stripe return URLs point here.
4. Copy goes in the `parent.focus` subtree. It must not claim more than the code does (`pnpm audit:focus-truth`).

**Proof.** Tests for each surface with the rollout on and off; the off cases fail on the base where a leak exists. If a surface is already gated, say so with the line and add only a test that pins it.

## DV-3 · Read-only production read-back (prompt P5, Task B)

Write `scripts/ops/focus-production-readback.mjs`: given a kube context or a database URL supplied by the operator at run time, print the deployed value of `AIVO_FEATURE_FOCUS_SESSIONS` and `AIVO_KILL_FOCUS` for web and billing, and every tenant override that turns `focusSessions` on. Strictly read-only: no writes, no flag changes. Never print secrets. Add a test that runs it against fixture inputs. Do not run it against any real environment.

## DV-4 · Inert scope-decision path for the ledger and certificate (prompt P5, Task C)

**Context.** `focus.candidate-certification` in `docs/release/production-certificate-requirements.json` is `waivable: false`. `scripts/release/produce-launch-ledger-block.mjs:327` always writes `inclusive: true`. `scripts/ci/check-evidence-launch.mjs` and `production-certificate-core.mjs:874` already treat `inclusive: false` as not applicable for the ledger block, but the protected Focus observation is still required. Verify each of these before changing anything.

**Change.**

1. Add an explicit scope input to the ledger producer: a committed decision record (for example `docs/release/focus-scope-decision.json`) naming the approvers for product, legal and accessibility, an approval reference, and the date. `inclusive: false` is written only when that record exists and is complete.
2. Make the certificate's protected Focus observation apply only to a Focus-inclusive ledger, and record in the certificate output that Focus was out of scope and by which decision.
3. Tests: no record gives today's behaviour exactly; an incomplete record fails closed; a complete record makes the Focus condition not applicable and says so in the output.
4. Document the procedure in a new section of `docs/focus/rollout.md`.

**Do not** create the decision record itself. It needs the owner's approvals (O-3).

## Verification list (run on the base first, then on your head)

```bash
pnpm --filter @aivo/learning-svc test
```

```bash
node --test scripts/__tests__/staging-fixture-controller.test.mjs
```

```bash
pnpm --filter @aivo/web test -- focus
```

```bash
NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @aivo/web typecheck
```

```bash
pnpm release:certificate:test
```

```bash
node --test scripts/release/__tests__/produce-launch-ledger-block.test.mjs
```

```bash
pnpm audit:focus-truth
```

```bash
pnpm audit:release-scope
```

```bash
pnpm ci:flag-parity
```

```bash
pnpm ci:web-feature-flags
```
