# Illustration, type and charts

## What to commission first

The **Count to five** pilot needs six catalogue entries for one world and one age group, plus the existing Cloud Coach if a learner wants the guide visible. The [lesson sample](d12/lesson.html) uses fractions so the same screen can demonstrate both touch and [typed entry](math.html). The count below comes from the separate Studio pilot.

I traced the eight scenes in `Prototype/gate3b/lessons.json` under `nova-0` and resolved each distinct binding against `Prototype/gate1/assets.json` for Trains and the early register. The lesson stores the binding. The renderer selects the physical ID.

| Physical ID | Scene | Drawing and behavior |
| --- | --- | --- |
| `world.trains.backdrop.early` | 1 | Station roof and track at the edges. Leave the activity area blank. Hide this layer in calm mode. |
| `world.trains.zone.early` | 5 | Reuse one empty, rimmed tray for both destinations. Render each label separately. |
| `kit.ten-frame.counter.early` | 1, 3 | Use a solid outlined disc for each dot. Keep gaps clear when counting. |
| `kit.number-line.line.early` | 1, 3, 4, 7 | Draw evenly spaced ticks. Use live labels from zero to five in the placement scenes. |
| `kit.number-line.marker.early` | 1, 3, 4, 7, 8 | Anchor the pointer to the selected tick. Reuse the learner's saved position for the look back. |
| `kit.steps.card.early` | 2, 5, 6 | Render one movable card with live numerals or dot sets. Provide a select-then-place option. |

Use the same geometry, quantities and hit areas for every art treatment. Keep words, ticks, dividers and selection marks in separate layers. Name each instructional object and announce its current position and state without disclosing a solution. Remove optional scenery if it fails. Withhold an activity if an essential object cannot be rendered or described. Production also needs approval for the four template versions in Studio `Integration/Implementation.md`, section for the internal math pilot.

## Remaining work and estimate

The catalogue has 79 logical bindings. Nine world roles resolve across ten worlds, and 70 subject roles span 19 kits. Each has early, middle and teen treatments. That gives **480 briefs, 160 per age group**. A single scalable drawing may serve multiple sizes. Each treatment still needs a visual and accessibility review.

| Work | Full scope | Pilot | After pilot | Estimated drawing time after pilot |
| --- | ---: | ---: | ---: | ---: |
| World scenes, figures and objects | 270 | 2 | 268 | 536–1,072 hours at 2–4 hours each |
| Kit diagrams and manipulatives | 210 | 4 | 206 | 206–412 hours at 1–2 hours each |
| Total | 480 | 6 | **474** | **742–1,484 hours** |

These planning estimates assume shared vector masters. Allow 8–16 drawing hours for the six pilot pieces. Adding 20% for accessibility checks, curriculum review and revisions puts the remaining work at roughly **890–1,780 hours**. Re-estimate from the pilot before commissioning the next kit. No credit is assumed for existing review art until the exact ID, age fit and usage rights are verified.

**One guide across subjects.** The approved [Cloud Coach sheet](cloud-coach/character-sheet.html) replaces the proposed collection of 70 tutor poses. No new subject character is needed. Use the same master for reading, listening, presenting, pointing to work, hinting, taking a break, getting an adult, a quiet acknowledgement and a neutral wave. The teen, quiet, CVI and small icon variants are available. A simple activity may omit the figure. Keep the instructions visible either way. The pose set sits outside the 480 treatments. Its reuse does not change the 474 remaining briefs.

**Where the art appears.** [Today](d12/index.html) pairs a skill with a neutral diagram, such as the divided circle and number line. There is no tutor portrait or named persona. [Practice](d12/lesson.html) uses the Cloud Coach beside the learner’s work. [Homework help](d12/homework.html) uses the same character for the one conversational helper. See the [subject gallery](adaptive-explore/Aivo-Adaptive-Design.pdf) for the 16 subject areas. The two teen scenes, AAC vocabulary, translations, interface icons and store artwork remain separate estimates.

## Visual direction

