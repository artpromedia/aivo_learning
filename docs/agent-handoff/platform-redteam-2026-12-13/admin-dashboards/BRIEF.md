# Admin dashboards rebuild: shared brief (D14)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full: its hard rules win wherever this file is silent.

## 1. What the owner asked

On 2026-12-13 the owner said the platform admin, district admin and partner admin dashboards can be better designed, shared recordings of two admin templates they like, and asked for these dashboards to be rebuilt. The stills and what they show are in `../reference/admin-dashboards/`. The review of today's dashboards is in `../evidence/admin-dashboards.md` (findings AD-1 to AD-18).

"Partner admin" is the sponsor console for foundations and non-profits. The owner confirmed that on 2026-12-13 and added that it needs a separate dashboard: see section 11.

## 2. What is wrong today, in six lines

1. The district and school home opens with prose and collapsed sections. There is no chart in the first screen and usage is hidden at the bottom (AD-1, AD-2).
2. No figure on any of the three dashboards shows a change over time, because no source returns an earlier period (AD-3, AD-15).
3. The chart parts stop at trend, bars and donut, and exist twice (AD-17).
4. The sponsor page is one English-only component with four numbers, outside the dashboard system and filed under "Billing" (AD-8 to AD-13).
5. The platform console's newer home is built and switched on nowhere (AD-14).
6. Each console carries two homes (AD-4, AD-14), and navigation is a long list with no rail (AD-5).

What is right today and stays: figures are never invented, a failed read never shows zero, each figure names its source and time, and what needs attention comes first.

## 3. The target

### Shell (all three consoles)

- **Sidebar:** grouped destinations, each an icon and a label, groups collapsible, the current item a tinted pill. On wide screens it can collapse to an icon rail. Under 1112 px it is a drawer. A short "Pinned" group at the top holds the pages this person chose.
- **Top bar:** sidebar control, a visible "Search or jump to…" field that opens the existing palette (Ctrl or ⌘ and K), notifications with a count, help, profile menu. The organisation or tenant name and the person's role are always visible.
- Sponsor administrators get their own console: the same shell parts with their own navigation and their own home. They are no longer sent to the district console (section 11).

### Home (a 12-column grid at 1440 px)

| Row | Content | Notes |
| --- | --- | --- |
| 1 | Title, scope, period selector, "as of" time, refresh | One line |
| 2 | Needs attention | At most three items, each a count, one sentence and a link. One quiet line when nothing needs attention |
| 3 | Four KPI cards | Icon tile, label, large number, change against the previous period, sparkline, source line |
| 4 | Main trend (8 columns) and one target card (4 columns) | The target card is a ring or gauge with one sentence |
| 5 | Ranked breakdown and status mix | Ranked rows with thin bars; a donut or stacked bar with the total |
| 6 | Work queue table (8 columns) and recent activity (4 columns) | Status pills, Filter, See all |
| 7 | Secondary signals | Collapsed |

Rows 1 to 4 fit in a 1440 by 900 px window without scrolling. At 390 px the same order stacks in one column and KPI cards sit two to a row.

### What each home shows

A starting proposal. Devin confirms every figure against its source in Phase A. A figure with no source is left out, not mocked.

| | District (school uses classes where district uses schools) | Platform (per operator role) | Sponsor |
| --- | --- | --- | --- |
| Needs attention | The exceptions the home raises today | The attention centre items for the role | Renewal requests waiting, term ending soon, seats unassigned or dormant |
| KPI cards | Enrolled learners; learners active in the period; plan reviews due; licences in use | Up to four of the role's primary figures | Seats assigned out of seats bought; learners active in 30 days; cost per active learner; days left in the term |
| Main trend | Participation over the period | New learners and new users per day | Learning minutes or attendance over the window, where the group is large enough to show |
| Target card | Licences in use out of licences bought | Seat use across tenants | Seats assigned out of seats bought |
| Breakdown | Learning by school, ranked | AI cost by tenant, ranked; incidents by severity | Impact by cohort, ranked, with suppressed groups marked |
| Status mix | Plan reviews by state; rollout health | Billing status; tenant status; content pipeline | Vouchers by state |
| Table | Work queue and recent activity | Role work queue and audited activity | Vouchers issued, with "Issue family vouchers" as the page's primary action |

### Three page patterns beyond the home

- **Queue:** count tiles that filter the table under them, a search field, a table with owner and status. First uses: plan reviews, safety reports, the leads inbox.
- **Pipeline:** a board with real stages. First uses: school rollout, leads. Every move is also available from a "Move to" menu.
- **Settings:** tabs with one control per row. First uses: district settings, sponsor settings, the operator's own account.

## 4. Rules for this work

