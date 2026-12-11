# AIVO control plane · Gate P1

**Owner review · Revision 2 · 10 December 2026**  
Design basis: `artpromedia/aivo_learning` at `05f14d466326d62e0383aab9560ea9437d6628f5`. This review covers the internal operator app. No production URL, identity, learner record or live metric was used.

## Decisions requested

Approve the foundation as a direction for Phase 2, or amend the numbered decisions below. Approval at this gate authorizes design work only. The backend list remains a draft until the item-by-item review at P2.

| Decision | Recommendation and consequence |
|---|---|
| 1. Which session path should receive the design? | Design for the nine console families, with independently verified workforce assignments wherever required. Keep the existing workforce shell intact until the owner approves a mapping for each surface. A workforce login currently takes a different rendering path. Never transfer grants between credentials. |
| 2. What should happen to the legacy notification feed? | Ask Security to review the current feed before rollout. Require a source-filtered read for new notifications, B10a. Omit unread counts until B8 agrees with that read. Fixing an existing access path requires separate authorization beyond this additive brief. |
| 3. Which six measures belong on Super Admin home? | Show learners, organisations, database checks passing, seat utilisation, monthly recurring revenue and estimated AI spend. Keep lesson completion in Secondary signals. Use Attention as the work queue. Omit the service-level panel for now. |
| 4. Should Finance or Sales see pilots? | Keep the existing denial. Show seat utilisation for Finance. Keep the account-status breakdown explicitly labelled in accounts. Split MRR by reported currency and exclude unknowns with a coverage notice. |
| 5. How much Support data is sufficient? | Use the latest case page and label its coverage. Add two server-built distributions from that page. Omit a global backlog claim and unrestricted audit activity. Require a separately approved case mandate for identified learners. |
| 6. What should record search include? | Use B1 with explicit submission, typed results and rechecked destinations. Admit invoices only through the billing owner. Require a verified active case and a purpose for learner lookup. No name suggestions for learners. Omit any entity without a reliable record link. |
| 7. How far should record composition go? | Use B2 for exact tenant reads, B4 for verified case metadata and the existing B5 workforce reads for operator information. Leave unverified health, tenant flag overrides, identified evidence and unscoped privacy history out. Preserve existing URLs and use validated record parameters where necessary. |
| 8. Which preferences should persist? | Use shareable, non-sensitive URLs and local density first. Propose private B3 storage, with recent records off by default and a 30-day expiry when enabled. Defer team sharing pending an explicit membership source and separate authority. |
| 9. Which optional signals justify a new read? | Prioritise B7 for stage summaries, then B8 for scoped badges. No B9 assignment or snoozing. The existing console owns resolution. No new service or registry entry. |
| 10. Which visual changes should proceed? | Use a black rail with the white Aivo Learning logo, a white workspace and one black card for the highest-priority issue. Keep 44 and 52 px rows and persistent risk indicators. Put new semantic values in the shared token package. Deliver the ten catalogues together with the slice. Retain the shell behind a new server-only, default-off flag. |
| 11. How should gaps in read-only coverage be shown? | Use a narrowed read grant only where server policy actually supports it. When no read-only family exists, document the denial and the closest permitted read, without inventing a role. Use the same rule for Intelligence. |
| 12. Who approves a wider rollout? | Keep the owner as the release decision maker. Require separate approval for the session mapping, each new backend item, any non-additive security remediation and any registry expansion. Confirm the available staging test personas before implementation. |

## Design intent and boundaries

An operator should be able to see the most consequential problem, verify its source, open the responsible console and return without losing context. The common path needs few interactions. An irreversible action needs evidence of authority, intent and outcome. Mutating controls leave the server only when the owner accepts the operation. Each source may fail independently.

Start with the record when a decision concerns one organisation, case or account. Use a drawer for a single decision that fits the current list. A record with its own tabs, history or multiple sources deserves a full page within the existing route. Keep the referring view, focus target and validated filters. A number has a link only if the destination reproduces the same scope and predicate. Plain figures have no chevrons, hover styling or focus stop.

