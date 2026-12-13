# Aivo design review · Wave 1

## Cloud Coach · Gate A · 13 December 2026

**Owner approved CX1-2 item 14 on 13 December 2026.** The approval covers the nine Cloud Coach poses, the icon, the teen and low-stimulation treatments, and the mirrored example reviewed at `0831ddc61963e9a163dce06c22a70ed5e563d981`. The owner confirmed that Cloud Coach belongs to Aivo and that Aivo has the right to use the character.

[Character sheet](../../../design/samples/2026-12-clean/cloud-coach/character-sheet.html) · [Vector masters, construction and colour checks](../../../design/samples/2026-12-clean/cloud-coach/README.md)

The platform integration branch started this item at `227c7ba1133390dbdb846df7785f78c00ad569fd`. The last design commit is `61013169592a937bf640595835918b2b29e5965c`. The original report followed in `0831ddc61963e9a163dce06c22a70ed5e563d981`. This follow-up records the owner’s decision. This update preserves the earlier Wave 1 report below.

The integration snapshot had Wave 1 open but its copy of CX1-2 ended at item 12. The owner assigned item 14 directly. I checked D1 and D10, CX1-2 item 14 and CX1-3 against the lead handoff at `8fd0e9033e89ab9bc8fc8d7c50304995f1af8b0e`. Its clean direction and shared rules match the integration copies. No lead decisions or status files changed. I used the GitHub repository interface for the branch read and fast-forward because this workspace had no local Git checkout. All 88 workflow definitions were checked against the source snapshot. None has a push trigger for this integration branch.

### Files and evidence

The drawing set lives under `design/samples/2026-12-clean/cloud-coach/`. Each SVG is a self-contained vector master with no embedded raster, text, animation, external fonts or network access.

| Drawing | Bytes | Purpose |
| --- | ---: | --- |
| wave.svg | 4,001 | Neutral greeting |
| presenting.svg | 4,025 | Introduce the task |
| pointing.svg | 4,151 | Show a step, mirrored for RTL on the sheet |
| hint.svg | 4,137 | Thinking pose |
| reading.svg | 5,007 | Read aloud |
| listening.svg | 4,149 | Listen |
| break.svg | 3,548 | Calm pause |
| adult.svg | 4,468 | Get a trusted adult |
| well-done.svg | 3,854 | Quiet acknowledgement |
| icon.svg | 1,149 | Head-only icon at 24, 32 and 48 px |
| teen.svg | 2,965 | Compact, less rounded treatment |
| quiet.svg | 3,177 | Low-stimulation form |

- `character-sheet.html` shows every pose and variant on all three surfaces, a directional mirror and a fractions lesson. Five labelled 68 px or larger controls open local examples. There is no lesson chat, audio playback, learner data or adult notification.
- `README.md` lists the construction, colour mappings, provenance, exact artwork sizes, test setup and deferred rights review.
- `verify.py` checks the offline page and assets. `shots/` contains the following six captures.

| Viewport | Complete sheet | Lesson detail |
| --- | --- | --- |
| 390 × 844 | [Phone](../../../design/samples/2026-12-clean/cloud-coach/shots/sheet-390.png) | [Help controls](../../../design/samples/2026-12-clean/cloud-coach/shots/lesson-390.png) |
| 834 × 1112 | [Tablet](../../../design/samples/2026-12-clean/cloud-coach/shots/sheet-834.png) | [Help controls](../../../design/samples/2026-12-clean/cloud-coach/shots/lesson-834.png) |
| 1440 × 960 | [Desktop](../../../design/samples/2026-12-clean/cloud-coach/shots/sheet-1440.png) | [Help controls](../../../design/samples/2026-12-clean/cloud-coach/shots/lesson-1440.png) |

The 4.4-unit outer contour uses `#736689`. Its non-text contrast is **4.98:1** on `#F9F8FE`, **5.26:1** on `#FFFFFF` and **3.54:1** on `#14111D`. The smallest asset uses its own 1.4-unit contour on a 24 × 24 grid. All twelve SVGs total 44,631 bytes. The original 472,015-byte PNG remains at blob `a03f6ae12e7923c0073d26fd01418b698ec5c736`.

### Verification and requests for the lead

I ran `python verify.py` with Chromium 138.0.7204.0 using the same checks in an empty copy of the absent baseline directory and then in the sample folder. The baseline exited 1 with 0 passed and 13 missing files. The final run exited 0 with 128 passed and 0 failed. Checks include safe static SVGs, framing, file caps, three-surface contrast, responsive layouts, the five keyboard previews and focus return at all three sizes, mirrored poses, offline requests, forced colours and motion. The existing platform suite and product builds were outside this isolated art task.

