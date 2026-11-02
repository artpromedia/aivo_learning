# S1 — RT-08 sales workflow (admin-svc)

Round 2, workstream S1. Product decision 1 of [`backend-decisions-2026-11-02.md`](../backend-decisions-2026-11-02.md): the sales backend is built. This document is the published shape of every route the workflow added. Every payload below was produced by the route itself, captured from `services/admin-svc/tests/s1-sales-workflow.test.ts` running against Postgres 16 on 2026-11-02 (`S1_FIXTURE_DIR`). Long objects are trimmed by script where marked `… trimmed`; nothing was hand-written.

The client is `apps/platform-admin/src/lib/platform-api/commercial/deals.ts`. The five routes it calls now exist with the paths, methods and bodies it sends, and every field it parses is served. The workflow also needs four routes the client does not call yet (accept, authorize, request fulfillment, read one deal); they are listed under [Client changes needed](#client-changes-needed).

## What the workflow keeps apart

The client keeps five things apart, and so does the server:

| Thing | Where it lives | Written by |
|---|---|---|
| CRM lead status (`new` … `won`/`lost`) | `lead_submissions.status` | `PATCH /leads/:id/status` only. This workflow never reads or writes it. |
| Quote issue and acceptance | `sales_quotes.status` | issue, accept |
| Commercial authorization | `sales_orders.authorization_*` | authorize (Finance, step-up) |
| Fulfillment | `sales_fulfillment_steps` (one row per step) | the outbox worker, retry |
| Activation | `sales_orders.status = 'active'` | the worker, once every step is done |

A deal's `pipeline` reaches `closed_won` when the customer accepts a quote. That is not an authorization: the order stays `pending` and nothing is provisioned until Finance records payment or approved net terms.

## Roles, capabilities and step-up

Defined in `packages/security` (`platform-capabilities.ts`, `permissions.ts`, `platform.ts`); the pinned matrix test and the generated [`docs/platform-capability-matrix.md`](../../platform-capability-matrix.md) are updated.

| Capability | Wire permission | Roles | Step-up (HIGH_RISK_OPERATIONS key → scope) | Routes |
|---|---|---|---|---|
| `sales.read` | `sales:read` (new) | PLATFORM_ADMIN, SALES, FINANCE | — | the three reads |
| `sales.quote.create` | `sales:manage` (new) | PLATFORM_ADMIN, SALES | — | `POST /deals`, `POST /deals/:id/quotes` |
| `sales.quote.issue` | `sales:manage` | PLATFORM_ADMIN, SALES | `sales.quote.issue` → `quote:issue` (new scope) | `POST /quotes/:id/issue` |
| `sales.order.create` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /quotes/:id/accept` |
| `sales.order.authorize` | `billing:manage` | PLATFORM_ADMIN, FINANCE | `sales.order.authorize` → `order:authorize` (new scope) | `POST /orders/:id/authorize` |
| `sales.fulfillment.request` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /orders/:id/fulfillment` |
| `sales.fulfillment.retry` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /orders/:id/fulfillment/retry` |

- **Separation of duties.** Sales cannot authorize its own order (no `billing:manage`); Finance cannot draft or issue quotes (no `sales:manage`). Customer roles and impersonation tokens hold none of these.
- **Dedicated scopes.** `quote:issue` and `order:authorize` are new `StepUpScope`s, each used by exactly one operation, so a grant minted for one cannot be replayed into the other or into config, billing or access operations. identity-svc already accepts any scope in `STEP_UP_SCOPES`, so it needed no change; the grant is verified and consumed server-side through `/api/auth/step-up/verify-internal` (single use, bound to the operator and login session), as for WS1.
- **Validation runs before step-up**, so a typo never burns a grant, and a refused step-up happens before any write and never consumes an `Idempotency-Key`.
- **Denials.** 401 `missing_bearer_token` / `invalid_token`; 403 `{error:"forbidden", code:"capability_required", required_capability, reason}`; 401 `{error:"step_up_required", code:"step_up_required", scope, operation}`.

## Prices

The client sends offer references and seat counts only; the server prices every line. A line that carries `unitMinor`, `discountMinor`, `totalMinor`, `price`, `amount`, `amountMinor` or `unitPrice` is refused with 422 `client_price_refused`.

The only price source is the canonical catalog in `@aivo/billing-entitlements`:

- The offer is the catalog's `enterprise` plan (`PLAN_CATALOG.enterprise`, version `PLAN_CATALOG_VERSION` = `2026-08-15.1`). It is the only plan this workflow can fulfil (contract, seat pool, tenant entitlement). The consumer plans (Pro, Premium) are per-learner self-serve checkout prices and are not offered.
- The unit price is the enterprise per-seat monthly list rate. That number used to be a private constant in billing-svc `routes/seats.ts` (`PLAN_SEAT_RATE_CENTS`, used for MRR/ARR rollups). It moved unchanged to `@aivo/billing-entitlements` (`seat-rates.ts`, `SEAT_LIST_RATE_CENTS`) and billing-svc imports it, so there is one number. Enterprise is "Contact sales" in the plan catalog, so this list rate is the only enterprise seat price that exists in the code base; I did not invent another.
- A line's `totalMinor` is `unitMinor × seats × termMonths`. `termMonths` counts the months from `termStart` to the day after `termEnd`, and a remaining partial month counts as one (2027-08-01 → 2028-07-31 is 12).
- `discountMinor` is always 0 and `validation.requiresApproval` is always `false`. There is no discount-approval policy to apply, and inventing one was out of scope.
- When fulfillment creates the seat pool, the quoted unit price is written to `seat_pools.metadata.perSeatCents`, the override the MRR rollup already honours.

**Validation.** Structural problems are a 422 (below). Business-rule problems are saved on the revision as `validation.issues` with `ok: false`, and such a revision cannot be issued: `term_start_in_past`, `term_exceeds_provisioning_limit` (the term ends more than 3650 days out, which billing's provisioning write refuses) and `total_out_of_range`. Issue re-prices the draft against the catalog as it is at that moment; if the price digest no longer matches it is a 409 `quote_validation_stale`.

## State machines

**Deal `pipeline`** (server-owned; no route sets it directly):

```
discovery ──(first revision saved)──▶ quoting ──(revision issued)──▶ negotiation ──(quote accepted)──▶ closed_won
                                        ▲                                │
                                        └──────(new revision saved)──────┘
```

`closed_lost` is in the enum and the database, but no route sets it yet (see Not done). One lead has at most one deal that is not `closed_lost` (unique index).

**Quote `status`** (enforced by the `sales_quotes_guard` trigger as well as the routes):

```
draft ──issue──▶ issued ──accept──▶ accepted
  │                │
  │                ├──(new revision saved)──▶ superseded
  │                └──(30 days after issue)──▶ expired
  └──(new revision saved)──▶ superseded
```

- Saving a revision supersedes every open (`draft` or `issued`) revision of the deal; an issued one already past its expiry is recorded as `expired` instead.
- An issued quote expires 30 days after issue (`QUOTE_VALIDITY_DAYS`). Reads show it as `expired` from that moment, before any write records it.
- Once a quote leaves `draft`, its priced content (lines, totals, term, billing, net terms, PO reference, validation, catalog version, digest, issue fields) cannot change and the row cannot be deleted. The trigger refuses it in the database, so this holds for any writer, not just these routes.

**Order `status`**:

```
pending ──authorize──▶ commercially_authorized ──request fulfillment──▶ provisioning ──every step done──▶ active
                                                                          ▲      │
                                                                  retry   │      └──a step failed──▶ partially_failed
                                                                          └─────────────────────────────────┘
```

- A CHECK constraint (`sales_orders_authorized_before_fulfillment_check`) makes it impossible for an order to be in any status other than `pending`, `cancelled` or `expired` without a recorded authorization, and a trigger refuses any fulfillment step row for an order without one. Capacity cannot be minted before commercial authorization, even by a buggy writer.
- `suspended`, `expired` and `cancelled` are in the enum and the database; no route sets them yet (see Not done).

**Fulfillment step `state`** — one row per step, each with its own `state`, `attempts`, `errorCode`, `error`, `retryable`, `outcome` and `generation`:

```
pending ──ok──▶ done
   │
   ├──transient failure, attempts < 5──▶ pending (error kept, the outbox retries with backoff)
   └──permanent failure, or 5th transient failure──▶ failed ──retry (new generation)──▶ pending
```

## Fulfillment

`POST /orders/:id/fulfillment` creates the five step rows and enqueues the first steps on the admin-svc transactional outbox (`adaptive_event_outbox`, event `sales.fulfillment.step`) in the same transaction as the order change, the audit row and the receipt. The admin-svc outbox drain runs each step. When a step finishes, its dependents are enqueued in the same transaction that records it done, so a crash cannot lose a step.

| Step | Waits for | What it does (reused mechanism) |
|---|---|---|
| `contract` | — | admin-svc, one transaction: inserts an `enterprise_contracts` row for the customer tenant (seat model, the order's seats and term, `contract_ref` = order reference) and links it on the order. |
| `collaboration_limits` | `contract` | Done once the contract's per-learner limits are provisioned through the existing, step-up-gated `PUT /enterprise-contracts/:contractId/collaboration-limits` (WS1). Enterprise limits are never defaulted (spec §16) and the quote does not carry them, so the step fails with `collaboration_limits_not_provisioned` (retryable) until an operator sets them, and is then retried alone. |
| `seat_pool` | — | billing-svc `POST /api/billing/internal/seat-pools/:tenantId/provision` (new, service identity only, keyed on the order id): creates the tenant's pool with `total = seats` and the quoted per-seat price. |
| `entitlements` | `seat_pool` | billing-svc `POST /api/billing/internal/pilots/provision`, the existing tenant-entitlement write (licensing tier, `tenants.seat_limit`, ACTIVE `enterprise` subscription to the end of the term). Idempotent on (tenant, coupon code); the code is `SO-<order id>`. |
| `deployment` | `contract` | admin-svc, one transaction: the tenant's school deployment (F7 `createDeployment`), linked to the contract, with the lead's contact as the school contact. An active deployment for the tenant is reused. |

**Idempotency per step.** Every outbox row carries `(orderId, step, generation)`. The worker locks the step row; a row for a finished step, or one whose generation a retry has replaced, is a no-op. billing-svc's writes are idempotent on the order id, so a redelivery after a crash between the call and the outcome write cannot provision twice. A dead-lettered row of a failed step that is replayed from elsewhere (for example the receipt retry) is refused; a failed step runs again only through `fulfillment/retry`.

**Failures.** A transient billing failure (network, 429, 5xx) keeps the step `pending` with its error while the outbox retries, up to 5 attempts; then the step is `failed` and `retryable`. A 400 from billing is a bug, not something a retry can fix, so it is `failed` and not retryable. The order is `partially_failed` while any step is failed.

**Retry.** `POST /orders/:id/fulfillment/retry {step}` moves exactly that step from `failed` to `pending` under a new generation and enqueues it. It never touches completed steps (the test proves the seat-pool billing call is not repeated), and refuses a step whose dependencies are not done (`step_blocked`).

**Calls between services.** admin-svc calls billing-svc with `callInternalService` (`x-service-token`, `x-internal-service: admin-svc`, audience `billing-svc`), as `school-deployments` already does. The new billing route refuses a human bearer: only the order's `seat_pool` step mints the pool. Expansion and renewal are refused (409 `tenant_already_contracted` at request time, `seat_pool_already_provisioned` in billing).

## Receipts, idempotency and conventions

- Every mutation runs through `runAdminOperation` (`packages/db`): the state change, a hash-chained `admin_audit_log` row and an `operation_receipts` row commit in one transaction. If the audit append fails, nothing is written and the route answers `503 {code:"temporarily_unavailable", retryable:true, persisted:false}`.
- Every mutation returns the existing body plus `operation` (`{operationId, persistenceStatus, auditStatus, deliveryStatus, result, receiptPath}`) and `receipt` (`toOperationReceiptWire`, Addendum C1–C9 shape). `receipt.actor.displayName` is a name, never an id.
- Deal, quote and authorization receipts are platform-scoped (`tenant_id` NULL; the customer tenant may not exist yet). Fulfillment request and retry receipts are scoped to the customer tenant, so the district sees its order being provisioned, attributed to the operator by name, and the receipt's `deliveryStatus` reflects the queued steps. `receiptPath` is always `/api/admin-svc/platform/receipts/:operationId`.
- **Idempotency-Key** on every mutation, scoped to the operator, kept 24 hours. The same key with the same body returns the original response with `operation.replayed: true`; the same key with a different body is 409 `idempotency_key_reused`. A replay is answered before the step-up check, so it needs no new grant.
- **Versions.** Quote writes require `expectedVersion` (the deal version the client read; the client already sends it). A stale one is 409 `version_conflict {currentVersion, expectedVersion}`. Issue accepts an optional `expectedVersion`.
- **Reads** return `readAt`, are sent with `cache-control: no-store`, and answer 503 `temporarily_unavailable` when the store cannot be read (never `200 []`). The lead's deal list uses an opaque keyset cursor over `(created_at, id)`, newest first.
- **Errors.** 404 `{error:"not_found", code, message}` with `lead_not_found`, `deal_not_found`, `quote_not_found`, `order_not_found`; 409 `{error:"conflict", code, message, …}`; 422 `{error:"validation", code, field, message}`.
- **No learner data.** Deals hold organizations and the lead's contact only. Recipients are stored as `{name, kind}` and nothing else. Partner inventory is four counts read from the seat pool.

## Routes

All routes are in the admin-svc platform namespace (`requirePlatformActor`), under `/api/admin-svc`. The platform-admin BFF path is `/api/bff/admin/api/admin-svc/…`.

### `GET /leads/:leadId/deals` — `sales.read`

The client's `listDealsForLead`. Query: `limit` (1–50, default 20), `cursor` (opaque, from `nextCursor`). Response `{items: Deal[], nextCursor, limit, readAt}`, newest first. Each deal is the full `Deal` the client parses, with its quote revisions (newest first), its order, its last 50 history events from the audit log and the caller's `capabilities` (the ones the caller holds **and** the deal's state allows).

Errors: 401; 403 `capability_required`; 404 `lead_not_found`; 422 `invalid_limit`, `invalid_cursor`; 503 `temporarily_unavailable`.

200 (two deals on the page; the second and its older history trimmed):

HTTP 200

```json
{
  "items": [
    {
      "id": "4c26c2c6-ab2a-46ed-ad4c-a47c0b4a2e6c",
      "leadId": "d8443b57-5020-49c5-88f1-f7e6dfcb62cf",
      "version": 1,
      "salesOwner": {
        "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
        "name": "Sam Seller"
      },
      "contractingOrganization": "Isolation A",
      "payer": "Isolation A",
      "recipients": [
        {
          "kind": "district",
          "name": "Isolation A"
        }
      ],
      "pipeline": "discovery",
      "quotes": [],
      "order": null,
      "history": [
        {
          "at": "2026-11-02T14:04:02.614Z",
          "actor": "Sam Seller",
          "event": "sales.deal.opened"
        }
      ],
      "capabilities": [
        "sales.quote.create"
      ],
      "createdAt": "2026-11-02T14:04:02.613Z",
      "updatedAt": "2026-11-02T14:04:02.613Z"
    },
    "… 1 more deal(s) trimmed"
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxNDowMzowMi42NTBaIiwiaWQiOiJjN2Q2ZjgxYi1iZGY1LTRmYjUtODg5Yy1kMmFkOTUxMzg5OTcifQ",
  "limit": 2,
  "readAt": "2026-11-02T14:04:02.669Z"
}
```

404:

HTTP 404

```json
{
  "error": "not_found",
  "code": "lead_not_found",
  "message": "lead not found"
}
```

503 (store unreachable):

HTTP 503

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

### `GET /deals/:dealId` — `sales.read`

Not called by the client yet. The recovery read for any deal write: `{deal, readAt}`, the same `Deal` shape. Errors: 401, 403, 404 `deal_not_found`, 503.

200 (an active order; history trimmed):

HTTP 200

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 5,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "closed_won",
    "quotes": [
      {
        "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 400,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 4800000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 4800000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": "PO-7781",
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:03:59.127Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
        "issuedAt": "2026-11-02T14:03:59.127Z",
        "acceptedAt": "2026-11-02T14:03:59.252Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "createdAt": "2026-11-02T14:03:58.975Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "31ff0448-8aab-49be-97de-a9db760b4836",
      "reference": "SO-54EB7224A3",
      "quoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
      "status": "active",
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:03:59.336Z",
        "reference": "NET30-APPROVAL-12"
      },
      "fulfillment": [
        {
          "step": "contract",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "created": true,
            "contractId": "adfdbf90-f958-4aff-92b9-215e4829b7de"
          },
          "completedAt": "2026-11-02T14:03:59.722Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 2,
          "outcome": {
            "contractId": "adfdbf90-f958-4aff-92b9-215e4829b7de",
            "operationId": "e35de1b0-81ca-47cc-9fd3-2843a80b9415",
            "provisionedAt": "2026-11-02T14:04:00.932Z"
          },
          "completedAt": "2026-11-02T14:04:01.053Z"
        },
        {
          "step": "seat_pool",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "poolTotal": 400,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:03:59.806Z"
        },
        {
          "step": "entitlements",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 2,
          "outcome": {
            "expiresAt": "2028-08-01T14:04:00.740Z",
            "seatLimit": 400,
            "couponCode": "SO-31FF04488AAB49BE97DEA9DB760B4836",
            "provisioned": true,
            "durationDays": 638
          },
          "completedAt": "2026-11-02T14:04:00.729Z"
        },
        {
          "step": "deployment",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "reused": false,
            "deploymentId": "782e094d-96bc-4395-8290-c3931a5894ef"
          },
          "completedAt": "2026-11-02T14:04:00.025Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "838d413e-4658-452d-aaf6-524e635d252f",
      "enterpriseContractId": "adfdbf90-f958-4aff-92b9-215e4829b7de",
      "fulfillmentRequestedAt": "2026-11-02T14:03:59.396Z",
      "activatedAt": "2026-11-02T14:04:01.053Z",
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:04:01.065Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      {
        "at": "2026-11-02T14:04:00.977Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.retried"
      },
      "… 14 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.252Z"
  },
  "readAt": "2026-11-02T14:04:01.105Z"
}
```

404:

HTTP 404

```json
{
  "error": "not_found",
  "code": "deal_not_found",
  "message": "deal not found"
}
```

### `GET /sales/price-options` — `sales.read`

The client's `listPriceOptions`. Response `{items: PriceOption[], catalogVersion, readAt}`. An empty catalog is a 503, never `200 []`. Errors: 401, 403, 503.

200:

HTTP 200

```json
{
  "items": [
    {
      "offerId": "enterprise",
      "offerVersion": "2026-08-15.1",
      "label": "AIVO Enterprise — per seat, per month",
      "unitMinor": 1000,
      "currency": "USD",
      "minSeats": 1,
      "interval": "month",
      "priceSource": "@aivo/billing-entitlements SEAT_LIST_RATE_CENTS.enterprise"
    }
  ],
  "catalogVersion": "2026-08-15.1",
  "readAt": "2026-11-02T14:03:58.832Z"
}
```

403 (MARKETING):

HTTP 403

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "sales.read",
  "reason": "missing_permission"
}
```

### `POST /deals` — `sales.quote.create`

The client's `createDealFromLead`, body `{leadId}`. Optional, additive: `contractingOrganization`, `payer` (strings, ≤255; both default to the lead's company, else the lead's name) and `recipients` (≤20 of `{name, kind: district|school|partner_beneficiary}`; default one recipient, `partner_beneficiary` for a `partner` lead, else `district`). The sales owner is the lead's owner, else the caller. Response 201 `{deal, operation, receipt}`.

Errors: 401; 403; 404 `lead_not_found`; 409 `deal_already_open {dealId}`, `lead_lost`, `idempotency_key_reused`; 422 `invalid_lead_id`, `invalid_contracting_organization`, `invalid_payer`, `invalid_recipients`; 503 (`persisted:false` when the write rolled back).

201:

HTTP 201

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 1,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "discovery",
    "quotes": [],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:03:58.858Z",
        "actor": "Sam Seller",
        "event": "sales.deal.opened"
      }
    ],
    "capabilities": [
      "sales.quote.create"
    ],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:58.858Z"
  },
  "operation": {
    "operationId": "76797b7f-fba2-4eef-b4ce-1ea999c31c52",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/76797b7f-fba2-4eef-b4ce-1ea999c31c52"
  },
  "receipt": {
    "operationId": "76797b7f-fba2-4eef-b4ce-1ea999c31c52",
    "actionKey": "sales.deal.create",
    "actor": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:03:58.858Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "fda1ce7b-1019-4011-ac4f-ac1c335b875b",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_deal",
      "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/76797b7f-fba2-4eef-b4ce-1ea999c31c52"
  }
}
```

409:

HTTP 409

```json
{
  "error": "conflict",
  "code": "deal_already_open",
  "message": "This lead already has an open deal.",
  "dealId": "f2e6ee61-3a7b-416c-9284-4addc6fd9541"
}
```

503 (the audit append failed; no deal was written):

HTTP 503

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true,
  "persisted": false
}
```

### `POST /deals/:dealId/quotes` — `sales.quote.create`

The client's `createQuoteRevision`, body `QuoteDraftInput`: `{expectedVersion, lines:[{offerId, offerVersion, seats}], termStart, termEnd, billing, netTermsDays, poReference}`. Dates are `YYYY-MM-DD`; `netTermsDays` is required (1–120) for `invoice_net_terms` and must be null for `card`; 1–10 lines, one per offer, seats 1–1,000,000. The server prices the revision, supersedes every open revision and bumps the deal version. Response 201 `{deal, quote, operation, receipt}`.

Errors: 401; 403; 404 `deal_not_found`; 409 `version_conflict {currentVersion, expectedVersion}`, `deal_closed`, `offer_version_stale {offerId, currentVersion}`, `idempotency_key_reused`; 422 `invalid_expected_version`, `invalid_lines`, `invalid_seats`, `duplicate_line`, `client_price_refused`, `unknown_offer`, `invalid_term`, `invalid_billing`, `invalid_net_terms`, `invalid_po_reference`; 503.

201 (the deal's copy of the quote trimmed; it equals `quote`):

HTTP 201

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 2,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "quoting",
    "quotes": [
      "… same object as `quote` (trimmed)"
    ],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:03:58.910Z",
        "actor": "Sam Seller",
        "event": "sales.quote.revision_saved"
      },
      {
        "at": "2026-11-02T14:03:58.859Z",
        "actor": "Sam Seller",
        "event": "sales.deal.opened"
      }
    ],
    "capabilities": [
      "sales.quote.create",
      "sales.quote.issue"
    ],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:58.910Z"
  },
  "quote": {
    "id": "082903cb-dd72-4d5f-8582-941e7e6d6a9c",
    "revision": 1,
    "status": "draft",
    "lines": [
      {
        "label": "AIVO Enterprise — per seat, per month",
        "seats": 500,
        "offerId": "enterprise",
        "unitMinor": 1000,
        "termMonths": 12,
        "totalMinor": 6000000,
        "offerVersion": "2026-08-15.1",
        "discountMinor": 0
      }
    ],
    "currency": "USD",
    "totalMinor": 6000000,
    "termStart": "2027-08-01",
    "termEnd": "2028-07-31",
    "billing": "invoice_net_terms",
    "netTermsDays": 30,
    "poReference": null,
    "validation": {
      "ok": true,
      "issues": [],
      "requiresApproval": false
    },
    "expiresAt": null,
    "catalogVersion": "2026-08-15.1",
    "priceDigest": "2e8cc116e54baffa5e01325637cce9952ec7c2579f0936eaeb7a16e27a531c0c",
    "issuedAt": null,
    "acceptedAt": null,
    "customerSignatory": null,
    "supersededByQuoteId": null,
    "createdAt": "2026-11-02T14:03:58.910Z"
  },
  "operation": {
    "operationId": "074a7c72-eee4-4f97-a386-c8e5b21d1475",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/074a7c72-eee4-4f97-a386-c8e5b21d1475"
  },
  "receipt": {
    "operationId": "074a7c72-eee4-4f97-a386-c8e5b21d1475",
    "actionKey": "sales.quote.create",
    "actor": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:03:58.910Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "8dedc801-ec83-45b2-b66a-9e7cc06bc5b1",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_quote",
      "id": "082903cb-dd72-4d5f-8582-941e7e6d6a9c"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/074a7c72-eee4-4f97-a386-c8e5b21d1475"
  }
}
```

