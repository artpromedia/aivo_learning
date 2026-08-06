# Platform Admin Control Panel — Implementation Gap Audit

Scope: the internal **Platform Admin** control plane (`apps/platform-admin`, served at
`admin.aivolearning.com`) and the backend services it drives (`identity-svc`,
`billing-svc`, `admin-svc`, `curriculum-svc`, `comms-svc`). This audit was produced
by tracing the live code end-to-end (frontend island → BFF → service → DB) and is
kept current as fixes land.

Branch: `claude/admin-control-panel-complete-2c6tzt`.

Status legend: **Working** · **Broken** · **Stubbed** · **Missing** · **Partial** · **Fixed**

> Routing note: this app uses the `/platform/*` route convention (not `/admin/*`).
> The original brief's `/admin/...` paths map 1:1 onto `/platform/...` here.

---

## A. Pilot / organization provisioning (the reported failure)

| Area | Route / Component | Current behavior (pre-fix) | Problem | Required fix | Status |
|---|---|---|---|---|---|
| Step-up action key | `ProvisionWizard.tsx`, `PilotsClient.tsx` → `/api/auth/step-up` → `@aivo/security/platform` | Callers ran `run("pilot:create", …)`. The step-up exchange did `highRiskOperation("pilot:create")` → `null` → **HTTP 400 `unknown_operation`** | `pilot:create` is a step-up **scope**, not an **operation key** (keys are dot-cased). Once `STEP_UP_AUTH` is enforced, the grant could never be minted, so provisioning could never complete. | Register `"pilot.create": { permission: TenantWrite, scope: "pilot:create" }` in `HIGH_RISK_OPERATIONS`; switch both callers to `run("pilot.create", …)`. | **Fixed** |
| Pilots list shows nothing | `pilots/page.tsx`, `server.ts` `adaptTenant` | Page did `getTenants().filter(t => t.type === "pilot")`. Provisioning creates `B2B_DISTRICT/NONPROFIT/FOUNDATION` tenants, which never map to `type === "pilot"`. | After a *successful* provision, the new pilot never appeared in `/platform/pilots` — indistinguishable from "provisioning failed". | Back the Pilots console with billing-svc's real pilot read model (`GET /api/billing/admin/pilots`) via new `getPilots()` reader. | **Fixed** |
| Backend error hidden from UI | `lib/platform-api/client.ts` `bffMutate` | Non-2xx responses were flattened to `HTTP_<status>`; the wizard showed `Provisioning failed (HTTP_502)`. | The specific backend reason (e.g. "Billing service unreachable; no district was created") never reached the operator. | `bffMutate` now parses `{error|message}` from the body and surfaces it; falls back to the status code. | **Fixed** |
| Provisioning orchestration | `identity-svc/src/routes/pilots.ts:66-241` | Inserts bare tenant → calls billing internal provision → on failure deletes the bare tenant → on success writes `district.created` audit + sends first-admin invite. | None — correctly atomic with compensation; returns structured result. | — | **Working** |
| Internal service token | `identity-svc/pilots.ts` `internalToken()` vs `district-onboarding.ts` / `billing-svc` | identity→billing uses `INTERNAL_SERVICE_TOKEN \|\| INTERNAL_SERVICE_KEY`; comms/step-up paths read only `INTERNAL_SERVICE_KEY`. | If only one name is set (to different values) across services, the billing call 401s in prod and the tenant rolls back. | Operational: standardize the secret across services. Documented in `admin-provisioning-flow.md` and `admin-system-health.md` env sections. | **Partial (documented)** |
| Learner-tenant creation in wizard | `ProvisionWizard.tsx`, `pilots.ts` | Provisioning creates exactly one org tenant + entitlement + first-admin invite; learners are added later by CSV import / org dashboards. | By design, but means `learnersCreated = 0` immediately after a provision. The Pilots console now shows this honestly (learners/seats columns + drawer). | Documented as intended; the Pilots read model surfaces live activation counts as learners are onboarded. | **Working (by design)** |