The review controls sit outside the proposed product. Role, environment and sample data controls belong to the design review alone. In the offline prototype, navigation opens a route preview, search demonstrates proposed B1 responses, and time is frozen at the sample read. The gallery exercises simulated outcomes. No operation reaches a service. The sample chart series demonstrate presentation, including patterns that do not belong to the three proposed homes.

## Session and access boundaries

`apps/platform-admin/src/app/platform/layout.tsx` selects `WorkforceConsole` before the nine-family shell. The normal Overview returns early for a workforce session. `lib/auth/session.ts` and `lib/auth/workforce-session.ts` isolate the credentials and clear legacy permissions. The comparator in `packages/security/src/staff-migration.ts` is a migration check. It grants nothing. Security is unmapped, Support and Care share a possible target, and Engineering and DevOps share another. A layout-only redesign could miss the workforce path entirely.

For each request, resolve the session family, assignment, environment and effective grants before building navigation. Intersect `ROLE_ACCESS`, `NAV_PERMISSION`, manage permission, applicable subject or tenant scope and the owner policy. An unknown role fails closed. An empty grant set stays empty. Make the same decision before fetching any source or creating an action intent. Pass the browser only the allowed translated rows. Do not serialize forbidden links, labels, shortcuts, counts, prefetch targets or actions in component props or client messages. Check again at the BFF and in the owning service.

Keep `apps/web` separate. No shared client components, imports across applications, fallback credentials, new cookie domain, longer session, or looser MFA scope. Use the platform BFF with exact verbs and paths in `lib/platform-api/bff-allowlist.ts` and registered services only. Workforce calls retain the dedicated manifest and gateway. A declaration alone does not activate an owner.

## Navigation and shell

| Rail group | Top level and nested destinations |
|---|---|
| Command | Overview, System health, Status page, Jobs, Notifications |
| Customers | Tenants with Deployments, Provision, Pilots, Leads with District launch, Learners, Support |
| Revenue | Billing with Recovery and Service cost, Subscriptions, Seats, Coupons, Price campaigns, Pad waitlist, Collaboration limits |
| Learning and content | Learning evidence, Content, Sufficiency, Item bank, Corrections, Curriculum mappings, Curriculum ops, Generation health, Continuity |
| AI and models | Tutor ops, Model readiness, AI governance, Intelligence. Sources, Sync, Review, Licences, Datasets, Campaigns, Evals, Deployments, Policy and Alerts stay inside Intelligence. Adaptive health and Capabilities are adjacent tabs. |
| Trust | Security, Compliance, Privacy requests, Privacy jobs, Audit, Impersonation, Exports, Focus ops |
| Platform | Feature flags, Configuration, Emails, Integrations with Providers, Access and roles |
| Operator menu | Settings, language and sign out. Keep notifications at the bell as a second entry into the same feed. |

Use `SerializableNavGroup` and the existing path registry. Drop empty groups and surface a single remaining item directly. Retain nested links under their parent and in the permitted palette. Privacy routes currently check Compliance. The Providers page requires IntegrationsManage beyond fleet visibility. A parent link never implies child authority. The Intelligence role adapter has four unassigned personas. Omit their actions, including the disabled role hints in the old design.

The inventory has **84 page files**. Of these, 81 sit under `/platform`. The other three are `/`, `/login` and `/login/mfa`. Reserve those for entry and authentication. The denied page is a recovery destination. The render-error harness stays test-only. The Intelligence state gallery is a design reference with synthetic content, so keep its URL out of operator navigation and exclude fixtures from production. Scope support-view evidence to authorized Trust users. Record, deal, trace, provider, transition and detail URLs stay under their parent consoles. There are no unassigned product areas at this level. The complete page-by-page ownership and contract maps belong to P2.

Keep the internal-use band above the workspace switcher, record search, command palette, environment, deployment region, scoped elevation timer, notifications, language and role menu. Production has a high-contrast text label and border. Use the verified environment and configured region, with an explicit unknown state if absent. Derive remaining time from verified expiry. On expiry, clear eligibility, preserve only the pending form for that session and require fresh verification. A countdown never authorizes a request.

Use the breadcrumb for workspace, console and authorized record identity with state. Do not reveal a refused identifier. During an impersonation, keep actor, subject, tenant, expiry and end action visible across navigation, including mobile. Restrict requests to `packages/security/src/support-read.ts`. The bearer may stop its session. Remote termination still needs `impersonation.remote_end` and `user:impersonate`. Customer Care receives no impersonation terminology, links, commands, search results or counts.