409:

HTTP 409

```json
{
  "error": "conflict",
  "message": "The deal changed since you read it.",
  "code": "version_conflict",
  "currentVersion": 2,
  "expectedVersion": 1
}
```

422:

HTTP 422

```json
{
  "error": "validation",
  "code": "client_price_refused",
  "field": "lines[0].unitMinor",
  "message": "prices are calculated by the server; send offerId, offerVersion and seats only"
}
```

### `POST /quotes/:quoteId/issue` — `sales.quote.issue` + step-up `quote:issue`

The client's `issueQuote`, body `{}` (optional `expectedVersion`). Requires a draft that passed validation, re-prices it against the current catalog, then needs a fresh step-up grant (`x-step-up-token`, operation `sales.quote.issue`). The quote becomes `issued`, expires 30 days later and is immutable; the deal moves to `negotiation`. Response 200 `{deal, quote, operation, receipt}`.

Errors: 401 `step_up_required`; 403; 404 `quote_not_found`; 409 `quote_not_draft {status}`, `quote_not_valid {issues}`, `quote_validation_stale`, `quote_requires_approval`, `deal_closed`, `version_conflict`, `idempotency_key_reused`; 422 `invalid_expected_version`; 503.

200 (sent with an `Idempotency-Key`; the deal's copy of the quote trimmed):

HTTP 200

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 4,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "negotiation",
    "quotes": [
      "… same object as `quote` (trimmed)",
      {
        "id": "082903cb-dd72-4d5f-8582-941e7e6d6a9c",
        "revision": 1,
        "status": "superseded",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 500,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 6000000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 6000000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": null,
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "2e8cc116e54baffa5e01325637cce9952ec7c2579f0936eaeb7a16e27a531c0c",
        "issuedAt": null,
        "acceptedAt": null,
        "customerSignatory": null,
        "supersededByQuoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "createdAt": "2026-11-02T14:03:58.910Z"
      }
    ],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:03:59.127Z",
        "actor": "Sam Seller",
        "event": "sales.quote.issued"
      },
      {
        "at": "2026-11-02T14:03:58.975Z",
        "actor": "Sam Seller",
        "event": "sales.quote.revision_saved"
      },
      "… 2 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.quote.create",
      "sales.order.create"
    ],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.127Z"
  },
  "quote": {
    "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
    "revision": 2,
    "status": "issued",
    "lines": [
      {
        "label": "AIVO Enterprise — per seat, per month",
        "seats": 400,
        "offerId": "enterprise",
        "unitMinor": 1000,
        "termMonths": 12,
        "totalMinor": 4800000,
        "offerVersion": "2026-08-15.1",
        "discountMinor": 0
      }
    ],
    "currency": "USD",
    "totalMinor": 4800000,
    "termStart": "2027-08-01",
    "termEnd": "2028-07-31",
    "billing": "invoice_net_terms",
    "netTermsDays": 30,
    "poReference": "PO-7781",
    "validation": {
      "ok": true,
      "issues": [],
      "requiresApproval": false
    },
    "expiresAt": "2026-12-02T14:03:59.127Z",
    "catalogVersion": "2026-08-15.1",
    "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
    "issuedAt": "2026-11-02T14:03:59.127Z",
    "acceptedAt": null,
    "customerSignatory": null,
    "supersededByQuoteId": null,
    "createdAt": "2026-11-02T14:03:58.975Z"
  },
  "operation": {
    "operationId": "308d22b7-9533-41b5-9be7-ba0603264069",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/308d22b7-9533-41b5-9be7-ba0603264069"
  },
  "receipt": {
    "operationId": "308d22b7-9533-41b5-9be7-ba0603264069",
    "actionKey": "sales.quote.issue",
    "actor": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:03:59.127Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "89d5c5ca-3513-4d81-af08-618821d0da57",
    "reason": null,
    "reference": "PO-7781",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_quote",
      "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/308d22b7-9533-41b5-9be7-ba0603264069"
  }
}
```

401:

HTTP 401

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "quote:issue",
  "operation": "sales.quote.issue"
}
```

