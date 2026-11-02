# WS1 — platform mutations: receipts, step-up and settings reads (addendum C2, C3, C4)

Response to items C2, C3 and C4 of the [backend handoff addendum](../backend-handoff-addendum.md), limited to the platform-console mutations and the Platform Admin Settings reads. This document is the published shape for each route. Where it differs from the addendum, this document wins. Every payload below was produced by the route itself, captured from its test suite running against Postgres 16 on 2026-11-02. Long objects are trimmed where marked; nothing was hand-written.

| Item | Route | Service | Status |
|---|---|---|---|
| C2 | `POST /api/admin-svc/platform-config/:domain/apply` and `/rollback` | admin-svc | Shipped |
| C2 + C3 | `PUT /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits` | admin-svc | Shipped |
| C2 | `POST /api/admin-svc/settings/emails/:id/retry` | admin-svc | Shipped |
| C2 | `POST /api/governance/org/exports` and `POST /api/governance/exports` | data-governance-svc | Shipped |
| C2 + C3 | `POST /api/platform/providers` and `POST /api/platform/providers/:id/publish` | integration-svc | Shipped |
| C2 (new) | `GET /api/admin-svc/platform/receipts/:operationId` | admin-svc | Shipped |
| C4 | settings reads: sessions, API keys, webhooks, notification preferences (and emails) | admin-svc, identity-svc | Shipped |
| C4 | `roleDisplayKey` on the profile read | — | Not built: no profile read exists (see §Not done) |

## The receipt

Every mutation above returns one receipt object, `receipt`, next to its existing body fields. No existing field was removed or renamed.

```ts
receipt: {
  operationId: string;          // server-issued uuid
  actionKey: string;            // e.g. "platform.config.apply"
  actor: { id: string; displayName: string | null };
  impersonator: { id: string; displayName: string | null } | null;
  at: string;                   // ISO time the operation was requested
  result: "ok" | "partial" | "blocked" | "error";
  auditStatus: "confirmed" | "pending" | "delayed" | "failed";
  auditRef: string | null;      // admin_audit_log.id of the audit row
  reason: string | null;
  reference: string | null;
  receiptPath: string | null;   // where the durable record can be re-read
}
```

- `actor.displayName` is the person's name, else their email, else `null`. It is never an id. The server resolves it from `users` first and the verified token's claims second. A principal with no `users` row and no name or email in its token gets `null`; the UI should show its placeholder.
- Admin-svc mutations also keep returning the existing `operation` summary (`{operationId, persistenceStatus, auditStatus, deliveryStatus, result, receiptPath}`), so clients that already read it keep working. Data-governance and integration-svc now return it too.
- The type is `OperationReceiptWire` in `@aivo/admin-contracts` (also re-exported from `@aivo/db`). `toOperationReceiptWire()` builds it from the stored `OperationReceipt`.

**How it is made durable.** Every route runs through `runAdminOperation` (`packages/db/src/admin-operations.ts`). In one database transaction it commits the state change, a hash-chained `admin_audit_log` row and an `operation_receipts` row. If the audit append fails, the whole transaction rolls back: nothing changes, and the route answers `503 {"code":"temporarily_unavailable","persisted":false}`. So a receipt with `auditStatus: "confirmed"` always names an audit row that exists. Each test forces an audit failure with a targeted Postgres trigger and checks that the mutation did not persist.

**Platform-scoped versus tenant-scoped receipts.**
- Platform config, email retry, provider registry and platform-surface exports are *platform-scoped*. Their `operation_receipts.tenant_id` is `NULL`, so they never appear in a customer's receipt index (B2). Their `receiptPath` is `/api/admin-svc/platform/receipts/:operationId`.
- Collaboration limits and customer-surface exports are *tenant-scoped*. The receipt's tenant is the customer tenant the change governs, and `receiptPath` is the existing customer read `/admin/receipts/:operationId`. **A district admin will see a collaboration-limits change in their receipt index, attributed to the platform operator by name.** This follows the existing rule that receipts always show the operator behind an action. If that disclosure is not wanted, the change is one line (make the operation platform-scoped).

