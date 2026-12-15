# Aivo visual system for Gate A

**Approved design direction for D1**
Use cool white pages, white cards and Inter. Give the learner one violet action. Use ink for adult actions. Both choices leave the Aivo mark violet, keep the focus indicator blue and let a learner recognize Start across a change in device or reading preference.

The owner approved the D1 recommendations and the D6 phone treatment on December 12, 2026 (Chicago), including the subsequent portrait and landscape tablet review. Keep the phone path collapsed with the current step visible. On tablets show all six steps, the pad and keypad side by side for math, and the review action within the first viewport. The alternative treatments remain available for comparison. No template assets or purchase are needed.

Wave 1 changes samples only. The lead records these decisions in the shared decision and status files before opening implementation.

## Compare the options

Follow each link after extracting the sample folder. The review controls below each screen allow the same comparisons offline.

| Decision | Approved sample | Alternative | What to look for |
| --- | --- | --- | --- |
| D1 · Canvas | [Cool white Home](samples/2026-12-clean/home.html) | [Forest ink on cream](samples/2026-12-clean/home.html?palette=warm) | Does the task stand out without a colored panel? The warm comparison changes only the page and ink. |
| D1 · Learner type | [Inter](samples/2026-12-clean/home.html) | [Fredoka and Nunito](samples/2026-12-clean/home.html?type=round) | Compare the lesson title, long labels and recognition of Start at 390 px. |
| D1 · Adult action | [Ink](samples/2026-12-clean/parent.html) | [Violet](samples/2026-12-clean/parent.html?action=violet) | Can a parent find the next decision without confusing a status with a button? |
| D1 · Reference rights | Original Aivo screens and local assets | Separately licensed template | No purchase is needed for this proposal. No third-party template layout, copy, logo wall or code is included. |
| D6 · Phone path | [Current beat, path collapsed](samples/2026-12-clean/lesson.html) | [Full path](samples/2026-12-clean/lesson.html?path=full) | Compare how much of the activity is visible at 390 × 844. Both keep the same six beats and eight underlying slots. |

## Where color belongs

Allow **at most two violet locations per view**. The first is the Aivo mark. The second is one task, ordinarily Start, Review or the active step. A small tutor detail inside that task may share its accent. If the action is ink, the second location can identify one featured choice or selected item. Never light up an entire navigation row, set of checkmarks or repeated card grid. Use underline, weight and shape for other links and selections. When a modal opens, it owns the action.

Keep instructional color where it conveys lesson content. Give every important distinction a second cue such as a label, pattern or outline. Reserve blue for keyboard and switch focus. Use semantic colors only for a stated condition, paired with words and a recognizable symbol. A full-color illustration cannot carry the only indication of a correct response or a selected answer.

### Core contrast

The first three backgrounds are white `#FFFFFF`, cool page `#F9F8FE` and soft fill `#F1F0F6`. The last is the warm page `#FFFAF1`. All ratios below are to 1. For white button text, read the white column in reverse.

| Role under `root.access` | Value | White | Page | Soft | Cream |
| --- | --- | ---: | ---: | ---: | ---: |
| ink · default adult action and text | `#28233F` | 14.97 | 14.18 | 13.22 | 14.40 |
| muted · secondary copy and icons | `#5D5671` | 6.92 | 6.55 | 6.11 | 6.65 |
| accent · learner action | `#6331C8` | 7.49 | 7.09 | 6.61 | 7.20 |
| mark · logo only | `#7C3AED` | 5.70 | 5.40 | 5.03 | 5.48 |
| focus · 4 px ring | `#1649AD` | 8.11 | 7.68 | 7.15 | 7.80 |
| boundary · controls and strokes only | `#817D94` | 3.97 | 3.76 | 3.50 | 3.81 |
| operator · rail | `#211E30` | 16.24 | 15.38 | 14.33 | 15.62 |
| warmInk · forest option | `#143F35` | 11.72 | 11.10 | 10.34 | 11.27 |

The V2 line `#E4E0EC` yields 1.30 on white, button edge `#DCD7E8` yields 1.41 and identity divider `#DCD8E8` yields 1.40. Reserve the first for decorative lines. Use the stronger boundary for controls, interactive cards, answer ticks and essential chart outlines. Cards retain a 1 px border when shadows disappear. Forced colors use system CanvasText and Highlight.

