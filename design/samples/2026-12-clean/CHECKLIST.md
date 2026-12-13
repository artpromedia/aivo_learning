# Wave 1 acceptance checklist

**Current learner review.** Use [Today](d12/index.html), [practice](d12/lesson.html), [Arabic Home](d12/home-ar.html), [Homework help](d12/homework.html) and [the subject gallery](adaptive-explore/Aivo-Adaptive-Explore.html). The [one-guide review](d12/Aivo-One-Guide.pdf) supersedes earlier character and navigation examples. The original 23 screens and the counts below remain historical visual references. Only Cloud Coach guides learners. See the [revised art plan](ART.md).

**528 of 528 local browser cases passed** across 23 sample surfaces and the directory. Every screen was opened at 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 960 CSS px. The directory is a review aid. Each of the 23 samples has ready, empty, loading, error and offline presentations. Those five states account for 460 cases. The directory adds four. The 64 remaining cases cover individual canvas, type, path, stimulation and adult-action variants. These numbers describe a static review.

[All results](verification.json) · [Interaction checks](interactions.json) · [Math checks](math-results.txt) · [Token comparison](../../tokens-reconciliation.md) · [Data sources](SOURCES.md)

## Acceptance evidence

| Check | Result and evidence |
| --- | --- |
| Text and icons | Pass. The lowest measured ratio was 6.107 to 1 across 9,761 text and 5,396 icon observations. The complete list below separates large text. Every measured text pair also clears 4.5 to 1. |
| Perceivable controls and charts | Pass. 3,623 boundary observations. The minimum was 3.756 to 1. Light dividers are decorative. Controls use contrasting borders, fills, icons or labels. Support bars use direct counts, patterns and tables. |
| Focus | The 4 px blue ring has a 3 px white gap and white outer buffer. It measures 8.11 to 1 on white, 7.68 on cool white, 7.15 on the soft fill and 7.80 on cream. Never place it directly against violet or the dark rail. |
| Touch and type | Pass. 4,978 visible target observations. Learner controls measure at least 64 × 64 px and learner text at least 18 px. Adult controls measure at least 44 × 44 px and adult text at least 16 px. |
| Motion and boundaries | Pass. No entrance animation, blur on text or timed reveal. Chromium emulated reduced motion and forced colours on ready views. All 412 inspected card instances retained borders. |
| Labels and status | Visible labels accompany learner actions. Selected marks have a changed shape or marker and a text announcement. Decision states use words. Controls are available without hovering. |
| Keyboard and switch | The learner footer draws the scan sequence, including the math controls. Keyboard checks covered Tab, arrows, Space, Enter, Escape and focus return. A physical switch was not tested. |
| Right to left | Home navigation, expanded steps and keypad positions mirror. The numeric axis and expression field keep mathematical order. English and Arabic placement and editing passed. Native language review is open. |
| Reading adaptations | Home and lesson passed in [low stimulation](home.html?calm=1) and [Atkinson Hyperlegible](home.html?type=readable). The corresponding [quiet lesson](lesson.html?calm=1) and [reading layout](lesson.html?type=readable) preserve all activity controls. No clinical benefit is asserted. |
| Data and claims | The [learner](SOURCES.md) and [adult](ADULTS.md) examples use source fixtures or Studio examples. No live accounts, testimonials or customer marks. The [public copy](MARKETING.md) passed all 10 registry mappings. |
| Interaction checks | 64 of 64 scripts passed across phone, both tablet orientations and desktop. All eleven math cases passed, including separate 320 px runs. Approval and decline are page-local decisions. The pad captures strokes and offers a demonstration of failed recognition. |
| Other formats | Reviewed the one-page [family PDF](progress-report.pdf). The [email](email.html) passed the same browser checks. Three store compositions are 1320 × 2868. They show local UI samples. The PDF and PNGs are static and carry no interactive-state claims. |

## Initial view on a 390 × 844 phone

Measurements give the lower edge of each action in CSS px from the top of the viewport, rounded up. A smaller number leaves more room below.