**Idempotency.** Every route accepts an optional `Idempotency-Key` header. A repeat of the same key within 24 hours returns the original response, with `operation.replayed: true`, instead of executing again. Keys are scoped per operator (platform routes) or per tenant and operator (customer exports), so one operator's key can never replay another operator's response. A refused step-up happens before any write and does not consume the key.

**Step-up.** A missing or invalid grant is refused before any write:

```json
{ "error": "step_up_required", "code": "step_up_required", "scope": "config:update", "operation": "<HIGH_RISK_OPERATIONS key>" }
```

with status 401, the status the platform console already treats as "elevate, then retry". `operation` is the key to exchange for the grant. Grants are verified and consumed server-side by identity-svc `/api/auth/step-up/verify-internal` (single-use, bound to the operator and login session). Validation runs before the step-up check, so a typing error never burns a grant.

## C2 — platform config apply / rollback (admin-svc)

**Routes.** `POST /api/admin-svc/platform-config/:domain/apply` and `.../rollback`. Auth is unchanged: platform namespace, `security:write`, and step-up `config:update` (operation key `config.write`).

**Request.**
- Apply is unchanged: `values`, `justification` (at least 5 characters) and `changeRef` (required, at most 64 characters). The receipt's `reason` is the justification and its `reference` is the change ref.
- Rollback takes `toVersion` plus a new optional `justification`. The receipt's `reason` is `"Rollback to vN"`, or `"Rollback to vN: <justification>"` when one is given. Its `reference` is `rollback:vN`.

**Response.** `{ version, operation, receipt }`. `version` is unchanged. The stored receipt also carries the field-level `diff`, readable at `receiptPath`.

**Errors.** Every error now has a `code`:
- 400 `justification_required`, `change_ref_required`, `validation_failed`, `invalid_to_version`
- 401 `step_up_required`
- 404 `unknown_domain`, `version_not_found`
- 409 `version_conflict`: a concurrent apply took the version number. Before this change it was an untyped 500.
- 503 `temporarily_unavailable`

Server-produced 200 (apply):

```json
{
  "version": 7,
  "operation": {
    "operationId": "9524c220-4ed3-4fe4-b1ba-d68adb8f1750",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/9524c220-4ed3-4fe4-b1ba-d68adb8f1750"
  },
  "receipt": {
    "operationId": "9524c220-4ed3-4fe4-b1ba-d68adb8f1750",
    "actionKey": "platform.config.apply",
    "actor": {
      "id": "4e965d97-9354-424e-9f7e-a77cc386b7f9",
      "displayName": "Wren Operator"
    },
    "impersonator": null,
    "at": "2026-11-02T11:29:53.403Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "e132a889-4d44-436c-ad53-8ffb11065605",
    "reason": "Raise retries for the nightly sync",
    "reference": "CHG-7001",
    "receiptPath": "/api/admin-svc/platform/receipts/9524c220-4ed3-4fe4-b1ba-d68adb8f1750"
  }
}
```

401 (wrong-scope grant):

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "config:update",
  "operation": "config.write"
}
```

503 (audit append failed; no version row was written):

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true,
  "persisted": false
}
```

## C2 (new) — `GET /api/admin-svc/platform/receipts/:operationId` (admin-svc)

The customer receipt read is tenant-pinned and closed to platform roles, so platform-scoped receipts had no address. This read is that address.

- **Auth.** Platform namespace plus `audit:read`, the same permission as the platform audit log. Any receipt id is readable, platform-scoped or tenant-scoped.
- **Response.** `{ receipt, actionLabel, resource, scope, diff, tenantId, persistenceStatus, deliveryStatus, readAt }`, sent with `cache-control: no-store`.
- **Errors.** 403 `forbidden`, 404 `receipt_not_found`, 503 `temporarily_unavailable`.

Server-produced 200:

