# Pilot & Organization Provisioning — Flow, Failure Modes, Diagnostics

How the Platform Admin provisions a district / nonprofit / foundation pilot, what
records it creates, how to diagnose a failed provision, and the environment it
requires. Covers the wizard (`/platform/provision`) and the Pilots console
(`/platform/pilots`).

## 1. The happy path

```
Operator (/platform/provision or /platform/pilots "New pilot…")
  └─ ProvisionWizard / NewPilotDialog
       └─ createPilot(input)                         apps/platform-admin/src/lib/platform-api/index.ts
            └─ bffMutate POST identity/api/admin/pilots
                 └─ BFF /api/bff/[svc]/[...path]      attaches server-authoritative identity + step-up token
                      └─ identity-svc POST /api/admin/pilots   services/identity-svc/src/routes/pilots.ts
                           1. requirePlatformAdmin + requireStepUp("pilot:create") + rate limit
                           2. ensureFirstAdminAvailable(email)            → 409 if taken
                           3. insertDistrictTenant(...)                    bare tenant, NO audit yet
                           4. POST billing-svc /api/billing/internal/pilots/provision  (x-service-token)
                                 → sets licensing tier + seat cap + ACTIVE subscription (+ coupon)
                              · on failure: DELETE the bare tenant (compensation) → 502, no orphan
                           5. recordDistrictCreated(...)                   audit `district.created`
                           6. inviteFirstDistrictAdmin(...)                comms-svc invite email
                                 · on email failure: keep the entitled tenant, return 502 "resend the invite"
                           7. return { district, invite, pilot }
```

The transaction is **atomic with compensation**: the org is only audited and the
admin only invited *after* the billing entitlement is committed; a billing failure
deletes the un-entitled tenant so no half-provisioned district survives.

### Records created

| Record | Where | Notes |
|---|---|---|
| Org tenant | `tenants` (identity-svc) | type `B2B_DISTRICT` / `B2B_NONPROFIT` / `B2B_FOUNDATION`; `settings.pilot = { seatLimit, durationDays, provisionedAt }` |
| Subscription + seat cap | `subscriptions`, `tenants.seat_limit`, `licensing_tier` (billing-svc) | plan/tier `enterprise`; ACTIVE; `metadata.provisionedBy = 'pilot'` |
| Provisioning coupon | `billing_coupons` (billing-svc) | redemption tracked → shown in Pilots drawer |
| First-admin invite | `invitations` (identity-svc) | single-use; admin sets their own password — no temp password |
| Audit | `audit_log` (hash-chained) | `district.created` + invite audit |

Learners / schools / teachers are **not** created by the wizard — they are added
afterward by CSV import and the org-admin dashboards, so `learnersCreated` reads 0
right after provisioning and climbs as the org onboards.

## 2. Root cause of the reported failure ("added a tenant, submitted, nothing worked")

Two independent, confirmed defects (both now fixed):

### 2.1 Step-up operation key was unregistered (primary)
The wizard called `run("pilot:create", …)`. On `step_up_required`, the dialog POSTs
`{ action: "pilot:create" }` to `/api/auth/step-up`, which looks up
`highRiskOperation("pilot:create")`. `pilot:create` is a step-up **scope**, but
`HIGH_RISK_OPERATIONS` is keyed by dot-cased **operation keys** — there was no
`pilot:create` (nor `pilot.create`) entry, so the exchange returned
**HTTP 400 `unknown_operation`**. With step-up enforced, the grant could never be
minted and provisioning could never complete.

**Fix:** registered `"pilot.create": { permission: TenantWrite, scope: "pilot:create" }`
in `packages/security/src/platform.ts`, and switched both callers
(`ProvisionWizard.tsx`, `PilotsClient.tsx`) to `run("pilot.create", …)`. The
operation's scope (`pilot:create`) matches identity-svc's
`requireStepUp("pilot:create")`, so the minted token verifies downstream.
Guarded by `src/lib/__tests__/pilot-provisioning-stepup.test.ts`.

