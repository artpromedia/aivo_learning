# AIVO — App Store & Play Store listing assets

> **Do not upload the HTML mock-ups.** The `*.html` screens and anything
> exported from them are design references only. Store screenshots and the
> Google Play feature graphic must come from real captures composed with the
> kit in [`kit/`](kit/README.md) (`python compose.py --feature`).

Pixel-accurate design sources for the store listings, plus a one-command exporter that
renders them to upload-ready PNGs at each store's required native size.

## Export

```bash
cd apps/mobile
npm run export:store      # → store/out/ (gitignored)
```

The exporter (`scripts/export-store-assets.mjs`) renders the design HTML with headless
Chromium (high-DPI) and downscales each framed panel to its exact spec size with sharp.
Chromium comes from `$PLAYWRIGHT_BROWSERS_PATH` if set (or `/opt/pw-browsers`); otherwise
run `npx playwright install chromium` once.

## What it produces (`store/out/`)

| File | Size | Store slot |
| --- | --- | --- |
| `ios-iphone-6_7-01..08.png` | 1290 × 2796 | App Store — iPhone 6.7" (required) |
| `play-phone-01..08.png` | 1080 × 1920 | Play — phone screenshots (required) |
| `ios-ipad-12_9-01..06.png` | 2732 × 2048 | App Store — iPad 12.9" landscape |
| `play-tablet-10-01..06.png` | 2560 × 1600 | Play — 10" tablet landscape |
| `play-feature.png` | 1024 × 500 | Play — feature graphic (required) |
| `ios-app-icon-1024.png` | 1024 × 1024 | App Store icon (copied from `assets/icon.png`) |
| `play-app-icon-512.png` | 512 × 512 | Play launcher icon (copied from `assets/favicon.png`) |

## Sources

- `appstore/` — `AppStore-Phone.html`, `AppStore-Tablet.html` + `APPSTORE-SPEC.md`
- `playstore/` — `PlayStore-Phone.html`, `PlayStore-Tablet.html` + `PLAYSTORE-SPEC.md`
- Each ships its `assets/` (images) and `_ds/` (design-system tokens) so the HTML renders standalone.

Edit the HTML to change captions/screens, then re-run the exporter. The `#aivo-feature`
id and `.panel` / `.tpanel` classes are the export hooks the script targets.

> Webfonts (Fredoka/Nunito) load from Google Fonts at render time — run with network for
> brand-accurate type; offline runs fall back to system fonts.