An AI coding assistant directly specified the curves and pose shapes after inspecting the existing Aivo raster and sampling its teal with ImageMagick. A local Node.js script reused those paths to write independent SVGs. Chromium and Playwright rendered and tested the result. No raster tracing, image generator, external art or human illustration pass was used. Retain that provenance for counsel’s D10 review.

**Request for the lead.** Record the owner’s Cloud Coach approval and rights confirmation in the D10 decision log. The design is approved for CX2-4 when the lead opens that work. D10 separately calls for counsel to review protection of the character before launch. Physical switch, screen-reader and learner recognition tests remain open. No CI, staging, mobile or live learner behavior should change. A new product import or automatic workflow run would contradict that scope.

---

**The owner approved the design recommendations and tablet samples on December 12, 2026, Chicago time.** [Browse the screens](../../../design/samples/2026-12-clean/index.html) or see [acceptance evidence](../../../design/samples/2026-12-clean/CHECKLIST.md). Only the Wave 1 sample files, token reconciliation and this report are included. The lead owns the shared decision and wave records.

## 1. Baseline and delivery

The implementation references were read from selected source files at Aivo main `8771b9f1a2de0dd5bbf902fa3867b87250166149`. The design instructions came from the handoff at `8410bdf97c90d8513e6570d6c770b6e294cd930d`. The approved Studio v15 archive was checked against its checksum list. The attachment and reference recording were used to understand the brief and visual restraint.

The integration starting point is `679df32bd2d6e3b35b87dfe7cadf20152fe3d5ab` on `integration/platform-redteam-2026-12-13`. The shared status opened Wave 1 without cancellations. I verified all 33 sampled code and data files against the integration tree, along with the Studio subtree and the design brief. The design inputs match. The lead’s updates to D0, D5 and D9 do not change this work. The integration tree had no samples, reconciliation or prior report in these locations.

The delivery used the Git data interface and a local sample workspace. The shell lacked a signed-in Git checkout. Baseline checks used the verified absence of these paths and the corresponding empty local location. The full monorepo and product suites were outside this sample run.

| Item | Integration commit |
| --- | --- |
| CX1-1 | `ed0ac893c34676be0fae79adc6d348ac91de38ea` |
| CX1-2 | `e7414f9a83cf659694abef4cd96d359b7fbcf4c0` |
| CX1-3, last implementation commit | `640ae55831eee8896826508642ae80fbb88cfa9c` |

This report follows the last implementation commit. Its own SHA is given in the delivery message.

## 2. What changed

| Item | Status | Work and evidence | Still open |
| --- | --- | --- | --- |
| CX1-1 | Closed | [Token reconciliation](../../../design/tokens-reconciliation.md) maps 2,028 source entries to 531 destinations. All 457 proposed pairs passed. | Product generation and migration require Wave 2. |
| CX1-2 | Closed | 23 responsive samples, one comparison directory, one family PDF, three store images and supporting notes. Each sample has four additional states. The [walkthroughs](../../../design/samples/2026-12-clean/interactions.json) and [math cases](../../../design/samples/2026-12-clean/math-results.txt) exercise the local behaviors. | Device, language and assistive technology validation. No production authorization, services or persistence. |
| CX1-3 | Closed | [Checklist](../../../design/samples/2026-12-clean/CHECKLIST.md), measured pairs, structured evidence and reproducible scripts. 528 browser cases passed, 0 failed. | Real-device and assistive technology validation. |
| Gate A | Owner approved | The owner accepted the recommendations, requested tablet views and approved them after review. | The lead needs to update the shared records and open Wave 2. |

### Owner decisions

| Choice | Owner-approved treatment | What the comparison shows |
| --- | --- | --- |
| D1 palette | Cool white, white cards and violet-tinted ink | Forest ink on cream remains available with the same violet Start. |
| D1 learner type | Inter by default | Fredoka and Nunito remain available for younger readers. The reading and low-stimulation controls work independently. |
| D1 adult action | Ink | Compare View progress in ink and violet. Reserve the second violet location for the most important task or selected item. |
| D1 template | Use the original Aivo treatment | No template assets, layouts, testimonials or logos were imported. |
| D6 lesson | Show the current step and collapse the phone path | Both revised variants fit. The collapsed one gains 32 px for English and 37 px for Arabic. All six steps remain available. |

