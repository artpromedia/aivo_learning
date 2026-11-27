---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Platform Admin — Click-Through Checklist

Every primary CTA, row action, KPI card, and sidebar link in the Platform Admin
console (`apps/platform-admin`), the behavior it must produce, and its test/audit
coverage. Enforced continuously by `pnpm clicks:audit` and `pnpm check-no-coming-soon`
(both pass with 0 findings) plus the unit/integration suite.

`Implemented`: ✅ wired · ⚠️ intentionally read-only/disabled with reason · ❌ dead-end

| Page | Button / Action | Expected behavior | Implemented | Test / audit coverage |
|---|---|---|---|---|
| `/platform` (overview) | 16 KPI cards | `Link` to a filtered list (e.g. Failed emails → `/platform/emails?tab=Failed`) | ✅ | `clicks:audit`; `DataTable` `?tab=` honored (geometry/UI) |
| `/platform` | Charts (growth, org mix, email, seats, billing, tenant status, funnel, audit) | Server-rendered SVG from real aggregates; loading/empty/error states | ✅ | `geometry.test.ts`; `next build` renders route |
| `/platform/provision` | Type/engagement selectors, Next/Back | Wizard step state | ✅ | E2E wizard wiring (`check:admin-e2e-wiring`) |
| `/platform/provision` | **Confirm & provision** | `createPilot()` → BFF → identity-svc; step-up `pilot.create`; success/error screen | ✅ | `pilot-provisioning-stepup.test.ts`; `pilot-create.test.ts` (identity-svc) |
| `/platform/provision` (result) | Provision another / Go to tenants | reset state / link | ✅ | — |
| `/platform/pilots` | **New pilot…** | NewPilotDialog → `createPilot()` (step-up `pilot.create`) | ✅ | step-up regression test |
| `/platform/pilots` | Row click | Opens PilotDrawer with live diagnostics (learners, seats, coupon, expiry) | ✅ | backed by `getPilots()` (billing read model) |
| `/platform/pilots` | Tabs Active / Expired | client filter; `?tab=` deep-linkable | ✅ | `DataTable` mount effect |
| `/platform/tenants` | Row / "View details" | TenantDrawer | ✅ | `clicks:audit` |
| `/platform/tenants` | Edit organization | EditOrgDialog → `updateTenant()` | ✅ | — |
| `/platform/tenants` | Suspend / Reactivate | ConfirmDialog → `suspendTenant()` / `reactivateTenant()` | ✅ | suspend is step-up + audited |
| `/platform/tenants` (drawer) | Log in to account | reason + step-up → `startTenantImpersonation()` | ✅ | — |
| `/platform/seats` | Adjust seat cap | AdjustCapDialog → `setTenantSeatLimit()` (step-up `config:update`) | ✅ | — |
| `/platform/subscriptions` | Provision subscription… | ProvisionDialog → `createSubscription()` | ✅ | billing-svc tx |
| `/platform/curriculum-mappings` | New / Edit / Delete / Resolve | `createCurriculumMapping` / `update` / `delete` / `previewJurisdiction` | ✅ | env-gated (503 in snapshot) |
| `/platform/access` | Invite operator… | InviteDialog → `inviteOperator()` (step-up `role:change`) | ✅ | — |
| `/platform/feature-flags` | Enable / Disable flag | ConfirmDialog (step-up) → `toggleFlag()` | ✅ | — |
| `/platform/security` | Resolve incident | ConfirmDialog (step-up) → `resolveIncident()` | ✅ | — |
| `/platform/jobs` | Run now | ConfirmDialog (step-up) → `runJob()` | ✅ | — |
| `/platform/emails` | Resend | ConfirmDialog → `resendEmail()` (failed-only) | ✅ | — |
| `/platform/learners` | Row click | LearnerProfileDrawer (audited profile read) | ✅ | — |
| `/platform/learners` (drawer) | Log in to learner | reason + step-up → `startLearnerImpersonation()` | ✅ | — |
| `/platform/learners` (drawer) | **Export record** | Client-side JSON download of the loaded, audited profile | ✅ (fixed; was a no-op) | manual |
| `/platform/settings` | Tabs / Revoke session / Create+Revoke key / Save prefs | `revokeSession` / `createApiKey` / `revokeApiKey` / `updateNotificationPrefs` | ✅ | — |
| `/platform/collaboration-limits` | Load / Save limits | `getContractCollaborationLimits` / `setContractCollaborationLimits` | ✅ | — |
| `/platform/{billing,compliance,audit,content,support,ai-governance,system-health,impersonation}` | (read-only tables/status) | No row actions by design | ⚠️ read-only | `admin-separation`, `route:audit` |
| `/platform/settings` → Webhooks | Add webhook… | Inline form → `createWebhook()` → POST `/settings/webhooks`; signing secret shown once | ✅ | gap-audit §D |

## Sidebar / route coverage

- Every `PLATFORM_NAV` href resolves to a real `page.tsx`; only `/platform/denied` is out of nav (correct — it's the access-denied page).
- No `href="#"`, no empty `onClick`, no `Coming soon` vaporware in shippable surfaces (`check-no-coming-soon` passes).

## Known dead-end remediations

| Was | Now |
|---|---|
| "Export record" no-op (`LearnerProfileDrawer.tsx`) | Real client-side JSON export |
| Pilots list empty after provisioning | Pilots console backed by billing read model |
| Provisioning errors shown as `HTTP_502` | Backend error message surfaced verbatim |