```json
{
  "receipt": {
    "operationId": "9524c220-4ed3-4fe4-b1ba-d68adb8f1750",
    "actionKey": "platform.config.apply",
    "actor": {
      "id": "4e965d97-9354-424e-9f7e-a77cc386b7f9",
      "displayName": "Wren Operator"
    },
    "impersonator": null,
    "at": "2026-11-02T11:29:53.403Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "e132a889-4d44-436c-ad53-8ffb11065605",
    "reason": "Raise retries for the nightly sync",
    "reference": "CHG-7001",
    "receiptPath": "/api/admin-svc/platform/receipts/9524c220-4ed3-4fe4-b1ba-d68adb8f1750"
  },
  "actionLabel": "Apply platform configuration",
  "resource": { "id": "operational", "name": "Operational", "type": "platform_config_domain" },
  "scope": {},
  "diff": [{ "after": "4", "field": "jobRetryLimit", "before": "5" }],
  "tenantId": null,
  "persistenceStatus": "committed",
  "deliveryStatus": "none",
  "readAt": "2026-11-02T11:29:53.438Z"
}
```

404:

```json
{ "error": "receipt_not_found", "code": "receipt_not_found" }
```

## C2 + C3 — collaboration limits PUT (admin-svc)

**Route.** `PUT /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits`.

**Auth (changed).** `billing.manage` **plus** a fresh step-up grant, scope `config:update`, operation key `contract.collaboration_limits.write`. The key is registered in `HIGH_RISK_OPERATIONS` (`packages/security/src/platform.ts`). Before this change, the permission alone was enough.

**Request (changed).** `limits`, `allow` and `contractVersion` are unchanged. New fields:
- `reason`: **required**, 5–1000 characters. Missing gives 400 `reason_required`.
- `reference`: optional, at most 128 characters.
- `effectiveDate`: optional, `YYYY-MM-DD` or an ISO timestamp. It defaults to the time of the write. Limits apply when saved; there is no scheduled activation, so a future date is refused with 400 `effective_date_in_future`. The check allows up to 14 hours ahead, so "today" works in every timezone.

The current platform console sends neither a reason nor a step-up grant. **It must add both before this ships, or every save will be refused.**

**Persistence.** Migration 0369 adds six columns to `enterprise_contracts`: `collaboration_limits_reason`, `_reference`, `_effective_at`, `_updated_by`, `_updated_at` and `_operation_id`. They hold the values for the current limits. The full history lives in `operation_receipts` and `admin_audit_log`. The audit row now carries the previous limits, the reason, the reference and the effective date.

**Audit coupling (changed).** Before, the audit write was best-effort: a failure was logged, and the limits stayed changed. Now the limits, the audit row and the receipt commit together or not at all.

**Response.** The existing `{status, contractId, collaborationLimitsProvisioned, limits, allow}` is unchanged. Added: `change`, `operation` and `receipt`. The GET adds `change` and `readAt`, and now answers 503 when the read fails.

**Errors.** 400 `limit_required`, `invalid_limit`, `reason_required`, `invalid_reference`, `invalid_effective_date`, `effective_date_in_future`; 401 `step_up_required`; 403 `forbidden`; 404 `contract_not_found`; 409 (conflict); 503 `temporarily_unavailable`.

Server-produced 200:

```json
{
  "status": "provisioned",
  "contractId": "4df421b2-2c6f-47d2-b81e-5ab5de1d08c0",
  "collaborationLimitsProvisioned": true,
  "limits": {
    "parentsPerLearner": 2,
    "caregiversPerLearner": 3,
    "parentInvitedTherapistsPerLearner": 1,
    "parentInvitedTeachersPerLearner": 4,
    "districtAssignedTeachers": null,
    "districtAssignedTherapists": null
  },
  "allow": {
    "allowParentInvitations": true,
    "allowCaregiverInvitations": true,
    "allowTeacherInvitations": true,
    "allowTherapistInvitations": false
  },
  "change": {
    "reason": "Amendment 3 raises caregiver seats",
    "reference": "SF-OPP-4411",
    "effectiveAt": "2026-09-01T00:00:00.000Z",
    "updatedBy": "4e965d97-9354-424e-9f7e-a77cc386b7f9",
    "updatedAt": "2026-11-02T11:29:53.666Z",
    "operationId": "3d1b1124-aa59-469e-be95-46d8a6042c63"
  },
  "operation": {
    "operationId": "3d1b1124-aa59-469e-be95-46d8a6042c63",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/3d1b1124-aa59-469e-be95-46d8a6042c63"
  },
  "receipt": {
    "operationId": "3d1b1124-aa59-469e-be95-46d8a6042c63",
    "actionKey": "contract.collaboration_limits.write",
    "actor": {
      "id": "4e965d97-9354-424e-9f7e-a77cc386b7f9",
      "displayName": "Wren Operator"
    },
    "impersonator": null,
    "at": "2026-11-02T11:29:53.672Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "0e7dc2d6-477f-4c2a-8f65-cdda9215b2d1",
    "reason": "Amendment 3 raises caregiver seats",
    "reference": "SF-OPP-4411",
    "receiptPath": "/admin/receipts/3d1b1124-aa59-469e-be95-46d8a6042c63"
  }
}
```