1. **Reference only.** No template code, assets, icons, illustrations, copy or exact layouts (D1).
2. **Honest states stay.** Loading, empty, partial, stale and failed each have a designed state. A failed read shows "Unavailable" and a retry, never zero.
3. **Change over time needs a real earlier period.** No comparison, no pill and no sparkline: the card says there is no earlier period. Colour follows meaning: each figure declares whether a rise is good, bad or neutral.
4. **A target needs a real total.** No gauge against an invented goal.
5. **No new runtime dependency** unless the owner approves one at the gate (SHARED-BRIEF rule 9). The plan of record is to extend the hand-built SVG charts.
6. **One of each.** One set of chart and card parts used by both apps. One home per console when the work is done.
7. **Readable by everyone.** Text 4.5:1, chart marks and control edges 3:1, body text at least 16 px, targets at least 44 px, nothing on hover only, never colour alone, every chart with a table, full keyboard use, reduced motion respected, forced colours supported, 200% zoom without loss.
8. **Ten locales and right to left**, at 390, 834, 1112 and 1440 px.
9. **Privacy.** No named learner on a home (confirmed by the owner for the school and special education queues: section 12). Sponsor figures keep the minimum group size: a chart, a total or a change must not let a reader work out a suppressed number.
10. **D1 colours.** White cards on the cool white page, ink for primary actions, violet for selection and brand, status colours for status only.

## 5. Who does what

| Agent | Owns in this work |
| --- | --- |
| Codex | The design: samples, then the visual layer. `design/samples/2026-12-admin/**`; after the gate, `apps/web/src/components/admin/**` and `apps/web/src/app/admin/**` (components and page composition), `apps/platform-admin/src/components/**` and `apps/platform-admin/src/app/**` (the same), tokens and primitives already in Codex's lane |
| Devin | The data: `services/**` read endpoints, `apps/web/src/lib/admin-dashboard/**`, `apps/platform-admin/src/lib/dashboard/**`, `apps/platform-admin/src/lib/platform-api/**`, fixtures for the dashboards |
| Antigravity | Behaviour and input: small screens, touch, keyboard and screen readers on the three consoles; `apps/web/src/components/shell/AdminResponsiveNav.tsx`, `AdminJumpPalette.tsx`, the files under `apps/platform-admin/src/components/shell/` (behaviour, after Codex lands their structure), interaction hooks in new files, `e2e/tests/ui/admin-input-*.ui.spec.ts`, and the one admin component in the mobile app |
| Lead | Flags, manifests, workflows, visual baselines, any new workspace package, pull requests, staging, release, the owner gate |

Shared files: in the shell files Codex owns structure and CSS and Antigravity owns state, focus, keyboard and touch. Message catalogues follow SHARED-BRIEF rule 7: add keys for the item you own, in all ten locale files in the same commit, and do not reorder or reformat the file.

## 6. Phases and gates

| Phase | Codex | Devin | Antigravity | Lead |
| --- | --- | --- | --- | --- |
| A · Design and inventory (no product code) | Samples of the shell, four homes and three patterns | Data inventory; proposal where a contract or table must change | Interaction specification and test plan | Record D14, confirm lanes, prepare the gate |
| **Gate (owner)** | | | | Presents the samples and the open choices; records the answers. A contract or migration change also needs Gate B |
| B · Build | Shared parts, shell, the three homes, the first use of each pattern | Earlier-period values and series, new panel kinds, sponsor read model, fixtures | Shell behaviour, chart and board input, input tests | Flags, baselines, package wiring, integration |
| C · Verify and release | Fixes from review | Fixes from review | Device and assistive-technology pass | Staging evidence, pull request, production with the owner's approval |

Phase A starts when the owner hands over the prompt. If it collides with an item the lead has open for you in `../lead-status.md`, ask the lead which comes first.

## 7. Done means

- [ ] At 1440 by 900 px the first screen of each home shows what needs attention, four KPI cards and one chart.
- [ ] Every figure names its source and time. Each of loading, empty, partial, stale and failed has been seen in a test.
- [ ] A change or sparkline appears only with a real earlier period, and its colour follows the figure's meaning.
- [ ] Every chart has a table, works from the keyboard and by touch, and passes the contrast rules.
- [ ] The sponsor home uses the dashboard system, ships in ten locales and keeps suppression.
- [ ] Each console has one home. The older one is removed or a removal date is recorded by the lead.
- [ ] Visual baselines exist for district, school, sponsor and platform at 390, 834, 1112 and 1440 px and right to left, refreshed from the approved build only.
- [ ] No new runtime dependency, or the owner's approval is recorded in DECISIONS.
- [ ] No gate was weakened.

## 8. Open choices for the owner (asked at the gate)

