# AIVO platform administration · Route map

**Gate P2 · Design**  
Source revision `05f14d466326d62e0383aab9560ea9437d6628f5` in `artpromedia/aivo_learning`.

The application has **84 page files**. The seven workspaces account for 78, including the Intelligence design reference. The other six serve sign-in and entry, personal settings, access recovery and testing. Every existing URL has a place. No new pathname is needed for a tenant, learner or operator record.

For a page’s source, append the displayed path and `/page.tsx` to `apps/platform-admin/src/app`. The root is `apps/platform-admin/src/app/page.tsx`. Brackets denote parameters. Route handlers, layouts and query variants do not increase the page count.

**How to read the map.** The owner is the proposed operational contact for the surface. Ownership does not grant access. The key is the literal `requireConsole` argument, which connects each row to the [nine-role matrix](platform-admin-role-matrix.md). The last column records restrictions that remain after the page check. Patterns describe the proposed design, including states for unserved capabilities. They do not certify implementation.

Every data-bearing panel uses the shared source state and permission states. Every supported high-risk action uses the single confirmation flow, any required reason and typed phrase, scoped verification and the operation receipt. These common patterns are implicit in the rows. Remove inaccessible actions and links before sending any markup. If the operator is eligible but a source has no contract, show `not_configured` without an action.

## Navigation rules

The rail groups existing destinations without changing the URL. A child appears only if its own gate passes. Collapse a single permitted item into a direct link and omit empty groups. Palette results, breadcrumbs, drills and shortcuts use the same decisions. Resolve `/platform` per session. The workforce layout keeps its separate identity and view.

Use the existing Tenants, Learners and Access pages for record mode. Validate the record ID, requested tab, permission and return target server-side. Use an opaque case reference for the learner flow, with no name, query text or reason in the URL. Show account detail under Billing. Link an invoice only when a billing owner supplies an authorized destination. Return to the prior safe filters and cursor, restoring focus to the originating row.

The Intelligence header contains the ten stages in the order below. Review and Campaigns retain their detail pages. Adaptive health and Capabilities are adjacent tabs. The state gallery remains outside the product rail and palette. The shell never sends fixtures to production.

## Command · 5

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform` | Super Admin | `overview` | Role dashboard, attention, KPIs, charts, queue, timeline | Use only permitted sources. Workforce sessions render their own console. |
| `/platform/system-health` | DevOps | `system-health` | Status cards, probe summary, source state | Read-only database checks. A failed probe carries no substitute latency. |
| `/platform/status` | Super Admin | `status-page` | Component grid, incident timeline, confirmation, receipt | Public notices require Super Admin. Internal incident authority is separate. |
| `/platform/jobs` | DevOps | `jobs` | Job grid, run history, confirmation, receipt | Run and destructive actions need JobsManage and their own service checks. |
| `/platform/notifications` | Super Admin | `notifications` | Filtered event feed, source state | Hold content for B10a. Omit counts pending B8 and writes without separate authority. |

## Customers · 12

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/tenants` | Sales | `tenants` | Directory, drawer, tabbed tenant record | B2 adds exact scope. Check each tab independently. Provision has a separate key. |
| `/platform/tenants/deployments` | Sales | `tenants` | Deployment grid, readiness status | Require tenants.read or tenants.manage for the selected tenant. |
| `/platform/tenants/deployments/[deploymentId]` | Sales | `tenants` | Deployment record, checklist, timeline, receipt | Check deployment ownership. Changes need tenants.manage. |
| `/platform/provision` | Sales | `provision` | District wizard, review, step-up, receipt | TenantWrite gates entry. No read-only wizard. Readers use Tenants if eligible. |
| `/platform/pilots` | Super Admin | `pilots` | Pilot grid, progress, expiry, creation dialog | Only Super Admin holds the console. A tenant read never grants pilot access. |
| `/platform/leads` | Sales | `leads` | Lead inbox, drawer, handoff status | Sales and Super Admin only. Diagnostics require Super Admin. |
| `/platform/leads/[leadId]/deal` | Sales | `leads` | Deal record, quote versions, order timeline | Sales can issue a quote with proof. Commercial authorization uses BillingManage. |
| `/platform/leads/district-launch` | Sales | `leads` | Signed contract register, handoff links | Read the order only when the sales owner permits it. |
| `/platform/leads/district-launch/[dealId]/[orderId]` | Sales | `leads` | Order record, handoff checklist, receipt | Verify the deal and order match. Creating a tenant also requires TenantWrite. |
| `/platform/leads/district-launch/[dealId]/[orderId]/readiness` | Sales | `leads` | Readiness checklist, blocker timeline | Read only. The page explicitly turns off creation and management. |
| `/platform/learners` | Super Admin | `learners` | Restricted directory, case-bound record, evidence state | Legacy reads return 403. B4 requires a verified case. No roster or broad profile access. |
| `/platform/support` | Support | `support` | Case grid, case drawer, timeline, receipt | Enforce tenant scope and case authority. Customer Care gets case actions only. |