409 (prices changed since the draft was saved):

HTTP 409

```json
{
  "error": "conflict",
  "code": "quote_validation_stale",
  "message": "Prices changed since this revision was saved; save a new revision.",
  "catalogVersion": "2026-08-15.1"
}
```

409 (same `Idempotency-Key`, different body):

HTTP 409

```json
{
  "error": "conflict",
  "code": "idempotency_key_reused",
  "message": "This Idempotency-Key was already used for a different request."
}
```

### `POST /quotes/:quoteId/accept` — `sales.order.create`

Not called by the client yet. Records the customer's acceptance of an issued, unexpired quote and opens the order in the same transaction. Body `{customerSignatory (1–255, required), acceptanceReference? (≤128, e.g. the signed document's id)}`. The quote becomes `accepted`, the deal `closed_won`, and the order `pending` with no authorization and no fulfillment. The lead's CRM status does not change. Response 201 `{deal, quote, order, operation, receipt}`.

Errors: 401; 403; 404 `quote_not_found`; 409 `quote_not_issued`, `quote_expired`, `quote_superseded`, `quote_already_accepted`, `order_exists`, `idempotency_key_reused`; 422 `customer_signatory_required`, `invalid_acceptance_reference`; 503.

201 (the copies of the quote and order trimmed; they equal the deal's):

HTTP 201

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 5,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "closed_won",
    "quotes": [
      {
        "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 400,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 4800000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 4800000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": "PO-7781",
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:03:59.127Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
        "issuedAt": "2026-11-02T14:03:59.127Z",
        "acceptedAt": "2026-11-02T14:03:59.252Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "createdAt": "2026-11-02T14:03:58.975Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "31ff0448-8aab-49be-97de-a9db760b4836",
      "reference": "SO-54EB7224A3",
      "quoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
      "status": "pending",
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": null,
        "at": null,
        "reference": null
      },
      "fulfillment": [],
      "partnerInventory": null,
      "customerTenantId": null,
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": null,
      "activatedAt": null,
      "version": 1
    },
    "history": [
      {
        "at": "2026-11-02T14:03:59.252Z",
        "actor": "Sam Seller",
        "event": "sales.order.opened"
      },
      {
        "at": "2026-11-02T14:03:59.139Z",
        "actor": "Sam Seller",
        "event": "sales.quote.issued"
      },
      "… 3 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.252Z"
  },
  "quote": "… same object as deal.quotes[0] (trimmed)",
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "65013b00-1951-471a-921b-9a90ca4188fb",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/65013b00-1951-471a-921b-9a90ca4188fb"
  },
  "receipt": {
    "operationId": "65013b00-1951-471a-921b-9a90ca4188fb",
    "actionKey": "sales.order.create",
    "actor": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:03:59.252Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "0d4c2dbc-8dd7-4db0-8dab-68e7933f4be7",
    "reason": null,
    "reference": "DOCUSIGN-55",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "31ff0448-8aab-49be-97de-a9db760b4836"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/65013b00-1951-471a-921b-9a90ca4188fb"
  }
}
```

