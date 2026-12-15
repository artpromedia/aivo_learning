# Aivo admin dashboards · D14 Phase A

Open [index.html](index.html) from a local copy of the repository with JavaScript enabled. No build, server, login or internet connection is required. The pages use the existing fonts in `../2026-12-clean/assets/` and the Aivo logo from `apps/web/public/assets/`. Every record is fictional. Nothing in this review calls a service or changes a real account.

Start with the district home. Select **6 plan reviews overdue** to open the filtered queue. On the school home, focus the completion sparkline to read individual days. Switch the sponsor chart to **Table** to check that Orchard stays hidden. On the platform home, expand **Other signals** to see what happens when email delivery cannot be read.

## Pages and captures

The eight home captures at 1440 px show only the first 900 px. All other images show the full page. Use **First use** or **العربية** on the index to open alternative home views. **All samples** returns to the index.

| Local page | Phone | Tablet | Small desktop | Desktop | RTL 1440 |
| --- | --- | --- | --- | --- | --- |
| [Review and six decisions](index.html) | [390](shots/index-390.webp) | [834](shots/index-834.webp) | [1112](shots/index-1112.webp) | [1440](shots/index-1440.webp) | — |
| [District home](district.html) | [390](shots/district-390.webp) | [834](shots/district-834.webp) | [1112](shots/district-1112.webp) | [1440](shots/district-1440.webp) | [Arabic](shots/district-1440-ar.webp) |
| [School home](school.html) | [390](shots/school-390.webp) | [834](shots/school-834.webp) | [1112](shots/school-1112.webp) | [1440](shots/school-1440.webp) | [Arabic](shots/school-1440-ar.webp) |
| [Sponsor home](sponsor.html) | [390](shots/sponsor-390.webp) | [834](shots/sponsor-834.webp) | [1112](shots/sponsor-1112.webp) | [1440](shots/sponsor-1440.webp) | [Arabic](shots/sponsor-1440-ar.webp) |
| [Platform home](platform.html) | [390](shots/platform-390.webp) | [834](shots/platform-834.webp) | [1112](shots/platform-1112.webp) | [1440](shots/platform-1440.webp) | [Arabic](shots/platform-1440-ar.webp) |
| [Navigation](shell.html) | [390](shots/shell-390.webp) | [834](shots/shell-834.webp) | [1112](shots/shell-1112.webp) | [1440](shots/shell-1440.webp) | — |
| [Plan reviews](queue.html) | [390](shots/queue-390.webp) | [834](shots/queue-834.webp) | [1112](shots/queue-1112.webp) | [1440](shots/queue-1440.webp) | — |
| [School rollout](pipeline.html) | [390](shots/pipeline-390.webp) | [834](shots/pipeline-834.webp) | [1112](shots/pipeline-1112.webp) | [1440](shots/pipeline-1440.webp) | — |
| [District settings](settings.html) | [390](shots/settings-390.webp) | [834](shots/settings-834.webp) | [1112](shots/settings-1112.webp) | [1440](shots/settings-1440.webp) | — |
| [Card treatments and charts](parts.html) | [390](shots/parts-390.webp) | [834](shots/parts-834.webp) | [1112](shots/parts-1112.webp) | [1440](shots/parts-1440.webp) | — |
| [Data states](states.html) | [390](shots/states-390.webp) | [834](shots/states-834.webp) | [1112](shots/states-1112.webp) | [1440](shots/states-1440.webp) | — |

## Six decisions for the owner

These recommendations await the design gate.

