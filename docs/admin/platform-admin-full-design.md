# Aivo control plane · Gate P2

**Owner review · 10 December 2026**

The owner approved the black-and-white foundation with the white Aivo Learning logo and requested richer graphics. This revision carries that direction through the nine dashboards, three record designs, Intelligence workspace and sixteen journeys. The next decision is which dependencies the owner wants to keep. All backend items remain pending.

## Review the design

1. Start on **Dashboard**. Change the role to see how the queue, navigation and measures change. Select the arrow on a chart to expand it. Move the slider on a trend to compare the two series on a specific date. Open **View as table** to inspect every plotted value.
2. Open **Designs**. On Intelligence, compare **B7 sample** with **Current coverage**. Select a stage to inspect the relevant evidence. Missing policy telemetry stays unnumbered. The diagram describes the selected record and what to inspect next.
3. Choose **Records** to inspect a tenant, a learner access check or a workforce operator. Each pane names the source and authority it needs. The three reviews use separate sample identities.
4. Select **Journeys**. Pick a workflow and switch between **Owner**, **Read only** and **Failure and recovery** at the same step. Some audiences have no read authority. In those cases the review shows where the path ends. Use **Patterns** to test the confirmation, verification and receipt states.
5. Use **Routes**, **Access** and **Contracts** to check a destination, a role or a data dependency. Each block on the access diagram represents one console key. It illustrates maximum registered access. The owner service can narrow it.
6. Under **Build list**, review the 17 recommendations individually. “Accept recommendation” adopts the wording on that row, including any recommendation to defer or omit. Copy the summary before closing the file. The selections stay in this tab until reload and have no effect on the application.

The review uses synthetic data and frozen clocks. Review selectors, scenario controls, the diagrams of role access and the approval worksheet belong to this offline file. The review never signs in, calls a service, submits an operation or changes access. Review navigation can move between isolated personas. Application navigation must use one verified identity and its authorized destinations for each request.

## Visual hierarchy and interaction

The white Aivo Learning mark stays on the black rail and moves to the black masthead on small screens. The page title and leading attention card identify the first task. Line illustrations distinguish domains, including security, jobs and billing. They carry no numeric or status meaning. The severity word, symbol, owning console, count and source remain visible independently.

The trend panel pairs a continuous stroke with a dashed one. Dates advance left to right in every language. Keyboard users can select a day with the arrow keys. The ring shows a single population partitioned into non-overlapping statuses. The adjacent labels carry the exact counts. A segmented bar compares the displayed categories with the largest value on that chart. The top four tenants cannot establish platform spend. Each panel keeps its own unit, period, provenance and read state.

The offline file embeds the chart geometry for its sample series. For the slice, the server must return the labels, values, scale, dates and geometry together. A component can select a supplied sample point. It cannot aggregate data, infer a timestamp, invent a denominator or derive a new total. An unverified source retains its reason. Preserve the eight read states and the confirmation, focus and receipt rules in the approved foundation.

## Role homes

| Home | First task and work queue | Measures and charts | Boundary |
|---|---|---|---|
| Super Admin | Review critical incidents, failed jobs and affected accounts. Attention is the queue. Show recent audit events separately. | Six primary figures. Daily sign-ups, billing account mix and estimated AI spend by tenant. Lesson completion stays under secondary signals. | Five database probes do not measure availability. Keep B6 out pending reliable period measurements. |
| DevOps | Inspect failed runs and their schedules. Use the Jobs console for authorized retries. | Passing checks, failed and running jobs, AI volume and mean latency. Growth and estimated tenant cost. | No email authority. No public status write through a read grant. |
| Engineering | Inspect the same job and activity evidence. Escalate changes to the owning team. | Operational measures, growth and tenant cost. | Read only throughout. Omit mutation intents, including from the palette. |
| Finance | Review overdue accounts with plan and currency. | Recurring revenue by currency, past due, seats, coupon redemptions and held deposit count. Account status and fixed 30-day redemptions. | No pilot read. The deposit amount is a separate measure. Recovery replay cannot send a customer notice. |
| Sales | Identify trials with a confirmed zero assigned seats. Inspect capacity before planning outreach. | Active and trial tenants, new organisations over 30 days, growth and tenant status. | No pilot feed. Never treat an absent seat row as zero. Keep order authorization with the billing owner. |
| Marketing | Triage mail failures and review packs awaiting publication. | Sent share of settled sends, failed messages, packs in review and curriculum jurisdictions. Mail outcomes and pack status. | Emails are read only. Omit Pad waitlist. |
| Security | Review unresolved incidents, authorized sessions and failed audit actions. | Open incidents by severity, estimated AI costs and budget signals. Preserve the learner policy refusal. | Show session evidence only within the history mandate. Never infer a platform-wide total from one page. |
| Support | Prioritize urgent unassigned work and preserve the referring case. | Active, urgent, escalated and unassigned counts, case status and assignment by urgency. Show the operator’s own permitted active sessions. | The case read covers the latest 50. A learner refusal stays restricted. |
| Customer Care | Work the authorized case queue. | Page-scoped case counts, status distribution and urgency by assignment. | Case and tenant access only as granted. No privileged session controls, links, activity or counts. |

The period selector belongs to Super Admin, DevOps, Engineering and Sales because they consume the sign-up trend. It leaves the 24-hour AI snapshot, fixed sales windows and coupon ledger unchanged. Any recent activity list needs its own audit read. Keyboard access to the dashboard, grid, confirmation dialog and receipts follows the foundation. In the review the shell and dense grids support English, German and Arabic. The design notes and workflow annotations are in English. Production still requires all ten message catalogues.

## Source and scope

The design is based on `artpromedia/aivo_learning` at `05f14d466326d62e0383aab9560ea9437d6628f5`. The principal dashboard sources are `apps/platform-admin/src/lib/dashboard/registry.ts`, `thresholds.ts`, `types.ts` and `build-dashboard.ts`. The access decisions use `src/lib/rbac/roles.ts`, the permission registry, the BFF allowlist and the policies of the owning services. Service contracts, role mappings and deployment authority remain distinct. The source review used no live tenant or learner data.

The design includes 84 page paths and 326 panel or source entries. Of those entries, 203 have an existing source, 96 need changes and 27 depend on proposed work. Several entries can depend on the same item. The 17 owner decisions include reuse of the existing B5 reads. B9 stays out because the originating console owns the action. The owner must approve or remove each pending dependency before the Next.js slice. No backend work is authorized by this design.

## Supporting documents

- [Approved P1 foundation and keyboard map](platform-admin-design-foundation.md)
- [Record panes and data boundaries](platform-admin-records.md)
- [Operator journeys and failure paths](platform-admin-journeys.md)
- [Intelligence stages and evidence](platform-admin-intelligence.md)
- [Route map](platform-admin-route-map.md)
- [Role matrix](platform-admin-role-matrix.md)
- [Read contract map](platform-admin-contract-map.md)
- [Backend build list and proposed schemas](platform-admin-backend-build-list.md)

