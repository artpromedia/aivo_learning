# Round 2, S2 — price campaign console backend (billing-svc)

Backend for the platform-admin console at `/platform/coupons/campaigns`. The
frontend client is `apps/platform-admin/src/lib/platform-api/commercial/campaigns.ts`;
the routes below match its paths, fields, statuses and codes except where the
section "Differences from the client" says otherwise.

Decision 1 in `docs/redesign/backend-decisions-2026-11-02.md` asked for this
console to be built. `docs/commercial/frontend-consumer-contract.md` listed it as
"fail-closed until the backend ships"; with these routes deployed, the console
leaves its "not available yet" state.

## What a campaign is

A price campaign is **not** a new pricing model. It is the DISCOUNT row in
`billing_coupons` that the household price preview, both checkouts and the RT-01
reservation lifecycle already evaluate, plus one lifecycle record in the new
table `billing_price_campaigns` (migration `0374_price_campaign_console`), joined
1:1 on `code`.

| Fact | Where it lives | Who reads it |
| --- | --- | --- |
| Percentage, UTC window, total limit, per-customer limit, active flag | `billing_coupons` (`discount_pct`, `starts_at`, `expires_at`, `max_redemptions`, `max_redemptions_per_user`, `active`) | Household quote, web checkout, household checkout, coupon redeem, reservations — unchanged code paths |
| Lifecycle, version, eligible plans and channels, wall-clock window and timezone, provider sync outcome, publish/revoke attribution | `billing_price_campaigns` | The console; plan/channel eligibility is also read by the quote and web checkout (below) |
| Usage | `billing_discount_reservations` | Console reads |
| Outcomes | `billing_coupon_redemptions` rows with `status = 'succeeded'` written by a provider-confirmed consumption | Console reads |

`billing_coupons.active` is true exactly while the campaign is `published`. So a
draft or a revoked campaign is refused by every checkout path through the
existing `inactive` check, with no new evaluation code.

## State machine

```
            create                publish (step-up,            revoke (step-up)
  (none) ─────────▶ draft ───────── provider ack) ───────▶ published ─────────▶ revoked
                      │                                                        (terminal)
                      └── sync (records provider ack or failure; stays draft)
```

- **draft**: coupon inactive. `sync` may push the provider coupon and record the
  result; it never publishes.
- **published**: coupon active. Reached only when the payment provider returned
  the coupon object checkout will attach. Immutable: the only change allowed is
  `revoke`. `sync` may re-record the provider state (for example after a
  provider-side deletion) without changing the version.
- **revoked**: coupon inactive. Terminal: publish, revoke and sync answer 409
  `campaign.invalid_transition`.

The console `status` is derived on every read from the lifecycle and the UTC
window, using one `now` for the whole response:

| lifecycle | window | `status` |
| --- | --- | --- |
| draft | any | `draft` |
| published | now < start | `scheduled` |
| published | start ≤ now < end | `active` |
| published | now ≥ end | `ended` |
| revoked | any | `revoked` |

An unknown lifecycle reads as `draft` (fails closed, matching the client's
adapter).

`version` starts at 1 and increases by one on publish and on revoke. Recording a
provider sync result does not change it, because it does not change what
anyone is charged.

## Authorization

Platform roles only; every check uses `decidePlatformCapability` from
`@aivo/security`, so impersonation tokens, customer roles and narrowed
permission bags are refused the same way as elsewhere. New entries (also in
`docs/platform-capability-matrix.md`, regenerated):

| Capability | Wire permission | Step-up | Baseline roles |
| --- | --- | --- | --- |
| `price_campaigns.read` | `price_campaigns:read` (new) | — | PLATFORM_ADMIN, FINANCE, MARKETING, SALES |
| `price_campaigns.draft` | `price_campaigns:draft` (new) | — | PLATFORM_ADMIN, FINANCE, MARKETING |
| `price_campaigns.publish` | `billing:manage` | `pricing:publish` | PLATFORM_ADMIN, FINANCE |
| `price_campaigns.revoke` | `billing:manage` | `pricing:publish` | PLATFORM_ADMIN, FINANCE |

Why this split: Marketing plans seasonal offers but held no billing authority,
so reading and drafting got their own permissions. Publishing and revoking change
what customers are charged, so they ride the `billing:manage` permission Finance
already holds for coupons, plus a fresh step-up grant. Sales gets read-only
access, as it already has for coupons.