### 2.2 Pilots list filtered the new pilot out (primary)
The Pilots page did `getTenants().filter(t => t.type === "pilot")`, but provisioning
creates `B2B_DISTRICT/NONPROFIT/FOUNDATION` tenants — never `type === "pilot"`. So
even a fully successful provision produced an **empty Pilots list**, identical to
"nothing happened".

**Fix:** the Pilots console is now backed by billing-svc's real pilot operations
read model (`GET /api/billing/admin/pilots`) via the new `getPilots()` reader. A
provisioned pilot appears immediately with live diagnostics (plan, seats used/limit,
learners created, coupon redemptions, expiry, status).

### 2.3 Error message was hidden (contributing)
`bffMutate` flattened every non-2xx to `HTTP_<status>`, so the operator saw
`Provisioning failed (HTTP_502)` instead of the backend's reason. `bffMutate` now
parses `{ error | message }` and surfaces it verbatim.

## 3. Diagnosing a failed provision

The wizard now shows the **real backend reason**. Map it:

| Symptom in UI | Likely cause | Where to look |
|---|---|---|
| `Provisioning failed (Billing service unreachable; no district was created.)` | billing-svc down or `BILLING_SVC_URL` wrong | `/platform/system-health`; billing-svc logs |
| `Pilot entitlement provisioning failed.` (502) | billing internal provision rejected (token mismatch / DB) | identity-svc log `pilot billing provision failed`; check internal-token env |
| `Pilot provisioned, but the admin invitation email could not be sent.` | comms-svc / email provider | `/platform/emails` → resend; check `POSTMARK_*` |
| `Provisioning failed (HTTP_503)` | `IDENTITY_SVC_URL` unset (BFF `SERVICE_UNCONFIGURED`) | env on the admin app |
| Dialog opens, auth succeeds, then `unknown_operation` | (pre-fix) step-up op key — should not recur | `HIGH_RISK_OPERATIONS` |
| Email already in use | `ensureFirstAdminAvailable` → 409 | use a different first-admin email |

Cross-check durable state in the **Pilots console** (`/platform/pilots`): the new
pilot should be listed with its plan, seat cap, and `status: active`. Open the row
drawer for learners created, parents/therapists onboarded, coupon redemptions, and
expiry. The `district.created` event appears in `/platform/audit`.

## 4. Required environment

| Var | Service(s) | Purpose | Failure if unset |
|---|---|---|---|
| `IDENTITY_SVC_URL` | platform-admin (BFF) | route `createPilot` | BFF 503 `SERVICE_UNCONFIGURED` |
| `BILLING_SVC_URL` | identity-svc | internal entitlement provision | 502, tenant rolled back |
| `INTERNAL_SERVICE_TOKEN` **or** `INTERNAL_SERVICE_KEY` | identity-svc, billing-svc, comms-svc | server-to-server auth (now unified via `@aivo/security` — either name works) | 401/503 on the billing/invite call → provisioning fails closed |
| `COMMS_SVC_URL` / `POSTMARK_*` | comms-svc | first-admin invite email | invite 502 (entitlement preserved; resend) |
| `STEP_UP_*` signing keys | identity-svc, platform-admin | mint/verify step-up grant | step-up fails closed (503) |

> **Internal service secret:** resolution is unified in `@aivo/security`
> (`internalServiceToken` for senders, `matchesInternalServiceToken` for
> receivers). The provisioning (`x-service-token`) and comms invite
> (`x-internal-key`) paths now both accept **either** `INTERNAL_SERVICE_TOKEN`
> or `INTERNAL_SERVICE_KEY`, so configuring a single name with the same value on
> identity-svc, billing-svc, and comms-svc works end-to-end. (Previously the two
> paths keyed off different names, so setting only one silently broke the other.)

## 5. Local / preview behavior

When a downstream service URL is unset, server reads return typed fixtures **only**
when `NEXT_PUBLIC_PLATFORM_FIXTURES=true` (never in production). This lets the
console and the Pilots list render representative data for QA without a full backend.
Mutations always hit the real BFF and fail closed when unconfigured.
