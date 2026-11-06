# K12-2 Wave 2 review flags

**DRAFT.** Provenance: `ai_drafted`. Human reviewer: `null`.

This register lists every skill-table occurrence of `scope_conflict`,
`code_match_content_mismatch`, and `sme_accuracy` in the 26 Wave 2 SME sheets.
The machine-readable [full flag index](wave2-review-flags.json) also includes
access adaptations, grade pins, graph-local roots, inherited sheet-wide
language/proficiency decisions, and other flags, plus
supplementary mentions outside the skill tables. A flag is a request for
human judgment, not evidence of human approval. Each sheet retains the
complete evidence statements, rationale, and independent-review findings.

There are 739 skill-table rows carrying at least one of the three requested flags;
the complete index contains 2151 flagged rows across all flag types.

| Flag | Skill-table occurrences |
|---|---:|
| `code_match_content_mismatch` | 13 |
| `scope_conflict` | 103 |
| `sme_accuracy` | 633 |

A shared skill may appear in both subject sheets. Counts retain those
review contexts rather than silently dropping one namespace or scope decision.

## art · 9-12

Source: [sme-review-art-9-12.md](sme-review-art-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.art.9.fade-atmospheric-depth` | `u.art.aivo.elements-principles.9.fade-atmospheric-depth` | graph_local_entry_point: aivo.art.7.combine-depth-cues in k12w2-art-k-8; prior coordination of multiple distance signals; sme_accuracy: these cues model a chosen hazy scene, not every atmosphere or lighting condition |
| `aivo.art.12.proof-portfolio-color` | `u.art.aivo.color.12.proof-portfolio-color` | accessible_color; sme_accuracy: exact color matching across devices is not guaranteed |

## art · K-8

Source: [sme-review-art.md](sme-review-art.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.art.3.order-art-time` | `u.art.aivo.art-history-culture.3.order-art-time` | sme_accuracy: depicted clothing/tools cannot independently date an artwork; chronology must be verified |
| `aivo.art.7.notice-whos-missing` | `u.art.aivo.art-history-culture.7.notice-whos-missing` | context_sources; sme_accuracy: absence claims are restricted to the examined collection |
| `aivo.art.7.model-within-hue` | `u.art.aivo.color.7.model-within-hue` | sme_accuracy: warm light/cool shadow is a chosen or observed condition, not a universal law |

## coding · 9-12

Source: [sme-review-coding-9-12.md](sme-review-coding-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `csta.3A-AP-15.control-choice` | `u.coding.csta.3a-ap-15` | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.3A-IC-24` | `u.coding.csta.3a-ic-24` | band_scope_sequence_pending, graph_local_entry_point, sme_accuracy |
| `csta.3A-NI-04.network-design` | `u.coding.csta.3a-ni-04` | band_scope_sequence_pending, code_match_content_mismatch, graph_local_entry_point |
| `csta.3B-AP-15.patterns` | `u.coding.csta.3b-ap-15` | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.3B-DA-05` | `u.coding.csta.3b-da-05` | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-IC-26` | `u.coding.csta.3b-ic-26` | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-IC-27` | `u.coding.csta.3b-ic-27` | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-IC-28` | `u.coding.csta.3b-ic-28` | band_scope_sequence_pending, sme_accuracy |

## coding · K-8

Source: [sme-review-coding.md](sme-review-coding.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `csta.1A.AP.8` | `u.coding.csta.1a-ap-08` | band_scope_sequence_pending, scope_conflict |
| `csta.depth.1.DA.05` | `u.coding.csta.1a-da-05` | band_scope_sequence_pending, scope_conflict, graph_local_entry_point, attested_modality_wording, existing_grade_placement |
| `csta.depth.3.AP.08` | `u.coding.csta.1b-ap-08` | band_scope_sequence_pending, scope_conflict |
| `csta.1B-DA-06` | `u.coding.csta.1b-da-06` | band_scope_sequence_pending, scope_conflict, graph_local_entry_point, existing_grade_placement |
| `csta.2-AP-17` | `u.coding.csta.2-ap-17` | band_scope_sequence_pending, scope_conflict, existing_grade_placement |
| `csta.1A-CS-01.software` | `u.coding.csta.1a-cs-01` | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.1A-AP-08.follow` | `u.coding.csta.1a-ap-08` | band_scope_sequence_pending, scope_conflict, graph_local_entry_point |
| `csta.1A-DA-05.file-actions` | `u.coding.csta.1a-da-05` | band_scope_sequence_pending, scope_conflict, graph_local_entry_point |
| `csta.1A-IC-18.privacy` | `u.coding.csta.1a-ic-18` | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.1B-AP-08.revision` | `u.coding.csta.1b-ap-08` | band_scope_sequence_pending, scope_conflict |
| `csta.1B-DA-06.claim` | `u.coding.csta.1b-da-06` | band_scope_sequence_pending, scope_conflict |
| `csta.1B-DA-07` | `u.coding.csta.1b-da-07` | band_scope_sequence_pending, sme_accuracy |
| `csta.1B-IC-18` | `u.coding.csta.1b-ic-18` | band_scope_sequence_pending, sme_accuracy |
| `csta.2-AP-13.decomposition` | `u.coding.csta.2-ap-13` | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.2-AP-16.reuse` | `u.coding.csta.2-ap-16` | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.2-AP-17.repair` | `u.coding.csta.2-ap-17` | band_scope_sequence_pending, scope_conflict |
| `csta.2-NI-06` | `u.coding.csta.2-ni-06` | band_scope_sequence_pending, sme_accuracy |

## engineering · 9-12

Source: [sme-review-engineering-9-12.md](sme-review-engineering-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ngss.HS-ETS1-2` | `u.engineering.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-2` | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-3` | `u.engineering.ngss.hs-ets1-3`, `u.science.ngss.hs-ets1-3` | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-4` | `u.engineering.ngss.hs-ets1-4`, `u.science.ngss.hs-ets1-4` | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-2.stem` | `u.engineering.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-2` | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-3.stem` | `u.engineering.ngss.hs-ets1-3`, `u.science.ngss.hs-ets1-3` | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-4.stem` | `u.engineering.ngss.hs-ets1-4`, `u.science.ngss.hs-ets1-4` | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `aivo.engineering.9.breadboard-from-schematic` | `u.engineering.aivo.circuits.9.breadboard-from-schematic` | graph_local_entry_point, sme_accuracy |
| `aivo.engineering.9.check-power-ratings` | `u.engineering.aivo.circuits.9.check-power-ratings` | sme_accuracy |
| `aivo.engineering.9.graph-capacitor-charge` | `u.engineering.aivo.circuits.9.graph-capacitor-charge` | sme_accuracy |
| `aivo.engineering.9.rank-tensile-strength` | `u.engineering.aivo.structures.9.rank-tensile-strength` | graph_local_entry_point, sme_accuracy |
| `aivo.engineering.9.size-roof-truss` | `u.engineering.aivo.structures.9.size-roof-truss` | sme_accuracy |
| `ngss.HS-ETS1-2.integration` | `u.engineering.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-2` | scope_conflict, cross_subject_coverage, subdomain_namespace_conflict, graph_local_entry_point, band_scope_sequence_pending |
| `ngss.HS-ETS1-3.priorities` | `u.engineering.ngss.hs-ets1-3`, `u.science.ngss.hs-ets1-3` | scope_conflict, cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending |
| `ngss.HS-ETS1-4.system-interactions` | `u.engineering.ngss.hs-ets1-4`, `u.science.ngss.hs-ets1-4` | scope_conflict, cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending |
| `aivo.engineering.10.apply-kirchhoff-laws` | `u.engineering.aivo.circuits.10.apply-kirchhoff-laws` | sme_accuracy |
| `aivo.engineering.10.transistor-as-switch` | `u.engineering.aivo.circuits.10.transistor-as-switch` | sme_accuracy |
| `aivo.engineering.10.apply-safety-factor` | `u.engineering.aivo.structures.10.apply-safety-factor` | sme_accuracy |
| `aivo.engineering.10.compute-column-stress` | `u.engineering.aivo.structures.10.compute-column-stress` | sme_accuracy |
| `aivo.engineering.10.method-of-joints` | `u.engineering.aivo.structures.10.method-of-joints` | sme_accuracy |
| `aivo.engineering.11.read-scope-waveform` | `u.engineering.aivo.circuits.11.read-scope-waveform` | sme_accuracy |
| `aivo.engineering.11.simulate-then-build` | `u.engineering.aivo.circuits.11.simulate-then-build` | sme_accuracy |
| `aivo.engineering.11.verify-gate-truth-tables` | `u.engineering.aivo.circuits.11.verify-gate-truth-tables` | sme_accuracy |
| `aivo.engineering.11.draw-moment-diagrams` | `u.engineering.aivo.structures.11.draw-moment-diagrams` | sme_accuracy |
| `aivo.engineering.11.estimate-environment-loads` | `u.engineering.aivo.structures.11.estimate-environment-loads` | sme_accuracy |
| `aivo.engineering.11.simulate-bridge-designs` | `u.engineering.aivo.structures.11.simulate-bridge-designs` | sme_accuracy |
| `aivo.engineering.12.capstone-electronic-device` | `u.engineering.aivo.circuits.12.capstone-electronic-device` | sme_accuracy |
| `aivo.engineering.12.debug-systematically` | `u.engineering.aivo.circuits.12.debug-systematically` | sme_accuracy |
| `aivo.engineering.12.program-microcontroller-io` | `u.engineering.aivo.circuits.12.program-microcontroller-io` | sme_accuracy |
| `aivo.engineering.12.capstone-structure-build` | `u.engineering.aivo.structures.12.capstone-structure-build` | sme_accuracy |
| `aivo.engineering.12.optimize-weight-strength` | `u.engineering.aivo.structures.12.optimize-weight-strength` | sme_accuracy |

## engineering · K-8

Source: [sme-review-engineering.md](sme-review-engineering.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.engineering.K.pick-steady-base` | `u.engineering.aivo.structures.k.pick-steady-base` | sme_accuracy |
| `aivo.engineering.1.ramp-beats-lifting` | `u.engineering.aivo.simple-machines.1.ramp-beats-lifting` | sme_accuracy |
| `aivo.engineering.1.triangle-vs-square` | `u.engineering.aivo.structures.1.triangle-vs-square` | sme_accuracy |
| `aivo.engineering.2.compare-ramp-steepness` | `u.engineering.aivo.simple-machines.2.compare-ramp-steepness` | sme_accuracy |
| `aivo.engineering.2.raise-with-pulley` | `u.engineering.aivo.simple-machines.2.raise-with-pulley` | sme_accuracy |
| `aivo.engineering.2.test-base-width` | `u.engineering.aivo.structures.2.test-base-width` | sme_accuracy |
| `aivo.engineering.3.sort-conductors` | `u.engineering.aivo.circuits.3.sort-conductors` | sme_accuracy |
| `aivo.engineering.3.measure-ramp-force` | `u.engineering.aivo.simple-machines.3.measure-ramp-force` | sme_accuracy |
| `aivo.engineering.4.halve-pull-pulley` | `u.engineering.aivo.simple-machines.4.halve-pull-pulley` | sme_accuracy |
| `aivo.engineering.4.measure-bracing-gain` | `u.engineering.aivo.structures.4.measure-bracing-gain` | sme_accuracy |
| `aivo.engineering.4.tallest-straw-tower` | `u.engineering.aivo.structures.4.tallest-straw-tower` | sme_accuracy |
| `aivo.engineering.5.test-polarity` | `u.engineering.aivo.circuits.5.test-polarity` | sme_accuracy |
| `aivo.engineering.5.wind-electromagnet` | `u.engineering.aivo.circuits.5.wind-electromagnet` | sme_accuracy |
| `aivo.engineering.5.compute-ramp-advantage` | `u.engineering.aivo.simple-machines.5.compute-ramp-advantage` | sme_accuracy |
| `aivo.engineering.5.show-force-distance-trade` | `u.engineering.aivo.simple-machines.5.show-force-distance-trade` | sme_accuracy |
| `aivo.engineering.5.rank-bridge-types` | `u.engineering.aivo.structures.5.rank-bridge-types` | sme_accuracy |
| `aivo.engineering.6.predict-bulb-brightness` | `u.engineering.aivo.circuits.6.predict-bulb-brightness` | sme_accuracy |
| `aivo.engineering.6.use-multimeter` | `u.engineering.aivo.circuits.6.use-multimeter` | sme_accuracy |
| `aivo.engineering.6.compare-ideal-actual` | `u.engineering.aivo.simple-machines.6.compare-ideal-actual` | sme_accuracy |
| `aivo.engineering.6.compute-ramp-efficiency` | `u.engineering.aivo.simple-machines.6.compute-ramp-efficiency` | sme_accuracy |
| `aivo.engineering.6.label-tension-compression` | `u.engineering.aivo.structures.6.label-tension-compression` | sme_accuracy |
| `aivo.engineering.6.predict-tipping-point` | `u.engineering.aivo.structures.6.predict-tipping-point` | sme_accuracy |
| `aivo.engineering.7.build-voltage-divider` | `u.engineering.aivo.circuits.7.build-voltage-divider` | sme_accuracy |
| `aivo.engineering.7.dim-with-resistance` | `u.engineering.aivo.circuits.7.dim-with-resistance` | sme_accuracy |
| `aivo.engineering.7.verify-ohms-law` | `u.engineering.aivo.circuits.7.verify-ohms-law` | sme_accuracy |
| `aivo.engineering.7.analyze-bicycle-gears` | `u.engineering.aivo.simple-machines.7.analyze-bicycle-gears` | sme_accuracy |
| `aivo.engineering.7.measure-torque-arm` | `u.engineering.aivo.simple-machines.7.measure-torque-arm` | sme_accuracy |
| `aivo.engineering.7.compare-column-sections` | `u.engineering.aivo.structures.7.compare-column-sections` | sme_accuracy |
| `aivo.engineering.7.raise-strength-ratio` | `u.engineering.aivo.structures.7.raise-strength-ratio` | sme_accuracy |
| `aivo.engineering.7.survive-shake-table` | `u.engineering.aivo.structures.7.survive-shake-table` | sme_accuracy |
| `aivo.engineering.8.build-sensor-circuit` | `u.engineering.aivo.circuits.8.build-sensor-circuit` | sme_accuracy |
| `aivo.engineering.8.compute-equivalent-resistance` | `u.engineering.aivo.circuits.8.compute-equivalent-resistance` | sme_accuracy |
| `aivo.engineering.8.size-led-resistor` | `u.engineering.aivo.circuits.8.size-led-resistor` | sme_accuracy |
| `aivo.engineering.8.multiply-stage-advantage` | `u.engineering.aivo.simple-machines.8.multiply-stage-advantage` | sme_accuracy |
| `aivo.engineering.8.sketch-beam-forces` | `u.engineering.aivo.structures.8.sketch-beam-forces` | sme_accuracy |
| `aivo.engineering.8.trace-load-path` | `u.engineering.aivo.structures.8.trace-load-path` | sme_accuracy |

## geography · 9-12

Source: [sme-review-geography-9-12.md](sme-review-geography-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.geography.9.interpret-satellite-image` | `u.geography.aivo.world-in-spatial-terms.9.interpret-satellite-image` | sme_accuracy |
| `aivo.geography.9.critique-regionalization` | `u.geography.aivo.places-regions.9.critique-regionalization` | sme_accuracy |
| `aivo.geography.9.map-cultural-realms` | `u.geography.aivo.places-regions.9.map-cultural-realms` | sme_accuracy |
| `aivo.geography.9.trace-energy-circulation` | `u.geography.aivo.physical-systems.9.trace-energy-circulation` | sme_accuracy, graph_local_entry_point |
| `aivo.geography.9.explain-soil-formation` | `u.geography.aivo.physical-systems.9.explain-soil-formation` | sme_accuracy |
| `aivo.geography.9.analyze-biodiversity-gradient` | `u.geography.aivo.physical-systems.9.analyze-biodiversity-gradient` | sme_accuracy |
| `aivo.geography.9.apply-demographic-transition` | `u.geography.aivo.human-systems.9.apply-demographic-transition` | sme_accuracy, graph_local_entry_point |
| `aivo.geography.9.analyze-boundary-dispute` | `u.geography.aivo.human-systems.9.analyze-boundary-dispute` | sme_accuracy |
| `aivo.geography.9.analyze-exposure-inequity` | `u.geography.aivo.environment-society.9.analyze-exposure-inequity` | sme_accuracy |
| `aivo.geography.9.evaluate-farm-systems` | `u.geography.aivo.environment-society.9.evaluate-farm-systems` | sme_accuracy |
| `aivo.geography.9.explain-commons-problem` | `u.geography.aivo.environment-society.9.explain-commons-problem` | sme_accuracy |
| `aivo.geography.9.apply-models-history` | `u.geography.aivo.uses-of-geography.9.apply-models-history` | sme_accuracy |
| `aivo.geography.10.apply-buffer-analysis` | `u.geography.aivo.world-in-spatial-terms.10.apply-buffer-analysis` | sme_accuracy |
| `aivo.geography.10.analyze-supranational-region` | `u.geography.aivo.places-regions.10.analyze-supranational-region` | sme_accuracy |
| `aivo.geography.10.probe-region-averages` | `u.geography.aivo.places-regions.10.probe-region-averages` | sme_accuracy |
| `aivo.geography.10.analyze-coastal-processes` | `u.geography.aivo.physical-systems.10.analyze-coastal-processes` | sme_accuracy |
| `aivo.geography.10.diagram-cycle-coupling` | `u.geography.aivo.physical-systems.10.diagram-cycle-coupling` | sme_accuracy |
| `aivo.geography.10.explain-enso-effects` | `u.geography.aivo.physical-systems.10.explain-enso-effects` | sme_accuracy |
| `aivo.geography.10.analyze-trade-chokepoints` | `u.geography.aivo.human-systems.10.analyze-trade-chokepoints` | sme_accuracy |
| `aivo.geography.10.compare-urban-models` | `u.geography.aivo.human-systems.10.compare-urban-models` | sme_accuracy |
| `aivo.geography.10.project-population-change` | `u.geography.aivo.human-systems.10.project-population-change` | sme_accuracy |
| `aivo.geography.10.analyze-resource-dependence` | `u.geography.aivo.environment-society.10.analyze-resource-dependence` | sme_accuracy |
| `aivo.geography.10.classify-adapt-mitigate` | `u.geography.aivo.environment-society.10.classify-adapt-mitigate` | sme_accuracy |
| `aivo.geography.10.evaluate-coastal-defense` | `u.geography.aivo.environment-society.10.evaluate-coastal-defense` | sme_accuracy |
| `aivo.geography.10.evaluate-policy-spatially` | `u.geography.aivo.uses-of-geography.10.evaluate-policy-spatially` | sme_accuracy |
| `aivo.geography.10.run-site-selection` | `u.geography.aivo.uses-of-geography.10.run-site-selection` | sme_accuracy |
| `aivo.geography.11.join-attribute-data` | `u.geography.aivo.world-in-spatial-terms.11.join-attribute-data` | sme_accuracy |
| `aivo.geography.11.weight-site-criteria` | `u.geography.aivo.world-in-spatial-terms.11.weight-site-criteria` | sme_accuracy |
| `aivo.geography.11.diagram-regional-linkages` | `u.geography.aivo.places-regions.11.diagram-regional-linkages` | sme_accuracy |
| `aivo.geography.11.analyze-feedback-loops` | `u.geography.aivo.physical-systems.11.analyze-feedback-loops` | sme_accuracy |
| `aivo.geography.11.evaluate-climate-evidence` | `u.geography.aivo.physical-systems.11.evaluate-climate-evidence` | sme_accuracy |
| `aivo.geography.11.model-hazard-risk` | `u.geography.aivo.physical-systems.11.model-hazard-risk` | sme_accuracy |
| `aivo.geography.11.analyze-urban-change` | `u.geography.aivo.human-systems.11.analyze-urban-change` | sme_accuracy |
| `aivo.geography.11.assess-resource-geopolitics` | `u.geography.aivo.human-systems.11.assess-resource-geopolitics` | sme_accuracy |
| `aivo.geography.11.evaluate-migration-policy` | `u.geography.aivo.human-systems.11.evaluate-migration-policy` | sme_accuracy |
| `aivo.geography.11.audit-sustainability-claims` | `u.geography.aivo.environment-society.11.audit-sustainability-claims` | sme_accuracy |
| `aivo.geography.11.model-land-scenarios` | `u.geography.aivo.environment-society.11.model-land-scenarios` | sme_accuracy |
| `aivo.geography.11.run-cost-benefit` | `u.geography.aivo.environment-society.11.run-cost-benefit` | sme_accuracy |
| `aivo.geography.11.critique-published-forecast` | `u.geography.aivo.uses-of-geography.11.critique-published-forecast` | sme_accuracy |
| `aivo.geography.11.test-historical-whatif` | `u.geography.aivo.uses-of-geography.11.test-historical-whatif` | sme_accuracy |
| `aivo.geography.12.assess-data-quality` | `u.geography.aivo.world-in-spatial-terms.12.assess-data-quality` | sme_accuracy |
| `aivo.geography.12.design-gis-workflow` | `u.geography.aivo.world-in-spatial-terms.12.design-gis-workflow` | sme_accuracy |
| `aivo.geography.12.construct-own-regions` | `u.geography.aivo.places-regions.12.construct-own-regions` | sme_accuracy |
| `aivo.geography.12.forecast-region-futures` | `u.geography.aivo.places-regions.12.forecast-region-futures` | sme_accuracy |
| `aivo.geography.12.critique-model-forecast` | `u.geography.aivo.physical-systems.12.critique-model-forecast` | sme_accuracy |
| `aivo.geography.12.defend-risk-argument` | `u.geography.aivo.physical-systems.12.defend-risk-argument` | sme_accuracy |
| `aivo.geography.12.synthesize-region-systems` | `u.geography.aivo.physical-systems.12.synthesize-region-systems` | sme_accuracy |
| `aivo.geography.12.critique-development-indicators` | `u.geography.aivo.human-systems.12.critique-development-indicators` | sme_accuracy |
| `aivo.geography.12.forecast-urban-futures` | `u.geography.aivo.human-systems.12.forecast-urban-futures` | sme_accuracy |
| `aivo.geography.12.judge-cooperation-case` | `u.geography.aivo.human-systems.12.judge-cooperation-case` | sme_accuracy |
| `aivo.geography.12.design-sustainability-plan` | `u.geography.aivo.environment-society.12.design-sustainability-plan` | sme_accuracy |
| `aivo.geography.12.evaluate-global-agreement` | `u.geography.aivo.environment-society.12.evaluate-global-agreement` | sme_accuracy |
| `aivo.geography.12.weigh-geospatial-ethics` | `u.geography.aivo.uses-of-geography.12.weigh-geospatial-ethics` | sme_accuracy |

## geography · K-8

Source: [sme-review-geography.md](sme-review-geography.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.geography.K.sort-hot-cold-places` | `u.geography.aivo.physical-systems.k.sort-hot-cold-places` | sme_accuracy |
| `aivo.geography.1.match-season-changes` | `u.geography.aivo.physical-systems.1.match-season-changes` | sme_accuracy |
| `aivo.geography.2.sequence-water-cycle` | `u.geography.aivo.physical-systems.2.sequence-water-cycle` | sme_accuracy |
| `aivo.geography.3.compare-map-globe` | `u.geography.aivo.world-in-spatial-terms.3.compare-map-globe` | sme_accuracy |
| `aivo.geography.3.compare-two-biomes` | `u.geography.aivo.physical-systems.3.compare-two-biomes` | sme_accuracy |
| `aivo.geography.3.explain-river-shaping` | `u.geography.aivo.physical-systems.3.explain-river-shaping` | sme_accuracy |
| `aivo.geography.3.trace-culture-sharing` | `u.geography.aivo.human-systems.3.trace-culture-sharing` | sme_accuracy |
| `aivo.geography.3.explain-dam-changes` | `u.geography.aivo.environment-society.3.explain-dam-changes` | sme_accuracy |
| `aivo.geography.3.match-homes-climate` | `u.geography.aivo.environment-society.3.match-homes-climate` | sme_accuracy |
| `aivo.geography.3.sort-renewable-nonrenewable` | `u.geography.aivo.environment-society.3.sort-renewable-nonrenewable` | sme_accuracy |
| `aivo.geography.4.name-hemispheres` | `u.geography.aivo.world-in-spatial-terms.4.name-hemispheres` | sme_accuracy |
| `aivo.geography.4.describe-cultural-region` | `u.geography.aivo.places-regions.4.describe-cultural-region` | sme_accuracy |
| `aivo.geography.4.link-climate-foodweb` | `u.geography.aivo.physical-systems.4.link-climate-foodweb` | sme_accuracy |
| `aivo.geography.4.map-quake-volcano-pattern` | `u.geography.aivo.physical-systems.4.map-quake-volcano-pattern` | sme_accuracy |
| `aivo.geography.4.trace-watershed-drainage` | `u.geography.aivo.physical-systems.4.trace-watershed-drainage` | sme_accuracy |
| `aivo.geography.4.map-settlement-growth` | `u.geography.aivo.human-systems.4.map-settlement-growth` | sme_accuracy |
| `aivo.geography.4.read-population-map` | `u.geography.aivo.human-systems.4.read-population-map` | sme_accuracy |
| `aivo.geography.4.link-trees-erosion` | `u.geography.aivo.environment-society.4.link-trees-erosion` | sme_accuracy |
| `aivo.geography.4.make-hazard-plan` | `u.geography.aivo.environment-society.4.make-hazard-plan` | sme_accuracy |
| `aivo.geography.4.explain-settlement-sites` | `u.geography.aivo.uses-of-geography.4.explain-settlement-sites` | sme_accuracy |
| `aivo.geography.5.locate-world-regions` | `u.geography.aivo.places-regions.5.locate-world-regions` | sme_accuracy |
| `aivo.geography.5.classify-earth-processes` | `u.geography.aivo.physical-systems.5.classify-earth-processes` | sme_accuracy |
| `aivo.geography.5.relate-latitude-climate` | `u.geography.aivo.physical-systems.5.relate-latitude-climate` | sme_accuracy |
| `aivo.geography.5.trace-ocean-currents` | `u.geography.aivo.physical-systems.5.trace-ocean-currents` | sme_accuracy |
| `aivo.geography.5.compare-immigration-waves` | `u.geography.aivo.human-systems.5.compare-immigration-waves` | sme_accuracy |
| `aivo.geography.5.track-cultural-diffusion` | `u.geography.aivo.human-systems.5.track-cultural-diffusion` | sme_accuracy |
| `aivo.geography.5.describe-land-reclamation` | `u.geography.aivo.environment-society.5.describe-land-reclamation` | sme_accuracy |
| `aivo.geography.5.weigh-farming-impacts` | `u.geography.aivo.environment-society.5.weigh-farming-impacts` | sme_accuracy |
| `aivo.geography.6.compare-projections` | `u.geography.aivo.world-in-spatial-terms.6.compare-projections` | sme_accuracy |
| `aivo.geography.6.read-density-map` | `u.geography.aivo.world-in-spatial-terms.6.read-density-map` | sme_accuracy |
| `aivo.geography.6.track-boundary-change` | `u.geography.aivo.places-regions.6.track-boundary-change` | sme_accuracy |
| `aivo.geography.6.explain-biome-location` | `u.geography.aivo.physical-systems.6.explain-biome-location` | sme_accuracy |
| `aivo.geography.6.link-plates-landforms` | `u.geography.aivo.physical-systems.6.link-plates-landforms` | sme_accuracy |
| `aivo.geography.6.analyze-migration-case` | `u.geography.aivo.human-systems.6.analyze-migration-case` | sme_accuracy |
| `aivo.geography.6.calculate-population-density` | `u.geography.aivo.human-systems.6.calculate-population-density` | sme_accuracy |
| `aivo.geography.6.apply-carrying-capacity` | `u.geography.aivo.environment-society.6.apply-carrying-capacity` | sme_accuracy |
| `aivo.geography.6.compare-arid-adaptations` | `u.geography.aivo.environment-society.6.compare-arid-adaptations` | sme_accuracy |
| `aivo.geography.7.explain-gps-location` | `u.geography.aivo.world-in-spatial-terms.7.explain-gps-location` | sme_accuracy |
| `aivo.geography.7.match-map-purpose` | `u.geography.aivo.world-in-spatial-terms.7.match-map-purpose` | sme_accuracy |
| `aivo.geography.7.compare-regions-data` | `u.geography.aivo.places-regions.7.compare-regions-data` | sme_accuracy |
| `aivo.geography.7.explain-regional-identity` | `u.geography.aivo.places-regions.7.explain-regional-identity` | sme_accuracy |
| `aivo.geography.7.analyze-river-system` | `u.geography.aivo.physical-systems.7.analyze-river-system` | sme_accuracy |
| `aivo.geography.7.explain-storm-formation` | `u.geography.aivo.physical-systems.7.explain-storm-formation` | sme_accuracy |
| `aivo.geography.7.predict-ecosystem-cascade` | `u.geography.aivo.physical-systems.7.predict-ecosystem-cascade` | sme_accuracy |
| `aivo.geography.7.compare-urbanization-rates` | `u.geography.aivo.human-systems.7.compare-urbanization-rates` | sme_accuracy |
| `aivo.geography.7.read-population-pyramid` | `u.geography.aivo.human-systems.7.read-population-pyramid` | sme_accuracy |
| `aivo.geography.7.analyze-water-scarcity` | `u.geography.aivo.environment-society.7.analyze-water-scarcity` | sme_accuracy |
| `aivo.geography.7.compare-energy-choices` | `u.geography.aivo.environment-society.7.compare-energy-choices` | sme_accuracy |
| `aivo.geography.7.analyze-border-change` | `u.geography.aivo.uses-of-geography.7.analyze-border-change` | sme_accuracy |
| `aivo.geography.7.evaluate-siting-decision` | `u.geography.aivo.uses-of-geography.7.evaluate-siting-decision` | sme_accuracy |
| `aivo.geography.8.build-thematic-map` | `u.geography.aivo.world-in-spatial-terms.8.build-thematic-map` | sme_accuracy |
| `aivo.geography.8.compare-territory-views` | `u.geography.aivo.places-regions.8.compare-territory-views` | sme_accuracy |
| `aivo.geography.8.analyze-hazard-patterns` | `u.geography.aivo.physical-systems.8.analyze-hazard-patterns` | sme_accuracy |
| `aivo.geography.8.compare-climate-controls` | `u.geography.aivo.physical-systems.8.compare-climate-controls` | sme_accuracy |
| `aivo.geography.8.model-monsoon-cycle` | `u.geography.aivo.physical-systems.8.model-monsoon-cycle` | sme_accuracy |
| `aivo.geography.8.map-migration-flows` | `u.geography.aivo.human-systems.8.map-migration-flows` | sme_accuracy |
| `aivo.geography.8.read-cultural-landscape` | `u.geography.aivo.human-systems.8.read-cultural-landscape` | sme_accuracy |
| `aivo.geography.8.analyze-impact-data` | `u.geography.aivo.environment-society.8.analyze-impact-data` | sme_accuracy |
| `aivo.geography.8.assess-technology-limits` | `u.geography.aivo.environment-society.8.assess-technology-limits` | sme_accuracy |
| `aivo.geography.8.compare-footprints` | `u.geography.aivo.environment-society.8.compare-footprints` | sme_accuracy |

## life · 9-12

Source: [sme-review-life-9-12.md](sme-review-life-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.life.9.find-local-services` | `u.life.aivo.community-access.9.find-local-services` | graph_local_entry_point; graph_local_external_foundations; sme_accuracy. External foundations: aivo.life.8.sign-up-program and aivo.life.7.plan-transit-app; these live in the K–8 graph and are not linked across graphs. |
| `aivo.life.9.handle-missed-bus` | `u.life.aivo.community-access.9.handle-missed-bus` | access_supports_preserved; sme_accuracy |
| `aivo.life.9.travel-rehearsed-route` | `u.life.aivo.community-access.9.travel-rehearsed-route` | access_supports_preserved; sme_accuracy. Travel independence means learner-directed participation with necessary support; actual solo travel requires the individualized authorization/safety plan. |
| `aivo.life.9.cook-full-dinner` | `u.life.aivo.daily-living.9.cook-full-dinner` | access_supports_preserved; graph_local_entry_point; graph_local_external_foundations; no_timed_pressure; sme_accuracy. External foundations: aivo.life.8.cook-two-dish-meal and aivo.life.8.full-kitchen-cleanup. Meeting a clock deadline is not a speed assessment; individual assistance and food plans remain in place. |
| `aivo.life.9.read-otc-label` | `u.life.aivo.daily-living.9.read-otc-label` | graph_local_entry_point; graph_local_external_foundations; safety_scope_adaptation; sme_accuracy. External foundations: aivo.life.6.follow-label-warnings and aivo.life.3.medicine-safety-rules. This is label literacy for a fictional adult, never a dose recommendation for a grade-9 learner; no ingestion occurs. |
| `aivo.life.9.weekly-cleaning-schedule` | `u.life.aivo.daily-living.9.weekly-cleaning-schedule` | access_supports_preserved; graph_local_entry_point; graph_local_external_foundations; longitudinal_evidence; sme_accuracy. External foundations: aivo.life.4.weekly-chore-chart and aivo.life.8.full-kitchen-cleanup in k12w2-life-k-8 establish repeated chores and safe cleanup. Preparing a full dinner is not a prerequisite for a cleaning schedule. Cleaning products/equipment follow verified labels; actual household access is not required. |
| `aivo.life.9.digital-school-tools` | `u.life.aivo.digital-life.9.digital-school-tools` | assessment_privacy_choice; graph_local_entry_point; graph_local_external_foundations; sme_accuracy. External foundations: aivo.life.5.organize-digital-files, aivo.life.6.keep-personal-calendar and aivo.life.8.enable-two-factor. |
| `aivo.life.9.review-app-permissions` | `u.life.aivo.digital-life.9.review-app-permissions` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.9.spot-online-money-traps` | `u.life.aivo.digital-life.9.spot-online-money-traps` | external_math_foundation; sme_accuracy. No actual purchase, gambling or account subscription is initiated. |
| `aivo.life.9.banking-app-practice` | `u.life.aivo.money.9.banking-app-practice` | assessment_privacy_choice; sme_accuracy. No real login, transfer or financial account modification occurs. |
| `aivo.life.9.read-pay-stub` | `u.life.aivo.money.9.read-pay-stub` | external_math_foundation; graph_local_entry_point; graph_local_external_foundations; sme_accuracy. External foundations: aivo.life.8.keep-running-balance and aivo.life.7.monthly-budget-allowance; deduction types vary by jurisdiction and employment arrangement. |
| `aivo.life.9.carry-emergency-card` | `u.life.aivo.safety.9.carry-emergency-card` | assessment_privacy_choice; graph_local_entry_point; graph_local_external_foundations; sme_accuracy. External foundations: aivo.life.3.family-emergency-plan and aivo.life.8.privacy-of-information. Do not collect a learner’s actual medical record or require public disclosure. |
| `aivo.life.9.rehearse-exit-strategies` | `u.life.aivo.safety.9.rehearse-exit-strategies` | autonomy_access; sme_accuracy |
| `aivo.life.9.workplace-safety-basics` | `u.life.aivo.safety.9.workplace-safety-basics` | graph_local_entry_point; graph_local_external_foundations; safety_scope_adaptation; sme_accuracy. External foundations: aivo.life.6.follow-label-warnings and aivo.life.7.workplace-communication; no live unguarded equipment or hazardous exposure is introduced. |
| `aivo.life.9.co-lead-iep` | `u.life.aivo.self-advocacy.9.co-lead-iep` | assessment_privacy_choice; autonomy_access; sme_accuracy. Actual meeting roles follow the current plan; the learner may use a chosen communication partner without losing authorship of the decisions. |
| `aivo.life.9.explain-iep-504` | `u.life.aivo.self-advocacy.9.explain-iep-504` | scope_adaptation_owner_pending; sme_accuracy. Section 504 is not limited to minor accommodations; eligible services can include special education and related aids. IDEA eligibility and 504 eligibility differ, and an IDEA-compliant IEP can satisfy Section 504 FAPE without a duplicate plan. Current official guidance and individual school-team review control the example. |
| `aivo.life.9.job-sampling-sessions` | `u.life.aivo.vocational-skills.9.job-sampling-sessions` | access_supports_preserved; longitudinal_evidence; no_timed_pressure; sme_accuracy. A single imagined scenario does not count as two completed work sessions; age-appropriate placement and supervision must be verified. |
| `aivo.life.10.navigate-multi-floor` | `u.life.aivo.community-access.10.navigate-multi-floor` | access_supports_preserved; sme_accuracy |
| `aivo.life.10.plan-unfamiliar-trip` | `u.life.aivo.community-access.10.plan-unfamiliar-trip` | access_supports_preserved; sme_accuracy. A map exercise alone does not establish successful real travel; required supervision is retained. |
| `aivo.life.10.service-desk-errands` | `u.life.aivo.community-access.10.service-desk-errands` | assessment_privacy_choice; sme_accuracy. Actual pharmacy pickup eligibility, identity checks and retailer return rules require verification; no real medication or financial transaction occurs. |
| `aivo.life.10.book-own-appointment` | `u.life.aivo.daily-living.10.book-own-appointment` | assessment_privacy_choice; sme_accuracy. No actual appointment is booked; consent, eligibility and medical triage remain with the appropriate real-world process. |
| `aivo.life.10.laundry-care-tags` | `u.life.aivo.daily-living.10.laundry-care-tags` | access_supports_preserved; sme_accuracy. Products and appliances follow their labels; inaccessible fine-motor actions can be directed without claiming unsupported operation. |
| `aivo.life.10.meals-within-budget` | `u.life.aivo.daily-living.10.meals-within-budget` | access_supports_preserved; external_math_foundation; sme_accuracy |
| `aivo.life.10.buy-online-safely` | `u.life.aivo.digital-life.10.buy-online-safely` | assessment_privacy_choice; sme_accuracy. HTTPS alone does not prove seller legitimacy; no real order or payment is submitted. |
| `aivo.life.10.clean-public-profiles` | `u.life.aivo.digital-life.10.clean-public-profiles` | assessment_privacy_choice; autonomy_access; sme_accuracy. Do not require identity masking or treating an employer’s possible prejudice as the learner’s fault; no real profile is changed during assessment. |
| `aivo.life.10.cost-of-living-month` | `u.life.aivo.money.10.cost-of-living-month` | assessment_privacy_choice; external_math_foundation; sme_accuracy |
| `aivo.life.10.debit-versus-credit` | `u.life.aivo.money.10.debit-versus-credit` | external_math_foundation; sme_accuracy. Do not invent an APR or imply simple interest describes every card’s billing method; all scenario assumptions must be explicit. |
| `aivo.life.10.pay-bill-on-time` | `u.life.aivo.money.10.pay-bill-on-time` | assessment_privacy_choice; no_timed_pressure; sme_accuracy. Due dates support planning rather than timed testing; no real money moves and a confirmation alone is not assumed to prove final settlement. |
| `aivo.life.10.medication-safety-own` | `u.life.aivo.safety.10.medication-safety-own` | assessment_privacy_choice; safety_scope_adaptation; sme_accuracy. Do not change medication, doses or schedules; actual administration remains under the learner’s approved care and support plan. |
| `aivo.life.10.refuse-pressure-sales` | `u.life.aivo.safety.10.refuse-pressure-sales` | autonomy_access; sme_accuracy |
| `aivo.life.10.transport-safety-habits` | `u.life.aivo.safety.10.transport-safety-habits` | access_supports_preserved; sme_accuracy. Local transport rules, provider age requirements and individual restraint guidance must be checked; night-plan sharing is consented and does not guarantee safety. |
| `aivo.life.10.lead-own-meeting` | `u.life.aivo.self-advocacy.10.lead-own-meeting` | assessment_privacy_choice; autonomy_access; sme_accuracy |
| `aivo.life.10.request-outside-accommodations` | `u.life.aivo.self-advocacy.10.request-outside-accommodations` | assessment_privacy_choice; autonomy_access; sme_accuracy |
| `aivo.life.10.complete-job-application` | `u.life.aivo.vocational-skills.10.complete-job-application` | assessment_privacy_choice; sme_accuracy. No real application or contact message is submitted; age and work-eligibility questions follow the verified local process. |
| `aivo.life.10.workplace-problem-solving` | `u.life.aivo.vocational-skills.10.workplace-problem-solving` | autonomy_access; no_timed_pressure; sme_accuracy |
| `aivo.life.11.adult-service-visit` | `u.life.aivo.community-access.11.adult-service-visit` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.11.attend-appointment-solo` | `u.life.aivo.community-access.11.attend-appointment-solo` | access_supports_preserved; no_timed_pressure; sme_accuracy. Learner direction does not require withdrawing assistance; simulation does not establish real solo attendance, and arrival planning is not a timed performance test. |
| `aivo.life.11.compare-commute-options` | `u.life.aivo.community-access.11.compare-commute-options` | external_math_foundation; sme_accuracy |
| `aivo.life.11.batch-cook-store` | `u.life.aivo.daily-living.11.batch-cook-store` | access_supports_preserved; sme_accuracy. Dates alone do not establish safety; actual temperature, cooling and storage requirements must come from current approved food guidance. |
| `aivo.life.11.monthly-deep-clean` | `u.life.aivo.daily-living.11.monthly-deep-clean` | access_supports_preserved; sme_accuracy |
| `aivo.life.11.weekly-med-organizer` | `u.life.aivo.daily-living.11.weekly-med-organizer` | assessment_privacy_choice; safety_scope_adaptation; sme_accuracy. No actual medicine is handled or moved; storage suitability, schedule and any discrepancy require pharmacist/clinician guidance, and learner-directed assistance remains available. |
| `aivo.life.11.compare-news-sources` | `u.life.aivo.digital-life.11.compare-news-sources` | sme_accuracy |
| `aivo.life.11.manage-adult-portals` | `u.life.aivo.digital-life.11.manage-adult-portals` | assessment_privacy_choice; sme_accuracy. No actual account is created, private record opened or recovery credential collected; age and authorized-proxy rules vary by provider. |
| `aivo.life.11.video-call-etiquette` | `u.life.aivo.digital-life.11.video-call-etiquette` | access_supports_preserved; assessment_privacy_choice; sme_accuracy. Camera use is agreed with the purpose and access needs; eye contact and a particular background are not universal requirements. |
| `aivo.life.11.automate-recurring-bills` | `u.life.aivo.money.11.automate-recurring-bills` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.11.compare-credit-offers` | `u.life.aivo.money.11.compare-credit-offers` | external_math_foundation; sme_accuracy. APR treatment differs across products; do not double-count fees already included in a defined measure or compare unlike terms as if the result were universal. |
| `aivo.life.11.home-emergency-response` | `u.life.aivo.safety.11.home-emergency-response` | safety_scope_adaptation; sme_accuracy. Use only harmless scenarios; never operate switches or seek a leak when the verified gas protocol requires leaving, and do not attempt electrical or gas repairs. |
| `aivo.life.11.match-care-level` | `u.life.aivo.safety.11.match-care-level` | safety_scope_adaptation; sme_accuracy. This assesses use of verified guidance, not diagnosis or independent triage; scenario materials must not delay emergency response or replace the learner’s care plan. |
| `aivo.life.11.outing-safety-plan` | `u.life.aivo.safety.11.outing-safety-plan` | assessment_privacy_choice; autonomy_access; sme_accuracy. Sharing location is a chosen safety support, not continuous surveillance or a guarantee against harm. |
| `aivo.life.11.age-of-majority` | `u.life.aivo.self-advocacy.11.age-of-majority` | scope_adaptation_owner_pending; sme_accuracy. Majority ages and rights-transfer rules vary; do not assume age 18 controls every decision, or that disability automatically removes decision-making rights. |
| `aivo.life.11.push-back-provider` | `u.life.aivo.self-advocacy.11.push-back-provider` | autonomy_access; sme_accuracy |
| `aivo.life.11.decision-support-options` | `u.life.aivo.transition.11.decision-support-options` | scope_adaptation_owner_pending; sme_accuracy. These are legally distinct and jurisdiction-dependent; no option is assumed necessary because of a diagnosis, and no document is executed. |
| `aivo.life.11.explore-postsecondary-options` | `u.life.aivo.transition.11.explore-postsecondary-options` | access_supports_preserved; longitudinal_evidence; sme_accuracy. A directory search alone is not recorded as a tour; distinguish a virtual visit from real attendance. |
| `aivo.life.11.gather-id-documents` | `u.life.aivo.transition.11.gather-id-documents` | assessment_privacy_choice; sme_accuracy. Required documents, age/consent rules and replacement procedures vary; no real application is submitted. |
| `aivo.life.11.internship-goals` | `u.life.aivo.vocational-skills.11.internship-goals` | access_supports_preserved; longitudinal_evidence; no_timed_pressure; sme_accuracy |
| `aivo.life.11.use-job-accommodations` | `u.life.aivo.vocational-skills.11.use-job-accommodations` | access_supports_preserved; autonomy_access; sme_accuracy |
| `aivo.life.12.commute-two-weeks` | `u.life.aivo.community-access.12.commute-two-weeks` | access_supports_preserved; longitudinal_evidence; no_timed_pressure; sme_accuracy. Necessary supervision, mobility support and AAC remain available; the record must not claim unaided travel merely because the learner directs the plan. |
| `aivo.life.12.personal-community-directory` | `u.life.aivo.community-access.12.personal-community-directory` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.12.use-membership-independently` | `u.life.aivo.community-access.12.use-membership-independently` | access_supports_preserved; assessment_privacy_choice; sme_accuracy. No actual registration, payment or external submission occurs without separate authorization; independence means learner direction with needed supports. |
| `aivo.life.12.home-maintenance-log` | `u.life.aivo.daily-living.12.home-maintenance-log` | scope_adaptation_owner_pending; safety_scope_adaptation; sme_accuracy. No live breaker reset, energized repair or unsupported ladder work is required. The literal universe task is adapted for controlled instruction and needs human safety-scope review. |
| `aivo.life.12.judge-food-safety` | `u.life.aivo.daily-living.12.judge-food-safety` | safety_scope_adaptation; sme_accuracy. Never taste questionable food; product-specific dates and storage limits require verified current guidance. |
| `aivo.life.12.organize-digital-records` | `u.life.aivo.digital-life.12.organize-digital-records` | assessment_privacy_choice; sme_accuracy. Documents and credentials need different storage controls; do not collect actual IDs, passwords or recovery secrets. |
| `aivo.life.12.set-tech-boundaries` | `u.life.aivo.digital-life.12.set-tech-boundaries` | access_supports_preserved; autonomy_access; no_timed_pressure; sme_accuracy. Driving is hypothetical unless separately authorized and age-eligible; do not disable communication, medical alerts or required assistive technology. |
| `aivo.life.12.use-ai-tools-carefully` | `u.life.aivo.digital-life.12.use-ai-tools-carefully` | assessment_privacy_choice; sme_accuracy. Current tool terms and school/work policies must be checked; no actual private record is submitted to an AI service. |
| `aivo.life.12.emergency-savings-plan` | `u.life.aivo.money.12.emergency-savings-plan` | assessment_privacy_choice; external_math_foundation; sme_accuracy. The one-month target follows this scope rather than a universal financial recommendation; avoid claiming eligibility effects without current program-specific guidance. |
| `aivo.life.12.manage-account-term` | `u.life.aivo.money.12.manage-account-term` | assessment_privacy_choice; longitudinal_evidence; sme_accuracy. Fictional multi-month data demonstrates reconciliation, not actual term-long management of the learner’s money. |
| `aivo.life.12.practice-tax-return` | `u.life.aivo.money.12.practice-tax-return` | assessment_privacy_choice; external_math_foundation; sme_accuracy. Tax year, filing status, dependency, eligibility and additional schedules must be verified; a one-W-2 scenario does not imply every real learner has a simple return. |
| `aivo.life.12.authority-interaction-scripts` | `u.life.aivo.safety.12.authority-interaction-scripts` | autonomy_access; safety_scope_adaptation; sme_accuracy. Calm appearance, speech, eye contact and specific body positions are not success criteria; legal duties vary and a support-person request does not guarantee immediate access. No real authority contact occurs. |
| `aivo.life.12.home-safety-walkthrough` | `u.life.aivo.safety.12.home-safety-walkthrough` | access_supports_preserved; sme_accuracy. Do not handle live electrical faults, move essential access equipment out of reach or expose the learner to real hazards to test recognition. |
| `aivo.life.12.independent-living-safety-plan` | `u.life.aivo.safety.12.independent-living-safety-plan` | assessment_privacy_choice; autonomy_access; sme_accuracy |
| `aivo.life.12.find-advocacy-groups` | `u.life.aivo.self-advocacy.12.find-advocacy-groups` | assessment_privacy_choice; autonomy_access; sme_accuracy |
| `aivo.life.12.apply-postsecondary` | `u.life.aivo.transition.12.apply-postsecondary` | assessment_privacy_choice; no_timed_pressure; sme_accuracy. This drafting task does not submit an application or incur a fee; deadlines guide planning and allow documented support. |
| `aivo.life.12.benefits-awareness` | `u.life.aivo.transition.12.benefits-awareness` | scope_adaptation_owner_pending; sme_accuracy. Do not promise qualification or equate these programs; rules vary by age, circumstances and state, and no benefits application is submitted. |
| `aivo.life.12.independent-living-trial` | `u.life.aivo.transition.12.independent-living-trial` | access_supports_preserved; autonomy_access; longitudinal_evidence; sme_accuracy. Do not remove necessary support to test independence or require an overnight stay; the authorized plan and learner choice determine the safe format. |
| `aivo.life.12.hold-position-semester` | `u.life.aivo.vocational-skills.12.hold-position-semester` | access_supports_preserved; longitudinal_evidence; no_timed_pressure; sme_accuracy. Placement legality, supervision, consent and agreed accommodations require verification; success does not require speed, perfect attendance despite disability or unpaid unsuitable labor. |
| `aivo.life.12.maintain-work-portfolio` | `u.life.aivo.vocational-skills.12.maintain-work-portfolio` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.12.manage-work-logistics` | `u.life.aivo.vocational-skills.12.manage-work-logistics` | assessment_privacy_choice; no_timed_pressure; sme_accuracy. Labor, overtime and break rules vary; use verified scenario rules and do not send an actual request or alter payroll. |

## life · K-8

Source: [sme-review-life.md](sme-review-life.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.life.K.match-helper-place` | `u.life.aivo.community-access.k.match-helper-place` | foundational_entry_point; sme_accuracy. Photographs and role descriptions need local verification; a uniform alone does not establish that someone is safe to approach. |
| `aivo.life.K.stop-at-signal` | `u.life.aivo.community-access.k.stop-at-signal` | foundational_entry_point; sme_accuracy. Assessment uses simulated boundaries and a verified supervision plan, not exposure to traffic or water. |
| `aivo.life.K.eat-with-utensils` | `u.life.aivo.daily-living.k.eat-with-utensils` | access_supports_preserved; foundational_entry_point; sme_accuracy. Follow individual feeding/allergy plans; do not use food tasks that conflict with swallowing or sensory needs. |
| `aivo.life.K.wash-dry-hands-routine` | `u.life.aivo.daily-living.k.wash-dry-hands-routine` | access_supports_preserved; foundational_entry_point; sme_accuracy. CDC’s handwashing sequence and appropriate scrub duration inform later materials; supports must preserve hygiene rather than impose speed scoring. |
| `aivo.life.K.avoid-danger-labels` | `u.life.aivo.safety.k.avoid-danger-labels` | foundational_entry_point; sme_accuracy. Deliberate opening for safety; accessible tools, safe simulation and learner-directed assistance are available. |
| `aivo.life.K.fire-drill-routine` | `u.life.aivo.safety.k.fire-drill-routine` | sme_accuracy. Local evacuation and individual assistance plans control the drill; speed, noise tolerance and unaided mobility are not scored. |
| `aivo.life.1.read-community-symbols` | `u.life.aivo.community-access.1.read-community-symbols` | sme_accuracy |
| `aivo.life.1.brush-teeth-timer` | `u.life.aivo.daily-living.1.brush-teeth-timer` | access_supports_preserved; sme_accuracy. ADA guidance informs technique. A health-duration cue is not a speed/endurance test; individual dental and sensory support plans govern actual care. |
| `aivo.life.1.ask-before-tapping` | `u.life.aivo.digital-life.1.ask-before-tapping` | sme_accuracy |
| `aivo.life.1.cross-street-steps` | `u.life.aivo.safety.1.cross-street-steps` | safety_scope_adaptation; sme_accuracy. U.S. examples use left-right-left; local traffic direction and access supports must be verified. Looking, a signal or a crosswalk never guarantees drivers will stop. |
| `aivo.life.1.find-safe-helpers` | `u.life.aivo.safety.1.find-safe-helpers` | safety_scope_adaptation; sme_accuracy |
| `aivo.life.1.show-identification-info` | `u.life.aivo.safety.1.show-identification-info` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.1.report-a-problem` | `u.life.aivo.self-advocacy.1.report-a-problem` | sme_accuracy |
| `aivo.life.2.cross-with-signal` | `u.life.aivo.community-access.2.cross-with-signal` | safety_scope_adaptation; sme_accuracy |
| `aivo.life.2.find-signs-building` | `u.life.aivo.community-access.2.find-signs-building` | sme_accuracy |
| `aivo.life.2.choose-weather-clothing` | `u.life.aivo.daily-living.2.choose-weather-clothing` | sme_accuracy |
| `aivo.life.2.make-cold-snack` | `u.life.aivo.daily-living.2.make-cold-snack` | access_supports_preserved; sme_accuracy |
| `aivo.life.2.login-logout` | `u.life.aivo.digital-life.2.login-logout` | sme_accuracy |
| `aivo.life.2.sort-private-public` | `u.life.aivo.digital-life.2.sort-private-public` | privacy_context; sme_accuracy |
| `aivo.life.2.build-routine-steps` | `u.life.aivo.everyday-sequencing.2.build-routine-steps` | sme_accuracy |
| `aivo.life.2.know-emergency-number` | `u.life.aivo.safety.2.know-emergency-number` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.2.playground-rules` | `u.life.aivo.safety.2.playground-rules` | access_supports_preserved; sme_accuracy |
| `aivo.life.2.practice-911-call` | `u.life.aivo.safety.2.practice-911-call` | sme_accuracy. Verify local emergency numbers and accessibility arrangements; text-to-911 availability must not be assumed. |
| `aivo.life.3.grocery-picture-list` | `u.life.aivo.community-access.3.grocery-picture-list` | sme_accuracy. Actual outings retain the agreed mobility and supervision plan. |
| `aivo.life.3.identify-store-helpers` | `u.life.aivo.community-access.3.identify-store-helpers` | safety_scope_adaptation; sme_accuracy. Clothing and badges are clues to a role, not proof that a person is safe; verify local help arrangements. |
| `aivo.life.3.use-public-library` | `u.life.aivo.community-access.3.use-public-library` | sme_accuracy. Borrowing rules and accessibility options must be locally verified; use fictional credentials in assessment. |
| `aivo.life.3.make-simple-meal` | `u.life.aivo.daily-living.3.make-simple-meal` | access_supports_preserved; sme_accuracy. Food and equipment choices follow the approved individual plan. |
| `aivo.life.3.morning-hygiene-checklist` | `u.life.aivo.daily-living.3.morning-hygiene-checklist` | assessment_privacy_choice; sme_accuracy. Personal-care actions follow individual health and sensory plans; required assistance remains available. |
| `aivo.life.3.sort-load-laundry` | `u.life.aivo.daily-living.3.sort-load-laundry` | access_supports_preserved; sme_accuracy. Colour alone does not override care instructions; keep detergent pods and other chemicals out of the assessment. |
| `aivo.life.3.get-help-popups` | `u.life.aivo.digital-life.3.get-help-popups` | sme_accuracy |
| `aivo.life.3.spot-ads-in-apps` | `u.life.aivo.digital-life.3.spot-ads-in-apps` | sme_accuracy |
| `aivo.life.3.family-emergency-plan` | `u.life.aivo.safety.3.family-emergency-plan` | assessment_privacy_choice; sme_accuracy. A responsible adult verifies real contacts, hazards, routes and assistance; no actual identifying information is required for assessment. |
| `aivo.life.3.handle-sharp-tools` | `u.life.aivo.safety.3.handle-sharp-tools` | safety_scope_adaptation; sme_accuracy. Use blunt or training tools; tool-specific instructions govern orientation rather than applying one slogan to every kitchen tool. |
| `aivo.life.3.medicine-safety-rules` | `u.life.aivo.safety.3.medicine-safety-rules` | safety_scope_adaptation; sme_accuracy. Adult supervision follows the learner’s care plan; a familiar adult’s offer alone does not establish the correct medicine or dose. |
| `aivo.life.4.find-aisle-directory` | `u.life.aivo.community-access.4.find-aisle-directory` | sme_accuracy |
| `aivo.life.4.plan-short-outing` | `u.life.aivo.community-access.4.plan-short-outing` | access_supports_preserved; sme_accuracy |
| `aivo.life.4.heat-food-microwave` | `u.life.aivo.daily-living.4.heat-food-microwave` | safety_scope_adaptation; sme_accuracy. Do not infer safety from touch alone, permit metal blindly or invent heating times; the food label, appliance instructions and individual feeding plan govern real use. |
| `aivo.life.4.create-strong-password` | `u.life.aivo.digital-life.4.create-strong-password` | assessment_privacy_choice; sme_accuracy. Use current service/security guidance and supervised recovery arrangements; never collect real passwords or assume disclosure to every caregiver is required. |
| `aivo.life.4.respond-mean-messages` | `u.life.aivo.digital-life.4.respond-mean-messages` | autonomy_access; sme_accuracy. Kindness is not a demand to continue engaging with harassment; safe exit and a firm boundary are valid. |
| `aivo.life.4.safe-search-basics` | `u.life.aivo.digital-life.4.safe-search-basics` | sme_accuracy |
| `aivo.life.4.bike-safety-basics` | `u.life.aivo.safety.4.bike-safety-basics` | access_supports_preserved; sme_accuracy. Use individually appropriate adaptive cycles/supports; do not release a needed control for a hand signal when unsafe, and do not use live traffic for assessment. |
| `aivo.life.4.body-safety-reporting` | `u.life.aivo.safety.4.body-safety-reporting` | autonomy_access; sme_accuracy. No real touching or personal disclosure is required; inability to resist or report never makes the child responsible, and care tasks need appropriate explanation and safeguards. |
| `aivo.life.4.severe-weather-drill` | `u.life.aivo.safety.4.severe-weather-drill` | access_supports_preserved; sme_accuracy. Shelter actions depend on the hazard, building and local emergency plan; do not substitute one generic position for all severe weather. |
| `aivo.life.5.order-from-menu` | `u.life.aivo.community-access.5.order-from-menu` | access_supports_preserved; sme_accuracy. Dietary/allergen questions follow the learner’s plan; menu icons alone do not establish allergy safety, and taxes/fees are supplied for the scenario. |
| `aivo.life.5.plan-around-hours` | `u.life.aivo.community-access.5.plan-around-hours` | sme_accuracy. Verify current local hours and access arrangements before a real visit. |
| `aivo.life.5.read-bus-map` | `u.life.aivo.community-access.5.read-bus-map` | sme_accuracy |
| `aivo.life.5.follow-written-recipe` | `u.life.aivo.daily-living.5.follow-written-recipe` | access_supports_preserved; sme_accuracy |
| `aivo.life.5.laundry-start-to-finish` | `u.life.aivo.daily-living.5.laundry-start-to-finish` | access_supports_preserved; sme_accuracy. Actual equipment and chemical handling follow verified instructions and individually necessary assistance. |
| `aivo.life.5.plan-balanced-plate` | `u.life.aivo.daily-living.5.plan-balanced-plate` | autonomy_access; sme_accuracy. Avoid weight goals and moral food labels; culture, allergy, availability, sensory needs and clinical dietary requirements can alter the example meal. |
| `aivo.life.5.judge-website-trust` | `u.life.aivo.digital-life.5.judge-website-trust` | sme_accuracy. A recent date, familiar logo or professional appearance alone does not establish accuracy. |
| `aivo.life.5.first-aid-minor-cuts` | `u.life.aivo.safety.5.first-aid-minor-cuts` | safety_scope_adaptation; sme_accuracy. Use a current verified first-aid protocol; no real injury, medication application or independently chosen treatment is required. |
| `aivo.life.5.refuse-and-report` | `u.life.aivo.safety.5.refuse-and-report` | autonomy_access; sme_accuracy. Safe withdrawal or seeking assistance is valid; blame is never assigned for freezing, complying under threat or delayed reporting. |
| `aivo.life.5.respond-smoke-alarm` | `u.life.aivo.safety.5.respond-smoke-alarm` | access_supports_preserved; sme_accuracy. No real smoke is introduced; accessible evacuation plans govern movement, assistance and blocked-route responses. |
| `aivo.life.5.share-at-own-meeting` | `u.life.aivo.self-advocacy.5.share-at-own-meeting` | assessment_privacy_choice; autonomy_access; sme_accuracy. Actual meeting procedures follow the learner’s current plan; a simulated contribution does not claim a real IEP decision. |
| `aivo.life.6.navigate-large-store` | `u.life.aivo.community-access.6.navigate-large-store` | sme_accuracy |
| `aivo.life.6.ride-bus-adult` | `u.life.aivo.community-access.6.ride-bus-adult` | access_supports_preserved; sme_accuracy. Real fares, stop-request methods and accessible boarding arrangements require local verification. |
| `aivo.life.6.cook-stovetop-supervised` | `u.life.aivo.daily-living.6.cook-stovetop-supervised` | no_timed_pressure; safety_scope_adaptation; sme_accuracy. Cooking-duration cues support food safety; they are not performance-speed targets. No unsupervised flame or hot-surface trial is introduced. |
| `aivo.life.6.set-privacy-settings` | `u.life.aivo.digital-life.6.set-privacy-settings` | assessment_privacy_choice; sme_accuracy. Do not create an age-ineligible real account; private settings do not guarantee secrecy. |
| `aivo.life.6.spot-phishing` | `u.life.aivo.digital-life.6.spot-phishing` | sme_accuracy. Polished language or a familiar display name cannot establish authenticity; ambiguous examples must permit an uncertain classification. |
| `aivo.life.6.debit-card-basics` | `u.life.aivo.money.6.debit-card-basics` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.6.first-aid-burns-nosebleeds` | `u.life.aivo.safety.6.first-aid-burns-nosebleeds` | safety_scope_adaptation; sme_accuracy. Durations and escalation criteria come from the current approved first-aid protocol; no actual burn, bleeding or treatment trial is required. |
| `aivo.life.6.follow-label-warnings` | `u.life.aivo.safety.6.follow-label-warnings` | safety_scope_adaptation; sme_accuracy. No mixing, ingestion, live electrical work or hazardous chemical exposure is used; product-specific verified instructions control the task. |
| `aivo.life.6.refuse-unsafe-dares` | `u.life.aivo.safety.6.refuse-unsafe-dares` | autonomy_access; sme_accuracy |
| `aivo.life.6.script-new-teacher` | `u.life.aivo.self-advocacy.6.script-new-teacher` | assessment_privacy_choice; autonomy_access; sme_accuracy |
| `aivo.life.6.match-interests-jobs` | `u.life.aivo.vocational-skills.6.match-interests-jobs` | autonomy_access; sme_accuracy |
| `aivo.life.7.mail-at-post-office` | `u.life.aivo.community-access.7.mail-at-post-office` | assessment_privacy_choice; sme_accuracy. Actual service rules, packaging restrictions and prices require current postal guidance; no real mail is sent. |
| `aivo.life.7.multi-errand-order` | `u.life.aivo.community-access.7.multi-errand-order` | no_timed_pressure; sme_accuracy |
| `aivo.life.7.plan-transit-app` | `u.life.aivo.community-access.7.plan-transit-app` | assessment_privacy_choice; sme_accuracy. Real schedules, eligibility and accessibility must be verified; app estimates are not guarantees. |
| `aivo.life.7.basic-clothing-repair` | `u.life.aivo.daily-living.7.basic-clothing-repair` | access_supports_preserved; sme_accuracy. Needle, iron and adhesive use require verified age-appropriate supervision; models or low-risk tools can assess the decision and sequence. |
| `aivo.life.7.plan-meals-groceries` | `u.life.aivo.daily-living.7.plan-meals-groceries` | access_supports_preserved; sme_accuracy |
| `aivo.life.7.use-cleaners-safely` | `u.life.aivo.daily-living.7.use-cleaners-safely` | safety_scope_adaptation; sme_accuracy. Use no hazardous chemicals for assessment; missing instructions trigger a help request, and product-specific protective requirements govern actual practice. |
| `aivo.life.7.audit-digital-footprint` | `u.life.aivo.digital-life.7.audit-digital-footprint` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.7.manage-group-chats` | `u.life.aivo.digital-life.7.manage-group-chats` | autonomy_access; sme_accuracy |
| `aivo.life.7.verify-surprising-content` | `u.life.aivo.digital-life.7.verify-surprising-content` | sme_accuracy. Reverse-search matches do not by themselves establish truth; uncertainty is a valid outcome, and no actual sharing occurs. |
| `aivo.life.7.aware-in-public` | `u.life.aivo.safety.7.aware-in-public` | access_supports_preserved; sme_accuracy. Avoid profiling by appearance; awareness does not guarantee safety or make a victim responsible for harm. |
| `aivo.life.7.lost-in-community-plan` | `u.life.aivo.safety.7.lost-in-community-plan` | access_supports_preserved; sme_accuracy. Do not stage a real unsupervised separation; move from an unsafe spot according to the individualized plan rather than enforcing an absolute stay-put rule. |
| `aivo.life.7.recognize-unsafe-relationships` | `u.life.aivo.safety.7.recognize-unsafe-relationships` | autonomy_access; sme_accuracy. No personal disclosure is required; local safeguarding procedures and limits of confidentiality must be verified. |
| `aivo.life.7.map-trusted-people` | `u.life.aivo.self-advocacy.7.map-trusted-people` | assessment_privacy_choice; sme_accuracy. Verify actual credentials, availability and confidentiality rules; familiarity alone does not qualify someone for health or financial advice. |
| `aivo.life.7.research-two-jobs` | `u.life.aivo.vocational-skills.7.research-two-jobs` | sme_accuracy |
| `aivo.life.8.ride-familiar-route` | `u.life.aivo.community-access.8.ride-familiar-route` | access_supports_preserved; sme_accuracy. Fading assistance is optional and individually agreed; the evidence must not claim independent travel from a simulation or withdraw essential safety support. |
| `aivo.life.8.rideshare-safety-check` | `u.life.aivo.community-access.8.rideshare-safety-check` | safety_scope_adaptation; sme_accuracy. Provider age/supervision rules and local options require verification; matching details reduces risk but never guarantees safety. |
| `aivo.life.8.sign-up-program` | `u.life.aivo.community-access.8.sign-up-program` | assessment_privacy_choice; sme_accuracy. Do not submit a real form, payment or private information during assessment. |
| `aivo.life.8.cook-two-dish-meal` | `u.life.aivo.daily-living.8.cook-two-dish-meal` | access_supports_preserved; no_timed_pressure; sme_accuracy. Coordination is assessed through planning and safety, not a stopwatch or penalty for needing more preparation time. |
| `aivo.life.8.full-kitchen-cleanup` | `u.life.aivo.daily-living.8.full-kitchen-cleanup` | access_supports_preserved; sme_accuracy |
| `aivo.life.8.track-household-supplies` | `u.life.aivo.daily-living.8.track-household-supplies` | assessment_privacy_choice; sme_accuracy |
| `aivo.life.8.enable-two-factor` | `u.life.aivo.digital-life.8.enable-two-factor` | assessment_privacy_choice; sme_accuracy. Current service guidance controls methods; no real credentials/codes are collected and no actual account setting is changed. |
| `aivo.life.8.evaluate-online-contacts` | `u.life.aivo.digital-life.8.evaluate-online-contacts` | autonomy_access; sme_accuracy. Familiarity online is not verified identity; assess safe choices without blaming a learner for manipulation or requiring an actual meeting. |
| `aivo.life.8.respond-cyberbullying` | `u.life.aivo.digital-life.8.respond-cyberbullying` | autonomy_access; sme_accuracy |
| `aivo.life.8.open-account-simulation` | `u.life.aivo.money.8.open-account-simulation` | assessment_privacy_choice; sme_accuracy. No actual account is opened; terms and legal eligibility must be dated and locally checked. |
| `aivo.life.8.spot-spending-traps` | `u.life.aivo.money.8.spot-spending-traps` | external_math_foundation; sme_accuracy |
| `aivo.life.8.choose-emergency-call` | `u.life.aivo.safety.8.choose-emergency-call` | safety_scope_adaptation; sme_accuracy. Include unresponsiveness, seizure or breathing difficulty as emergency escalation; poison concerns need prompt expert contact, not waiting for symptoms. Local numbers and text/AAC access must be verified. |
| `aivo.life.8.home-alone-checklist` | `u.life.aivo.safety.8.home-alone-checklist` | safety_scope_adaptation; sme_accuracy. The task does not establish readiness or legal permission to stay home alone; an individual supervision and emergency plan is required. |
| `aivo.life.8.respond-to-bullying` | `u.life.aivo.safety.8.respond-to-bullying` | autonomy_access; sme_accuracy |
| `aivo.life.8.privacy-of-information` | `u.life.aivo.self-advocacy.8.privacy-of-information` | assessment_privacy_choice; sme_accuracy. FERPA, health privacy and state rules differ; use the actual jurisdiction, age and institution, including lawful disclosures without consent. |
| `aivo.life.8.raise-a-concern` | `u.life.aivo.self-advocacy.8.raise-a-concern` | autonomy_access; sme_accuracy. Do not submit a real complaint or disclose personal records in assessment; urgent safety concerns follow the emergency/safeguarding plan. |
| `aivo.life.8.strengths-supports-profile` | `u.life.aivo.vocational-skills.8.strengths-supports-profile` | assessment_privacy_choice; autonomy_access; sme_accuracy. Actual accommodation entitlements/processes depend on the setting; no disability disclosure is required to demonstrate the planning skill. |

## math · 9-12

Source: [sme-review-math-9-12.md](sme-review-math-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ccss-math.HSN.RN.A.1` | `u.math.ccss-m.hsn-rn-a-1` | graph_local_entry_point, hs_band_scope_sequence_pending, scope_conflict; Integer-exponent rules and roots are prior K–8 work in other graphs; this is a graph-local entry point.; The attested description covers conversion between powers and radicals; the reason the exponent laws force that definition is supplied by HSN-RN.A.1.laws. |
| `ccss-math.HSA.SSE.B.3` | `u.math.ccss-m.hsa-sse-b-3`, `u.math.ccss-m.hsa-sse-b-3a`, `u.math.ccss-m.hsa-sse-b-3b` | hs_band_scope_sequence_pending, scope_conflict; The parent honestly covers factoring and completing the square. Its description omits exponential rewrites; HSA-SSE.B.3c supplies that remainder and also lists the umbrella entry. |
| `ccss-math.HSA.REI.B.4` | `u.math.ccss-m.hsa-rei-b-4`, `u.math.ccss-m.hsa-rei-b-4b` | hs_band_scope_sequence_pending, scope_conflict; The existing solve-by-factoring/completing-square/formula description admits real and complex solutions. Direct inspection/square-root methods are supplied by 4b.roots; the formula derivation in 4a is a separate draft lesson. |
| `ccss-math.HSF.IF.B.4` | `u.math.ccss-m.hsf-if-b-4` | hs_band_scope_sequence_pending, scope_conflict; Reading the listed features stays within the attested description. HSF-IF.B.4.sketch supplies tables, sketches from context, sign, symmetry and repeating behavior. |
| `ccss-math.HSF.IF.C.7` | `u.math.ccss-m.hsf-if-c-7`, `u.math.ccss-m.hsf-if-c-7a`, `u.math.ccss-m.hsf-if-c-7b`, `u.math.ccss-m.hsf-if-c-7e` | hs_band_scope_sequence_pending, scope_conflict; Only the piecewise portion of 7b and exponential portion of 7e are assigned here. Draft roots, polynomial, rational, logarithmic and trigonometric lessons carry the remaining scope and the umbrella entry. |
| `ccss-math.HSF.BF.A.1` | `u.math.ccss-m.hsf-bf-a-1` | hs_band_scope_sequence_pending, scope_conflict; The attested skill covers a context-to-rule model. Draft 1a, 1b and 1c separately address recursive/calculation processes, arithmetic combinations and composition, each also carrying the umbrella. |
| `ccss-math.HSF.LE.A.1` | `u.math.ccss-m.hsf-le-a-1`, `u.math.ccss-m.hsf-le-a-1b`, `u.math.ccss-m.hsf-le-a-1c` | graph_local_entry_point, hs_band_scope_sequence_pending, scope_conflict; Proportional reasoning and simple function tables are prior K–8 work in other graphs; this is a graph-local entry point.; The attested wording says grows. The draft decrease variant supplies constant decreases and percent decay; 1a supplies the proof of equal-step differences and ratios. |
| `ccss-math.HSS.IC.B.4` | `u.math.ccss-m.hss-ic-b-4` | hs_band_scope_sequence_pending, scope_conflict; The existing description permits estimation and describing uncertainty. Developing a simulation-based margin of error is supplied by HSS-IC.B.4.simulation. |
| `ccss-math.HSA.REI.D.11` | `u.math.ccss-m.hsa-rei-d-11` | hs_band_scope_sequence_pending, scope_conflict; The attested approximation procedure is retained. HSA-REI.D.11.intersection supplies the reason an intersection x-coordinate solves f(x) = g(x). |
| `ccss-math.HSF.BF.B.4` | `u.math.ccss-m.hsf-bf-b-4`, `u.math.ccss-m.hsf-bf-b-4a`, `u.math.ccss-m.hsf-bf-b-4b` | hs_band_scope_sequence_pending, scope_conflict; The parent covers algebraic inversion and undoing by composition. Draft 4c supplies reading inverse values from displays, and 4d supplies choosing a domain restriction. |
| `ccss-math.HSN.RN.A.1.laws` | `u.math.ccss-m.hsn-rn-a-1` | graph_local_entry_point, hs_band_scope_sequence_pending, scope_conflict; Integer-exponent properties and roots are prior K–8 work in other graphs; this is a graph-local entry point.; Rationale remainder for the attested conversion-only skill; positive bases avoid ambiguous real-valued fractional-power conventions. |
| `ccss-math.HSA.SSE.B.3c` | `u.math.ccss-m.hsa-sse-b-3`, `u.math.ccss-m.hsa-sse-b-3c` | hs_band_scope_sequence_pending, scope_conflict; Exponential remainder omitted by the attested quadratic-only HSA-SSE.B.3 description. |
| `ccss-math.HSA.REI.B.4b.roots` | `u.math.ccss-m.hsa-rei-b-4`, `u.math.ccss-m.hsa-rei-b-4b` | hs_band_scope_sequence_pending, scope_conflict; Direct inspection and square-root-method remainder beyond the three methods named in the attested quadratic solver. |
| `ccss-math.HSA.REI.D.11.intersection` | `u.math.ccss-m.hsa-rei-d-11` | hs_band_scope_sequence_pending, scope_conflict; Reasoning remainder for the attested graph/table approximation procedure; the old grade-12 placement is unchanged. |
| `ccss-math.HSF.IF.B.4.sketch` | `u.math.ccss-m.hsf-if-b-4` | hs_band_scope_sequence_pending, scope_conflict; Completes the table/context/sketch and sign/symmetry/periodicity scope absent from the attested graph-reading description. |
| `ccss-math.HSF.BF.A.1a` | `u.math.ccss-m.hsf-bf-a-1`, `u.math.ccss-m.hsf-bf-a-1a` | hs_band_scope_sequence_pending, scope_conflict; The attested context-to-function wording is not stretched to certify all recursive or multistep representations. |
| `ccss-math.HSF.BF.A.1b` | `u.math.ccss-m.hsf-bf-a-1`, `u.math.ccss-m.hsf-bf-a-1b` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-math.HSF.BF.A.1c` | `u.math.ccss-m.hsf-bf-a-1`, `u.math.ccss-m.hsf-bf-a-1c` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-math.HSF.BF.B.4c` | `u.math.ccss-m.hsf-bf-b-4`, `u.math.ccss-m.hsf-bf-b-4c` | hs_band_scope_sequence_pending, scope_conflict; Display-reading remainder for the attested algebraic inverse-and-verification lesson. |
| `ccss-math.HSF.BF.B.4d` | `u.math.ccss-m.hsf-bf-b-4`, `u.math.ccss-m.hsf-bf-b-4d` | hs_band_scope_sequence_pending, scope_conflict; Domain-selection remainder, distinct from finding an inverse after a suitable domain has already been supplied. |
| `ccss-math.HSF.IF.C.7b.roots` | `u.math.ccss-m.hsf-if-c-7`, `u.math.ccss-m.hsf-if-c-7b` | hs_band_scope_sequence_pending, scope_conflict; The attested parent carries the piecewise portion of 7b; this lesson supplies the two root-function families. |
| `ccss-math.HSF.IF.C.7c` | `u.math.ccss-m.hsf-if-c-7`, `u.math.ccss-m.hsf-if-c-7c` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-math.HSF.IF.C.7d` | `u.math.ccss-m.hsf-if-c-7`, `u.math.ccss-m.hsf-if-c-7d` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-math.HSF.IF.C.7e.logarithms` | `u.math.ccss-m.hsf-if-c-7`, `u.math.ccss-m.hsf-if-c-7e` | hs_band_scope_sequence_pending, scope_conflict; Logarithmic portion of 7e; the attested parent retains exponentials and a separate draft lesson handles trigonometric graphs. |
| `ccss-math.HSF.IF.C.7e.trigonometric` | `u.math.ccss-m.hsf-if-c-7`, `u.math.ccss-m.hsf-if-c-7e` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-math.HSF.IF.C.8a` | `u.math.ccss-m.hsf-if-c-8`, `u.math.ccss-m.hsf-if-c-8a` | code_match_content_mismatch, hs_band_scope_sequence_pending; Quadratic half of a full draft replacement for the mislabeled attested HSF-IF.C.8, whose comparison description teaches C.9 instead of equivalent-form reasoning. |
| `ccss-math.HSF.IF.C.8b` | `u.math.ccss-m.hsf-if-c-8`, `u.math.ccss-m.hsf-if-c-8b` | code_match_content_mismatch, hs_band_scope_sequence_pending; Exponential half of the full draft replacement for HSF-IF.C.8; the unrelated attested comparison skill is untouched. |
| `ccss-math.HSF.LE.A.1a` | `u.math.ccss-m.hsf-le-a-1`, `u.math.ccss-m.hsf-le-a-1a` | hs_band_scope_sequence_pending, scope_conflict; A proof lesson is added rather than widening the attested recognition-only HSF-LE.A.1. |
| `ccss-math.HSF.LE.A.1.decrease` | `u.math.ccss-m.hsf-le-a-1`, `u.math.ccss-m.hsf-le-a-1b`, `u.math.ccss-m.hsf-le-a-1c` | hs_band_scope_sequence_pending, scope_conflict; Decreasing-case remainder for the attested wording that only describes situations that grow. |
| `ccss-math.HSG.CO.B.7.rigid` | `u.math.ccss-m.hsg-co-b-7` | code_match_content_mismatch, hs_band_scope_sequence_pending; Full draft replacement: the old B.7 description only applies named triangle tests and does not teach the rigid-motion equivalence required by this entry. |
| `ccss-math.HSS.IC.B.4.simulation` | `u.math.ccss-m.hss-ic-b-4` | hs_band_scope_sequence_pending, scope_conflict; Simulation-based margin-of-error remainder; the attested skill retains calculation of a survey estimate and interpretation of supplied uncertainty. |

## music · 9-12

Source: [sme-review-music-9-12.md](sme-review-music-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.music.9.swing-versus-straight` | `u.music.aivo.rhythm-meter.9.swing-versus-straight` | graph_local_entry_point: aivo.music.8.analyze-groove in k12w2-music-k-8; prior mapping of pulse, backbeat, and syncopated events; context_sources; sme_accuracy: swing and shuffle usage varies with repertoire; access_performance |
| `aivo.music.10.hear-historical-periods` | `u.music.aivo.listening.10.hear-historical-periods` | context_sources; sme_accuracy: heard style is not definitive dating evidence |
| `aivo.music.10.changing-meter-passages` | `u.music.aivo.rhythm-meter.10.changing-meter-passages` | sme_accuracy: pulse equivalence between meters must be specified; own_pace; access_performance |
| `aivo.music.11.transposing-instruments` | `u.music.aivo.notation.11.transposing-instruments` | sme_accuracy: B-flat or E-flat alone does not determine the octave; verify each named instrument |
| `aivo.music.11.metric-modulation` | `u.music.aivo.rhythm-meter.11.metric-modulation` | sme_accuracy: distinguish a specified duration equivalence from an arbitrary tempo change; own_pace; access_performance |

## music · K-8

Source: [sme-review-music.md](sme-review-music.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.music.4.world-music-features` | `u.music.aivo.listening.4.world-music-features` | context_sources; sme_accuracy: pitch systems need tradition-specific accounts; Western scales are not universal |
| `aivo.music.4.identify-meter-conduct` | `u.music.aivo.rhythm-meter.4.identify-meter-conduct` | sme_accuracy: a heard pulse alone does not uniquely determine a written time signature |
| `aivo.music.8.all-diatonic-intervals` | `u.music.aivo.pitch-melody.8.all-diatonic-intervals` | sme_accuracy: item sets must cover the interval qualities present in the stated collection, not only tonic-to-scale-degree pairs; enharmonic_context: sound alone cannot determine tritone spelling |

## physical-education · 9-12

Source: [sme-review-physical-education-9-12.md](sme-review-physical-education-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.physical-education.9.apply-training-principles` | `u.physical-education.aivo.fitness.9.apply-training-principles` | aivo_native_scope, graph_local_entry_point, individual_health_plan, private_self_reference, sme_accuracy; K–8 antecedents include aivo.physical-education.6.describe-week-fitt and aivo.physical-education.8.create-fitness-plan in a separate graph; the supplied-record revision task does not require a completed personal training trial. |
| `aivo.physical-education.9.adjust-sleep-habit` | `u.physical-education.aivo.mental-emotional-health.9.adjust-sleep-habit` | aivo_native_scope, current_resource_check, graph_local_entry_point, private_self_reference, sme_accuracy, longitudinal_evidence; K–8 record interpretation and coping choices are taught in aivo.physical-education.3.track-mood-activity and aivo.physical-education.6.build-coping-menu; this opens the local sleep-planning strand with a current age-appropriate reference; The stated interval or repeated sessions require dated observations of actual participation or record creation; supplied data and compressed cases can establish the reasoning component only. Personal disclosure remains voluntary; Use age, individual circumstances and verified guidance rather than inferring a sleep target from school grade. Persistent difficulty is a reason for appropriate support, not a moral failure. |
| `aivo.physical-education.9.build-hydration-plan` | `u.physical-education.aivo.nutrition.9.build-hydration-plan` | aivo_native_scope, individual_health_plan, sme_accuracy; Fluid planning must account for individual conditions and the actual event; avoid both forced overdrinking and a rule to push through heat symptoms. |
| `aivo.physical-education.9.review-week-nonjudgment` | `u.physical-education.aivo.nutrition.9.review-week-nonjudgment` | aivo_native_scope, food_neutrality, graph_local_entry_point, private_self_reference, sme_accuracy; K–8 foundations include aivo.physical-education.5.plan-day-menu and aivo.physical-education.8.plan-game-day-meals; this is the local reflective-nutrition start. |
| `aivo.physical-education.10.design-goal-sessions` | `u.physical-education.aivo.fitness.10.design-goal-sessions` | aivo_native_scope, individual_health_plan, sme_accuracy, originality_rewrite |
| `aivo.physical-education.10.interpret-health-referenced` | `u.physical-education.aivo.fitness.10.interpret-health-referenced` | aivo_native_scope, individual_health_plan, private_self_reference, sme_accuracy; Interpreting supplied assessment results does not require prior completion of a personal grading-period fitness program. |
| `aivo.physical-education.10.know-warning-signs` | `u.physical-education.aivo.mental-emotional-health.10.know-warning-signs` | aivo_native_scope, current_resource_check, simulation_only, sme_accuracy, graph_local_entry_point; Do not screen classmates or require personal disclosure; use NIMH-supported help pathways and locally verified crisis resources; Recognition and help-seeking foundations are aivo.physical-education.7.know-when-seek-help and aivo.physical-education.7.name-help-resources in the separate K–8 graph. Completing a personal stress-management plan is not a prerequisite for recognizing a concern or seeking help. |
| `aivo.physical-education.10.respond-peer-crisis` | `u.physical-education.aivo.mental-emotional-health.10.respond-peer-crisis` | aivo_native_scope, current_resource_check, simulation_only, sme_accuracy; NIMH guidance informs connection and support; learners do not conduct therapy, investigate methods, or assume sole responsibility for another person’s safety; Competitive-game composure is not a prerequisite for an accessible supportive crisis response. |
| `aivo.physical-education.10.judge-diet-evidence` | `u.physical-education.aivo.nutrition.10.judge-diet-evidence` | aivo_native_scope, current_resource_check, food_neutrality, sme_accuracy |
| `aivo.physical-education.10.spot-harm-get-help` | `u.physical-education.aivo.nutrition.10.spot-harm-get-help` | aivo_native_scope, current_resource_check, food_neutrality, simulation_only, sme_accuracy; No calorie, weight-loss, purging, or compensatory-exercise targets; teach recognition and connection to qualified help; Critiquing diet studies is not required before recognizing a concerning scenario and finding qualified support. |
| `aivo.physical-education.10.apply-return-protocol` | `u.physical-education.aivo.safety.10.apply-return-protocol` | aivo_native_scope, current_resource_check, simulation_only, sme_accuracy; No same-day return after suspected concussion; progression remains a healthcare-provider decision, not a classroom clearance or promise of a fixed recovery time. |
| `aivo.physical-education.10.first-aid-skill-checks` | `u.physical-education.aivo.safety.10.first-aid-skill-checks` | aivo_native_scope, certification_not_implied, qualified_instructor_required, simulation_only, sme_accuracy; The target is certification-level performance judged by a qualified instructor; this graph cannot issue or imply a credential. Choking or bleeding maneuvers are practiced only on approved trainers, not classmates. |
| `aivo.physical-education.11.evaluate-fitness-claims` | `u.physical-education.aivo.fitness.11.evaluate-fitness-claims` | aivo_native_scope, current_resource_check, sme_accuracy |
| `aivo.physical-education.11.plan-training-blocks` | `u.physical-education.aivo.fitness.11.plan-training-blocks` | aivo_native_scope, duration_not_speed_score, individual_health_plan, sme_accuracy |
| `aivo.physical-education.11.test-media-change` | `u.physical-education.aivo.mental-emotional-health.11.test-media-change` | aivo_native_scope, current_resource_check, private_self_reference, sme_accuracy, longitudinal_evidence; The stated interval or repeated sessions require dated observations of actual participation or record creation; supplied data and compressed cases can establish the reasoning component only. Personal disclosure remains voluntary. |
| `aivo.physical-education.11.prepare-simple-meal` | `u.physical-education.aivo.nutrition.11.prepare-simple-meal` | adapted_motor_access, aivo_native_scope, qualified_adult_check, sme_accuracy, graph_local_entry_point; Current food-safety references supply ingredient-specific temperature and storage criteria; no unsafe tasting or allergen exposure is required; Actual kitchen foundations are aivo.life.3.make-simple-meal and aivo.life.5.follow-written-recipe in k12w2-life-k-8. Weekly food budgeting and sports-risk planning are not gates for preparing a simple meal; the qualified adult verifies ingredient-specific food handling and tool/heat supports. |
| `aivo.physical-education.11.catch-overuse-signs` | `u.physical-education.aivo.safety.11.catch-overuse-signs` | aivo_native_scope, current_resource_check, individual_health_plan, private_self_reference, sme_accuracy |
| `aivo.physical-education.12.locate-adult-services` | `u.physical-education.aivo.mental-emotional-health.12.locate-adult-services` | aivo_native_scope, current_resource_check, private_self_reference, sme_accuracy |
| `aivo.physical-education.12.vet-information-sources` | `u.physical-education.aivo.nutrition.12.vet-information-sources` | aivo_native_scope, current_resource_check, food_neutrality, sme_accuracy; A weekly meal-budget task is not required before checking source credibility; the evidence-appraisal antecedent is retained. |

## physical-education · K-8

Source: [sme-review-physical-education.md](sme-review-physical-education.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.physical-education.1.match-food-jobs` | `u.physical-education.aivo.nutrition.1.match-food-jobs` | aivo_native_scope, food_neutrality, sme_accuracy, originality_rewrite; Avoid one-food/one-job myths or promises that a food prevents illness; foods supply overlapping nutrients within varied eating patterns. |
| `aivo.physical-education.2.sort-fitness-helpers` | `u.physical-education.aivo.fitness.2.sort-fitness-helpers` | aivo_native_scope, sme_accuracy, originality_rewrite; Categories overlap; an activity can involve more than one fitness component. |
| `aivo.physical-education.3.take-heat-breaks` | `u.physical-education.aivo.safety.3.take-heat-breaks` | aivo_native_scope, sme_accuracy; Symptoms are a prompt for support, not a diagnosis; a cooling break does not replace escalation for serious illness. |
| `aivo.physical-education.4.plan-recovery-snack` | `u.physical-education.aivo.nutrition.4.plan-recovery-snack` | aivo_native_scope, food_neutrality, sme_accuracy |
| `aivo.physical-education.4.respond-minor-injury` | `u.physical-education.aivo.safety.4.respond-minor-injury` | aivo_native_scope, qualified_instructor_required, simulation_only, sme_accuracy |
| `aivo.physical-education.5.compare-two-labels` | `u.physical-education.aivo.nutrition.5.compare-two-labels` | aivo_native_scope, food_neutrality, sme_accuracy, originality_rewrite |
| `aivo.physical-education.5.report-head-bumps` | `u.physical-education.aivo.safety.5.report-head-bumps` | aivo_native_scope, simulation_only, sme_accuracy; CDC HEADS UP anchors the response. A learner reports concerns rather than diagnosing severity or clearing return to play. |
| `aivo.physical-education.5.warmup-lowers-risk` | `u.physical-education.aivo.safety.5.warmup-lowers-risk` | aivo_native_scope, individual_health_plan, sme_accuracy, originality_rewrite |
| `aivo.physical-education.6.log-sixty-minutes` | `u.physical-education.aivo.fitness.6.log-sixty-minutes` | aivo_native_scope, duration_not_speed_score, individual_health_plan, private_self_reference, sme_accuracy, longitudinal_evidence; CDC supplies the population guideline; the evidence assesses accurate interpretation, while individual disability or health plans guide appropriate participation; The stated interval or repeated sessions require dated observations of actual participation or record creation; supplied data and compressed cases can establish the reasoning component only. Personal disclosure remains voluntary. |
| `aivo.physical-education.6.sort-coping-strategies` | `u.physical-education.aivo.mental-emotional-health.6.sort-coping-strategies` | aivo_native_scope, private_self_reference, sme_accuracy; Evaluate the action and context without labeling a person good or bad or treating a stress symptom as a diagnosis. |
| `aivo.physical-education.6.explain-energy-nutrients` | `u.physical-education.aivo.nutrition.6.explain-energy-nutrients` | aivo_native_scope, food_neutrality, sme_accuracy, originality_rewrite |
| `aivo.physical-education.6.plan-morning-fuel` | `u.physical-education.aivo.nutrition.6.plan-morning-fuel` | aivo_native_scope, food_neutrality, private_self_reference, sme_accuracy; Avoid moralizing skipped meals or assuming identical effects; food insecurity and individual health plans require support, not blame. |
| `aivo.physical-education.6.spot-heat-illness` | `u.physical-education.aivo.safety.6.spot-heat-illness` | aivo_native_scope, simulation_only, sme_accuracy; CDC heat guidance anchors the source packet. Do not give drinks to an unconscious or confused person or delay emergency escalation while trying classroom cooling steps. |
| `aivo.physical-education.7.know-when-seek-help` | `u.physical-education.aivo.mental-emotional-health.7.know-when-seek-help` | aivo_native_scope, simulation_only, sme_accuracy |
| `aivo.physical-education.7.name-help-resources` | `u.physical-education.aivo.mental-emotional-health.7.name-help-resources` | aivo_native_scope, current_resource_check, sme_accuracy |
| `aivo.physical-education.7.test-ad-claims` | `u.physical-education.aivo.nutrition.7.test-ad-claims` | aivo_native_scope, food_neutrality, sme_accuracy |
| `aivo.physical-education.7.water-versus-sports-drink` | `u.physical-education.aivo.nutrition.7.water-versus-sports-drink` | aivo_native_scope, individual_health_plan, sme_accuracy; Use the provided event conditions and current qualified guidance; no blanket requirement to purchase sports drinks or consume stimulants. |
| `aivo.physical-education.7.first-aid-minor` | `u.physical-education.aivo.safety.7.first-aid-minor` | aivo_native_scope, qualified_instructor_required, simulation_only, sme_accuracy; Use a dated recognized first-aid course checklist; no real injury is induced, and technique mastery is recorded separately from course certification. |
| `aivo.physical-education.8.connect-friend-help` | `u.physical-education.aivo.mental-emotional-health.8.connect-friend-help` | aivo_native_scope, simulation_only, sme_accuracy, originality_rewrite |
| `aivo.physical-education.8.iron-calcium-sources` | `u.physical-education.aivo.nutrition.8.iron-calcium-sources` | aivo_native_scope, food_neutrality, sme_accuracy; Needs differ by age and individual conditions; do not prescribe supplements or a single intake target for every adolescent. |

## reading · 9-12

Source: [sme-review-reading-9-12.md](sme-review-reading-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ccss-ela.RL.9-10.2` | `u.reading.ccss-ela.rl-9-10-2` | hs_band_scope_sequence_pending, scope_conflict; Tracing how a theme develops exceeds the attested identify-and-summarize wording; ccss-ela.RL.9-10.2.development covers that remainder. |
| `ccss-ela.RI.9-10.8` | `u.reading.ccss-ela.ri-9-10-8` | hs_band_scope_sequence_pending, scope_conflict; Explicit factual-claim checking, relevance, and named error analysis are recorded in ccss-ela.RI.9-10.8.verification; original grade 10 remains. |
| `ccss-ela.RL.11-12.2` | `u.reading.ccss-ela.rl-11-12-2` | hs_band_scope_sequence_pending, scope_conflict; Objective whole-work summarizing is the separately authored ccss-ela.RL.11-12.2.summary remainder. |
| `ccss-ela.RL.11-12.5` | `u.reading.ccss-ela.rl-11-12-5` | hs_band_scope_sequence_pending, scope_conflict; The whole-work meaning and aesthetic-structure remainder is ccss-ela.RL.11-12.5.whole. |
| `ccss-ela.RI.11-12.7` | `u.reading.ccss-ela.ri-11-12-7` | hs_band_scope_sequence_pending, scope_conflict; Source evaluation and treatment of evidentiary conflict are the ccss-ela.RI.11-12.7.evaluation remainder; attested grade 12 stays unchanged. |
| `ccss-ela.RI.11-12.8` | `u.reading.ccss-ela.ri-11-12-8` | hs_band_scope_sequence_pending, sme_accuracy; Attested grade 12 is retained. An SME must verify future excerpts and context; an excerpt must not be presented as a complete current legal rule. |
| `ccss-ela.RI.9-10.8.verification` | `u.reading.ccss-ela.ri-9-10-8` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-ela.RI.9-10.9` | `u.reading.ccss-ela.ri-9-10-9` | hs_band_scope_sequence_pending, sme_accuracy |
| `ccss-ela.RL.9-10.2.development` | `u.reading.ccss-ela.rl-9-10-2` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-ela.RI.11-12.7.evaluation` | `u.reading.ccss-ela.ri-11-12-7` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-ela.RI.11-12.9` | `u.reading.ccss-ela.ri-11-12-9` | hs_band_scope_sequence_pending, sme_accuracy; verified_primary_corpus_condition |
| `ccss-ela.RL.11-12.2.summary` | `u.reading.ccss-ela.rl-11-12-2` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-ela.RL.11-12.5.whole` | `u.reading.ccss-ela.rl-11-12-5` | hs_band_scope_sequence_pending, scope_conflict |
| `ccss-ela.RL.11-12.9` | `u.reading.ccss-ela.rl-11-12-9` | hs_band_scope_sequence_pending, sme_accuracy; verified_primary_corpus_condition |

## science · 9-12

Source: [sme-review-science-9-12.md](sme-review-science-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ngss.HS-PS1-7` | `u.science.ngss.hs-ps1-7` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy, subdomain_mapping_soft; Chemical atom and mass accounting is bounded to the stated reaction system; gas leaving an open container is not destroyed matter. |
| `ngss.HS-PS3-1` | `u.science.ngss.hs-ps3-1` | band_scope_sequence_pending, existing_grade_placement, scope_conflict, sme_accuracy, subdomain_mapping_soft; Retains internal transfers between included objects; ngss.HS-PS3-1.boundaries.g9 adds computational representation and explicit incoming/outgoing energy. Do not equate matter-closed with energy-isolated. |
| `ngss.HS-PS1-8` | `u.science.ngss.hs-ps1-8` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy, subdomain_mapping_soft; Use selected energy-releasing cases and supplied nuclear data; do not extend ordinary chemical mass equality to nuclear rest-mass changes. |
| `ngss.HS-LS1-5` | `u.science.ngss.hs-ls1-5` | band_scope_sequence_pending, sme_accuracy; Retain the existing learner description; evidence specifies net chemical-system energy and atmospheric or dissolved carbon input rather than carbon coming from soil. |
| `ngss.HS-LS2-4` | `u.science.ngss.hs-ls2-4` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy; Do not impose a universal ten-percent transfer rate; calculate from the supplied ecosystem evidence. |
| `ngss.HS-LS3-2` | `u.science.ngss.hs-ls3-2` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy; Recombination reshuffles variants; mutation can create new variants. Environmental changes do not direct useful mutations because an organism needs them. |
| `ngss.HS-LS4-2` | `u.science.ngss.hs-ls4-2` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy; Evidence remains within the existing natural-selection explanation; adaptation concerns population change across generations, not an individual choosing a needed feature. |
| `ngss.HS-ESS1-1` | `u.science.ngss.hs-ess1-1` | band_scope_sequence_pending, graph_local_entry_point, scope_conflict, sme_accuracy; Earlier atom, energy, and star observations occur in K–8 science; the existing graph opens this local stellar-energy strand here.; Only core fusion is within the attested description; ngss.HS-ESS1-1.lifetime.g9 supplies lifespan and the energy path to Earth. |
| `ngss.HS-ESS2-4` | `u.science.ngss.hs-ess2-4` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy; A modeled energy imbalance drives change over time; the source packet must distinguish short-term variability from the modeled climate response. |
| `ngss.HS-ESS3-5` | `u.science.ngss.hs-ess3-5` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy; Forecasts are conditional on the stated emissions or other scenario inputs; do not present one model outcome as a certain future. |
| `ngss.HS-ESS3-6` | `u.science.ngss.hs-ess3-6` | band_scope_sequence_pending, existing_grade_placement, sme_accuracy; Stay within use of a computational representation; evidence does not require independently programming an entire Earth-system model. |
| `ngss.HS-PS1-3.g9` | `u.science.ngss.hs-ps1-3` | band_scope_sequence_pending, graph_local_entry_point, sme_accuracy, subdomain_mapping_soft; Atom and electrical-interaction foundations occur in K–8 science and ngss.HS-PS1-1; this is the local materials-investigation start.; Select comparable materials and a feasible approved investigation; one bulk property alone does not establish a unique bonding model. |
| `ngss.HS-PS1-4.g9` | `u.science.ngss.hs-ps1-4` | band_scope_sequence_pending, sme_accuracy, subdomain_mapping_soft; Bond breaking requires energy; net release arises when forming product bonds releases more than breaking reactant bonds requires. |
| `ngss.HS-PS1-6.g9` | `u.science.ngss.hs-ps1-6` | band_scope_sequence_pending, sme_accuracy, subdomain_mapping_soft; Pressure and temperature claims must depend on the supplied reaction; do not assert a universal direction of shift. |
| `ngss.HS-PS2-3.g9` | `u.science.ngss.hs-ps2-3` | band_scope_sequence_pending, sme_accuracy, subdomain_mapping_soft; No collision with a person is required; use controlled models, prepared data, or an accessible simulation. Longer stopping interval supports an average-force claim, not an unsupported peak-force claim. |
| `ngss.HS-PS2-5.g9` | `u.science.ngss.hs-ps2-5` | band_scope_sequence_pending, sme_accuracy, subdomain_mapping_soft; Use approved apparatus or accessible simulations; distinguish field presence from a changing magnetic flux through a circuit. |
| `ngss.HS-PS3-1.boundaries.g9` | `u.science.ngss.hs-ps3-1` | band_scope_sequence_pending, scope_conflict, sme_accuracy, subdomain_mapping_soft; Remainder for boundary transfer and computational accounting; the attested ngss.HS-PS3-1 remains limited to energy transfers among objects in a closed system. Closed to matter does not mean isolated from energy. |
| `ngss.HS-PS3-4.g9` | `u.science.ngss.hs-ps3-4` | band_scope_sequence_pending, sme_accuracy, subdomain_mapping_soft; A closed system can exchange energy; insulation is an additional approximation to test or state. Equilibrium temperature is not equal component energy. |
| `ngss.HS-PS4-4.g9` | `u.science.ngss.hs-ps4-4` | band_scope_sequence_pending, sme_accuracy, subdomain_mapping_soft; Use a dated source packet and the stated material conditions; do not infer universal harmlessness or harm from frequency alone. |
| `ngss.HS-LS1-3.g9` | `u.science.ngss.hs-ls1-3` | band_scope_sequence_pending, sme_accuracy; Use a supplied safe protocol or simulation; no bodily stress test is required and homeostasis is a regulated range, not an exactly constant value. |
| `ngss.HS-LS1-4.g9` | `u.science.ngss.hs-ls1-4` | band_scope_sequence_pending, sme_accuracy; Keep ordinary somatic division distinct from meiosis; differentiation does not generally remove unwanted genes. |
| `ngss.HS-LS1-6.g9` | `u.science.ngss.hs-ls1-6` | band_scope_sequence_pending, sme_accuracy; Sugar supplies carbon-containing building material but not every atom required for proteins or other cell components. |
| `ngss.HS-LS1-7.g9` | `u.science.ngss.hs-ls1-7` | band_scope_sequence_pending, sme_accuracy; Preserve the net bond-energy account; do not assess a fixed ATP yield for all cells or conditions. |
| `ngss.HS-LS2-3.g9` | `u.science.ngss.hs-ls2-3` | band_scope_sequence_pending, sme_accuracy; Specify the anaerobic pathway in assessment materials; fermentation and anaerobic respiration are not interchangeable, and not every anaerobic pathway releases carbon dioxide. |
| `ngss.HS-LS2-5.g9` | `u.science.ngss.hs-ls2-5` | band_scope_sequence_pending, sme_accuracy; Photosynthesis and respiration are central exchanges, not the only processes moving or storing carbon across all four spheres. |
| `ngss.HS-LS2-8.g9` | `u.science.ngss.hs-ls2-8` | band_scope_sequence_pending, sme_accuracy; Assess measured outcomes in context; avoid explanations based on organisms acting for the good of the species. |
| `ngss.HS-LS3-3.g9` | `u.science.ngss.hs-ls3-3` | band_scope_sequence_pending, sme_accuracy; State the inheritance model and expression conditions; do not infer that all traits are single-gene, dominant/recessive, or unaffected by environment. |
| `ngss.HS-LS4-1.g9` | `u.science.ngss.hs-ls4-1` | band_scope_sequence_pending, sme_accuracy; Select evidence that is genuinely independent enough for the intended inference; superficial resemblance alone need not establish close ancestry. |
| `ngss.HS-LS4-3.g9` | `u.science.ngss.hs-ls4-3` | band_scope_sequence_pending, sme_accuracy; Keep the heritable trait, environmental condition, differential reproduction, and population timescale explicit. |
| `ngss.HS-LS4-4.g9` | `u.science.ngss.hs-ls4-4` | band_scope_sequence_pending, sme_accuracy; Population adaptation is a multigeneration process; an individual does not intentionally evolve a needed trait. |
| `ngss.HS-LS4-5.g9` | `u.science.ngss.hs-ls4-5` | band_scope_sequence_pending, sme_accuracy; Do not infer speciation from short-term abundance alone; evidence and timescale must match the conclusion. |
| `ngss.HS-ESS1-1.lifetime.g9` | `u.science.ngss.hs-ess1-1` | band_scope_sequence_pending, graph_local_entry_point, scope_conflict, sme_accuracy; Core fusion is taught by ngss.HS-ESS1-1 and nuclear-process modeling by ngss.HS-PS1-8 in the attested graph; this is the local stellar-history start.; Remainder for lifespan and radiation reaching Earth; the attested ngss.HS-ESS1-1 retains fusion production only. NASA Sun facts and stellar-type sources support the stage sequence; use supplied evidence for numeric estimates rather than a fixed unqualified date. |
| `ngss.HS-ESS1-2.g9` | `u.science.ngss.hs-ess1-2` | band_scope_sequence_pending, sme_accuracy; Do not claim every nearby galaxy is receding or portray the Big Bang as an ordinary explosion into pre-existing empty space; source packets must support the intended cosmological inference. |
| `ngss.HS-ESS1-3.g9` | `u.science.ngss.hs-ess1-3` | band_scope_sequence_pending, sme_accuracy; NASA Imagine the Universe element-origin sources distinguish fusion from neutron capture; the assessment must specify a supported pathway rather than claiming one event makes all heavy elements. |
| `ngss.HS-ESS2-3.g9` | `u.science.ngss.hs-ess2-3` | band_scope_sequence_pending, sme_accuracy; The mantle is predominantly solid and deforms over long times; do not draw or describe it as a global ocean of magma. |
| `ngss.HS-ESS1-5.g9` | `u.science.ngss.hs-ess1-5` | band_scope_sequence_pending, sme_accuracy; Different preservation and recycling histories matter; do not equate the oldest surviving crust sample with the exact age of Earth. |
| `ngss.HS-ESS1-6.g9` | `u.science.ngss.hs-ess1-6` | band_scope_sequence_pending, sme_accuracy; Use source-provided ages and uncertainties; surviving Earth rocks alone do not preserve an uninterrupted formation record. |
| `ngss.HS-ESS2-2.g9` | `u.science.ngss.hs-ess2-2` | band_scope_sequence_pending, sme_accuracy; Positive and negative feedback describe amplification and opposition, not whether an outcome is desirable; causal support must be present in the source packet. |
| `ngss.HS-ESS2-6.g9` | `u.science.ngss.hs-ess2-6` | band_scope_sequence_pending, sme_accuracy; Keep stock and flux units distinct and state the interval and boundary; the model must include or explicitly bound relevant transfers. |
| `ngss.HS-ESS2-7.g9` | `u.science.ngss.hs-ess2-7` | band_scope_sequence_pending, sme_accuracy; Chronological association alone is insufficient; the source packet must support both the proposed mechanism and the direction of influence. |
| `ngss.HS-ESS3-1.g9` | `u.science.ngss.hs-ess3-1` | band_scope_sequence_pending, sme_accuracy; Use contextual evidence; environmental conditions influence choices without determining the behavior of every person or community. |
| `ngss.HS-ESS3-3.g9` | `u.science.ngss.hs-ess3-3` | band_scope_sequence_pending, sme_accuracy; Model outputs are conditional scenarios, not certain forecasts; a population’s needs must not be treated as a fixed universal value. |
| `ngss.HS-ETS1-2` | `u.engineering.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-2` | band_scope_sequence_pending, cross_subject_coverage, existing_grade_placement, graph_local_entry_point, legacy_framework_namespace, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale.; External K–8 foundations: ngss.MS-ETS1-1.g6 and ngss.MS-ETS1-2.g6; no cross-graph edge. |
| `ngss.HS-ETS1-3` | `u.engineering.ngss.hs-ets1-3`, `u.science.ngss.hs-ets1-3` | band_scope_sequence_pending, cross_subject_coverage, existing_grade_placement, legacy_framework_namespace, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |
| `ngss.HS-ETS1-4` | `u.engineering.ngss.hs-ets1-4`, `u.science.ngss.hs-ets1-4` | band_scope_sequence_pending, cross_subject_coverage, existing_grade_placement, legacy_framework_namespace, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |
| `ngss.HS-ETS1-2.stem` | `u.engineering.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-2` | band_scope_sequence_pending, cross_subject_coverage, existing_grade_placement, legacy_framework_namespace, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |
| `ngss.HS-ETS1-3.stem` | `u.engineering.ngss.hs-ets1-3`, `u.science.ngss.hs-ets1-3` | band_scope_sequence_pending, cross_subject_coverage, existing_grade_placement, legacy_framework_namespace, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |
| `ngss.HS-ETS1-4.stem` | `u.engineering.ngss.hs-ets1-4`, `u.science.ngss.hs-ets1-4` | band_scope_sequence_pending, cross_subject_coverage, existing_grade_placement, legacy_framework_namespace, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |
| `ngss.HS-ETS1-2.integration` | `u.engineering.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-2` | band_scope_sequence_pending, cross_subject_coverage, graph_local_entry_point, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale.; External defining/decomposing foundations: ngss.HS-ETS1-1.stem and ngss.HS-ETS1-2.stem. |
| `ngss.HS-ETS1-3.priorities` | `u.engineering.ngss.hs-ets1-3`, `u.science.ngss.hs-ets1-3` | band_scope_sequence_pending, cross_subject_coverage, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |
| `ngss.HS-ETS1-4.system-interactions` | `u.engineering.ngss.hs-ets1-4`, `u.science.ngss.hs-ets1-4` | band_scope_sequence_pending, cross_subject_coverage, scope_conflict, subdomain_namespace_conflict; Shared record authored by the coordinating science or engineering owner; see SME engineering sheet for full namespace and scope rationale. |

## social · 9-12

Source: [sme-review-social-9-12.md](sme-review-social-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.social.9.connect-friend-to-help` | `u.social.aivo.relationship-skills.9.connect-friend-to-help` | sme_accuracy; An SME must verify the support map and escalation protocol for the eventual setting; observations are not diagnoses. |
| `aivo.social.9.read-before-signing` | `u.social.aivo.responsible-decision-making.9.read-before-signing` | sme_accuracy, graph_local_entry_point; ccss-ela.8.RI.1 in k12w1-reading-k-8 supplies informational-reading foundations. Future agreement context needs verification; no legal enforceability is claimed. |
| `aivo.social.10.plan-safe-step-back` | `u.social.aivo.relationship-skills.10.plan-safe-step-back` | sme_accuracy; Future scenarios and safety guidance require qualified review; leaving safely must not be scored as success in persuading the other person. |
| `aivo.social.10.risk-with-data` | `u.social.aivo.responsible-decision-making.10.risk-with-data` | sme_accuracy; Future health or road-safety data must be current, sourced, and interpreted with appropriate denominators; no numerical risk claim is authored here. |
| `aivo.social.10.spot-thinking-traps` | `u.social.aivo.self-awareness.10.spot-thinking-traps` | sme_accuracy; Educational reflection, not diagnosis or treatment; future examples must distinguish unsupported predictions from evidence of actual harm. |
| `aivo.social.10.stress-threshold-scale` | `u.social.aivo.self-awareness.10.stress-threshold-scale` | assessment_privacy_choice, sme_accuracy; A scale is a learner-owned noticing aid, not a diagnostic instrument; support choices follow an appropriate verified plan. |
| `aivo.social.10.swap-coping-habit` | `u.social.aivo.self-management.10.swap-coping-habit` | assessment_privacy_choice, sme_accuracy; This educational planning task does not prescribe treatment or ask a learner to stop an established clinical coping plan. |
| `aivo.social.10.summarize-group-barrier` | `u.social.aivo.social-awareness.10.summarize-group-barrier` | sme_accuracy; Future sources require accuracy and respectful-representation review; no group-level claim is asserted without evidence. |
| `aivo.social.11.plan-disclosure-choice` | `u.social.aivo.responsible-decision-making.11.plan-disclosure-choice` | assessment_privacy_choice, sme_accuracy; Disclosure is never required for assessment. Future guidance about legal rights or employer duties must be verified for the jurisdiction and situation. |
| `aivo.social.11.post-secondary-matrix` | `u.social.aivo.responsible-decision-making.11.post-secondary-matrix` | sme_accuracy; Future cost and program information must be dated and verified; hypothetical figures must be labeled. |
| `aivo.social.11.review-mood-data` | `u.social.aivo.self-awareness.11.review-mood-data` | assessment_privacy_choice, sme_accuracy; Patterns are not diagnoses, causal proofs, or instructions to alter treatment. |
| `aivo.social.11.write-accommodation-needs` | `u.social.aivo.self-awareness.11.write-accommodation-needs` | assessment_privacy_choice, sme_accuracy; An SME must verify institution-specific processes and any legal claims in future materials; the task does not promise eligibility or an accommodation outcome. |
| `aivo.social.11.balanced-issue-brief` | `u.social.aivo.social-awareness.11.balanced-issue-brief` | sme_accuracy; Later issue packets require factual verification and source-quality review; fair representation does not require false equivalence. |
| `aivo.social.11.recognize-peer-distress` | `u.social.aivo.social-awareness.11.recognize-peer-distress` | sme_accuracy; Qualified review must verify warning-sign examples and local escalation resources; ordinary communication differences are not inherently distress signals. |
| `aivo.social.12.map-support-network` | `u.social.aivo.relationship-skills.12.map-support-network` | assessment_privacy_choice, sme_accuracy; Authentic contacts require learner consent; role-play assesses outreach when privacy or access prevents live contact. Neither option claims services have accepted the learner. |
| `aivo.social.12.mentor-younger-student` | `u.social.aivo.relationship-skills.12.mentor-younger-student` | sme_accuracy; Future activities require verified program safeguarding and role boundaries; the skill does not authorize unsupervised contact. |
| `aivo.social.12.evaluate-contract-offer` | `u.social.aivo.responsible-decision-making.12.evaluate-contract-offer` | sme_accuracy; Future documents and adviser routes require jurisdiction-specific review. No legal enforceability or entitlement claim is made here. |
| `aivo.social.12.post-grad-checkin` | `u.social.aivo.self-awareness.12.post-grad-checkin` | assessment_privacy_choice, sme_accuracy; Support contact details and urgent routes must be verified before use; the routine is not a mental-health screening instrument. |
| `aivo.social.12.portable-regulation-plan` | `u.social.aivo.self-management.12.portable-regulation-plan` | assessment_privacy_choice, sme_accuracy; This learner-controlled plan complements rather than changes any clinical plan; effectiveness is evaluated from experience, not promised. |
| `aivo.social.12.assess-community-need` | `u.social.aivo.social-awareness.12.assess-community-need` | sme_accuracy; Future community evidence requires source/context verification; interview participation and personal disclosure remain voluntary. |

## social-studies · 9-12

Source: [sme-review-social-studies-9-12.md](sme-review-social-studies-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `c3.9-12.D2.His.14` | `u.social-studies.c3.d2-his-14-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D2.His.5` | `u.social-studies.c3.d2-his-5-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict |
| `c3.9-12.D2.Civ.8` | `u.social-studies.c3.d2-civ-8-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict |
| `c3.9-12.D2.Geo.2` | `u.social-studies.c3.d2-geo-2-9-12` | band_scope_sequence_pending, scope_conflict, graph_local_entry_point |
| `c3.9-12.D2.Eco.1` | `u.social-studies.c3.d2-eco-1-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict, graph_local_entry_point |
| `c3.9-12.D2.Eco.15` | `u.social-studies.c3.d2-eco-15-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict |
| `c3.9-12.D3.Src.2` | `u.social-studies.c3.d3-2-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict |
| `c3.9-12.D4.Com.3` | `u.social-studies.c3.d4-3-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict |
| `c3.9-12.D4.Act.7` | `u.social-studies.c3.d4-7-9-12` | band_scope_sequence_pending, existing_grade_placement, scope_conflict |
| `c3.9-12.D1.Q1.enduring-issue` | `u.social-studies.c3.d1-1-9-12` | band_scope_sequence_pending, code_match_content_mismatch, graph_local_entry_point |
| `c3.9-12.D3.Src.2.expert-appraisal` | `u.social-studies.c3.d3-2-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D4.Com.3.audience-venues` | `u.social-studies.c3.d4-3-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D4.Act.7.action-options` | `u.social-studies.c3.d4-7-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D4.8` | `u.social-studies.c3.d4-8-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.1` | `u.social-studies.c3.d2-civ-1-9-12` | band_scope_sequence_pending, sme_accuracy, graph_local_entry_point |
| `c3.9-12.D2.Civ.2` | `u.social-studies.c3.d2-civ-2-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.3` | `u.social-studies.c3.d2-civ-3-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.4` | `u.social-studies.c3.d2-civ-4-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.6` | `u.social-studies.c3.d2-civ-6-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.8.civic-principles` | `u.social-studies.c3.d2-civ-8-9-12` | band_scope_sequence_pending, sme_accuracy, scope_conflict |
| `c3.9-12.D2.Civ.10` | `u.social-studies.c3.d2-civ-10-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.11` | `u.social-studies.c3.d2-civ-11-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.12` | `u.social-studies.c3.d2-civ-12-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Civ.14` | `u.social-studies.c3.d2-civ-14-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.1.policy-distribution` | `u.social-studies.c3.d2-eco-1-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D2.Eco.2` | `u.social-studies.c3.d2-eco-2-9-12` | band_scope_sequence_pending, sme_accuracy, graph_local_entry_point |
| `c3.9-12.D2.Eco.3` | `u.social-studies.c3.d2-eco-3-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.4` | `u.social-studies.c3.d2-eco-4-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.5.competition` | `u.social-studies.c3.d2-eco-5-9-12` | band_scope_sequence_pending, sme_accuracy, code_match_content_mismatch |
| `c3.9-12.D2.Eco.6` | `u.social-studies.c3.d2-eco-6-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.7` | `u.social-studies.c3.d2-eco-7-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.8` | `u.social-studies.c3.d2-eco-8-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.9` | `u.social-studies.c3.d2-eco-9-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.10` | `u.social-studies.c3.d2-eco-10-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.11` | `u.social-studies.c3.d2-eco-11-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.12` | `u.social-studies.c3.d2-eco-12-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.13` | `u.social-studies.c3.d2-eco-13-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.14` | `u.social-studies.c3.d2-eco-14-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Eco.15.globalization-consequences` | `u.social-studies.c3.d2-eco-15-9-12` | band_scope_sequence_pending, sme_accuracy, scope_conflict |
| `c3.9-12.D2.His.5.continuing-perspectives` | `u.social-studies.c3.d2-his-5-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D2.His.14.effects` | `u.social-studies.c3.d2-his-14-9-12` | band_scope_sequence_pending, scope_conflict |
| `c3.9-12.D2.Geo.1` | `u.social-studies.c3.d2-geo-1-9-12` | band_scope_sequence_pending, sme_accuracy, graph_local_entry_point |
| `c3.9-12.D2.Geo.2.spatial-dynamics` | `u.social-studies.c3.d2-geo-2-9-12` | band_scope_sequence_pending, sme_accuracy, scope_conflict |
| `c3.9-12.D2.Geo.3` | `u.social-studies.c3.d2-geo-3-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.4` | `u.social-studies.c3.d2-geo-4-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.5` | `u.social-studies.c3.d2-geo-5-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.6` | `u.social-studies.c3.d2-geo-6-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.7` | `u.social-studies.c3.d2-geo-7-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.8` | `u.social-studies.c3.d2-geo-8-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.9` | `u.social-studies.c3.d2-geo-9-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.10.trade-land-use` | `u.social-studies.c3.d2-geo-10-9-12` | band_scope_sequence_pending, sme_accuracy, code_match_content_mismatch |
| `c3.9-12.D2.Geo.11` | `u.social-studies.c3.d2-geo-11-9-12` | band_scope_sequence_pending, sme_accuracy |
| `c3.9-12.D2.Geo.12` | `u.social-studies.c3.d2-geo-12-9-12` | band_scope_sequence_pending, sme_accuracy |
| `aivo.social-studies.9.election-influencers` | `u.social-studies.aivo.civics.9.election-influencers` | sme_accuracy |
| `aivo.social-studies.9.influence-between-elections` | `u.social-studies.aivo.civics.9.influence-between-elections` | sme_accuracy |
| `aivo.social-studies.9.presidential-parliamentary` | `u.social-studies.aivo.civics.9.presidential-parliamentary` | sme_accuracy |
| `aivo.social-studies.9.cost-benefit-decision` | `u.social-studies.aivo.economics.9.cost-benefit-decision` | sme_accuracy |
| `aivo.social-studies.9.market-structure-sort` | `u.social-studies.aivo.economics.9.market-structure-sort` | sme_accuracy |
| `aivo.social-studies.9.price-controls-effects` | `u.social-studies.aivo.economics.9.price-controls-effects` | sme_accuracy |
| `aivo.social-studies.9.border-change-maps` | `u.social-studies.aivo.geography-in-social-studies.9.border-change-maps` | sme_accuracy |
| `aivo.social-studies.9.resource-geopolitics-case` | `u.social-studies.aivo.geography-in-social-studies.9.resource-geopolitics-case` | sme_accuracy |
| `aivo.social-studies.9.imperialism-two-views` | `u.social-studies.aivo.history.9.imperialism-two-views` | sme_accuracy |
| `aivo.social-studies.9.industrial-workers-compare` | `u.social-studies.aivo.history.9.industrial-workers-compare` | sme_accuracy |
| `aivo.social-studies.9.ww1-causes-ranked` | `u.social-studies.aivo.history.9.ww1-causes-ranked` | sme_accuracy |
| `aivo.social-studies.9.car-vs-transit` | `u.social-studies.aivo.personal-finance.9.car-vs-transit` | sme_accuracy, graph_local_entry_point |
| `aivo.social-studies.9.first-job-budget` | `u.social-studies.aivo.personal-finance.9.first-job-budget` | sme_accuracy, graph_local_entry_point |
| `aivo.social-studies.9.insurance-basics` | `u.social-studies.aivo.personal-finance.9.insurance-basics` | sme_accuracy |
| `aivo.social-studies.10.human-rights-compare` | `u.social-studies.aivo.civics.10.human-rights-compare` | sme_accuracy |
| `aivo.social-studies.10.map-local-policy-power` | `u.social-studies.aivo.civics.10.map-local-policy-power` | sme_accuracy |
| `aivo.social-studies.10.un-conflict-case` | `u.social-studies.aivo.civics.10.un-conflict-case` | sme_accuracy |
| `aivo.social-studies.10.crisis-cause-response` | `u.social-studies.aivo.economics.10.crisis-cause-response` | sme_accuracy |
| `aivo.social-studies.10.economy-health-report` | `u.social-studies.aivo.economics.10.economy-health-report` | sme_accuracy |
| `aivo.social-studies.10.fed-policy-tools` | `u.social-studies.aivo.economics.10.fed-policy-tools` | sme_accuracy |
| `aivo.social-studies.10.colonial-borders-conflicts` | `u.social-studies.aivo.geography-in-social-studies.10.colonial-borders-conflicts` | sme_accuracy |
| `aivo.social-studies.10.population-flow-patterns` | `u.social-studies.aivo.geography-in-social-studies.10.population-flow-patterns` | sme_accuracy |
| `aivo.social-studies.10.decolonization-paths` | `u.social-studies.aivo.history.10.decolonization-paths` | sme_accuracy |
| `aivo.social-studies.10.holocaust-steps-evidence` | `u.social-studies.aivo.history.10.holocaust-steps-evidence` | sme_accuracy |
| `aivo.social-studies.10.ww2-causes-links` | `u.social-studies.aivo.history.10.ww2-causes-links` | sme_accuracy |
| `aivo.social-studies.10.award-letter-real-cost` | `u.social-studies.aivo.personal-finance.10.award-letter-real-cost` | sme_accuracy |
| `aivo.social-studies.10.pathway-cost-compare` | `u.social-studies.aivo.personal-finance.10.pathway-cost-compare` | sme_accuracy |
| `aivo.social-studies.10.w2-tax-computation` | `u.social-studies.aivo.personal-finance.10.w2-tax-computation` | sme_accuracy |
| `aivo.social-studies.11.civil-disobedience-compare` | `u.social-studies.aivo.civics.11.civil-disobedience-compare` | sme_accuracy |
| `aivo.social-studies.11.electoral-college-debate` | `u.social-studies.aivo.civics.11.electoral-college-debate` | sme_accuracy |
| `aivo.social-studies.11.interpretation-shifts` | `u.social-studies.aivo.civics.11.interpretation-shifts` | sme_accuracy |
| `aivo.social-studies.11.comparative-advantage-table` | `u.social-studies.aivo.economics.11.comparative-advantage-table` | sme_accuracy |
| `aivo.social-studies.11.globalization-evidence` | `u.social-studies.aivo.economics.11.globalization-evidence` | sme_accuracy |
| `aivo.social-studies.11.inequality-policy-compare` | `u.social-studies.aivo.economics.11.inequality-policy-compare` | sme_accuracy |
| `aivo.social-studies.11.gis-layers-policy` | `u.social-studies.aivo.geography-in-social-studies.11.gis-layers-policy` | sme_accuracy |
| `aivo.social-studies.11.redlining-lasting-patterns` | `u.social-studies.aivo.geography-in-social-studies.11.redlining-lasting-patterns` | sme_accuracy |
| `aivo.social-studies.11.civil-rights-strategies` | `u.social-studies.aivo.history.11.civil-rights-strategies` | sme_accuracy |
| `aivo.social-studies.11.cold-war-flashpoints` | `u.social-studies.aivo.history.11.cold-war-flashpoints` | sme_accuracy |
| `aivo.social-studies.11.depression-new-deal` | `u.social-studies.aivo.history.11.depression-new-deal` | sme_accuracy |
| `aivo.social-studies.11.investment-risk-return` | `u.social-studies.aivo.personal-finance.11.investment-risk-return` | sme_accuracy |
| `aivo.social-studies.11.rent-vs-buy` | `u.social-studies.aivo.personal-finance.11.rent-vs-buy` | sme_accuracy |
| `aivo.social-studies.11.start-early-compounding` | `u.social-studies.aivo.personal-finance.11.start-early-compounding` | sme_accuracy |
| `aivo.social-studies.12.civic-action-plan` | `u.social-studies.aivo.civics.12.civic-action-plan` | sme_accuracy |
| `aivo.social-studies.12.constitutional-question-brief` | `u.social-studies.aivo.civics.12.constitutional-question-brief` | sme_accuracy |
| `aivo.social-studies.12.voter-registration-run` | `u.social-studies.aivo.civics.12.voter-registration-run` | sme_accuracy, scope_conflict |
| `aivo.social-studies.12.currency-shift-effects` | `u.social-studies.aivo.economics.12.currency-shift-effects` | sme_accuracy |
| `aivo.social-studies.12.policy-debate-brief` | `u.social-studies.aivo.economics.12.policy-debate-brief` | sme_accuracy |
| `aivo.social-studies.12.climate-shift-scenarios` | `u.social-studies.aivo.geography-in-social-studies.12.climate-shift-scenarios` | sme_accuracy |
| `aivo.social-studies.12.current-event-roots` | `u.social-studies.aivo.history.12.current-event-roots` | sme_accuracy |
| `aivo.social-studies.12.benefits-total-comp` | `u.social-studies.aivo.personal-finance.12.benefits-total-comp` | sme_accuracy |
| `aivo.social-studies.12.post-grad-plan` | `u.social-studies.aivo.personal-finance.12.post-grad-plan` | sme_accuracy |
| `aivo.social-studies.12.sample-1040` | `u.social-studies.aivo.personal-finance.12.sample-1040` | sme_accuracy |

## speech · 9-12

Source: [sme-review-speech-9-12.md](sme-review-speech-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ccss-ela.SL.9-10.4` | `u.speech.ccss-ela.sl-9-10-4` | attested_modality_wording, communication_access, existing_grade_placement, hs_band_scope_sequence_pending, legacy_subject_namespace, no_eye_contact_requirement, no_timed_pressure, scope_conflict; The protected grade-10 description retains followable reasoning, audience orientation, and pacing. The new grade-9-pinned ccss-ela.SL.9-10.4.purpose-evidence supplies explicit selection/development of evidence and purpose/audience/task fit. Existing eye-contact wording is unchanged; evidence implements the binding accessible-participation rule. |
| `ccss-ela.SL.9-10.4.purpose-evidence` | `u.speech.ccss-ela.sl-9-10-4` | communication_access, hs_band_scope_sequence_pending, oral_modality_access, scope_conflict; The attested ccss-ela.SL.9-10.4 retains followable reasoning and audience access; this draft remainder explicitly teaches evidence selection, development, concision, and purpose/audience/task fit. |
| `aivo.speech.10.teach-about-stuttering` | `u.speech.aivo.fluency.10.teach-about-stuttering` | graph_local_entry_point, aivo_native_scope, current_resource_check, privacy_and_consent, sme_accuracy, stuttering_acceptance; Graph-local health-literacy lesson: current source-supported information and earlier support-request work such as aivo.speech.8.request-accommodation are external foundations. The learner need not disclose a personal condition or demonstrate debate performance to teach these facts. |
| `aivo.speech.10.compare-voice-states` | `u.speech.aivo.voice.10.compare-voice-states` | graph_local_entry_point, aivo_native_scope, body_autonomy, private_sample_choice, slp_plan_required, sme_accuracy, source_scope_adaptation; Graph-local voice-observation start: aivo.speech.7.hear-own-strain in the K–8 graph develops comparison of existing voice examples. Sustained projection is not a prerequisite and fatigue is never induced to obtain a sample. |
| `aivo.speech.11.activity-voice-routine` | `u.speech.aivo.voice.11.activity-voice-routine` | aivo_native_scope, individual_health_plan, sme_accuracy |
| `aivo.speech.11.know-when-to-seek-help` | `u.speech.aivo.voice.11.know-when-to-seek-help` | graph_local_entry_point, aivo_native_scope, current_resource_check, sme_accuracy, source_health_threshold_review; The source gives over-two-weeks as an example; NIDCD’s public hoarseness page gives more than three weeks and earlier help for specified concerning symptoms. A two-week classroom check-in can trigger a report, but this draft does not assert one universal diagnostic or waiting threshold; qualified current guidance governs referral.; Graph-local help-seeking start: earlier voice-concern recognition includes aivo.speech.7.hear-own-strain. Reporting a concern must not depend on producing or comparing a personal voice recording. |
| `aivo.speech.12.independent-voice-routine` | `u.speech.aivo.voice.12.independent-voice-routine` | longitudinal_evidence_required, aivo_native_scope, body_autonomy, individual_health_plan, sme_accuracy; Self-management can include assistive reminders and does not require natural-voice use or drinking contrary to medical guidance.; Daily management is observed over actual days; preparing a schedule or completing one rehearsal does not establish the repeated routine. |
| `aivo.speech.12.plan-career-voice-care` | `u.speech.aivo.voice.12.plan-career-voice-care` | aivo_native_scope, individual_health_plan, privacy_and_consent, sme_accuracy; Analyzing a future role’s demands does not require prior mastery of independent daily voice care. |

## speech · K-8

Source: [sme-review-speech.md](sme-review-speech.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ccss-ela.7.SL.4` | `u.speech.ccss.sl-7-4` | communication_access, graph_local_entry_point, legacy_code_respelling, legacy_subject_namespace, scope_conflict; Presentation foundations such as ccss-ela.SL.6.4.speech are in the separate speech expansion graph; the existing graph’s empty prerequisite list is preserved.; The protected description teaches a presentation with reasons and evidence; focused emphasis, selected details, and accessible delivery are completed by ccss-ela.SL.7.4.emphasis. The protected code 7.SL.4 is the recognized grade-first spelling of source SL.7.4. |
| `aivo.speech.k.sort-voice-habits` | `u.speech.aivo.voice.k.sort-voice-habits` | aivo_native_scope, body_autonomy, graph_local_entry_point, sme_accuracy; This starts the local voice-care strand; scenarios do not require the learner to produce a particular voice. |
| `aivo.speech.1.gentle-throat-clear` | `u.speech.aivo.voice.1.gentle-throat-clear` | aivo_native_scope, individual_health_plan, sme_accuracy, source_health_judgment, source_scope_adaptation; The source’s hard-swallow phrase is not a universal prescription. Swallowing or drinking restrictions and persistent symptoms require qualified guidance.; The evidence checks a safe choice and support request, not performance of swallowing or drinking. Actual use is a separate observation only when a qualified individual plan permits it; a scenario response must not be reported as motor or clinical mastery.; Independent review: Disclose that safe scenario selection does not attest use of a throat-clearing alternative; retain qualified individual guidance. |
| `aivo.speech.2.rate-daily-voice` | `u.speech.aivo.voice.2.rate-daily-voice` | aivo_native_scope, body_autonomy, private_sample_choice, sme_accuracy; Independent review: Use the basic voice-care awareness foundation instead of unrelated performance prerequisites. |
| `aivo.speech.3.vocal-care-checklist` | `u.speech.aivo.voice.3.vocal-care-checklist` | aivo_native_scope, individual_health_plan, private_sample_choice, sme_accuracy; Independent review: Retain the relevant daily self-check foundation and remove the unrelated throat-clearing gate. |
| `aivo.speech.4.spot-vocal-fatigue` | `u.speech.aivo.voice.4.spot-vocal-fatigue` | aivo_native_scope, body_autonomy, private_sample_choice, sme_accuracy; Independent review: Keep the simpler daily voice-feeling check as the relevant foundation. |
| `aivo.speech.6.track-voice-habits` | `u.speech.aivo.voice.6.track-voice-habits` | aivo_native_scope, individual_health_plan, private_sample_choice, sme_accuracy; Independent review: Use actual or supplied permitted intake and rest records, keeping units, context, and limitations explicit. |
| `ccss-ela.SL.7.4.emphasis` | `u.speech.ccss.sl-7-4` | communication_access, no_eye_contact_requirement, no_timed_pressure, oral_modality_access, scope_conflict; The existing ccss-ela.7.SL.4 retains presentation of reasons and evidence; this draft remainder adds focused structure, selected emphasis, and accessible delivery choices.; Independent review: Use an annotated presentation plan with facts, details, examples, focused organization, and accessible emphasis. |
| `aivo.speech.7.hear-own-strain` | `u.speech.aivo.voice.7.hear-own-strain` | aivo_native_scope, private_sample_choice, slp_plan_required, sme_accuracy; A recording alone cannot diagnose vocal strain; self-reported comfort and qualified assessment remain necessary.; Independent review: Keep recognition of vocal fatigue as the relevant foundation. |
| `aivo.speech.8.ride-voice-change` | `u.speech.aivo.voice.8.ride-voice-change` | aivo_native_scope, body_autonomy, mode_specific_evidence, sme_accuracy; Variation in timing and pattern is expected; no required pitch, gendered sound, or diagnostic inference is built into the target. |

## world-languages · 9-12

Source: [sme-review-world-languages-9-12.md](sme-review-world-languages-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.world-languages.9.cite-crosscurricular-sources` | `u.world-languages.aivo.connections-comparisons-communities.9.cite-crosscurricular-sources` | sme_accuracy: cross-disciplinary facts require source checks |
| `aivo.world-languages.9.compare-time-expression` | `u.world-languages.aivo.connections-comparisons-communities.9.compare-time-expression` | language_pair_fit; sme_accuracy: tense, aspect, and mood are not interchangeable |
| `aivo.world-languages.9.correct-stereotypes-evidence` | `u.world-languages.aivo.culture.9.correct-stereotypes-evidence` | culture_context; sme_accuracy: source diversity and respectful framing |
| `aivo.world-languages.9.film-scene-storyline` | `u.world-languages.aivo.interpretive-listening.9.film-scene-storyline` | graph_local_entry_point: aivo.world-languages.4.sequence-dialogue-frames and aivo.world-languages.8.summarize-podcast-segment in k12w2-world-languages-k-8; sequence and main-point listening precede the scene analysis; listening_access; sme_accuracy: emotion inferred from context, not appearance alone |
| `aivo.world-languages.9.news-clip-details` | `u.world-languages.aivo.interpretive-listening.9.news-clip-details` | graph_local_entry_point: aivo.world-languages.8.summarize-podcast-segment in k12w2-world-languages-k-8; main-point listening is an external foundation; listening_access; sme_accuracy: news sources must be dated and verified |
| `aivo.world-languages.9.interpret-infographics` | `u.world-languages.aivo.interpretive-reading.9.interpret-infographics` | graph_local_entry_point: aivo.world-languages.4.scan-authentic-details and aivo.world-languages.8.summarize-article-points in k12w2-world-languages-k-8; reading labels and preserving information are external foundations; sme_accuracy: verify data and avoid unsupported causal claims |
| `aivo.world-languages.9.loanword-conventions` | `u.world-languages.aivo.scripts-writing-systems.9.loanword-conventions` | graph_local_entry_point: aivo.world-languages.4.spell-without-model and aivo.world-languages.6.use-script-dictionary in k12w2-world-languages-k-8; orthographic recall and reference lookup are external foundations; script_fit; sme_accuracy: conventions vary by language and source |
| `aivo.world-languages.10.community-project-contribution` | `u.world-languages.aivo.connections-comparisons-communities.10.community-project-contribution` | consented_exchange; authentic_application; sme_accuracy: novice work is not certified or high-stakes translation |
| `aivo.world-languages.10.profile-bilingual-professional` | `u.world-languages.aivo.connections-comparisons-communities.10.profile-bilingual-professional` | sme_accuracy: career claims require evidence; consented_exchange; prerequisite_scope: removed a prerequisite that is not needed for the assessed response or content |
| `aivo.world-languages.10.media-cultural-values` | `u.world-languages.aivo.culture.10.media-cultural-values` | culture_context; sme_accuracy: interpretation is source-specific |
| `aivo.world-languages.10.regional-diversity-explain` | `u.world-languages.aivo.culture.10.regional-diversity-explain` | culture_context; sme_accuracy: regional and dialect evidence |
| `aivo.world-languages.10.detect-speaker-attitude` | `u.world-languages.aivo.interpretive-listening.10.detect-speaker-attitude` | listening_access; sme_accuracy: prosody is context- and variety-dependent, not a diagnosis |
| `aivo.world-languages.10.notes-news-report` | `u.world-languages.aivo.interpretive-listening.10.notes-news-report` | listening_access; own_pace; sme_accuracy: date and source context |
| `aivo.world-languages.10.edit-script-errors` | `u.world-languages.aivo.scripts-writing-systems.10.edit-script-errors` | script_fit; sme_accuracy: legitimate variants are not errors |
| `aivo.world-languages.10.interpret-digital-shorthand` | `u.world-languages.aivo.scripts-writing-systems.10.interpret-digital-shorthand` | script_fit; sme_accuracy: digital conventions vary by community and date |
| `aivo.world-languages.11.compare-rhetorical-conventions` | `u.world-languages.aivo.connections-comparisons-communities.11.compare-rhetorical-conventions` | language_pair_fit; culture_context; sme_accuracy: conventions depend on genre and community |
| `aivo.world-languages.11.global-issue-media` | `u.world-languages.aivo.connections-comparisons-communities.11.global-issue-media` | sme_accuracy: current issue packets need dated verification; bounded_source_comparison |
| `aivo.world-languages.11.analyze-cultural-art` | `u.world-languages.aivo.culture.11.analyze-cultural-art` | culture_context; sme_accuracy: attribution, context, and rights |
| `aivo.world-languages.11.history-shapes-institutions` | `u.world-languages.aivo.culture.11.history-shapes-institutions` | culture_context; sme_accuracy: history, present facts, and causal interpretation |
| `aivo.world-languages.11.discuss-current-events` | `u.world-languages.aivo.interpersonal-communication.11.discuss-current-events` | sme_accuracy: current sources must be checked |
| `aivo.world-languages.11.accent-register-differences` | `u.world-languages.aivo.interpretive-listening.11.accent-register-differences` | listening_access; own_pace: no near-natural-speed mastery claim; sme_accuracy: do not identify nationality from accent alone |
| `aivo.world-languages.11.fact-opinion-bias` | `u.world-languages.aivo.interpretive-reading.11.fact-opinion-bias` | sme_accuracy: bias is not inferred solely from disagreement |
| `aivo.world-languages.11.creative-writing-piece` | `u.world-languages.aivo.presentational-writing.11.creative-writing-piece` | language_pair_fit; sme_accuracy: idiomatic meaning and appropriateness |
| `aivo.world-languages.11.researched-report-citations` | `u.world-languages.aivo.presentational-writing.11.researched-report-citations` | source_attribution; sme_accuracy: factual/source quality review |
| `aivo.world-languages.11.calligraphy-typography-sample` | `u.world-languages.aivo.scripts-writing-systems.11.calligraphy-typography-sample` | script_fit; culture_context; motor_access; sme_accuracy: style context and permitted use; prerequisite_scope: removed a prerequisite that is not needed for the assessed response or content |
| `aivo.world-languages.12.capstone-community-project` | `u.world-languages.aivo.connections-comparisons-communities.12.capstone-community-project` | consented_exchange; authentic_application; sme_accuracy: beneficiary feedback and impact limits; prerequisite_scope: retains genuine community-contribution and negotiated-planning foundations; a formal interview and researched report are optional project methods |
| `aivo.world-languages.12.insider-viewpoints-issue` | `u.world-languages.aivo.culture.12.insider-viewpoints-issue` | culture_context; sme_accuracy: current issue and source positioning |
| `aivo.world-languages.12.infer-implied-meaning` | `u.world-languages.aivo.interpretive-listening.12.infer-implied-meaning` | listening_access; culture_context; sme_accuracy: humor and references are context-specific |
| `aivo.world-languages.12.analyze-theme-tone` | `u.world-languages.aivo.interpretive-reading.12.analyze-theme-tone` | culture_context; sme_accuracy: context and interpretation |
| `aivo.world-languages.12.synthesize-multiple-sources` | `u.world-languages.aivo.interpretive-reading.12.synthesize-multiple-sources` | source_attribution; sme_accuracy: source reliability and limits |
| `aivo.world-languages.12.compare-script-systems` | `u.world-languages.aivo.scripts-writing-systems.12.compare-script-systems` | script_fit; sme_accuracy: writing-system classifications have mixed cases; prerequisite_scope: removed a prerequisite that is not needed for the assessed response or content |

## world-languages · K-8

Source: [sme-review-world-languages.md](sme-review-world-languages.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `aivo.world-languages.K.spot-language-around` | `u.world-languages.aivo.connections-comparisons-communities.k.spot-language-around` | strand_opener; sme_accuracy: verify language identification; scripts may be shared |
| `aivo.world-languages.1.sort-culture-products` | `u.world-languages.aivo.culture.1.sort-culture-products` | culture_context; sme_accuracy: origin and use are different claims |
| `aivo.world-languages.1.match-symbols-sounds` | `u.world-languages.aivo.scripts-writing-systems.1.match-symbols-sounds` | script_fit; sme_accuracy: avoid assuming every character has one sound; prerequisite_scope: symbol-to-picture work does not require prior auditory word recognition |
| `aivo.world-languages.2.find-new-sounds` | `u.world-languages.aivo.connections-comparisons-communities.2.find-new-sounds` | language_pair_fit; sme_accuracy: language and dialect inventories must be verified |
| `aivo.world-languages.2.holiday-symbols-identify` | `u.world-languages.aivo.culture.2.holiday-symbols-identify` | culture_context; sme_accuracy: symbols are not unique identifiers without context |
| `aivo.world-languages.2.identify-special-marks` | `u.world-languages.aivo.scripts-writing-systems.2.identify-special-marks` | script_fit; sme_accuracy: effects and applicability depend on language and script |
| `aivo.world-languages.3.picture-dictionary-facts` | `u.world-languages.aivo.connections-comparisons-communities.3.picture-dictionary-facts` | sme_accuracy: verify both subject fact and translation |
| `aivo.world-languages.3.decode-sound-symbol` | `u.world-languages.aivo.scripts-writing-systems.3.decode-sound-symbol` | script_fit; sme_accuracy: no universal one-symbol-one-sound rule |
| `aivo.world-languages.3.write-symbol-set` | `u.world-languages.aivo.scripts-writing-systems.3.write-symbol-set` | script_fit; memory_condition; sme_accuracy: many scripts have no finite alphabet-sized basic set; prerequisite_scope: removed a prerequisite that is not needed for the assessed response or content |
| `aivo.world-languages.4.find-borrowed-words` | `u.world-languages.aivo.connections-comparisons-communities.4.find-borrowed-words` | language_pair_fit; sme_accuracy: verify borrowing direction and intermediary languages |
| `aivo.world-languages.4.research-simple-sources` | `u.world-languages.aivo.connections-comparisons-communities.4.research-simple-sources` | sme_accuracy: subject facts and source language need verification |
| `aivo.world-languages.4.landmarks-foods-arts` | `u.world-languages.aivo.culture.4.landmarks-foods-arts` | culture_context; sme_accuracy: location and attribution |
| `aivo.world-languages.4.scan-authentic-details` | `u.world-languages.aivo.interpretive-reading.4.scan-authentic-details` | sme_accuracy: verify document/date/currency conventions |
| `aivo.world-languages.5.present-crosscurricular-fact` | `u.world-languages.aivo.connections-comparisons-communities.5.present-crosscurricular-fact` | sme_accuracy: verify factual interpretation |
| `aivo.world-languages.5.famous-figures-match` | `u.world-languages.aivo.culture.5.famous-figures-match` | culture_context; sme_accuracy: biography and attribution |
| `aivo.world-languages.5.present-tradition-reason` | `u.world-languages.aivo.culture.5.present-tradition-reason` | culture_context; sme_accuracy: participant perspective requires evidence |
| `aivo.world-languages.5.audio-main-idea` | `u.world-languages.aivo.interpretive-listening.5.audio-main-idea` | listening_access; sme_accuracy: tone does not prove private emotion |
| `aivo.world-languages.5.type-input-method` | `u.world-languages.aivo.scripts-writing-systems.5.type-input-method` | script_fit; motor_access; sme_accuracy: input method and candidate behavior are tool-specific; prerequisite_scope: input-method control can use a written model and does not require spelling recall |
| `aivo.world-languages.6.compare-idioms-proverbs` | `u.world-languages.aivo.connections-comparisons-communities.6.compare-idioms-proverbs` | language_pair_fit; culture_context; sme_accuracy: idiom history and usage |
| `aivo.world-languages.6.product-practice-link` | `u.world-languages.aivo.culture.6.product-practice-link` | culture_context; sme_accuracy: object use and context |
| `aivo.world-languages.6.use-script-dictionary` | `u.world-languages.aivo.scripts-writing-systems.6.use-script-dictionary` | script_fit; sme_accuracy: dictionary ordering is language- and edition-specific; prerequisite_scope: reference lookup may use an ordering guide; recall of the whole symbol inventory is not required |
| `aivo.world-languages.7.analyze-formality-systems` | `u.world-languages.aivo.connections-comparisons-communities.7.analyze-formality-systems` | language_pair_fit; sme_accuracy: grammatical categories and social identities differ |
| `aivo.world-languages.7.crossclass-target-sources` | `u.world-languages.aivo.connections-comparisons-communities.7.crossclass-target-sources` | sme_accuracy: verify subject evidence and interpretation |
| `aivo.world-languages.7.explain-practice-perspective` | `u.world-languages.aivo.culture.7.explain-practice-perspective` | culture_context; sme_accuracy: distinguish testimony from inference |
| `aivo.world-languages.7.distinguish-script-variants` | `u.world-languages.aivo.scripts-writing-systems.7.distinguish-script-variants` | script_fit; sme_accuracy: variants and joining conventions |
| `aivo.world-languages.8.geography-history-shapes` | `u.world-languages.aivo.culture.8.geography-history-shapes` | culture_context; sme_accuracy: historical and causal claims require evidence |
| `aivo.world-languages.8.past-event-narrative` | `u.world-languages.aivo.presentational-writing.8.past-event-narrative` | language_pair_fit; privacy_choice; sme_accuracy: do not invent past-tense inflections |
| `aivo.world-languages.8.explain-script-history` | `u.world-languages.aivo.scripts-writing-systems.8.explain-script-history` | script_fit; sme_accuracy: script history and mixed representation |

## writing · 9-12

Source: [sme-review-writing-9-12.md](sme-review-writing-9-12.md).

| Skill | Universe entry | Flags and decision notes |
|---|---|---|
| `ccss-ela.W.9-10.7` | `u.writing.ccss-ela.w-9-10-7` | hs_band_scope_sequence_pending, scope_conflict; The unchanged description covers short projects only. Sustained work, adjustment of the inquiry and synthesis are covered by ccss-ela.W.9-10.7.sustained; both map this entry. Attested grade 10 remains. |
| `ccss-ela.L.11-12.3` | `u.writing.ccss-ela.l-11-12-3`, `u.writing.ccss-ela.l-11-12-3a` | hs_band_scope_sequence_pending, scope_conflict; Composition remains within the unchanged description. ccss-ela.L.11-12.3a.reception supplies the complex-text comprehension remainder; both records map the parent and lettered entry. |
| `ccss-writing.11.W.5` | `u.writing.ccss-ela.w-11-12-5` | hs_band_scope_sequence_pending, scope_conflict; Planning, trying a different approach, rewriting and explicit editing are in ccss-ela.W.11-12.5.replanning. This completion does not widen the original revision description. |
| `ccss-ela.W.11-12.7` | `u.writing.ccss-ela.w-11-12-7` | hs_band_scope_sequence_pending, scope_conflict; Bounded inquiry and explicit scope adaptation are in ccss-ela.W.11-12.7.adaptive-inquiry. The original grade-12 placement remains unchanged. |
| `ccss-writing.12.W.8` | `u.writing.ccss-ela.w-11-12-8` | hs_band_scope_sequence_pending, scope_conflict; Advanced search, source balance and a specified citation format are in ccss-ela.W.11-12.8.retrieval-citation. Original grade 12 remains; this completion claims only evaluation, synthesis and avoiding plagiarism. |
| `ccss-ela.W.9-10.7.sustained` | `u.writing.ccss-ela.w-9-10-7` | hs_band_scope_sequence_pending, scope_conflict; The attested W.9-10.7 teaches a short multisource project; this draft covers sustained work, adaptive scope, and explicit synthesis. |
| `ccss-ela.L.11-12.3a.reception` | `u.writing.ccss-ela.l-11-12-3`, `u.writing.ccss-ela.l-11-12-3a` | hs_band_scope_sequence_pending, scope_conflict; The attested L.11-12.3 covers syntax and style in composition; this remainder covers comprehension of complex syntax and reference-supported interpretation. |
| `ccss-ela.W.11-12.5.replanning` | `u.writing.ccss-ela.w-11-12-5` | hs_band_scope_sequence_pending, scope_conflict; The attested ccss-writing.11.W.5 covers revising structure, evidence, and style; this draft adds planning, a different approach, rewriting and explicit editing. |
| `ccss-ela.W.11-12.7.adaptive-inquiry` | `u.writing.ccss-ela.w-11-12-7` | hs_band_scope_sequence_pending, scope_conflict; The attested W.11-12.7 teaches sustained multisource synthesis; this draft adds bounded inquiry and explicit scope adaptation. |
| `ccss-ela.W.11-12.8.retrieval-citation` | `u.writing.ccss-ela.w-11-12-8` | hs_band_scope_sequence_pending, scope_conflict; The attested ccss-writing.12.W.8 covers evaluation, synthesis and avoiding plagiarism; advanced retrieval, balanced source selection and explicit citation format are this draft’s remainder. |
| `ccss-ela.W.11-12.9a` | `u.writing.ccss-ela.w-11-12-9a` | hs_band_scope_sequence_pending, sme_accuracy; Later item sources and period/context notes require verification; no unsourced historical facts are authored here. |
| `ccss-ela.W.11-12.9b` | `u.writing.ccss-ela.w-11-12-9b` | hs_band_scope_sequence_pending, sme_accuracy; Future source excerpts and historical/legal context require SME verification. |

