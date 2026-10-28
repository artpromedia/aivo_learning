# Backend contracts for the launch frontend

Use the backend branch and parent recorded in README.md. Integrate into an isolated frontend branch. If frontend work already exists, merge/cherry-pick the reviewed backend stack without overwriting that work. No force pushes to shared branches.

## Canonical learner create

`POST /api/users/learners` in identity-svc, through the existing web `POST /api/parent/learners` BFF.

Send `Idempotency-Key: <UUID>` (16–128 accepted identifier characters). Generate the key once when a save operation begins and retain it, the exact submitted body and pending context through network uncertainty. A timed-out response does not establish that nothing was created. Retry the same key/body; do not allocate a new key on Retry or double tap. A changed draft is a different operation only after reconciling the previous save.

The web BFF forwards these additive fields:

```json
{
  "firstName": "Example",
  "grade": "g35",
  "reportedIepStatus": "yes",
  "dateOfBirth": "2018-06-15",
  "supportPreferences": {
    "readAloud": true,
    "reducedMotion": true,
    "largeText": false,
    "sensoryMode": "calm"
  }
}
```

Frontend grade bands are `preK`, `k2`, `g35`, `g68`, `g912`; keep that vocabulary. The direct identity body uses `name` and `gradeLevel`, not `firstName`/`grade`. The BFF performs that translation. Reported IEP status accepts `yes`, `no`, `unknown`, `prefer_not_to_say`; sensory mode accepts `standard`, `calm`, `high-contrast`. Do not send diagnoses as a substitute for preferences. Existing location fields continue through the same canonical create.

Reported IEP status is distinct from a verified IEP document. The BFF's `hasIep` remains false for a just-created learner. The identity learner response includes the persisted reported fields. The web DTO has not gained a reported-status read field in this patch: retain the submitted draft for confirmation, and use the canonical detail contract for subsequent display rather than inferring from `hasIep`.

| Outcome | Direct identity contract | Frontend behavior |
| --- | --- | --- |
| Confirmed | Existing learner payload; `idempotency-replayed: true/false` | Use the canonical returned learner ID throughout onboarding |
| Missing/invalid key | 428 `idempotency_key_required` | Preserve draft and supply the caller-held operation reference |
| Reused key, changed body | 409 `idempotency_conflict` | Reconcile the previous save before starting another |
| Seat limit | 409 existing seat-limit payload | Show the contract/seat action; do not create a local learner |
| Actor access changed | 403 `provision_access_revoked` | Clear sensitive cached result and recover authentication/access |
| Uncertain database outcome | 503 `provision_unavailable`, retryable | Keep draft/key; retry the same operation |

The BFF uses its existing `{error: ...}` envelope, with codes `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_CONFLICT`, `LEARNER_LIMIT`, `IDENTITY_UNAVAILABLE`. Do not parse the human message as a status enum. Production never falls back to a local-only create. The development-only unconfigured local path does not provide the durable identity replay guarantee.

Creation is not parental consent. Continue through the real guardian consent flow before a consent-gated learner capability. Do not show “consent granted” because create succeeded. Org invite delivery status is explicit; do not call a failed invitation delivered.

## Auth recovery and support view

Password/reset doors may return 429 `{error:"auth_cooldown", retryAfterSeconds}` plus Retry-After, or 503 `{error:"auth_temporarily_unavailable", retryAfterSeconds:5}`. Show the same cooldown vocabulary for known and unknown emails. Keep the email/draft; do not retry automatically in a tight loop. MFA controls retain their existing independent contract.

Support impersonation is unavailable in production/staging: start returns 503 `{error:"impersonation_unavailable", retryable:false}`. Existing impersonation bearers are also rejected by the rebuilt shared verifier. Show unavailable; do not retry, supply body consent booleans, mint a substitute token or route around the hold. Ordinary admin actions remain subject to their normal capabilities and step-up requirements.

## Generated content and media

Tutor/homework responses keep the existing `gated`, `policy_outcome` and answer-withholding fields. A safety outage can produce reviewed deterministic help; it is not a normal successful model answer. Render it faithfully without adding scores or suggesting the withheld answer.

Generated lessons can return HTTP 503 with FastAPI detail:

```json
{"detail":{"error":{"code":"safety_unavailable","retryable":true,"message":"This lesson could not be checked. Please try again later."}}}
```

`safety_denied` uses the same shape with `retryable:false`. Preserve a learner's work and use the existing authored alternative only when its actual contract permits it. Never silently call a vendor or substitute a different grade/tutor. Owned inference unavailability retains its existing typed envelope.

Fresh vendor-backed transcription/TTS/image calls cannot execute. This patch does not supply owned speech/image generation. Reflect capability availability, preserve text/approved cached alternatives, and avoid advertising live speech generation as delivered. Do not enable mock providers or fabricate successful transcripts/audio.

## Subscription recovery

Platform-admin BFF allowlist adds these exact methods/paths:

- GET `/api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery`
- POST `/api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/revoke`

GET returns `{subscriptionId,tenantId,status,provider,version,refundPerformed:false}`. Keep the opaque version with the selected exact subscription. POST sends `{reason,expectedVersion}`, `Idempotency-Key`, and an existing fresh `x-step-up-token` for `config:update`. The verifier must actually consume/validate a bound grant; a disabled-policy/skipped response is refused by this operation.

Success returns `{subscriptionId,tenantId,status:"revoked",providerCancelled,refundPerformed:false,replayed}`. Explain that this cancels the selected subscription/access assignment and does not refund a payment. Do not show “refunded.” A timeout/503 `recovery_unconfirmed` requires reconciliation/retry with the same key/body/version and a newly obtained one-use step-up grant. Do not infer that provider cancellation failed: the provider may already have committed.

409 codes: `subscription_version_conflict`, `idempotency_conflict`, `store_managed_subscription`, `ambiguous_provider_scope`. Refresh/review before changing operation identity. Apple/Google must follow their provider workflow. A stale response from tenant A must never update tenant B's drawer. Existing platform-admin authorization remains authoritative; this endpoint does not grant support/care roles new billing powers.

This is operator recovery, not automatic refund/dispute handling. Full/partial refund and dispute policies remain an open backend/product dependency.