The phone lesson defaults to the current step with an expandable path. The approved tablets show all six steps. The tablet math desk presents writing, number line and keypad together, with an unobstructed review button in English and Arabic. Learner Start uses `#6331C8`, the mark uses `#7C3AED`, adult actions use `#28233F` and focus uses `#1649AD`. Inter is the default. The rounded type option and independent reading settings remain available.

### Responsive samples and screenshots

Each row links to its HTML file and four initial viewport captures. Open a sample to see additional content below the fold.

| File | What to inspect | Phone | Tablet portrait | Tablet landscape | Desktop |
| --- | --- | --- | --- | --- | --- |
| [index.html](../../../design/samples/2026-12-clean/index.html) | Side-by-side choices and sample directory | [390 × 844](../../../design/samples/2026-12-clean/shots/index-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/index-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/index-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/index-1440.png) |
| [home.html](../../../design/samples/2026-12-clean/home.html) | Learner Home and display controls | [390 × 844](../../../design/samples/2026-12-clean/shots/home-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/home-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/home-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/home-1440.png) |
| [lesson.html](../../../design/samples/2026-12-clean/lesson.html) | Six-step path, placement and review | [390 × 844](../../../design/samples/2026-12-clean/shots/lesson-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/lesson-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/lesson-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/lesson-1440.png) |
| [math.html](../../../design/samples/2026-12-clean/math.html) | Keypad, number line, pad and typed recovery | [390 × 844](../../../design/samples/2026-12-clean/shots/math-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/math-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/math-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/math-1440.png) |
| [home-ar.html](../../../design/samples/2026-12-clean/home-ar.html) | Arabic Home with mirrored navigation | [390 × 844](../../../design/samples/2026-12-clean/shots/home-ar-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/home-ar-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/home-ar-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/home-ar-1440.png) |
| [lesson-ar.html](../../../design/samples/2026-12-clean/lesson-ar.html) | Arabic lesson and mirrored steps | [390 × 844](../../../design/samples/2026-12-clean/shots/lesson-ar-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/lesson-ar-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/lesson-ar-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/lesson-ar-1440.png) |
| [math-ar.html](../../../design/samples/2026-12-clean/math-ar.html) | Arabic keypad with mathematical order preserved | [390 × 844](../../../design/samples/2026-12-clean/shots/math-ar-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/math-ar-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/math-ar-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/math-ar-1440.png) |
| [teen.html](../../../design/samples/2026-12-clean/teen.html) | Teen Home with sound and city scenes | [390 × 844](../../../design/samples/2026-12-clean/shots/teen-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/teen-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/teen-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/teen-1440.png) |
| [teen-lesson.html](../../../design/samples/2026-12-clean/teen-lesson.html) | Teen lesson with a distinct marker treatment | [390 × 844](../../../design/samples/2026-12-clean/shots/teen-lesson-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/teen-lesson-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/teen-lesson-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/teen-lesson-1440.png) |
| [aac.html](../../../design/samples/2026-12-clean/aac.html) | One-choice Home with temporary interface symbols | [390 × 844](../../../design/samples/2026-12-clean/shots/aac-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/aac-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/aac-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/aac-1440.png) |
| [parent.html](../../../design/samples/2026-12-clean/parent.html) | Parent Home and proposal review | [390 × 844](../../../design/samples/2026-12-clean/shots/parent-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/parent-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/parent-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/parent-1440.png) |
| [parent-progress.html](../../../design/samples/2026-12-clean/parent-progress.html) | Family support patterns and later checks | [390 × 844](../../../design/samples/2026-12-clean/shots/parent-progress-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/parent-progress-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/parent-progress-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/parent-progress-1440.png) |
| [teacher.html](../../../design/samples/2026-12-clean/teacher.html) | Teacher Home and class coverage | [390 × 844](../../../design/samples/2026-12-clean/shots/teacher-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/teacher-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/teacher-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/teacher-1440.png) |
| [teacher-progress.html](../../../design/samples/2026-12-clean/teacher-progress.html) | Individual work and syllabus proposal | [390 × 844](../../../design/samples/2026-12-clean/shots/teacher-progress-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/teacher-progress-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/teacher-progress-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/teacher-progress-1440.png) |
| [therapist.html](../../../design/samples/2026-12-clean/therapist.html) | Therapist Home and scheduled visit | [390 × 844](../../../design/samples/2026-12-clean/shots/therapist-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/therapist-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/therapist-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/therapist-1440.png) |
| [therapist-progress.html](../../../design/samples/2026-12-clean/therapist-progress.html) | Communication evidence and shared work | [390 × 844](../../../design/samples/2026-12-clean/shots/therapist-progress-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/therapist-progress-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/therapist-progress-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/therapist-progress-1440.png) |
| [district.html](../../../design/samples/2026-12-clean/district.html) | District coverage, roster and date window | [390 × 844](../../../design/samples/2026-12-clean/shots/district-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/district-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/district-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/district-1440.png) |
| [school.html](../../../design/samples/2026-12-clean/school.html) | School roster, sort options and filters | [390 × 844](../../../design/samples/2026-12-clean/shots/school-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/school-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/school-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/school-1440.png) |
| [operator.html](../../../design/samples/2026-12-clean/operator.html) | Customer Care dashboard and queue | [390 × 844](../../../design/samples/2026-12-clean/shots/operator-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/operator-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/operator-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/operator-1440.png) |
| [operator-detail.html](../../../design/samples/2026-12-clean/operator-detail.html) | Scoped case detail and withheld fields | [390 × 844](../../../design/samples/2026-12-clean/shots/operator-detail-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/operator-detail-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/operator-detail-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/operator-detail-1440.png) |
| [marketing.html](../../../design/samples/2026-12-clean/marketing.html) | Public Home with a working lesson | [390 × 844](../../../design/samples/2026-12-clean/shots/marketing-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/marketing-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/marketing-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/marketing-1440.png) |
| [families.html](../../../design/samples/2026-12-clean/families.html) | Family information and disclosures | [390 × 844](../../../design/samples/2026-12-clean/shots/families-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/families-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/families-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/families-1440.png) |
| [pricing.html](../../../design/samples/2026-12-clean/pricing.html) | Registry rates, eligibility and trial terms | [390 × 844](../../../design/samples/2026-12-clean/shots/pricing-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/pricing-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/pricing-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/pricing-1440.png) |
| [email.html](../../../design/samples/2026-12-clean/email.html) | Privacy-conscious family notification | [390 × 844](../../../design/samples/2026-12-clean/shots/email-390.png) | [834 × 1112](../../../design/samples/2026-12-clean/shots/email-834.png) | [1112 × 834](../../../design/samples/2026-12-clean/shots/email-1112.png) | [1440 × 960](../../../design/samples/2026-12-clean/shots/email-1440.png) |

