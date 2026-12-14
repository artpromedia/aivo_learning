# OPS review: admin oversight and the operations teams

Read-only review of the integration branch (`integration/platform-redteam-2026-12-13`) at `2ac66de66`, plus `gh api` reads of pull requests #575 to #590. Scope: super admin oversight, DevOps, Engineering, Security, Finance, staff administration. Nothing was run against a live service.

**Short answer for the owner.** No. The super admin cannot see all activity in one place. The page called "Global audit" reads one of six audit stores. Staff also get two different consoles depending on how they sign in. Password and MFA, the production default, opens the nine-role console. Okta sign-in, also offered in production, opens a separate eight-role "workforce" console. Neither console covers a whole team's job. Most screens on the default path have a working backend. The gaps are audit coverage, incident and on-call work, Security's risk registers, Finance refunds and revenue, and feature flags. These are the screens that depend on the other console.

## 1. Journey maps

### J1. Staff sign-in and staff administration

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Edge gate | all | middleware | Cloudflare Access JWT verified; enforce on in production | Built | `src/middleware.ts:115-124`; prod overlay `kustomization.yaml:50` |
| Password + MFA | `/login`, `/login/mfa` | `/api/auth/login` | identity-svc `/api/auth/admin-login`, `mfaRequiredFor` | Built (default: `PLATFORM_STAFF_SSO_REQUIRED="false"`) | base `web-platform-admin.yaml:59`; `identity-svc/src/routes/auth.ts:789-807` |
| SSO sign-in | `/login` SSO button | `/api/auth/sso/*` | Okta org `trial-7047755`; mints `workforce.v1` session | Built, optional; lands in WorkforceConsole | `sso/callback/route.ts:165`; prod overlay `:74-79` |
| Create operator | `/platform/access` (super only) | identity `POST /api/admin/staff` (step-up) | `users`, `admin_audit_log` | Built; PLATFORM_ADMIN seat refused | `staff.ts:266-300`; `roles.ts:89` |
| Role change, suspend, revoke | AccessClient | `/api/admin/staff/:id/lifecycle` (v1) or `/deactivate` (legacy) | `users`, identity `sessions`, `admin_audit_log` | Built; console session survives up to 30 min (OPS-5) | `staff-v1.ts:719-736`; `staff.ts:436-465` |
| Offboarding, time-bound assignment | none on password path | `/api/staff/v1/staff/:id/offboarding` | workforce assignments | SSO path only | `identity-svc/src/routes/workforce.ts:249-253` |
| Access review | none on password path | `/api/staff/v1/reviews` | workforce reviews | SSO path only, `sys`/`audit` roles | `workforce.ts:265-301`; `staff-policy-catalog.ts:31-34` |
| Role home | `/platform` | `buildDashboard` per role | admin-svc, billing-svc, identity-svc reads | Built for all nine roles on the password path. The learners source is retired, so the Security, Support and Care homes always show it as unavailable. SSO users get WorkforceConsole instead. | `registry.ts:64-73,1504-1516`; `layout.tsx:20-28` |

### J2. Super admin cross-team view

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Recent activity on home | RecentActivity | admin-svc `/audit-log` | `admin_audit_log`, 6 rows | Built (super, devops, engineering, security) | `registry.ts:593-609` |
| Notifications | bell, `/platform/notifications` | admin-svc `/notifications` | latest 30 `security_incidents` + 60 `admin_audit_log`, any platform role | Built, unscoped (B10a) | `admin-svc/src/routes/platform.ts:98-113,1427-1470` |
| Audit log | `/platform/audit` | admin-svc `/api/admin-svc/audit-log` | `admin_audit_log` only | Partial (OPS-1) | `AuditClient.tsx:42`; `audit.ts:128-190` |
| Filters | grid search box | `q` only | actor email, action, details text | Partial (OPS-2) | `AuditClient.tsx:49-54`; `audit.ts:182-188` |
| Other audit stores | none | none | `audit_events`, `audit_events_v2`, `enterprise_audit_events`, `staff_audit_ledger`, `district_activity_log` | Missing | see OPS-1 |
| Workforce audit evidence | WorkforceConsole "Audit evidence" | audit-svc `/api/staff/v1/audit/events` | `staff_audit_ledger`, mandate-bound | Built, SSO path only | `audit-svc/src/routes/staff-audit.ts:68-114` |
| Per-team activity view | none | none | none | Missing | none |