| View | Measured control | English | Arabic |
| --- | --- | ---: | ---: |
| Home | Start | 464 | 508 |
| Lesson, collapsed | Four placement targets | 448 | 469 |
| Lesson, expanded | Four placement targets | 480 | 506 |
| Math | Review answer | 699 | 712 |
| Teen Home | Start | 496 | — |
| Teen lesson | Four placement targets | 481 | — |

Both proposed layouts have a shorter header than the earlier Studio lesson. The 32 px English difference isolates the path setting within the new composition. The older product was not measured in this comparison.

## Tablet orientations

Both orientations keep the full six-step path visible. The 1112 × 834 layout removes the repeated subject line above the question and reduces vertical gaps. All learner controls retain the 64 px minimum. The table gives the bottom of each target in CSS px from the top of the viewport, rounded up.

| View | Portrait English | Portrait Arabic | Landscape English | Landscape Arabic |
| --- | ---: | ---: | ---: | ---: |
| Home, Start | 502 | 502 | 525 | 524 |
| Lesson, Review | 627 | 633 | 644 | 653 |
| Math, Review answer | 806 | 850 | 689 | 733 |

Before the adjustment, the new test detected one failure in 40 English and Arabic math viewport cases. The Arabic review button extended to 854 px on the 834 px tall landscape screen. After the fix all 40 passed. The regression assertion applies to the actual button bounds.

## Results by page

Each count combines four widths and every tested state or variant. Minimum target is the smaller dimension of a control in CSS px. The marketing page includes its visible lesson frame. That frame is checked separately against learner thresholds.

| Page | Passed | Failed | Min target | Min text | Target observations |
| --- | ---: | ---: | ---: | ---: | ---: |
| [index](index.html) | 4 | 0 | 44 | 16 | 150 |
| [home](home.html) | 36 | 0 | 64 | 18 | 412 |
| [lesson](lesson.html) | 40 | 0 | 64 | 18 | 521 |
| [math](math.html) | 20 | 0 | 64 | 18 | 303 |
| [home-ar](home-ar.html) | 24 | 0 | 64 | 18 | 256 |
| [lesson-ar](lesson-ar.html) | 28 | 0 | 64 | 18 | 338 |
| [math-ar](math-ar.html) | 20 | 0 | 64 | 18 | 291 |
| [teen](teen.html) | 20 | 0 | 64 | 18 | 224 |
| [teen-lesson](teen-lesson.html) | 20 | 0 | 64 | 18 | 237 |
| [aac](aac.html) | 20 | 0 | 64 | 18 | 200 |
| [parent](parent.html) | 28 | 0 | 44 | 16 | 224 |
| [parent-progress](parent-progress.html) | 20 | 0 | 44 | 16 | 132 |
| [teacher](teacher.html) | 20 | 0 | 44 | 16 | 112 |
| [teacher-progress](teacher-progress.html) | 20 | 0 | 44 | 16 | 116 |
| [therapist](therapist.html) | 20 | 0 | 44 | 16 | 108 |
| [therapist-progress](therapist-progress.html) | 20 | 0 | 44 | 16 | 112 |
| [district](district.html) | 20 | 0 | 44 | 16 | 120 |
| [school](school.html) | 20 | 0 | 44 | 16 | 128 |
| [operator](operator.html) | 20 | 0 | 44 | 16 | 112 |
| [operator-detail](operator-detail.html) | 20 | 0 | 44 | 16 | 112 |
| [marketing](marketing.html) | 28 | 0 | 44 | 16 | 398 |
| [families](families.html) | 20 | 0 | 44 | 16 | 148 |
| [pricing](pricing.html) | 20 | 0 | 44 | 16 | 132 |
| [email](email.html) | 20 | 0 | 44 | 16 | 92 |

## Computed pairs

Each ratio uses computed sRGB channels over the solid ancestor background and the relative luminance formula. The last column counts repeated observations. A decorative mark is a graphic. The [design ledger](token-contrast.csv) separately covers 752 token-role cases including 457 proposed and passing pairs, former combinations, decorative lines and pairings to avoid.