- **Early and middle.** Give each object a clear silhouette, one recognizable detail and open space. Add material detail gradually for older learners. Use the subject and skill as labels. Keep Cloud Coach beside the task when useful. Never point at the correct answer. Limit violet to the brand mark and one active task, as specified in [the token guide](../../tokens-reconciliation.md).
- **Teen.** The [studio switch](teen.html) chooses between original inline drawings of a turntable with a waveform in Sound lab and an isometric building model in City forms. The [lesson](teen-lesson.html) uses the studio name, a compact guide mark and a diamond for the chosen tick. These are presentation choices. They leave the math and learner support unchanged.
- **Low stimulation.** Remove decorative images and shadows. Keep boundaries and instructional diagrams. Avoid entrance motion, timed reveals and blur. Confirm the task remains clear at 390, 834 and 1440 px with images disabled.
- **Provenance.** Track the source, creator, licence, approval, register, localized label and checksum for each export. Keep editable vector masters, raster exports where needed and the notices in [assets](assets/). The owner's video guides visual restraint only. Use no third-party template art, customer marks or learner information in screenshots.

## Icons and communication

Use Lucide on a 24-unit grid with rounded caps and joins, a 1.85-unit stroke and `currentColor`. Retain the [icon notices](assets/Lucide-license.txt). Pair every learner icon with a visible verb or label and hide duplicate graphics from screen readers. Mirror navigation arrows in RTL. Keep the brand mark and mathematical symbols upright. Leave at least 64 × 64 px per learner action and 44 × 44 px per adult action. Use ink or muted ink for icons on white.

The [picture-first Home](aac.html) demonstrates one choice with labeled interface symbols. **D3 remains open.** Before releasing a communication board, obtain clearance for the symbol set and its distribution, record attribution, and review meaning, placement and spoken output with AAC users and a communication specialist. Preserve familiar button positions and the learner's communication language.

## Type across the ten web locales

These pairings follow `apps/web/messages` at `8771b9f1`. Latin and Arabic resources are local. The other families are proposals requiring native-language and device review. Keep the learner body at least 18 px and adult body at least 16 px. Let labels wrap and controls grow.

| Locale | Heading / body | Reading treatment |
| --- | --- | --- |
| en, de, es, fr, pt | Inter 700 / 400 | Compare Fredoka / Nunito with Inter. Offer Atkinson Hyperlegible with 1.7 leading and 0.03 em tracking. |
| ar | Noto Sans Arabic 700 / 400 | Use normal tracking and 1.55–1.65 leading. Mirror navigation, the beat path and keypad. Isolate expressions and keep the number line increasing left to right. |
| hi | Noto Sans Devanagari 700 / 400 | Start at 1.6 leading. Check conjuncts and marks above and below the line. |
| zh, ja, ko | Noto Sans SC, JP or KR respectively, 700 / 400 | Start at 1.5 leading. Respect locale-specific punctuation and line breaks. Use TC for Traditional Chinese if added. |

[Arabic Home](d12/home-ar.html) mirrors the layout and keeps the diagram left to right. Its linked pages are English previews. The existing [Arabic answer entry](math-ar.html) is separate. For future Hebrew support, pair Noto Sans Hebrew 700 / 400 with the same bidirectional checks. Never impose Latin tracking on joined scripts.

## Chart key

The [progress view](parent-progress.html) uses the fills in [adults.css](adults.css). White gaps separate adjacent bars. Keep values and labels outside the fills, with an accessible table for the same observations.

| Support | Fill | Contrast against white | Forced colors |
| --- | --- | ---: | --- |
| Did it alone | Solid ink `#28233F` | 14.97:1 | Solid |
| Prompted | White diagonal stripes on `#5D5671` | 6.92:1 | Dashed outline |
| Shown how | White dots on `#817D94` | 3.97:1 | Dotted outline |

Use the third fill for graphics only. The warm comparison substitutes `#143F35` for solid ink at 11.72:1. For new line charts pair solid, dashed and dotted strokes with circles, squares and triangles. Print in grayscale and check that the category and value remain identifiable without color or hover.
