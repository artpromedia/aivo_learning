# App Store artwork

Checked December 14, 2026 (US Central). See the [capture and export instructions](../README.md).

| Output in the US English set | Pixels | Count |
| --- | --- | --- |
| `ios-iphone-6_7-01.png` through `-07.png` | 1290 × 2796 | 7 |
| `ios-iphone-medium-01.png` through `-07.png` | 1179 × 2556 | 7 |
| `ios-ipad-13-01.png` through `-06.png` | 2732 × 2048 | 6 |
| `ios-app-icon-1024.png` | 1024 × 1024 | 1 |

[Apple’s screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) allow 1–10 JPEG or PNG screenshots per device size. Alpha and transparency are prohibited. The exporter produces opaque RGB PNGs.

Apple’s overview names a medium Dynamic Island display. The detailed table also calls for large Face ID screenshots if the large Dynamic Island class is absent. Supply both Dynamic Island classes. The large class accepts portrait 1260 × 2736, 1290 × 2796 and 1320 × 2868. Medium accepts 1179 × 2556 and 1206 × 2622. The large Face ID alternatives are 1284 × 2778 or 1242 × 2688. The medium frame uses the same capture scaled proportionately. Check the UI is consistent across phone sizes before using that variant.

This app supports iPad. Its 13-inch screenshots can use 2752 × 2064 or 2732 × 2048 in landscape. Reverse dimensions for the other orientation. The store can scale for smaller displays with the same interface. Recheck the future iPhone Duo requirement for submissions using iOS 27.1 SDK or later from April 2027.

[Review guideline 2.3.3](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) permits explanatory overlays on actual app use. The [icon layout](https://developer.apple.com/design/human-interface-guidelines/app-icons/) is square at 1024 px. The exporter validates and preserves the repository icon.