## Palette and record search

The command list combines authorized consoles with actions the destination consumes. Existing create intents cover operator, incident and key. Provisioning opens its wizard. A flag has a static key. Never offer flag creation. A risky command requests the standard confirmation, without directly invoking the write. The offline tutor example demonstrates that transition. Resolve a real tutor and its live state before arming such a command in a release.

Record mode needs B1. Enter submits the query. Show the permitted result groups, the type and a minimal distinguishing label. Use signed continuation cursors. A refusal and an unknown ID produce the same neutral outcome. A source failure has its own state, never “no matches”. On rate limiting show when retry is available. Revalidate the selected target on arrival. Preserve the originating view with `record-links.ts`. Before B1, keep console search and describe record lookup as unconfigured without a submit control.

## Home contracts

The server supplies `DashboardViewModel` through `lib/dashboard/build-dashboard.ts` and `registry.ts`. Render the toolbar, Attention, at most six KPIs, insights, work queue, recent activity and collapsed signals in that order. Omit slots without an authorized source. A failed permitted read retains its position with the actual state. No component derives a total, ratio, ranking, age, percentage, chart geometry or period label.

| Home | Primary evidence, queues and constraints |
|---|---|
| Super Admin | Use the six measures in decision 3. Show new learners and users by day, account counts by status and estimated AI cost by tenant. Keep attention as the queue and show recent audit events. Move lesson completion into secondary signals. The period changes only the growth series. |
| Finance | Show MRR, past due, seat utilisation, successful redemptions over the fixed 30-day ledger and Pad deposits held. Show account counts and the two redemption series. List past-due accounts with plan, MRR and status. Show deposits by value under secondary signals. No pilot or audit read. |
| Support | Group open, in-progress and escalated cases as active. Count urgent active, escalated and unassigned active separately. The categories overlap. Keep learner review restricted on a 403. Show only the operator’s own active impersonations in the authorized history. Use case status and assignment by urgency for insights. Prioritize urgent unassigned work. Return from a case to the same overview. No audit feed. |

| P1 element | Contract and source | Design change |
|---|---|---|
| Shell and roles | `PlatformSessionView`, `SerializableNavGroup`, `PaletteAction`, `PlatformNotificationFeed` | Filter before serialization, including child links. Hold unscoped notification content until B10a. |
| Health, learners, organisations, lesson runs, estimated AI spend | `OverviewSourceResult<PlatformMetrics>` and `PlatformHealthRow[]` from admin-svc `/api/admin-svc/platform/system-health` | The five outcomes describe database reads. Exclude families from organisations. Missing denominators stay null. Preserve weak source states. |
| Sign-ups and AI cost | `UsageTrends` from `/api/admin-svc/platform/usage-trends?days=` and `AiCostRow[]` from `/api/admin-svc/platform/ai-costs` | Use 1, 7, 30 or 90 days only on trends, default 30. Mark costs as estimates for 24 hours. Use the model’s named cost basis. |
| Attention and activity | `AttentionItem`, `ActivityView`, admin-svc `/security/incidents`, `/jobs`, `/audit-log`, `/settings/emails` relative to `/api/admin-svc`, plus the applicable source below | Add provenance to each item. When the count is unknown, use a source warning instead of a numeric alert. Keep event age distinct from data age. No all-clear if a required read failed. |
| Billing and seats | `BillingRow[]`, `SeatsRead` from admin-svc `/api/admin-svc/billing/accounts` and `/api/admin-svc/seats` | Keep the upstream currency, ID and unknown status. The current adapter loses these distinctions. No cross-currency sums. Use the actual Past due tab. |
| Coupons and Pad | `CouponAnalytics` from billing-svc `/api/billing/admin/coupons/analytics`, `PadWaitlistView` from admin-svc `/api/admin-svc/pad-waitlist` | Preserve the fixed window. Distinguish number of deposits from money held. |
| Case queue and distribution | `SupportTicketRow[]`, `QueueView`, `BarsPanel` from admin-svc `/api/admin-svc/support/tickets` | The default is the latest 50. Compute the proposed distributions in the server registry only. The Open filter does not include all active cases. Link a known case via `?record=`, or provide an explicit console action. |
| Restricted reads | `LearnerRow[]` from admin-svc `/api/admin-svc/learners`, `ImpersonationRow[]` from identity-svc `/api/impersonation/history` | The learner alias is retired. Respect the 403. Use the owner’s actor scope and preserve history coverage. No session data on Care home. |
| Secondary signals | `SignalRow` extended with source state, read time, source time, data age and scope | The current type only carries label, value and optional href. Suppress figures until the server can provide provenance. |

