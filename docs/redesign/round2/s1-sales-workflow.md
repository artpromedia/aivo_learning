# S1 — RT-08 sales workflow (admin-svc)

Round 2, workstream S1. Product decision 1 of [`backend-decisions-2026-11-02.md`](../backend-decisions-2026-11-02.md): the sales backend is built. This document is the published shape of every route the workflow added. Every payload below was produced by the route itself, captured from `services/admin-svc/tests/s1-sales-workflow.test.ts` running against Postgres 16 on 2026-11-02 (`S1_FIXTURE_DIR`). Long objects are trimmed by script where marked `… trimmed`; nothing was hand-written.

The client is `apps/platform-admin/src/lib/platform-api/commercial/deals.ts`. The five routes it calls exist with the paths, methods and bodies it sends, and every field it parses is served. The rest of the workflow uses routes the client does not call yet; they are listed under [Client changes needed](#client-changes-needed).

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

## Deal kinds

| Kind | What it sells | Base | Fulfillment does |
|---|---|---|---|
| `new` | A first contract | — | creates the contract (and the customer tenant if there is none), pool, entitlement, limits, deployment |
| `expansion` | More seats within the current term | an `active` order of the same lead | adds the order's seats to the base contract and pool, once |
| `renewal` | A new term (and seat count) | an `active` or `expired` order of the same lead | moves the contract end to the new term end and sets its seats; sets the pool total |

Expansion and renewal deals are opened with `POST /deals {leadId, kind, baseOrderId}` and then go through the same quote → issue → accept → authorize → fulfillment as a new deal. A lead has at most one OPEN deal (`closed_won` and `closed_lost` do not count), so a won customer can be sold an expansion or renewal. The base order must belong to a deal of the same lead; anything else is `422 unknown_base_order`.

## Roles, capabilities and step-up

Defined in `packages/security` (`platform-capabilities.ts`, `permissions.ts`, `platform.ts`); the pinned matrix test and the generated [`docs/platform-capability-matrix.md`](../../platform-capability-matrix.md) are updated.

| Capability | Wire permission | Roles | Step-up (HIGH_RISK_OPERATIONS key → scope) | Routes |
|---|---|---|---|---|
| `sales.read` | `sales:read` | PLATFORM_ADMIN, SALES, FINANCE | — | the three reads |
| `sales.quote.create` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /deals`, `POST /deals/:id/quotes` |
| `sales.quote.issue` | `sales:manage` | PLATFORM_ADMIN, SALES | `sales.quote.issue` → `quote:issue` | `POST /quotes/:id/issue` |
| `sales.order.create` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /quotes/:id/accept` |
| `sales.order.authorize` | `billing:manage` | PLATFORM_ADMIN, FINANCE | `sales.order.authorize` → `order:authorize` | `POST /orders/:id/authorize` |
| `sales.fulfillment.request` | `sales:manage` | PLATFORM_ADMIN, SALES | — (plus `tenants.manage` and `tenant.create` → `district:create` when it creates a tenant) | `POST /orders/:id/fulfillment` |
| `sales.fulfillment.retry` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /orders/:id/fulfillment/retry` |
| `sales.deal.close` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /deals/:id/close` |
| `sales.order.cancel` | `sales:manage` | PLATFORM_ADMIN, SALES | — | `POST /orders/:id/cancel` |
| `sales.order.suspend` | `billing:manage` | PLATFORM_ADMIN, FINANCE | `sales.order.suspend` / `sales.order.resume` → `order:suspend` | `POST /orders/:id/suspend`, `/resume` |

- **Step-up where money or access changes.** Issuing a quote commits a price; authorizing an order commits money; suspending or resuming changes the customer's access; creating a tenant creates an organization and invites its admin. Closing a deal, cancelling an order before fulfillment, drafting, accepting and requesting or retrying fulfillment change neither (nothing is provisioned by them, or the authorization behind them was already step-up-gated), so they take none.
- **Separation of duties.** Sales cannot authorize, suspend or resume (no `billing:manage`); Finance cannot draft, issue, close, cancel or request fulfillment (no `sales:manage`). Customer roles and impersonation tokens hold none of these.
- **Scopes.** `quote:issue`, `order:authorize` and `order:suspend` are dedicated scopes. The first two are used by one operation each; `order:suspend` only by the suspend/resume pair. A grant is verified and consumed server-side through identity-svc `/api/auth/step-up/verify-internal` (single use, bound to the operator and login session), as for WS1.
- **Validation runs before step-up**, so a typo never burns a grant, and a refused step-up happens before any write and never consumes an `Idempotency-Key`.
- **Denials.** 401 `missing_bearer_token` / `invalid_token`; 403 `{error:"forbidden", code:"capability_required", required_capability, reason}`; 401 `{error:"step_up_required", code:"step_up_required", scope, operation}`.

## Prices

The client sends offer references and seat counts only; the server prices every line. A line that carries `unitMinor`, `discountMinor`, `totalMinor`, `price`, `amount`, `amountMinor` or `unitPrice` is refused with 422 `client_price_refused`.

The only price source is the canonical catalog in `@aivo/billing-entitlements`:

- The offer is the catalog's `enterprise` plan (`PLAN_CATALOG.enterprise`, version `PLAN_CATALOG_VERSION` = `2026-08-15.1`). It is the only plan this workflow can fulfil. The consumer plans (Pro, Premium) are per-learner self-serve checkout prices and are not offered.
- The unit price is the enterprise per-seat monthly list rate. That number used to be a private constant in billing-svc `routes/seats.ts` (`PLAN_SEAT_RATE_CENTS`, used for MRR/ARR rollups). It moved unchanged to `@aivo/billing-entitlements` (`seat-rates.ts`, `SEAT_LIST_RATE_CENTS`) and billing-svc imports it, so there is one number. Enterprise is "Contact sales" in the plan catalog, so this list rate is the only enterprise seat price in the code base.
- A line's `totalMinor` is `unitMinor × seats × termMonths`. `termMonths` counts the months from `termStart` to the day after `termEnd`, and a remaining partial month counts as one (2027-08-01 → 2028-07-31 is 12). An expansion is priced for its own seats over its own term.
- `discountMinor` is always 0 and `validation.requiresApproval` is always `false`: there is no discount-approval policy to apply.
- When fulfillment creates the seat pool, the quoted unit price is written to `seat_pools.metadata.perSeatCents`, the override the MRR rollup already honours.

**Validation.** Structural problems are a 422. Business-rule problems are saved on the revision as `validation.issues` with `ok: false`, and such a revision cannot be issued: `term_start_in_past`, `term_exceeds_provisioning_limit` (more than 3650 days out, which billing's provisioning write refuses), `total_out_of_range`, and for expansions and renewals `expansion_term_beyond_contract` (an expansion may not end after the contract) and `renewal_does_not_extend` (a renewal must end after it). Issue re-prices the draft against the catalog and re-checks the base contract at that moment; a changed digest is 409 `quote_validation_stale`.

## Collaboration limits on the quote

Every quote revision carries `collaborationLimits`: the per-learner caps the contract will be provisioned with (`parentsPerLearner`, `caregiversPerLearner`, `parentInvitedTherapistsPerLearner`, `parentInvitedTeachersPerLearner`, and optionally `districtAssignedTeachers`, `districtAssignedTherapists`), plus `source`.

- The draft may send them. All four per-learner caps must then be present, each an integer 0–1000 or `null` (unlimited); otherwise 422 `invalid_collaboration_limits`. They are never silently unlimited.
- When the draft sends none, the server fills them: an expansion or renewal starts from the base contract's current limits (`source: "contract"`); a new deal starts from the catalog default (`source: "catalog:premium@2026-08-15.1"`). The enterprise plan carries no numbers of its own (`PLAN_CATALOG.enterprise.collaborationLimits` is all null, meaning "resolve from the contract"), so the default is the most generous catalog plan that defines explicit caps, Premium: 2 parents, 2 caregivers, 2 parent-invited therapists, 2 parent-invited teachers; district-assigned staff uncapped, as the collaboration-limits PUT defaults them. This is a default, not a policy: the draft can change every value.
- The limits are part of the price digest, so they are frozen when the quote is issued (under the `quote:issue` step-up), and the database trigger refuses changing them on an issued quote. Accept copies them to the order and fulfillment's `collaboration_limits` step applies them to the contract, with the same columns and change metadata as the PUT (`reason` "Order … fulfillment (accepted quote)", `reference` = order reference, the operation id).
- The existing step-up-gated `PUT /enterprise-contracts/:contractId/collaboration-limits` stays for later changes.

An order no longer passes through `partially_failed` because of limits: the step needs no operator.

## Payment evidence

`POST /orders/:id/authorize` with `kind: "payment"` stays Finance's step-up-gated attestation with a reference, with one exception that billing-svc makes possible. billing-svc mirrors Stripe invoices into the `invoices` table (webhooks, per tenant: status, amount paid, currency, paid at). When the reference is a Stripe invoice id (`in_…`), the server verifies it: the invoice must be mirrored, `paid`, in the order's currency, for at least the order total, and, when the order already has a customer tenant (expansion, renewal, or a new deal on an existing tenant), that tenant's. Otherwise it is 409 `payment_not_verified` with a `reason` (`invoice_not_found`, `invoice_not_paid`, `invoice_currency_mismatch`, `invoice_amount_short`, `invoice_other_customer`). The order records `authorization.evidence`: `stripe_invoice` when verified, `attestation` for any other reference (a wire or cheque reference, or a new customer with no tenant yet, for whom no Stripe invoice can be mirrored). Nothing in this workflow creates the Stripe invoice; Finance issues it.

## State machines

**Deal `pipeline`** (server-owned):

```
discovery ──(first revision saved)──▶ quoting ──(revision issued)──▶ negotiation ──(quote accepted)──▶ closed_won
                                        ▲                                │
                                        └──────(new revision saved)──────┘
discovery | quoting | negotiation ──(close, with reason)──▶ closed_lost
```

Closing as lost withdraws every open revision (draft or issued → `superseded`), so none can still be accepted, and records `lostReason`, `closedAt`, `closedBy`. The lead may then open a new deal.

**Quote `status`** (enforced by the `sales_quotes_guard` trigger as well as the routes):

```
draft ──issue──▶ issued ──accept──▶ accepted
  │                │
  │                ├──(new revision saved, or deal closed lost)──▶ superseded
  │                └──(30 days after issue)──▶ expired
  └──(new revision saved, or deal closed lost)──▶ superseded
```

Once a quote leaves `draft`, its priced content (lines, totals, term, billing, net terms, PO reference, collaboration limits, validation, catalog version, digest, issue fields) cannot change and the row cannot be deleted; the trigger refuses it for any writer.

**Order `status`**:

```
pending ──authorize──▶ commercially_authorized ──request fulfillment──▶ provisioning ──every step done──▶ active ◀──resume──┐
   │                          │                                           ▲      │                         │                 │
   └──────cancel──────────────┴──▶ cancelled                      retry   │      └──a step failed──▶ partially_failed      suspend
                                                                          └──────────────────────────────────┘      ▼
                                                                                                                 suspended
any status but cancelled, once the term has ended ─────────────────────────────────────────────────────────────▶ expired (derived)
```

- A CHECK constraint makes it impossible for an order to be in any status other than `pending`, `cancelled` or `expired` without a recorded authorization, and a trigger refuses any fulfillment step row for an order without one. Capacity cannot be minted before commercial authorization, even by a buggy writer.
- **Cancel** is allowed only before fulfillment (`pending`, `commercially_authorized`): nothing has been minted, so cancelling changes no access. A recorded authorization stays on the order for the audit trail; a refund, if any, is a Finance billing action outside this workflow.
- **Suspend / resume** act through the existing mechanism the entitlement layer already honours, the enterprise contract's status: suspend sets the contract `suspended`, and every contract-validity check then fails closed (RT-07 `enterpriseContractCurrentlyValid`: collaboration limits, learner plan context); resume sets it `active` again. Every active order on the same contract is suspended with it and resumed with it (one customer, one contract). The seat pool, school allocations and tenant subscription rows are left untouched, so resume restores exactly what was there. Suspension does not lock the tenant's users out: that is the separate, account-level `tenant:suspend` operation in identity-svc. The receipt is scoped to the customer tenant.
- **Expiry is derived on read, not swept.** An order reads `expired` from the first instant after the end of its `termEnd` (UTC). Nothing needs to happen at that moment, because access already ends on its own: the contract's `ends_at` is the term end and every contract-validity check fails closed past it, and the tenant subscription the entitlements step wrote ends at the same time. A sweep would only rewrite the status column, and a late or missed run would show an ended order as active; derivation cannot drift and needs no job. Every write path checks the derived status, so an expired order cannot be authorized, fulfilled, retried, suspended or resumed. A renewal of an expired order is allowed.

**Fulfillment step `state`** — one row per step, each with its own `state`, `attempts`, `errorCode`, `error`, `retryable`, `outcome` and `generation`:

```
pending ──ok──▶ done
   │
   ├──transient failure, attempts < 5──▶ pending (error kept, the outbox retries with backoff)
   └──permanent failure, or 5th transient failure──▶ failed ──retry (new generation)──▶ pending
```

## Fulfillment

`POST /orders/:id/fulfillment` creates the five step rows and enqueues the `contract` step on the admin-svc transactional outbox (`adaptive_event_outbox`, event `sales.fulfillment.step`) in the same transaction as the order change, the audit row and the receipt. When a step finishes, its dependents are enqueued in the same transaction that records it done, so a crash cannot lose a step. Every other step waits for `contract` (it is the step that may create the tenant); `entitlements` also waits for `seat_pool`.

| Step | new | expansion | renewal |
|---|---|---|---|
| `contract` | If the order names a new customer, identity-svc `POST /api/admin/internal/sales/tenants` creates the tenant first (below) and the order records it (`customerTenantId`, `customerTenantCreated: true`). Then, in one transaction: an `enterprise_contracts` row (seat model, the order's seats and term, `contract_ref` = order reference). | In one transaction under a row lock: the base contract's `seat_limit` += the order's seats. | In one transaction: the contract's `ends_at` = the new term end, `seat_limit` = the order's seats, status back to `active` (a suspended contract stays suspended: renewing is not resuming). |
| `collaboration_limits` | Applies the accepted quote's limits to the contract. | same | same |
| `seat_pool` | billing-svc `POST /api/billing/internal/seat-pools/:tenantId/provision`, `mode: "new"`: create the pool (or claim an empty one) with `total = seats`. | `mode: "add"`: `total += seats`. | `mode: "set"`: `total = seats`, never below what is already allocated to schools (409 `seat_pool_below_allocated`). |
| `entitlements` | billing-svc `POST /api/billing/internal/pilots/provision`, the existing tenant-entitlement write: licensing tier, `tenants.seat_limit` = the contract's seat limit after the contract step, an ACTIVE `enterprise` subscription to the contract end. Idempotent on (tenant, coupon code); the code is `SO-<order id>`. | same, with the expanded seat limit | same, to the new end |
| `deployment` | The tenant's school deployment (F7 `createDeployment`), linked to the contract, with the lead's contact as the school contact. | An active deployment is reused. | same |

**Delta idempotency (never double-add).** The contract change and the step's `done` commit in one transaction under the step-row lock, so an expansion's seats are added to the contract exactly once. billing-svc records every order id it has applied in `seat_pools.metadata.salesOrders` under the pool lock, so a retried or redelivered `add` for the same order changes nothing. The entitlements step writes absolute values read from the contract, so a retry writes the same values. The test makes billing apply the pool change and then lose its response, five times, then retries the step by hand: the pool grows by exactly 50.

**A new customer's tenant.** A deal's lead has no tenant. `POST /orders/:id/fulfillment` then takes `{newTenant: {name?, type?, firstAdmin: {name, email}}}` instead of `{tenantId}`. Creating a tenant is an access decision (a new organization whose first admin is invited), not a money decision, so the order's authorization grant does not cover it: the requester passes the same gate as every platform tenant creation, `tenants.manage` plus a fresh `district:create` grant (HIGH_RISK_OPERATIONS `tenant.create`), checked at the request, before anything is written. The worker runs later without a human bearer, so it cannot call identity-svc's `POST /api/admin/create-district`; the new internal route reuses that route's helpers (`insertDistrictTenant`, `recordDistrictCreated`, `ensureFirstAdminAvailable`, `inviteFirstDistrictAdmin`), so the tenant is born exactly like a console-created one: a `B2B_*` tenant with `settings.plan = enterprise`, a `district.created` audit row attributed to the operator who requested fulfillment, and a hashed single-use first-admin invite (a failed email leaves the invite persisted; the existing resend route re-delivers it). The route accepts only the `admin-svc` service identity and is idempotent on the order id (stored in `settings.salesOrderId`, under an advisory lock): a retry returns the same tenant and never a second invite. A first-admin email that already has an account fails the step with `email_in_use`.

**Idempotency per step.** Every outbox row carries `(orderId, step, generation)`. The worker locks the step row; a row for a finished step, or one whose generation a retry has replaced, is a no-op. A dead-lettered row of a failed step replayed from elsewhere (for example the receipt retry) is refused; a failed step runs again only through `fulfillment/retry`.

**Failures.** A transient failure (network, 429, 5xx) keeps the step `pending` with its error while the outbox retries, up to 5 attempts; then the step is `failed` and `retryable`. A 400 from billing or identity is a bug, not something a retry can fix, so it is `failed` and not retryable. The order is `partially_failed` while any step is failed. `POST /orders/:id/fulfillment/retry {step}` moves exactly that step back to `pending` under a new generation and never touches completed steps.

**Calls between services.** admin-svc calls billing-svc and identity-svc with `callInternalService` (`x-service-token`, `x-internal-service: admin-svc`, the callee as audience), as `school-deployments` already does. Both new internal routes refuse a human bearer.

## Receipts, idempotency and conventions

- Every mutation runs through `runAdminOperation` (`packages/db`): the state change, a hash-chained `admin_audit_log` row and an `operation_receipts` row commit in one transaction. If the audit append fails, nothing is written and the route answers `503 {code:"temporarily_unavailable", retryable:true, persisted:false}`.
- Every mutation returns the existing body plus `operation` and `receipt` (`toOperationReceiptWire`, Addendum C1–C9 shape). `receipt.actor.displayName` is a name, never an id.
- Deal, quote, authorization, close and cancel receipts are platform-scoped. Fulfillment request, retry, suspend and resume receipts are scoped to the customer tenant when it exists, so the district sees its contract change, attributed to the operator by name; a request that will create the tenant is platform-scoped and enqueues its first step directly (same transaction, same operation id). `receiptPath` is always `/api/admin-svc/platform/receipts/:operationId`.
- **Idempotency-Key** on every mutation, scoped to the operator, kept 24 hours. The same key with the same body returns the original response with `operation.replayed: true`; the same key with a different body is 409 `idempotency_key_reused`. A replay is answered before the step-up check.
- **Versions.** Quote writes require `expectedVersion` (the deal version the client read). A stale one is 409 `version_conflict {currentVersion, expectedVersion}`.
- **Reads** return `readAt`, are sent with `cache-control: no-store`, and answer 503 `temporarily_unavailable` when the store cannot be read. The lead's deal list uses an opaque keyset cursor over `(created_at, id)`, newest first.
- **Errors.** 404 `{error:"not_found", code, message}`; 409 `{error:"conflict", code, message, …}`; 422 `{error:"validation", code, field, message}`.
- **No learner data.** Deals hold organizations and the lead's contact only; recipients are `{name, kind}`; partner inventory is four counts read from the seat pool; the order shows a requested new tenant's name and type, not its first admin's address.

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
      "id": "dab64925-6641-4f85-970f-6f6cba5210e8",
      "leadId": "f1e0915d-4548-491d-9631-6da260783474",
      "version": 1,
      "salesOwner": {
        "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
      "kind": "new",
      "baseOrderId": null,
      "lostReason": null,
      "closedAt": null,
      "quotes": [],
      "order": null,
      "history": [
        {
          "at": "2026-11-02T14:51:16.009Z",
          "actor": "Sam Seller",
          "event": "sales.deal.opened"
        }
      ],
      "capabilities": [
        "sales.quote.create",
        "sales.deal.close"
      ],
      "createdAt": "2026-11-02T14:51:16.009Z",
      "updatedAt": "2026-11-02T14:51:16.009Z"
    },
    "… 1 more deal(s) trimmed"
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxNDo1MDoxNi4wMzdaIiwiaWQiOiIyNmQ1YmIyNS04MmQ5LTRhYTItYWZmZC1jY2NlMjAwMGY2ODgifQ",
  "limit": 2,
  "readAt": "2026-11-02T14:51:16.052Z"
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
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
        "expiresAt": "2026-12-02T14:51:13.923Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
        "issuedAt": "2026-11-02T14:51:13.923Z",
        "acceptedAt": "2026-11-02T14:51:14.011Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.784Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b",
      "reference": "SO-CE19887017",
      "quoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
      "status": "active",
      "kind": "new",
      "baseOrderId": null,
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:51:14.116Z",
        "reference": "NET30-APPROVAL-12",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
            "seatLimit": 400,
            "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed"
          },
          "completedAt": "2026-11-02T14:51:14.310Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "limits": {
              "parentsPerLearner": 2,
              "caregiversPerLearner": 2,
              "districtAssignedTeachers": null,
              "districtAssignedTherapists": null,
              "parentInvitedTeachersPerLearner": 2,
              "parentInvitedTherapistsPerLearner": 2
            },
            "source": "catalog:premium@2026-08-15.1",
            "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed"
          },
          "completedAt": "2026-11-02T14:51:14.393Z"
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
            "mode": "new",
            "poolTotal": 400,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:51:14.414Z"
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
            "expiresAt": "2028-08-01T14:51:14.849Z",
            "seatLimit": 400,
            "couponCode": "SO-1BBC6C3A9E30468BBF98BA138B652D4B",
            "provisioned": true,
            "durationDays": 638
          },
          "completedAt": "2026-11-02T14:51:14.838Z"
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
            "deploymentId": "94d8f486-a618-4e0a-b597-fc3bf7724155"
          },
          "completedAt": "2026-11-02T14:51:14.471Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "96ffbf37-e142-4c60-bb3a-2e7cfce6fd8a",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "888635e3-70bf-48b8-a93d-29717886e7ed",
      "fulfillmentRequestedAt": "2026-11-02T14:51:14.255Z",
      "activatedAt": "2026-11-02T14:51:14.838Z",
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:14.908Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      {
        "at": "2026-11-02T14:51:14.774Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.retried"
      },
      "… 12 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:14.011Z"
  },
  "readAt": "2026-11-02T14:51:14.976Z"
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
  "readAt": "2026-11-02T14:51:13.638Z"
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

