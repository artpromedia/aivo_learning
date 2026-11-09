import { expect, it } from "vitest";
import { MUSE_TOPIC_MAP } from "../../src/teaching/domains/muse-topic-map.js";

const REVIEWED_FOCUSES: Record<string, string> = {
  "aivo.art.1.ground-sky-line": "composition_canvas/ground_line",
  "aivo.art.1.mix-all-secondaries": "color_lab/mix",
  "aivo.art.1.paint-warm-cool": "color_lab/temperature",
  "aivo.art.1.sketch-two-ideas": "composition_canvas/idea_variation",
  "aivo.art.1.sort-shape-families": "collage_board/outline_families",
  "aivo.art.1.vary-line-weight": "drawing_stages/line_weight",
  "aivo.art.1.vary-mark-pressure": "drawing_stages/pressure_value",
  "aivo.art.10.hold-harmony-media": "paint_layers/cross_media_harmony",
  "aivo.art.10.isolate-dominant-principle": "composition_canvas/emphasis",
  "aivo.art.10.mass-thumbnail-values": "composition_canvas/tonal_groups",
  "aivo.art.10.mix-optically-strokes": "paint_layers/optical_mixing",
  "aivo.art.10.restate-three-ways": "layout_hierarchy/principle_studies",
  "aivo.art.10.verify-three-reads": "layout_hierarchy/viewer_check",
  "aivo.art.11.compose-with-emptiness": "composition_canvas/space",
  "aivo.art.11.paint-colored-light": "paint_layers/colored_illumination",
  "aivo.art.11.repeat-personal-motifs": "portfolio_curation/recurring_visual_language",
  "aivo.art.11.stage-viewing-order": "layout_hierarchy/cue_hierarchy",
  "aivo.art.11.tune-signature-palette": "portfolio_curation/recurring_visual_language",
  "aivo.art.12.annotate-rejected-layouts": "portfolio_curation/decision_evidence",
  "aivo.art.12.argue-color-intent": "critique_board/intention_evidence",
  "aivo.art.12.audit-series-language": "portfolio_curation/formal_consistency",
  "aivo.art.12.proof-portfolio-color": "frame_sequence/color_proof",
  "aivo.art.12.set-formal-constraints": "portfolio_curation/constraint_audit",
  "aivo.art.12.unify-capstone-structure": "layout_hierarchy/format_structure",
  "aivo.art.2.choose-page-orientation": "composition_canvas/orientation",
  "aivo.art.2.complete-symmetry-half": "composition_canvas/symmetry",
  "aivo.art.2.order-color-wheel": "color_lab/wheel_order",
  "aivo.art.2.overlap-two-shapes": "composition_canvas/overlap",
  "aivo.art.2.split-mood-zones": "color_lab/color_mood",
  "aivo.art.2.step-tints-shades": "color_lab/tint",
  "aivo.art.3.blend-value-scale": "color_lab/value_scale",
  "aivo.art.3.brainstorm-star-choice": "composition_canvas/idea_variation",
  "aivo.art.3.complete-twelve-wheel": "color_lab/intermediate_mix",
  "aivo.art.3.grow-pattern-unit": "print_matrix/two_attribute_repeat",
  "aivo.art.3.paint-monochromatic-study": "color_lab/monochrome",
  "aivo.art.3.pair-complements-contrast": "color_lab/complement",
  "aivo.art.4.apply-analogous-scheme": "color_lab/analogous",
  "aivo.art.4.dull-with-complement": "paint_layers/saturation_mixing",
  "aivo.art.4.lead-eye-movement": "composition_canvas/movement",
  "aivo.art.4.lead-with-lines": "drawing_stages/leading_line",
  "aivo.art.4.make-one-focus": "composition_canvas/emphasis",
  "aivo.art.4.match-target-color": "paint_layers/target_mixture",
  "aivo.art.4.model-form-light": "drawing_stages/light_form",
  "aivo.art.4.push-past-first": "composition_canvas/idea_variation",
  "aivo.art.5.balance-asymmetric-weights": "composition_canvas/balance",
  "aivo.art.5.choose-balance-type": "composition_canvas/symmetry",
  "aivo.art.5.commit-color-scheme": "color_lab/palette_plan",
  "aivo.art.5.cut-notan-space": "collage_board/cut_space",
  "aivo.art.5.mix-observed-neutrals": "paint_layers/observed_neutrals",
  "aivo.art.5.model-with-color-value": "paint_layers/hue_value_family",
  "aivo.art.5.render-shadow-parts": "drawing_stages/lighting_regions",
  "aivo.art.5.thumbnail-three-layouts": "composition_canvas/idea_variation",
  "aivo.art.6.fix-edge-tangents": "composition_canvas/tangent",
  "aivo.art.6.repaint-mood-palettes": "color_lab/color_mood",
  "aivo.art.6.reserve-negative-space": "composition_canvas/space",
  "aivo.art.6.test-simultaneous-contrast": "color_lab/simultaneous_contrast",
  "aivo.art.6.unify-with-repeats": "composition_canvas/unity_variety",
  "aivo.art.7.extend-value-range": "drawing_stages/reserved_highlights",
  "aivo.art.7.limit-mixing-palette": "paint_layers/restricted_gamut",
  "aivo.art.7.model-within-hue": "paint_layers/temperature_modeling",
  "aivo.art.7.plan-structure-armature": "drawing_stages/compositional_armature",
  "aivo.art.7.set-own-constraints": "portfolio_curation/constraint_audit",
  "aivo.art.7.vary-rhythm-types": "composition_canvas/rhythm",
  "aivo.art.8.abstract-with-elements": "critique_board/intention_evidence",
  "aivo.art.8.reverse-engineer-palette": "paint_layers/sampled_palette",
  "aivo.art.8.shift-emotional-register": "critique_board/color_response",
  "aivo.art.8.vary-concept-approaches": "composition_canvas/idea_variation",
  "aivo.art.9.adapt-three-formats": "layout_hierarchy/adaptive_formats",
  "aivo.art.9.chart-project-palette": "paint_layers/palette_recipes",
  "aivo.art.9.diagram-master-principles": "critique_board/principle_evidence",
  "aivo.art.9.reverse-figure-ground": "composition_canvas/figure_ground",
  "aivo.art.9.translate-value-color": "paint_layers/tonal_translation",
  "aivo.art.k.build-shape-picture": "collage_board/shape_assembly",
  "aivo.art.k.draw-named-lines": "drawing_stages/line_type",
  "aivo.art.k.mix-two-primaries": "color_lab/mix",
  "aivo.art.k.pick-colors-purpose": "color_lab/color_choice",
  "aivo.art.k.pick-subject-first": "composition_canvas/subject_choice",
  "aivo.art.k.place-main-subject": "composition_canvas/placement",
  "aivo.art.k.sort-light-dark": "color_lab/value_sort",
  "ncas.arts.depth.2.brainstorm-approaches": "composition_canvas/idea_variation",
  "ncas.arts.k2.create.draft": "composition_canvas/idea_variation",
  "ncas.arts.k2.create.imagine": "composition_canvas/idea_variation",
  "ncas.ca.cr1.3": "composition_canvas/idea_variation"
};