### J3. DevOps and Engineering

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| System health | `/platform/system-health` | admin-svc `/platform/system-health` | 5 database reads labelled as services | Built, mislabelled (B6); zeros on failure (OPS-10) | `platform.ts:696-709`; `system-health/page.tsx:33-47` |
| Jobs, run now | `/platform/jobs` | admin-svc `/jobs`, `/run-now` | job tables, `admin_audit_log` | Built | `admin-svc/src/routes/jobs.ts:175,378` |
| Feature flags | `/platform/feature-flags` | `GET /feature-flags` (workforce only), `PATCH` retired | env + `platform_config` | Dead on password path; read-only on SSO path (OPS-4) | `feature-flags.ts:92-96`; `legacy-staff-boundary.ts:9-11,63-75` |
| Platform config | `/platform/config` | API064 config change, second-reviewer approval | `platform_config`, staff ledger | Built, SSO and `sys` only by design | `config/page.tsx:8-24` |
| Generation health, model readiness | own pages | assessment-svc, model-serving-svc | read-only | Built | `roles.ts:115` |
| Deployments | `/platform/tenants/deployments` | admin-svc `/platform/deployments` | school launches, `tenants` console | Not a software deployment view; DevOps cannot reach it | `tenants/deployments/page.tsx:6` |
| Status page | `/platform/status` | status-page-svc | writes PLATFORM_ADMIN only; actor not audited | Partial (OPS-7, OPS-8) | `status-page-svc/src/statuspage/rbac.ts:29`; `audit.ts:42` |
| Incidents, on-call, alerts | none | alerts-proxy-svc not in registry | Slack/PagerDuty/Opsgenie outside the console | Missing (OPS-7) | `service-registry.ts:7-41` |

### J4. Security

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Security incidents | `/platform/security` | admin-svc `/security/incidents` | `security_incidents`, `admin_audit_log` | Built | `admin-svc/src/routes/security.ts:184,316` |
| Controls, risks, vendors, vulnerabilities | none | admin-svc routes exist, not in BFF | audited tables | Missing screen; copy says no API (OPS-9) | `security.ts:201,503,630,743`; `bff-allowlist.ts:134-136` |
| Compliance, privacy jobs and requests | `/platform/compliance`, `/platform/privacy/*` | data-governance-svc | governance tables | Built; privacy job writes PLATFORM_ADMIN only | `privacy/jobs/page.tsx:12-15` |
| Exports | `/platform/exports` | governance `/api/governance/exports` | export jobs | Built | `bff-allowlist.ts:223-228` |
| Impersonation oversight | `/platform/impersonation` | identity `/api/impersonation/history` | impersonation sessions with reason | Built | `identity-svc/src/routes/impersonation.ts:485` |
| Who viewed learner X and why | `/platform/audit` | `q` cannot match `resourceId` | reads split across stores | Missing (OPS-1, OPS-2, OPS-3) | `audit.ts:177,182-188` |
| Operator session and access review | none on password path | workforce `/reviews` | Security has no workforce role | Missing (OPS-4) | `staff-migration.ts:25-27` |

### J5. Finance

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Accounts, MRR | `/platform/billing` | admin-svc `/billing/accounts` + billing-svc facts | `subscriptions` | Built; MRR summed and printed with "$" (OPS-12) | `billing/page.tsx`; `platform.ts:2569-2660` |
| Subscriptions, seats, coupons, campaigns, Pad waitlist, collaboration limits | own pages | admin-svc, billing-svc | audited to `audit_events` (billing) | Built | `billing-svc/src/lib/audit.ts:150-152` |
| Service cost | `/platform/billing/service-cost` | billing-svc service-cost (FINANCE, PLATFORM_ADMIN) | periods, audit_events | Built | `billing-svc/src/routes/service-cost.ts:72,249` |
| Payment recovery | `/platform/billing/recovery` | billing-svc `/ops/recovery`, `/replay` | audited | Built | `ops-recovery.ts:75,171,178` |
| Refunds | Pad refund only on password path | `/api/staff/v1/finance/refunds` workforce only | staff ledger | SSO path only (OPS-11) | `staff-refunds.ts:11-21` |
| Invoices | none | none | written by Stripe webhooks | Missing | `billing/page.tsx` comment |
| Revenue reporting | MRR snapshot; super-only revenue-mix panel | none | none | Missing (OPS-11) | `registry.ts:488-496` |

