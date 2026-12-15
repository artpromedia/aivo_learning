# D19 · Gate S1 approved, I4 capture handoff

The owner approved sample `436bb6cee3c34e9b69e00d42cd396fc108140752` and choices 1–6 on December 14, 2026 (US Central). This covers the layout, sequence, real fixture captures, US English first, no children's photos or generated art and a coordinated release. It does not clear any public claim or authorize a workflow, submission, shard decision or production change. I4 starts at `eaff9108049406b0211cf039bba0f7b24b3b3e53`.

## Capture request for Antigravity and the lead

Please preserve the following relative PNG names inside the I2 artifact. Each profile is a separate capture, including the two Play tablets. Use the approved light theme, reduced motion, a clean status bar and fictional fixtures on the certified SHA. Keep the capture run ID and SHA with the evidence. Keep raw captures outside git.

| Directory | Exact input pixels | Positions |
| --- | --- | --- |
| `en-US/iphone/` | 1290 × 2796 | 01–07 |
| `en-US/ipad/` | 2732 × 2048 | 01–06 |
| `en-US/android-phone/` | 1080 × 1920 | 01–07 |
| `en-US/android-tablet-7/` | 1920 × 1080 | 01–06 |
| `en-US/android-tablet-10/` | 2560 × 1440 | 01–06 |
| `ar/iphone/` | 1290 × 2796 | 01, mirrored review proof only |

Use `01-lesson.png`, `02-progress.png`, `03-accessibility.png`, `04-iep-goals.png`, `05-care-team.png`, `06-homework.png` and `07-motivation.png` in that order. The 32 US English images and one Arabic lesson are the complete source set. Do not export slot 08. Its claim remains past review. The two Play tablet outputs show full-screen app content, without the sample’s added text, to follow the large-screen guidance. The other visual treatments follow S1.

## Current specifications · read December 14, 2026 (US Central)