| Choice | Recommendation and evidence |
| --- | --- |
| 1. Partner | Treat partner as sponsor at `/admin/sponsor`. [Sponsor](sponsor.html) puts vouchers, contract dates and cohort impact together. Confirm that foundations and nonprofits are the intended audience. |
| 2. KPI cards | Choose A. The white card keeps the eye on the value and reserves colour for changes that need interpretation. [Compare A and B](parts.html) with the same values, including a rise in risk and a fall in completion. |
| 3. Charts | Extend the existing hand-built SVG charts and converge on one implementation for both apps. [Chart examples](parts.html#charts) show the interactions without adding a library. |
| 4. Platform | Use the newer `CommandHome` behind its own server-side switch. [Platform](platform.html) previews the home for a super admin with the current destination list. The wider `AIVO_PLATFORM_CONTROL_PLANE_V2` affects 27 files, including sign-in and unrelated pages. The home can be reviewed separately from those dependencies. |
| 5. Mobile | Keep administration on responsive web. Try the [drawer](shell.html) and the [390 px queue](shots/queue-390.webp). No native dashboard is proposed. |
| 6. Theme | Keep the approved light theme. Inspect [status and failure treatments](states.html) and the forced-colour checks below. Dark mode remains outside this scope. |

## What an administrator sees

At 1440 px the first screen contains scope, time and period controls, up to three issues, four figures, a main chart and a ring. The 12-column layout gives the chart eight columns and the ring four. Detailed comparisons, work and activity follow. At 390 px the order stays the same, with two figures per row and labelled rows in place of wide tables.

The recordings informed the amount of information on the first screen. Aivo leads with overdue work and other exceptions. Large values have a source and time. The page uses a single violet series and an ink dashed line where a second series is useful. A ring always has a denominator. There are no decorative maps, fabricated targets, template assets or colour-only warnings.

[Navigation](shell.html) offers district, sponsor and platform selectors. Try **Ctrl/⌘ + K**, pin up to three destinations, toggle the rail or open the drawer below 1112 px. A destination outside this review opens a local route description. Pins and edits are for the current preview only.

- District and school names follow `apps/web/src/components/admin/v2/sections.ts` and the section messages.
- Sponsor starts on its own home. Vouchers and cohort impact link to sections on that page. Facilitators keeps its own route.
- The platform list follows the current `PlatformShell` through `PlatformSidebar.tsx`, `platform-admin-nav.ts` and the shell messages. The separate `ControlPlaneShell` is still a gate decision. A real implementation must filter destinations and panels by permission.

[Plan reviews](queue.html) has 24 records, six overdue and 18 due within 30 days. Search, filter and page through them. The read omits the owner, so the cell says **Unavailable**. The district home’s longer caseload table covers 120 days. [School rollout](pipeline.html) uses the operator deployment stages and legal **Move to** actions. The district seat assignment read cannot supply a rollout board. [District settings](settings.html) demonstrates one setting per row, tabs and local changes.

## What the charts answer

The snapshot is 11 December 2026 at 09:12 UTC. The seven complete days run from 4 to 10 December. Where available, 30 days changes the daily chart window. Each snapshot, fixed 30-day measure and 24-hour estimate keeps its own scope.

| Home | Main chart | Ring | Ranked bars | Status mix |
| --- | --- | --- | --- | --- |
| District | How did on-track and mastery percentages change each day? | How many of 10,800 licences are used? | Which five schools have the largest enrolment? | How many of the 12 schools have connected rosters? |
| School | What share of lessons was completed each day? | How many of 600 learners have a class? | Which four classes have the most learners? | How many of the 24 classes are in each health state? |
| Sponsor | How does 30-day attendance compare across reportable cohorts? | How many of 500 funded seats are assigned? | Which reportable cohorts logged the most minutes in 30 days? | What is the status of the latest 200 vouchers? |
| Platform | How many new learners and new users appeared each day? | How many seats are in use across tenants with a positive cap? | Which tenants have the highest estimated AI cost in the past 24 hours? | How are organizations distributed across billing states? |

A sparkline answers how the last seven readings moved. A marked endpoint and the adjacent comparison identify the latest change. Focus the line, use the arrow keys or Home and End, tap a point or hover. Activate a sparkline for its table. Other charts have an in-card **Table** control. Select a ranked row, ring or labelled segment to read a value. The second time series is directly labelled and dashed. Text, counts and table rows identify segments independently of hue.

In Arabic the navigation, card order, text and reading flow mirror. Time runs **left to right** on the date axes and sparklines in both languages. This keeps earlier dates on the left, the latest marker on the right and physical arrow keys aligned with the dates when switching language. Dates and numeric runs are isolated from surrounding RTL text.

## Data boundaries

I checked the four homes against the [data inventory](../../../docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/data-inventory.md) at `3b46f3903c24a95b7619b42d67c753965da4b06a`. The sample numbers illustrate the shapes of those reads. They are neither live measurements nor a new API contract.

- **District.** Active schools replace period-active learners. Enrolment by school replaces per-school learning. Roster connectivity replaces deployment stages. The district overview and IEP summary support distinct time windows for daily trends and due work.
- **School.** Classes and completion use the class and lesson reads. Class placement uses the roster numerator and denominator. The organization’s licence cap does not belong to the school.
- **Sponsor.** The impact read provides cohort totals over a window. Ranked attendance replaces a time trend. Mastery growth is absent. For Orchard, fewer than five learners means no count, value, bar, point, comparison, tooltip or recoverable total. Both chart and table suppress the result. Seat and contract measures have separate denominators. Voucher rows omit codes and recipients. **Issue family vouchers** previews a quantity only.
- **Platform.** The sample uses the super admin’s sign-ups, organization count, service checks and capped seat totals. The AI cost is an estimate. The queue shows items to act on, while the activity list shows events already recorded. No home identifies a learner.

Only the last two complete daily observations for school completion and platform learner sign-ups support the comparisons shown on the homes. Fourteen snapshot cards say **No earlier period**. First use removes all 16 comparisons and sparklines. The parts page demonstrates additional comparison treatments in isolation. An increase in risk and a decrease in completion both use the adverse treatment. Product comparisons require an explicit source, matching periods and direction from the approved view model.

[States](states.html) shows each of loading, empty, partial, stale, failed, no earlier period and suppressed on a figure, chart and table. A known count of zero belongs to a successful empty read. Failures keep retry available. A stale read retains its original date. Suppression must also hold in the service response and any exports.

## Type, surfaces and contrast

Inter and Noto Arabic use regular and bold faces. Body text is 16 px. Source lines and short supporting labels use 14 px. Desktop page titles are 32 px, section headings 20 px and figures 30–40 px with tabular numbers. The desktop gap is 18 px. Default cards have 20 px padding and a 19 px radius. The icon tile is 38 px inside the card. Interactive targets are at least 44 × 44 px. A 3 px focus outline has a 3 px offset.

Ratios below use WCAG relative luminance, rounded to two decimals. The thresholds are 4.5:1 for text and 3:1 for meaningful marks and control edges. Thin decorative dividers (`#E4E0EC`) do not carry state.

| Foreground | White #FFFFFF | Page #F9F8FE | Selected #F1EBFF | Neutral #F1F0F6 |
| --- | ---: | ---: | ---: | ---: |
| Ink #28233F | 14.97 | 14.18 | 12.88 | 13.22 |
| Secondary #5D5671 | 6.92 | 6.55 | 5.95 | 6.11 |
| Violet #6331C8 | 7.49 | 7.09 | 6.44 | 6.61 |
| Focus #1649AD | 8.11 | 7.68 | 6.97 | 7.15 |
| Control edge #817D94 | 3.97 | 3.76 | 3.41 | 3.50 |

| Status ink | On white | On own fill | Ink #28233F on that fill |
| --- | ---: | ---: | ---: |
| Positive #076748 | 6.90 | 6.19 on #E4F7EF | 13.44 |
| Adverse #B42318 | 6.57 | 5.93 on #FFF0ED | 13.50 |
| Warning #92400E | 7.09 | 6.46 on #FFF3DF | 13.65 |

White text measures 14.97:1 on ink and 7.49:1 on violet. White gaps separate the chart segments. The fill under the line carries no independent value.

| Mark | Backgrounds in order | Ratios in order |
| --- | --- | --- |
| Main line, bar or ring #6331C8 | #FFFFFF, #F2EDFF, #E4D9F9, #F1F0F6, #EDE9F5, #F1EBFF | 7.49, 6.54, 5.56, 6.61, 6.27, 6.44 |
| Second line or segment #28233F | #FFFFFF, #F2EDFF | 14.97, 13.07 |
| Other segments #796B96 and #5D5671 | #FFFFFF | 4.82 and 6.92 |

## Repeat the checks

The samples themselves need only a browser. To check them from this folder, use Python with Playwright and Chromium. Pillow is used only for writing captures. Set `CHROMIUM` to a local executable if needed.

```sh
for f in *.js; do node --check "$f" || exit 1; done
python contrast.py
python check.py
python interactions.py
# Optional refresh of the 48 review captures
python check.py --shots
```

The local Chromium run passed 101 layout cases, 24 interaction cases, 41 contrast pairs and seven JavaScript syntax checks. The layout run included 44 English views, 16 Arabic home views, 22 narrow reflow views at 320 and 720 px, 11 forced-colour views and eight first-use views at 1440 × 900. The 720 px viewport approximates the width available at 200% zoom on a 1440 px display. It does not exercise the browser zoom control. The run checked 11,585 rendered text instances and 3,687 control instances. The lowest measured text contrast was 5.93:1.

These images are for approval. Product visual baselines, real devices, assistive technology, additional locales, live data, authorization and the flag transitions require separate verification after the gate.