401 (no grant):

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "config:update",
  "operation": "contract.collaboration_limits.write"
}
```

400 (future effective date):

```json
{
  "error": "effectiveDate cannot be in the future: limits apply when saved; scheduled activation is not supported.",
  "code": "effective_date_in_future"
}
```

Server-produced GET 200, after the write above:

```json
{
  "contractId": "4df421b2-2c6f-47d2-b81e-5ab5de1d08c0",
  "organizationName": "Riverbend ISD",
  "collaborationLimitsProvisioned": true,
  "contractVersion": "2026-amend.3",
  "limits": { "parentsPerLearner": 2, "caregiversPerLearner": 3, "parentInvitedTherapistsPerLearner": 1, "parentInvitedTeachersPerLearner": 4, "districtAssignedTeachers": null, "districtAssignedTherapists": null },
  "allow": { "allowParentInvitations": true, "allowCaregiverInvitations": true, "allowTeacherInvitations": true, "allowTherapistInvitations": false },
  "change": {
    "reason": "Amendment 3 raises caregiver seats",
    "reference": "SF-OPP-4411",
    "effectiveAt": "2026-09-01T00:00:00.000Z",
    "updatedBy": "4e965d97-9354-424e-9f7e-a77cc386b7f9",
    "updatedAt": "2026-11-02T11:29:53.666Z",
    "operationId": "3d1b1124-aa59-469e-be95-46d8a6042c63"
  },
  "readAt": "2026-11-02T11:29:53.698Z"
}
```

## C2 — email retry (admin-svc)

**Route.** `POST /api/admin-svc/settings/emails/:id/retry`. Auth is unchanged (`settings.manage`). There is no step-up, because the addendum does not ask for one here.

**Behaviour (changed).** Before, the failed row was requeued in place: its status went back to `pending` and its `last_error` was cleared, so the original failure was lost. Now, in one transaction:
1. A **new** `email_outbox` row is written with the same message, `status: pending`, `attempt: 0` and `retry_of` pointing at the old row. Its `dedupe_key` is `NULL`, because the original keeps its key and the new attempt is deliberately a second send.
2. The old row becomes `superseded`, with `superseded_by` pointing at the new row. Its `attempt` count and `last_error` are kept. This update applies only if the row is *still* `failed`. If the comms-svc drain worker picked it up in the meantime, the request answers 409 `email_state_changed` and nothing is written. That rules out a double send.
3. The audit row and the receipt are written.

Migration 0370 adds the lineage columns `retry_of`, `superseded_by`, `retry_reason`, `retry_reference`, `retry_operation_id` and `retry_requested_by`. The provider `metadata` is copied unchanged and never gets retry data, because comms-svc sends `metadata` to the email provider.

**Request.** Optional `reason` (at most 1000 characters) and `reference` (at most 128 characters). The current console sends `{}`, which still works.

**Response.** `email` is now the **new pending attempt**: the same shape, and the status the console expects after a retry, but a different `id` than the one in the URL. Added: `supersededEmail`, `operation` and `receipt`. Every email row also gains `retryOf` and `supersededBy`. The receipt is platform-scoped, even when the email belongs to a tenant's recipient.

**Errors.** 400 `email_not_retryable` (with the current `status`), `invalid_reason`, `invalid_reference`; 404 `email_not_found`; 409 `email_state_changed`; 503 `temporarily_unavailable`.

Server-produced 200:

```json
{
  "email": {
    "id": "97eef70a-44e4-44c5-9c21-39b4663c4e5c",
    "toEmail": "ws1-1793618993736-gpow2ieyqk5@example.test",
    "subject": null,
    "sendKind": "template",
    "templateAlias": "verify_email",
    "tag": null,
    "status": "pending",
    "attempt": 0,
    "maxAttempts": 6,
    "lastError": null,
    "providerMessageId": null,
    "tenantId": null,
    "createdAt": "2026-11-02T11:29:53.747Z",
    "sentAt": null,
    "failedAt": null,
    "nextRetryAt": "2026-11-02T11:29:53.747Z",
    "retryOf": "0030b115-199c-4b00-9919-311642209bdf",
    "supersededBy": null
  },
  "supersededEmail": {
    "id": "0030b115-199c-4b00-9919-311642209bdf",
    "toEmail": "ws1-1793618993736-gpow2ieyqk5@example.test",
    "subject": null,
    "sendKind": "template",
    "templateAlias": "verify_email",
    "tag": null,
    "status": "superseded",
    "attempt": 3,
    "maxAttempts": 6,
    "lastError": "provider 503",
    "providerMessageId": null,
    "tenantId": null,
    "createdAt": "2026-11-02T11:29:53.737Z",
    "sentAt": null,
    "failedAt": null,
    "nextRetryAt": "2026-11-02T11:29:53.737Z",
    "retryOf": null,
    "supersededBy": "97eef70a-44e4-44c5-9c21-39b4663c4e5c"
  },
  "operation": {
    "operationId": "e3492744-9913-44c6-a790-fca482522293",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/e3492744-9913-44c6-a790-fca482522293"
  },
  "receipt": {
    "operationId": "e3492744-9913-44c6-a790-fca482522293",
    "actionKey": "platform.email.retry",
    "actor": {
      "id": "4e965d97-9354-424e-9f7e-a77cc386b7f9",
      "displayName": "Wren Operator"
    },
    "impersonator": null,
    "at": "2026-11-02T11:29:53.745Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "f459c15e-8857-4050-a585-05012a57b818",
    "reason": "Provider outage resolved",
    "reference": "INC-2231",
    "receiptPath": "/api/admin-svc/platform/receipts/e3492744-9913-44c6-a790-fca482522293"
  }
}
```

400 (retrying the now-superseded row):

```json
{
  "error": "only failed emails can be retried",
  "code": "email_not_retryable",
  "status": "superseded"
}
```

## C2 — export job create (data-governance-svc)

**Routes.** `POST /api/governance/org/exports` (customer) and `POST /api/governance/exports` (platform). Auth, policy and the existing `data:export` step-up are unchanged. The step-up refusal now carries `code`, `scope` and `operation: "data.export"`.

**Behaviour (changed).** With the Postgres job store, which production always uses (the service refuses to boot without `DATABASE_URL`), three things commit in one transaction:
- the `export_jobs` row;
- the hash-chained `admin_audit_log` row, whose id is written to `export_jobs.audit_ref`. That column existed but was never set, and job reads now return it as `auditRef`;
- the receipt.

An audit failure means no job exists, and the request answers 503. The asynchronous audit-svc event `export_job_requested` is still emitted after the commit, as before; it is now a secondary copy, not the record.

**Durability.** Data-governance-svc writes to the shared platform database (`DATABASE_URL` from the `aivo-common-env` secret), the same `admin_audit_log` and `operation_receipts` tables admin-svc uses. Its receipts are therefore exactly as durable as admin-svc's, and readable at their `receiptPath` in admin-svc.

**In-memory store (dev and tests only).** No database means no audit sink to share a transaction with. The 201 then carries `operation: null` and a receipt with `auditStatus: "pending"`, `auditRef: null` and `receiptPath: null`, and the asynchronous event is the only audit. This path cannot run in production.

**Response.** `201 { id, operation, receipt }`. `id` is unchanged.

**Errors (codes added).** 400 `unknown_dataset`, `reason_required`; 401 `step_up_required`; 403 `export_role_required`, `tenant_scope_required`, `platform_role_required`, `dataset_not_permitted`; 503 `temporarily_unavailable`.

Server-produced 201 (customer surface):

```json
{
  "id": "f2334425-4018-4ff1-b546-88ce259908c6",
  "operation": {
    "operationId": "f8e23aa8-b0e3-4710-9ed5-de753b7cfa38",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/f8e23aa8-b0e3-4710-9ed5-de753b7cfa38"
  },
  "receipt": {
    "operationId": "f8e23aa8-b0e3-4710-9ed5-de753b7cfa38",
    "actionKey": "governance.export.create",
    "actor": {
      "id": "e8e350ae-e225-4031-87d4-8a285866885d",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:31:08.895Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "d8d68f41-c930-4cc5-8a18-3314cb224b3d",
    "reason": "Quarterly staff roster review",
    "reference": null,
    "receiptPath": "/admin/receipts/f8e23aa8-b0e3-4710-9ed5-de753b7cfa38"
  }
}
```

401 (platform dataset without a grant; nothing written):

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "data:export",
  "operation": "data.export"
}
```

## C2 + C3 — provider registry create / publish (integration-svc)

**Routes.** `POST /api/platform/providers` and `POST /api/platform/providers/:providerId/publish`.

**Auth (changed).** PLATFORM_ADMIN as before, **plus** a fresh step-up grant, scope `config:update`. The operation keys are `integration.provider.create` and `integration.provider.publish`, both new in `HIGH_RISK_OPERATIONS` with permission `integrations:manage`. Edit, test, pause, resume and retire are unchanged and need no grant. Verification uses a new helper, `src/lib/step-up-internal.ts`, which delegates to identity-svc exactly as admin-svc does.

**Request.** Unchanged, plus an optional `reason` (at most 1000 characters) and `reference` (at most 128 characters). Both are recorded on the receipt and the audit row.

**Behaviour.** Publish now runs inside the operation's transaction. It re-reads the provider under a row lock, takes the immutable snapshot, computes the impact preview and updates the lifecycle. An audit failure leaves the provider `VALIDATED`, with no published snapshot. The existing `audited()` hook still emits its asynchronous audit-svc event.

**Durability.** integration-svc uses `runAdminOperation` against its `DATABASE_URL`, and its registry tables are part of the shared `@aivo/db` schema. If that is the same database admin-svc uses, its receipts are as durable as admin-svc's and readable at `receiptPath`. I could not confirm from `infra/k8s/base/enterprise/integration-svc.yaml` where its `DATABASE_URL` comes from in deployment. If it points at a different database, the receipt is still durable there, but admin-svc's platform receipt read will answer 404 for it.

**Response.** Create returns `201 { provider, operation, receipt }`. Publish returns `{ provider, affectedConnections, scopeDelta, operation, receipt }`. The existing fields are unchanged.

**Errors.** 400 `invalid_reason`, `invalid_reference`; 401 `step_up_required`; 403 (non-platform role, unchanged); 404 (unchanged); 409 `canonical_id_taken`, `not_validated` (both now with `code`); 422 `adapter_not_installed` (unchanged); 503 `temporarily_unavailable`.

Server-produced 200 (publish; `provider` trimmed to its identity and lifecycle fields):

```json
{
  "provider": {
    "id": "8fbfa96d-ab8b-4479-bad6-1474bb0c1d74",
    "canonicalId": "ws1-publish-f8b0671e",
    "displayName": "Canvas (North District)",
    "adapterFamily": "canvas_lms",
    "lifecycle": "PUBLISHED",
    "version": 1,
    "publishedVersionId": "c255d843-b876-4f10-8e93-53692e455b73"
  },
  "affectedConnections": 0,
  "scopeDelta": {
    "added": ["url:https://canvas-north.example.com"],
    "removed": []
  },
  "operation": {
    "operationId": "9c2becfc-51bf-48d1-96a6-dd68458f85de",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/9c2becfc-51bf-48d1-96a6-dd68458f85de"
  },
  "receipt": {
    "operationId": "9c2becfc-51bf-48d1-96a6-dd68458f85de",
    "actionKey": "integration.provider.publish",
    "actor": {
      "id": "62e2d5e7-c648-41f7-ad06-dc301ef82a5a",
      "displayName": "Ines Integrations"
    },
    "impersonator": null,
    "at": "2026-11-02T11:31:15.046Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "fd95cadb-585f-46b7-a1c4-f5c42b3d77c3",
    "reason": "Pilot sign-off received",
    "reference": null,
    "receiptPath": "/api/admin-svc/platform/receipts/9c2becfc-51bf-48d1-96a6-dd68458f85de"
  }
}
```

Server-produced 201 (create; `provider` trimmed the same way):

```json
{
  "provider": {
    "id": "de0dd2bc-ab75-49e2-a601-d6cbf89977db",
    "canonicalId": "ws1-create-f8b0671e",
    "displayName": "Canvas (North District)",
    "adapterFamily": "canvas_lms",
    "lifecycle": "NEEDS_CONFIGURATION",
    "version": 1,
    "publishedVersionId": null
  },
  "operation": {
    "operationId": "fba312ff-63aa-42f6-9388-5aac4ca7d4a7",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/fba312ff-63aa-42f6-9388-5aac4ca7d4a7"
  },
  "receipt": {
    "operationId": "fba312ff-63aa-42f6-9388-5aac4ca7d4a7",
    "actionKey": "integration.provider.create",
    "actor": {
      "id": "62e2d5e7-c648-41f7-ad06-dc301ef82a5a",
      "displayName": "Ines Integrations"
    },
    "impersonator": null,
    "at": "2026-11-02T11:31:14.932Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "5260b1e5-dcce-473c-bb3b-92772b442250",
    "reason": "Onboard North District Canvas",
    "reference": "IMPL-88",
    "receiptPath": "/api/admin-svc/platform/receipts/fba312ff-63aa-42f6-9388-5aac4ca7d4a7"
  }
}
```

401 (publish without a grant; the provider stays `VALIDATED`):

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "config:update",
  "operation": "integration.provider.publish"
}
```

409 (duplicate canonical id):

```json
{ "error": "canonical_id_taken", "code": "canonical_id_taken" }
```

## C4 — Platform Admin Settings reads

These reads already failed with an untyped 500 rather than `200 []`; the `[]` the console shows comes from its own `read()` fallback in `apps/platform-admin`. Each read now fails closed with a typed 503 and returns `readAt` on success. The console should render the 503 as unavailable instead of falling back to an empty list.

| Tab | Route | Service | Added on success | On read failure |
|---|---|---|---|---|
| Sessions | `GET /api/auth/sessions` | identity-svc | `readAt` | 503, `source: "sessions"` |
| API keys | `GET /api/admin-svc/api-keys` | admin-svc | `readAt` | 503, `source: "api_keys"` |
| Webhooks | `GET /api/admin-svc/settings/webhooks` | admin-svc | `readAt` | 503, `source: "webhooks"` |
| Notifications | `GET /api/admin-svc/me/notification-prefs` | admin-svc | `readAt`, `customized` | 503, `source: "notification_prefs"` |
| Emails (also) | `GET /api/admin-svc/settings/emails` | admin-svc | `readAt` | 503, `source: "email_outbox"` |

- The sessions tab reads identity-svc, not admin-svc, so the change is there.
- `customized: false` means the operator has saved nothing, so every value shown is the category default. Before this change, a failed read could have shown those defaults as if they were the operator's saved choices.

Server-produced 503 (webhooks; the other four differ only in `source`):

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true,
  "source": "webhooks"
}
```