## Revenue · 10

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/billing` | Finance | `billing` | Accounts grid, account drawer, order queue, receipt | SalesRead gates orders. Finance acts here with BillingManage and order:authorize. |
| `/platform/billing/recovery` | Finance | `billing` | Past-due grid, recovery detail, outcome state | BillingManage gates changes. A draft does not establish delivery. |
| `/platform/billing/service-cost` | Finance | `billing` | Period grid, cost summary | Additional allowlist admits Finance and Super Admin only. |
| `/platform/billing/service-cost/[periodId]` | Finance | `billing` | Period record, cost breakdown, evidence | Same two-family allowlist. Verify the requested period. |
| `/platform/subscriptions` | Finance | `subscriptions` | Subscription grid, account drawer, confirmation | Check BillingManage and the target before offering changes. |
| `/platform/seats` | Finance | `seats` | Usage strip, allocation grid, limit detail | Changing a tenant seat limit also needs TenantWrite. Finance lacks it by default. |
| `/platform/coupons` | Finance | `coupons` | Coupon grid, redemption trend, detail drawer | Read the ledger separately. Changes require BillingManage. |
| `/platform/coupons/campaigns` | Finance | `campaigns` | Campaign grid, draft, price diff, confirmation | Marketing drafts only. Publish and revoke require BillingManage and pricing:publish. |
| `/platform/pad-waitlist` | Finance | `padwaitlist` | Waitlist grid, deposits strip, detail drawer | Report deposit count and value separately. No mutation for Sales. |
| `/platform/collaboration-limits` | Finance | `collaboration-limits` | Contract grid, limits diff, confirmation, receipt | Verify contract scope, BillingManage and config:update. |

## Learning and content · 13

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/learning/evidence` | Super Admin | `learning-evidence` | Evidence strip, source state, data quality | Super Admin only. Aggregate observations do not identify a learner. |
| `/platform/content` | Marketing | `content` | Pack grid, review status, workflow links | ContentManage is required even to enter. Check workflow authority separately. |
| `/platform/content/[packId]` | Marketing | `content` | Pack record, revision diff, review timeline, receipt | Recheck pack, revision and reviewer. Publication requires its own proof. |
| `/platform/content/sufficiency` | Marketing | `content-sufficiency` | Scope grid, qualification summary | Limit rows to permitted curricula and show source coverage. |
| `/platform/content/sufficiency/[scopeId]` | Marketing | `content-sufficiency` | Scope record, gaps grid, evidence | Verify the scope and action before any remediation. |
| `/platform/item-bank` | Marketing | `item-bank` | Item grid, inspection drawer, source state | Require ContentManage and the owner’s item policy. |
| `/platform/corrections` | Marketing | `corrections` | Incident queue, severity strip, pack links | Do not expose affected packs outside the current authority. |
| `/platform/corrections/[incidentId]` | Marketing | `corrections` | Correction record, affected packs, diff, receipt | Correction authority does not replace release checks. |
| `/platform/curriculum-mappings` | Marketing | `curriculum-mappings` | Jurisdiction grid, mapping detail, diff | Use the mapping owner’s write check for the selected jurisdiction. |
| `/platform/curriculum-ops` | Super Admin | `curriculum-ops` | Ingestion grid, source registry, job status | Super Admin only. Require identity authority for each source. |
| `/platform/generation-health` | Super Admin | `generation-health` | Scorecards, mode panel, source state | Read-only for other families. Rollback also requires Feature flags management. |
| `/platform/continuity` | Super Admin | `continuity` | Transition queue, summary strip | Wildcard only. Keep individual transition details scoped. |
| `/platform/continuity/transitions/[transitionId]` | Super Admin | `continuity` | Transition record, evidence timeline | Wildcard only. Recheck the transition ID and reveal no extra learner data. |

