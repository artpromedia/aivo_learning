# AIVO — Apple App Store assets

## Files
- `AppStore-Phone.html` — app icon variants + 8 iPhone 6.7" screenshots + (reference) feature art
- `AppStore-Tablet.html` — 6 iPad 12.9" landscape screenshots
- `assets/`, `_ds/` — images + design-system bundle so the HTML opens standalone

## How to produce the upload PNGs
Open each HTML, and screenshot each framed panel at its native export size (below). Each panel is
designed to the store's aspect ratio.

## Required dimensions
**App icon:** 1024 × 1024 PNG (no alpha, no rounded corners).

**iPhone 6.7" (required):** 1290 × 2796 (portrait). 1–10 screenshots. The 8 panels in
`AppStore-Phone.html` map 1:1.

**iPhone 6.5" (fallback):** 1242 × 2688.

**iPad 12.9" (required if iPad supported):** 2048 × 2732. Landscape accepted —
`AppStore-Tablet.html` provides 6.

## Content notes
- Screenshot order leads with the strongest value prop (adaptive tutor), then proof (progress),
  then differentiator (Virtual Brain), then accessibility, motivation, calm, care-team, IEP.
- Captions are baked into each panel. Keep text ≥ store legibility minimums when exported.
- App Privacy: declare COPPA/child-data handling; no third-party ad tracking.
