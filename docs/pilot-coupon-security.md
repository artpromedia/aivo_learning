# Pilot Coupon Security

_Last updated: 2026-07-02_

Pilot-specific security posture. The full engine threat model (brute force,
race safety, storage, injection, audit) is
[coupon-security.md](coupon-security.md) — everything there applies to pilot
codes; this page adds what is unique to the pilot paths.

## The internal pilot-provision route

`POST /api/billing/internal/pilots/provision` is **service-to-service only**:

- Gated by `x-service-token` (`INTERNAL_SERVICE_TOKEN`, required in
  production); missing/wrong tokens are 401 (test-covered).
- Only identity-svc's pilot orchestration calls it, itself gated by
  PLATFORM_ADMIN **plus a step-up token** (`pilot.create` scope) and
  rate-limited to 10 pilot creations/hour.
- Input is strictly validated (tenant id, plan/tier charsets, seat-limit
  bounds, coupon-code charset `^[A-Z0-9_-]{2,64}$`).
- Idempotent on (tenant, couponCode): replays return the existing entitlement
  and never double-count seats or redemptions.
- Compensating rollback: if billing provisioning fails, the just-created org
  tenant is deleted — no orphaned tenants to hijack later.

## Tenant isolation on redemption

A pilot code redeemed self-serve can only attach to **the redeemer's own
tenant** (JWT `tenantId` must match the request; PLATFORM_ADMIN is the only
exception). A code intended for one org cannot be redeemed into another
tenant even if leaked — and email binding (`assigned_email`) narrows it
further to a single account. Cross-org redemption is therefore blocked by
two independent server-side checks.

## Seat and duration bounds

- `grants_duration_days` is bounds-checked (1–3650) at creation **and again
  at redemption** (guarding corrupted rows).
- Seat caps are enforced by the platform's seat-enforcement path
  (`tenants.seat_limit` — the same mechanism the Seats console manages), not
  by any client logic.
- Entitlement expiry is enforced at read time in the entitlement resolver, so
  neither a missed cron nor a dropped webhook can extend a pilot.

## Distribution hygiene

- Bulk pilot codes for cohorts should be **email-bound** (1:1 CSV
  assignment) so a forwarded code is unusable; failed `email_mismatch`
  attempts are visible per code in the ledger.
- Codes are displayed in the platform-admin console by design (admins are the
  distribution channel — see the storage rationale in
  [coupon-security.md](coupon-security.md)); the console itself sits behind
  platform-operator auth + RBAC (`coupons` navKey: super/finance manage,
  sales read) and every operator action lands on `admin_audit_log`.
- Codes never appear in URLs or logs (POST-body-only, test-asserted; audits
  record batch metadata, not codes).

## Abuse monitoring

- Validate: 30/min/IP durable limiter + `billing.coupon.validated` audits
  with IP/UA — probing shows up as `not_found` audit streaks.
- Redeem: 10/min/user durable limiter; every failure is a ledger row with a
  machine reason, aggregated by the analytics endpoint (`failureReasons`).
- The single-use pilot coupon minted by the wizard is redeemed in the same
  transaction that creates it — there is no window in which it exists
  unredeemed.