`HIGH_RISK_OPERATIONS` gained `price_campaigns.publish` and
`price_campaigns.revoke` (permission `billing:manage`, scope `pricing:publish`).
The integrator replaced the original `config:update` with a dedicated
`pricing:publish` scope when merging, so a grant minted for a billing config
change cannot be replayed into a pricing change (identity-svc mints any scope
listed in `@aivo/security` `STEP_UP_SCOPES`; no table change was needed).

**Step-up.** billing-svc has a new `src/lib/step-up-internal.ts`, the same
pattern as admin-svc and integration-svc: it sends `x-step-up-token` to
identity-svc `/api/auth/step-up/verify-internal`, which consumes the grant
(single use) and binds it to the caller's subject, login session and role. When
identity's step-up flag is off it answers `skipped`; that is accepted, and the
audit row records `stepUp: "skipped"` instead of `"verified"`. Validation, the
version check and the state check all run before the step-up check, so a
mistake never burns a grant.

Per-record `capabilities` (what the console uses to show buttons) are the
caller's capabilities filtered by state: a draft offers `campaign.publish`; a
published campaign offers `campaign.revoke`, plus `campaign.publish` while its
provider sync is `failed` (the console shows "Retry provider sync" behind
`campaign.publish`); a revoked campaign offers nothing. The list response also
carries the caller's list-level `capabilities` (`campaign.draft`,
`campaign.publish`, `campaign.revoke`).

## Conventions on every write

- **Idempotency-Key is required.** Missing → 428 `idempotency_key_required`;
  malformed (not 16–128 of `A-Z a-z 0-9 . _ : -`) → 422
  `invalid_idempotency_key`. Keys are scoped to the operator and the route.
  Same key and same request (route, target id and canonical body) → the stored
  response, with `operation.replayed: true`. Same key and a different request →
  409 `idempotency_conflict`. Refusals (validation, conflict, step-up, provider
  failure) are never stored, so the key can be reused after fixing the cause.
  Snapshots are kept 24 hours.
- **Durable receipt.** Writes run through `@aivo/db` `runAdminOperation`: the
  state change, a hash-chained `admin_audit_log` row and an `operation_receipts`
  row commit in one transaction (platform-scoped, `tenant_id` null). If the audit
  write fails, the state change rolls back and the response is 503. The
  response carries `receipt` (from `toOperationReceiptWire`) and `operation`.
  `receipt.receiptPath` is admin-svc's platform receipt read.
- **Errors** carry a human sentence in `error` (the console shows it) and a
  machine `code`. Exceptions kept for compatibility: the step-up refusal and the
  503 use the platform's established literal bodies.
- **Fail closed.** Any store error on any route → 503
  `{"error":"temporarily_unavailable","code":"temporarily_unavailable","retryable":true}`.
  A list never comes back empty because the store could not be read.

## Routes

All payloads below were produced by the server (Fastify `inject` against the
real routes, Postgres 16, the Stripe test seam and a stub identity verifier).
Where a `campaign` object repeats one shown earlier, unchanged fields are
trimmed and marked.

### `GET /api/billing/admin/campaign-templates` — `price_campaigns.read`

Read-only catalogue the console starts drafts from. One first-charge template
per self-serve plan, plus one covering all of them. Every number is read from
`@aivo/billing-entitlements` (`listAmountCentsForPlan`, `PLAN_CATALOG_VERSION`);
no template proposes a discount amount or a date. The console reads `key`,
`name` and `description`; the other fields are additive.

200 (trimmed to one item):

```json
{
  "items": [
    {
      "key": "first_charge_pro",
      "name": "AIVO Pro first-charge offer",
      "description": "A percentage off the first charge at web and household checkout; renewals bill at list price. AIVO Pro lists at $39.99/month or $399.90/year per learner (plan catalog 2026-08-15.1).",
      "catalogVersion": "2026-08-15.1",
      "defaults": {
        "eligibility": { "planIds": ["pro"], "channels": ["web_checkout", "household_checkout"] },
        "duration": { "kind": "once", "months": null },
        "offerKinds": ["percent_off"]
      },
      "listPrices": [
        { "planId": "pro", "interval": "monthly", "amountMinor": 3999, "currency": "USD" },
        { "planId": "pro", "interval": "annual", "amountMinor": 39990, "currency": "USD" }
      ]
    }
  ],
  "readAt": "2026-11-02T13:36:52.223Z"
}
```