Keep severity in critical, high, medium, info order. Each numeric attention row has one console, one count, one source time or explicit unknown age, and one action. `lib/dashboard/thresholds.ts` sets seat warning at 90%, pilot watch at 14 days or 30 for Sales if separately eligible, failed email escalation at five, and redemption failure warning at 25% with at least ten attempts. Over-limit seats are a different condition from crossing 90%. Do not turn page counts into platform totals.

## Tokens and interaction patterns

The Super Admin, Finance and Support dashboards share the same visual hierarchy. The page title identifies the workspace. The first attention card gives the most urgent issue a black background, a large count and one action. Its severity label and symbol tell the operator how serious the issue is. The other cards have white backgrounds. Put the metrics in one divided row on wide screens and let them wrap into a grid on smaller screens. Keep the source and read time next to each value.

Use the official white Aivo Learning logo on black. Preserve its aspect ratio and orientation in every locale. The offline review embeds the 640 × 258 PNG from `apps/web/public/assets/aivo-logo-white-sm.png` at the design revision above. For the slice, supply the same asset through the platform app’s own public assets or a shared brand package. Do not import from `apps/web` or request an asset from the customer site. Keep the logo at the top of the rail and move it into the black header when the rail becomes a drawer. It remains visible when the drawer is closed.

| Proposed token family | Monochrome design value and use |
|---|---|
| Canvas and surfaces | White workspace, `#0B0B0B` rail, `#101010` priority card and `#D9D9D9` separators. The internal-use banner sits above the toolbar. |
| Text and action | `#101010` primary text, `#595959` secondary text and white on black. The active destination has a white background, black label and direction arrow. |
| State | Pair severity words with symbols. Pair the production label with a warning triangle. Distinguish chart series with patterns, line styles and labels. Keep the equivalent data tables. |
| Focus | Use a white inner ring and black outer ring. Keep the focused element clear of sticky controls. |
| Type | DM Sans with locale fallbacks, DM Mono for times and sources. Use 14 px body text, 19–21 px desktop section headings and 39–61 px desktop page titles. Use tabular numerals and isolate bidirectional IDs. |
| Layout | Use a 252 px rail on wide screens, 228 px on smaller desktops and 76 px for icons. Use 44 px compact and 52 px comfortable minimum rows. |

Propose scoped aliases in `packages/design-tokens/tokens.json` under the internal admin namespace. The current dense token is 36 px. Do not change the customer row token or the existing console while the flag is off. No dark theme is proposed. Keep a full rail at 1024 px and above, icons and labelled flyouts at 834–1023 px, a modal drawer below 834 px, and labelled list cards below 768 px. Keep critical context visible as content wraps. Respect reduced motion.

| Canonical pattern | Consolidation rule |
|---|---|
| Grid | Extend `AdminDataGrid` with `GridQueryState`, `GridPage` and authorized columns. Replace snapshot grids only where the owner can page, sort and filter. Reset cursors after criteria changes. Save non-sensitive state in the URL until B3. Show bulk selection scope, confirm once, report each result and retry failed items only. Export through the wizard. |
| Drawer and record | Use `Drawer` with one heading, return target, primary identity and status. Esc closes the top layer. A full record preserves tab and referring filters. Refuse invalid return paths. |
| KPI, bars, trend, donut, strip and timeline | Use typed view models plus shared chart geometry. Supply the chart’s scope, time, unit, interpretation and the identical data table. Present an ordered timeline with an absolute timestamp, actor and result when allowed. |
| Read states | Consolidate SectionState, ReadSourceStatus, UnavailablePanel, WorkflowGap, CrossServiceRead and both ReadFailure variants into one state panel. Group a shared outage once, retaining the local state on each affected panel. |
| Permission states | Preserve read-only, narrowed, no console, expired, revoked, changed, wrong environment, impersonating, acting for and emergency access. State what management allows in prose. Clear protected data on revocation. Block emergency operations outside the approved scope. |
| Confirm and receipt | Reuse ConfirmDialog, StepUpDialog, TutorControlConfirm constraints, Intel confirmation semantics and one receipt renderer. Use the service receipt as evidence. Include operation ID, action, time, actor, acting-for identity where present, result, audit and delivery. A failed audit interrupts the flow with an attention block. |
| Jobs and diffs | Generalize ExportJobCard across imports, exports, sync and background work while keeping download policy separate. Show progress only when measured. Compare before and after values by field and redact secrets on the server. |

