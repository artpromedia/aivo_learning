# Launch backend implementation and remaining release gates

Branch: `codex/launch-backend-a0b6361`.
Parent: `a0b6361965466a6e4d14117b26610d99b3e52990` on `codex/dashboard-backend-a204f3a` (PR #291).
That parent includes implementation branch `claude/relaxed-ptolemy-675l8d` at `a204f3aa89726f9e92ff0acbeda6903ad4e97488`.

This is a stacked implementation patch, not a launch certificate. Preserve the dashboard backend and frontend work already in progress. Do not merge directly to main or deploy from this document.

## Delivered behavior

- Public completion/chat gateway entry points always use the owned inference boundary. Legacy transfer permission cannot enable a hosted fallback. Hosted media callbacks cannot execute; fresh speech/image generation remains unavailable until an approved owned adapter exists. Cached image assets and deterministic alternatives keep their existing authorization checks.
- Generated lessons, tutor chat and homework chat require an explicit safety pass before serving model output. Unavailable/ambiguous verdicts produce a deterministic response or a 503. Answer withholding and the bounded corrective retry remain in force. Production/staging cannot boot mock providers through the old keyless bypass.
- IEP goals, accommodations and curriculum-focus strings are bounded and JSON quoted in the prompt, with an explicit untrusted-data instruction. This reduces an instruction-injection surface; it does not establish resistance against every model or served language.
- Canonical learner creation, support inputs, audit and retry receipt share a transaction. Same actor/tenant/key/body replays one result; a changed body conflicts. Distinct operations serialize against the tenant's seat limit. Failed operations roll back. Deactivated actors and former owning parents cannot replay a receipt. New learner creation no longer fabricates affirmative COPPA consent.
- Password doors and reset requests use shared PostgreSQL account/IP buckets, fixed cooldowns and Retry-After. Recovery links use the configured canonical web origin. Raw CF-Connecting-IP is not trusted as the limiter identity.
- Support-view consent resolution reads active, expiring server records rather than body booleans. Unknown-age learners require guardian consent. Stop checks session ownership; JWT verification enforces the hard expiry. **Production/staging support impersonation is held**, including acceptance of existing impersonation bearers by services rebuilt with the shared verifier. The complete durable support lifecycle is still unfinished.
- Platform admins can preview and revoke one exact subscription with an opaque version, caller operation key, reason and an actually verified step-up grant. Stripe cancellation must be confirmed before subscription/linked assignment changes and audit commit. Replay is idempotent; ambiguous cross-tenant/provider ownership is refused. This operation does not perform a refund.
- Mandatory learning outbox publications require a JetStream PubAck and stable message ID. Missing URL/stream/ack leaves delivery retryable. A separate operator command can create/check the persistent stream; application boot never changes broker configuration.

Migration **0352_launch_identity_operations** adds reported support fields, consent expiry, provision receipts and shared auth buckets. The receipt table has tenant RLS and learner/actor deletion cascades; identity export/erasure and the lifecycle inventory include it. Controlled rollback exports are registered. See [OPERATIONS.md](OPERATIONS.md).

## Work-package status

| Package | Status after this patch | Remaining requirement |
| --- | --- | --- |
| C00 candidate coordination | Patch is pinned to a dashboard backend parent | Merge/rebase frontend and backend, then freeze and certify the resulting candidate |
| C01 auth/recovery/impersonation | Recovery/abuse controls implemented; support view held | Durable support sessions, real consent ceremony, revocation and every accepting service certified |
| C02 owned inference/safety | Runtime boundaries and selected child output surfaces hardened | Live owned adapters, model/language adversarial checks and deployed journey verification |
| C03 qualification/content rights | No approval, artifact ceiling or source-rights decision changed | Authentic model reviewers, runtime bindings, approved source rights and measured supported matrix |
| C04 content/placement/adaptation | Existing backend contracts preserved | Reviewed content/graph coverage; target/bridge/practice/probe and reward journeys through real services |
| C05 provisioning/support inputs | Transactional create/replay and reported inputs implemented | Frontend key lifecycle; deployed cross-service onboarding; invite delivery remains an external side effect inside the transaction |
| C06 LMS | Existing service/BFF protections preserved | Devin browser surfaces, real provider sandbox and district consent acceptance |
| C07 money recovery | Exact subscription recovery API implemented | Approved full/partial-refund and dispute policy; ordered webhook reconciliation and effective-access/provider tests |
| C08 DSAR/retention | New receipt data has an owner | Full physical owner/object reconciliation, retention executor, reviewed legal holds and J09 remain open |
| C09 durable events | Producer acknowledgement boundary implemented | Real broker restart/fault/replay; durable consumers and business-effect idempotency; deployed stream topology |
| C10 operations/devices | Migration and operator preparation included | Connection budget/pooling, isolation, restore/alerts/load evidence, exact-candidate mobile and UI certification |

Original finding references: R03/R04/R05, R06/R07, R13, R10 and R16 respectively. An implemented safeguard is not equivalent to a delivered advertised capability. R01/R02 and the privacy/operational release gates remain material blockers to the full public launch.

## Handoffs

- [DEVIN-INTEGRATION.md](DEVIN-INTEGRATION.md): exact changed API contracts.
- [DEVIN-PROMPT.md](DEVIN-PROMPT.md): copy/paste frontend addendum.
- [VALIDATION.md](VALIDATION.md): executed checks and explicit limits.
- [OPERATIONS.md](OPERATIONS.md): schema, configuration, durable-stream rollout and rollback.

Read the existing dashboard handoff in `docs/launch-uiux-backend-2026-10-26/` as well. This patch supplements it; it does not replace its task/review/care contracts.
