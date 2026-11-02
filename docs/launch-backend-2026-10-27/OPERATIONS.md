# Operator preparation, deployment dependencies and rollback

This file prepares reviewable work. No live migration, broker change, deployment, payment action or customer-data cleanup was executed during implementation.

## Schema and identity configuration

1. Review/apply dashboard migration 0351, then 0352 through the existing controlled migration path on disposable storage and staging first. Rebuild `@aivo/db` and `@aivo/security`, then their consuming services. Do not deploy new identity code before 0352: missing rate/receipt storage intentionally fails closed.
2. Configure `WEB_APP_URL` as a single HTTPS origin in production/staging (no credentials, path, query or fragment). Reset email links no longer fall back to a request Origin.
3. Set a dedicated `AUTH_RATE_LIMIT_HMAC_KEY` from the approved secret manager; `INTERNAL_SERVICE_TOKEN` is the compatibility fallback. This key pseudonymizes bucket subjects. Rotation changes bucket identities, so plan it as an authentication-policy change, not an unobserved way to reset abuse limits.
4. Set `IDENTITY_TRUSTED_PROXY_CIDRS` to the actual trusted immediate proxy ranges, with ingress configured to strip/normalize untrusted forwarding headers. Default is no trusted proxy. Raw CF-Connecting-IP never overrides request.ip in the limiter. Validate the real client address on staging; a pod/proxy address shared by many users can otherwise cause false cooldowns.
5. Password account/IP limits are respectively 10/100 per 10-minute window; reset account limit is 1 per minute and reset IP limit 20 per 10 minutes. These are fixed-window admission limits; MFA retains its own existing controls. The per-IP password bucket counts every attempt; the per-account bucket counts **failed** attempts only (401/403), and a successful login clears the account's window — a correct password proves the credential holder, so repeated legitimate sign-ins (several devices, a shared E2E fixture account) never cool an account down, while a stream of wrong passwords still does. MFA-pending (correct password, no session yet) neither counts nor clears. The web BFF relays identity's 429 with its `Retry-After`. Check NAT behavior and alert on store-unavailable responses before launch.
6. New receipts remain subject data. Identity owns their scoped export/erasure; do not copy full response JSON into telemetry. The controlled rollback exporter includes the new tables and removed columns. Receipt deletion cascades with actor/learner deletion and does not recreate a deleted learner.

Org invite sending still happens inside the create transaction through the existing helper. A crash after external mail acceptance and before DB commit can send an invite whose row rolled back. Normal retry receipts prevent a committed create from duplicating that side effect, but this is not an exactly-once mail saga. Complete the transactional comms/outbox integration before claiming that stronger behavior.

## Support-view hold

Start is unavailable in production/staging and the rebuilt shared JWT verifier refuses impersonation bearers. Roll out the shared package to **every accepting service**; an old pod is not protected merely because identity-svc was upgraded. Block the start route at the existing ingress/policy boundary during a staged fleet transition and reconcile existing sessions/tokens. Do not claim durable remote revocation, read-only enforcement or cross-service certification from this patch.

The server consent lookup recognizes only unrevoked, unexpired SUPPORT_IMPERSONATION records from the subject or current guardian. This patch does not add a guardian consent ceremony or an operational incident ledger. Body booleans/ticket strings are not proof. There is no production enablement flag in this patch; lifting the hold requires the unfinished durable implementation and certification, not a configuration workaround.

## Owned inference and safety

Production/staging require `AIVO_MODEL_GATEWAY_URL`, the owned `AIVO_SELF_HOSTED_MODELS` allowlist and `AIVO_WORKLOAD_TOKEN_FILE`. A configured name is not qualification: registry binding, exact artifact, signed traffic ceiling and reviewer approvals must independently authorize serving. No ceiling or approval is changed here.

Configure the existing responsible-AI service URL/token/flag through the normal secret/config path and test an actual explicit allow and denial. Flag off, service outage and malformed verdict are not passes. Measure the added mandatory service latency. Mock/keyless bypasses cannot enable production/staging mock providers.

Fresh runtime STT/TTS/images need a new governed owned adapter. Vendor callbacks are refused even if a caller renames the model to aivo-*. Keep those capabilities held or accurately unavailable. Do not advertise speech/image generation on the strength of cached assets or synthetic test audio.

## Durable learning events

The existing static `infra/k8s/base/nats` manifest is core-NATS only and cannot satisfy the new PubAck contract. The Terraform `modules/nats` configuration enables JetStream/file storage for managed environments, but its presence in source is not proof of the running topology. Do not deploy both broker definitions under the same release.

Review broker capacity, authenticated access, placement across independent failure domains, storage, retention/privacy policy, backups and monitors. `services/learning-svc/scripts/provision-durable-events.ts` proposes stream AIVO_LEARNING_EVENTS for `lesson.source_served` and `learning_experience.*`, file storage, 3 replicas by default, 30-day maximum age, 10 GiB cap and 24-hour broker duplicate window. These are reviewable proposed settings, not an approved global retention policy or capacity measurement. Reconcile them with approved policy before applying.

With an authorized environment-specific `NATS_URL` (never print it):

```sh
pnpm --filter @aivo/learning-svc exec tsx scripts/provision-durable-events.ts
# Only after configuration/capacity/policy review:
pnpm --filter @aivo/learning-svc exec tsx scripts/provision-durable-events.ts --apply
```

Default mode checks only. Apply creates a missing stream; it never silently changes an existing one. Conflicts/overlapping streams require operator reconciliation. Production rejects a requested replica count below 3; three replicas on one host are still not high availability. Grant the app publish rights separately from the operator's stream-management rights.

Deploy/verify durable consumers before claiming end-to-end processing. A PubAck proves storage acceptance, not business completion. Consumers need durable positions, commit-before-ack, their own unique effect keys, current consent/erasure checks and poison-message handling. The broker duplicate window does not replace business idempotency for older replay. Monitor oldest outbox age, retry/dead-letter counts, publish failures and consumer lag.

Before switching producers, preserve and reconcile historical outbox state. Previously marked-delivered core-NATS rows have no retroactive PubAck proof. Do not bulk-reset them or claim they were recovered: reconstruct only demonstrably missing effects under an approved replay plan. Pending rows keep stable message IDs through the new producer. Test broker down, ack lost, process death after ack, broker restart, consumer crash and privacy revocation with real PostgreSQL and the actual broker topology.

## Billing and rollback

Recovery is an exact subscription operation, not an automatic refund/dispute policy. Use the preview version, stable operation key, reason and an actually verified bound step-up grant. Provider cancellation precedes the local commit; after uncertainty, inspect/retry the same operation. If cancellation already committed remotely, the retry observes canceled and can finish the local transaction/audit. No refund is issued. Store-managed or ambiguous ownership is refused.

Before release, prove the funded-access result through the same entitlement reads used by every included product, webhook reorder and provider sandbox. Document any independent entitlement still granting access. The current tests prove selected database changes and failure handling, not every live consumer/cache.

Prefer code rollback that leaves additive 0352 columns/tables in place. A down migration destroys retry receipts/support fields/cooldown state; require the existing controlled export, access restrictions and a reviewed restoration plan. Apply it only with dependent services stopped/rolled back. Never run down/reapply certification on customer storage. A payment-provider cancellation cannot be undone by a database rollback; reconcile provider state explicitly.

For durable events, pause/reconcile the outbox worker if rollback would reintroduce best-effort delivery. Keep stream data and consumer positions; do not delete a stream/PVC to make a rollout green. Full launch remains held on the unresolved gates in README.md.
