# Aivo redesign — visual reference harness

Test artifacts for the pixel-perfect implementation of
`design_handoff_aivo_redesign/` (W1–W5). Nothing in this directory ships in a
production application.

## Pieces

- `fetch-vendor.mjs` — one-time freeze of the CDN assets the prototypes load
  (React/ReactDOM/Babel from unpkg, Google Fonts CSS + woff2) into `vendor/`
  with `url-map.json`. Re-run only if the handoff bundle changes its deps.
- `capture-references.mjs` — opens each `.dc.html` prototype in Chromium with
  **all network interception-served from `vendor/`** (a CDN can never change
  reference pixels), drives the left design-review rail by clicking its
  labeled buttons, waits for `document.fonts.ready`, freezes
  animations/transitions/carets, and screenshots **only the device frame**
  (`main div[style*="transform-origin"]`) into `references/<ws>/<name>.png`.
- `shots.<ws>.json` — per-workstream shot lists: rail click sequences → shot
  names. Add states here as phases implement them.
- `references/` — committed prototype reference screenshots (the design side
  of the comparison).

## Running

```sh
cd e2e   # npm install once
E2E_CHROMIUM_PATH=/path/to/chromium \
  node visual-references/aivo-redesign/capture-references.mjs            # all lists
  node visual-references/aivo-redesign/capture-references.mjs shots.w1.json
```

## Implementation-side captures

Production goldens live with the other UI goldens in
`e2e/tests/ui/aivo-redesign-*-visual.ui.spec.ts`, gated on `E2E_VISUAL=1`
exactly like `admin-visual-matrix.ui.spec.ts` (linux-chromium goldens; first
run with `--update-snapshots`). Deterministic content comes from the seeded
demo tenant (`e2e/utils/session.ts`), reduced motion, disabled animations,
and masking only inherently dynamic regions (`[data-visual-mask]`, e.g. the
time-of-day greeting).

Comparison thresholds (from the implementation prompt): desktop/tablet web
`maxDiffPixelRatio <= 0.003`, phone `<= 0.005`, key layout anchors within
2 CSS px; a tolerance is not permission to ignore a visible defect —
intentional token-driven differences are recorded in
`docs/design-implementation/aivo-redesign-implementation-report.md`.