**Read states.** `ok` carries verified data. `empty` explains what belongs here and who can create it, with zero only for a confirmed count. `stale` identifies the last verified snapshot. `partial` names missing sources and suppresses affected values. `estimated` gives the method and time window. `not_configured` describes the missing capability in plain language. `permission_limited` withholds restricted data. `unavailable` offers retry only where retry is supported. An unknown source time is never replaced with request time.

**Mutation states.** Idle → validating → awaiting step-up if required → submitting → succeeded, partial, blocked or failed. Show the target, impact, actor, reason and rollback context before submission. Keep the form in memory through step-up expiry, then check intent and target again. Clear it when authority is lost. Prevent duplicate requests. If the result is indeterminate, reconcile by operation ID before retrying. A missing audit status remains unknown.

Keep typed arming for tutor kill, restore and profile rollback. Use the existing exact phrases, minimum eight-character reason and applicable `config:update` proof. Keep the second approver where required. Follow `HIGH_RISK_OPERATIONS` for each operation. Unknown keys fail closed. An export needs dataset policy, a reason where required, current proof, an asynchronous job, a reauthorized download and audit evidence.

## Keyboard and language

| Context | Keyboard behavior |
|---|---|
| Shell | First Tab reaches the skip link. Tab and Shift+Tab follow the reading order. Enter or Space toggles groups. Escape returns focus from the drawer or menu to its trigger. |
| Palette and search | Cmd/Ctrl+K opens commands and focuses search. Up and Down change result focus. Enter selects one destination. Escape closes the current layer. Announce match counts politely. |
| Grid | Tab reaches filters, sort buttons, column chooser, selection and record links. Enter sorts or opens. Space toggles checkboxes. Announce sort and selected count. Preserve focus on return. No spreadsheet-style arrow capture on a native table. |
| Confirmation | Start on Cancel. Tab remains in the modal, with an explicit way back. Never make a destructive action the implicit Enter target. Restore focus to the trigger or the updated row. Announce outcome and audit failures. |

Use the ten current catalogues in `apps/platform-admin/messages` for English, Spanish, French, German, Portuguese, Arabic, Hindi, Japanese, Korean and Chinese. Keep the independent `aivo_admin_locale` cookie and route. Resolve labels at the server. Use logical spacing, mirrored rail and action icons for Arabic. Preserve chronological charts and isolate identifiers, amounts and timestamps. Test German wrapping without clipping, 200% zoom, keyboard-only operation, reduced motion and screen readers. The design review includes English, German and Arabic examples. It does not certify the shipped translations or WCAG conformance.

## Review boundary

Evidence includes the page modules, navigation and role registries, dashboard orchestrator, source readers, shell, UI, authentication, export, Intelligence and tutor components. The comparison also uses the admin service routes and policy guards, security and database packages, `docs/admin/platform-admin-separation.md`, `docs/admin-dashboard-metrics.md` and enterprise design documents 03, 05, 10, 12, 13 and 14. Current executable guards take precedence over older design notes.

The supporting document is `docs/admin/platform-admin-backend-build-list.md`. After P1 approval, produce the complete route and contract maps, nine-role matrix, remaining homes, records, Intelligence workspace and sixteen journeys. The shared contracts require their own draft PR after P2. Follow with the default-off frontend, then stop at P3 before any approved backend builds. No app changes, new permissions, feature flags, database changes or deployment belong to this review.