### Variant captures

- **Home** · [calm=1](../../../design/samples/2026-12-clean/shots/home-calm-390.png) · [palette=warm](../../../design/samples/2026-12-clean/shots/home-warm-390.png) · [type=readable](../../../design/samples/2026-12-clean/shots/home-readable-390.png) · [type=round](../../../design/samples/2026-12-clean/shots/home-round-390.png)
- **Lesson** · [calm=1](../../../design/samples/2026-12-clean/shots/lesson-calm-390.png) · [palette=warm](../../../design/samples/2026-12-clean/shots/lesson-warm-390.png) · [path=full](../../../design/samples/2026-12-clean/shots/lesson-full-390.png) · [type=readable](../../../design/samples/2026-12-clean/shots/lesson-readable-390.png) · [type=round](../../../design/samples/2026-12-clean/shots/lesson-round-390.png)
- **Parent** · [action=violet](../../../design/samples/2026-12-clean/shots/parent-violet-390.png) · [palette=warm](../../../design/samples/2026-12-clean/shots/parent-warm-390.png)

### Supporting files

The sample folder is `design/samples/2026-12-clean/`. The token proposal sits in `design/`. The following entries describe the remaining files.

| File | Purpose |
| --- | --- |
| [base.css](../../../design/samples/2026-12-clean/base.css) | Fonts, Aivo mark, roles, focus, modes and accessible control sizes. |
| [review.js](../../../design/samples/2026-12-clean/review.js) | Local review switches, alternate panels and support dialogs. |
| [catalog.css](../../../design/samples/2026-12-clean/catalog.css) | Responsive comparison and directory layout. |
| [catalog.js](../../../design/samples/2026-12-clean/catalog.js) | Five pairs of linked phone comparisons. |
| [learner.css](../../../design/samples/2026-12-clean/learner.css) | Home, compact path, teen scenes and picture-first layout. |
| [learner.js](../../../design/samples/2026-12-clean/learner.js) | Today presentation, scene switching, support and placement review. |
| [math.css](../../../design/samples/2026-12-clean/math.css) | Responsive keypad, pad and number-line geometry. |
| [math.js](../../../design/samples/2026-12-clean/math.js) | Local answer editing, fraction template, strokes and failure recovery. |
| [adults.css](../../../design/samples/2026-12-clean/adults.css) | Role-specific layouts, patterned evidence bars and operator theme. |
| [adults.js](../../../design/samples/2026-12-clean/adults.js) | Preview decisions, filters, roster states and settings. |
| [marketing.css](../../../design/samples/2026-12-clean/marketing.css) | Public navigation, lesson frame, pricing cards and disclosures. |
| [ADULTS.md](../../../design/samples/2026-12-clean/ADULTS.md) | Source fixtures, transformations and permission limits. |
| [ART.md](../../../design/samples/2026-12-clean/ART.md) | Minimum six-piece pilot, remaining 474 entries, tutor art, font, symbol, icon and chart rules. |
| [SOURCES.md](../../../design/samples/2026-12-clean/SOURCES.md) | Today projection, activity, controls and store captures. |
| [MARKETING.md](../../../design/samples/2026-12-clean/MARKETING.md) | Claim mappings and mobile performance methodology. |
| [progress-report.pdf](../../../design/samples/2026-12-clean/progress-report.pdf) | One printable family progress page with sample data. |
| [store/home.png](../../../design/samples/2026-12-clean/store/home.png) | Learner Home store concept. |
| [store/lesson.png](../../../design/samples/2026-12-clean/store/lesson.png) | Number-line store concept. |
| [store/math.png](../../../design/samples/2026-12-clean/store/math.png) | Typed response store concept. |
| [token-map.csv](../../../design/samples/2026-12-clean/token-map.csv) | One source-to-destination entry per original role. |
| [token-contrast.csv](../../../design/samples/2026-12-clean/token-contrast.csv) | Proposed and reference role ratios, including low-contrast legacy combinations. |
| [verify-tokens.py](../../../design/samples/2026-12-clean/verify-tokens.py) | Recalculate ratios and check inventory against source digests. |
| [verify.py](../../../design/samples/2026-12-clean/verify.py) | Offline capture, size, contrast, direction, state and forced-colour checks. |
| [verify-interactions.py](../../../design/samples/2026-12-clean/verify-interactions.py) | Keyboard, navigation, decisions, administration and lesson interactions. |
| [verify-math.py](../../../design/samples/2026-12-clean/verify-math.py) | Input and handwriting recovery walkthroughs. |
| [CHECKLIST.md](../../../design/samples/2026-12-clean/CHECKLIST.md) | Acceptance table and complete measured pair list. |
| [verification.json](../../../design/samples/2026-12-clean/verification.json) | Per-viewport structured measurements and 49 observed role pairs. |
| [interactions.json](../../../design/samples/2026-12-clean/interactions.json) | Interaction results across four widths. |
| [math-results.txt](../../../design/samples/2026-12-clean/math-results.txt) | Math results across five widths and teen return. |
| [performance.json](../../../design/samples/2026-12-clean/performance.json) | Five local cold-load observations for each public page. |
| [assets/ATKINSON-HYPERLEGIBLE-OFL.txt](../../../design/samples/2026-12-clean/assets/ATKINSON-HYPERLEGIBLE-OFL.txt) | Redistribution notice. |
| [assets/Fredoka-OFL.txt](../../../design/samples/2026-12-clean/assets/Fredoka-OFL.txt) | Redistribution notice. |
| [assets/Inter-OFL.txt](../../../design/samples/2026-12-clean/assets/Inter-OFL.txt) | Redistribution notice. |
| [assets/Lucide-license.txt](../../../design/samples/2026-12-clean/assets/Lucide-license.txt) | Redistribution notice. |
| [assets/Noto-LICENSE.txt](../../../design/samples/2026-12-clean/assets/Noto-LICENSE.txt) | Redistribution notice. |
| [assets/Nunito-OFL.txt](../../../design/samples/2026-12-clean/assets/Nunito-OFL.txt) | Redistribution notice. |
| [assets/arabic-bold.woff2](../../../design/samples/2026-12-clean/assets/arabic-bold.woff2) | Local font face. |
| [assets/arabic.woff2](../../../design/samples/2026-12-clean/assets/arabic.woff2) | Local font face. |
| [assets/atkinson-hyperlegible-400.woff2](../../../design/samples/2026-12-clean/assets/atkinson-hyperlegible-400.woff2) | Local font face. |
| [assets/atkinson-hyperlegible-700.woff2](../../../design/samples/2026-12-clean/assets/atkinson-hyperlegible-700.woff2) | Local font face. |
| [assets/bot0.webp](../../../design/samples/2026-12-clean/assets/bot0.webp) | Studio review portrait rendered in grayscale. |
| [assets/emblem.png](../../../design/samples/2026-12-clean/assets/emblem.png) | Aivo emblem source for the offline mark. |
| [assets/fredoka.woff2](../../../design/samples/2026-12-clean/assets/fredoka.woff2) | Local font face. |
| [assets/inter-bold.woff2](../../../design/samples/2026-12-clean/assets/inter-bold.woff2) | Local font face. |
| [assets/inter.woff2](../../../design/samples/2026-12-clean/assets/inter.woff2) | Local font face. |
| [assets/nunito.woff2](../../../design/samples/2026-12-clean/assets/nunito.woff2) | Local font face. |

