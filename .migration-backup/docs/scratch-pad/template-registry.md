# Scratch Pad Template Registry

Source of truth: `packages/scratch-pad/src/template-registry.ts` (generated — regenerate rather than hand-edit).

Templates define learner-neutral bases (background, guide spacing, snapping, allowed tools, export/print behavior). Learner adaptation (line spacing, guide thickness, contrast, glyph scale) is applied on top by `resolveAdaptation()` — never baked into a template. Registry rules enforced by tests: every template is high-contrast safe with color-independent guides; line/grid backgrounds declare a base guide spacing.

| Template | Background | Guide spacing | Snap | Subjects | Recognition default | Exportable | Printable | Orientation |
|---|---|---|---|---|---|---|---|---|
| `blank` | plain | — | no | all | no | yes | yes | landscape |
| `primary_lines` | lines | 72 | no | ela, speech, world_languages, sel | yes | yes | yes | landscape |
| `wide_lines` | lines | 48 | no | ela, sel, life_skills, world_languages, pe_health, creative_arts | yes | yes | yes | portrait |
| `handwriting_lines` | lines | 96 | no | ela, speech, world_languages | yes | yes | yes | landscape |
| `number_practice` | custom_svg | 120 | no | math | yes | yes | yes | landscape |
| `letter_practice` | custom_svg | 120 | no | ela, speech, world_languages | yes | yes | yes | landscape |
| `math_grid` | grid | 32 | no | math, stem | yes | yes | yes | landscape |
| `coordinate_plane` | custom_svg | 32 | yes | math, science, stem | yes | yes | yes | landscape |
| `number_line` | custom_svg | 48 | yes | math | yes | yes | yes | landscape |
| `fraction_bar` | custom_svg | 48 | yes | math | yes | yes | yes | landscape |
| `geometry_grid` | dots | 32 | yes | math, stem | yes | yes | yes | landscape |
| `science_diagram_blank` | plain | — | no | science, stem | yes | yes | yes | landscape |
| `labeling_diagram` | custom_svg | — | no | science, geography, social_studies, ela, pe_health, stem | yes | yes | yes | landscape |
| `timeline` | custom_svg | 64 | yes | social_studies, ela, music | no | yes | yes | landscape |
| `map` | custom_svg | — | no | geography, social_studies | yes | yes | yes | landscape |
| `story_map` | custom_svg | — | no | ela, sel, speech, life_skills | no | yes | yes | portrait |
| `essay_outline` | custom_svg | — | no | ela | no | yes | yes | portrait |
| `flowchart` | dots | 32 | yes | coding, stem, math | no | yes | yes | landscape |
| `music_staff` | custom_svg | 24 | no | music, creative_arts | no | yes | yes | landscape |
| `routine_sequence` | custom_svg | — | yes | life_skills, sel, pe_health | no | yes | yes | landscape |