| Role | Foreground | Background | Ratio to 1 | Test floor | Observations |
| --- | --- | --- | ---: | ---: | ---: |
| boundary | `#143F35` | `#FFFAF1` | 11.269 | 3.0 | 4 |
| boundary | `#143F35` | `#FFFFFF` | 11.718 | 3.0 | 40 |
| boundary | `#28233F` | `#F9F8FE` | 14.180 | 3.0 | 324 |
| boundary | `#28233F` | `#FFFFFF` | 14.974 | 3.0 | 591 |
| boundary | `#5D5671` | `#FFFFFF` | 6.919 | 3.0 | 172 |
| boundary | `#6331C8` | `#F9F8FE` | 7.092 | 3.0 | 12 |
| boundary | `#6331C8` | `#FFFFFF` | 7.490 | 3.0 | 204 |
| boundary | `#7C3AED` | `#F9F8FE` | 5.396 | 3.0 | 372 |
| boundary | `#7C3AED` | `#FFFFFF` | 5.699 | 3.0 | 112 |
| boundary | `#817D94` | `#F9F8FE` | 3.756 | 3.0 | 1332 |
| boundary | `#817D94` | `#FFFAF1` | 3.815 | 3.0 | 12 |
| boundary | `#817D94` | `#FFFFFF` | 3.966 | 3.0 | 448 |
| icon | `#143F35` | `#F1F0F6` | 10.342 | 4.5 | 24 |
| icon | `#143F35` | `#FFFAF1` | 11.269 | 4.5 | 22 |
| icon | `#143F35` | `#FFFFFF` | 11.718 | 4.5 | 91 |
| icon | `#28233F` | `#F1F0F6` | 13.216 | 4.5 | 214 |
| icon | `#28233F` | `#F9F8FE` | 14.180 | 4.5 | 236 |
| icon | `#28233F` | `#FFFFFF` | 14.974 | 4.5 | 1707 |
| icon | `#5D5671` | `#F1F0F6` | 6.107 | 4.5 | 12 |
| icon | `#5D5671` | `#F9F8FE` | 6.552 | 4.5 | 2055 |
| icon | `#5D5671` | `#FFFAF1` | 6.655 | 4.5 | 87 |
| icon | `#5D5671` | `#FFFFFF` | 6.919 | 4.5 | 472 |
| icon | `#FFFFFF` | `#143F35` | 11.718 | 4.5 | 8 |
| icon | `#FFFFFF` | `#211E30` | 16.241 | 4.5 | 20 |
| icon | `#FFFFFF` | `#28233F` | 14.974 | 4.5 | 239 |
| icon | `#FFFFFF` | `#6331C8` | 7.490 | 4.5 | 209 |
| large | `#143F35` | `#FFFAF1` | 11.269 | 3.0 | 20 |
| large | `#143F35` | `#FFFFFF` | 11.718 | 3.0 | 52 |
| large | `#28233F` | `#F1F0F6` | 13.216 | 3.0 | 40 |
| large | `#28233F` | `#F9F8FE` | 14.180 | 3.0 | 532 |
| large | `#28233F` | `#FFFFFF` | 14.974 | 3.0 | 1116 |
| large | `#5D5671` | `#F9F8FE` | 6.552 | 3.0 | 12 |
| large | `#5D5671` | `#FFFAF1` | 6.655 | 3.0 | 4 |
| large | `#FFFFFF` | `#6331C8` | 7.490 | 3.0 | 180 |
| text | `#143F35` | `#F1F0F6` | 10.342 | 4.5 | 19 |
| text | `#143F35` | `#FFFAF1` | 11.269 | 4.5 | 20 |
| text | `#143F35` | `#FFFFFF` | 11.718 | 4.5 | 120 |
| text | `#28233F` | `#F1F0F6` | 13.216 | 4.5 | 175 |
| text | `#28233F` | `#F9F8FE` | 14.180 | 4.5 | 368 |
| text | `#28233F` | `#FFFFFF` | 14.974 | 4.5 | 2667 |
| text | `#5D5671` | `#F1F0F6` | 6.107 | 4.5 | 12 |
| text | `#5D5671` | `#F9F8FE` | 6.552 | 4.5 | 2151 |
| text | `#5D5671` | `#FFFAF1` | 6.655 | 4.5 | 94 |
| text | `#5D5671` | `#FFFFFF` | 6.919 | 4.5 | 1556 |
| text | `#6331C8` | `#FFFFFF` | 7.490 | 4.5 | 4 |
| text | `#FFFFFF` | `#143F35` | 11.718 | 4.5 | 8 |
| text | `#FFFFFF` | `#211E30` | 16.241 | 4.5 | 28 |
| text | `#FFFFFF` | `#28233F` | 14.974 | 4.5 | 551 |
| text | `#FFFFFF` | `#6331C8` | 7.490 | 4.5 | 32 |