- [App Store Connect screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) allow 1–10 JPEG or PNG images per device size, with no alpha or transparency. The overview asks for the medium Dynamic Island class (1179 × 2556 or 1206 × 2622). The device table also describes large Dynamic Island (1260 × 2736, 1290 × 2796 or 1320 × 2868) or the large Face ID fallback (1284 × 2778 or 1242 × 2688). Supply both 1290 × 2796 and 1179 × 2556 from the same iPhone capture, preserving its aspect ratio. The supported 13-inch iPad class accepts landscape 2752 × 2064 or 2732 × 2048. Select the latter. Reversed dimensions are valid for the opposite orientation. Automatic scaling is available for other sizes with consistent UI. The future iPhone Duo rule starts in April 2027 for the indicated SDKs.
- [Apple review guideline 2.3.3](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) calls for in-use screens, allows explanatory overlays and excludes a gallery of just launch, title or login images. [Apple icon guidance](https://developer.apple.com/design/human-interface-guidelines/app-icons/) gives a 1024 × 1024 iOS layout. Retain the existing opaque icon.
- [Google Play preview asset requirements](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) call for at least two screenshots overall, 2–8 phone images, JPEG or 24-bit PNG without alpha, 320–3840 px sides, long side at most 2.3 times the short side and up to 8 MB per phone screenshot. Use 9:16 phones. Aim for at least four 1080 px or larger screenshots for recommendation placements and limit added phone copy to 20% of the image.
- [Google Play large screens and graphics](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) lists 7-inch and 10-inch tablet groups. Use 4–8 images per set at 16:9 landscape or 9:16 portrait, without extra copy. The large-screen range is 1080–7680 px. Both selected sizes also fit the narrower general limit. The required feature graphic is 1024 × 500 JPEG or opaque 24-bit PNG. The separate icon is 512 × 512, 32-bit PNG with alpha, at most 1024 KB. No other device surfaces are targeted.

## Requests and remaining evidence

Devin, after checking the build, please map the exact US English headline and supporting line together in `apps/mobile/store/store-claims-map.json` for each publishing surface, including the Play feature headline. The copy is in [the approved reviewer](../../../design/samples/2026-12-store/review.js). The existing R4 map names the previous captions. Do not clear a record based on design approval. I5 and the bilingual render review need real captures. The Arabic proof stays outside the US upload set.

## I4 implementation and verification

**Frames and exporter complete. Certified output pending.** Capture handoff `2b749f4cba275f729bd95925cea79db0f7b3006f`. Implementation `8455050e7faddf35ec6676a379cefeb5a5615ffa`. I checked every one of the 13 implementation blobs on the remote integration commit against its tested local hash. The six I1 approval choices above supersede the older pre-gate section below.

### What changed

- `apps/mobile/store/appstore/AppStore-Phone.html` contains the seven approved phone stories and one independent Arabic lesson proof.
- `appstore/AppStore-Tablet.html` contains the first six stories with the approved iPad layout.
- `playstore/PlayStore-Phone.html` mirrors the phone content and carries one 1024 × 500 feature graphic.
- `playstore/PlayStore-Tablet.html` retains the tablet story order for two distinct native captures per story.
- `frames.css` uses the original artwork and local fonts, makes the phone image fit proportionally, and hides all overlays on Play tablets.
- `apps/mobile/scripts/export-store-assets.mjs` verifies the folder, decodes every capture, checks exact story order and R4 caption coverage, renders offline and validates final dimensions and alpha before publishing a separate set under `store/out/`.
- `apps/mobile/src/__tests__/store-panel-parity.test.ts` requires identical content across stores, exact new copy and pose order, held slot 08, no drawn screens, one Arabic proof and the new aspect ratios. The former contract pinned outdated copy and the old tablet ratio.
- `apps/mobile/store/export-store-assets.test.mjs` exercises input rejection, output validation, caption checks and complete browser rendering in a disposable directory.
- `apps/mobile/store/README.md` describes the artifact, command, review and collection steps.
- `appstore/APPSTORE-SPEC.md` documents Apple device groups, output names and sources.
- `playstore/PLAYSTORE-SPEC.md` documents the Play sizes, screen treatment and sources.
- `appstore/LISTING.md` updates the screenshots reference only.
- `playstore/LISTING.md` updates the graphics reference only.

### Local checks

The isolated workspace contained the integration files, checked-in D1 assets and the existing dependencies. Node 24.24.0, Playwright Core 1.62.1, Chromium 133 and sharp 0.34.5. Tests ran against files and in-memory calibration images. No service, device, workflow or release access was used.

| Command or check | Baseline at `eaff9108` | I4 result |
| --- | --- | --- |
| `node --experimental-strip-types --test src/__tests__/store-panel-parity.test.ts` | Original 4/4. All 6 revised cases failed against the old files. | 6/6 |
| `node --test store/export-store-assets.test.mjs` | New suite fails to load against the old exporter, which lacks the checked API. | 5/5 including a complete isolated render. |
| PNG truncation regression | A short image with a valid header initially passed Chromium and metadata checks. The new test failed before the fix. | Both damaged scanlines and a missing end marker are rejected. |
| `node --experimental-strip-types --test src/__tests__/lint-store-copy.test.ts` | 6/6 | 6/6 |
| `npm run lint:store-copy` | 84/84 | 84/84, identical output |
| `node --test scripts/ci/__tests__/verify-store-claims.test.mjs` | 3/3 | 3/3 |
| `node scripts/ci/verify-store-claims.mjs --as-of 2026-12-14` | Exit 1, 15 findings | Identical exit and output, 11 overdue reviews and 4 missing surface entries |
| Targeted strict `tsc --noEmit` on the parity test | Pass | Pass |
| Offline browser geometry and local font checks | New layouts absent | 41/41 at target sizes. The largest measured phone tagline on Play covered 17.73%. No overlap, clipping or missing fonts. |

The positive export test used flat calibration colours and an isolated test registry. It checked 39 English screenshots, one feature graphic, two icons and one Arabic proof. The test removed those files. Removing the Arabic frame prevented publication and left no partial set. The real CLI returned exit 1 both without a folder and against a missing input. No submission files were created or committed.

### Next run and remaining gaps

Run `npm run export:store -- /path/to/extracted-capture-folder` from `apps/mobile` after the lead supplies I2 and Devin completes the caption coverage. Each phone headline and line needs a matching record per surface. The first six also apply on iPad. The feature headline needs its own Play entry. The current map refers to the old template copy, so the new exporter should stop even with a complete capture set until this is corrected. Stale listings also block final upload independently.

On success, only `en-US/` in the newly printed set is for US artwork review. The Arabic proof is in `review-only/`. A file for slot 08, a repeated phone screen on a tablet, a stretched capture, any published partial set or Arabic in the US upload set would be a regression. I4 changes no launch, fixture, CI or certification behaviour. No full mobile dependency install or full device or workspace suite ran here. I2, I3, actual caption-to-screen verification, I5 and Gate S2 remain unverified. No pull request, workflow or store submission.

---

# D19 · Historical sample report before Gate S1 approval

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
