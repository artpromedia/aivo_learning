# Responsive & tablet — implementation notes (boards 2a–2d + native tablet)

## Web (`apps/web`) — breakpoints already in the shell
`ResponsiveNavigation` shows the desktop sidebar ≥ `lg` and the top bar + bottom tab bar below it. The Learning Profile components only need these Tailwind rules (all already in the slice files unless noted):

| Element | `<640` (phone, 2b) | `640–1023` (tablet, 2a) | `≥1024` (desktop, 1a) |
|---|---|---|---|
| Header facts `dl` | `grid-cols-1` — label/value on one row (`flex justify-between`) | `sm:grid-cols-3` | 3 columns |
| `DiscoveryBundleProgress` tiles | `grid-cols-2` | `sm:grid-cols-4` | 4 columns |
| `SubjectPlacementOverview` grid | `grid-cols-1` | `sm:grid-cols-2` | 2 columns |
| Card `dl` rows | `flex-wrap` — value drops under label when tight (no `nowrap` on values) | same | same |
| Learner tabs (`LearnerTabs`) | horizontal scroll, edge fade (`mask-image`), 44px targets | same | same |
| "Open learning" CTA | `w-full` | inline | inline |
| `SubjectEvidenceDrawer` | full-height sheet `w-full` | `max-w-[520px]` right panel | same |
| Bottom tab bar | 64px + `env(safe-area-inset-bottom)`; content gets `pb-16` | same | hidden |

Add to `SubjectPlacementCard`: header row is `flex flex-wrap items-center gap-x-2 gap-y-1.5` with the coverage chip `ml-auto` (so long ELA labels wrap under the title instead of squeezing it). Header-facts `Fact` gets `flex flex-wrap justify-between items-baseline` for the single-column phone layout.

## Teacher summary at tablet (2d)
`RoleScopedPlacementSummary` teacher branch: render the `<table>` only `md:` and up; below `md` render one tile per area (`grid gap-2.5 sm:grid-cols-2`) with a 2-column `grid-cols-[110px_1fr]` label/value list (Class target · Start practice at · Supports in class) and the evidence line in the tile header. Same DTO, same locked rows.

## Native tablet (2c) — `apps/mobile`
`LearningProfile.tsx` becomes layout-aware via `useWindowDimensions()`:
- `width >= 768` → `LearningProfileTabletLayout` (see `LearningProfileTabletLayout.tsx`): 300pt section rail (learner header, six section rows with coverage chips, governance footer) + scrolling content pane with the cards in a two-column grid (`flexDirection: "row", flexWrap: "wrap"`, each card `width: "48%"`). Tapping a rail row scrolls the pane to that section (`scrollTo`, not `scrollIntoView`); the active row mirrors the visible section.
- `width < 768` → existing single-column stack (1e/1f).
- Split view / Stage Manager: rail collapses to icons under 700pt; nothing in the rail is mandatory to reach content (accessibility: rail is a `tablist`, cards keep their own headings).
- Same `revisionId`, same outbox, same offline banner; the rail's governance footer reads the same fields as the web header chip.

## Verify
- `apps/web/tailwind.config.ts` `screens` (assumed Tailwind defaults `sm 640 / md 768 / lg 1024`).
- Bottom nav height + safe-area handling in `ResponsiveNavigation` (`pb-16` on the parent `main` may already exist).
- Expo tablet support flag (`app.json` → `ios.supportsTablet`) is true.
