# Release decision — AIVO production readiness

- **Decision: `NO-GO`** (grounds materially narrowed by sweep 2 — see below)
- Audited SHA: `57a8e6a7703c8bc7573d17314d8bef5d402339ea`
- Branch: `claude/prompt-implementation-0yh86y`
- Date: 2026-07-27 (sweep 2)
- Companion documents: [`deep-sweep-gap-ledger.md`](./deep-sweep-gap-ledger.md) ·
  [`local-prodlike-verification.md`](./local-prodlike-verification.md) ·
  [ADR 0012](../adr/0012-brain-clone-canonical-ownership.md)

## The decision in one paragraph

All 17 ledger findings are now **fixed (15) or mitigated (2)**; none are open.
Sweep 2 implemented the two former NO-GO grounds as far as they can be
implemented from this workspace: a full K–12 item bank now exists (321 items,
every grade coverable) **pending human curriculum review**, and the platform
was verified end to end on a **local production-like stack** — real PostgreSQL,
the same app objects the containers boot, staging gates live — including the
complete durable chain finalize → transactional outbox → worker → clone-in-
review. What remains is not engineering: (1) a human must review and approve
the 309 AI-authored items before they may serve children — a platform safety
rule this branch enforces in code rather than bends; and (2) the deployed-
environment certification (staging deploy, write-path journeys, restart
durability) has still never run, because no cluster or staging credentials are
reachable from here. Both remainders are sign-off/provisioning steps with
exact commands below. Until they complete, the honest answer stays `NO-GO`.

## Ground 1 — item bank: capability BUILT, review PENDING

Then: grades 7–12 had zero items and selection ignored grade entirely.
Now (`afefbfa`):

- `assessment-bank-v2.json`: 321 items, six subjects, math+reading at every
  grade K–12, misconception-targeted distractors with reviewer rationales,
  independently re-solved by an adversarial second pass (302 pass / 7 fixed /
  0 dropped). IRT values are explicit **authored provisional targets**, never
  presented as calibrations.
- Serving is grade-windowed (a grade-9 learner draws grades 6–12 only,
  verified live: drew 9–10), theta seeds from the enrolled grade, and the
  **review gate** freezes-but-refuses unreviewed banks in production — proven
  against real Postgres (start answered 5xx with only pending banks).
- The validator (`pnpm assessment:bank:validate`, in CI) enforces structure,
  coverage floors for every grade, answer-key validity, letter balance, the
  difficulty ladder, and review honesty.

**To clear:** a curriculum reviewer works the queue (each item carries
`review.rationale`), sets the reviewed items' `review.status` to `approved`
with attribution, re-runs `pnpm assessment:bank:validate`, re-imports
(`pnpm assessment:bank:import:v2` — `review_state` recomputes to `approved`),
and production serving flips automatically. **Do not** flip `review_state` by
hand in the database; the importer computes it from the items so the claim
can never exceed the content.

## Ground 2 — deployment verification: LOCAL PROD-LIKE DONE, DEPLOYED STILL NOT

What now HAS been verified (see `local-prodlike-verification.md` for the
full record): 196 migrations forward + rollback/re-apply cycle on PostgreSQL
16; assessment-svc **288/288 tests, zero skipped** on real Postgres; the full
chain — review gate, grade-window serving, zero payload leakage, θ adaptation
(+2.19 vs −2.40), access-preference persistence, transactional outbox — and
the worker's COPPA park-then-build sequence ending in a clone born
`pending_parent_review` with the approved revision pinned; the rendered
web-pod environment gate (37 vars resolved; catches the original flag outage
when run against the pre-fix ConfigMap).

What still has NOT: any deployed pod, immutable digests, ingress,
NATS/Redis, a production `next start` web build, browser journeys against a
deployment, or restart durability under an orchestrator. The write-path
staging journeys (`parent-write-journeys.spec.ts`: authenticated baseline
write, fresh-request resume persistence, negative cross-tenant) are authored
and **required in certification mode** (`MIN_JOURNEYS` 6 → 9) but have never
executed against a live target.

**To clear:** provision `E2E_STAGING_PARENT_EMAIL/_PASSWORD`,
`E2E_STAGING_LEARNER_ID`, `E2E_STAGING_FOREIGN_LEARNER_ID` — runbook +
API-driven fixture script: `scripts/ops/provision-staging-e2e-fixtures.md`
(the secrets must name a REAL staging parent/learners; nothing in the deploy
seeds accounts, so unprovisioned secrets fail as `login_failed`); deploy this
candidate to staging by digest; the journey-evidence job now fails red on any
skipped or missing journey. Confirm the pod env directly:
`kubectl -n aivo-staging exec deploy/web-learner -- printenv | grep AIVO_FEATURE_`.

## Remaining tracked residuals (non-blocking, in the ledger)

Consent-sync to the canonical store (jobs park visibly until it lands);
tutor-svc hard teach-gate parity at chat start; the speech-capture consent
UI; start-time evidence-bundle snapshots; ADR 0012 steps 2–7 (Brain Clone
store consolidation — proposed, needs owner review); clone-approval/lesson/
IEP/invite/billing staging journeys.

## Standing instruction

Do not convert missing evidence into a pass. The two remaining gates — human
item review and deployed certification — are enforced by code and CI added on
this branch, and both fail closed. If either cannot be completed, this
document keeps saying `NO-GO`.