### J6. Flags and what is live in production

| Flag | Read where | Production value | Effect |
|---|---|---|---|
| `AIVO_PLATFORM_CONTROL_PLANE_V2` | 23 pages, both layouts, login, 2 data modules | Unset in every manifest | New shell, CommandHome, records views, scoped notifications, LearnerBoundary: not live |
| `AIVO_PLATFORM_HOME_V3` | only `control-plane.ts:19-21`; no page reads it | `"false"` (base `:73`) | Rebuilt home not wired yet |
| `PLATFORM_STAFF_SSO_REQUIRED` | `sso-config.ts:38-40`, identity-svc | `"false"` | Password + MFA default; SSO offered because the production overlay sets every `PLATFORM_SSO_*` |
| `CF_ACCESS_ENFORCE` | middleware | `"true"` production, `"false"` staging | Edge gate live |
| `NEXT_PUBLIC_PLATFORM_FIXTURES` | data reads, e2e page | refused in production build | none |

**Live in production today (password sign-in):** the flag-off variant of all 81 pages under `app/platform`. Three of these pages cannot do their job. `/platform/learners` gets 403 from retired routes. `/platform/feature-flags` gets 403 because the read needs a workforce session and the write is retired. `/platform/config` asks for a workforce sign-in. **Not live:** everything behind `AIVO_PLATFORM_CONTROL_PLANE_V2`, and the D14 rebuilt home. **SSO sign-in:** none of the 81 pages. `layout.tsx:22-28` renders WorkforceConsole instead.

### J7. Pull requests #578 to #590

All 13 are open drafts and none is merged (read 2026-12-14). The precursors #575, #576 and #577 are merged. Every PR in the stack is gated by `AIVO_PLATFORM_CONTROL_PLANE_V2`, so merging it changes nothing in production.

| PR | Item | What it adds for these teams |
|---|---|---|
| #578 | B10a | Notifications filtered by source before pagination. The body says the legacy endpoint still needs a security review. |
| #579 | B2 | One verified tenant view (overview, seats, billing, contracts); audited before disclosure |
| #580 | B4 | Learner context only for an assigned case; Security and Support read path |
| #581 | B1 | Record search. Body: "Current separate sessions do not satisfy both", so it needs one staff session |
| #582 | B10d | Pilot evidence ledger (migration 0512); conversion and end stay blocked |
| #583 | B10e | Finance recovery notice evidence (0513); no customer send enabled |
| #584 | B10f | Flag inventory on workforce authority; toggles and rollout withheld |
| #585 | B10g | Support session status and case-receipt link (0514) |
| #586 | B3 | Private views and preferences (0515); write grant not issued |
| #587, #588, #589 | B10b, B10i, B7 | Intelligence policy, evaluation and pipeline summaries; mostly unconfigured |
| #590 | B8 | Workspace badge counts from authorized sources; targets main for CI |

None of the 13 adds a cross-store activity log, a per-team view, incident or on-call work, Security registers, refunds on the default path, or one staff identity.

## 2. Findings

