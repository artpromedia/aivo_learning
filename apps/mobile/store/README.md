# Store artwork from certified captures

The owner approved the [D19 samples](../../../design/samples/2026-12-store/README.md) for Gate S1. The four HTML files describe frames, never simulated screens. The exporter supplies each screen from Antigravity’s I2 run. It uses the checked-in logo, Cloud Coach poses, Inter and Noto Sans Arabic without network access.

## Input

Use the extracted artifact supplied by the lead from the certified release SHA. Retain its SHA and run ID for I6. Confirm that the captures show the actual app in light mode with reduced motion, a clean status bar, approved fixture data and no children's photos. File checks alone cannot certify a build or identify its content.

| Relative directory | PNG pixels | Story numbers |
| --- | --- | --- |
| `en-US/iphone/` | 1290 × 2796 | 01–07 |
| `en-US/ipad/` | 2732 × 2048 | 01–06 |
| `en-US/android-phone/` | 1080 × 1920 | 01–07 |
| `en-US/android-tablet-7/` | 1920 × 1080 | 01–06 |
| `en-US/android-tablet-10/` | 2560 × 1440 | 01–06 |
| `ar/iphone/` | 1290 × 2796 | 01 only |

File order is `01-lesson.png`, `02-progress.png`, `03-accessibility.png`, `04-iep-goals.png`, `05-care-team.png`, `06-homework.png` and `07-motivation.png`. No eighth screenshot ships. The learner-profile claim remains on hold.

Devin owns [the caption map](store-claims-map.json). For each store, map the exact visible headline and supporting line together, separated by a space or a spaced em dash. Include the Play graphic headline separately. The exporter matches the rendered text and runs [the R4 checks](../../../scripts/ci/verify-store-claims.mjs) on those entries. The full listing needs its own R4 check. Confirm that every caption describes the certified build, even if its record is current.

## Local commands

From `apps/mobile` with the mobile package dependencies and Chromium installed, run the following. Set `PLAYWRIGHT_BROWSERS_PATH` for a shared browser cache. The exporter also checks `/opt/pw-browsers` and the normal Playwright installation.

```sh
node --experimental-strip-types --test src/__tests__/store-panel-parity.test.ts
node --test store/export-store-assets.test.mjs
npm run lint:store-copy
node ../../scripts/ci/verify-store-claims.mjs
npm run export:store -- /path/to/extracted-capture-folder
```

The test uses temporary colour probes and an isolated test registry. It never writes into the real output directory. The export requires all 33 source PNGs, both store mappings and the approved artwork. A missing, damaged, misoriented or wrong-sized image stops the run. Output checks cover dimensions, channels and Play file limits. A partial set is never promoted.

## Collection

The command prints a unique `store/out/set-…/` directory, ignored by git. Collect only that run. The [Apple](appstore/APPSTORE-SPEC.md) and [Play](playstore/PLAYSTORE-SPEC.md) notes give filenames and sources.

- `en-US/` contains 39 screenshots, one Play feature graphic and two icons.
- `review-only/` contains one Arabic iPhone lesson for I5. Keep it out of the US listing.

Antigravity checks every image at thumbnail size, including contrast and the mirrored lesson. The lead records checksums and the capture run ID. The owner approves the final artwork, captions and listing at Gate S2 and handles upload.
