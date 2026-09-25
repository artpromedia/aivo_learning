# Accessibility (WCAG 2.2 AA target; keyboard, VoiceOver, TalkBack, large text)

## Structure
- One `h1` per page (learner name — existing layout); section headings `h2`; card titles are `h3`-level text inside `article[aria-label="{Area} placement"]`.
- Facts are `dl/dt/dd` pairs so screen readers announce "Independent performance, 5.5 plus or minus 0.4 on the Math scale". Uncertainty is written out in the accessible name (`aria-label` on the value span): "5.5, uncertainty 0.4".
- Chips carry visible text; never color-only. Coverage chip also exposes `aria-description` with the meaning ("Provisional: 8 items, more evidence can narrow this range").
- `PlacementPrecisionLabel` is text, not an icon.

## Keyboard (web)
- Tab order: banner → header → Discovery tiles (Resume pill) → each card's "See evidence and precision" link → explainer → acknowledgement note → Acknowledge → Request changes.
- `SubjectEvidenceDrawer`: `role="dialog" aria-modal="true"`, labelled by its title, focus moves to the title on open, Esc closes, focus returns to the launching link; background inert.
- Focus ring: `focus-visible:ring-2 ring-primary ring-offset-2` (global `:focus-visible` outline stays).
- No hover-only information; "How Aivo uses this" is always expanded on web.

## Live regions
- Loading: `role="status" aria-live="polite"`.
- Banners (`ProfileRevisionBanner`, offline): `role="status"`; acknowledge outcomes: `role="status"`; failures/seat denied: `role="alert"` (existing).

## Native (VoiceOver / TalkBack)
- Area cards: `accessibilityRole="button"`, `accessibilityState={{ expanded }}`, label "Math, point on calibrated scale, expand for details".
- Chips grouped with their row so the value and its state are read together; `accessibilityLabel` on state line segments.
- Targets ≥ 48dp (`TARGET` token); acknowledge/request-changes full-width 48dp.
- Offline banner announced once via `accessibilityLiveRegion="polite"`; queued acknowledgement shows `SyncPendingBadge` with text.

## Large text / zoom
- Web: layout tested at 200% zoom and 768px; 2×2 grid collapses to 1 column below 640px; Discovery tiles 4→2 columns; `dl` rows wrap value under label (no truncation, no `nowrap` on values).
- Native: styles use font scaling; rows switch to stacked label/value at `fontScale ≥ 1.3`; no fixed heights on text containers.

## Contrast
All body text ≥ 4.5:1 on its surface (ink `#1F1B16`, muted `#756E62` on `#FBF8F2`/white; chip pairs emerald-700/50, amber-700/50, orange-700/50, indigo-700/50, slate-600/100). Headline-scale numerals in the drawer ≥ 3:1.

## Reduced motion / sensory modes
Only motion: loading spinner and shimmer — both stop under `prefers-reduced-motion` and `data-sensory="focus"`. No animated charts.

## Language
- Never "low", "behind", "deficit", "gap" on any surface; learner surface uses "Done / Paused — pick up anytime".
- RTL: all flex rows use logical properties (`start/end`, `ms-*`), verified with `dir="rtl"` on Arabic.

## Tablet & phone (boards 2a–2d)
- Web bottom tab bar: 5 items, 44px targets, `aria-current` on the active item, respects `env(safe-area-inset-bottom)`; content padding prevents the bar covering the acknowledgement buttons.
- Learner tabs strip scrolls horizontally with an edge fade; it is still keyboard-reachable and the active tab is visible on load.
- Native tablet rail is a `tablist`; rows are 48pt, mirror the visible section, and are never the only way to reach content (VoiceOver users can swipe through cards directly).
- Two-column grids collapse to one column below 640px web / when `fontScale ≥ 1.3` on native.