**OPS-1 · P0 · The "Global audit" page reads one of six audit stores.**
What: `/platform/audit` is titled "Global audit" and described as "Cross-tenant audit events" (`messages/en.json:3458-3459`). It reads only `admin_audit_log` through admin-svc (`AuditClient.tsx:42`, `audit.ts:128-190`). Other staff writes land in stores the console never reads:
- `audit_events`: billing writes such as coupons, service cost and recovery (`billing-svc/src/lib/audit.ts:152`), staff login failures (`identity-svc/src/routes/auth.ts:1555`), learning-svc and family-svc.
- `audit_events_v2`: every `@aivo/audit-client` producer, including tenant-svc, integration-svc and data-governance-svc (`packages/audit-client/src/emit.ts:34`).
- `enterprise_audit_events`: status page (`status-page-svc/src/statuspage/audit.ts:49`).
- `staff_audit_ledger`: all workforce actions, such as refunds and config changes.
- `district_activity_log`.
audit-svc `GET /events` refuses platform staff outright (`audit-svc/src/routes/events.ts:39-48`).
Who: super admin, Security, DevOps, Engineering.
Fix direction: one activity read model across the stores, with actor, role or team, action, target, tenant, time and outcome; or route all producers into one store. Until then, retitle the page to what it reads.
Lane: Devin (model), Codex (screen and copy), Antigravity (tests). Verified.

**OPS-2 · P1 · The audit grid cannot answer team, target or learner questions.**
What: the grid keeps only id, time, actor, action, target and outcome. It drops `actorRole`, so there is no team (`AuditClient.tsx:19-31`). The only filter is free text, and that text search does not cover `resourceId` (`audit.ts:182-188`). admin-svc already accepts `resourceId`, `tenantId`, `result`, `from` and `to` (`audit.ts:172-180`), but the page says these "are not available here" (`en.json:3461`). The success and failure counts are always blank (`audit/page.tsx:35-36`). Time prints as raw ISO. There is no per-team activity view anywhere.
Lane: Codex, Antigravity; Devin for an `actorRole` filter. Verified.

**OPS-3 · P1 · The console's own high-risk audit events never reach audit-svc.**
What: `emitPlatformAuditAcked` posts to `/events` without an Authorization or service-token header (`lib/auth/audit.ts:114-116`). audit-svc's auth hook returns 401 without one (`audit-svc/src/server.ts:41-56`). Step-up refusals (`api/auth/step-up/route.ts`) and learner profile and revision actions are therefore kept only in pod stdout. The deprecated wrapper also discards the delivery status. The learner-view reason is a fixed string, not the operator's reason (`learners/[id]/profile/route.ts:136`).
Lane: Devin. Verified in code; not tested live.

**OPS-4 · P0 · The sign-in path decides which half of the console works.**
What: password sign-in, the default, gets the nine-role console. There, feature flags are unreadable, learners are retired, and there are no refunds, access reviews, offboarding workflow or config changes. SSO, which production offers, replaces every page with WorkforceConsole (`layout.tsx:22-28`). WorkforceConsole uses eight roles (`staff-policy-catalog.ts:2`). Security has no mapping, DevOps and Engineering merge into `ops`, and Care merges into `support` (`staff-migration.ts:25-27`). It has no role homes, no translation calls in its 9 files, its own CSS with hex colours (`workforce.css:2-9`), and one layout test. Flag editing there is `sys` only (`staff-policy-catalog.ts:90-93`), while ROLE_ACCESS gives DevOps manage.
Who: all nine teams; Security most of all.
Fix direction: owner decision on one staff identity and one role model. Until then, document per team which sign-in to use. Already noted as architecture in `docs/admin/platform-admin-design-foundation.md` ("Session and access boundaries") and the build list ("Shared decision for B1 and B3"), but not as a product defect with an owner decision.
Lane: Lead (decision, grants), Devin. Verified.

**OPS-5 · P1 · Suspension and role change do not end a live console session.**
What: the BFF re-mints backend tokens from the cookie with no check against identity-svc (`api/bff/[svc]/[...path]/route.ts:258-268`; `mint.ts` has no fetch). The cookie lives 30 minutes from sign-in or step-up (`lib/env.ts:34`). Legacy deactivate does not revoke sessions (`staff.ts:436-465`). The v1 suspend only deletes identity-svc `sessions` rows (`staff-v1.ts:719-723`). A suspended operator, or one whose role changed, keeps the old access for up to 30 minutes.
Lane: Devin. Verified in code.

**OPS-6 · P1 · Production workforce SSO points at an Okta trial org.**
What: `PLATFORM_SSO_ISSUER: "https://trial-7047755.okta.com/oauth2/default"` (prod overlay `:74-79`; `values-production-identity-svc.yaml:36-38`). Refunds, access reviews, config changes and audit evidence are reachable only through this path. That trial orgs expire is Inferred.
Lane: Lead. Config verified.