Blue directly on violet measures 1.08 and blue on the dark rail measures 2.00. Give the 4 px outline a 3 px white gap and a white exterior buffer. Put the violet logo on a white plate on the rail. Use white on ink for disabled labels with a visible unavailable explanation, preserving contrast instead of dimming the entire control.

Use the following optional state pairs where neutral labels need reinforcement. Success `#076748` on `#ECFDF5` measures 6.55, warning `#92400E` on `#FFFBEB` measures 6.84 and error `#991B1B` on `#FEF2F2` measures 7.60. The caption highlight uses `#211838` on `#FFE393` at 13.30. Keep system-color overrides independent of this palette.

### Tutor identities

Bind the fourteen subject slugs from `packages/billing-entitlements/src/tutors.ts`. Homework is a presentation identity for routing to the appropriate subject. It adds no entitlement or billing identifier. Bright brand colors belong in optional art only. Use the dark action color for meaningful tutor graphics against the matching tint. Keep the global task button consistent.

| Identity | Art only | Art on white | Tint | Action | White on action | Action on tint |
| --- | --- | ---: | --- | --- | ---: | ---: |
| Nova | `#7C3AED` | 5.70 | `#F5F3FF` | `#6331C8` | 7.49 | 6.83 |
| Sage | `#10B981` | 2.54 | `#ECFDF5` | `#076748` | 6.90 | 6.55 |
| Spark | `#F59E0B` | 2.15 | `#FFFAEB` | `#835010` | 6.73 | 6.45 |
| Chrono | `#6366F1` | 4.47 | `#EEF2FF` | `#4338CA` | 7.90 | 7.07 |
| Pixel | `#06B6D4` | 2.43 | `#ECFEFF` | `#0E6478` | 6.75 | 6.49 |
| Echo | `#EC4899` | 3.53 | `#FDF2F8` | `#A41B61` | 7.22 | 6.61 |
| Harmony | `#8B5CF6` | 4.23 | `#F5F3FF` | `#6936BA` | 7.40 | 6.75 |
| Atlas | `#14B8A6` | 2.49 | `#F0FDFA` | `#0F716B` | 5.84 | 5.60 |
| Cadence | `#D946EF` | 3.46 | `#FDF4FF` | `#93219D` | 7.13 | 6.64 |
| Vigor | `#22C55E` | 2.28 | `#F0FDF4` | `#166534` | 7.13 | 6.81 |
| Lingua | `#0EA5E9` | 2.77 | `#F0F9FF` | `#075985` | 7.56 | 7.09 |
| Forge | `#EF4444` | 3.76 | `#FFF1F1` | `#9F2929` | 7.44 | 6.77 |
| Compass | `#F97316` | 2.80 | `#FFF7ED` | `#9A4010` | 6.74 | 6.35 |
| Muse | `#A855F7` | 3.96 | `#FAF5FF` | `#7734AD` | 7.29 | 6.80 |
| Homework | `#0D9488` | 3.74 | `#EFFAF8` | `#08675F` | 6.74 | 6.32 |

Seven art colors fall below 3 on white. They belong to Sage, Spark, Pixel, Atlas, Vigor, Lingua and Compass. Restricting every tutor’s art color to illustration prevents the same element changing meaning when a learner changes subjects.

## Reading, touch and density

| Register | Body and controls | Behavior |
| --- | --- | --- |
| Early learner | 20 px body, 72 px primary target in the early register | Prefer a single visible choice. Keep a 96 px minimum on the simplified [picture-first Home](samples/2026-12-clean/aac.html). |
| Middle and teen | 18 px minimum, 64 × 64 px minimum on all controls including keypad, line and tabs | Keep the older learner’s [art and diagrams](samples/2026-12-clean/teen.html) independent of instructional level. A 44 or 48 px grade setting cannot shrink these controls. |
| Adult and customer admin | 16 px body, 14 px metadata, 44 × 44 px targets, 48 px primary and native actions | Keep any embedded learner activity at learner sizes. Use plain-language states and tabular numerals in tables. |
| Platform operator | Adult floors, 44 px interactive rows and 52 px comfortable rows | Keep the [dark rail](samples/2026-12-clean/operator.html), label scope and show unavailable values explicitly. Keep staff-only context outside customer consoles. |