403 (SUPPORT):

```json
{
  "error": "You don't have permission to do this.",
  "code": "capability_required",
  "requiredCapability": "price_campaigns.read",
  "reason": "missing_permission"
}
```

### `POST /api/billing/admin/campaigns` — `price_campaigns.draft`

Body: the client's `CampaignDraftInput`, unchanged:
`{ name, templateKey, offer, code, eligibility:{planIds, channels}, window:{startsAt, endsAt, timezone}, limits:{maxRedemptions, maxPerCustomer}, duration:{kind, months} }`.

- `window.startsAt` / `endsAt` are wall-clock times (`YYYY-MM-DDTHH:mm[:ss]`) in
  `window.timezone` (an IANA name), which is what the console's
  `datetime-local` inputs send. An ISO instant with `Z` or an offset is also
  accepted. A wall-clock time that does not exist in that zone (the
  spring-forward gap) is refused; an ambiguous fall-back time resolves to its
  first occurrence.
- `code` is upper-cased; it must be unique across all coupons.
- Creates the `billing_coupons` row (`coupon_type 'DISCOUNT'`, `active false`)
  and the lifecycle record in one transaction.

422 codes: `invalid_body`, `invalid_name`, `unknown_template`, `invalid_offer`,
`offer_unsupported`, `invalid_code`, `invalid_eligibility`, `invalid_plan`,
`invalid_channel`, `channel_unsupported`, `invalid_window`, `invalid_timezone`,
`window_order`, `window_in_past`, `invalid_limit`, `duration_unsupported`. Each
has `field`. 409 `campaign.code_taken`.

201:

```json
{
  "campaign": {
    "id": "67270fde-20cf-4d82-ae7a-d75f496c4389",
    "version": 1,
    "name": "Thanksgiving week",
    "templateKey": "first_charge_pro",
    "status": "draft",
    "lifecycle": "draft",
    "providerSync": { "state": "pending", "error": null, "syncedAt": null, "provider": "stripe", "objectId": null, "attemptedAt": null },
    "offer": { "kind": "percent_off", "percentOff": 30 },
    "codes": { "mode": "public", "code": "TGMVZAZ3E4" },
    "eligibility": { "planIds": ["pro"], "channels": ["web_checkout", "household_checkout"], "currencies": ["USD"], "customerRestriction": "none" },
    "window": {
      "startsAt": "2026-11-01T00:00:00",
      "endsAt": "2026-11-30T23:59:00",
      "timezone": "America/New_York",
      "startsAtUtc": "2026-11-01T04:00:00.000Z",
      "endsAtUtc": "2026-12-01T04:59:00.000Z"
    },
    "limits": { "maxRedemptions": 500, "maxPerCustomer": 1 },
    "duration": { "kind": "once", "months": null },
    "usage": { "reserved": 0, "confirmed": 0, "released": 0, "expired": 0 },
    "outcomes": { "paidOrders": 0, "discountMinor": 0, "netRevenueMinor": 0, "currency": "USD" },
    "outcomesStatus": { "state": "reconciled" },
    "metricsAsOf": null,
    "capabilities": ["campaign.publish"],
    "createdBy": "5b3f0d2e-8c51-4f7a-9a64-2d0c1e7b9a10",
    "createdAt": "2026-11-02T13:36:52.318Z",
    "updatedAt": "2026-11-02T13:36:52.318Z",
    "publishedBy": null,
    "publishedAt": null,
    "revokedBy": null,
    "revokedAt": null,
    "revokeReason": null
  },
  "operation": {
    "operationId": "cb20c630-98b2-467c-a036-598433b8b27c",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/cb20c630-98b2-467c-a036-598433b8b27c"
  },
  "receipt": {
    "operationId": "cb20c630-98b2-467c-a036-598433b8b27c",
    "actionKey": "price_campaigns.draft",
    "actor": { "id": "5b3f0d2e-8c51-4f7a-9a64-2d0c1e7b9a10", "displayName": "Fran Finance" },
    "impersonator": null,
    "at": "2026-11-02T13:36:52.317Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "5b9b0f69-a867-418f-a0fb-4f3d152c74be",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": { "type": "price_campaign", "id": "67270fde-20cf-4d82-ae7a-d75f496c4389" },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/cb20c630-98b2-467c-a036-598433b8b27c"
  }
}
```

422 (fixed-amount offer):

