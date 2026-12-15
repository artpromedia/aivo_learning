# Cloud Coach · Gate A and D11

Open [the character sheet](character-sheet.html) directly from this folder. Keep the thirteen SVGs beside the page. Everything works offline with system fonts. Use the SVG links to view or edit an individual drawing. Each pose sits on the cool page at left, white at upper right and dark at lower right. At the end of the sheet, the five lesson buttons open static pose previews through native HTML popovers.

Cloud Coach is the same guide in lessons and homework help. A lesson has five fixed help actions. Subject names belong to the lesson. The guide keeps its identity when the subject changes. The owner approved the original twelve SVGs on 13 December 2026 and confirmed that Cloud Coach belongs to Aivo and that Aivo has the right to use it. The approved artwork is in `61013169592a937bf640595835918b2b29e5965c`. Product asset replacement belongs to CX2-4.

## D11 · One object at a time

Open [the CVI sample](character-sheet.html#cvi). Choose Dark, White or Canvas to compare the same figure on one plain background at a time. Then select **Try the one-object view** to open the dark practice example. The official logo sits in the header, outside the activity.

1. The learner sees a single circle. Activating it changes a dot to a ring or back. Cloud Coach is absent from the task and its scan order. Only a labelled help control remains.
2. **Ask Cloud Coach** removes the task object from view and focus. One still figure and a short cue take its place. The same control now reads **Back to the circle**.
3. Returning restores the learner’s choice without submitting or advancing. There is no timer. Closing and reopening the preview keeps the current state until the page reloads.

The keyboard order is Close preview → Circle outline → Ask Cloud Coach. Use Space on the circle. Use Enter on the help control to open help or return. Escape returns focus to the preview trigger. Controls in the full-screen example are at least 72 × 72 CSS px. In a lesson, use the greater of the register floor and the learner’s minimum. Keep the learner’s confirmed access methods available even when the figure steps back. The host determines whether coaching is allowed. The interaction here is unscored practice.

This proposed CVI treatment is for individual review with the learner and their supporting adults. A grade, an academic result or a diagnostic label cannot determine which background, spacing or presentation works best.

## Construction

The full figure uses a transparent 320 × 320 viewBox. In the wave master the cloud extends from x 16 to 304 and y 15 to 209 before the outline. The broad left crown rises above the smaller right lobe. The feet end near y 304. The head spans 90% of the artboard and roughly two thirds of the visible height. Eyes sit at (119, 126) and (183, 126), 64 units apart. The mouth is centred near x 151. The one-sided ear cup sits at (259, 128). Keep that slight leftward offset of the face so the microphone has room.

- The 4.4-unit outer stroke uses round joins and caps. The ear cup edge is 4.2 units, its inner cushion 2.8. The boom is 5.6. The headband has a 16-unit outer stroke and an 8.2-unit teal core. The violet end is 12 units on full poses and 10 on simplified poses. Facial lines range from 3.7 to 5.7. The cloud stays white, with a small flat lavender return along its lower edge. No filters, gradients, external references or motion.
- Keep the figure square. A separate 24 × 24 head icon removes the lower body, cheeks, highlights and small seams. Its outer line is 1.4 units and its mouth 1.1. Compare it at 24, 32 and 48 CSS px on all three pages. A small icon still belongs in a labelled target of at least 64 × 64 px for learners.
- The teen art uses a slightly wider head, smaller eyes, plain body and no cheek colour. Show it at a smaller scale when a task begins or help opens. The low-stimulation form keeps the original silhouette, rests both hands and removes glints and blush. It stays still. All other drawings are also static.
- The CVI drawing uses a 320 × 320 viewBox. It keeps just the cloud head, eyes, smile and headset. The 12-unit contour and 36-unit headset band with a 14-unit core replace the finer detailing. The face has no glints, blush, seams, body, props or shadow.
- Mirror the whole directional figure in right-to-left layouts. The example mirrors the pointing hand and headset as one. Never mirror the lesson, numerals, labels or mathematics. Keep the hand oriented toward its intended target.

## Master files

| SVG | Bytes | Gesture |
| --- | ---: | --- |
| [wave.svg](wave.svg) | 4,001 | Neutral greeting, raised hand |
| [presenting.svg](presenting.svg) | 4,025 | Two open hands introduce a task |
| [pointing.svg](pointing.svg) | 4,151 | Low point toward the work |
| [hint.svg](hint.svg) | 4,137 | Hand at chin and lifted brow |
| [reading.svg](reading.svg) | 5,007 | Open book and speaking mouth |
| [listening.svg](listening.svg) | 4,149 | Hand to the earpiece |
| [break.svg](break.svg) | 3,548 | Seated pause with eyes closed |
| [adult.svg](adult.svg) | 4,468 | Request for an adult, person badge and raised hand |
| [well-done.svg](well-done.svg) | 3,854 | A heart held close, no reward effects |
| [icon.svg](icon.svg) | 1,149 | Compact head and headset |
| [teen.svg](teen.svg) | 2,965 | Simplified, wider proportions |
| [quiet.svg](quiet.svg) | 3,177 | Static resting figure |
| [cvi.svg](cvi.svg) | 903 | Single high-contrast cloud face |

Total SVG size is 45,534 bytes. The largest individual drawing is 5,007 bytes. The limits are 20,000 bytes for a pose and 4,000 for the icon. These are uncompressed file sizes.

## Palette

| Colour | Purpose and mapping |
| --- | --- |
| `#FFFFFF`, `#F9F8FE`, `#14111D` | White surface and cloud, V2 page, requested dark check |
| `#28233F` | V2 ink for eyes, mouth, microphone, page titles and primary adult action |
| `#5D5671` | V2 muted for supporting text |
| `#6331C8` | V2 action violet for the headset joint, book, heart and controls |
| `#7C3AED` | Brand primary reference. The official image retains its original colours |
| `#1649AD` | V2 focus blue for the keyboard ring, separated by a white gap |
| `#736689` | Proposed art outline and sample control boundary, a muted violet chosen for the three pages |
| `#42C8C1`, `#97E9DF`, `#147D80` | Headset teal, cushion and shaded edge. The core matches a sampled point at (528, 271) in the existing PNG |
| `#F8B5BC`, `#E7E3F6`, `#D8D1F2` | Decorative blush and flat cloud and body shading |
| `#E3E0ED` | Decorative card hairline. Forced colours use the system text colour for boundaries |

Art-only colours are local to the sample. No production tokens changed. The contour and face define the character. Blush, glints and shading carry no instructions.

The sheet, lesson card and one-object preview embed the complete 640 × 258 official `apps/web/public/assets/aivo-logo-purple-sm.png` with alt text “Aivo Learning”. The test compares the decoded bytes to the source SHA-256 and checks the displayed proportions.

## Contrast and access

Ratios use relative luminance after sRGB linearization, with 0.05 added to both luminances. The original figures use an opaque outline against the page. It needs no tinted disc or shadow to be visible.

| Foreground | Cool page | White | Dark |
| --- | ---: | ---: | ---: |
| Outline and control edge `#736689` | 4.98:1 | 5.26:1 | 3.54:1 |
| Ink `#28233F` | 14.18:1 | 14.97:1 | Unused as page text |
| Muted `#5D5671` | 6.55:1 | 6.92:1 | Unused |
| Violet links and icons `#6331C8` | 7.09:1 | 7.49:1 | Unused as page text |
| Brand mark `#7C3AED` | 5.40:1 | 5.70:1 | Unused |
| Blue focus `#1649AD` | 7.68:1 | 8.11:1 | Unused |
| White icon-size labels | Unused | Unused | 18.62:1 |

The CVI drawing uses the dark `#14111D` contour on light grounds and the white cloud silhouette on dark. On dark, the outer stroke merges into the ground. The white fill and teal band define the visible edge.

| CVI measurement | Ratio |
| --- | ---: |
| Dark contour on cool page | 17.635:1 |
| Dark contour and face on white, white silhouette on dark | 18.623:1 |
| Teal headset against dark | 9.101:1 |
| Violet joint on white | 7.490:1 |

White labels on ink and violet measure 14.97:1 and 7.49:1. All instructional text clears 4.5:1. The required non-text boundary clears 3:1 on every page. The sheet’s 4 px blue focus ring has a 3 px white gap. On the dark practice surface, a separate white ring marks focus. The lesson uses 18 px body text and controls at least 68 px high. The sheet uses 16 px adult body text and 44 px minimum review targets. There is no hover-only information.

The lesson keyboard and switch sequence is Read it to me → Show me again → Hint → Break → Get my adult. In a preview, Back to lesson or Escape returns focus to the selected action. These examples do not play audio, record a microphone, evaluate work or contact an adult.

## Verification and rights review

The original verifier passed 128 checks with zero failures. The extended verifier on the untouched sample stopped at the missing `cvi.svg` (13 presence checks passed, one failed). On 13 December 2026, Chromium 138.0.7204.0 passed all 208 checks offline with zero failures. These include logo identity, all three CVI backgrounds, one visible object, preservation of the choice and focus after help, reopening from help and forced colours.

Run `python verify.py` in this folder with Playwright installed and Chromium available through `CHROMIUM` or the system executable. The sheet itself has no setup requirement. The offline checks cover asset integrity, clipping, colours, size limits, accessible button labels and targets, pose selection, keyboard return, mirroring, forced-colour boundaries, reduced motion and overflow at 320 × 686, 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 960. Screen-reader speech, physical switch scanning, devices and recognition by learners still need direct review.

The reference was Aivo’s existing 673 × 689, 472,015-byte `apps/web/public/assets/cloud-coach.png`. The owner described that earlier character as machine-made. For this redraw an AI coding assistant inspected the PNG, sampled its headset colour with ImageMagick, and wrote the Bézier coordinates, ellipses, face details and pose layers directly in code. A local Node.js script expanded those hand-specified shapes into standalone SVG files. Chromium screenshots guided visual refinements. No automatic tracing, embedded raster, generated-image service, stock art, template artwork or third-party character was used. No human illustrator drew or retouched this pass. The authoring method was machine-assisted throughout. Owner direction and review are distinct from illustration authorship.

For D11 an AI coding assistant wrote the new vector directly as SVG paths, ellipses and rounded rectangles based on the approved cloud. Chromium screenshots were used to inspect the result. No raster tracing, image generation, third-party art or human retouching was involved. The embedded logo is Aivo’s supplied file and is separate from the vector drawings.

The owner’s confirmation for the original art is recorded above. D10 separately calls for counsel to review the character’s protection before launch, including whether a human illustration pass or trademark filing would help.