it("pins the reviewed construct or deliberate later-kind remap for all 83 batch-one skills", () => {
  expect(Object.keys(REVIEWED_FOCUSES)).toHaveLength(83);
  for (const [id, expected] of Object.entries(REVIEWED_FOCUSES)) {
    const row = MUSE_TOPIC_MAP.find(r => r.skillId === id)!;
    expect(row.kind + "/" + row.spec.focus, id).toBe(expected);
  }
  for (const row of MUSE_TOPIC_MAP.filter(r => ["composition_canvas", "color_lab"].includes(r.kind))) expect(REVIEWED_FOCUSES[row.skillId]).toBeDefined();
});

const BATCH_TWO_FOCUSES: Record<string, string> = {
  "aivo.art.1.fix-not-abandon": "collage_board/repair",
  "aivo.art.1.repeat-simple-pattern": "print_matrix/repeat",
  "aivo.art.1.sort-shape-families": "collage_board/outline_families",
  "aivo.art.1.space-items-apart": "collage_board/spacing",
  "aivo.art.1.stamp-repeat-prints": "print_matrix/transfer",
  "aivo.art.1.vary-line-weight": "drawing_stages/line_weight",
  "aivo.art.1.vary-mark-pressure": "drawing_stages/pressure_value",
  "aivo.art.10.compose-from-vantage": "drawing_stages/viewpoint",
  "aivo.art.10.hold-harmony-media": "paint_layers/cross_media_harmony",
  "aivo.art.10.mix-optically-strokes": "paint_layers/optical_mixing",
  "aivo.art.10.recover-from-failure": "paint_layers/process_recovery",
  "aivo.art.10.sustain-craft-sessions": "portfolio_curation/process_continuity",
  "aivo.art.10.vary-one-variable": "paint_layers/controlled_trial",
  "aivo.art.11.deepen-primary-medium": "portfolio_curation/technical_growth",
  "aivo.art.11.paint-colored-light": "paint_layers/colored_illumination",
  "aivo.art.11.test-before-committing": "paint_layers/proof_trial",
  "aivo.art.12.write-process-spec": "portfolio_curation/process_specification",
  "aivo.art.2.draw-implied-texture": "drawing_stages/implied_texture",
  "aivo.art.2.overlap-for-depth": "drawing_stages/overlap_depth",
  "aivo.art.2.resist-wax-wash": "paint_layers/wax_resist",
  "aivo.art.3.grow-pattern-unit": "print_matrix/two_attribute_repeat",
  "aivo.art.3.layer-three-grounds": "drawing_stages/three_grounds",
  "aivo.art.3.place-near-far": "drawing_stages/near_far",
  "aivo.art.3.print-small-edition": "print_matrix/edition",
  "aivo.art.3.test-on-scrap": "paint_layers/technique_trial",
  "aivo.art.4.dull-with-complement": "paint_layers/saturation_mixing",
  "aivo.art.4.lead-with-lines": "drawing_stages/leading_line",
  "aivo.art.4.match-target-color": "paint_layers/target_mixture",
  "aivo.art.4.model-form-light": "drawing_stages/light_form",
  "aivo.art.4.sample-watercolor-techniques": "paint_layers/watercolor_effects",
  "aivo.art.5.combine-media-jobs": "collage_board/two_media_jobs",
  "aivo.art.5.cut-notan-space": "collage_board/cut_space",
  "aivo.art.5.mix-observed-neutrals": "paint_layers/observed_neutrals",
  "aivo.art.5.model-with-color-value": "paint_layers/hue_value_family",
  "aivo.art.5.render-shadow-parts": "drawing_stages/lighting_regions",
  "aivo.art.6.compare-texture-kinds": "collage_board/texture_kinds",
  "aivo.art.6.draw-one-point": "drawing_stages/one_point",
  "aivo.art.6.pull-relief-edition": "print_matrix/edition",
  "aivo.art.6.sample-hatching-techniques": "drawing_stages/hatching",
  "aivo.art.7.combine-depth-cues": "drawing_stages/depth_cues",
  "aivo.art.7.draw-two-point": "drawing_stages/two_point",
  "aivo.art.7.extend-value-range": "drawing_stages/reserved_highlights",
  "aivo.art.7.layer-acrylic-stages": "paint_layers/acrylic_stages",
  "aivo.art.7.limit-mixing-palette": "paint_layers/restricted_gamut",
  "aivo.art.7.model-within-hue": "paint_layers/temperature_modeling",
  "aivo.art.7.plan-structure-armature": "drawing_stages/compositional_armature",
  "aivo.art.8.choose-medium-fit": "paint_layers/medium_choice",
  "aivo.art.8.distort-proportion-meaning": "drawing_stages/expressive_proportion",
  "aivo.art.8.jump-scale-drama": "drawing_stages/dramatic_scale",
  "aivo.art.8.manage-multistep-process": "weave_loom/clay_process_sequence",
  "aivo.art.8.push-material-limits": "paint_layers/controlled_trial",
  "aivo.art.8.reverse-engineer-palette": "paint_layers/sampled_palette",
  "aivo.art.9.chart-project-palette": "paint_layers/palette_recipes",
  "aivo.art.9.drill-technique-studies": "portfolio_curation/practice_record",
  "aivo.art.9.fade-atmospheric-depth": "drawing_stages/atmospheric_depth",
  "aivo.art.9.observe-in-two-media": "drawing_stages/two_media_observation",
  "aivo.art.9.run-studio-safely": "paint_layers/studio_safety",
  "aivo.art.9.translate-value-color": "paint_layers/tonal_translation",
  "aivo.art.k.arrange-before-gluing": "collage_board/arrange_before_glue",
  "aivo.art.k.build-shape-picture": "collage_board/shape_assembly",
  "aivo.art.k.control-paint-brush": "paint_layers/brush_clean",
  "aivo.art.k.draw-named-lines": "drawing_stages/line_type",
  "aivo.art.k.glue-collage-flat": "collage_board/adhesion",
  "aivo.art.k.rub-paired-textures": "collage_board/rubbing_sources",
  "ncas.arts.depth.1.explore-tools": "paint_layers/tool_exploration",
  "ncas.arts.depth.1.investigate-ideas": "drawing_stages/proportion_observation",
  "ncas.arts.depth.2.experiment-materials": "paint_layers/tool_exploration",
  "ncas.ca.cr2.5": "paint_layers/medium_choice",
  "prek.creative-arts.explore-material": "paint_layers/tool_exploration"
};
it("pins all 69 reviewed batch-two rows, including deliberate later-kind remaps", () => {
  expect(Object.keys(BATCH_TWO_FOCUSES)).toHaveLength(69);
  for (const [id, expected] of Object.entries(BATCH_TWO_FOCUSES)) {
    const row = MUSE_TOPIC_MAP.find(r => r.skillId === id)!;
    expect(row.kind + "/" + row.spec.focus, id).toBe(expected);
  }
});

