# D19 · Store samples for Gate S1

## Revision and scope

I1 started from `8bbb4545d44952dee910db0d740750933dc0a4fb`. The last sample commit on `integration/platform-redteam-2026-12-13` is `436bb6cee3c34e9b69e00d42cd396fc108140752`. [Open the reviewer](../../../design/samples/2026-12-store/index.html) from a local checkout. The [design and claims note](../../../design/samples/2026-12-store/README.md) lists the type, colours, measurements and evidence needed. Only the sample folder and this report changed for D19.

## Work items

**I1 · Design complete, owner approval pending.** Each store has eight phone positions and six tablet positions. The first six stories repeat on tablets. The final phone position has no product claim. One Arabic phone layout mirrors the opening lesson. The Play feature graphic uses the approved presenting pose at 1024 × 500. No product code, generated art, photos or simulated app screens appear in the proposed frames. The archive preserves old mockups for comparison only.

Under `design/samples/2026-12-store/` the files are as follows.

- `index.html` embeds the official mobile logo and provides the comparison, enlarged view and six choices.
- `review.css` defines the frame dimensions, Inter and Noto Sans Arabic, reading direction, accent and responsive controls.
- `review.js` selects the story and original artwork, orders each store set and holds the eighth position.
- `previous.js` contains 29 offline thumbnails of the prior four store documents at review resolution. Local Fredoka and system fallbacks replace external font loading. They are reference material only.
- `README.md` documents the measurements and the caption dependencies for R4.
- `verify.py` checks the public review page locally, including the empty capture areas, official bytes, positions, reading order and held caption.

**I4 · Deferred until S1.** The phone and tablet ratios in I1 refer only to the [prior templates](../../../apps/mobile/store/README.md). No current store submission limits are asserted. After approval, check App Store Connect and Play Console for device classes, permitted dimensions, count limits, alpha and the feature graphic. Record the source URLs and date read here. Replace the template screens with the real I2 captures from the certified SHA. Check dimensions, missing files, flattening and every existing exporter guard. No export command ran. Zero submission files were written. The four templates, exporter and `store/out/` are untouched.

## Baseline and verification

| Check | Before | I1 |
| --- | --- | --- |
| `python3 verify.py` with Chromium | No sample on base. Running the check against the absent entry failed as expected. | 120/120 views passed. Each of 30 positions ran at 1440, 1024, 768 and 390 px. 29/29 previous images decoded. No external requests or script errors. |
| `python3 verify.py <offline-review>` | No offline page on base | Same 120/120 views and 29/29 archive checks passed with the fonts, artwork and styles embedded. Both passes verified the exact 1024 × 500 canvas and six choices. |
| `node scripts/ci/check-official-logo.mjs` | Passed in the local verification workspace | Passed with identical output. All six official originals and four registered copies matched. The shared checker does not automatically inventory this new folder, so I called `checkBrandSample` directly as well. Zero problems. |
| Negative controls | Missing entry rejected | 2/2 caught. Removing the logo marker failed the brand check. Injecting a profile caption failed iPhone slot eight. |
| Registry inspection | 38 records, 10 with store surfaces | Unchanged at `e10f0997a0908ed91ad3a2260a9aa48366abb651`. Three current verified records, zero matching complete draft feature captions. |
| Remote paths and bytes | No store sample directory | All six Git blob IDs matched the tested files. |

Caption colour contrast against the canvas is 14.18:1 for ink and 7.09:1 for violet. This is sample evidence only. The current listing, real screens, smallest published thumbnails, native app, Mobile E2E, device coverage, upload validation and I5 were outside this check. No staging access, pull request or workflow.

### R4 follow-up on `d0965704`

The R4 map arrived after the design work started. Its four caption entries refer to the previous iPhone file. The two listings and old captions still yield 15 errors with `node scripts/ci/verify-store-claims.mjs --as-of 2026-12-14`. The three verifier tests pass with `node --test scripts/ci/__tests__/verify-store-claims.test.mjs`. No change to the mapping or records here. These checks cannot certify the proposed copy.

Devin, please use [the exact copy in the reviewer](../../../design/samples/2026-12-store/review.js) once the owner approves it. The lesson replaces the old tutor-count headline. Accessibility moves from 4 to 3, the care team from 7 to 5. The former profile claim at 3 stays off the proposed art. The new family progress, IEP evidence, homework and motivation captions each need an explicit mapping. Include the tablet and Play variants in both the mapping and the build check.

## Requests for the lead and owner

Record S1 approval and choices 1–6. I recommend real captures with fictional data, US English first with the Arabic layout reserved for localization, the proposed order with the eighth caption held, no children's photos anywhere, only the official assets and both stores updated with the same release. Android shard count and the internal release track remain with the lead and owner.

Devin and product need to clear the exact story and feature wording against both store surfaces and the certified build. Confirm that the records are current on the upload date. Antigravity needs I2 captures after the owner gate, then I5 on the resulting artwork. The lead supplies the certified SHA and capture run.

## Predicted behaviour and unresolved gaps

No change to CI execution, staging, the installed app or Mobile E2E is expected from I1. A product build diff attributable to this commit would indicate a scope error. Any network dependency, unmirrored artwork placement or collapsed placeholder in the local review would indicate a packaging or layout regression.

The `virtual-brain-governance` review was due November 15, 2026. The record still says verified, but the required review is overdue. The other current records cover counts and trial terms only. Keep the draft captions and archived images out of uploads until the appropriate claims and captures have been reviewed. Gate S2 still applies to final artwork and listing copy.