404:

HTTP 404

```json
{
  "error": "not_found",
  "code": "quote_not_found",
  "message": "quote not found"
}
```

### `POST /orders/:orderId/authorize` — `sales.order.authorize` + step-up `order:authorize`

Not called by the client yet. Commercial authorization. Body `{kind: "payment" | "net_terms", reference (1–128, the payment or approval reference), note? (≤1000)}`. `net_terms` is only valid on an order quoted for `invoice_net_terms`. Needs a fresh step-up grant (operation `sales.order.authorize`). The order becomes `commercially_authorized` and records `authorization {kind, at, reference}`. The receipt carries `reason` = note and `reference`. Response 200 `{deal, order, operation, receipt}`.

Errors: 401 `step_up_required`; 403 (Sales holds no `billing:manage`); 404 `order_not_found`; 409 `order_not_pending {status}`, `idempotency_key_reused`; 422 `invalid_authorization_kind`, `reference_required`, `invalid_note`, `authorization_kind_mismatch`; 503.

200 (the copy of the order trimmed):

HTTP 200

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 5,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "closed_won",
    "quotes": [
      {
        "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 400,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 4800000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 4800000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": "PO-7781",
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:03:59.127Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
        "issuedAt": "2026-11-02T14:03:59.127Z",
        "acceptedAt": "2026-11-02T14:03:59.252Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "createdAt": "2026-11-02T14:03:58.975Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "31ff0448-8aab-49be-97de-a9db760b4836",
      "reference": "SO-54EB7224A3",
      "quoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
      "status": "commercially_authorized",
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:03:59.336Z",
        "reference": "NET30-APPROVAL-12"
      },
      "fulfillment": [],
      "partnerInventory": null,
      "customerTenantId": null,
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": null,
      "activatedAt": null,
      "version": 2
    },
    "history": [
      {
        "at": "2026-11-02T14:03:59.336Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      {
        "at": "2026-11-02T14:03:59.253Z",
        "actor": "Sam Seller",
        "event": "sales.order.opened"
      },
      "… 4 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.252Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "adf7f099-eb78-4209-9d30-1116d466ff18",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/adf7f099-eb78-4209-9d30-1116d466ff18"
  },
  "receipt": {
    "operationId": "adf7f099-eb78-4209-9d30-1116d466ff18",
    "actionKey": "sales.order.authorize",
    "actor": {
      "id": "255d3977-309d-4c13-b324-358d2493ee8f",
      "displayName": "Fran Finance"
    },
    "impersonator": null,
    "at": "2026-11-02T14:03:59.336Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "c4a48ef7-8578-43bb-b463-a7491b1ac2eb",
    "reason": "Net 30 approved by finance",
    "reference": "NET30-APPROVAL-12",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "31ff0448-8aab-49be-97de-a9db760b4836"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/adf7f099-eb78-4209-9d30-1116d466ff18"
  }
}
```

401:

HTTP 401

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "order:authorize",
  "operation": "sales.order.authorize"
}
```

