# Coupon Security

_Last updated: 2026-07-02_

Threat model and controls for the coupon engine
(`services/billing-svc/src/routes/coupons.ts`, migrations 0090 + 0146).

## Brute-force code discovery

- **High-entropy generation**: bulk codes are `PREFIX-` + 10 chars from an
  unambiguous 31-character alphabet (no I/L/O/0/1), drawn with
  `crypto.randomInt` (no modulo bias) — ≈49 bits per code.
- **Validate endpoint rate limit**: the public `POST /coupons/validate` is
  limited to 30/min **per IP** (first `x-forwarded-for` hop). The bucket is
  Postgres-backed (`billing_rate_limits`, atomic
  `INSERT … ON CONFLICT … RETURNING`), so the limit holds across replicas —
  an attacker cannot spread probing across pods.
- **Redeem endpoint rate limit**: 10/min **per authenticated user** on the
  same durable-bucket mechanism (redeeming requires a valid JWT to begin
  with).
- **Probe visibility**: every validate call is audited
  (`billing.coupon.validated`) with result, reason, caller IP, and UA;
  failed redemption attempts land on the ledger with machine reasons —
  repeated failures are queryable per code/campaign via the analytics
  endpoint (`failureReasons`).

At 30 guesses/min/IP against a 31^10 space, enumeration is not practical.

## Race conditions & over-redemption

The redemption slot is claimed with a guarded atomic UPDATE
(`… WHERE redemptions < max_redemptions RETURNING`) **inside** the
provisioning transaction. Postgres row-locking serializes concurrent
same-code redemptions; the guard is re-evaluated against committed state, so
exactly `max_redemptions` claims can ever succeed, and a downstream failure
rolls the claimed slot back. Per-user caps are re-read **under that row
lock**, closing the same-user race too. Covered by a live concurrency test
(8 parallel redeemers, 3 slots → exactly 3 subscriptions).

## Cross-tenant / cross-account misuse

- Redemption is **tenant-scoped server-side**: a non-platform-admin JWT can
  only redeem for its own `tenantId` (403 `tenant_mismatch` otherwise).
- **Email-bound codes** (`assigned_email`) only redeem for the JWT whose
  email matches (case-insensitive); mismatches get 403
  `coupon_not_assigned_to_user` and a failed-ledger row.
- Public validation never returns `assigned_email` — it reveals only *that*
  a code is email-bound (`emailBound: true`), never to whom, so validation
  can't be used to confirm whether a given address holds a coupon.
- Role floor: redemption requires an authenticated JWT (PARENT minimum);
  admin routes require PLATFORM_ADMIN at billing-svc **and** at the admin-svc
  proxy (two independent 401/403 gates, both covered by tests).

## Code storage (plaintext, deliberate)

Codes are stored as the `billing_coupons` primary key in plaintext. This is
an explicit product decision, not an oversight: platform admins are the
distribution channel and must be able to re-read codes from the console to
hand them to pilots (the list/detail views display them). Compensating
controls:

- The table lives in the central Postgres alongside other sensitive
  operational data (same encryption-at-rest / access posture).
- Codes are **never logged**: audit details for bulk generation carry batch
  metadata only (count/prefix/campaign); web/mobile clients send codes in
  POST bodies only, never URLs (a path-hygiene test asserts codes cannot
  land in access logs).
- A leaked code is bounded by its own controls: redemption caps, per-user
  caps, email binding, validity window, tenant scoping, instant deactivation
  (soft kill), and full ledger visibility of every attempt.

If the product ever drops the "console re-displays codes" requirement,
migrate to `code_hash` (the lookup already normalizes via
`UPPER(TRIM(code))` and can hash the same input).

## CSV import sanitization

Bulk email assignment trims, lowercases, validates the format of every
address, and rejects count mismatches **before any insert**. The import is
values-only (no formulas/macros are ever interpreted; addresses are stored as
plain varchar and rendered as text).

## Audit trail

| Action | Trail |
|---|---|
| create / bulk-generate / disable | billing-svc `audit_events` + admin-svc `admin_audit_log` (operator identity) |
| validate (every call) | `billing.coupon.validated` with result/reason/IP/UA |
| redeem (success) | `billing.coupon.redeemed` + ledger row with grant details |
| redeem (failure) | ledger row with machine `failure_reason` |
| entitlement expiry | enforced at read time; subscription rows retain full provenance metadata |

Nothing is ever hard-deleted: deactivation is a flag, the ledger is
append-only, and grants expire rather than vanish.

## Injection & input handling

All SQL goes through drizzle's parameterized `sql` template (no string
concatenation). Request bodies are validated by Fastify JSON schemas
(`services/billing-svc/src/routes/schemas.ts`) plus explicit server-side
checks (code charset, discount bounds, duration bounds ≤ 3650 days — also
guarding against corrupted DB values at redeem time, email format, count
1–500, prefix charset).