## AI and models · 21

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/tutor-ops` | Super Admin | `tutor-ops` | Tutor matrix, operational status, source state | Require ai.read for human readers. Only Super Admin may enter a control flow. |
| `/platform/tutor-ops/[slug]` | Super Admin | `tutor-ops` | Tutor record, trace grid, typed confirmation, receipt | Allowlisted tutor only. Preserve arming for kill, restore and profile rollback. |
| `/platform/tutor-ops/[slug]/traces/[traceId]` | Super Admin | `tutor-ops` | Trace record, decision timeline | Read-only sanitized trace. Recheck tutor and trace together. |
| `/platform/model-readiness` | Super Admin | `model-readiness` | Readiness matrix, scorecards, capacity strip | Read-only evidence here. Governance actions need an authorized owner workflow. |
| `/platform/ai-governance` | Security | `ai-governance` | Cost strip, incident grid, independent source states | Read-only projection. Separate tenant cost authority from safety evidence. |
| `/platform/intel` | Super Admin | `intel-overview` | Pipeline, health cards, alerts | B7 supplies counts and worst states. Check each stage before fetching. |
| `/platform/intel/sources` | Super Admin | `intel-sources` | Source grid, registration detail, confirmation | Require source.manage and owner authority for changes. |
| `/platform/intel/sync` | Super Admin | `intel-sync` | Run grid, job card, failure detail | Require sync.operate for retry and requeue. |
| `/platform/intel/review` | Super Admin | `intel-review` | Review queue, diff links | Require review.decide for a decision. Publication has its own gate. |
| `/platform/intel/review/[diffId]` | Super Admin | `intel-review` | Diff record, review decision, receipt | Check the diff and revision. Distinguish review.decide from version.publish. |
| `/platform/intel/licenses` | Super Admin | `intel-licenses` | Rights cards, expiry timeline, decision record | Security has license.decide in the UI. Respect any narrower owner restriction. |
| `/platform/intel/datasets` | Super Admin | `intel-datasets` | Manifest grid, build status, evidence | Separate mlops.operate from governance.approve. Keep independent approval. |
| `/platform/intel/campaigns` | Super Admin | `intel-campaigns` | Campaign grid, status, execution links | Check campaign authority and environment before showing any action. |
| `/platform/intel/campaigns/[campaignId]` | Super Admin | `intel-campaigns` | Execution record, checkpoints, bindings, timeline | Validate the ID. Gate every action by capability and live execution state. |
| `/platform/intel/evals` | Super Admin | `intel-evals` | Candidate grid, evidence, qualification state | Require governance.approve plus the applicable model program authority. |
| `/platform/intel/deployments` | Super Admin | `intel-deployments` | Binding grid, rollout evidence, rollback target | Read only. Promotion, rollback and kill remain service-only operations. |
| `/platform/intel/policy` | Super Admin | `intel-policy` | Policy state, guardrail grid | Pending B10b, show not_configured and omit write controls. |
| `/platform/intel/alerts` | Super Admin | `intel-alerts` | Alert queue, evidence links, audit status | Security has no generic kill or deployment grant. Check the exact capability. |
| `/platform/intel/adaptive-health` | Super Admin | `intel-overview` | Health indicators, retention state | Adjacent read tab. Leave plan retention unconfigured pending B10c. |
| `/platform/intel/capabilities` | Super Admin | `intel-overview` | Capability matrix, verification receipts | Adjacent read tab. Require signed evidence for availability. |
| `/platform/intel/state-gallery` | Engineering | `intel-overview` | Pattern and execution state specimens | Reference only. Exclude synthetic examples and links from production. |

## Trust · 10

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/security` | Security | `security` | Incident grid, detail drawer, timeline, receipt | Internal incident management does not authorize public posting. |
| `/platform/compliance` | Security | `compliance` | Control grid, dependency evidence, export job | Evidence bundles need ComplianceManage. Recheck every dependency link. |
| `/platform/privacy/requests` | Super Admin | `compliance` | Request queue, scope and completion states | Also require DSAR processor authority. District credentials cannot enter this app. |
| `/platform/privacy/requests/[id]` | Super Admin | `compliance` | Request record, scoped receipts, cleanup timeline | Read only. Show partial coverage until each owner confirms completion. |
| `/platform/privacy/jobs` | Super Admin | `compliance` | Execution queue, job evidence, step-up, receipt | Execution requires active Super Admin and compliance management. No broader access. |
| `/platform/audit` | Security | `audit` | Event grid, event detail, receipt | Enforce AuditRead and filter actor and tenant scope. Export is separately checked. |
| `/platform/impersonation` | Support | `impersonation` | Session grid, reason, step-up, persistent band, receipt | Only Super Admin, Security or Support. Start requires a verified workforce case session. |
| `/platform/impersonation/support-view-state` | Support | `impersonation` | Active session, history, evidence timeline | Separate audit link requires the Audit gate. Never serve to Customer Care. |
| `/platform/exports` | Security | `exports` | Policy wizard, reason, job card, download receipt | Queue visibility never grants a dataset, submission or download. |
| `/platform/focus-ops` | Super Admin | `focus-ops` | Session grid, failure queue, confirmation, receipt | Release and quarantine need DeviceManage and focus:release. |