```json
{
  "code": "offer_unsupported",
  "field": "offer.kind",
  "error": "Fixed-amount offers are not supported: checkout applies campaign discounts as a whole-number percentage."
}
```

428 (no key):

```json
{ "error": "An Idempotency-Key header is required.", "code": "idempotency_key_required" }
```

### `GET /api/billing/admin/campaigns` — `price_campaigns.read`

Query: `limit` 1–100 (default 50), `cursor` (opaque), `status` (one or a comma
list of `draft|scheduled|active|ended|revoked`, evaluated with the same `now` as
the rows). Keyset pagination over `(created_at, id)`, newest first, compared at
the database's microsecond precision. 422 `invalid_limit`, `invalid_cursor`,
`invalid_status`.

The response is `{ items, nextCursor, filters, capabilities, readAt, sourceAsOf }`.
The client's adapter reads `items`. `sourceAsOf` is the newest reservation or
ledger fact behind any item on the page (null when there is none); `readAt` is
when the server read it.

200 (`?limit=1`; the item is the published campaign, trimmed):

```json
{
  "items": [
    {
      "id": "67270fde-20cf-4d82-ae7a-d75f496c4389",
      "version": 2,
      "status": "active",
      "lifecycle": "published",
      "providerSync": { "state": "synced", "error": null, "syncedAt": "2026-11-02T13:36:52.554Z", "provider": "stripe", "objectId": "AIVO-DISC-TGMVZAZ3E4-30", "attemptedAt": "2026-11-02T13:36:52.554Z" },
      "capabilities": ["campaign.revoke"],
      "…": "other fields as in the 201 above"
    }
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMzozNjo1Mi4zMTg5NTRaIiwiaSI6IjY3MjcwZmRlLTIwY2YtNGQ4Mi1hZTdhLWQ3NWY0OTZjNDM4OSJ9",
  "filters": { "status": null },
  "capabilities": ["campaign.draft", "campaign.publish", "campaign.revoke"],
  "readAt": "2026-11-02T13:36:52.615Z",
  "sourceAsOf": null
}
```

422:

```json
{
  "error": "Unknown status: live.",
  "code": "invalid_status",
  "field": "status",
  "allowed": ["draft", "scheduled", "active", "ended", "revoked"]
}
```

### `GET /api/billing/admin/campaigns/:id` — `price_campaigns.read`

New; the client does not call it yet (see "Differences"). It is also the
recovery read after a lost write response. Returns `{ campaign, readAt, sourceAsOf }`.
An unknown or malformed id is a typed 404.

200 (trimmed): `{ "campaign": { "id": "67270fde-…", "version": 2, "status": "active", "…": "as in the list item" }, "readAt": "2026-11-02T13:36:52.628Z", "sourceAsOf": null }`

404:

```json
{ "error": "Price campaign not found.", "code": "campaign.not_found", "id": "1c9ee900-1110-42cf-8f04-245ee1b3e988" }
```

### `POST /api/billing/admin/campaigns/:id/publish` — `price_campaigns.publish` + step-up

Body `{ "expectedVersion": <int> }` (the client already sends this). Order:
validate → idempotency → load (404) → version (409 `VERSION_CONFLICT`) → state
(409 `campaign.invalid_transition` unless draft) → window not ended (409
`campaign.window_elapsed`) → step-up (401) → provider → commit.

The provider call is `ensureStripeCouponForDiscount(code, percentOff)`, the same
function checkout uses, so the object it reports is exactly the one checkout
attaches (`AIVO-DISC-<CODE>-<PCT>`, `duration: once`). Only a returned provider
object id counts as an acknowledgement. Then one transaction re-checks version
and state under a row lock, sets the lifecycle to `published`, increments the
version, records `synced`, and sets the coupon `active`.

If the provider fails, the campaign stays a draft at the same version; the
failure is recorded (`providerSync.state: "failed"`, `error`, `attemptedAt`, an
audit row and a receipt with `result: "error"`) and the response is 502
`campaign.provider_sync_failed` with the campaign and receipt.

200:

```json
{
  "campaign": {
    "id": "67270fde-20cf-4d82-ae7a-d75f496c4389",
    "version": 2,
    "status": "active",
    "lifecycle": "published",
    "providerSync": { "state": "synced", "error": null, "syncedAt": "2026-11-02T13:36:52.554Z", "provider": "stripe", "objectId": "AIVO-DISC-TGMVZAZ3E4-30", "attemptedAt": "2026-11-02T13:36:52.554Z" },
    "capabilities": ["campaign.revoke"],
    "updatedAt": "2026-11-02T13:36:52.554Z",
    "publishedBy": "5b3f0d2e-8c51-4f7a-9a64-2d0c1e7b9a10",
    "publishedAt": "2026-11-02T13:36:52.554Z",
    "…": "unchanged fields as in the 201 above"
  },
  "operation": { "operationId": "094562f5-3cf5-4146-a298-ef3bce87e586", "persistenceStatus": "committed", "auditStatus": "confirmed", "deliveryStatus": "none", "result": "ok", "receiptPath": "/api/admin-svc/platform/receipts/094562f5-3cf5-4146-a298-ef3bce87e586" },
  "receipt": {
    "operationId": "094562f5-3cf5-4146-a298-ef3bce87e586",
    "actionKey": "price_campaigns.publish",
    "actor": { "id": "5b3f0d2e-8c51-4f7a-9a64-2d0c1e7b9a10", "displayName": "Fran Finance" },
    "impersonator": null,
    "at": "2026-11-02T13:36:52.554Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "36b445b1-0be8-4fff-a3b7-3107b88758f7",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": { "type": "price_campaign", "id": "67270fde-20cf-4d82-ae7a-d75f496c4389" },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/094562f5-3cf5-4146-a298-ef3bce87e586"
  }
}
```

409 (stale version):

```json
{ "error": "This campaign changed since you loaded it.", "code": "VERSION_CONFLICT", "currentVersion": 1 }
```

401 (no step-up grant):

```json
{ "error": "step_up_required", "code": "step_up_required", "scope": "pricing:publish", "operation": "price_campaigns.publish" }
```

502 (provider failed; campaign trimmed):

```json
{
  "error": "The payment provider refused or did not answer: StripeConnectionError.",
  "code": "campaign.provider_sync_failed",
  "retryable": true,
  "campaign": {
    "id": "67270fde-20cf-4d82-ae7a-d75f496c4389",
    "version": 1,
    "status": "draft",
    "providerSync": { "state": "failed", "error": "The payment provider refused or did not answer: StripeConnectionError.", "syncedAt": null, "provider": "stripe", "objectId": null, "attemptedAt": "2026-11-02T13:36:52.451Z" },
    "…": "unchanged fields as in the 201 above"
  },
  "operation": { "operationId": "5d71aa82-3427-4b7c-8dcd-a5c6d391f303", "persistenceStatus": "committed", "auditStatus": "confirmed", "deliveryStatus": "none", "result": "error", "receiptPath": "/api/admin-svc/platform/receipts/5d71aa82-3427-4b7c-8dcd-a5c6d391f303" },
  "receipt": { "operationId": "5d71aa82-3427-4b7c-8dcd-a5c6d391f303", "actionKey": "price_campaigns.publish", "result": "error", "auditStatus": "confirmed", "auditRef": "40bd900b-df60-428c-9328-1306e3a77938", "…": "other receipt fields as above" }
}
```

### `POST /api/billing/admin/campaigns/:id/revoke` — `price_campaigns.revoke` + step-up

Body `{ "expectedVersion": <int>, "reason"?: <string ≤ 1000> }`. Only a
published campaign (scheduled, active or ended) can be revoked. One transaction
sets the lifecycle to `revoked`, increments the version, records who, when and
why, and sets the coupon inactive. The `reason` is stored on the campaign and
on the receipt.

Effect on customers: new quotes answer `inactive`; a reservation that has not
reached a checkout cannot be attached to one; checkout sessions **already
created** with the discount complete at the discounted price and are counted
(the RT-01 rule that a provider-confirmed payment is honoured). The provider
coupon object is left in place, because deleting it does not affect sessions
that already carry it, and checkout cannot attach it once the coupon row is
inactive. `providerSync` therefore keeps reading `synced` after a revoke: it
describes the provider object, not the lifecycle.

200 (campaign trimmed):