## Reproduction and limits

The samples open from disk without installing anything. Verification used Chromium 141.0.7390.0. For repeat testing, use Python 3.10 or later with Playwright and an installed Chromium executable. Set `CHROMIUM` to that executable if required. Run from this folder with all assets and the included comparison captures in place.

```sh
python3 verify-tokens.py
python3 verify.py
python3 verify-interactions.py --report interactions.json
python3 verify-math.py
```

The browser runner blocks external access, checks file links and visible assets, opens the footer disclosures, inspects visible text and control geometry and saves 107 initial-viewport screenshots. It does not measure individual pixels inside artwork, composited shadows, chart hatches, every transient dialog or every combination of preferences. Keyboard tests and visual review supplement the computed checks. The public performance lab is a separate loopback test. See [marketing notes](MARKETING.md).

Physical touch and switch devices, screen readers, native app behavior, email clients, native-speaker review, real account authorization, clinical validation and production performance remain outside this review. No test result here certifies live accessibility or a release.

## D12 review · 13 December 2026

[Phone, tablet and desktop review](d12/Aivo-D12-Review.pdf) · [Subjects](d12/subjects.html) · [Homework help](d12/homework.html) · [Handwriting](d12/handwriting.html) · [Letters](d12/letters.pdf) · [Counting](d12/numbers.pdf)

Start at [Today](d12/index.html). Choose **Start** to try the number line or select **Subjects**, **Math**, then **Fractions and decimals**. **Today** returns to Home. Use **Review this sample** below Home for the state examples. My work shows an empty state. The math example demonstrates a reversible selection and local confirmation. The five help actions are fixed. The conversational example is confined to Homework help. The [separate gallery](adaptive-explore/README.md) previews individual activity types with the same guide. It retains its existing task-specific controls.

### Home, practice and illustration review