403 (SALES):

HTTP 403

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "sales.order.authorize",
  "reason": "missing_permission"
}
```

409:

HTTP 409

```json
{
  "error": "conflict",
  "code": "order_not_pending",
  "message": "Order SO-54EB7224A3 is commercially_authorized; only a pending order can be authorized.",
  "status": "commercially_authorized"
}
```

422:

HTTP 422

```json
{
  "error": "validation",
  "code": "authorization_kind_mismatch",
  "field": "kind",
  "message": "net terms can only authorize an order quoted for invoice billing"
}
```

### `POST /orders/:orderId/fulfillment` — `sales.fulfillment.request`

Not called by the client yet. Body `{tenantId}`: the provisioned customer tenant. Requires a commercially authorized order and a tenant with no active/pilot/grace enterprise contract and no seat capacity. Creates the five steps, enqueues `contract` and `seat_pool`, and moves the order to `provisioning`. Response 202 `{deal, order, operation, receipt}`; the receipt is scoped to the customer tenant and its `deliveryStatus` is `queued`.

Errors: 401; 403; 404 `order_not_found`; 409 `order_not_authorized`, `fulfillment_already_requested`, `order_not_fulfillable`, `tenant_already_contracted {contractId, seatPoolTotal}`, `idempotency_key_reused`; 422 `invalid_tenant_id`, `unknown_tenant`; 503.

202 (the copy of the order trimmed):

HTTP 202

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 5,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "closed_won",
    "quotes": [
      {
        "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 400,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 4800000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 4800000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": "PO-7781",
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:03:59.127Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
        "issuedAt": "2026-11-02T14:03:59.127Z",
        "acceptedAt": "2026-11-02T14:03:59.252Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "createdAt": "2026-11-02T14:03:58.975Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "31ff0448-8aab-49be-97de-a9db760b4836",
      "reference": "SO-54EB7224A3",
      "quoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
      "status": "provisioning",
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:03:59.336Z",
        "reference": "NET30-APPROVAL-12"
      },
      "fulfillment": [
        {
          "step": "contract",
          "state": "pending",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 0,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "collaboration_limits",
          "state": "pending",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 0,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "seat_pool",
          "state": "pending",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 0,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "entitlements",
          "state": "pending",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 0,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "deployment",
          "state": "pending",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 0,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "838d413e-4658-452d-aaf6-524e635d252f",
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": "2026-11-02T14:03:59.396Z",
      "activatedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:03:59.396Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.requested"
      },
      {
        "at": "2026-11-02T14:03:59.337Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      "… 5 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.252Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "7b660aa3-2301-44cd-a6ae-8c59829e705c",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "queued",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/7b660aa3-2301-44cd-a6ae-8c59829e705c"
  },
  "receipt": {
    "operationId": "7b660aa3-2301-44cd-a6ae-8c59829e705c",
    "actionKey": "sales.fulfillment.request",
    "actor": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:03:59.396Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "f8916d6d-95e8-4f51-98f4-d437be592de1",
    "reason": null,
    "reference": "SO-54EB7224A3",
    "deliveryStatus": "queued",
    "resource": {
      "type": "sales_order",
      "id": "31ff0448-8aab-49be-97de-a9db760b4836"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/7b660aa3-2301-44cd-a6ae-8c59829e705c"
  }
}
```

