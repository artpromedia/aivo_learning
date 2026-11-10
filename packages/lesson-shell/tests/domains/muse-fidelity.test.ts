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
  "aivo.art.11.tune-signature-palette": "portfolio_curation/palette_identity",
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
  "aivo.art.8.abstract-with-elements": "critique_board/abstract_intention",
  "aivo.art.8.reverse-engineer-palette": "paint_layers/sampled_palette",
  "aivo.art.8.shift-emotional-register": "critique_board/expressive_revision",
  "aivo.art.8.vary-concept-approaches": "composition_canvas/idea_variation",
  "aivo.art.9.adapt-three-formats": "layout_hierarchy/adaptive_formats",
  "aivo.art.9.chart-project-palette": "paint_layers/palette_recipes",
  "aivo.art.9.diagram-master-principles": "critique_board/principle_transfer",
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
  "aivo.art.12.write-process-spec": "portfolio_curation/process_spec",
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
  "aivo.art.9.drill-technique-studies": "portfolio_curation/technique_studies",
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

it("pins all 110 final-family catalogue constructs deliberately", () => {
  const pins = [
  [
    "aivo.art.1.list-before-liking",
    "critique_board",
    "observe_before_preference"
  ],
  [
    "aivo.art.1.match-art-purpose",
    "artwork_context",
    "purpose"
  ],
  [
    "aivo.art.1.spot-same-different",
    "artwork_context",
    "compare_features"
  ],
  [
    "aivo.art.1.start-with-i-see",
    "critique_board",
    "kind_observation"
  ],
  [
    "aivo.art.10.apply-critical-lens",
    "critique_board",
    "critical_lens"
  ],
  [
    "aivo.art.10.cut-against-criteria",
    "portfolio_curation",
    "selection_criteria"
  ],
  [
    "aivo.art.10.follow-patronage-money",
    "artwork_context",
    "patronage"
  ],
  [
    "aivo.art.10.mine-failed-piece",
    "critique_board",
    "retrieve_failure"
  ],
  [
    "aivo.art.10.present-portfolio-walkthrough",
    "portfolio_curation",
    "walkthrough"
  ],
  [
    "aivo.art.10.revise-after-critique",
    "critique_board",
    "critique_revision"
  ],
  [
    "aivo.art.10.study-tradition-terms",
    "artwork_context",
    "practitioner_criteria"
  ],
  [
    "aivo.art.10.sustain-craft-sessions",
    "portfolio_curation",
    "process_continuity"
  ],
  [
    "aivo.art.11.analyze-with-sources",
    "artwork_context",
    "primary_sources"
  ],
  [
    "aivo.art.11.audit-own-habits",
    "portfolio_curation",
    "habit_audit"
  ],
  [
    "aivo.art.11.break-rule-deliberately",
    "portfolio_curation",
    "deliberate_departure"
  ],
  [
    "aivo.art.11.deepen-primary-medium",
    "portfolio_curation",
    "technical_growth"
  ],
  [
    "aivo.art.11.document-sustained-work",
    "portfolio_curation",
    "inquiry_archive"
  ],
  [
    "aivo.art.11.moderate-balanced-critique",
    "critique_board",
    "equitable_turns"
  ],
  [
    "aivo.art.11.place-own-practice",
    "artwork_context",
    "artistic_dialogue"
  ],
  [
    "aivo.art.11.repeat-personal-motifs",
    "portfolio_curation",
    "recurring_visual_language"
  ],
  [
    "aivo.art.11.sustain-inquiry-body",
    "portfolio_curation",
    "inquiry_development"
  ],
  [
    "aivo.art.11.tailor-to-target",
    "portfolio_curation",
    "brief_compliance"
  ],
  [
    "aivo.art.11.tune-signature-palette",
    "portfolio_curation",
    "palette_identity"
  ],
  [
    "aivo.art.11.write-comparative-review",
    "critique_board",
    "comparative_argument"
  ],
  [
    "aivo.art.12.annotate-rejected-layouts",
    "portfolio_curation",
    "decision_evidence"
  ],
  [
    "aivo.art.12.argue-artistic-legacy",
    "artwork_context",
    "legacy"
  ],
  [
    "aivo.art.12.argue-color-intent",
    "critique_board",
    "intention_evidence"
  ],
  [
    "aivo.art.12.audit-series-language",
    "portfolio_curation",
    "formal_consistency"
  ],
  [
    "aivo.art.12.defend-capstone-choices",
    "critique_board",
    "defend_choices"
  ],
  [
    "aivo.art.12.defend-final-selection",
    "portfolio_curation",
    "defend_selection"
  ],
  [
    "aivo.art.12.drive-capstone-cycle",
    "portfolio_curation",
    "capstone_cycle"
  ],
  [
    "aivo.art.12.finalize-capstone-portfolio",
    "portfolio_curation",
    "package_inventory"
  ],
  [
    "aivo.art.12.finish-exhibition-ready",
    "portfolio_curation",
    "exhibition_ready"
  ],
  [
    "aivo.art.12.frame-exhibition-concept",
    "artwork_context",
    "exhibition_question"
  ],
  [
    "aivo.art.12.set-formal-constraints",
    "portfolio_curation",
    "constraint_audit"
  ],
  [
    "aivo.art.12.state-artistic-philosophy",
    "critique_board",
    "artistic_philosophy"
  ],
  [
    "aivo.art.12.write-exhibition-review",
    "critique_board",
    "exhibition_coherence"
  ],
  [
    "aivo.art.12.write-process-spec",
    "portfolio_curation",
    "process_spec"
  ],
  [
    "aivo.art.2.describe-then-opinion",
    "critique_board",
    "supported_preference"
  ],
  [
    "aivo.art.2.find-community-art",
    "artwork_context",
    "community_locations"
  ],
  [
    "aivo.art.2.improve-one-thing",
    "critique_board",
    "targeted_revision"
  ],
  [
    "aivo.art.2.make-after-learning",
    "artwork_context",
    "informed_inspiration"
  ],
  [
    "aivo.art.2.offer-kind-specifics",
    "critique_board",
    "specific_praise"
  ],
  [
    "aivo.art.3.ask-wondering-question",
    "critique_board",
    "open_question"
  ],
  [
    "aivo.art.3.link-materials-place",
    "artwork_context",
    "material_resources"
  ],
  [
    "aivo.art.3.name-keep-change",
    "critique_board",
    "keep_change"
  ],
  [
    "aivo.art.3.order-art-time",
    "artwork_context",
    "timeline_check"
  ],
  [
    "aivo.art.3.separate-see-arrange",
    "critique_board",
    "contents_arrangement"
  ],
  [
    "aivo.art.4.ask-who-where-why",
    "artwork_context",
    "source_record"
  ],
  [
    "aivo.art.4.back-claims-evidence",
    "critique_board",
    "interpretation_evidence"
  ],
  [
    "aivo.art.4.compare-theme-cultures",
    "artwork_context",
    "theme_context"
  ],
  [
    "aivo.art.4.keep-sketchbook-habit",
    "portfolio_curation",
    "sketchbook_retrieval"
  ],
  [
    "aivo.art.4.revise-named-problem",
    "critique_board",
    "targeted_revision"
  ],
  [
    "aivo.art.4.walk-four-steps",
    "critique_board",
    "four_steps"
  ],
  [
    "aivo.art.5.claim-with-observations",
    "critique_board",
    "three_clues"
  ],
  [
    "aivo.art.5.feedback-to-goal",
    "critique_board",
    "goal_feedback"
  ],
  [
    "aivo.art.5.present-artist-research",
    "artwork_context",
    "artist_profile"
  ],
  [
    "aivo.art.5.set-check-goal",
    "portfolio_curation",
    "goal_checkpoint"
  ],
  [
    "aivo.art.5.trace-exchange-styles",
    "artwork_context",
    "exchange"
  ],
  [
    "aivo.art.5.weigh-feedback-choices",
    "critique_board",
    "feedback_decision"
  ],
  [
    "aivo.art.6.compare-choices-first",
    "critique_board",
    "compare_before_taste"
  ],
  [
    "aivo.art.6.identify-movement-traits",
    "artwork_context",
    "movement_traits"
  ],
  [
    "aivo.art.6.iterate-three-stages",
    "portfolio_curation",
    "revision_lineage"
  ],
  [
    "aivo.art.6.label-store-work",
    "portfolio_curation",
    "label_retrieval"
  ],
  [
    "aivo.art.6.read-work-context",
    "artwork_context",
    "circumstance"
  ],
  [
    "aivo.art.6.restate-received-critique",
    "critique_board",
    "paraphrase_feedback"
  ],
  [
    "aivo.art.6.risk-and-record",
    "portfolio_curation",
    "trial_prediction"
  ],
  [
    "aivo.art.6.select-best-three",
    "portfolio_curation",
    "selection_criteria"
  ],
  [
    "aivo.art.7.caption-each-piece",
    "portfolio_curation",
    "complete_caption"
  ],
  [
    "aivo.art.7.flag-taste-judgment",
    "critique_board",
    "taste_criterion"
  ],
  [
    "aivo.art.7.notice-whos-missing",
    "artwork_context",
    "representation_limits"
  ],
  [
    "aivo.art.7.reflect-on-meaning",
    "critique_board",
    "midpoint_meaning"
  ],
  [
    "aivo.art.7.score-against-criteria",
    "critique_board",
    "criterion_evidence"
  ],
  [
    "aivo.art.7.set-own-constraints",
    "portfolio_curation",
    "constraint_audit"
  ],
  [
    "aivo.art.7.trace-influence-chain",
    "artwork_context",
    "influence_chain"
  ],
  [
    "aivo.art.8.abstract-with-elements",
    "critique_board",
    "abstract_intention"
  ],
  [
    "aivo.art.8.annotate-elements-mood",
    "critique_board",
    "mood_callouts"
  ],
  [
    "aivo.art.8.compare-growth-yearly",
    "portfolio_curation",
    "growth_comparison"
  ],
  [
    "aivo.art.8.curate-theme-timeline",
    "artwork_context",
    "themed_timeline"
  ],
  [
    "aivo.art.8.facilitate-small-critique",
    "critique_board",
    "facilitate"
  ],
  [
    "aivo.art.8.schedule-backwards-deadline",
    "portfolio_curation",
    "backward_schedule"
  ],
  [
    "aivo.art.8.shift-emotional-register",
    "critique_board",
    "expressive_revision"
  ],
  [
    "aivo.art.8.show-range-sequence",
    "portfolio_curation",
    "range_sequence"
  ],
  [
    "aivo.art.8.weigh-inspiration-appropriation",
    "artwork_context",
    "borrowing_ethics"
  ],
  [
    "aivo.art.8.write-formal-analysis",
    "critique_board",
    "formal_analysis"
  ],
  [
    "aivo.art.9.compare-context-display",
    "artwork_context",
    "display_context"
  ],
  [
    "aivo.art.9.connect-movement-moment",
    "artwork_context",
    "movement_history"
  ],
  [
    "aivo.art.9.critique-own-intent",
    "critique_board",
    "intent_gap"
  ],
  [
    "aivo.art.9.defend-a-reading",
    "critique_board",
    "alternative_reading"
  ],
  [
    "aivo.art.9.diagram-master-principles",
    "critique_board",
    "principle_transfer"
  ],
  [
    "aivo.art.9.draft-artist-statement",
    "portfolio_curation",
    "artist_statement"
  ],
  [
    "aivo.art.9.drill-technique-studies",
    "portfolio_curation",
    "technique_studies"
  ],
  [
    "aivo.art.9.link-works-question",
    "portfolio_curation",
    "guiding_question"
  ],
  [
    "aivo.art.9.organize-by-category",
    "portfolio_curation",
    "category_navigation"
  ],
  [
    "aivo.art.9.write-project-proposal",
    "portfolio_curation",
    "project_proposal"
  ],
  [
    "aivo.art.k.add-second-sitting",
    "portfolio_curation",
    "resume_saved_work"
  ],
  [
    "aivo.art.k.signal-work-done",
    "portfolio_curation",
    "finish_signal"
  ],
  [
    "ncas.arts.depth.1.compare-images",
    "artwork_context",
    "compare_features"
  ],
  [
    "ncas.arts.depth.2.discuss-choices",
    "critique_board",
    "keep_change"
  ],
  [
    "ncas.arts.k2.create.revise",
    "critique_board",
    "targeted_revision"
  ],
  [
    "ncas.arts.k2.present.share",
    "portfolio_curation",
    "privacy_consent"
  ],
  [
    "ncas.arts.k2.respond.connect",
    "critique_board",
    "personal_connection"
  ],
  [
    "ncas.ca.cn10.8",
    "critique_board",
    "personal_connection"
  ],
  [
    "ncas.ca.cn11.12",
    "artwork_context",
    "society_context"
  ],
  [
    "ncas.ca.cr3.7",
    "critique_board",
    "critique_revision"
  ],
  [
    "ncas.ca.pr4.4",
    "portfolio_curation",
    "selection_criteria"
  ],
  [
    "ncas.ca.pr6.9",
    "portfolio_curation",
    "accessible_exhibition"
  ],
  [
    "ncas.ca.re7.6",
    "critique_board",
    "interpretation_evidence"
  ],
  [
    "ncas.ca.re8.10",
    "critique_board",
    "formal_analysis"
  ],
  [
    "ncas.ca.re9.11",
    "critique_board",
    "criterion_evidence"
  ]
] as const;
  expect(pins).toHaveLength(110);
  for (const [id, kind, focus] of pins) { const row = MUSE_TOPIC_MAP.find(r => r.skillId === id)!; expect([row.kind, row.spec.focus]).toEqual([kind, focus]); }
});