1. Is "partner admin" the sponsor console at `/admin/sponsor`? **Decided 2026-12-13: yes, with a separate dashboard (section 11).**
2. KPI cards: white with a small tinted icon tile (recommended, follows D1), or whole cards tinted in pastel as in one reference. Both are sampled.
3. Charts: extend Aivo's hand-built charts (recommended), or approve a chart library.
4. Platform console: switch on the newer home and rebuild that one (recommended), then remove the older home. The flag that shows the newer home also changes sign-in, the shell and 20 other pages (AD-19), so the owner also chooses whether the home is switched on with all of that or on its own. **Decided 2026-12-13: on its own switch (section 12).**
5. Mobile app: the dashboards stay responsive web and the app gets no admin dashboard (default).
6. Dark mode: not in this work (default).

## 9. Reports

Each agent appends to its own report file at the end of each phase: `report-codex-admin-dashboards.md`, `report-devin-admin-dashboards.md`, `report-antigravity-admin-dashboards.md` in the handoff folder. Use the headings in `../SHARED-BRIEF.md`. State what was checked and what was not, with the command or screenshot that shows it.

## 10. Lead additions (2026-12-13)

The lead confirmed the lanes in section 5 and opened Phase A. Four things changed or were added. `../lead-status.md`, "D14", has the detail and is the place to look for anything newer.

1. **Spec names.** Antigravity's specs are `e2e/tests/ui/admin-input-*.ui.spec.ts`. Without `.ui.` the browser project never runs them.
2. **Phase B is additive behind a flag.** The lead adds `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` when Phase B opens: off by default, on in staging only. The rebuilt shell, homes and shared parts are new files beside the current ones, and with the flag off nothing an administrator sees or does changes. The current files are removed in the removal step, not rewritten in place.
3. **The platform flag is wider than the home** (AD-19). Devin's control plane check answers per surface, and the owner chooses at the gate whether the rebuilt home is switched on with the whole control plane or on its own.
4. **Data for the browser tests.** The web UI lane has no dashboard data today (AD-22). Devin proposes in Phase A how fixtures reach the hermetic lanes; the visual baselines and the input specs both depend on it.

## 11. Owner answer (2026-12-13): the sponsor console is a separate dashboard

The owner confirmed that "partner admin" is the sponsor console and said it needs a separate dashboard.

**Today.** A foundation or non-profit administrator has no console of their own. Both sponsor roles are mapped to the district web role (`apps/web/src/lib/auth/identity.ts:25-26`), so they sign in to the district console with different words (`apps/web/src/app/admin/district/layout.tsx:38-39`), and `/admin/sponsor` is one page behind a link labelled "Billing" (`apps/web/src/components/shell/nav-config.tsx:149`).

**Target.** A sponsor console with its own navigation, its own home (the sponsor column of section 3) and its own pages, built from the shared shell and parts. A starting list of destinations, to be confirmed against Devin's map: Home; Seats and vouchers; Cohorts and sites; Facilitators; Impact; Term and renewal; Settings.

**What changes for each agent.**

| Agent | Change |
| --- | --- |
| Codex | Sample the sponsor console as its own console: its own sidebar and home, not the district sidebar with other words. A page with no data source in Devin's map is left out |
| Devin | Phase A addendum (`followup-devin-1.md`): how sponsor administrators get in today, which district pages they use, the options for telling the two kinds of administrator apart, and who is admitted. The sponsor home gets its own builder and scope |
| Antigravity | The sponsor console is a fourth shell to specify and test, with the same behaviour as the others |
| Lead | Telling the consoles apart changes who can open what. It is decided by the owner from Devin's proposal before Phase B, and it ships behind the Phase B flag with its own tests |

**Not decided yet.** Who is admitted to the sponsor console (today the page also admits the district role and platform operators), and which district pages sponsor administrators keep.

## 12. Owner answers (2026-12-13): data option, platform switch, learner names

The owner approved three things: "yes to all three, approve option 1". `../DECISIONS.md` D14 has the record.

1. **Gate B: Option 1 of `../proposal-d14-dashboard-data.md` is approved.** Optional fields on seven existing read routes and the shared types. No migration, no new dependency, no snapshot tables.
2. **The rebuilt platform home gets its own switch.** `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset.
3. **Learner names leave the school and special education home queues** and appear on the plan reviews queue page.

| Agent | Change |
| --- | --- |
| Devin | Phase B data work can start once the lead records Gate B: `followup-devin-2.md` |
| Codex | The platform home is rebuilt as a new home inside the current platform shell, behind its own flag. It does not depend on the control plane's shell or on `CommandHome`. School and special education home queue rows carry no learner name; the plan reviews queue page does |
| Antigravity | The interaction specification and the input specs treat a learner's name in a home's visible text or accessible names as a failure. The platform home is tested in the current shell |
| Lead | Record Gate B and open Phase B for Devin. Add the platform home's server-only flag, off by default and on in staging first. Keep the plan reviews queue page and the removal of names in the same release |

Choices 2, 3, 5 and 6 of section 8 stand as recommended, as Codex recorded at the sample gate. Devin's proposals for separating sponsor and district administrators and for who is admitted to the sponsor console (`data-inventory.md` sections 7.3 and 7.4) are with the owner and are not built yet.