```json
{
  "campaign": {
    "id": "67270fde-20cf-4d82-ae7a-d75f496c4389",
    "version": 3,
    "status": "revoked",
    "lifecycle": "revoked",
    "capabilities": [],
    "revokedBy": "5b3f0d2e-8c51-4f7a-9a64-2d0c1e7b9a10",
    "revokedAt": "2026-11-02T13:36:52.674Z",
    "revokeReason": "Pricing error in the banner",
    "…": "unchanged fields as in the publish 200 above"
  },
  "operation": { "operationId": "a563b26f-20a6-4cfe-ac60-d89f7b65f565", "persistenceStatus": "committed", "auditStatus": "confirmed", "deliveryStatus": "none", "result": "ok", "receiptPath": "/api/admin-svc/platform/receipts/a563b26f-20a6-4cfe-ac60-d89f7b65f565" },
  "receipt": {
    "operationId": "a563b26f-20a6-4cfe-ac60-d89f7b65f565",
    "actionKey": "price_campaigns.revoke",
    "actor": { "id": "5b3f0d2e-8c51-4f7a-9a64-2d0c1e7b9a10", "displayName": "Fran Finance" },
    "impersonator": null,
    "at": "2026-11-02T13:36:52.674Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "0b091767-f508-4dda-a33c-dd511538c717",
    "reason": "Pricing error in the banner",
    "reference": null,
    "deliveryStatus": "none",
    "resource": { "type": "price_campaign", "id": "67270fde-20cf-4d82-ae7a-d75f496c4389" },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/a563b26f-20a6-4cfe-ac60-d89f7b65f565"
  }
}
```

409 (already revoked):

```json
{
  "error": "Only a published campaign can be revoked; this campaign is revoked.",
  "code": "campaign.invalid_transition",
  "from": "revoked",
  "to": "revoked"
}
```

### `POST /api/billing/admin/campaigns/:id/sync` — `price_campaigns.publish`

Body `{}` (what the client sends). No step-up: recording the provider state does
not change any price. Allowed on drafts and published campaigns; 409 on revoked.
Pushes the provider coupon the same way publish does and records the result
without changing the lifecycle or the version. Failure is 502
`campaign.provider_sync_failed` exactly as for publish.

200 (on a draft whose earlier publish failed; campaign trimmed):

```json
{
  "campaign": {
    "id": "67270fde-20cf-4d82-ae7a-d75f496c4389",
    "version": 1,
    "status": "draft",
    "providerSync": { "state": "synced", "error": null, "syncedAt": "2026-11-02T13:36:52.498Z", "provider": "stripe", "objectId": "AIVO-DISC-TGMVZAZ3E4-30", "attemptedAt": "2026-11-02T13:36:52.498Z" },
    "capabilities": ["campaign.publish"],
    "…": "unchanged fields as in the 201 above"
  },
  "operation": { "operationId": "b45d9a6d-f7da-4ffa-b530-af263c9ea96e", "persistenceStatus": "committed", "auditStatus": "confirmed", "deliveryStatus": "none", "result": "ok", "receiptPath": "/api/admin-svc/platform/receipts/b45d9a6d-f7da-4ffa-b530-af263c9ea96e" },
  "receipt": { "operationId": "b45d9a6d-f7da-4ffa-b530-af263c9ea96e", "actionKey": "price_campaigns.publish", "result": "ok", "auditStatus": "confirmed", "auditRef": "25f5236e-02f5-4708-aa72-e8d170b56f64", "…": "other receipt fields as above" }
}
```

409 (revoked):

```json
{
  "error": "A revoked campaign is not synced to the payment provider.",
  "code": "campaign.invalid_transition",
  "from": "revoked",
  "to": "synced"
}
```

## Usage and outcome figures

Read on every list and detail call; never from `billing_coupons.redemptions` or
redeem-call counts (RT-01).

- `usage.reserved`: reservations in `reserved` or `checkout_created` that have
  not passed `expires_at`.
- `usage.confirmed`: reservations in `consumed` (provider-confirmed payment).
- `usage.released`: reservations in `released` (the checkout expired or was
  abandoned).
- `usage.expired`: reservations in `expired`, plus live ones past `expires_at`
  that the sweep has not reached yet.
- `outcomes`: sums over `billing_coupon_redemptions` rows with `status
  'succeeded'`, `coupon_type 'DISCOUNT'`, and a `reservationId` in `details`
  (only `consumeReservationForSession` writes those). `paidOrders` is the row
  count, `discountMinor` the sum of the provider's `amount_discount`,
  `netRevenueMinor` the sum of the provider's `amount_total`. The webhook now
  also records `amount_total` (`amountTotalCents`) on that ledger row.