- **110 layouts passed** across 320 × 680, 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 900 in offline Chromium. The two Home directions and English practice have ready, loading, empty, error, offline and quiet views. English also has rounded and reading-font variants. The test checks the official image digest and proportions, visible actions at least 64 px, focus order, accessible labels, controls and absence of gradients. No external requests or page errors occurred. The lesson activity and review button fit the first phone screen with the six-stage path collapsed.
- **Home keyboard and switch order** follows Today → Subjects → Homework help → My work → Display → Start → Calm corner → Get my adult → Talk board. Arabic mirrors the layout. The number-line illustration and official mark retain their original direction. Arabic links lead to the English interaction samples.
- **Lesson order** follows Today → Talk board → Calm corner → Path on phones → four points in mathematical order → Review my choice → Read it to me → Show me again → Hint → Break → Get my adult. Escape closes a dialog. The review panel also lists this sequence. Switch order is a proposal for hardware testing.
- **Data and limits.** The Today fixture uses the existing primary title, ready state and lesson target. The stored math routing key remains internal. Fixed local practice copy and an embedded audio prompt illustrate the interaction. No generation, answer evaluation, notifications or learner storage occur. The sample shows the middle primary register, with no change to individual target requirements or younger learner floors. The [matrix crosswalk](activity-sheets/README.md#where-the-other-samples-fit) treats Home as navigation and lesson framing as separate from the activity. Here the four points represent a choice.
- Run `python d12/check-guide.py` with Playwright and Chromium. Set `CAPTURES` to an output directory to save the first screens. The visual summary uses the four standard widths.

### Subjects, Homework help and handwriting


| Check | Result |
| --- | --- |
| Offline Chromium 138 at 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 900 | 12 of 12 surface and viewport combinations passed. 116 layouts checked, 1,869 visible controls measured, eight print renders, zero page errors or external requests. Each of the 12 combinations includes ready, empty, loading, error and offline. |
| Brand and type | Each learner header embeds the complete official purple small PNG with the translated English label. The test verifies pixels by file digest, proportions, visibility and hit testing. Inter regular and bold are local, with the licence embedded. Learner text starts at 18 px and reviewer and adult text at 16 px. |
| Input | Minimum 64 px on Subjects and Homework help, 72 px for the early handwriting example, 44 px for adults. All three include a 96 px personal minimum stress case. The checkbox label is the full target. The visible controls have labels, a blue focus outline and a system-colour boundary in forced colours. |
| Tablet Home reference | The three samples use a solid page (`#F9F8FE`), white cards, ink (`#28233F`), neutral selected tabs (`#F1F0F6`) and solid violet primary actions (`#6331C8`). The browser check compares the rendered fills and shadows with Home, rejects gradients and checks keyboard order through all four destinations in both tablet orientations. Quiet mode retains borders and removes the shadows. |
| Colour | On white, page and neutral selected tabs respectively, contrast ratios for ink are 14.97, 14.18 and 13.22. Muted text measures 6.92, 6.55 and 6.11. Violet measures 7.49, 7.09 and 6.61. White on ink is 14.97 and white on violet is 7.49. The control edge measures 3.97, 3.76 and 3.50. Focus measures 8.11, 7.68 and 7.15. The mark on white is 5.70. Ratios are to one. |
| Motion and status | No entrance animations. A quieter coach can replace the regular poses. Confirmation uses words or a selection mark with the pressed state. Controls remain visible without hover. |
| Subjects, item 13 | 10 defaults and six optional subjects. All 100 included topics and 326 skill entries exercised at each width. IDs, subject, subdomain, label and summary match the catalogue. Draft and flagged entries stay out. The resulting Math list has 17 visible areas. Calculus and AP statistics have no eligible entries under this filter. |
| Homework help, item 15 | Photo example, typed input and teacher assignment lead to a subject check. Exercise both known examples, manual subject selection, changes of source, answer requests, hints, rereading and safe text rendering. No live OCR, camera, service, assignment or conversation persistence. |
| Handwriting, item 16 | Three strokes, lower start, undo, clear and restore, button rehearsal, pressure example, mirrored grip, independent adult observations per sheet and grip. The geometric checks apply only to the sample H. No pen sensor, recognition or submission. Both practice pages print on one US Letter sheet each with the controls removed. |
| Matrix | [CX1-4 crosswalk](activity-sheets/README.md#where-the-other-samples-fit) explains why the subject browser, intake, conversation, grip and paper observation are outside the generated carrier matrix. See each sample’s reviewer notes for content sources. |

**Keyboard and suggested switch order.** Start with Menu on narrow screens, then the four destinations when expanded, then Calm corner. Return from the dialog with Escape or Go back. Within the active view, use the following order. Tab and Shift+Tab move between controls. Enter or Space activates a button. Switch order is a design proposal pending hardware trials.

- Subjects → subject card → topic → skill disclosure. Back returns focus to the previous choice. The separate adult disclosure follows the learner area.
- Homework help → source → question or assignment → review → subject → guided prompt → hint, reread or message. Changing the source resets guidance while preserving each draft.
- Writing → mode → model controls → check, undo and clear → button rehearsal → stroke choices. Grip → hand switch → adult observation. On paper → print → sheet selector → adult observation. Physical pen paths and button rehearsal carry different meaning.

Run `python d12/verify.py --export /tmp/aivo-d12` here with Playwright, Chromium and PyMuPDF installed. The script accepts `CHROMIUM_PATH` for a local binary. It exports PNGs and both worksheets outside tracked evidence. The review combines 32 full-page captures into 16 pages, with both tablet orientations.

The samples do not establish production authorization, localization, device access, CVI fit or availability of a generated response. The existing ten-locale carrier checks and RTL evidence are separate. The owner reviews these samples before implementation.
