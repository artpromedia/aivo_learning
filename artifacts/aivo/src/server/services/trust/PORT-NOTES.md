# PORT-NOTES — Trust & Safety (S7, gap-closure)

`TrustSafety.dc.html` was **already built** (`components/admin/TrustSafety.tsx` + `services/trust/*`:
guardrails, a11y engine L1–L5, VPAT, audit log, compliance certs — all wired & tested). Two real gaps
were closed here.

## 1. HITL safety review queue (was counted, not actionable)
The `guardrail_reviews` table was seeded + surfaced only as a KPI count. Now:
- `getTrustSafety` returns a `reviewQueue: SafetyReview[]` (open escalations/crises → learner,
  severity, redacted reason, time, notified flags).
- `resolveReview(decision)` — **clear** closes the item (audited); **escalate** notifies the counselor,
  keeps it open, and **publishes `safety.crisis.detected`** to the event spine (audited as a
  Blocked-outcome safety event).
- Route: `POST /api/trust/review/[id]/resolve` (`app/api/trust/review/[id]/resolve/route.ts`,
  trust:manage; 400 on a bad decision, 404 on an unknown id) — client `api.resolveSafetyReview`.
- UI: a live org-admin queue console (`components/admin/SafetyReviewQueue.tsx`, served at
  `/admin/safety`, nav `admin.nav.trust`) with per-item **Clear / Escalate** behind a confirmation
  dialog, busy/error states, and a post-decision re-fetch of GET /api/trust.
  Mirrors the design's "flagged content → human decides" loop.

This complements the child-safety chokepoint named in the S7 prompt (`aivo-pro` safety-moderation /
`aivo` inference-gateway): the chokepoint *files* escalations; this queue is where a human clears them.

## 2. WORM audit verify (tamper check)
- `verifyAudit` exposes the existing hash-chain `verifyAuditChain` as an admin action (audited), and the
  Audit tab gains a **Verify chain** button (reports "verified" or "tamper at entry #N").
- The full DB-level WORM **trigger** (block UPDATE/DELETE at the database) remains platform prompt **P6**;
  this surfaces the application-level integrity check today.

## Contract sync
Adding `reviewQueue` to `TrustSafetyData` required matching updates to the runtime zod schema
(`schemas.ts` `SafetyReviewSchema` + `TrustSafetyDataSchema`) and the fixture (`fixtures.ts`) — the
compile-time `__ContractFreeze` keeps them in lockstep.

## Tests
`__tests__/trust-review.test.ts` (5): queue surfaced + KPI match, clear closes + audits, escalate
notifies + raises crisis (stays open) + audits, unknown id → null, WORM verify ok + tamper detected.
`__tests__/compliance-console-routes.test.ts` adds HTTP-boundary coverage for the resolve route
(401 unauth / 403 wrong role / 400 bad decision / 404 unknown id / clear + escalate happy paths).
`tsc` clean · `next lint` clean · full web suite **161 green**.