- `outcomes` is **null** when any confirmed order lacks a provider amount (rows
  written before this change, or a webhook without totals) or when currencies
  differ; `outcomesStatus` then says `incomplete` with `amounts_missing` or
  `mixed_currencies`. A partial sum is never shown as revenue.
- `metricsAsOf` (per campaign) and `sourceAsOf` (per response) are the time of
  the newest reservation or ledger fact used.

These are the amounts the provider confirmed at checkout completion. For a
checkout that starts a free trial, Stripe reports `amount_total` 0 at
completion and the discounted charge happens on the first invoice later; that
invoice is not reconciled here (see "Not done").

## Changes to existing checkout paths

All additive for callers; each is covered by a test.

1. **Plan and channel eligibility.** For a code that has a campaign row, the
   household quote (channel `household_checkout`) and the web checkout
   `POST /api/billing/checkout/session` (channel `web_checkout`) check the
   campaign's plans and channels. New reasons: `plan_not_eligible` and
   `channel_not_eligible` (quote `campaignEvaluation.reason`; web checkout 422
   `campaign.<reason>`). The web household UI falls back to the server's
   `explanation` for reasons it does not know. Codes without a campaign row
   behave exactly as before.
2. **Per-customer limit on the household checkout.** `reserveDiscount` now
   reads the coupon's `max_redemptions_per_user` when the caller does not pass
   one. The household checkout (which reserves from the signed snapshot) used to
   skip the per-customer cap entirely; it now answers 409
   `campaign.per_user_limit_reached`, which the household client already
   explains.
3. **Accurate refusal reason at reservation time.** When the atomic slot claim
   fails, the error now names the real reason (`inactive`, `not_active_yet`,
   `expired`) instead of always `exhausted`. A campaign revoked between quote and
   checkout therefore answers 409 `campaign.inactive`.
4. **Ledger amount.** The completed-checkout webhook passes `amount_total`; the
   consumed reservation and the ledger row record it as `amountTotalCents`.
5. **Legacy coupon DELETE.** `DELETE /api/billing/admin/coupons/:code` on a code
   owned by a price campaign answers 409 `coupon.managed_by_price_campaign` with
   `campaignId`. Otherwise it would switch the coupon off without step-up and
   leave the campaign reading "published".

## Differences from the client