## B. Operational analytics — charts, graphs, KPIs

| Area | Route / Component | Current behavior (pre-fix) | Problem | Required fix | Status |
|---|---|---|---|---|---|
| Charts / graphs | `/platform` overview | Zero rendered charts anywhere in the app; KPIs were a 4-item text strip. | The console was not a true operating dashboard (brief §7/§8/§17). | Added a dependency-free SVG chart kit (`components/ui/charts.tsx` + tested `lib/charts/geometry.ts`): area/line, bars, donut, funnel, progress, sparkline. | **Fixed** |
| KPI grid | `/platform` overview | 4 generic stats, none clickable. | No launchpad into filtered operational lists. | 16 colorful KPI cards (`components/ui/Kpi.tsx`), each deep-linking to its filtered list (e.g. Failed emails → `/platform/emails?tab=Failed`). | **Fixed** |
| Chart data source | `server.ts` | `usage-trends` / `system-health` aggregates existed but were unused by any chart. | Real backend time-series/aggregates rendered nowhere. | New `getPlatformMetrics()` + `getUsageTrends()` readers; distributions derived from existing readers (seats, emails, billing, audit, tenants). | **Fixed** |
| Loading / empty / error states | overview + `ChartCard` | n/a | Brief requires explicit states. | `<Suspense>` skeleton for the dashboard; every `ChartCard` renders loading/empty/error; metrics + trends carry an `ok` flag to show *error* (backend down) vs *empty*. | **Fixed** |
| Deep-link filtering | `components/ui/DataTable.tsx` | Tabs lived in local state; `?tab=` was ignored, so KPI links landed unfiltered. | KPI deep-links didn't pre-filter the target list. | `DataTable` now honors `?tab=<label>` once on mount (hydration-safe), so every tabbed list is deep-linkable. | **Fixed** |

## C. Click-through wiring (no dead buttons)

| Area | Route / Component | Current behavior | Problem | Required fix | Status |
|---|---|---|---|---|---|
| "Export record" | `learners/LearnerProfileDrawer.tsx:92` | Styled `<button>` with no `onClick`. | A visible no-op button (brief §4 forbids). | Wired to a real client-side JSON export of the already-loaded, audited profile. | **Fixed** |
| Sidebar / route coverage | `components/nav/platform-admin-nav.ts` | Every `PLATFORM_NAV` href maps 1:1 to a real `page.tsx`; only `/platform/denied` is (correctly) out of nav. | None. | — | **Working** |
| Row actions / CTAs | all `*/…Client.tsx` islands | Verified: tenants (view/edit/suspend/reactivate/impersonate), pilots (new/drawer), seats (adjust cap), subscriptions (provision), curriculum (create/edit/delete/preview), access (invite operator), feature-flags (toggle), security (resolve), jobs (run-now), emails (resend), settings (sessions/keys/notifications). All route, open a modal/drawer, or call a real mutation. | The repo's own `clicks:audit` and `check-no-coming-soon` gates pass (0 findings). | — | **Working** |
| Webhooks create | `settings` → Webhooks tab; `createWebhook` helper | Webhooks tab is read-only; the exported `createWebhook` helper has no UI call-site and **no backend POST route** exists. | No visible dead button (no CTA is rendered), but the helper is orphaned. | Documented limitation: webhooks are read-only in the UI (managed via IaC/API). No fake CTA added. | **Partial (documented)** |
| Command-palette `?new=*` | `PALETTE_ACTIONS` | Links navigate to e.g. `/platform/access?new=operator` but islands don't auto-open the dialog. | Lands on the page; the create dialog must still be opened manually. | Documented limitation; navigation works, no dead end. | **Partial (documented)** |

## D. Backend persistence + RBAC + audit (mutations)

All platform mutations route through the BFF, which attaches the server-authoritative
identity from the validated host-only session cookie and re-verifies downstream. Verified
real DB writes + authorization for every mutation; notable points:

| Mutation | Handler | Persists? | AuthZ | Step-up | Audit | Status |
|---|---|---|---|---|---|---|
| createPilot | `identity-svc/pilots.ts` | Yes (tenant + entitlement + invite) | platform-admin | `pilot:create` | Yes | **Working** |
| createSubscription | `billing-svc/admin-subscriptions.ts` | Yes (tx: tenant + subscription) | platform | `config:update` | Yes | **Working** |
| suspend/reactivate/update/seat-limit Tenant | `admin-svc/platform.ts` | Yes | TenantWrite | suspend & seat-limit only | Yes | **Working** |
| resendEmail | `admin-svc/settings.ts` | Yes (outbox → pending) | platform-admin | — | Yes (`email_retried`) | **Working** |
| operator invite/deactivate/reactivate/reset | `identity-svc/staff.ts` | Yes | StaffProvision | `role:change` | Yes | **Working** |
| curriculum create/update/delete | `admin-svc/curriculum-mappings.ts` → curriculum-svc | Yes when `CURRICULUM_PERSISTENCE=postgres\|memory`; else upstream **503** | platform-admin | — | Yes | **Working (env-gated)** |
| toggleFlag / resolveIncident / api-keys | `admin-svc/*` | Yes | platform-admin | flags: `config:update` | Yes | **Working** |
| runJob | `admin-svc/jobs.ts` | Forwards to owning service `/internal/jobs/:name/run-now`; 502 if URL unset | platform-admin | — | Yes — `job.run_now` (best-effort, logged) | **Fixed** |
| setContractCollaborationLimits | `admin-svc/collaboration-limits.ts` | Yes (`UPDATE enterprise_contracts`) | platform-admin | — | Yes — `collaboration_limits.provisioned` | **Fixed** |
| createWebhook | `admin-svc/settings.ts` POST `/settings/webhooks` | Yes (`INSERT webhooks` + signing secret returned once) | platform-admin | — | Yes — `webhook_created` | **Fixed** |

No mutation returns fabricated success while pretending to persist. Curriculum writes honestly
surface 503 in snapshot mode rather than faking success.

## E. Remediated follow-ups & remaining notes

The three items previously documented as limitations are now fixed:

1. **`runJob` and `setContractCollaborationLimits` now write audit-log rows** (`job.run_now`, `collaboration_limits.provisioned`). The job run-now audit is best-effort (the dispatch already happened, so an audit-subsystem failure is logged rather than masking a successful dispatch).
2. **`createWebhook` now has a real backend route** (`POST /api/admin-svc/settings/webhooks`) that persists the webhook, returns a signing secret once, and audits `webhook_created`; the Settings → Webhooks tab has an **Add webhook…** CTA.
3. **Internal service-token resolution is standardized** behind `@aivo/security` (`internalServiceToken` / `matchesInternalServiceToken`): the provisioning + invite paths now accept **either** `INTERNAL_SERVICE_TOKEN` or `INTERNAL_SERVICE_KEY` (same value), so a single configured name works end-to-end. Covered by `internal-service-token.test.ts`.

Remaining by-design note:

- **The provisioning wizard does not create learners/schools/teachers** — deferred to CSV import + org dashboards. The Pilots console surfaces live activation counts as they are onboarded.

---

## F. Command Center v2 (branch `claude/platform-admin-command-center-v2`)

The approved command-center redesign closed the remaining action/truthfulness gaps. Full architecture in `docs/admin-dashboard-metrics.md`.