The client's `createDealFromLead`, body `{leadId}`. Optional, additive: `kind` (`new` default, `expansion`, `renewal`) with `baseOrderId` (required for expansion/renewal: an `active` order of the same lead — or `expired`, for a renewal — that has a contract and tenant), `contractingOrganization`, `payer` (strings, ≤255; both default to the lead's company, else the lead's name) and `recipients` (≤20 of `{name, kind: district|school|partner_beneficiary}`; default: the base deal's recipients, else one recipient, `partner_beneficiary` for a `partner` lead, else `district`). The sales owner is the lead's owner, else the caller. Response 201 `{deal, operation, receipt}`.

Errors: 401; 403; 404 `lead_not_found`; 409 `deal_already_open {dealId}`, `lead_lost`, `base_order_not_active {status}`, `idempotency_key_reused`; 422 `invalid_lead_id`, `invalid_kind`, `base_order_required`, `unexpected_base_order`, `unknown_base_order`, `invalid_contracting_organization`, `invalid_payer`, `invalid_recipients`; 503 (`persisted:false` when the write rolled back).

201:

HTTP 201

```json
{
  "deal": {
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 1,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:51:13.677Z",
        "actor": "Sam Seller",
        "event": "sales.deal.opened"
      }
    ],
    "capabilities": [
      "sales.quote.create",
      "sales.deal.close"
    ],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:13.677Z"
  },
  "operation": {
    "operationId": "47dacc58-e4e8-4118-9213-dc98fa573a32",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/47dacc58-e4e8-4118-9213-dc98fa573a32"
  },
  "receipt": {
    "operationId": "47dacc58-e4e8-4118-9213-dc98fa573a32",
    "actionKey": "sales.deal.create",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:13.677Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "09d86f87-9de1-408c-a1ea-3a24ea87e694",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_deal",
      "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/47dacc58-e4e8-4118-9213-dc98fa573a32"
  }
}
```

