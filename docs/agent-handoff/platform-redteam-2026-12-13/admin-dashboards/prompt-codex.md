# Prompt for Codex: rebuild the admin dashboards (D14)

Hand this whole file to Codex.

---

You are Codex, design lead on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. The owner wants the platform admin, district admin and partner (sponsor) admin dashboards rebuilt to a much higher standard of design, and has shared recordings of two admin templates they like. You own the design. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `admin-dashboards/BRIEF.md` in the same folder (the target, the rules for this work, who owns what)
3. `reference/admin-dashboards/README.md` and its eight stills (what the owner liked, and what not to copy)
4. `evidence/admin-dashboards.md` (what is wrong today, AD-1 to AD-18)
5. `reference/clean-direction/README.md` and `DECISIONS.md` D1 and D14 (colours and type already decided)
6. Your earlier samples: `design/samples/2026-12-clean/district.html`, `school.html`, `operator.html`, `operator-detail.html`. They are too thin to build from (AD-18). Keep their restraint, not their content.

If the `admin-dashboards` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## What the owner is asking for

Open one of the stills, then open today's district home. The reference shows the state of the business in the first screen: four figures with their direction, one large chart, one target. Aivo's home shows a briefing, three text cards and closed sections. Close that gap without giving up what Aivo does better: no invented figures, honest failure states, and what needs attention first.

Do not reproduce either template. Design Aivo's own dashboards with the same clarity and density, in Aivo's colours and type.

## Phase A: samples (no product code)

Work in `design/samples/2026-12-admin/`. Static HTML and CSS, no build step, no external requests, same conventions as your CX1-2 samples.

| File | Shows |
| --- | --- |
| `shell.html` | Sidebar expanded, collapsed to a rail, and as a drawer; the top bar with the search field, notifications, help and profile; the "Pinned" group. One version each for district, sponsor and platform, using the real destination names (`apps/web/src/components/admin/v2/sections.ts`, `apps/platform-admin/src/components/shell/PlatformSidebar.tsx`) |
| `district.html`, `school.html`, `sponsor.html`, `platform.html` | The four homes, following the grid and the content table in BRIEF section 3 |
| `queue.html`, `pipeline.html`, `settings.html` | The three patterns, each on a real Aivo use: plan reviews, school rollout, district settings |
| `parts.html` | Every part on its own: KPI card (with a change, with no earlier period, where a rise is bad), sparkline, area trend, ranked bars, donut, stacked bar, ring, status pills, count tiles, table header with Filter and See all, tabs, board card. Variant A (white cards, tinted icon tile) and variant B (tinted cards) side by side |
| `states.html` | One KPI card, one chart card and one table in each state: loading, empty, partial, stale, failed, no earlier period, and suppressed (sponsor) |
| `index.html`, `README.md` | Links to everything; your decisions, the tokens used, measured contrasts, what each chart answers, where you departed from the references and why |
| `shots/` | Each page at 390, 834, 1112 and 1440 px, and each home in Arabic at 1440 px |

### Design rules for the samples

- **First screen.** At 1440 by 900 px each home shows what needs attention, four KPI cards and one chart without scrolling. Prove it with the 1440 shot cropped to 900 px high.
- **KPI card.** Icon tile, one-line label in sentence case, the number in tabular figures, the change as an arrow with a signed value and the period it compares with, a sparkline with the last point marked, and one quiet source line ("Roster sync · as of 09:12"). Design the card with no earlier period as carefully as the one with a change: most cards will look like that on day one.
- **Pick the chart by the question.** Change over time: a line or area. Comparing groups: ranked horizontal bars. Part of a whole with five parts or fewer: a donut or one stacked bar, with the total. Progress to a real total: a ring. No maps, no radar, no 3D, no two scales on one chart, no pie with many slices.
- **Colour.** D1: white cards on the cool white page, ink for primary actions, violet for selection and the main series. Status colours mean status only. A second series differs by dash or pattern and carries a direct label. A rise is not always green: show a figure where a rise is bad.
- **Every chart has a table view** in the same card, and a value readout that works on focus and on tap as well as hover.
- **Sizes.** Body text at least 16 px, targets at least 44 px, nothing smaller than the smallest size in the approved type scale.
- **Sample data** is fictional, marked "Sample data", and plausible: a district with a dozen schools, a sponsor with a few cohorts, one of them too small to show. Include bad news: a fall, a failed source, a queue that is overdue. No "Lorem ipsum".
- **Right to left.** Mirror the shell and the cards. State in the README which way time runs on charts in Arabic and why.
- **Not in the samples:** template assets or copy, a chart library, a new font, a figure Aivo has no source for, a named learner on a home, dark mode.

### Before you hand Phase A over

- [ ] Every page opens from `index.html` with no network request.
- [ ] Each home passes the first-screen rule at 1440 by 900 px.
- [ ] Text contrast 4.5:1 and chart marks 3:1, measured and listed in the README.
- [ ] Every page works at 390 px with no sideways scrolling of the page and no information lost.
- [ ] Keyboard focus is visible on every control and follows reading order.
- [ ] Variant A and variant B exist for the KPI row so the owner can choose.
- [ ] Each of the six open choices in BRIEF section 8 that concerns design has something the owner can look at.

Commit, write the Phase A section of `report-codex-admin-dashboards.md` (sections as in SHARED-BRIEF), push, and stop. Tell the owner the SHA. The owner approves the samples at a gate the lead runs. No product code before that (SHARED-BRIEF rule 10).

## Phase B: build (only after `lead-status.md` says the gate passed)

1. **Shared parts.** Build the approved parts once for both apps: KPI card, chart card, sparkline, area trend, ranked bars, donut, stacked bar, ring, status pill, count tiles, table header, tabs, board. Extend the existing hand-built SVG charts (`apps/web/src/components/admin/charts/AdminCharts.tsx`, `apps/platform-admin/src/components/ui/charts.tsx`) and end with one implementation. If that needs a new workspace package, ask the lead for it under "Requests for the lead": do not create build configuration yourself. Each part gets a unit test and an entry in `apps/web/src/app/design-system/`.
2. **Shell structure and look** for the web consoles and the platform console. Antigravity then owns the shell's behaviour: after this step, change shell files through CSS only.
3. **The homes.** District and school (`apps/web/src/components/admin/v2/home/`), sponsor (replace the presentation in `apps/web/src/components/admin/SponsorDashboard.tsx` with one that reads Devin's view model, with every string in the message files in ten locales), platform (the `CommandHome` path, unless the lead records a different choice).
4. **First use of each pattern:** the plan reviews queue, the school rollout pipeline, district settings.
5. **Removal.** Delete the older homes only when the lead says so.

Wire a change pill or a sparkline only to the fields Devin's view model provides. Until a figure has them, render the "no earlier period" state. Never fill a card with placeholder numbers in product code.

Run the checks under "Verification" in `handoff-codex.md`, add the Phase B section to your report with exact pass and fail counts, push, and stop.

## You are done when

BRIEF section 7 holds for everything in your lane, and the owner can open each home and read the state of their organisation in five seconds.
