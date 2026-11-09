import type { AtlasPlaceSortState } from "./atlas-place-sort.js";

const questions: Record<AtlasPlaceSortState["focus"], string> = {
  familiar_place: "What kind of place is it?",
  goods_services: "Does the customer receive a thing, work done, or both?",
  weather_clothing: "Which weather does this protection suit?",
  season_match: "Which supplied season matches this clue?",
  land_water_scene: "Is most of this scene land or water?",
  renewable_sort: "Does this source replenish, form slowly, or describe reuse?",
  push_pull: "Does this condition push from the origin, pull toward the destination, or do both?",
  hazard_plan_steps: "Which order follows the supplied safety plan?",
  then_now_order: "How did this place change from earliest to latest?",
  daily_places_order: "Which place comes first, next and last in this supplied day?",
  transport_mode_fit: "Which travel environment fits the vehicle or trip constraint?",
  home_type_features: "Which supplied home type has this feature?",
  city_farm_clues: "Does this clue belong to the city scene, farm scene, or both?",
  food_source: "Where is this food produced or made?",
  water_uses: "Which water job does this action or feature support?",
  reuse_sort: "Can it have another turn, or does it need safe disposal?",
  garden_steps: "What order follows the supplied garden jobs?",
  public_geography: "Which supplied geographic category contains this feature?",
  physical_human_features: "Is the feature natural, human-built, or a combination?",
  economic_sectors: "Is this work primary, secondary or tertiary activity?",
  evidence_sort: "What conclusion can this record support under the stated evidence rule?",
  process_sequence: "Which process must happen before the next stage?",
  inquiry_steps: "Which evidence-gathering step must come before the next one?",
  map_purpose: "Which map preserves the property this task needs?",
  landform_shapes: "Which named landform or water feature matches its shape and edge?",
  resource_materials: "Which natural source supplies this material?",
  habitat_needs: "Does this feature provide the stated species with water, food or shelter?",
  community_types: "Do these settlement clues describe a city, suburb or rural community?",
  climate_home_features: "Which climate problem does this building feature address?",
  earth_processes: "Does material arrive, leave or move between the marked places?",
  plate_boundaries: "Which boundary landform fits these plate-motion arrows?",
  adapt_mitigate: "Does this response reduce climate harm, warming causes, or both?",
  spatial_patterns: "Are the mapped points clustered, dispersed or linear?",
  map_layers: "Which map layer contains the information this question needs?",
  weather_records: "Does this record describe weather, climate, or too little evidence?",
  cultural_practices: "Is this a shared feature, documented difference or unsupported generalization?",
  source_questions: "Would this question obtain relevant evidence about the place's past or present?",
};

export function placeSortQuestion(state: AtlasPlaceSortState): string {
  const question = state.question ?? questions[state.focus];
  if (state.rule.mode === "sequence") return `${state.setting}: ${question} Use ${state.cards[0]!.label} and the other cards.`;
  const card = state.cards.find(c => c.id === state.target)!;
  return `${card.label}: ${card.description} ${question}`;
}
