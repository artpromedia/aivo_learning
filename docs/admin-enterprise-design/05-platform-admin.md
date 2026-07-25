# 05 — Platform Admin Console Specs

Per-console: purpose · data + API (via `/api/bff/[svc]/…` unless noted) · states · role access (03) · upgrades. All list surfaces adopt AdminDataGrid (14); all metrics adopt Freshness/DataQuality labeling (§B below); all mutations adopt the lifecycle (12) + receipts (10).

## §A Permission transparency (applies to every console)

- Nav is server-filtered (exists — keep). Read-only consoles render `ReadOnlyNotice` under the title: "You have read-only access · granted by {grantor} · {date}" with a "What could Manage do?" disclosure listing hidden actions.
- Narrowed permission set: sidebar section header shows "Custom access" chip; Access & roles self-view lists exactly which navKeys were subtracted.
- Expired/revoked grant: next request 403 → console swaps to `AccessRevoked` state (cached sensitive content replaced, not left visible); toast never used for this.
- Step-up states: required (button shows shield glyph + "Step-up required"), active (topbar chip w/ countdown — exists), expired mid-flow (dialog reopens preserving form state).
- Wrong environment: attempting a production-only op in staging (or vice versa) → blocking explain panel, never a silent no-op.
- Permission changed while page open: BFF 403 on a previously-allowed call → inline `PermissionChanged` banner + disabled controls + "Reload with current access".
- Break-glass (super only): global amber chrome band "BREAK-GLASS ACTIVE · expires {t} · incident {ref}" + every action receipt tagged break-glass.

## §B Honest data (applies to every metric/chart)

Every KPI/chart/StatStrip gains: source label ("billing-svc"), last-updated timestamp, freshness badge (live/stale/partial/estimated/unavailable), and methodology popover where derived (e.g. MRR normalization). Unavailable ≠ zero: failed reads render the unavailable state with retry — **never `0`**. No seeded orgs/fixed dates/synthetic MRR in production builds; the dev scenario harness is `__DEV__`-gated like mobile's.

## Consoles

- **Overview**: KPI grid (tenants, active learners, MRR, incidents, job failures) + trend charts — all labeled per §B; every KPI deep-links to its console pre-filtered (`?tab=` exists in DataTable — keep).
- **System health** (devops M): service matrix (up/degraded/down + latency), dependency map, probe history; incident-link row → Security ops. Unavailable upstream renders per-service `unavailable`, not green.
- **Background jobs** (devops M): grid (job, schedule, last run, duration, result), run detail w/ log tail; **Run job** = high-risk flow #13 (step-up `platform.jobs`, reason, receipt w/ job ID + follow-up link).
- **Tenants & organizations**: grid + TenantDrawer (keep) + orgKind badge; lifecycle actions → flows #1/#2/#3 (suspend/reactivate: step-up, reason; archive/delete: ticket ref, typed org-name confirm, retention implications, rollback note).
- **Provision** (wizard exists): add scope-confirm step + receipt; pilot conversion path ties to Pilots.
- **Pilots**: keep client; add expiry realism (no fixed demo dates), convert→provision flow #4/#5.
- **Learners**: metadata grid; PII drawer reveal is itself an audited action (data-class `learnerPII`); export → ExportWizard only.
- **Global billing / Subscriptions / Coupons / Seats / Collaboration limits / Pad waitlist**: finance M; seat-limit change = flow #3 w/ before/after diff + effective date; coupons keep CRUD w/ receipts; deposits list gets export policy `financial`.
- **Security ops**: incident queue → resolve = flow #14 (step-up, disposition, evidence links, receipt); links audit trail.
- **AI governance**: model/config registry w/ versioned changes (uses §C pattern), usage + cost charts (per J).
- **Compliance (platform)**: SOC2 control list, vendor risk, vulnerabilities — internal-only model (06 §G explains the three-tier split); never rendered to customers.
- **Global audit**: server-cursor grid over audit-svc (filters: actor, action, tenant, result, date); row → receipt view (10); export = audit dataset policy.
- **Feature flags**: env-scoped list; prod change = flow #11 (step-up `platform.config`, change ref, staged rollout %, rollback affordance, receipt).
- **★Platform configuration** (§C, new console): six config domains (feature flags link, platform limits, AI config, security policy, billing policy, operational). Each change: draft → validate (server) → diff view (before/after, DiffViewer) → justification + ticket → step-up → apply (or schedule) → receipt + version bump; history timeline w/ rollback to version (flow #12). **No raw JSON editor as the primary surface**; JSON view is read-only inspect.
- **Impersonation**: start = flow #9 (target user, scope preset read-only/full, duration ≤60m, case ref, step-up) → session list w/ live "acting" rows; end = flow #10 (receipt incl. actions-taken count). Operator sees persistent red "IMPERSONATING {name} · {org} · ends {t}" band in the CUSTOMER app during the session (banner exists — extend w/ end action + timer).
- **Support cases**: queue (care/support M) w/ permitted-metadata panel; "open read-only impersonation" only for roles with impersonation access.
- **Global content / Curriculum mappings / Email delivery**: keep; email failures tab pre-linked from overview; delivery charts per §J.
- **Access & roles**: operator grid (role, grants, narrowed keys, last active, MFA state); invite/change/deactivate = flows #6/#7/#8 (step-up `platform.access`; deactivate requires ticket + session-revocation notice + receipt).
- **★Exports**: job queue for all platform datasets (10) — status, scope, requester, expiry, download (short-lived), audit ref.
- **Operator settings**: profile, passkeys/TOTP enrollment, API keys (existing `?new=key`), notification prefs.