409 (no authorization yet — nothing is provisioned):

HTTP 409

```json
{
  "error": "conflict",
  "code": "order_not_authorized",
  "message": "Order SO-54EB7224A3 has no commercial authorization; nothing is provisioned before it.",
  "status": "pending"
}
```

409 (the tenant already has a contract and capacity):

HTTP 409

```json
{
  "error": "conflict",
  "code": "tenant_already_contracted",
  "message": "The tenant already has an enterprise contract or seat capacity; expansion and renewal orders are not supported yet.",
  "contractId": "adfdbf90-f958-4aff-92b9-215e4829b7de",
  "seatPoolTotal": 400
}
```

### `POST /orders/:orderId/fulfillment/retry` — `sales.fulfillment.retry`

The client's `retryFulfillment`, body `{step}`. Re-runs one failed, retryable step under a new generation; completed steps are never re-run. Response 202 `{deal, order, operation, receipt}`, tenant-scoped like the request.

Errors: 401; 403; 404 `order_not_found`; 409 `fulfillment_not_requested`, `step_not_failed {state}`, `step_not_retryable {errorCode}`, `step_blocked {waitingFor}`, `idempotency_key_reused`; 422 `invalid_step`; 503.

202 (entitlements retried after billing came back; the copy of the order trimmed):