**OPS-7 · P1 · DevOps has no incident, on-call or release home.**
What: status page writes are PLATFORM_ADMIN only (`rbac.ts:29`; `roles.ts:79,114`), so SRE cannot post an outage update. Security incidents are hidden from DevOps. alerts-proxy-svc (SLOs, alert intake, paging) is not in the console registry. The console has no on-call roster, internal incident record or software-version view. Its "deployments" page covers school launches. The SLO part is already tracked as B6 (deferred).
Lane: Lead (status-page grant), Devin, Codex. Verified.

**OPS-8 · P1 · Status page incident declarations are audited without an actor.**
What: `actorUserId: (req as any).actorRole ? null : null` (`status-page-svc/src/statuspage/audit.ts:42`). The record goes, best-effort, to `enterprise_audit_events`.
Lane: Devin. Verified.

**OPS-9 · P0 · Security's register APIs exist; the console says they do not.**
What: admin-svc serves audited controls, risks, vendors and vulnerabilities (`security.ts:201,503,630,743`, registered `index.ts:193`). None of them is in the BFF allowlist (`bff-allowlist.ts:134-136`). The compliance page says "No API supplies vendor risk or vulnerability findings" (`en.json:3486`). The claim is untrue, and Security cannot do this core work in the console.
Lane: Lead (allowlist), Codex (screens, copy), Antigravity (tests). Verified.

**OPS-10 · P1 · System health prints zeros when its read fails.**
What: the page shows an unavailable card, then a strip reading "Operational 0, Degraded 0, Down 0" (`system-health/page.tsx:33-47`), which breaks the D15 rule. It uses raw palette classes (`:28,34`). The "Service status" label is already tracked as B6.
Lane: Codex, Antigravity. Verified.

**OPS-11 · P1 · Finance cannot refund, see invoices or report revenue on the default path.**
What: general refunds exist only as workforce routes (`staff-refunds.ts:11-21`). The legacy console has Pad refunds only. There is no invoice view and no revenue over time. Finance audit rows sit in `audit_events`, which is outside the audit page.
Lane: Devin, Codex. Verified.

**OPS-12 · P2 · MRR total ignores currency.**
What: `billing/page.tsx` sums `mrr` and prints `$`, while each account carries `currency` (`platform.ts:2614-2617`). Whether more than one currency exists is not confirmed.
Lane: Codex. Inferred.

**OPS-13 · P2 · The Cloudflare Access identity is not bound to the console identity.**
What: the verified edge email is forwarded as a hint (`middleware.ts:123`). Only three learner routes record it, and nothing compares it with the session's email.
Lane: Devin. Verified.

**OPS-14 · P1 · No in-product path grants a super admin seat.**
What: provisioning refuses PLATFORM_ADMIN and points to a "privileged-seat process with independent approval" (`packages/security/src/operator-provisioning.ts:37-42`). No route or script implementing that process was found. Not confirmed.
Lane: Lead.

**Design note.** No page in `apps/platform-admin` imports `@aivo/admin-ui`, the D14 parts. Legacy pages use raw palette classes (for example `AccessClient.tsx:151-153`). Already tracked as D14.

## 3. Already tracked elsewhere

- Unscoped notifications: B10a and B8 (`docs/admin/platform-admin-backend-build-list.md`; CONTROL_PLANE.md). This is live in production today: Care, Sales, Marketing and Finance see audit actor emails and incident titles.
- System health is database checks: B6.
- Learner list, detail and profile retired: B4 (build list `:154-158`).
- Flag PATCH retired; governed rollout: B10f, J8.
- Two session paths, Security unmapped: design foundation, "Session and access boundaries".
- Control plane flag scope, home switch, and no CI for the platform browser lane: AD-14, AD-19, AD-21; D14 (`AIVO_PLATFORM_HOME_V3`).

## 4. Counts

P0: 3 (OPS-1, OPS-4, OPS-9). P1: 9 (OPS-2, 3, 5, 6, 7, 8, 10, 11, 14). P2: 2 (OPS-12, 13).