it("pins every batch-three row to the construct in its catalogue evidence", () => {
  const pins = [
  [
    "aivo.art.1.build-standing-sculpture",
    "form_builder",
    "stability"
  ],
  [
    "aivo.art.10.mix-analog-digital",
    "layout_hierarchy",
    "round_trip"
  ],
  [
    "aivo.art.10.restate-three-ways",
    "layout_hierarchy",
    "principle_studies"
  ],
  [
    "aivo.art.10.verify-three-reads",
    "layout_hierarchy",
    "viewer_check"
  ],
  [
    "aivo.art.11.push-unconventional-framing",
    "frame_sequence",
    "extreme_frame"
  ],
  [
    "aivo.art.11.stage-viewing-order",
    "layout_hierarchy",
    "cue_hierarchy"
  ],
  [
    "aivo.art.12.proof-portfolio-color",
    "frame_sequence",
    "color_proof"
  ],
  [
    "aivo.art.12.unify-capstone-structure",
    "layout_hierarchy",
    "format_structure"
  ],
  [
    "aivo.art.2.pinch-even-pot",
    "weave_loom",
    "pinch_walls"
  ],
  [
    "aivo.art.2.plan-then-build",
    "plan_model",
    "plan_check"
  ],
  [
    "aivo.art.2.weave-paper-strips",
    "weave_loom",
    "plain_weave"
  ],
  [
    "aivo.art.3.draw-digitally-basics",
    "layout_hierarchy",
    "undo_save"
  ],
  [
    "aivo.art.3.frame-with-viewfinder",
    "frame_sequence",
    "crop_subject"
  ],
  [
    "aivo.art.3.score-slip-joins",
    "weave_loom",
    "join_sequence"
  ],
  [
    "aivo.art.4.apply-rule-thirds",
    "frame_sequence",
    "thirds"
  ],
  [
    "aivo.art.4.build-form-armature",
    "form_builder",
    "armature"
  ],
  [
    "aivo.art.4.stitch-running-line",
    "weave_loom",
    "running_stitch"
  ],
  [
    "aivo.art.5.edit-image-versions",
    "layout_hierarchy",
    "version_history"
  ],
  [
    "aivo.art.5.join-pinch-coil-slab",
    "weave_loom",
    "mixed_build"
  ],
  [
    "aivo.art.6.animate-short-loop",
    "frame_sequence",
    "loop_continuity"
  ],
  [
    "aivo.art.7.build-functional-clay",
    "weave_loom",
    "functional_join"
  ],
  [
    "aivo.art.7.design-for-use",
    "layout_hierarchy",
    "output_proof"
  ],
  [
    "aivo.art.7.photograph-work-cleanly",
    "frame_sequence",
    "documentation"
  ],
  [
    "aivo.art.8.manage-multistep-process",
    "weave_loom",
    "clay_process_sequence"
  ],
  [
    "aivo.art.8.recrop-shift-meaning",
    "frame_sequence",
    "crop_meaning"
  ],
  [
    "aivo.art.9.adapt-three-formats",
    "layout_hierarchy",
    "adaptive_formats"
  ],
  [
    "aivo.art.9.sequence-frame-beats",
    "frame_sequence",
    "storyboard"
  ],
  [
    "aivo.art.k.join-clay-pieces",
    "weave_loom",
    "soft_join"
  ]
] as const;
  for (const [skillId, kind, focus] of pins) { const row = MUSE_TOPIC_MAP.find(r => r.skillId === skillId)!; expect([row.kind, row.spec.focus]).toEqual([kind, focus]); }
  expect(pins).toHaveLength(28);
});