Server-produced 200 (sessions):

```json
{
  "sessions": [
    {
      "id": "f326bc9b-ae18-4390-b4d1-bd31751eebf3",
      "createdAt": "2026-11-02T11:31:18.316Z",
      "expiresAt": "2026-11-02T12:31:18.315Z"
    }
  ],
  "readAt": "2026-11-02T11:31:18.348Z"
}
```

Server-produced 200 (notification preferences; `prefs` trimmed to the first entry):

```json
{
  "readAt": "2026-11-02T11:29:54.013Z",
  "customized": false,
  "prefs": [
    { "key": "security_alerts", "label": "Security alerts", "email": true, "inApp": true }
  ]
}
```

## Typed 403s across admin-svc

`requireCapability`, `requireAnyCapability`, `requirePermission` and the platform-route `requireAdmin` guard now add `code: "forbidden"` to their 403 bodies. This is additive, and it covers every route that uses them, not only the ones above. Four exact-body assertions in three existing test files (`content-sufficiency-routes`, `school-deployments`, `platform-capability-authz`) were updated to include the new field.

## Not done, and why

- **`roleDisplayKey` on the profile.** admin-svc has no profile read. The console's settings profile comes from the session (`session.name`, `session.email`, `session.wireRole`), so there is nothing to add the field to. A `GET /me/profile` is addendum item C8 and belongs to another workstream.
- **Deals, quotes and school-admin revoke (the rest of C2/C3).** Out of scope for this workstream. Deals and quotes have no backend; district and school mutations belong to another workstream.
- **Scheduled effective dates for collaboration limits.** The limit resolvers read the current values. Honouring a future date needs a scheduler and resolver changes in the services that enforce the limits, so future dates are refused rather than recorded and silently ignored.
- **Retrying `dead_letter` emails.** The existing rule (only `failed` rows can be retried) is kept. Allowing manual replay of dead letters is a product decision.
- **A list of platform-scoped receipts.** Only the single read was built. Platform-scoped receipts can be listed through the audit log today; a cursor list like B2's can follow if the console needs one.
- **Removing the asynchronous audit-svc events** for export create and provider create/publish. They are kept so audit-svc consumers see no change. The synchronous `admin_audit_log` row is now the record.
- **Receipts on other mutations in the same files** (provider edit/test/pause/resume/retire, export cancel/retry/download-sign, webhook create/toggle, API key create/rotate/revoke). The addendum did not list them; they are unchanged.