201 (an expansion of an active order):

HTTP 201

```json
{
  "deal": {
    "id": "6441c090-aec7-4889-8de6-200896d124c2",
    "leadId": "e16c41d8-db27-48e0-9848-2b69c31976b8",
    "version": 1,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Base Org 28d9",
    "payer": "Base Org 28d9",
    "recipients": [
      {
        "kind": "district",
        "name": "Base Org 28d9"
      }
    ],
    "pipeline": "discovery",
    "kind": "expansion",
    "baseOrderId": "6b9a0c6a-815b-4ccc-a98d-3602aa3af395",
    "lostReason": null,
    "closedAt": null,
    "quotes": [],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:51:17.643Z",
        "actor": "Sam Seller",
        "event": "sales.deal.opened"
      }
    ],
    "capabilities": [
      "sales.quote.create",
      "sales.deal.close"
    ],
    "createdAt": "2026-11-02T14:51:17.643Z",
    "updatedAt": "2026-11-02T14:51:17.643Z"
  },
  "operation": {
    "operationId": "5ad7446b-58cf-462b-9f0d-855dfa7a40c5",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/5ad7446b-58cf-462b-9f0d-855dfa7a40c5"
  },
  "receipt": {
    "operationId": "5ad7446b-58cf-462b-9f0d-855dfa7a40c5",
    "actionKey": "sales.deal.create",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:17.643Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "69247a80-23a9-40cf-a747-dc69168073ff",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_deal",
      "id": "6441c090-aec7-4889-8de6-200896d124c2"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/5ad7446b-58cf-462b-9f0d-855dfa7a40c5"
  }
}
```

422 (the base order belongs to another lead):

HTTP 422

```json
{
  "error": "validation",
  "code": "unknown_base_order",
  "field": "baseOrderId",
  "message": "no order of this lead has this id"
}
```

409:

HTTP 409