Treat the sizes as floors at default scale. Allow larger saved targets, zoom and text scaling. Generate scalable web type from the same dimensions as mobile. Use the larger of the register floor and density need. Keep early, middle and teen presentation separate from subject placement. The four grade-band keys in the existing source remain compatible until callers migrate.

The default Latin face is Inter 400/700. In the rounded option use Fredoka for headings and Nunito for body. The [readable variant](samples/2026-12-clean/home.html?type=readable) uses Atkinson Hyperlegible 400/700, 0.03 em tracking and 1.7 body line height. This follows the shipped reading preference in `apps/web/src/lib/a11y/dyslexia-font.test.tsx` and replaces V2’s Arial setting. Keep it independent of text size, the [low-stimulation setting](samples/2026-12-clean/lesson.html?calm=1) and speech.

| Script | Heading and body pair | Layout |
| --- | --- | --- |
| Arabic | Noto Sans Arabic 700 / 400 | [Home](samples/2026-12-clean/home-ar.html), [lesson](samples/2026-12-clean/lesson-ar.html) and [math](samples/2026-12-clean/math-ar.html) use RTL layout. Use normal tracking, 1.55–1.65 leading and isolate mathematical expressions. |
| Devanagari | Noto Sans Devanagari 700 / 400 | Start at 1.6 leading. Preserve marks and conjuncts. |
| Chinese, Japanese, Korean | Noto Sans SC, JP or KR respectively, 700 / 400 | Start at 1.5 leading with locale-aware line breaks and native system fallbacks. |

Arabic and Latin are included for visual review. The remaining pairings require device and localization review. Do not apply Latin letter spacing to joining scripts. The communication board keeps its own language and output preference.

Keep the 4 px spacing grid, with 8–16 px control gaps and 16/24/32 px starting gutters for phone, tablet and desktop. Allow local exceptions for safe areas and reflow. Use 22 px shared cards, 12 px adult buttons and 17 px learner buttons, with squarer teen treatments. Avoid automatic learner movement, timed answers and automatic advancement. Adult feedback can last up to 150 ms. Remove animation and transitions in calm and reduced-motion modes.

For [support bars](samples/2026-12-clean/parent-progress.html) assign solid ink to independent work, diagonal stripes on muted to prompted work and white dots on boundary to shown-how. Separate adjacent segments with white. Against white the three fills measure 14.97, 6.92 and 3.97. Keep text outside the bars, display category names and values and provide the same observations as text or a table. Additional chart series use distinct markers or line styles. Do not rely on hue differences.

## Migration when Wave 2 opens

Use `packages/design-tokens/tokens.json` as the only editable product source. Promote `root.access`, retain its existing page, ink, muted, accent, focus and surface values, then add mark, boundary, soft, operator, state and tutor roles. Define aliases once. The default adult primary points to ink and the alternate points to accent. Keep the warm comparison’s ink and canvas together as one override. The sample stylesheet is an offline preview, separate from the generated package.

1. Preserve the current export names and generator. Resolve references through the root before emitting numeric native sizes and CSS units. Preserve CSS variable indirection. Stage literals currently pass straight through in the TypeScript generator, so resolve any new stage aliases before serialization. Do not append pixel units to percentage fields.
2. Generate both clients and the admin export in the same change. Test the stage, RGB channels, alpha and mobile mirrors, including minimum targets. Keep the existing rollback path for one release. Change the theme default only after approval.
3. Retain Gate 1’s shared source, typography hierarchy, 4 px spacing, limited shadow levels, labeled line icons, minimum contrast, role-aware density and checks against raw colors. Supersede its forest action `#203E36` and paper `#FFFEFA`. The owner’s warm option uses the actual live forest ink and cream canvas while preserving violet for learner actions.
4. Remove old declarations only after migrating imports and testing rollback. The retirement list includes legacy UI violets `#6836AA` and `#6D28D9`, competing warm overrides, independent native warm mirrors, gradients, glows, translucent glass and colored shadows. Replace Quicksand, Manrope and DM Sans as defaults. Keep the rounded faces only if selected or needed for rollback. Preserve content-specific art, language support, forced colors, recovery states and accessible preferences. No product file is deleted in Wave 1.