## Migrations

| Number | File | What it does |
|---|---|---|
| 0369 | `0369_collaboration_limit_change_metadata.sql` | Six nullable columns on `enterprise_contracts` |
| 0370 | `0370_email_outbox_retry_lineage.sql` | Six nullable columns and a partial index on `email_outbox` |

Both are additive. Each has a down file, an entry in `destructive-exports.json` (the down drops the columns, so their values are exported first) and a journal entry. `db:check:down` and `check:schema-drift` pass. The integrator may renumber them.

## Files

- packages:
  - `admin-contracts/src/receipt.ts`: `OperationReceiptWire`, `toOperationReceiptWire`, `displayLabel`
  - `db/src/admin-operations.ts`: platform-scoped operations (`tenantId: null`), `receiptPath` and `idempotency.scope` options, the receipt passed to the idempotency snapshot builder, `resolveActorDisplayNames`, `operationDisplayNames`, `getOperationReceiptUnpinned`
  - `db/src/schema/{learner-billing,comms}.ts` and `db/drizzle/0369*`, `0370*`
  - `security/src/platform.ts`: three `HIGH_RISK_OPERATIONS` keys
  - `api-client/openapi/admin-svc.json` and `src/admin-svc.ts`: regenerated; additions only (215 → 216 paths)