```json
{
  "error": "conflict",
  "code": "deal_already_open",
  "message": "This lead already has an open deal.",
  "dealId": "dd04d899-2cb8-4eb1-b1ff-314d9706f472"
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

The client's `createQuoteRevision`, body `QuoteDraftInput`: `{expectedVersion, lines:[{offerId, offerVersion, seats}], termStart, termEnd, billing, netTermsDays, poReference}`, plus optional `collaborationLimits` (see [Collaboration limits on the quote](#collaboration-limits-on-the-quote)). Dates are `YYYY-MM-DD`; `netTermsDays` is required (1–120) for `invoice_net_terms` and must be null for `card`; 1–10 lines, one per offer, seats 1–1,000,000 (for an expansion: the seats to ADD; for a renewal: the new term's seats). The server prices the revision, fills default limits when none are sent, supersedes every open revision and bumps the deal version. Response 201 `{deal, quote, operation, receipt}`.

Errors: 401; 403; 404 `deal_not_found`; 409 `version_conflict {currentVersion, expectedVersion}`, `deal_closed`, `offer_version_stale {offerId, currentVersion}`, `idempotency_key_reused`; 422 `invalid_expected_version`, `invalid_lines`, `invalid_seats`, `duplicate_line`, `client_price_refused`, `unknown_offer`, `invalid_term`, `invalid_billing`, `invalid_net_terms`, `invalid_po_reference`, `invalid_collaboration_limits`; 503.

201 (the deal's copy of the quote trimmed; it equals `quote`):

HTTP 201

```json
{
  "deal": {
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 2,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      "… same object as `quote` (trimmed)"
    ],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:51:13.734Z",
        "actor": "Sam Seller",
        "event": "sales.quote.revision_saved"
      },
      {
        "at": "2026-11-02T14:51:13.678Z",
        "actor": "Sam Seller",
        "event": "sales.deal.opened"
      }
    ],
    "capabilities": [
      "sales.quote.create",
      "sales.quote.issue",
      "sales.deal.close"
    ],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:13.734Z"
  },
  "quote": {
    "id": "5acc9974-41b9-4ee2-9389-68ac7d918abe",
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
    "priceDigest": "094e6e2449049e0fbbab1dc61a309b01e26170ac0c9f366785627b6a0e1afd46",
    "issuedAt": null,
    "acceptedAt": null,
    "customerSignatory": null,
    "supersededByQuoteId": null,
    "collaborationLimits": {
      "source": "catalog:premium@2026-08-15.1",
      "parentsPerLearner": 2,
      "caregiversPerLearner": 2,
      "districtAssignedTeachers": null,
      "districtAssignedTherapists": null,
      "parentInvitedTeachersPerLearner": 2,
      "parentInvitedTherapistsPerLearner": 2
    },
    "createdAt": "2026-11-02T14:51:13.734Z"
  },
  "operation": {
    "operationId": "04fef387-d289-4564-905b-91cedd4febc0",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/04fef387-d289-4564-905b-91cedd4febc0"
  },
  "receipt": {
    "operationId": "04fef387-d289-4564-905b-91cedd4febc0",
    "actionKey": "sales.quote.create",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:13.734Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "f77ab177-130f-46bf-a078-b381ab82d951",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_quote",
      "id": "5acc9974-41b9-4ee2-9389-68ac7d918abe"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/04fef387-d289-4564-905b-91cedd4febc0"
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
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 4,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      "… same object as `quote` (trimmed)",
      {
        "id": "5acc9974-41b9-4ee2-9389-68ac7d918abe",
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
        "priceDigest": "094e6e2449049e0fbbab1dc61a309b01e26170ac0c9f366785627b6a0e1afd46",
        "issuedAt": null,
        "acceptedAt": null,
        "customerSignatory": null,
        "supersededByQuoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.734Z"
      }
    ],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:51:13.923Z",
        "actor": "Sam Seller",
        "event": "sales.quote.issued"
      },
      {
        "at": "2026-11-02T14:51:13.784Z",
        "actor": "Sam Seller",
        "event": "sales.quote.revision_saved"
      },
      "… 2 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.quote.create",
      "sales.order.create",
      "sales.deal.close"
    ],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:13.923Z"
  },
  "quote": {
    "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
    "expiresAt": "2026-12-02T14:51:13.923Z",
    "catalogVersion": "2026-08-15.1",
    "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
    "issuedAt": "2026-11-02T14:51:13.923Z",
    "acceptedAt": null,
    "customerSignatory": null,
    "supersededByQuoteId": null,
    "collaborationLimits": {
      "source": "catalog:premium@2026-08-15.1",
      "parentsPerLearner": 2,
      "caregiversPerLearner": 2,
      "districtAssignedTeachers": null,
      "districtAssignedTherapists": null,
      "parentInvitedTeachersPerLearner": 2,
      "parentInvitedTherapistsPerLearner": 2
    },
    "createdAt": "2026-11-02T14:51:13.784Z"
  },
  "operation": {
    "operationId": "f54a4fab-17c5-46e2-a798-669418e2568b",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/f54a4fab-17c5-46e2-a798-669418e2568b"
  },
  "receipt": {
    "operationId": "f54a4fab-17c5-46e2-a798-669418e2568b",
    "actionKey": "sales.quote.issue",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:13.923Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "e1efc0e3-55fb-49f0-b93b-b95db6a5c97a",
    "reason": null,
    "reference": "PO-7781",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_quote",
      "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/f54a4fab-17c5-46e2-a798-669418e2568b"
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
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
        "expiresAt": "2026-12-02T14:51:13.923Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
        "issuedAt": "2026-11-02T14:51:13.923Z",
        "acceptedAt": "2026-11-02T14:51:14.011Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.784Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b",
      "reference": "SO-CE19887017",
      "quoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
      "status": "pending",
      "kind": "new",
      "baseOrderId": null,
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": null,
        "at": null,
        "reference": null,
        "evidence": null
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
      },
      "fulfillment": [],
      "partnerInventory": null,
      "customerTenantId": null,
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": null,
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 1
    },
    "history": [
      {
        "at": "2026-11-02T14:51:14.011Z",
        "actor": "Sam Seller",
        "event": "sales.order.opened"
      },
      {
        "at": "2026-11-02T14:51:13.925Z",
        "actor": "Sam Seller",
        "event": "sales.quote.issued"
      },
      "… 3 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.order.cancel"
    ],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:14.011Z"
  },
  "quote": "… same object as deal.quotes[0] (trimmed)",
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "e52fa9fb-fb7c-4ea7-872a-ceb67c8f49bd",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/e52fa9fb-fb7c-4ea7-872a-ceb67c8f49bd"
  },
  "receipt": {
    "operationId": "e52fa9fb-fb7c-4ea7-872a-ceb67c8f49bd",
    "actionKey": "sales.order.create",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:14.011Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "9463d7ab-a847-4568-8520-546ab0f858fa",
    "reason": null,
    "reference": "DOCUSIGN-55",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/e52fa9fb-fb7c-4ea7-872a-ceb67c8f49bd"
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

Not called by the client yet. Commercial authorization. Body `{kind: "payment" | "net_terms", reference (1–128, the payment or approval reference), note? (≤1000)}`. `net_terms` is only valid on an order quoted for `invoice_net_terms`. A Stripe invoice id as the payment reference is verified (see [Payment evidence](#payment-evidence)). Needs a fresh step-up grant (operation `sales.order.authorize`). The order becomes `commercially_authorized` and records `authorization {kind, at, reference, evidence}`. The receipt carries `reason` = note and `reference`. Response 200 `{deal, order, operation, receipt}`.

Errors: 401 `step_up_required`; 403 (Sales holds no `billing:manage`); 404 `order_not_found`; 409 `order_not_pending {status}`, `payment_not_verified {reason}`, `idempotency_key_reused`; 422 `invalid_authorization_kind`, `reference_required`, `invalid_note`, `authorization_kind_mismatch`; 503.

200 (the copy of the order trimmed):

HTTP 200

```json
{
  "deal": {
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
        "expiresAt": "2026-12-02T14:51:13.923Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
        "issuedAt": "2026-11-02T14:51:13.923Z",
        "acceptedAt": "2026-11-02T14:51:14.011Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.784Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b",
      "reference": "SO-CE19887017",
      "quoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
      "status": "commercially_authorized",
      "kind": "new",
      "baseOrderId": null,
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:51:14.116Z",
        "reference": "NET30-APPROVAL-12",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
      },
      "fulfillment": [],
      "partnerInventory": null,
      "customerTenantId": null,
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": null,
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 2
    },
    "history": [
      {
        "at": "2026-11-02T14:51:14.116Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      {
        "at": "2026-11-02T14:51:14.011Z",
        "actor": "Sam Seller",
        "event": "sales.order.opened"
      },
      "… 4 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:14.011Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "671ff901-4abe-463a-9b53-4dd435e8e8d1",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/671ff901-4abe-463a-9b53-4dd435e8e8d1"
  },
  "receipt": {
    "operationId": "671ff901-4abe-463a-9b53-4dd435e8e8d1",
    "actionKey": "sales.order.authorize",
    "actor": {
      "id": "74193626-4039-4536-8431-9d980afa88a7",
      "displayName": "Fran Finance"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:14.116Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "776878d5-e25a-40c1-883f-c3773c6bccf7",
    "reason": "Net 30 approved by finance",
    "reference": "NET30-APPROVAL-12",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/671ff901-4abe-463a-9b53-4dd435e8e8d1"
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
  "message": "Order SO-CE19887017 is commercially_authorized; only a pending order can be authorized.",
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

409 (the cited Stripe invoice is not paid):

HTTP 409

```json
{
  "error": "conflict",
  "code": "payment_not_verified",
  "message": "Stripe invoice in_6wbcnpz0nfy does not confirm payment of this order (invoice_not_paid).",
  "reason": "invoice_not_paid"
}
```

### `POST /orders/:orderId/fulfillment` — `sales.fulfillment.request`

Not called by the client yet. Requires a commercially authorized order. Body by kind:

- `new`, existing customer tenant: `{tenantId}`; the tenant must have no active/pilot/grace enterprise contract and no seat capacity (else 409 `tenant_already_contracted`: quote an expansion or renewal instead).
- `new`, no tenant yet: `{newTenant: {name? (default: the contracting organization), type? (B2B_DISTRICT default, B2B_NONPROFIT, B2B_FOUNDATION), firstAdmin: {name, email}}}`; also needs `tenants.manage` and a fresh `district:create` grant (operation `tenant.create`). The contract step creates the tenant.
- `expansion` / `renewal`: `{}`; the base order's tenant and contract (a `tenantId` that differs is 422 `tenant_mismatch`). A suspended contract is 409 `contract_suspended`.

Creates the five steps, enqueues `contract`, and moves the order to `provisioning`. Response 202 `{deal, order, operation, receipt}`; the receipt is scoped to the customer tenant when it exists (`deliveryStatus` `queued`), platform-scoped when the tenant is still to be created.

Errors: 401 (`step_up_required` for a new tenant); 403; 404 `order_not_found`; 409 `order_not_authorized`, `fulfillment_already_requested`, `order_not_fulfillable`, `tenant_already_contracted {contractId, seatPoolTotal}`, `contract_not_found`, `contract_suspended`, `idempotency_key_reused`; 422 `invalid_tenant_id`, `unknown_tenant`, `tenant_required`, `tenant_ambiguous`, `tenant_mismatch`, `invalid_new_tenant`; 503.

202 (existing tenant; the copy of the order trimmed):

HTTP 202

```json
{
  "deal": {
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
        "expiresAt": "2026-12-02T14:51:13.923Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
        "issuedAt": "2026-11-02T14:51:13.923Z",
        "acceptedAt": "2026-11-02T14:51:14.011Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.784Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b",
      "reference": "SO-CE19887017",
      "quoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
      "status": "provisioning",
      "kind": "new",
      "baseOrderId": null,
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:51:14.116Z",
        "reference": "NET30-APPROVAL-12",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
      "customerTenantId": "96ffbf37-e142-4c60-bb3a-2e7cfce6fd8a",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": "2026-11-02T14:51:14.255Z",
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:14.255Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.requested"
      },
      {
        "at": "2026-11-02T14:51:14.116Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      "… 5 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:14.011Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "318599ec-727f-41e7-a080-ee38bbd4e7c1",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "queued",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/318599ec-727f-41e7-a080-ee38bbd4e7c1"
  },
  "receipt": {
    "operationId": "318599ec-727f-41e7-a080-ee38bbd4e7c1",
    "actionKey": "sales.fulfillment.request",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:14.255Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "9b17d4f7-3821-435b-8c8f-037fabb5cae3",
    "reason": null,
    "reference": "SO-CE19887017",
    "deliveryStatus": "queued",
    "resource": {
      "type": "sales_order",
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/318599ec-727f-41e7-a080-ee38bbd4e7c1"
  }
}
```

202 (a new customer: the tenant is created by the contract step):

HTTP 202

```json
{
  "deal": {
    "id": "347d46ce-5f1b-4292-ab42-89deefcb2be0",
    "leadId": "ac9114d8-6a14-4b83-b7b7-6788f1e21ac4",
    "version": 4,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Northfield Schools",
    "payer": "Northfield Schools",
    "recipients": [
      {
        "kind": "district",
        "name": "Northfield Schools"
      }
    ],
    "pipeline": "closed_won",
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "78ed5834-1a36-4ff9-ad1e-25d05c795461",
        "revision": 1,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 120,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 1440000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 1440000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:16.489Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "e6affdfb95800dda6ddf6541a6211f19ef96e57937e4828982c03d1a193c253d",
        "issuedAt": "2026-11-02T14:51:16.489Z",
        "acceptedAt": "2026-11-02T14:51:16.528Z",
        "customerSignatory": "Pat Customer",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:16.447Z"
      }
    ],
    "order": {
      "id": "c59c33eb-c1e8-4e91-b027-8171a8170c32",
      "reference": "SO-010EA7D220",
      "quoteId": "78ed5834-1a36-4ff9-ad1e-25d05c795461",
      "status": "provisioning",
      "kind": "new",
      "baseOrderId": null,
      "seats": 120,
      "currency": "USD",
      "totalMinor": 1440000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "card",
      "authorization": {
        "kind": "payment",
        "at": "2026-11-02T14:51:16.584Z",
        "reference": "PAY-REF-1",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
      "customerTenantId": null,
      "customerTenantCreated": false,
      "newTenant": {
        "name": "Northfield Schools",
        "type": "B2B_DISTRICT"
      },
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": "2026-11-02T14:51:16.653Z",
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:16.653Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.requested"
      },
      {
        "at": "2026-11-02T14:51:16.585Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      "… 4 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:16.403Z",
    "updatedAt": "2026-11-02T14:51:16.528Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "36bd5eb7-a1a3-47aa-9ea7-bf85c993fe26",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/36bd5eb7-a1a3-47aa-9ea7-bf85c993fe26"
  },
  "receipt": {
    "operationId": "36bd5eb7-a1a3-47aa-9ea7-bf85c993fe26",
    "actionKey": "sales.fulfillment.request",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:16.653Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "308e279a-63a7-44ec-9172-693b880e81c3",
    "reason": null,
    "reference": "SO-010EA7D220",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "c59c33eb-c1e8-4e91-b027-8171a8170c32"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/36bd5eb7-a1a3-47aa-9ea7-bf85c993fe26"
  }
}
```

401 (a new tenant without the `district:create` grant):

HTTP 401

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "district:create",
  "operation": "tenant.create"
}
```

202 (an expansion):

HTTP 202

```json
{
  "deal": {
    "id": "6441c090-aec7-4889-8de6-200896d124c2",
    "leadId": "e16c41d8-db27-48e0-9848-2b69c31976b8",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Base Org 28d9",
    "payer": "Base Org 28d9",
    "recipients": [
      {
        "kind": "district",
        "name": "Base Org 28d9"
      }
    ],
    "pipeline": "closed_won",
    "kind": "expansion",
    "baseOrderId": "6b9a0c6a-815b-4ccc-a98d-3602aa3af395",
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "0ea244a9-cf16-4cd6-b656-493dde7a00eb",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 50,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 600000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 600000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:17.744Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "14c2fbe6f2c7fbb1cc3853d2cf499d4360ae667da70fd643e51c07441eaf7061",
        "issuedAt": "2026-11-02T14:51:17.744Z",
        "acceptedAt": "2026-11-02T14:51:17.784Z",
        "customerSignatory": "Pat",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "contract",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:17.709Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "caa7258f-4929-45eb-876d-c38bd1d3a15f",
      "reference": "SO-249611D7EF",
      "quoteId": "0ea244a9-cf16-4cd6-b656-493dde7a00eb",
      "status": "provisioning",
      "kind": "expansion",
      "baseOrderId": "6b9a0c6a-815b-4ccc-a98d-3602aa3af395",
      "seats": 50,
      "currency": "USD",
      "totalMinor": 600000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "card",
      "authorization": {
        "kind": "payment",
        "at": "2026-11-02T14:51:17.850Z",
        "reference": "in_6wbcnpz0nfy",
        "evidence": "stripe_invoice"
      },
      "collaborationLimits": {
        "source": "contract",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
      "customerTenantId": "fcf7eca2-3db6-4f95-b17a-834d25e3fc0b",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "9721f6a1-10fe-45d4-b0a5-5bc9e1226cd5",
      "fulfillmentRequestedAt": "2026-11-02T14:51:17.870Z",
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:17.870Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.requested"
      },
      {
        "at": "2026-11-02T14:51:17.850Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      "… 5 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:17.643Z",
    "updatedAt": "2026-11-02T14:51:17.784Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "911ee800-7381-42c5-a079-a7eb395136f7",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "queued",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/911ee800-7381-42c5-a079-a7eb395136f7"
  },
  "receipt": {
    "operationId": "911ee800-7381-42c5-a079-a7eb395136f7",
    "actionKey": "sales.fulfillment.request",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:17.870Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "bacbf14a-751e-489d-b3f0-1c3807c6def1",
    "reason": null,
    "reference": "SO-249611D7EF",
    "deliveryStatus": "queued",
    "resource": {
      "type": "sales_order",
      "id": "caa7258f-4929-45eb-876d-c38bd1d3a15f"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/911ee800-7381-42c5-a079-a7eb395136f7"
  }
}
```

409 (no authorization yet — nothing is provisioned):

HTTP 409

```json
{
  "error": "conflict",
  "code": "order_not_authorized",
  "message": "Order SO-CE19887017 has no commercial authorization; nothing is provisioned before it.",
  "status": "pending"
}
```

409 (the tenant already has a contract and capacity):

HTTP 409

```json
{
  "error": "conflict",
  "code": "tenant_already_contracted",
  "message": "The tenant already has an enterprise contract or seat capacity; quote an expansion or a renewal of its order instead.",
  "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed",
  "seatPoolTotal": 400
}
```

### `POST /orders/:orderId/fulfillment/retry` — `sales.fulfillment.retry`

The client's `retryFulfillment`, body `{step}`. Re-runs one failed, retryable step under a new generation; completed steps are never re-run. Response 202 `{deal, order, operation, receipt}`, tenant-scoped like the request.

Errors: 401; 403; 404 `order_not_found`; 409 `fulfillment_not_requested`, `order_not_fulfilling {status}`, `step_not_failed {state}`, `step_not_retryable {errorCode}`, `step_blocked {waitingFor}`, `idempotency_key_reused`; 422 `invalid_step`; 503.

202 (entitlements retried after billing came back; the copy of the order trimmed):

HTTP 202

```json
{
  "deal": {
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
        "expiresAt": "2026-12-02T14:51:13.923Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
        "issuedAt": "2026-11-02T14:51:13.923Z",
        "acceptedAt": "2026-11-02T14:51:14.011Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.784Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b",
      "reference": "SO-CE19887017",
      "quoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
      "status": "provisioning",
      "kind": "new",
      "baseOrderId": null,
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:51:14.116Z",
        "reference": "NET30-APPROVAL-12",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
            "seatLimit": 400,
            "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed"
          },
          "completedAt": "2026-11-02T14:51:14.310Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "limits": {
              "parentsPerLearner": 2,
              "caregiversPerLearner": 2,
              "districtAssignedTeachers": null,
              "districtAssignedTherapists": null,
              "parentInvitedTeachersPerLearner": 2,
              "parentInvitedTherapistsPerLearner": 2
            },
            "source": "catalog:premium@2026-08-15.1",
            "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed"
          },
          "completedAt": "2026-11-02T14:51:14.393Z"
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
            "mode": "new",
            "poolTotal": 400,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:51:14.414Z"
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
            "deploymentId": "94d8f486-a618-4e0a-b597-fc3bf7724155"
          },
          "completedAt": "2026-11-02T14:51:14.471Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "96ffbf37-e142-4c60-bb3a-2e7cfce6fd8a",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "888635e3-70bf-48b8-a93d-29717886e7ed",
      "fulfillmentRequestedAt": "2026-11-02T14:51:14.255Z",
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:14.774Z",
        "actor": "Sam Seller",
        "event": "sales.fulfillment.retried"
      },
      {
        "at": "2026-11-02T14:51:14.645Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_failed"
      },
      "… 11 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:14.011Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "76d68d13-d375-4dbf-8a8d-e71e84e648c4",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "queued",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/76d68d13-d375-4dbf-8a8d-e71e84e648c4"
  },
  "receipt": {
    "operationId": "76d68d13-d375-4dbf-8a8d-e71e84e648c4",
    "actionKey": "sales.fulfillment.retry",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:14.774Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "e89dbd57-3736-4ab0-8b81-9fd55ebfd653",
    "reason": null,
    "reference": "SO-CE19887017",
    "deliveryStatus": "queued",
    "resource": {
      "type": "sales_order",
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/76d68d13-d375-4dbf-8a8d-e71e84e648c4"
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

### `POST /deals/:dealId/close` — `sales.deal.close`

Not called by the client yet. Closes an open deal as lost. Body `{reason}` (5–1000 characters). Every open quote revision is withdrawn (`superseded`), so none can be accepted; the deal records `lostReason`, `closedAt`, `closedBy`. Response 200 `{deal, operation, receipt}`; the receipt's `reason` is the reason.

Errors: 401; 403 (Finance); 404 `deal_not_found`; 409 `deal_closed {pipeline}`, `idempotency_key_reused`; 422 `reason_required`; 503.

200:

HTTP 200

```json
{
  "deal": {
    "id": "f937e4ca-9d92-46c5-8c99-7af7730a5140",
    "leadId": "0f86fea8-8e9c-4ae0-81cc-19421a9b43d0",
    "version": 4,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Lost Cause ISD",
    "payer": "Lost Cause ISD",
    "recipients": [
      {
        "kind": "district",
        "name": "Lost Cause ISD"
      }
    ],
    "pipeline": "closed_lost",
    "kind": "new",
    "baseOrderId": null,
    "lostReason": "Board chose another vendor",
    "closedAt": "2026-11-02T14:51:19.221Z",
    "quotes": [
      {
        "id": "cbca108c-2ddc-4a09-9020-eb9b1a753e17",
        "revision": 1,
        "status": "superseded",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 10,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 120000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 120000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:18.982Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "bda762ebdb47aa0d0044bbea59fa15c581a8faab1b85aa06ec8d973e8c7e354b",
        "issuedAt": "2026-11-02T14:51:18.982Z",
        "acceptedAt": null,
        "customerSignatory": null,
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:18.945Z"
      }
    ],
    "order": null,
    "history": [
      {
        "at": "2026-11-02T14:51:19.221Z",
        "actor": "Sam Seller",
        "event": "sales.deal.closed_lost"
      },
      {
        "at": "2026-11-02T14:51:19.002Z",
        "actor": "Sam Seller",
        "event": "sales.quote.issued"
      },
      "… 2 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:18.911Z",
    "updatedAt": "2026-11-02T14:51:19.221Z"
  },
  "operation": {
    "operationId": "fcf058f4-df56-41cf-a947-ebf12e26bc26",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/fcf058f4-df56-41cf-a947-ebf12e26bc26"
  },
  "receipt": {
    "operationId": "fcf058f4-df56-41cf-a947-ebf12e26bc26",
    "actionKey": "sales.deal.close",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:19.221Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "8fe61682-097e-49c4-8c6b-882b522936bd",
    "reason": "Board chose another vendor",
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_deal",
      "id": "f937e4ca-9d92-46c5-8c99-7af7730a5140"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/fcf058f4-df56-41cf-a947-ebf12e26bc26"
  }
}
```

422:

HTTP 422

```json
{
  "error": "validation",
  "code": "reason_required",
  "field": "reason",
  "message": "why the deal was lost (5–1000 characters) is required"
}
```

### `POST /orders/:orderId/cancel` — `sales.order.cancel`

Not called by the client yet. Cancels an order before fulfillment (`pending` or `commercially_authorized`). Body `{reason}` (5–1000). Response 200 `{deal, order, operation, receipt}`.

Errors: 401; 403; 404 `order_not_found`; 409 `order_not_cancellable {status}`, `idempotency_key_reused`; 422 `reason_required`; 503.

200 (an authorized order cancelled before rollout):

HTTP 200

```json
{
  "deal": {
    "id": "e79e7af1-d2c4-49b7-9023-37eb1578037d",
    "leadId": "6af40cb7-900b-47e8-9955-50e08fc75ff8",
    "version": 4,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Cancel Co",
    "payer": "Cancel Co",
    "recipients": [
      {
        "kind": "district",
        "name": "Cancel Co"
      }
    ],
    "pipeline": "closed_won",
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "fba3f8ca-063c-4b1c-9199-0b1d58ee3d3a",
        "revision": 1,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 5,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 60000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 60000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:19.356Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "1a8edff6bac11527badfc56159015a7f95a2a31637223a65730e95278c87077c",
        "issuedAt": "2026-11-02T14:51:19.356Z",
        "acceptedAt": "2026-11-02T14:51:19.383Z",
        "customerSignatory": "Pat Customer",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:19.326Z"
      }
    ],
    "order": {
      "id": "8468c99e-f38c-4c34-a08b-5b725acfcd32",
      "reference": "SO-DC12900C31",
      "quoteId": "fba3f8ca-063c-4b1c-9199-0b1d58ee3d3a",
      "status": "cancelled",
      "kind": "new",
      "baseOrderId": null,
      "seats": 5,
      "currency": "USD",
      "totalMinor": 60000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "card",
      "authorization": {
        "kind": "payment",
        "at": "2026-11-02T14:51:19.461Z",
        "reference": "PAY-REF-1",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
      },
      "fulfillment": [],
      "partnerInventory": null,
      "customerTenantId": null,
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": null,
      "fulfillmentRequestedAt": null,
      "activatedAt": null,
      "cancelledAt": "2026-11-02T14:51:19.545Z",
      "cancelReason": "Customer withdrew before rollout",
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:19.545Z",
        "actor": "Sam Seller",
        "event": "sales.order.cancelled"
      },
      {
        "at": "2026-11-02T14:51:19.461Z",
        "actor": "Fran Finance",
        "event": "sales.order.authorized"
      },
      "… 4 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:19.297Z",
    "updatedAt": "2026-11-02T14:51:19.383Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "operation": {
    "operationId": "59828c8d-89b6-43d2-ad6b-a78ee5ae9cee",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/59828c8d-89b6-43d2-ad6b-a78ee5ae9cee"
  },
  "receipt": {
    "operationId": "59828c8d-89b6-43d2-ad6b-a78ee5ae9cee",
    "actionKey": "sales.order.cancel",
    "actor": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "displayName": "Sam Seller"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:19.545Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "476e5636-8d00-4896-b726-eac1686b66e3",
    "reason": "Customer withdrew before rollout",
    "reference": "SO-DC12900C31",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "8468c99e-f38c-4c34-a08b-5b725acfcd32"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/59828c8d-89b6-43d2-ad6b-a78ee5ae9cee"
  }
}
```

409 (an active order):

HTTP 409

```json
{
  "error": "conflict",
  "code": "order_not_cancellable",
  "message": "Order SO-DA358E10D1 is active; only an order not yet in fulfillment can be cancelled.",
  "status": "active"
}
```

### `POST /orders/:orderId/suspend` and `/resume` — `sales.order.suspend` + step-up `order:suspend`

Not called by the client yet. Body `{reason}` (5–1000). Suspend: an `active` order becomes `suspended`, together with every other active order on the same contract, and the contract's status becomes `suspended`. Resume: the reverse, back to `active`. Needs a fresh grant (operation `sales.order.suspend` or `sales.order.resume`, scope `order:suspend`). Response 200 `{deal, order, contract: {id, status}, operation, receipt}`; the receipt is scoped to the customer tenant.

Errors: 401 `step_up_required`; 403 (Sales); 404 `order_not_found`; 409 `order_not_active {status}` (suspend; `expired` included), `order_not_suspended {status}` (resume), `contract_not_found`, `idempotency_key_reused`; 422 `reason_required`; 503.

200 (suspend):

HTTP 200

```json
{
  "deal": {
    "id": "2884dded-3d53-4cd2-b3f3-6efa981b5da9",
    "leadId": "47606c44-d27c-4984-bee8-113ebd4971d0",
    "version": 4,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Base Org 9e2d",
    "payer": "Base Org 9e2d",
    "recipients": [
      {
        "kind": "district",
        "name": "Base Org 9e2d"
      }
    ],
    "pipeline": "closed_won",
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "2f630b5a-9653-479a-b3af-207277ebc1d0",
        "revision": 1,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 30,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 360000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 360000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:19.690Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "798206f19ff8f6e3c014dfdf9fe999c5ac64e44381cb9405e84c9fd48e949b9f",
        "issuedAt": "2026-11-02T14:51:19.690Z",
        "acceptedAt": "2026-11-02T14:51:19.720Z",
        "customerSignatory": "Pat Customer",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:19.659Z"
      }
    ],
    "order": {
      "id": "5ba40c1a-5730-4c1d-a98a-402d03fbc44f",
      "reference": "SO-DA358E10D1",
      "quoteId": "2f630b5a-9653-479a-b3af-207277ebc1d0",
      "status": "suspended",
      "kind": "new",
      "baseOrderId": null,
      "seats": 30,
      "currency": "USD",
      "totalMinor": 360000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "card",
      "authorization": {
        "kind": "payment",
        "at": "2026-11-02T14:51:19.764Z",
        "reference": "PAY-REF-1",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
            "seatLimit": 30,
            "contractId": "2c3dbd10-69c6-4e09-99f7-abade957f7c7"
          },
          "completedAt": "2026-11-02T14:51:19.825Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "limits": {
              "parentsPerLearner": 2,
              "caregiversPerLearner": 2,
              "districtAssignedTeachers": null,
              "districtAssignedTherapists": null,
              "parentInvitedTeachersPerLearner": 2,
              "parentInvitedTherapistsPerLearner": 2
            },
            "source": "catalog:premium@2026-08-15.1",
            "contractId": "2c3dbd10-69c6-4e09-99f7-abade957f7c7"
          },
          "completedAt": "2026-11-02T14:51:19.864Z"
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
            "mode": "new",
            "poolTotal": 30,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:51:19.901Z"
        },
        {
          "step": "entitlements",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "expiresAt": "2028-08-01T14:51:19.981Z",
            "seatLimit": 30,
            "couponCode": "SO-5BA40C1A57304C1DA98A402D03FBC44F",
            "provisioned": true,
            "durationDays": 638
          },
          "completedAt": "2026-11-02T14:51:19.963Z"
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
            "deploymentId": "701fe44e-9073-4bfe-83cf-2a326858fc0b"
          },
          "completedAt": "2026-11-02T14:51:19.931Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "5148dd9b-dc78-4aeb-962b-b4981dedaeb4",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "2c3dbd10-69c6-4e09-99f7-abade957f7c7",
      "fulfillmentRequestedAt": "2026-11-02T14:51:19.800Z",
      "activatedAt": "2026-11-02T14:51:19.963Z",
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": "2026-11-02T14:51:20.100Z",
      "suspensionReason": "Non-payment, 60 days",
      "resumedAt": null,
      "version": 4
    },
    "history": [
      {
        "at": "2026-11-02T14:51:20.100Z",
        "actor": "Fran Finance",
        "event": "sales.order.suspended"
      },
      {
        "at": "2026-11-02T14:51:20.015Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      "… 10 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.order.suspend"
    ],
    "createdAt": "2026-11-02T14:51:19.628Z",
    "updatedAt": "2026-11-02T14:51:19.720Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "contract": {
    "id": "2c3dbd10-69c6-4e09-99f7-abade957f7c7",
    "status": "suspended"
  },
  "operation": {
    "operationId": "df5d505a-24ab-45b6-981b-6dbdac111429",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/df5d505a-24ab-45b6-981b-6dbdac111429"
  },
  "receipt": {
    "operationId": "df5d505a-24ab-45b6-981b-6dbdac111429",
    "actionKey": "sales.order.suspend",
    "actor": {
      "id": "74193626-4039-4536-8431-9d980afa88a7",
      "displayName": "Fran Finance"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:20.100Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "aec0377a-debe-4c14-8b58-58e841b2033f",
    "reason": "Non-payment, 60 days",
    "reference": "SO-DA358E10D1",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "5ba40c1a-5730-4c1d-a98a-402d03fbc44f"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/df5d505a-24ab-45b6-981b-6dbdac111429"
  }
}
```

401:

HTTP 401

```json
{
  "error": "step_up_required",
  "code": "step_up_required",
  "scope": "order:suspend",
  "operation": "sales.order.suspend"
}
```

200 (resume):

HTTP 200

```json
{
  "deal": {
    "id": "2884dded-3d53-4cd2-b3f3-6efa981b5da9",
    "leadId": "47606c44-d27c-4984-bee8-113ebd4971d0",
    "version": 4,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Base Org 9e2d",
    "payer": "Base Org 9e2d",
    "recipients": [
      {
        "kind": "district",
        "name": "Base Org 9e2d"
      }
    ],
    "pipeline": "closed_won",
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "2f630b5a-9653-479a-b3af-207277ebc1d0",
        "revision": 1,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 30,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 360000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 360000,
        "termStart": "2027-08-01",
        "termEnd": "2028-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:19.690Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "798206f19ff8f6e3c014dfdf9fe999c5ac64e44381cb9405e84c9fd48e949b9f",
        "issuedAt": "2026-11-02T14:51:19.690Z",
        "acceptedAt": "2026-11-02T14:51:19.720Z",
        "customerSignatory": "Pat Customer",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:19.659Z"
      }
    ],
    "order": {
      "id": "5ba40c1a-5730-4c1d-a98a-402d03fbc44f",
      "reference": "SO-DA358E10D1",
      "quoteId": "2f630b5a-9653-479a-b3af-207277ebc1d0",
      "status": "active",
      "kind": "new",
      "baseOrderId": null,
      "seats": 30,
      "currency": "USD",
      "totalMinor": 360000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "card",
      "authorization": {
        "kind": "payment",
        "at": "2026-11-02T14:51:19.764Z",
        "reference": "PAY-REF-1",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
            "seatLimit": 30,
            "contractId": "2c3dbd10-69c6-4e09-99f7-abade957f7c7"
          },
          "completedAt": "2026-11-02T14:51:19.825Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "limits": {
              "parentsPerLearner": 2,
              "caregiversPerLearner": 2,
              "districtAssignedTeachers": null,
              "districtAssignedTherapists": null,
              "parentInvitedTeachersPerLearner": 2,
              "parentInvitedTherapistsPerLearner": 2
            },
            "source": "catalog:premium@2026-08-15.1",
            "contractId": "2c3dbd10-69c6-4e09-99f7-abade957f7c7"
          },
          "completedAt": "2026-11-02T14:51:19.864Z"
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
            "mode": "new",
            "poolTotal": 30,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:51:19.901Z"
        },
        {
          "step": "entitlements",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "expiresAt": "2028-08-01T14:51:19.981Z",
            "seatLimit": 30,
            "couponCode": "SO-5BA40C1A57304C1DA98A402D03FBC44F",
            "provisioned": true,
            "durationDays": 638
          },
          "completedAt": "2026-11-02T14:51:19.963Z"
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
            "deploymentId": "701fe44e-9073-4bfe-83cf-2a326858fc0b"
          },
          "completedAt": "2026-11-02T14:51:19.931Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "5148dd9b-dc78-4aeb-962b-b4981dedaeb4",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "2c3dbd10-69c6-4e09-99f7-abade957f7c7",
      "fulfillmentRequestedAt": "2026-11-02T14:51:19.800Z",
      "activatedAt": "2026-11-02T14:51:19.963Z",
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": "2026-11-02T14:51:20.100Z",
      "suspensionReason": "Non-payment, 60 days",
      "resumedAt": "2026-11-02T14:51:20.164Z",
      "version": 5
    },
    "history": [
      {
        "at": "2026-11-02T14:51:20.164Z",
        "actor": "Fran Finance",
        "event": "sales.order.resumed"
      },
      {
        "at": "2026-11-02T14:51:20.100Z",
        "actor": "Fran Finance",
        "event": "sales.order.suspended"
      },
      "… 11 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.order.suspend"
    ],
    "createdAt": "2026-11-02T14:51:19.628Z",
    "updatedAt": "2026-11-02T14:51:19.720Z"
  },
  "order": "… same object as deal.order (trimmed)",
  "contract": {
    "id": "2c3dbd10-69c6-4e09-99f7-abade957f7c7",
    "status": "active"
  },
  "operation": {
    "operationId": "649b8563-0c04-4b7b-a34d-84965c2aa836",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/api/admin-svc/platform/receipts/649b8563-0c04-4b7b-a34d-84965c2aa836"
  },
  "receipt": {
    "operationId": "649b8563-0c04-4b7b-a34d-84965c2aa836",
    "actionKey": "sales.order.resume",
    "actor": {
      "id": "74193626-4039-4536-8431-9d980afa88a7",
      "displayName": "Fran Finance"
    },
    "impersonator": null,
    "at": "2026-11-02T14:51:20.164Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "188a58c9-7184-427f-ac91-1b3f1e6fc575",
    "reason": "Paid in full",
    "reference": "SO-DA358E10D1",
    "deliveryStatus": "none",
    "resource": {
      "type": "sales_order",
      "id": "5ba40c1a-5730-4c1d-a98a-402d03fbc44f"
    },
    "scope": {},
    "receiptPath": "/api/admin-svc/platform/receipts/649b8563-0c04-4b7b-a34d-84965c2aa836"
  }
}
```

409 (resume an active order):

HTTP 409

```json
{
  "error": "conflict",
  "code": "order_not_suspended",
  "message": "Order SO-DA358E10D1 is active; only a suspended order can be resumed.",
  "status": "active"
}
```

### What a partially failed order reads like

`GET /deals/:dealId` after the first pass: `entitlements` failed after five transient billing failures (retryable); the other steps, collaboration limits included, are done. History trimmed.

HTTP 200

```json
{
  "deal": {
    "id": "dd04d899-2cb8-4eb1-b1ff-314d9706f472",
    "leadId": "ed38ef0a-052c-46f9-9bc3-82a287d2189c",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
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
    "kind": "new",
    "baseOrderId": null,
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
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
        "expiresAt": "2026-12-02T14:51:13.923Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "c174df4bd980092c3c5f7cf7b2260e1b9fdb3d8e393d5a3fcf670213a2c45898",
        "issuedAt": "2026-11-02T14:51:13.923Z",
        "acceptedAt": "2026-11-02T14:51:14.011Z",
        "customerSignatory": "Dana Rivera, Director of Curriculum",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "catalog:premium@2026-08-15.1",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:13.784Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "1bbc6c3a-9e30-468b-bf98-ba138b652d4b",
      "reference": "SO-CE19887017",
      "quoteId": "ea1999f8-19c6-4cc1-b9cf-9b1d7ac1eb1e",
      "status": "partially_failed",
      "kind": "new",
      "baseOrderId": null,
      "seats": 400,
      "currency": "USD",
      "totalMinor": 4800000,
      "termStart": "2027-08-01",
      "termEnd": "2028-07-31",
      "billing": "invoice_net_terms",
      "authorization": {
        "kind": "net_terms",
        "at": "2026-11-02T14:51:14.116Z",
        "reference": "NET30-APPROVAL-12",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "catalog:premium@2026-08-15.1",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
            "seatLimit": 400,
            "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed"
          },
          "completedAt": "2026-11-02T14:51:14.310Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "limits": {
              "parentsPerLearner": 2,
              "caregiversPerLearner": 2,
              "districtAssignedTeachers": null,
              "districtAssignedTherapists": null,
              "parentInvitedTeachersPerLearner": 2,
              "parentInvitedTherapistsPerLearner": 2
            },
            "source": "catalog:premium@2026-08-15.1",
            "contractId": "888635e3-70bf-48b8-a93d-29717886e7ed"
          },
          "completedAt": "2026-11-02T14:51:14.393Z"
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
            "mode": "new",
            "poolTotal": 400,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:51:14.414Z"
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
            "deploymentId": "94d8f486-a618-4e0a-b597-fc3bf7724155"
          },
          "completedAt": "2026-11-02T14:51:14.471Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "96ffbf37-e142-4c60-bb3a-2e7cfce6fd8a",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "888635e3-70bf-48b8-a93d-29717886e7ed",
      "fulfillmentRequestedAt": "2026-11-02T14:51:14.255Z",
      "activatedAt": null,
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:14.645Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_failed"
      },
      {
        "at": "2026-11-02T14:51:14.474Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      "… 10 older event(s) trimmed"
    ],
    "capabilities": [
      "sales.fulfillment.retry"
    ],
    "createdAt": "2026-11-02T14:51:13.677Z",
    "updatedAt": "2026-11-02T14:51:14.011Z"
  },
  "readAt": "2026-11-02T14:51:14.678Z"
}
```

### What a fulfilled renewal reads like

`GET /deals/:dealId` for a renewal deal after fulfillment. History trimmed.

HTTP 200

```json
{
  "deal": {
    "id": "7d94ca19-40ab-4d94-a4c6-48325b3a2df3",
    "leadId": "e16c41d8-db27-48e0-9848-2b69c31976b8",
    "version": 5,
    "salesOwner": {
      "id": "3a03c663-2eac-4858-be91-240272c6864d",
      "name": "Sam Seller"
    },
    "contractingOrganization": "Base Org 28d9",
    "payer": "Base Org 28d9",
    "recipients": [
      {
        "kind": "district",
        "name": "Base Org 28d9"
      }
    ],
    "pipeline": "closed_won",
    "kind": "renewal",
    "baseOrderId": "6b9a0c6a-815b-4ccc-a98d-3602aa3af395",
    "lostReason": null,
    "closedAt": null,
    "quotes": [
      {
        "id": "6b6a6e9d-c7bf-40d2-83b8-e8fd5a5ec6bb",
        "revision": 2,
        "status": "accepted",
        "lines": [
          {
            "label": "AIVO Enterprise — per seat, per month",
            "seats": 300,
            "offerId": "enterprise",
            "unitMinor": 1000,
            "termMonths": 12,
            "totalMinor": 3600000,
            "offerVersion": "2026-08-15.1",
            "discountMinor": 0
          }
        ],
        "currency": "USD",
        "totalMinor": 3600000,
        "termStart": "2028-08-01",
        "termEnd": "2029-07-31",
        "billing": "card",
        "netTermsDays": null,
        "poReference": null,
        "validation": {
          "ok": true,
          "issues": [],
          "requiresApproval": false
        },
        "expiresAt": "2026-12-02T14:51:18.529Z",
        "catalogVersion": "2026-08-15.1",
        "priceDigest": "ed5e23be56f160706166c29b396d5536f46b90551a6cb72b1c5fc1ee99d3b51d",
        "issuedAt": "2026-11-02T14:51:18.529Z",
        "acceptedAt": "2026-11-02T14:51:18.554Z",
        "customerSignatory": "Pat Customer",
        "supersededByQuoteId": null,
        "collaborationLimits": {
          "source": "contract",
          "parentsPerLearner": 2,
          "caregiversPerLearner": 2,
          "districtAssignedTeachers": null,
          "districtAssignedTherapists": null,
          "parentInvitedTeachersPerLearner": 2,
          "parentInvitedTherapistsPerLearner": 2
        },
        "createdAt": "2026-11-02T14:51:18.502Z"
      },
      "… 1 older revision(s) trimmed"
    ],
    "order": {
      "id": "29b60bcb-11e4-4284-84a6-06f60b8e2ced",
      "reference": "SO-BBDB79BFA5",
      "quoteId": "6b6a6e9d-c7bf-40d2-83b8-e8fd5a5ec6bb",
      "status": "active",
      "kind": "renewal",
      "baseOrderId": "6b9a0c6a-815b-4ccc-a98d-3602aa3af395",
      "seats": 300,
      "currency": "USD",
      "totalMinor": 3600000,
      "termStart": "2028-08-01",
      "termEnd": "2029-07-31",
      "billing": "card",
      "authorization": {
        "kind": "payment",
        "at": "2026-11-02T14:51:18.580Z",
        "reference": "PAY-REF-1",
        "evidence": "attestation"
      },
      "collaborationLimits": {
        "source": "contract",
        "parentsPerLearner": 2,
        "caregiversPerLearner": 2,
        "districtAssignedTeachers": null,
        "districtAssignedTherapists": null,
        "parentInvitedTeachersPerLearner": 2,
        "parentInvitedTherapistsPerLearner": 2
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
            "endsAt": "2029-07-31T23:59:59.999Z",
            "seatLimit": 300,
            "contractId": "9721f6a1-10fe-45d4-b0a5-5bc9e1226cd5",
            "endsAtBefore": "2028-07-31T23:59:59.999Z",
            "seatLimitBefore": 450
          },
          "completedAt": "2026-11-02T14:51:18.641Z"
        },
        {
          "step": "collaboration_limits",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "limits": {
              "parentsPerLearner": 2,
              "caregiversPerLearner": 2,
              "districtAssignedTeachers": null,
              "districtAssignedTherapists": null,
              "parentInvitedTeachersPerLearner": 2,
              "parentInvitedTherapistsPerLearner": 2
            },
            "source": "contract",
            "contractId": "9721f6a1-10fe-45d4-b0a5-5bc9e1226cd5"
          },
          "completedAt": "2026-11-02T14:51:18.680Z"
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
            "mode": "renewal",
            "poolTotal": 300,
            "provisioned": true
          },
          "completedAt": "2026-11-02T14:51:18.697Z"
        },
        {
          "step": "entitlements",
          "state": "done",
          "error": null,
          "errorCode": null,
          "retryable": false,
          "attempts": 1,
          "generation": 1,
          "outcome": {
            "expiresAt": "2029-08-01T14:51:18.805Z",
            "seatLimit": 300,
            "couponCode": "SO-29B60BCB11E4428484A606F60B8E2CED",
            "provisioned": true,
            "durationDays": 1003
          },
          "completedAt": "2026-11-02T14:51:18.793Z"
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
            "reused": true,
            "deploymentId": "b0c46335-0196-4281-af8f-44a8efee19b0"
          },
          "completedAt": "2026-11-02T14:51:18.737Z"
        }
      ],
      "partnerInventory": null,
      "customerTenantId": "fcf7eca2-3db6-4f95-b17a-834d25e3fc0b",
      "customerTenantCreated": false,
      "newTenant": null,
      "enterpriseContractId": "9721f6a1-10fe-45d4-b0a5-5bc9e1226cd5",
      "fulfillmentRequestedAt": "2026-11-02T14:51:18.602Z",
      "activatedAt": "2026-11-02T14:51:18.793Z",
      "cancelledAt": null,
      "cancelReason": null,
      "suspendedAt": null,
      "suspensionReason": null,
      "resumedAt": null,
      "version": 3
    },
    "history": [
      {
        "at": "2026-11-02T14:51:18.843Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      {
        "at": "2026-11-02T14:51:18.746Z",
        "actor": "Fulfillment worker",
        "event": "sales.fulfillment.step_done"
      },
      "… 10 older event(s) trimmed"
    ],
    "capabilities": [],
    "createdAt": "2026-11-02T14:51:18.448Z",
    "updatedAt": "2026-11-02T14:51:18.554Z"
  }
}
```

## Client changes needed

The server matches the client's paths and fields; these are the places where the client must change to use the whole workflow. No `apps/**` file was edited.

1. **BFF allowlist** (`apps/platform-admin/src/lib/platform-api/bff-allowlist.ts`): add `GET /api/admin-svc/deals/:param`, `POST /api/admin-svc/quotes/:param/accept`, `POST /api/admin-svc/orders/:param/authorize`, `POST /api/admin-svc/orders/:param/fulfillment`, `POST /api/admin-svc/deals/:param/close`, `POST /api/admin-svc/orders/:param/cancel`, `POST /api/admin-svc/orders/:param/suspend` and `POST /api/admin-svc/orders/:param/resume`. The five routes the client calls today are already allowlisted.
2. **Step-up.** Issue needs an `x-step-up-token` for operation `sales.quote.issue`; `issueQuote` sends none today and gets the typed 401. Authorize, suspend/resume and new-tenant fulfillment need theirs too.
3. **New calls.** The client has no call for accept, authorize, request fulfillment, close, cancel, suspend or resume, and no UI for expansion/renewal deals (`kind`, `baseOrderId`) or for editing a draft's `collaborationLimits`.
4. **Sales owner.** `salesOwner` is `{id, name}`; the client's `nameOf` reads `name`. When the owner has no name on record, `name` is `null` and the client shows an empty string rather than "Unassigned".
5. **Additive fields** the client ignores today: deal `kind`, `baseOrderId`, `lostReason`, `closedAt`, `createdAt`, `updatedAt`; quote `collaborationLimits`, `catalogVersion`, `priceDigest`, `issuedAt`, `acceptedAt`, `customerSignatory`, `supersededByQuoteId`, `createdAt`, `totalMinor`; line `termMonths`; order `kind`, `baseOrderId`, `seats`, `currency`, `totalMinor`, `termStart`, `termEnd`, `billing`, `authorization.reference`, `authorization.evidence`, `collaborationLimits`, `customerTenantId`, `customerTenantCreated`, `newTenant`, `enterpriseContractId`, `fulfillmentRequestedAt`, `activatedAt`, `cancelledAt`, `cancelReason`, `suspendedAt`, `suspensionReason`, `resumedAt`, `version`; step `errorCode`, `attempts`, `generation`, `outcome`, `completedAt`; price option `interval`, `priceSource`; list `nextCursor`, `limit`, `readAt`.
6. **Capabilities.** The deal's `capabilities` may also contain `sales.order.authorize`, `sales.order.suspend`, `sales.deal.close` and `sales.order.cancel`. The client's filter keeps any string, so nothing breaks.
7. **Fulfillment list.** `order.fulfillment` is empty until fulfillment is requested.

## Migrations

| File | Change | Down |
|---|---|---|
| `0377_sales_deals_quotes` | `sales_deals` (kind, base order, lost reason; one OPEN deal per lead; `version`), `sales_quotes` (revision per deal, priced lines, collaboration limits, validation, digest) and the `sales_quotes_guard` immutability/transition trigger | drops both tables and the trigger; rows exported first (`destructive-exports.json`) |
| `0378_sales_orders_fulfillment` | `sales_orders` (kind, base order, limits, authorization CHECK and evidence, new-tenant request, cancel/suspend/resume fields) and `sales_fulfillment_steps` (unique per order and step) with the `sales_fulfillment_requires_authorization` trigger; the `sales_deals.base_order_id` FK | drops the FK, both tables and the trigger; rows exported first; what fulfillment created elsewhere (tenants, contracts and their seat/term changes, pools, subscriptions, deployments) is not undone |

Renumbered from 0374/0375 to 0377/0378 after rebasing onto `claude/great-bardeen-kqpn14` @ 7f558b71a (0374–0376 are other workstreams'); journal `when` values 1792526404478 and 1792526404479. The full chain 0000–0378 applies to an empty database. Neither table has a learner, user, child or subject column, so the erasure fence does not apply.

## Tests and checks

All run on 2026-11-02 against `postgres://…/aivo_r2_1` (Postgres 16), recreated empty and migrated from 0000.

| Command | Result |
|---|---|
| `cd services/admin-svc && DATABASE_URL=… node --test --import tsx tests/s1-sales-workflow.test.ts` | 12 / 12 pass |
| `cd services/admin-svc && DATABASE_URL=… node --test --import tsx tests/*.test.ts` (full suite) | 432 / 432 pass (includes the 12 above) |
| `cd services/admin-svc && npx tsc --noEmit -p .` | clean |
| `cd services/billing-svc && DATABASE_URL=… node --test --import tsx tests/*.test.ts` (full suite, includes `sales-seat-pool.test.ts`) | 432 / 432 pass |
| `cd services/billing-svc && npx tsc --noEmit -p .` | clean |
| `cd services/identity-svc && DATABASE_URL=… npx tsx --test tests/rt08-sales-tenants.test.ts` | 1 / 1 pass |
| `cd services/identity-svc && npx tsc --noEmit -p .` | clean |
| `pnpm --filter @aivo/security test` (pinned matrix + three RT-08 tests) | 178 / 178 pass |
| `pnpm --filter @aivo/db run db:migrate` on an empty database | 379 migrations (0000–0378) applied |
| `pnpm --filter @aivo/db run db:check:down` | OK, every migration has a down file |
| `AIVO_TEST_DATABASE_URL=… npx vitest run src/__tests__/schema-migration-parity.test.ts` (packages/db) | 1 / 1 pass |
| Down then up of 0378 and 0377 in one rolled-back transaction | both downs and both ups apply cleanly |

The identity-svc full suite was not run; only the new route's test.

What `s1-sales-workflow.test.ts` proves, against real Postgres, with billing-svc's real internal routes (seat-pool provision, pilot provision) and identity-svc's real internal tenant route booted in-process as the service-to-service targets:

- **Lifecycle:** deal → quote r1 → r2 supersedes r1 → issue refused without a grant and with a wrong-scope grant → issued → accepted (order `pending`, deal `closed_won`, lead status unchanged) → fulfillment refused before authorization → authorized by Finance → fulfilled; the contract carries the quote's limits; contract, pool, tenant seat limit, subscription and deployment exist exactly once.
- **Failures and retry:** entitlements fails transiently five times and becomes `failed` and retryable; a replayed dead letter of a failed step does not run it; a done step cannot be retried; retrying entitlements alone does not call the seat-pool route again; a redelivered row for a finished step does not call billing.
- **New customer:** fulfillment without a tenant needs the `district:create` grant (typed 401), then the contract step creates the tenant (one tenant, one invite, the order records it) and every other step continues with it.
- **Expansion and renewal:** another lead cannot build on the order (422); an expansion past the contract end and a renewal that does not extend it fail validation; billing applies the expansion's pool change but loses its response on every attempt, the step is retried by the outbox and by hand, and the pool and contract still grow by exactly 50; a Stripe invoice cited as payment is refused while unpaid and verified once paid; the renewal moves the contract end and sets seats on the contract and pool.
- **Lifecycle endings:** close needs a reason, Finance cannot close, closing withdraws the issued quote so it cannot be accepted, and the lead can open a new deal; an authorized order is cancelled and cannot then be fulfilled, an active one cannot be cancelled; suspend needs Finance and the `order:suspend` grant, suspends the contract and resume restores it; an order past its term reads `expired` and cannot be suspended.
- **Partner deal, idempotency, database guards, denials, isolation, pagination, audit coupling and fail-closed reads** as before.

## Not done, and why

- **Price campaign console, RT-09, RT-10.** Other workstreams.
- **Negotiated discounts and approval.** `discountMinor` is always 0 and `requiresApproval` always `false`: there is no discount-approval policy.
- **Consumer plans on a quote.** Pro and Premium are per-learner household prices; nothing in this workflow could provision them.
- **Issuing the Stripe invoice.** Only verified when Finance cites one that billing-svc already mirrors; nothing here creates invoices.
- **Refunds on cancel.** Cancelling an authorized order records it; any refund is a Finance billing action.
- **Seat allocation to schools.** The order mints the district pool only. Allocation stays with the district (`POST /api/billing/:tenantId/allocate`, RT-03).
- **Suspending a tenant's logins.** Order suspension suspends the contract; locking users out stays the separate `tenant:suspend` operation.
- **Shortening an expansion when a renewal lowers the seat count below allocations.** Refused (`seat_pool_below_allocated`); deallocating first is the district's job.
- **OpenAPI.** `packages/api-client` was not regenerated (the integrator does it at merge).
- **Not exercised here:** a deployed environment, the real identity-svc step-up exchange (a test stub verifies scope and signature), comms delivery of the first-admin invite, and the platform-admin UI.
