# Activation v2 — accessibility checklist (review-blocking)

Every PR touching `features/activation-v2` checks each line. Source of truth for
the A2 "Accessibility contract" board; helpers live in `accessibility/a11y.ts`.

## Per screen
- [ ] Heading uses `accessibilityRole="header"`; reader order is heading → context → controls
- [ ] Every interactive element has `testID`, `accessibilityRole`, `accessibilityLabel` (and `accessibilityHint`/`accessibilityState` where state exists)
- [ ] Targets ≥ `MIN_TARGET` (44pt/48dp); learner surfaces use `learnerTargetFor(level)` (62–96px)
- [ ] Dynamic Type 200%: no clipped text, no fixed-height text containers, CTA wraps to 2 lines
- [ ] Focus visible (3px ring, 2px offset, accent color); never removed on press
- [ ] Reduced motion honored via `useReducedMotion(prefCalmMotion)` — OS **or** C3 pref
- [ ] Errors announce (`announce()` / `accessibilityLiveRegion`) AND move focus (`focusOn`)
- [ ] No color-only meaning: every state pairs color + icon/text
- [ ] Contrast ≥4.5:1 body, ≥3:1 large text on white / slate-50 / #1A1A2E
- [ ] Read-aloud reachable on every learner surface; nothing autoplays audio
- [ ] Layout uses start/end (RTL-safe); no text baked into images; 40% copy expansion headroom
- [ ] Keyboard: focused field scrolls into view; Continue never hidden behind the keyboard

## Flow-level
- [ ] Adult gate has a non-timing screen-reader path (year-born challenge)
- [ ] Consent checkbox reachable and toggleable with screen reader; disabled CTA announces why
- [ ] Snapshot: one question per screen; progress announced via `accessibilityRole="progressbar"`
- [ ] Learner "Not right now" is a first-class action, same size class as the primary