| Client expectation | Server | Why |
| --- | --- | --- |
| `offer.kind: "amount_off"` | 422 `offer_unsupported` | Reservations, the provider coupon and the quote math all carry a percentage. Storing a fixed amount would promise a price checkout does not charge. |
| `duration.kind: "repeating"` or `"forever"` | 422 `duration_unsupported` | Campaign provider coupons are `duration: once` and the quote states renewals bill at list price (RT-02). |
| Channels `apple`, `google` | 422 `channel_unsupported`, at create rather than at publish | App-store prices come from Apple/Google offer codes, which billing-svc does not create. Refusing at create avoids storing an unpublishable draft. |
| `codes.mode: "bulk"` | Never returned; always `public` | Bulk campaign codes would need one coupon row per code under one campaign; not built. |
| `capabilities` may contain `campaign.exception.approve` | Never returned | No exception/approval workflow exists. |
| `window.startsAt` / `endsAt` | Wall-clock strings in `timezone` (as sent), plus additive `startsAtUtc` / `endsAtUtc` | The console renders these strings with the timezone beside them, so they must stay wall-clock. |
| Writes without `Idempotency-Key` | 428 `idempotency_key_required` | Required for new writes (handoff default rule 2, and this workstream's brief). `bffMutate` already supports `options.idempotencyKey`; `campaigns.ts` does not pass it yet. |
| Publish/revoke without a step-up grant | 401 `step_up_required` | Server step-up is required (integrator decision: backend and frontend ship together). `bffMutate` already turns this into `error: "step_up_required"`. |
| No detail route | `GET /campaigns/:id` added | Recovery read for writes and a detail read for the figures. Not in the BFF allowlist yet. |
| `providerSync.state: "not_required"` | Never returned | Every supported channel needs the provider coupon. |

Additive fields the client ignores today: `lifecycle`, `providerSync.provider`,
`providerSync.objectId`, `providerSync.attemptedAt`, `window.startsAtUtc`,
`window.endsAtUtc`, `outcomesStatus`, `metricsAsOf`, `createdBy`, `createdAt`,
`updatedAt`, `publishedBy`, `publishedAt`, `revokedBy`, `revokedAt`,
`revokeReason`, and on writes `operation` and `receipt`.

## Frontend work needed to use this (not done here: `apps/**` was out of scope)

1. Send `Idempotency-Key` on create, publish, revoke and sync (and reuse it when
   retrying an uncertain request).
2. Handle `step_up_required` on publish and revoke with the operation keys
   `price_campaigns.publish` and `price_campaigns.revoke`, then retry with
   `x-step-up-token`.
3. Send the revoke `reason` the confirm dialog already collects.
4. Allowlist `GET /api/billing/admin/campaigns/:param` if the detail read is used.
5. Marketing now holds `price_campaigns.read` and `.draft`, but the page is
   gated by the `coupons` console (`billing:read`), which Marketing does not
   hold, so Marketing cannot open the page until the console gate uses the new
   capability.
6. Drop the `amount_off`, repeating/forever and app-store options, or keep them
   and show the 422.

## Not done, and why

- **Legacy DISCOUNT coupons are not listed.** Codes created in the coupons
  console have no campaign row (no version, plans or channels). They stay in the
  coupons console, unrestricted, as before. Adopting them would need a decision
  on their plan/channel scope.
- **Editing a draft.** The client has no edit call. A wrong draft is left
  unpublished; a new one can be created with a different code.
- **Coupon redeem (`POST /api/billing/coupons/redeem`)** does not check plan or
  channel: it only reserves a slot, and both checkouts check eligibility before
  attaching the discount. A reservation for an ineligible plan simply expires.
- **Provider-invoice reconciliation.** Outcomes are the provider's amounts at
  checkout completion. A discounted first invoice after a trial is not matched
  back to the campaign, so trial checkouts contribute 0 to `netRevenueMinor` and
  `discountMinor`.
- **Provider coupon deletion on revoke.** Deliberately not done (see revoke).
- **Live Stripe.** Only the test seam (`setStripeClientForTests`) was used; no
  real provider was called.
- **OpenAPI / api-client regeneration.** The routes have no Fastify schemas yet,
  so the generated client does not list them.
- **Migration number.** Merged as `0374` (the integrator renumbered it from `0379` to keep the chain contiguous).

## Files

- `packages/db/drizzle/0374_price_campaign_console.sql`, its down file (which
  deactivates every campaign-owned coupon before dropping the table, so a
  rollback can only stop discounts, never widen them), `meta/_journal.json`,
  `down/destructive-exports.json`; schema `billingPriceCampaigns` in
  `packages/db/src/schema/billing.ts`.
- `packages/security`: permissions, capabilities, `HIGH_RISK_OPERATIONS`,
  matrix test; `docs/platform-capability-matrix.md` regenerated.
- `services/billing-svc/src/lib/price-campaigns.ts`, `src/lib/step-up-internal.ts`,
  `src/routes/price-campaigns.ts`, registration in `src/index.ts`; checkout-path
  changes in `src/lib/household-billing.ts`, `src/routes/plans.ts`,
  `src/lib/discount-reservations.ts`, `src/routes/webhooks.ts`,
  `src/routes/coupons.ts`, `src/routes/schemas.ts`.
- Tests: `services/billing-svc/tests/price-campaigns.test.ts`.

## Tests

`services/billing-svc/tests/price-campaigns.test.ts` (12 tests, real Postgres):
typed capability denials (no bearer, Support, Sales, Marketing, a district admin
with a smuggled permission bag, impersonation, an empty bag); every draft
refusal; create with timezone conversion and a receipt; the full lifecycle
(draft not applied by the quote → publish refused without step-up, with the key
reusable afterwards → stale version 409 without reaching the step-up verifier →
publish → quote applies it for Pro and answers `plan_not_eligible` for Premium →
replay returns the original → same key with a different body 409 → publish
again 409 → stale revoke 409 → revoke → quote answers `inactive` → a used grant
cannot publish another campaign → the legacy DELETE refused → audit rows in
order); provider failure recorded as failed (also when the provider returns no
id), then sync recorded without a version change, then publish; usage and
outcomes from the ledger only (a legacy "succeeded" row, a failed row and an
inflated counter are ignored; a missing amount makes outcomes null); the
household-path per-customer cap and the `inactive` reason after revoke; the
plan/channel gate; cursor pagination, status filter and typed 422/404; templates
equal to catalog prices; 503 on a store outage; window conversion including
both daylight-saving edges.

Commands and counts are in the workstream report.