- admin-svc:
  - `src/routes/{platform-config,collaboration-limits,settings,api-keys,platform,platform-receipts,schemas}.ts`
  - `src/lib/{operations,auth,permissions}.ts`
  - `src/index.ts`
- data-governance-svc: `src/routes/export-jobs.ts`, `src/services/export-job-store.ts`
- integration-svc: `src/routes/provider-registry.ts`, `src/lib/step-up-internal.ts`
- identity-svc: `src/routes/auth.ts` (sessions read)
- Tests:
  - `services/admin-svc/tests/ws1-platform-mutations.test.ts` (13 cases)
  - `services/data-governance-svc/src/__tests__/ws1-export-create-receipt.test.ts` (4)
  - `services/integration-svc/__tests__/ws1-provider-registry-receipts.test.ts` (5)
  - `services/identity-svc/tests/c4-sessions-read.test.ts` (1)
  - `packages/db/src/__tests__/admin-operations.integration.test.ts` (+3)
  - `packages/admin-contracts/src/receipt-wire.test.ts` (4)
  - `packages/security/tests/platform-capabilities.test.ts` (+1)
  - Updated for the new contract: `admin-svc/tests/collaboration-limits.test.ts` (step-up and reason) and `integration-svc/__tests__/provider-registry.test.ts` (step-up)

Set `WS1_FIXTURE_DIR=<dir>` when running the four WS1 suites to write every payload above as JSON.
