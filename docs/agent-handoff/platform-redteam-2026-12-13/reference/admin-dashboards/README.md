# Admin dashboards: what the owner liked

On 2026-12-13 the owner said the platform admin, district admin and partner admin dashboards can be better designed, and shared three screen recordings of ideas they like. The eight stills here come from two of them. The third recording is the "Avero" template already recorded in `../clean-direction/`.

They are a reference for structure and density, not material to copy.

## Not to copy

- Both products are third-party admin templates ("TailAdmin" and "MaterialM"). Neither is licensed for Aivo (DECISIONS D1: reference only). No template code, assets, icons, illustrations, copy or exact layouts enter the repository.
- Their chart library. Both templates draw charts with a third-party library. Aivo's admin charts are hand-built SVG with a table alternative, and a new runtime dependency needs the owner's approval (SHARED-BRIEF rule 9).
- Their numbers. Every figure in the recordings is invented, and almost every delta is green. Aivo shows a figure only when a source returned it.
- Their filler: payment cards, product thumbnails, the greeting illustration, "Lorem ipsum" settings copy.

## What the owner is responding to (observed in the stills)

1. **A shell that gets out of the way.** A left sidebar of grouped items, each an icon and a label, with collapsible groups. It collapses to an icon rail. The current item is one tinted pill.
2. **A working top bar.** Collapse control, "Search or type command… ⌘K", notifications with a count, profile menu.
3. **The state of things in the first screen.** Four KPI cards, one large chart and one target gauge are visible before any scrolling.
4. **KPI cards that show direction.** Icon tile, short label, one large number, a small pill with the change against the previous period, and often a sparkline, mini bars or a ring inside the card.
5. **Charts given room.** A bar chart by month, an area trend with a hover readout, a radial gauge with one sentence under it, donuts with the total in the middle.
6. **Ranked lists beside charts.** "Customers Demographic" pairs a map with ranked rows, each a label, a count and a thin bar with a percentage.
7. **Recent items as a real table.** Thumbnail or avatar, name, category, value, status pill, with "Filter" and "See all" in the card header.
8. **Queues that start with counts.** The tickets page opens with four count tiles (total, pending, open, closed), then a search field, then the table with assignee and status.
9. **Work in stages.** A board with columns, cards carrying a priority pill, people and counts.
10. **Settings in tabs.** Account, Notification, Bills, Security: each a short list of labelled rows with one control per row.
11. **Soft cards on a pale page.** White cards, large radii, hairline borders or faint shadows, generous padding. MaterialM also tints whole KPI cards in pastel pink, violet, green and blue.

## Translated into Aivo

| In the reference | In Aivo |
| --- | --- |
| Sidebar groups with icons, collapsing to a rail | The six district sections and the platform console groups that exist today, each item with an icon and a label; a rail on wide screens, a drawer on phones. Nothing is hidden behind an icon without a name: the rail shows a label on focus and on hover, and every icon has an accessible name |
| "Search or type command… ⌘K" | The jump palettes both consoles already have (`AdminJumpPalette`, `CommandPalette`), given a visible field in the top bar |
| KPI card with a delta pill | The existing KPI cards. The pill appears only when the source returned a real earlier period. Otherwise the card says there is no earlier period to compare. It never shows 0% or an arrow by default |
| Sparkline inside a card | A real daily or weekly series for that figure, or no sparkline |
| Area trend with hover readout | The trend panel, with the same readout on keyboard focus and on tap, and a table alternative |
| Radial gauge "75.55% of target" | Only where Aivo has a real total and a real target: licences in use out of licences bought, plan reviews done on time out of plan reviews due, sponsored seats assigned out of seats bought |
| Map of customers | Not used. A ranked list by school, site or tenant carries the same information and can be read by everyone |
| Recent orders table | Work queue and recent audited activity, with a status pill that has text and an icon |
| Tickets count tiles | Count tiles that filter the queue under them: plan reviews, safety reports, support requests, leads |
| Kanban board | Only where the records have real stages: school rollout, the leads pipeline, the content pipeline. Every move also works from a "Move to" menu, never by drag alone |
| Settings tabs | District and school settings, sponsor settings and the operator's own account |
| Pastel-tinted KPI cards | D1 is monochrome with violet. The default is white cards with one small tinted icon tile. A tinted variant is sampled so the owner can choose |
| Green and red delta pills | Status colours with an arrow and a signed number. Whether up is good depends on the figure: more open safety reports is not green |
| Dark mode toggle | Not in this work |

## Guardrails (where the reference must not be followed)

- **Honest states stay.** A failed read shows "Unavailable" with a retry, never zero. Partial data is labelled partial. Each figure keeps its source and its "as of" time, moved into one quiet line or a details control so it stops crowding the card.
- **What needs attention stays first.** The references open with good news. Aivo's homes keep a short "Needs attention" strip above the KPI row.
- **No hover-only information.** The reference charts show values on hover. Aivo shows them on focus and tap as well, and every chart has a table.
- **Not colour alone.** Status pills carry text and an icon. Series are told apart by label or pattern as well as colour. Chart marks pass 3:1 against the card; text passes 4.5:1.
- **Adult sizes.** Body text at least 16 px, targets at least 44 px. The references use 12 to 14 px text in tables and cards.
- **No learner on the home screen.** District, school and platform homes show counts. A named learner appears only on the pages that already show one, under the same permissions.
- **Sponsor privacy.** The sponsor impact figures are suppressed below a minimum group size. A chart, a delta or a total must never let a reader work out a suppressed number.
- **Every screen in ten locales and right to left**, at 390, 834, 1112 and 1440 px wide, and at 200% zoom.

## Stills

- `01-tailadmin-dashboard.jpg`: sidebar, top bar with command search, two KPI cards with delta pills, monthly bars, target gauge, area trend
- `02-tailadmin-map-and-table.jpg`: icon rail, ranked list beside a map, recent orders table with status pills, Filter and See all
- `03-materialm-crm.jpg`: balance card with a line chart and a stat list, tinted KPI cards with mini charts, gauge card, transactions list
- `04-materialm-analytics.jpg`: weekly line chart, four mini cards (progress, sparkline, dot bars, donut), products table, schedule timeline
- `05-materialm-tickets.jpg`: count tiles, search, tickets table with assignee and status
- `06-materialm-kanban.jpg`: board with four columns and priority pills
- `07-materialm-settings.jpg`: settings tabs, rows with one action each
- `08-materialm-chart-widgets.jpg`: sparkline cards, bar and ring cards, breakdown charts
