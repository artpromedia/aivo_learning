---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Platform Admin — QA Checklist

Manual QA for the Platform Admin control panel. Run against local/staging with seed
data. For local rendering without a full backend, set
`NEXT_PUBLIC_PLATFORM_FIXTURES=true` so unconfigured reads render representative data;
**never** set it in production.

## 0. Setup

```bash
pnpm install
pnpm --filter @aivo/security build           # ensures step-up registry dist is fresh
pnpm --filter @aivo/platform-admin dev        # http://localhost:3200
# or full build:
pnpm --filter @aivo/platform-admin build
```

Sign in as a platform admin (super role for the full cross-tenant view).

## 1. Overview dashboard (`/platform`)

- [ ] KPI grid renders 16 colorful cards; numbers are non-placeholder.
- [ ] A loading skeleton shows briefly, then the dashboard streams in.
- [ ] Charts render: growth area chart, org-type donut, email donut, seat bars,
      subscription bars, tenant-status bars, completion funnel, audit-activity bars.
- [ ] Each chart shows an empty/error state when its upstream is down (kill a
      service URL or use `ADMIN_TEST_MODE` fault injection).
- [ ] Click **Failed emails** → lands on `/platform/emails` with the **Failed** tab active.
- [ ] Click **Seats over capacity** → `/platform/seats` with **Over capacity** active.
- [ ] Click **Active pilots** → `/platform/pilots` with **Active** active.
- [ ] Click **Learners needing review** → `/platform/learners` with **Needs review** active.

## 2. Pilot provisioning (the critical flow)

- [ ] Open `/platform/provision`; select **District pilot**.
- [ ] Enter org name + first-admin name/email; set seats + duration; review; **Confirm & provision**.
- [ ] A loading state shows; on success the result screen shows tenant ID + seats + invite email.
- [ ] If step-up is enforced, the step-up dialog appears, you authenticate, and the
      provision **completes** (no `unknown_operation` 400).
- [ ] On a backend failure, the **real** error message is shown (not `HTTP_502`).
- [ ] Open `/platform/pilots` → the new pilot is **listed** (status active) with plan + seats.
- [ ] Click the pilot row → drawer shows learners created, seats remaining, parents/
      therapists onboarded, coupon redemptions, expiry.
- [ ] Open `/platform/audit` → a `district.created` entry exists for the action.
- [ ] If an invite email was queued, it appears in `/platform/emails`.
- [ ] Refresh the page → the created pilot/data persists (durable, not a fake success).

## 3. Pilots console

- [ ] **New pilot…** opens the dialog; submitting calls the real provision path.
- [ ] Tabs **Active / Expired** filter; `?tab=Active` deep-link pre-selects.

## 4. Tenants / learners

- [ ] `/platform/tenants`: row → drawer; Edit org saves; Suspend/Reactivate work; impersonate (reason + step-up).
- [ ] `/platform/learners`: row → profile drawer loads (audited).
- [ ] In the drawer, **Export record** downloads `learner-<id>.json` (real download, not a no-op).
- [ ] **Log in to learner** requires reason + step-up.

## 5. Subscriptions / seats / billing

- [ ] `/platform/subscriptions`: Provision subscription creates a real ACTIVE subscription.
- [ ] `/platform/seats`: Adjust seat cap persists (step-up); utilization updates.
- [ ] `/platform/billing`: tabs filter; read-only by design.

## 6. Emails / curriculum / audit

- [ ] `/platform/emails`: Failed tab lists failures with provider error; **Resend** re-queues (audited).
- [ ] `/platform/curriculum-mappings`: create/edit/delete/preview work (or return 503 in snapshot mode — expected).
- [ ] `/platform/audit`: shows provisioning + mutation events.

## 7. System health

- [ ] `/platform/system-health`: per-service status cards + rollup.
- [ ] Degrading one upstream shows that service degraded without 500-ing the page.

## 8. Authorization

- [ ] A non-platform role (district/school admin, parent, teacher, learner) cannot
      reach `/platform/*` — redirected to `/platform/denied` or login.
- [ ] Direct BFF calls (`/api/bff/...`) without a valid platform session return 401.
- [ ] A scoped internal role sees only its permitted consoles; missing-permission
      reads render empty/error, not another tenant's data.

## 9. No dead buttons

- [ ] Click every primary CTA / row action on each console — each navigates, opens a
      modal/drawer, or performs a real mutation. Read-only consoles (billing,
      compliance, audit, content, support, ai-governance, impersonation,
      system-health) have no action controls by design.

## 10. Automated gates (run before sign-off)

```bash
pnpm --filter @aivo/platform-admin typecheck
pnpm --filter @aivo/platform-admin lint
pnpm --filter @aivo/platform-admin test
pnpm --filter @aivo/platform-admin build
pnpm clicks:audit
pnpm check-no-coming-soon
pnpm route:audit
pnpm admin:separation
```

All must pass. `test` includes `geometry.test.ts` (chart math) and
`pilot-provisioning-stepup.test.ts` (step-up regression guard).
