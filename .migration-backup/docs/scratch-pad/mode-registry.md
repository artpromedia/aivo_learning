# Scratch Pad Mode Registry

Source of truth: `packages/scratch-pad/src/mode-registry.ts` (this document is generated from the built registry — regenerate rather than hand-edit).

Every mode is shared by ALL tutors that list it — no tutor hardcodes mode behavior. Structural rules enforced by unit tests (`registries.test.ts`):
- every mode ships at least one non-canvas accessibility alternative;
- each of the 14 tutors is covered by at least three modes;
- a mode's default template must be in its allowed set;
- recognition-enabled modes declare their recognizer types.

| Mode | Subjects | Tutors | Age tiers | Default template | Recognition | Default policy | Handwriting practice | Alternatives |
|---|---|---|---|---|---|---|---|---|
| `free_draw` | math, ela, science, social_studies, coding, speech, sel, geography, music, pe_health, world_languages, stem, life_skills, creative_arts | nova, sage, spark, chrono, pixel, echo, harmony, atlas, cadence, vigor, lingua, forge, compass, muse | all | `blank` | — | none | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text, photo_upload |
| `number_writing` | math | nova | max 3_5 | `number_practice` | number | assistive | yes | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, multiple_choice_confirm, partner_assisted, photo_upload |
| `letter_writing` | ela, speech, world_languages | sage, echo, lingua | max 3_5 | `letter_practice` | letter | assistive | yes | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, multiple_choice_confirm, partner_assisted, photo_upload |
| `word_writing` | ela, speech, world_languages | sage, echo, lingua | all | `handwriting_lines` | word | assistive | yes | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, multiple_choice_confirm, partner_assisted, photo_upload |
| `sentence_writing` | ela, world_languages, speech | sage, lingua, echo | all | `primary_lines` | sentence_ocr | assistive | yes | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, multiple_choice_confirm, partner_assisted, photo_upload |
| `paragraph_writing` | ela, world_languages | sage, lingua | min 3_5 | `wide_lines` | sentence_ocr | assistive | no | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, photo_upload |
| `essay_planning` | ela | sage | min 6_8 | `essay_outline` | — | none | no | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, drag_and_drop |
| `math_scratch` | math, stem | nova, forge | all | `blank` | math_expression, number | assistive | no | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, multiple_choice_confirm, partner_assisted, photo_upload |
| `math_grid` | math | nova | all | `math_grid` | math_expression, number | assistive | no | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, multiple_choice_confirm, partner_assisted, photo_upload |
| `geometry` | math, stem | nova, forge | min 3_5 | `geometry_grid` | shape, geometry_object | assistive | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text |
| `graphing` | math, science, stem | nova, spark, forge | min 3_5 | `coordinate_plane` | graph_point | assistive | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text |
| `science_diagram` | science, stem | spark, forge | all | `science_diagram_blank` | diagram_label, free_drawing_classification | assistive | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text, photo_upload |
| `labeling` | science, geography, social_studies, ela, pe_health, stem, coding | spark, atlas, chrono, sage, vigor, forge, pixel | all | `labeling_diagram` | diagram_label | assistive | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text, aac_response |
| `timeline` | social_studies, ela, music | chrono, sage, cadence | all | `timeline` | — | none | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text |
| `map_annotation` | geography, social_studies | atlas, chrono | all | `map` | diagram_label | assistive | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text |
| `music_notation` | music, creative_arts | cadence, muse | all | `music_staff` | — | none | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, keyboard_text |
| `coding_pseudocode` | coding, stem, life_skills | pixel, forge, compass | min 3_5 | `flowchart` | — | none | no | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, drag_and_drop |
| `life_skills_sequence` | life_skills, sel, pe_health | compass, harmony, vigor | all | `routine_sequence` | — | none | no | drag_and_drop, tap_to_place, switch_scanning, eye_gaze_selection, partner_assisted, aac_response, keyboard_text |
| `reflection_journal` | sel, life_skills, ela, pe_health, creative_arts, speech, music | harmony, compass, sage, vigor, muse, echo, cadence | all | `wide_lines` | — | none | no | keyboard_text, speech_to_text, aac_response, switch_scanning, partner_assisted, drag_and_drop |