## 3. Commands and evidence

All commands assume the sample directory unless otherwise stated. Tests use local files. The only HTTP measurement used a loopback server with the sample directory as its root.

| Check | Before samples | Final local result |
| --- | --- | --- |
| `python3 verify-tokens.py --samples <baseline-folder>` then `python3 verify-tokens.py` | Exit 1. One prerequisite group failed, with map, ledger and stylesheet absent. | 4 groups passed, 0 failed. With `--repo <source-root> --studio <studio-root>`, 5 passed, 0 failed including source inventory. |
| `python3 verify.py --root <baseline-folder> --no-shots` then `python3 verify.py` | Exit 1. All 24 pages absent, 0 cases executable. | 528 passed, 0 failed, 0 missing. 107 captures at the requested dimensions. |
| `python3 verify-interactions.py --report interactions.json` | No pages to exercise. | 64 passed, 0 failed. |
| `python3 verify-math.py` | No keypad or lesson files to exercise. | 11 passed, 0 failed. Ten English and Arabic width cases plus teen return. |
| Registry script in MARKETING.md | No public samples available. | 10 mappings passed, 0 failed on 3 pages. The separate public walkthrough passed at 390, 834 and 1440 px. The interaction suite also covered 1112 px. |
| Local performance method in MARKETING.md | No equivalent baseline lab runs. | 15 observations. All 3 pages met the proposed budgets. Top-frame p75 LCP was 908 ms for Home, 644 ms for Families and 632 ms for Pricing. |