| Area | Finding (pre-fix) | Resolution | Status |
|---|---|---|---|
| Tenants "New tenant" | Inert server-rendered `<Button>` (no handler possible) | `ButtonLink → /platform/provision` (the wizard IS the create flow); shown only to operators holding provision manage | **Fixed** |
| Security "Open incident" | Inert | Real `NewIncidentDialog` in `SecurityClient` → `POST /api/admin-svc/security/incidents` (persisted + audited `security_incident_created`); also opened by the palette's `?new=incident` | **Fixed** |
| Content "New pack" | Inert | Real "Import pack…" flow: server validate (`POST /packs/validate`) → persisted import (`POST /api/admin/content-cms/packs`, audited `content_pack.imported`) | **Fixed** |
| Jobs "New job" | Inert | **Removed** — the job catalog is the code-defined `JOB_REGISTRY` (packages/scheduling); no create-job backend exists | **Removed (no backend)** |
| Billing "New invoice" | Inert | **Removed** — invoices are written exclusively by the Stripe webhook pipeline | **Removed (no backend)** |
| Feature flags "New flag" | Inert (and palette action `?new=flag`) | **Removed** from header + palette — `PATCH /feature-flags/:key` toggles known keys only (404 on unknown); no create backend | **Removed (no backend)** |
| Compliance "Export evidence" | Inert | Wired to the REAL admin-svc evidence-bundle workflow: an Evidence bundles panel on the compliance console lists the last 30 daily tar.gz bundles (`GET /compliance/evidence`), generates one on demand (`POST /compliance/evidence/run`, step-up `data:export` via `compliance.export`, audited `EVIDENCE_GENERATED`), and downloads with sha256 verification against the recorded digest (`GET /compliance/evidence/:date`, step-up, audited `EVIDENCE_DOWNLOADED`). Rendered for compliance managers (doc-03: super + Security & Trust) — admin-svc's evidence routes now enforce exactly those two wire roles (`requireComplianceManager`), so the UX gate and the backend gate agree; compliance READERS (finance) get no panel. The data-governance export-job path stays absent (`platform.compliance` has no generator there). | **Fixed** |
| Palette `?new=` intents | Navigated then silently did nothing | `useCreateIntent` consumption: `access?new=operator` opens the invite dialog, `security?new=incident` the incident dialog, `settings?new=key` jumps to the keys tab + opens a real create-key dialog (label + scope — replaces the old zero-input silent mint) | **Fixed** |
| Inert buttons by construction | `Button` compiled without any outcome | Discriminated prop union (onClick / type="submit" / formAction) + `ButtonLink` for navigation; `@ts-expect-error` test pins the compile error; `clicks:audit` now scans `apps/platform-admin/src` (inert `<Button>`, hrefless `<ButtonLink>`, dead internal hrefs, unconsumed `?new=`) | **Fixed** |
| Failed reads rendering 0 | Derived counts filtered fallback `[]` | `OverviewSourceResult` contract + per-source readers; dashboard + all console stat strips render explicit `Unavailable` with provenance; `seatUtil ?? 0` (A2) fixed | **Fixed** |
| One dashboard, nine roles | Same body for all | Server-side role registry (`lib/dashboard/registry.ts`), per-role KPIs/panels/queues, sources never fetched without `canSee` | **Fixed** |
| sev1..sev4 severity mismatch | Wire `sev1` rows missed "critical" counts | Mapped sev1→critical … sev4→low in both incident adapters | **Fixed** |
| Duplicate `settings` navKey | React-key + NAV_ICONS collision | `integrations` navKey (read for all nine families — the same de-facto visibility, no role gained access); account Settings moved to the topbar operator menu | **Fixed** |

Known limitation (documented, partially reconciled): several admin-svc mutation routes gate on wire role `PLATFORM_ADMIN` only (`requirePlatformAdmin`), while doc-03 grants e.g. Security & Trust manage on the security console — a SECURITY-role operator's resolve/create calls 403 at the backend. The **evidence routes are now reconciled** (`requireComplianceManager` accepts PLATFORM_ADMIN + SECURITY, matching doc-03's compliance-manage row, pinned by `services/admin-svc/tests/evidence-auth.test.ts`); the security-incidents and other consoles' role checks remain narrower than doc-03 and are still a deliberate follow-up. Relatedly, admin-svc's step-up refusals are inconsistent on the wire (`error` only vs `error`+`code`, one legacy uppercase now fixed) — the platform-admin client matches the `step_up_required` marker in either field, case-insensitively, so every console's step-up prompt opens regardless.