HTTP 202

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 5,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "closed_won",
    "quotes": [
      {
        "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 400,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 4800000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 4800000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": "PO-7781",
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:03:59.127Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
        "issuedAt": "2026-11-02T14:03:59.127Z",
        "acceptedAt": "2026-11-02T14:03:59.252Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "createdAt": "2026-11-02T14:03:58.975Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "31ff0448-8aab-49be-97de-a9db760b4836",
      "reference": "SO-54EB7224A3",
      "quoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
      "status": "partially_failed",
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:03:59.336Z",
        "reference": "NET30-APPROVAL-12"
      },
      "fulfillment": [
        {
          "step": "contract",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "created": true,
            "contractId": "adfdbf90-f958-4aff-92b9-215e4829b7de"
          },
          "completedAt": "2026-11-02T14:03:59.722Z"
        },
        {
          "step": "collaboration_limits",
          "state": "failed",
          "error": "Enterprise collaboration limits are never defaulted. Set them on contract adfdbf90-f958-4aff-92b9-215e4829b7de (PUT /api/admin-svc/enterprise-contracts/adfdbf90-f958-4aff-92b9-215e4829b7de/collaboration-limits), then retry this step.",
          "errorCode": "collaboration_limits_not_provisioned",
          "retryable": true,
          "attempts": 1,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "seat_pool",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "poolTotal": 400,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:03:59.806Z"
        },
        {
          "step": "entitlements",
          "state": "pending",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 0,
          "generation": 2,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "deployment",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "reused": false,
            "deploymentId": "782e094d-96bc-4395-8290-c3931a5894ef"
          },
          "completedAt": "2026-11-02T14:04:00.025Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "838d413e-4658-452d-aaf6-524e635d252f",
      "enterpriseContractId": "adfdbf90-f958-4aff-92b9-215e4829b7de",
      "fulfillmentRequestedAt": "2026-11-02T14:03:59.396Z",
      "activatedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:04:00.575Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.retried"
      },
      {
        "at": "2026-11-02T14:04:00.275Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_failed"
      },
      "… 11 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.fulfillment.retry"
    ],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.252Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "8b957a21-0735-42e1-98c5-2eba57d351a0",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "queued",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/8b957a21-0735-42e1-98c5-2eba57d351a0"
  },
  "receipt": {
    "operationId": "8b957a21-0735-42e1-98c5-2eba57d351a0",
    "actionKey": "sales.fulfillment.retry",
    "actor": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:04:00.575Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "d52ef3a4-1fb4-449b-912d-0d045b3d4a17",
    "reason": null,
    "reference": "SO-54EB7224A3",
    "deliveryStatus": "queued",
    "resource": {
      "type": "sales_order",
      "id": "31ff0448-8aab-49be-97de-a9db760b4836"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/8b957a21-0735-42e1-98c5-2eba57d351a0"
  }
}
```

409:

HTTP 409

```json
{
  "error": "conflict",
  "code": "step_not_failed",
  "message": "The seat_pool step is done; only a failed step can be retried.",
  "state": "done"
}
```

### What a partially failed order reads like

`GET /deals/:dealId` after the first pass: `entitlements` failed after five transient billing failures (retryable), and `collaboration_limits` waits for an operator to set the contract's limits. History trimmed.

HTTP 200

```json
{
  "deal": {
    "id": "f2e6ee61-3a7b-416c-9284-4addc6fd9541",
    "leadId": "4722b7aa-f73e-4487-926e-b6466d915cc1",
    "version": 5,
    "salesOwner": {
      "id": "a8c069c2-a711-4f63-b5de-7e5289a92d4d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Riverside Unified",
    "payer": "Riverside Unified",
    "recipients": [
      {
        "kind": "district",
        "name": "Riverside Unified"
      }
    ],
    "pipeline": "closed_won",
    "quotes": [
      {
        "id": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 400,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 4800000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 4800000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "invoice_net_terms",
        "netTermsDays": 30,
        "poReference": "PO-7781",
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:03:59.127Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "414071c5f99f9be59b291be1163f6c55ba3832209e3da528ecd3b5db87a1221b",
        "issuedAt": "2026-11-02T14:03:59.127Z",
        "acceptedAt": "2026-11-02T14:03:59.252Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "createdAt": "2026-11-02T14:03:58.975Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "31ff0448-8aab-49be-97de-a9db760b4836",
      "reference": "SO-54EB7224A3",
      "quoteId": "d90ad848-9cdb-44da-970c-cfc3f8f1020d",
      "status": "partially_failed",
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:03:59.336Z",
        "reference": "NET30-APPROVAL-12"
      },
      "fulfillment": [
        {
          "step": "contract",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "created": true,
            "contractId": "adfdbf90-f958-4aff-92b9-215e4829b7de"
          },
          "completedAt": "2026-11-02T14:03:59.722Z"
        },
        {
          "step": "collaboration_limits",
          "state": "failed",
          "error": "Enterprise collaboration limits are never defaulted. Set them on contract adfdbf90-f958-4aff-92b9-215e4829b7de (PUT /api/admin-svc/enterprise-contracts/adfdbf90-f958-4aff-92b9-215e4829b7de/collaboration-limits), then retry this step.",
          "errorCode": "collaboration_limits_not_provisioned",
          "retryable": true,
          "attempts": 1,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "seat_pool",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "poolTotal": 400,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:03:59.806Z"
        },
        {
          "step": "entitlements",
          "state": "failed",
          "error": "billing-svc refused the entitlements request (503 temporarily_unavailable).",
          "errorCode": "temporarily_unavailable",
          "retryable": true,
          "attempts": 5,
          "generation": 1,
          "outcome": {},
          "completedAt": null
        },
        {
          "step": "deployment",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "reused": false,
            "deploymentId": "782e094d-96bc-4395-8290-c3931a5894ef"
          },
          "completedAt": "2026-11-02T14:04:00.025Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "838d413e-4658-452d-aaf6-524e635d252f",
      "enterpriseContractId": "adfdbf90-f958-4aff-92b9-215e4829b7de",
      "fulfillmentRequestedAt": "2026-11-02T14:03:59.396Z",
      "activatedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:04:00.275Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_failed"
      },
      {
        "at": "2026-11-02T14:04:00.028Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      "… 10 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.fulfillment.retry"
    ],
    "createdAt": "2026-11-02T14:03:58.858Z",
    "updatedAt": "2026-11-02T14:03:59.252Z"
  },
  "readAt": "2026-11-02T14:04:00.342Z"
}
```

## Client changes needed

The server matches the client's paths and fields; these are the places where the client must change to use the whole workflow. No `apps/**` file was edited.

1. **BFF allowlist** (`apps/platform-admin/src/lib/platform-api/bff-allowlist.ts`): add `POST /api/admin-svc/quotes/:param/accept`, `POST /api/admin-svc/orders/:param/authorize`, `POST /api/admin-svc/orders/:param/fulfillment` and `GET /api/admin-svc/deals/:param`. The five routes the client calls today are already allowlisted.
2. **Step-up.** Issue now needs an `x-step-up-token` for operation `sales.quote.issue`; without it the client gets the typed 401 above. `issueQuote` sends none today.
3. **New calls.** The client has no call for accept, authorize or request fulfillment, so its workspace cannot move an order past `pending` yet.
4. **Sales owner.** `salesOwner` is `{id, name}`; the client's `nameOf` reads `name`. When the owner has no name on record, `name` is `null` and the client shows an empty string rather than "Unassigned".
5. **Additive fields** the client ignores today: quote `catalogVersion`, `priceDigest`, `issuedAt`, `acceptedAt`, `customerSignatory`, `supersededByQuoteId`, `createdAt`, `totalMinor`; line `termMonths`; order `seats`, `currency`, `totalMinor`, `termStart`, `termEnd`, `billing`, `authorization.reference`, `customerTenantId`, `enterpriseContractId`, `fulfillmentRequestedAt`, `activatedAt`, `version`; step `errorCode`, `attempts`, `generation`, `outcome`, `completedAt`; deal `createdAt`, `updatedAt`; price option `interval`, `priceSource`; list `nextCursor`, `limit`, `readAt`.
6. **Capabilities.** The deal's `capabilities` may also contain `sales.order.authorize` (Finance). The client's filter keeps any string, so nothing breaks.
7. **Fulfillment list.** `order.fulfillment` is empty until fulfillment is requested; it is never five `pending` steps on an unauthorized order.

## Migrations

| File | Change | Down |
|---|---|---|
| `0374_sales_deals_quotes` | `sales_deals` (one open deal per lead, `version`), `sales_quotes` (revision per deal, priced lines, validation, digest) and the `sales_quotes_guard` immutability/transition trigger | drops both tables and the trigger; rows exported first (`destructive-exports.json`) |
| `0375_sales_orders_fulfillment` | `sales_orders` (authorization CHECK) and `sales_fulfillment_steps` (unique per order and step) with the `sales_fulfillment_requires_authorization` trigger | drops both tables and the trigger; rows exported first; what fulfillment created elsewhere (contracts, pools, subscriptions, deployments) is not undone |

Numbered in the 0374–0378 range as instructed; the integrator renumbers. Neither table has a learner, user, child or subject column, so the erasure fence does not apply.

## Tests and checks

All run on 2026-11-02 against `postgres://…/aivo_r2_1` (Postgres 16).

| Command | Result |
|---|---|
| `cd services/admin-svc && DATABASE_URL=… node --test --import tsx tests/s1-sales-workflow.test.ts` | 9 / 9 pass |
| `cd services/admin-svc && DATABASE_URL=… node --test --import tsx tests/*.test.ts` (full suite) | 429 / 429 pass (91 files; includes the 9 above) |
| `cd services/admin-svc && npx tsc --noEmit -p .` | clean |
| `cd services/billing-svc && DATABASE_URL=… node --test --import tsx tests/sales-seat-pool.test.ts` | 1 / 1 pass |
| `cd services/billing-svc && DATABASE_URL=… node --test --import tsx tests/seats.test.ts` (the moved list rate) | 26 / 26 pass |
| `cd services/billing-svc && npx tsc --noEmit -p .` | clean |
| `pnpm --filter @aivo/security test` (pinned matrix + two new RT-08 tests) | 176 / 176 pass |
| `pnpm --filter @aivo/db run db:check:down` | OK, every migration has a down file |
| `AIVO_TEST_DATABASE_URL=… npx vitest run src/__tests__/schema-migration-parity.test.ts` (packages/db) | 1 / 1 pass |
| Down then up of 0375 and 0374 in one rolled-back transaction | both downs and both ups apply cleanly |

What `s1-sales-workflow.test.ts` proves, against real Postgres and with billing-svc's real internal routes booted in-process as the service-to-service target:

- **Lifecycle:** deal → quote r1 → r2 supersedes r1 → issue refused without a grant and with a wrong-scope grant → issued with a grant → accepted (order `pending`, deal `closed_won`, lead status still `qualified`) → fulfillment refused before authorization → authorized by Finance with a grant → fulfillment requested → steps run → retries → `active`; then checks the contract, pool, tenant seat limit, subscription and deployment each exist exactly once.
- **Failures and retry:** entitlements fails transiently five times and becomes `failed` and retryable; collaboration limits wait for the PUT; a replayed dead letter of a failed step does not run it; a done step cannot be retried; retrying entitlements alone does not call the seat-pool route again; a redelivered row for a finished step does not call billing.
- **Partner deal:** a transient seat-pool failure leaves the step `pending` with its error and no manual retry; inventory is exactly `{purchased, assigned, redeemed, remaining}` and the deal JSON contains no learner field; card billing cannot be authorized as net terms.
- **Idempotency:** same key and body replays the original issue response (no grant needed); same key, different body is 409.
- **Database guards:** updating or deleting an issued quote, inserting a step for an unauthorized order and moving an unauthorized order to `provisioning` all fail in Postgres.
- **Denials and isolation:** typed 401/403 for anonymous, MARKETING, DISTRICT_ADMIN, FINANCE on quote writes and SALES on authorize; one lead's deals never appear in another's list; keyset pages do not repeat rows; typed 404s and 422s.
- **Audit coupling and fail-closed reads:** an audit-append failure answers 503 with nothing written; a read with the store down answers 503.

## Not done, and why

- **Price campaign console, RT-09, RT-10.** Out of scope for S1 (other workstreams).
- **Negotiated discounts and approval.** `discountMinor` is always 0 and `requiresApproval` always `false`: there is no discount-approval policy, and a price the server cannot justify is exactly what the contract forbids.
- **Consumer plans on a quote.** Pro and Premium are per-learner household prices; nothing in this workflow could provision them.
- **Payment verification.** `kind: "payment"` records Finance's attestation with a payment reference under step-up. No enterprise invoice or payment object exists to check it against (billing-svc has no enterprise invoicing), so the server cannot confirm a payment by itself.
- **Expansion and renewal orders.** A tenant that already has an active contract or seat capacity is refused (`tenant_already_contracted`); adding to or replacing an existing pool needs a decision on add-versus-replace semantics.
- **Minting the customer tenant.** Fulfillment takes an existing tenant id. Creating tenants stays with identity-svc's step-up-gated pilot provisioning.
- **Collaboration limits from the quote.** The quote does not carry per-learner limits and the client sends none, so the step waits for the existing PUT instead of defaulting them.
- **Closing a deal as lost, cancelling, suspending or expiring an order.** The enums and constraints accept these states; no route sets them yet.
- **Seat allocation to schools.** The order mints the district pool only. Allocation stays with the district (`POST /api/billing/:tenantId/allocate`, RT-03).
- **OpenAPI.** `packages/api-client` was not regenerated; its dump would add these paths. The integrator regenerates it when merging.
- **Not exercised here:** a deployed environment, the real identity-svc step-up exchange (a test stub verifies scope and signature), and the platform-admin UI.