The additional tablet test on the pre-fix samples ran with `python3 verify.py --pages math math-ar --no-shots`. It returned 39 passed and 1 failed. The landscape Arabic Review button ended 20 px below the viewport. All 40 checks passed in the final set. The same control now ends at 733 px, leaving 101 px. No learner target was reduced below 64 px.

I checked the 88 workflow files at the integration base against their Git blob IDs and parsed each trigger. The 21 push workflows cover only main, release branches or version tags. No create or delete trigger is present. The samples do not change workflows.

The original local smoke check caught an inaccessible file-based CSS mask. The final stylesheet embeds the mark. The finished comparison links resolve to real files. No product gate was bypassed. Product build, unit, CI and native suites were outside this isolated sample run.

## 4. Requests for the lead

- Please record the owner’s December 12 approval of D1 and D6 in `DECISIONS.md` and `lead-status.md`. Keep the sample preview private. Open Wave 2 for the design lane when integration is ready.
- Pass the approved phone and tablet geometry to the native lane, including Arabic landscape entry. Gate B remains separate.
- Keep D3 open pending symbol rights and review. Reconfirm the five dated registry entries in MARKETING.md and the current billing catalogue before any public rollout.

## 5. Predicted behaviour

CX1-1, CX1-2 and CX1-3 affect only design documentation and samples. No CI, staging, native journey or production behaviour should change. A later private preview should load its fonts and lesson without contacting a vendor. A missing asset, a misplaced file link or a failed size check calls for comparing that preview with the captures and rerunning the sample checks. A mobile fixture failure is independent of these files.

## 6. Gaps and limits

The public lesson matches this signed-in design sample. Production parity still depends on future approved implementation. Native screen readers, real switch scanning, physical input hardware, email clients and native-language copy review remain unverified. The drawing pad has no recognition service. The symbol examples are temporary interface glyphs. Art estimates need pilot validation. No scoring, authorization or data-export path was implemented. No messages, activity, account changes or simulated approval decisions were submitted to a service.
