# Store artwork · Gate S1

Open [index.html](index.html) locally. Keep the adjacent [fonts](../2026-12-clean/assets/) and [illustrations](../2026-12-clean/cloud-coach/) in place. Choose a format, then use the arrows to compare positions. At phone widths the proposed frame appears first. **New only** enlarges it. **Review choices** contains the six design decisions. No network connection or export is needed.

## Frame measurements

All measurements below use one percent of the panel width (1 cqw). The reference ratios, 1290/2796 and 1080/1920 for phones, 2732/2048 and 2560/1600 for tablets, come from the old layouts. They are provisional. The Play feature canvas is 1024 × 500. In the enlarged view it reaches that size at a window width of 1600 px. No store-size screenshot files are produced here.

- Canvas `#F9F8FE`, capture area `#FFFFFF`, ink `#28233F`, one title phrase `#6331C8`. The review-only dashed outline uses ink at 42%. Ink on canvas measures 14.18:1, accent on canvas 7.09:1. The official [mobile logo](../../../apps/mobile/assets/aivo-logo-purple.png) is embedded unchanged. The seven original Cloud Coach SVGs retain their own colours. Neither brand asset is recoloured or mirrored.
- Inter 700 for titles and capture labels, Inter 400 for other text. Headings use 1.04 line height and −0.055 em tracking. Supporting lines use 1.32 and −0.018 em. Labels use 1.4 with normal tracking. Arabic uses Noto Sans Arabic 700 and 400, normal tracking, heading 9.5/1.48, body 5.25/1.75. The logo, pose and text start swap sides in Arabic.

| Artboard | Brand and spacing | Type and capture space |
| --- | --- | --- |
| Phones | Logo width 32, top and start 8. Pose width 31, top 3, end 5. Copy top 34, sides 8, line gap 4. | Heading 10.4, support 5.25. Center the well from top 82 (Arabic 85) to bottom 6 at the panel ratio. Radius 6, inset dashed stroke 0.35, labels 5 and 4.6, gap 2. Held label 7/1.5. |
| Tablets | Logo width 17 at 4 from top and start. Pose width 20 at start 4 and bottom 2 (Android 16 and bottom 1). Copy starts at 4, ends 62 from the far edge, top 17 (Android 14), line gap 2. | Heading 4.5, support 2.6. Center the landscape well vertically, inset 40 and 4, at the panel ratio. Radius 3, inset dashed stroke 0.2, labels 2.5 and 2.2, gap 1. |
| Play feature | Logo width 21 at 8 from top and start. Pose width 39, top 4.9, end 3. | Heading 7.5 at top 23, start 8, end 43. No app screen. |

The review controls remain outside the artwork. They add `#1649AD` keyboard focus (3 px at 3 px offset), ink at 16% for borders, 48% for the backdrop, 45% disabled opacity and 84% note opacity. The reviewer uses 12, 14, 16, 18, 22 and 20–28 px text, 44 px minimum controls, 1 px rules, 12/16/24 px radii and 0, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32 and 36 px spacing with 4% outside margins. `previous.js` contains 29 low-resolution review thumbnails from the four previous HTML files in [the store folder](../../../apps/mobile/store/). These retain the old order, drawn screens and legacy copy as a visual reference. Remote fonts were blocked. The comparison used local Fredoka and installed fallbacks. Never use those thumbnails as captures.

## Caption review for Devin and product

[Registry](../../../packages/public-claims-registry/src/records.json) version `2026-12-14.3`, checked December 14. **All sample wording is draft.** The only current verified records listing the stores are `tutor-count`, `subject-count` and `pricing-trial`. None covers the full feature wording here. The same checks apply to the supporting line and tablet version. Verify each feature against the certified build and use approved wording before release.

| Position and draft headline | Capture required | Record dependency or gap |
| --- | --- | --- |
| 1 · Learn with Cloud Coach | Lesson offering a hint | `tutor-count` and `subject-count` cover counts only. Approve the single-guide and hint wording separately, including the feature headline and the Arabic layout. |
| 2 · See what your child practiced | Family progress across lessons | Needs a family progress record. `efficacy-metrics` is withdrawn. |
| 3 · Choose a calmer setup | Read aloud, reduced motion and support settings | Needs coverage for those three controls. `wcag-target` has no store surface. `accessibility-at-support` is withdrawn. |
| 4 · Follow each IEP goal | Goal and work sample | Needs a goals and evidence record. `ferpa-practices` covers privacy only. |
| 5 · Meet your care team | Family, teachers and therapists on the team | Needs a team membership record. `rbac` covers access boundaries only. |
| 6 · Homework help step by step | A homework hint | Needs a homework help record. `tutor-count` does not verify hints. This is the sole AI tutor reference. |
| 7 · Celebrate small steps | Stars, badges and a gentle streak | Needs a rewards record. Check all three features. |
| 8 · Reserved | No capture or publishable copy | `virtual-brain-governance` was verified August 15 and due for review November 15, 2026. Leave it out pending a current review. |

Phone stories 1–6 repeat on tablets. The Arabic lesson is a layout proof only. Later captures must use fictional data and the normal app screens. Run `python3 verify.py` with Python Playwright and Chromium to check the sample offline. Set `CHROMIUM` to an installed browser executable if needed.
