# Backend decisions, 2026-11-02 (after addendum C1–C9)

Product owner decisions on the open questions in `backend-handoff-response.md`, and the integrator's decisions on the rest (delegated by the product owner). Backend work follows these.

## Product owner

1. **The sales backend stays and is built.** This covers the RT-08 sales workflow (lead → deal → versioned quote → commercial authorization → order → idempotent fulfillment) and the price campaign console. Both are specified in `docs/commercial/frontend-consumer-contract.md` and `docs/redteam-2026-10-23-backend-remediation.md` §"Remaining work", and their frontend clients already exist in `apps/platform-admin/src/lib/platform-api/commercial/`.
2. **School admins can release a learner** when the learner leaves the district or graduates.
   - The school's and district's access to the learner ends.
   - The parent keeps access to the learner and the learner's history.
   - The parent is given the opportunity to buy a subscription for the learner.
3. **Caregiver access follows the parent's grant.** The parent grants access, and anything granted is available to the granted caregiver. Reads that today admit only the owning parent must honour a caregiver's grant for the data it covers; granting and revoking stay with the parent.

## Integrator (delegated)

| Question | Decision |
|---|---|
| Server step-up breaks current consoles until the frontend ships | Keep server enforcement; backend and frontend release together. |
| Collaboration-limit receipts visible to district admins | Keep: a change to a customer's contract limits is the customer's business. |
| Read-only Provision grant | Map to the existing `tenants.read` capability; no new permission. |
| Audit verify loads every audit row into memory | Bound it before it is exposed (streaming or batched verification with an explicit range). |
| Final therapist note without `baseVersion` silently amends | Keep accepting it so shipped clients do not break; the typed conflict path stays for clients that send a version. |
| Dead-lettered email retry | Not allowed: a dead letter is a permanent delivery failure, and replaying it risks re-sending to a bounced address. |
| Scheduled collaboration-limit effective dates | Not now; future dates stay refused. |
| Tutor-ops console gate (literal PLATFORM_ADMIN) | Gate on the `ai.read` capability, like the other operator reads. |
| SIS `district_id` treated as tenant id | Verify in code and data model; join through the tenant mapping if they can differ. |
| Pad waitlist `createdAt` in driver text format | Normalize to ISO 8601. |
| Duplicate consent-revocation events | A repeated revoke records no second revocation event. |
| `GET /api/learning/projects/capabilities` unauthenticated | Require authentication, like every other learning-experience read. |
| Weekly highlights definition | Facts only, computed from recorded events (lessons completed, skills newly mastered, streak, goal progress); no generated prose; null/absent when not measured. |
| Web hand-off completion | Build the backend contract (mint a hand-off, record completion, read the receipt) so the web emitter only has to call it. |
| Role-report PDF export | Render in reports-svc, which already owns report formats; track the job with an export-job record and receipt. |
| Staging test accounts | Still needed from the product owner for signed-in mobile testing. |