### Complete mapping

[Token map](samples/2026-12-clean/token-map.csv) contains 2,028 rows with source, path, old value, proposed role, resolved value and disposition. The CSV uses JSON Pointer syntax with zero-based array positions. The 531 destinations include layout values, options and reference metadata. Numeric dimensions are logical pixels unless a field specifies another unit. Scale web typography with rem and native typography with the user’s text scaling preference.

| Source | Rows | Snapshot |
| --- | ---: | --- |
| Package | 1,605 | `packages/design-tokens/tokens.json` at `8771b9f1`. Includes 605 root, 232 selector, 688 native, 72 stage and 8 breakpoint leaves. Excludes generator-ignored dollar-prefixed comments. |
| Studio | 359 | v15 `Reference/Visual/design-tokens.json`. Includes 340 design and behavior leaves and 19 provenance fields. |
| Adult | 36 | v15 `Prototype/adult/adult-register.json`, including scope. |
| Types | 24 | The nine role assignments and fifteen density entries in `src/types.ts`. |
| Frontend | 4 | The handwritten CSS custom properties in `src/approved-frontend.css`. |

Both v15 JSON files and the package source match the corresponding blobs on the handoff branch at `8410bdf9`. The two V2 JSON paths there are under `design_handoff_aivo_studio_v15/`.

**How to read the disposition column.** Alias maps a caller to a shared role. Retain carries a role forward, with its normalized value shown explicitly. Retire removes a redundant declaration after migrating its uses. Override preserves an accessibility adjustment. Option identifies an owner choice. Illustration and Content restrict colors to artwork or teaching material. Preference defers to a saved setting. Reference preserves metadata, labels and interaction guidance outside the generated palette.

The generated files duplicate mapped source values. Resolve each generated name by the following rules.

| Generated surface | Mapping back to the CSV |
| --- | --- |
| CSS, 2,251 declarations | Match the selector first. Flatten root or selector paths with hyphens. For `--stage-geometry-*`, `--stage-type-*` and `--stage-motion-*` use the corresponding `learnerStage` group. Map `--stage-color-*` by selected stage theme. Use each base key for its `-rgb` and `-alpha` companions. Both quiet-mode overrides resolve to zero duration. |
| TypeScript, 2,555 scalar outputs | `NATIVE_TOKENS` has 889 leaves after merging five warm subtrees. For inherited warm entries use the base native path. `LEARNER_STAGE_TOKENS` has 72, `WEB_VARS` has 1,485, `ADMIN_TOKENS` has 101 from `root.admin`, and `BREAKPOINTS` has 8. Apply the same channel rule for web variables. |

### Verification

[Contrast ledger](samples/2026-12-clean/token-contrast.csv) records 752 role and background checks. All 457 proposed pairs meet their assigned thresholds. Reference rows test former combinations, including possible misuses. Avoid rows identify prohibited combinations. Decoration rows show why the pale divider cannot communicate state. These counts describe role pairings, with some colors reused. They do not count defects in live screens.

For each sRGB channel normalized to 0–1, divide by 12.92 through 0.04045. Above that point, raise the quotient of the channel plus 0.055 and 1.055 to the power 2.4. Compute relative luminance using weights 0.2126, 0.7152 and 0.0722. Divide the lighter luminance plus 0.05 by the darker plus 0.05. Compare before rounding. Use at least 4.5 for all text and meaningful icons and 3 for non-text boundaries, chart geometry and focus. Shadows, overlays and room between shapes cannot substitute for a valid pair.

Run [verify-tokens.py](samples/2026-12-clean/verify-tokens.py) from the sample folder. The first command requires only Python and the delivered files. The second checks the original source inventories in a checkout containing the handoff.

```sh
python3 verify-tokens.py
python3 verify-tokens.py --repo ../../.. --studio ../../../design_handoff_aivo_studio_v15
```

The four standalone check groups passed. The source-backed run passed the additional inventory comparison. Running against the original sample location failed as expected because the ledger, map and stylesheet were absent. The script checks source coverage, consistent destinations, the core CSS colors, contrast, tutor exceptions and key accessibility floors. Screen-level verification remains separate from these token calculations.