## Platform · 7

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/feature-flags` | DevOps | `feature-flags` | Static catalogue, diff, change reference, receipt | Audited workforce inventory only. The legacy PATCH is retired. No creation. |
| `/platform/config` | Super Admin | `platform-config` | Version record, validation, diff, receipt | Check the credential path and the specific change workflow. Never use retired aliases. |
| `/platform/emails` | Super Admin | `emails` | Delivery grid, status strip, failure detail | Marketing reads only. Check email owner permissions before showing a retry. |
| `/platform/integrations` | Super Admin | `integrations` | Fleet grid, provider summary, disclosure | Read-only aggregates for all families. Check Providers and Jobs independently. |
| `/platform/integrations/providers` | Super Admin | `integrations` | Provider catalogue, version state | Also requires IntegrationsManage. Only Super Admin has it by default. |
| `/platform/integrations/providers/[id]` | Super Admin | `integrations` | Version editor, test evidence, publish diff, receipt | Require IntegrationsManage, target validation and config:update for publishing. |
| `/platform/access` | Super Admin | `access` | Operator grid, record, capability matrix, grant timeline | StaffProvision gates invites. B5 reads require independent workforce mandates. |

## Operator menu · 1

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/settings` | Super Admin | `settings` | Account tabs, sessions, language, personal preferences | Own settings only. Webhooks also require SecurityWrite and a positive owner decision. |

## Entry · 3

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/` | Security | Session | Redirect | Resolve /platform using the existing session flow. |
| `/login` | Security | Session | Sign-in form, language menu, SSO | Preserve SSO-only mode and validate the return target. |
| `/login/mfa` | Security | Session | MFA challenge, recovery state | Keep challenge binding. SSO-only mode returns to sign-in. |

## Recovery and testing · 2

| Existing URL | Owner | Key | Design patterns | Additional constraint |
|---|---|---|---|---|
| `/platform/denied` | Security | Session | Access refusal, safe return | Expose no protected identity or resource detail. |
| `/platform/e2e-render-error` | Engineering | Test only | Error boundary test | Nonproduction fixture harness only. Return 404 elsewhere. |

## Inventory check

The source tree contains 81 pages under `/platform` and three entry pages. All 79 literal console checks match known keys. The 52 URLs in `src/components/nav/platform-admin-nav.ts` each match a page and its own key. Among the other 27 gated pages, 26 reuse an existing key and Settings uses the account key. The three entry pages, denial page and render-error test do not call `requireConsole`. The layout and session requirements still apply where defined.

The 84 paths are unique and match the file inventory in both directions. The contact assignments and presentation choices are design recommendations. The review did not issue a live request or prove a grant. New work remains subject to [item-by-item approval](platform-admin-backend-build-list.md).
