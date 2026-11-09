import type { VigorFamily, VigorKind, VigorSpec } from "./vigor-schema.js";
export interface VigorTopicRow { skillId: string; universeIds: string[]; universeStatus: "bound" | "unresolved"; grade: string; subDomain: string; label: string; family: VigorFamily; kind: VigorKind; spec: VigorSpec; status: "mapped" }
export const VIGOR_TOPIC_MAP: readonly VigorTopicRow[] = [
  {
    "skillId": "aivo.physical-education.1.change-after-cue",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.1.change-after-cue"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "personal-social-responsibility",
    "label": "Show a movement change after feedback",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.chart-feelings-movement",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.1.chart-feelings-movement"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "mental-emotional-health",
    "label": "Put two feelings on a play chart",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.choose-follow-pathways",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.1.choose-follow-pathways"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "movement-concepts",
    "label": "Pick a route around other movers",
    "family": "pe_movement_concepts",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "open-court",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.jump-land-control",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.1.jump-land-control"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "motor-skills",
    "label": "End a jump or push with a steady stop",
    "family": "pe_stability_balance",
    "kind": "balance_base",
    "spec": {
      "focus": "support",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.kick-stationary-ball",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.1.kick-stationary-ball"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "motor-skills",
    "label": "Send a still ball into open space",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.mark-body-signals",
    "universeIds": [
      "u.physical-education.aivo.fitness.1.mark-body-signals"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "fitness",
    "label": "Compare three body signals after moving",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.mark-tasting-chart",
    "universeIds": [
      "u.physical-education.aivo.nutrition.1.mark-tasting-chart"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "nutrition",
    "label": "Keep an optional new-food chart",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.match-food-jobs",
    "universeIds": [
      "u.physical-education.aivo.nutrition.1.match-food-jobs"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "nutrition",
    "label": "Link foods with body jobs",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.match-tempo-travel",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.1.match-tempo-travel"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "movement-concepts",
    "label": "Change pace when the beat changes",
    "family": "pe_dance_rhythm",
    "kind": "rhythm_sequence",
    "spec": {
      "focus": "pattern",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.pick-muscle-work",
    "universeIds": [
      "u.physical-education.aivo.fitness.1.pick-muscle-work"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "fitness",
    "label": "Find a push, pull, or climb",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.prep-sun-water",
    "universeIds": [
      "u.physical-education.aivo.safety.1.prep-sun-water"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "safety",
    "label": "Pick what to bring for sunny play",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.rotate-without-reminders",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.1.rotate-without-reminders"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "personal-social-responsibility",
    "label": "Follow the station order with a route card",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.stop-look-listen",
    "universeIds": [
      "u.physical-education.aivo.safety.1.stop-look-listen"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "safety",
    "label": "Show a practice crossing check",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.strong-light-force",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.1.strong-light-force"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "movement-concepts",
    "label": "Make the same move softly and firmly",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.underhand-throw-opposition",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.1.underhand-throw-opposition"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "motor-skills",
    "label": "Throw while shifting to the other side",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.1.use-calm-space",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.1.use-calm-space"
    ],
    "universeStatus": "bound",
    "grade": "1",
    "subDomain": "mental-emotional-health",
    "label": "Make three choices in a calm space",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.adapt-to-conditions",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.10.adapt-to-conditions"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "motor-skills",
    "label": "Make form fit the conditions",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.apply-return-protocol",
    "universeIds": [
      "u.physical-education.aivo.safety.10.apply-return-protocol"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "safety",
    "label": "Read a clinician-led return plan",
    "family": "health_hygiene_prevention",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.design-goal-sessions",
    "universeIds": [
      "u.physical-education.aivo.fitness.10.design-goal-sessions"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "fitness",
    "label": "Build three goal-specific workouts",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.first-aid-skill-checks",
    "universeIds": [
      "u.physical-education.aivo.safety.10.first-aid-skill-checks"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "safety",
    "label": "Use supervised first-aid skill stations",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.interpret-health-referenced",
    "universeIds": [
      "u.physical-education.aivo.fitness.10.interpret-health-referenced"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "fitness",
    "label": "Make sense of a fitness result",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.judge-diet-evidence",
    "universeIds": [
      "u.physical-education.aivo.nutrition.10.judge-diet-evidence"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "nutrition",
    "label": "Check what a diet claim rests on",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.justify-match-plan",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.10.justify-match-plan"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "movement-concepts",
    "label": "Plan for a known challenge",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.know-warning-signs",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.10.know-warning-signs"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "mental-emotional-health",
    "label": "Recognize when to get adult help",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.measure-correction-video",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.10.measure-correction-video"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "movement-concepts",
    "label": "Track one correction over two practices",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.respond-peer-crisis",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.10.respond-peer-crisis"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "mental-emotional-health",
    "label": "Connect a peer to immediate support",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.run-inclusive-session",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.10.run-inclusive-session"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "personal-social-responsibility",
    "label": "Lead a session with access choices",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.self-evaluate-conduct",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.10.self-evaluate-conduct"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "personal-social-responsibility",
    "label": "Use game evidence to set a conduct goal",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.spot-harm-get-help",
    "universeIds": [
      "u.physical-education.aivo.nutrition.10.spot-harm-get-help"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "nutrition",
    "label": "Find private support for unsafe patterns",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.10.two-activity-competence",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.10.two-activity-competence"
    ],
    "universeStatus": "bound",
    "grade": "10",
    "subDomain": "motor-skills",
    "label": "Carry form into two games",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.adapt-to-constraints",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.11.adapt-to-constraints"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "movement-concepts",
    "label": "Rework a tactic when the rules change",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.advanced-technique-performance",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.11.advanced-technique-performance"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "motor-skills",
    "label": "Use an advanced move in play",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.advocate-access-need",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.11.advocate-access-need"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "personal-social-responsibility",
    "label": "Request an agreed access change",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.catch-overuse-signs",
    "universeIds": [
      "u.physical-education.aivo.safety.11.catch-overuse-signs"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "safety",
    "label": "Notice when a training plan needs to pause",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.evaluate-fitness-claims",
    "universeIds": [
      "u.physical-education.aivo.fitness.11.evaluate-fitness-claims"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "fitness",
    "label": "Test the promise of a fitness product",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.plan-budget-culture-week",
    "universeIds": [
      "u.physical-education.aivo.nutrition.11.plan-budget-culture-week"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "nutrition",
    "label": "Plan meals within a weekly budget",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.plan-outdoor-safety",
    "universeIds": [
      "u.physical-education.aivo.safety.11.plan-outdoor-safety"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "safety",
    "label": "Build an outdoor go-or-no-go plan",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.plan-training-blocks",
    "universeIds": [
      "u.physical-education.aivo.fitness.11.plan-training-blocks"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "fitness",
    "label": "Schedule work and recovery across a season",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.prepare-simple-meal",
    "universeIds": [
      "u.physical-education.aivo.nutrition.11.prepare-simple-meal"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "nutrition",
    "label": "Prepare one safe meal or snack",
    "family": "health_hygiene_prevention",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.prioritize-training-focus",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.11.prioritize-training-focus"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "movement-concepts",
    "label": "Choose the best next drill from data",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.protect-recovery-time",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.11.protect-recovery-time"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "mental-emotional-health",
    "label": "Make room for recovery on a real calendar",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.sustain-leadership-role",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.11.sustain-leadership-role"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "personal-social-responsibility",
    "label": "Carry a role across sessions",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.test-media-change",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.11.test-media-change"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "mental-emotional-health",
    "label": "Run a one-week media habit test",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.11.transfer-pattern-new",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.11.transfer-pattern-new"
    ],
    "universeStatus": "bound",
    "grade": "11",
    "subDomain": "motor-skills",
    "label": "Bring an old pattern into a new activity",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.build-adult-safety-habits",
    "universeIds": [
      "u.physical-education.aivo.safety.12.build-adult-safety-habits"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "safety",
    "label": "Set reminders for safety checks",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.build-wellbeing-plan",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.12.build-wellbeing-plan"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "mental-emotional-health",
    "label": "Put post-school supports on a weekly plan",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.coach-officiate-game",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.12.coach-officiate-game"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "movement-concepts",
    "label": "Use rules and positioning to guide play",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.coordinate-bystander-response",
    "universeIds": [
      "u.physical-education.aivo.safety.12.coordinate-bystander-response"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "safety",
    "label": "Assign bystander jobs during a simulation",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.counter-activity-barriers",
    "universeIds": [
      "u.physical-education.aivo.fitness.12.counter-activity-barriers"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "fitness",
    "label": "Match post-school barriers to alternatives",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.decode-new-activity",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.12.decode-new-activity"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "movement-concepts",
    "label": "Build a practice route into an unfamiliar game",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.design-adult-eating",
    "universeIds": [
      "u.physical-education.aivo.nutrition.12.design-adult-eating"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "nutrition",
    "label": "Build a practical meal fallback",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.design-yearlong-wellness",
    "universeIds": [
      "u.physical-education.aivo.fitness.12.design-yearlong-wellness"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "fitness",
    "label": "Plan activity across a changing year",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.join-activity-community",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.12.join-activity-community"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "personal-social-responsibility",
    "label": "Take a first step toward a group",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.locate-adult-services",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.12.locate-adult-services"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "mental-emotional-health",
    "label": "Find an adult support route and backup",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.personal-skill-routine",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.12.personal-skill-routine"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "motor-skills",
    "label": "Put a technique sequence together",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.plan-activity-event",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.12.plan-activity-event"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "personal-social-responsibility",
    "label": "Run one part of an accessible event",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.teach-skill-peer",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.12.teach-skill-peer"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "motor-skills",
    "label": "Teach a cue through three practice steps",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.12.vet-information-sources",
    "universeIds": [
      "u.physical-education.aivo.nutrition.12.vet-information-sources"
    ],
    "universeStatus": "bound",
    "grade": "12",
    "subDomain": "nutrition",
    "label": "Pick nutrition references worth keeping",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.build-balanced-plate",
    "universeIds": [
      "u.physical-education.aivo.nutrition.2.build-balanced-plate"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "nutrition",
    "label": "Make a meal from picture choices",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.catch-hands-only",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.2.catch-hands-only"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "motor-skills",
    "label": "Receive a soft ball out in front",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.check-report-hazards",
    "universeIds": [
      "u.physical-education.aivo.safety.2.check-report-hazards"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "safety",
    "label": "Find and report a problem before play",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.combine-concept-sequence",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.2.combine-concept-sequence"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "movement-concepts",
    "label": "Build a movement plan from three cards",
    "family": "pe_movement_concepts",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "garden-path",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.dribble-in-place",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.2.dribble-in-place"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "motor-skills",
    "label": "Keep five bounces near one spot",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.friendly-game-ending",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.2.friendly-game-ending"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "personal-social-responsibility",
    "label": "Choose a friendly sign at the end",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.mirror-match-partner",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.2.mirror-match-partner"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "movement-concepts",
    "label": "Move like a mirror",
    "family": "pe_dance_rhythm",
    "kind": "rhythm_sequence",
    "spec": {
      "focus": "pattern",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.patterned-travel-beat",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.2.patterned-travel-beat"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "motor-skills",
    "label": "Repeat a travel pattern with a beat",
    "family": "pe_dance_rhythm",
    "kind": "rhythm_sequence",
    "spec": {
      "focus": "pattern",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.pick-calming-strategy",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.2.pick-calming-strategy"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "mental-emotional-health",
    "label": "Choose a regulation tool for the moment",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.share-partner-task",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.2.share-partner-task"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "personal-social-responsibility",
    "label": "Share a job and the equipment",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.show-hunger-fullness",
    "universeIds": [
      "u.physical-education.aivo.nutrition.2.show-hunger-fullness"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "nutrition",
    "label": "Pick a hunger or fullness cue",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.show-water-rules",
    "universeIds": [
      "u.physical-education.aivo.safety.2.show-water-rules"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "safety",
    "label": "Match safety choices to water pictures",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.sort-easy-stressful",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.2.sort-easy-stressful"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "mental-emotional-health",
    "label": "Sort scenes by how they feel to me",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.sort-fitness-helpers",
    "universeIds": [
      "u.physical-education.aivo.fitness.2.sort-fitness-helpers"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "fitness",
    "label": "Sort activities by what they help",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.2.track-active-week",
    "universeIds": [
      "u.physical-education.aivo.fitness.2.track-active-week"
    ],
    "universeStatus": "bound",
    "grade": "2",
    "subDomain": "fitness",
    "label": "Make a week of movement marks",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.compare-pulse-numbers",
    "universeIds": [
      "u.physical-education.aivo.fitness.3.compare-pulse-numbers"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "fitness",
    "label": "Read pulse values before and after movement",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.dribble-while-traveling",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.3.dribble-while-traveling"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "motor-skills",
    "label": "Keep a dribble close while moving",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.encourage-teammate",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.3.encourage-teammate"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "personal-social-responsibility",
    "label": "Notice something a teammate did",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.fill-rotating-role",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.3.fill-rotating-role"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "personal-social-responsibility",
    "label": "Do the job on the next role card",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.find-serving-size",
    "universeIds": [
      "u.physical-education.aivo.nutrition.3.find-serving-size"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "nutrition",
    "label": "Separate a serving from the whole package",
    "family": "health_nutrition_food",
    "kind": "label_compare",
    "spec": {
      "focus": "pack-total",
      "scenario": "snack-labels",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.move-into-open-space",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.3.move-into-open-space"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "movement-concepts",
    "label": "Look for space away from the crowd",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.overhand-throw-target",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.3.overhand-throw-target"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "motor-skills",
    "label": "Send an overhand throw with follow-through",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.paddle-strike-up",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.3.paddle-strike-up"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "motor-skills",
    "label": "Send three paddle taps upward",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.plan-water-timing",
    "universeIds": [
      "u.physical-education.aivo.nutrition.3.plan-water-timing"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "nutrition",
    "label": "Add water opportunities to a practice plan",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.position-words-course",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.3.position-words-course"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "movement-concepts",
    "label": "Read location words in a course",
    "family": "pe_movement_concepts",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "activity-room",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.practice-asking-help",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.3.practice-asking-help"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "mental-emotional-health",
    "label": "Choose an adult and rehearse asking",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.settle-disputes-signals",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.3.settle-disputes-signals"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "personal-social-responsibility",
    "label": "Use a shared signal to settle a game disagreement",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.signal-shoulder-check",
    "universeIds": [
      "u.physical-education.aivo.safety.3.signal-shoulder-check"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "safety",
    "label": "Show a lane-change safety check",
    "family": "pe_outdoor_lifetime",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.take-heat-breaks",
    "universeIds": [
      "u.physical-education.aivo.safety.3.take-heat-breaks"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "safety",
    "label": "Pick a water and shade break",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.track-mood-activity",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.3.track-mood-activity"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "mental-emotional-health",
    "label": "Find a pattern across a week",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.transfer-weight-sequence",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.3.transfer-weight-sequence"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "movement-concepts",
    "label": "Shift weight through a short sequence",
    "family": "pe_stability_balance",
    "kind": "balance_base",
    "spec": {
      "focus": "support",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.3.warmup-what-ready",
    "universeIds": [
      "u.physical-education.aivo.fitness.3.warmup-what-ready"
    ],
    "universeStatus": "bound",
    "grade": "3",
    "subDomain": "fitness",
    "label": "Link warm-up moves to body parts",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.create-space-cut",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.4.create-space-cut"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "movement-concepts",
    "label": "Make a change of direction to get open",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.deny-space-goalside",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.4.deny-space-goalside"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "movement-concepts",
    "label": "Keep my position between a player and the goal",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.dribble-around-obstacles",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.4.dribble-around-obstacles"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "motor-skills",
    "label": "Keep ball control through turns",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.hold-safe-stretches",
    "universeIds": [
      "u.physical-education.aivo.fitness.4.hold-safe-stretches"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "fitness",
    "label": "Check breath and comfort while stretching",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.honest-self-calls",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.4.honest-self-calls"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "personal-social-responsibility",
    "label": "Signal my own out or foul",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.label-circuit-stations",
    "universeIds": [
      "u.physical-education.aivo.fitness.4.label-circuit-stations"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "fitness",
    "label": "Find the purpose of each circuit stop",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.pass-moving-partner",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.4.pass-moving-partner"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "motor-skills",
    "label": "Aim ahead of a moving partner",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.pass-to-everyone",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.4.pass-to-everyone"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "personal-social-responsibility",
    "label": "Create chances for more teammates to join",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.plan-recovery-snack",
    "universeIds": [
      "u.physical-education.aivo.nutrition.4.plan-recovery-snack"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "nutrition",
    "label": "Pair two foods for an activity snack",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.practice-safe-landing",
    "universeIds": [
      "u.physical-education.aivo.safety.4.practice-safe-landing"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "safety",
    "label": "Use a safe stop or mat landing",
    "family": "pe_stability_balance",
    "kind": "balance_base",
    "spec": {
      "focus": "support",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.respond-minor-injury",
    "universeIds": [
      "u.physical-education.aivo.safety.4.respond-minor-injury"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "safety",
    "label": "Pause play and get adult help",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.spot-stress-signals",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.4.spot-stress-signals"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "mental-emotional-health",
    "label": "Notice early signs I might need a pause",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.spread-passing-lanes",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.4.spread-passing-lanes"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "movement-concepts",
    "label": "Give the player with the ball two lanes",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.strike-long-implement",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.4.strike-long-implement"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "motor-skills",
    "label": "Guide a bat or long paddle toward a zone",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.swap-helpful-thought",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.4.swap-helpful-thought"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "mental-emotional-health",
    "label": "Find a phrase that makes the next step possible",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.4.time-food-activity",
    "universeIds": [
      "u.physical-education.aivo.nutrition.4.time-food-activity"
    ],
    "universeStatus": "bound",
    "grade": "4",
    "subDomain": "nutrition",
    "label": "Fit a snack into a practice-day schedule",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.adapt-game-everybody",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.5.adapt-game-everybody"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "personal-social-responsibility",
    "label": "Try an access change and ask how it worked",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.adjust-catch-height",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.5.adjust-catch-height"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "motor-skills",
    "label": "Meet a pass at three different heights or angles",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.combine-skills-game",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.5.combine-skills-game"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "motor-skills",
    "label": "Move from dribble to pass to receive",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.compare-two-labels",
    "universeIds": [
      "u.physical-education.aivo.nutrition.5.compare-two-labels"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "nutrition",
    "label": "Compare labels on the same serving basis",
    "family": "health_nutrition_food",
    "kind": "label_compare",
    "spec": {
      "focus": "per-serving",
      "scenario": "picnic-labels",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.map-support-network",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.5.map-support-network"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "mental-emotional-health",
    "label": "Match problems with people who can help",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.plan-day-menu",
    "universeIds": [
      "u.physical-education.aivo.nutrition.5.plan-day-menu"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "nutrition",
    "label": "Build a day of meals around familiar food",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.rate-intensity-talk-test",
    "universeIds": [
      "u.physical-education.aivo.fitness.5.rate-intensity-talk-test"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "fitness",
    "label": "Sort activities by how hard they feel",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.read-play-position",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.5.read-play-position"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "movement-concepts",
    "label": "Move to where a play is likely to go",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.report-head-bumps",
    "universeIds": [
      "u.physical-education.aivo.safety.5.report-head-bumps"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "safety",
    "label": "Recognize a head bump that needs reporting",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.select-force-path",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.5.select-force-path"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "movement-concepts",
    "label": "Pick a ball path that fits the target",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.self-assess-set-goal",
    "universeIds": [
      "u.physical-education.aivo.fitness.5.self-assess-set-goal"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "fitness",
    "label": "Set a private goal from my baseline",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.self-run-breathing",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.5.self-run-breathing"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "mental-emotional-health",
    "label": "Lead myself through a quiet reset",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.show-activity-etiquette",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.5.show-activity-etiquette"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "personal-social-responsibility",
    "label": "Use a shared courtesy in a new game",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.switch-offense-defense",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.5.switch-offense-defense"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "movement-concepts",
    "label": "Change my job when possession changes",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.underhand-serve-court",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.5.underhand-serve-court"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "motor-skills",
    "label": "Send an underhand serve over a low line",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.5.warmup-lowers-risk",
    "universeIds": [
      "u.physical-education.aivo.safety.5.warmup-lowers-risk"
    ],
    "universeStatus": "bound",
    "grade": "5",
    "subDomain": "safety",
    "label": "Build toward stronger effort gradually",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.accept-official-calls",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.6.accept-official-calls"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "personal-social-responsibility",
    "label": "Use the process for questioning a call",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.build-coping-menu",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.6.build-coping-menu"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "mental-emotional-health",
    "label": "Test which coping choices fit",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.deep-short-placement",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.6.deep-short-placement"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "movement-concepts",
    "label": "Change between deep and short shots",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.describe-week-fitt",
    "universeIds": [
      "u.physical-education.aivo.fitness.6.describe-week-fitt"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "fitness",
    "label": "Put an activity week into four categories",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.explain-energy-nutrients",
    "universeIds": [
      "u.physical-education.aivo.nutrition.6.explain-energy-nutrients"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "nutrition",
    "label": "Explain three jobs food can do",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.fit-protective-gear",
    "universeIds": [
      "u.physical-education.aivo.safety.6.fit-protective-gear"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "safety",
    "label": "Check protective gear for the activity",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.log-sixty-minutes",
    "universeIds": [
      "u.physical-education.aivo.fitness.6.log-sixty-minutes"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "fitness",
    "label": "Read a week's activity against a reference",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.move-off-ball",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.6.move-off-ball"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "movement-concepts",
    "label": "Open a passing lane before getting the ball",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.pass-receive-moving",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.6.pass-receive-moving"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "motor-skills",
    "label": "Pass into the receiver's open lane",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.plan-morning-fuel",
    "universeIds": [
      "u.physical-education.aivo.nutrition.6.plan-morning-fuel"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "nutrition",
    "label": "Make a morning food option that fits the schedule",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.practice-without-supervision",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.6.practice-without-supervision"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "personal-social-responsibility",
    "label": "Use a station card to guide my own practice",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.read-opponent-body",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.6.read-opponent-body"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "movement-concepts",
    "label": "Use body position to make a prediction",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.sort-coping-strategies",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.6.sort-coping-strategies"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "mental-emotional-health",
    "label": "Sort coping choices by their likely effects",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.specialized-skill-drill",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.6.specialized-skill-drill"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "motor-skills",
    "label": "Hold two cues in a specialized move",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.spot-heat-illness",
    "universeIds": [
      "u.physical-education.aivo.safety.6.spot-heat-illness"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "safety",
    "label": "Recognize a heat concern and get help",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.6.sustain-cooperative-rally",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.6.sustain-cooperative-rally"
    ],
    "universeStatus": "bound",
    "grade": "6",
    "subDomain": "motor-skills",
    "label": "Use playable placement to keep a rally going",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.adjust-fitt-element",
    "universeIds": [
      "u.physical-education.aivo.fitness.7.adjust-fitt-element"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "fitness",
    "label": "Test one FITT change against a goal",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.choose-pass-dribble-shoot",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.7.choose-pass-dribble-shoot"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "movement-concepts",
    "label": "Read a defender before choosing the next move",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.design-lead-warmup",
    "universeIds": [
      "u.physical-education.aivo.fitness.7.design-lead-warmup"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "fitness",
    "label": "Lead a warm-up that builds toward the activity",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.evade-defender-move",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.7.evade-defender-move"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "motor-skills",
    "label": "Use a feint to open space",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.fast-break-transition",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.7.fast-break-transition"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "movement-concepts",
    "label": "Use an open lane on a turnover",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.first-aid-minor",
    "universeIds": [
      "u.physical-education.aivo.safety.7.first-aid-minor"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "safety",
    "label": "Use a practice checklist for minor injuries",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.know-when-seek-help",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.7.know-when-seek-help"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "mental-emotional-health",
    "label": "Notice when stress needs extra support",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.lead-drill-station",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.7.lead-drill-station"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "personal-social-responsibility",
    "label": "Cue the setup and next practice attempt",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.name-help-resources",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.7.name-help-resources"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "mental-emotional-health",
    "label": "Find two routes to mental health support",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.place-shot-away",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.7.place-shot-away"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "motor-skills",
    "label": "Pick an open zone during a rally",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.run-emergency-steps",
    "universeIds": [
      "u.physical-education.aivo.safety.7.run-emergency-steps"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "safety",
    "label": "Give an emergency caller the location",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.situational-fielding",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.7.situational-fielding"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "movement-concepts",
    "label": "Set a fielder and a backup for the play",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.skills-under-pressure",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.7.skills-under-pressure"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "motor-skills",
    "label": "Connect passes against a light defense",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.strength-improvement-feedback",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.7.strength-improvement-feedback"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "personal-social-responsibility",
    "label": "Give feedback tied to what a peer did",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.test-ad-claims",
    "universeIds": [
      "u.physical-education.aivo.nutrition.7.test-ad-claims"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "nutrition",
    "label": "Check a food ad against its label",
    "family": "health_nutrition_food",
    "kind": "label_compare",
    "spec": {
      "focus": "per-serving",
      "scenario": "pantry-labels",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.7.water-versus-sports-drink",
    "universeIds": [
      "u.physical-education.aivo.nutrition.7.water-versus-sports-drink"
    ],
    "universeStatus": "bound",
    "grade": "7",
    "subDomain": "nutrition",
    "label": "Compare drink options for activity settings",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.conflict-routine-play",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.8.conflict-routine-play"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "personal-social-responsibility",
    "label": "Work through a reset during a disagreement",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.connect-friend-help",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.8.connect-friend-help"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "mental-emotional-health",
    "label": "Listen and make a safe handoff to an adult",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.create-fitness-plan",
    "universeIds": [
      "u.physical-education.aivo.fitness.8.create-fitness-plan"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "fitness",
    "label": "Plan several weeks of accessible activity",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.design-inclusive-game",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.8.design-inclusive-game"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "personal-social-responsibility",
    "label": "Keep a game challenging after an access change",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.diagnose-tactical-problem",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.8.diagnose-tactical-problem"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "movement-concepts",
    "label": "Find what is blocking a team's next option",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.game-skill-control",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.8.game-skill-control"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "motor-skills",
    "label": "Keep technique as play changes",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.hands-only-cpr",
    "universeIds": [
      "u.physical-education.aivo.safety.8.hands-only-cpr"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "safety",
    "label": "Rehearse the adult collapse response on a manikin",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.iron-calcium-sources",
    "universeIds": [
      "u.physical-education.aivo.nutrition.8.iron-calcium-sources"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "nutrition",
    "label": "Link iron and calcium with adolescent growth",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.monitor-with-rpe",
    "universeIds": [
      "u.physical-education.aivo.fitness.8.monitor-with-rpe"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "fitness",
    "label": "Change effort to match a planned range",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.plan-game-day-meals",
    "universeIds": [
      "u.physical-education.aivo.nutrition.8.plan-game-day-meals"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "nutrition",
    "label": "Use an activity schedule to plan food and water",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.read-flight-intercept",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.8.read-flight-intercept"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "motor-skills",
    "label": "Move toward the ball's likely meeting point",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.serve-target-zones",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.8.serve-target-zones"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "motor-skills",
    "label": "Send serves to two court zones",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.set-media-boundary",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.8.set-media-boundary"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "mental-emotional-health",
    "label": "Choose one boundary for an online comparison",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.transfer-tactics-categories",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.8.transfer-tactics-categories"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "movement-concepts",
    "label": "Reuse a game tactic in a different category",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.8.walk-through-aed",
    "universeIds": [
      "u.physical-education.aivo.safety.8.walk-through-aed"
    ],
    "universeStatus": "bound",
    "grade": "8",
    "subDomain": "safety",
    "label": "Find an AED and follow a trainer's prompts",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.adjust-sleep-habit",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.9.adjust-sleep-habit"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "mental-emotional-health",
    "label": "Test one change to bedtime",
    "family": "health_hygiene_prevention",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.apply-biomechanics-cue",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.9.apply-biomechanics-cue"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "movement-concepts",
    "label": "Change the base or release",
    "family": "pe_stability_balance",
    "kind": "balance_base",
    "spec": {
      "focus": "support",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.apply-training-principles",
    "universeIds": [
      "u.physical-education.aivo.fitness.9.apply-training-principles"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "fitness",
    "label": "Change one training input",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.assess-activity-risks",
    "universeIds": [
      "u.physical-education.aivo.safety.9.assess-activity-risks"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "safety",
    "label": "Match a safeguard to a hazard",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.build-hydration-plan",
    "universeIds": [
      "u.physical-education.aivo.nutrition.9.build-hydration-plan"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "nutrition",
    "label": "Plan water access in heat",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.carry-out-plan-reflect",
    "universeIds": [
      "u.physical-education.aivo.fitness.9.carry-out-plan-reflect"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "fitness",
    "label": "Read progress over a term",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.compete-with-composure",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.9.compete-with-composure"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "personal-social-responsibility",
    "label": "Choose a response under conflict",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.cpr-rate-depth",
    "universeIds": [
      "u.physical-education.aivo.safety.9.cpr-rate-depth"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "safety",
    "label": "Practice adult compressions on a manikin",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.lifetime-activity-core",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.9.lifetime-activity-core"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "motor-skills",
    "label": "Use the basics of a chosen activity",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.mentor-newer-player",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.9.mentor-newer-player"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "personal-social-responsibility",
    "label": "Coach one skill with consent",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.plan-stress-week",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.9.plan-stress-week"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "mental-emotional-health",
    "label": "Protect breaks in a busy week",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.refine-with-feedback",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.9.refine-with-feedback"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "motor-skills",
    "label": "Put two form cues to work",
    "family": "pe_individual_dual_activities",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.review-week-nonjudgment",
    "universeIds": [
      "u.physical-education.aivo.nutrition.9.review-week-nonjudgment"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "nutrition",
    "label": "Notice hunger and energy patterns",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.9.structure-practice-session",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.9.structure-practice-session"
    ],
    "universeStatus": "bound",
    "grade": "9",
    "subDomain": "movement-concepts",
    "label": "Move a drill into play",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.belly-breaths-cue",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.k.belly-breaths-cue"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "mental-emotional-health",
    "label": "Try a breathing picture cue",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.buckle-helmet-first",
    "universeIds": [
      "u.physical-education.aivo.safety.k.buckle-helmet-first"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "safety",
    "label": "Do a helmet check before rolling",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.choose-water-play",
    "universeIds": [
      "u.physical-education.aivo.nutrition.k.choose-water-play"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "nutrition",
    "label": "Pick a drink after moving",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.feel-fast-heartbeat",
    "universeIds": [
      "u.physical-education.aivo.fitness.k.feel-fast-heartbeat"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "fitness",
    "label": "Notice my heart after play",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.follow-picture-rules",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.k.follow-picture-rules"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "personal-social-responsibility",
    "label": "Use game rule pictures while playing",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.follow-playground-pictures",
    "universeIds": [
      "u.physical-education.aivo.safety.k.follow-playground-pictures"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "safety",
    "label": "Match a playground picture to a safe move",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.high-middle-low",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.k.high-middle-low"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "movement-concepts",
    "label": "Show three movement heights",
    "family": "pe_movement_concepts",
    "kind": "movement_pathway",
    "spec": {
      "focus": "pathway",
      "scenario": "open-court",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.point-feeling-body",
    "universeIds": [
      "u.physical-education.aivo.mental-emotional-health.k.point-feeling-body"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "mental-emotional-health",
    "label": "Find where a feeling shows up",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.return-equipment-spot",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.k.return-equipment-spot"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "personal-social-responsibility",
    "label": "Find each item's parking spot",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.sort-food-groups",
    "universeIds": [
      "u.physical-education.aivo.nutrition.k.sort-food-groups"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "nutrition",
    "label": "Put food pictures with their groups",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.stay-active-song",
    "universeIds": [
      "u.physical-education.aivo.fitness.k.stay-active-song"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "fitness",
    "label": "Choose ways to move with music",
    "family": "pe_dance_rhythm",
    "kind": "rhythm_sequence",
    "spec": {
      "focus": "pattern",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.stop-start-signal",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.k.stop-start-signal"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "motor-skills",
    "label": "Move and pause with control",
    "family": "pe_stability_balance",
    "kind": "balance_base",
    "spec": {
      "focus": "support",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.toss-beanbag-underhand",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.k.toss-beanbag-underhand"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "motor-skills",
    "label": "Send a bag toward a big target",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.trap-large-ball",
    "universeIds": [
      "u.physical-education.aivo.motor-skills.k.trap-large-ball"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "motor-skills",
    "label": "Stop a ball against my body or tray",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.travel-three-directions",
    "universeIds": [
      "u.physical-education.aivo.movement-concepts.k.travel-three-directions"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "movement-concepts",
    "label": "Follow the direction arrows",
    "family": "pe_locomotor_body_awareness",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "garden-path",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "aivo.physical-education.k.wait-for-turn",
    "universeIds": [
      "u.physical-education.aivo.personal-social-responsibility.k.wait-for-turn"
    ],
    "universeStatus": "bound",
    "grade": "K",
    "subDomain": "personal-social-responsibility",
    "label": "Wait for my turn cue",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "nhes.s1.5",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "5",
    "subDomain": "personal-social-responsibility",
    "label": "Describe relationships between behaviors and health",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "nhes.s2.8",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "8",
    "subDomain": "mental-emotional-health",
    "label": "Analyze influences on health",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "nhes.s3.11",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "11",
    "subDomain": "safety",
    "label": "Access valid health information and services",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "nhes.s5.7",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "7",
    "subDomain": "mental-emotional-health",
    "label": "Use a decision-making process for health",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "nhes.s6.9",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "9",
    "subDomain": "fitness",
    "label": "Set goals to enhance health",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "nhes.s8.12",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "12",
    "subDomain": "personal-social-responsibility",
    "label": "Advocate for personal, family, and community health",
    "family": "health_community_media",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "prek.pe-health.move-safely",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "PRE_K",
    "subDomain": "safety",
    "label": "Move safely",
    "family": "pe_locomotor_body_awareness",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "activity-room",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.1.s1.locomotor-mature",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "1",
    "subDomain": "motor-skills",
    "label": "Hop, gallop, jog, and slide with a mature pattern",
    "family": "pe_locomotor_body_awareness",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "open-court",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.1.s2.space-awareness",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "1",
    "subDomain": "movement-concepts",
    "label": "Move safely in self-space and general space",
    "family": "pe_movement_concepts",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "garden-path",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.1.s3.heart-muscle",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "1",
    "subDomain": "fitness",
    "label": "Know the heart is a muscle that grows stronger with activity",
    "family": "health_body_exercise",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.2.s1.jump-rope",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "2",
    "subDomain": "motor-skills",
    "label": "Jump a self-turned rope with a consistent rhythm",
    "family": "pe_dance_rhythm",
    "kind": "rhythm_sequence",
    "spec": {
      "focus": "pattern",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.2.s2.pathways-levels",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "2",
    "subDomain": "movement-concepts",
    "label": "Combine shapes, levels, and pathways while traveling",
    "family": "pe_movement_concepts",
    "kind": "movement_pathway",
    "spec": {
      "focus": "pathway",
      "scenario": "activity-room",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.2.s3.nutrition-balance",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "2",
    "subDomain": "nutrition",
    "label": "Recognize the balance of good nutrition and physical activity",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.3.s3.fitness-concept",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "3",
    "subDomain": "fitness",
    "label": "Describe fitness and activities that build it",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.depth.3.s4.safe-independent",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "3",
    "subDomain": "personal-social-responsibility",
    "label": "Work independently and safely in activity settings",
    "family": "health_safety_help",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.k2.health.choose",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "K",
    "subDomain": "nutrition",
    "label": "Choose a healthy snack or habit",
    "family": "health_nutrition_food",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.k2.s1.balance",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "K",
    "subDomain": "motor-skills",
    "label": "Balance on one foot",
    "family": "pe_stability_balance",
    "kind": "balance_base",
    "spec": {
      "focus": "support",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.k2.s1.locomotor",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "K",
    "subDomain": "motor-skills",
    "label": "Move in different ways (walk, run, hop, gallop)",
    "family": "pe_locomotor_body_awareness",
    "kind": "movement_pathway",
    "spec": {
      "focus": "route",
      "scenario": "open-court",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.k2.s1.toss_catch",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "K",
    "subDomain": "motor-skills",
    "label": "Toss and catch a soft object",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.k2.s3.warmup",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "K",
    "subDomain": "fitness",
    "label": "Get my body ready to move",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "prek2"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s1.5",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "5",
    "subDomain": "motor-skills",
    "label": "Combine locomotor and manipulative skills",
    "family": "pe_object_control",
    "kind": "object_trajectory",
    "spec": {
      "focus": "target",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s2.12",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "12",
    "subDomain": "movement-concepts",
    "label": "Analyze and apply tactics across activities",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s2.8",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "8",
    "subDomain": "movement-concepts",
    "label": "Apply concepts and strategies in games",
    "family": "pe_team_games",
    "kind": "tactics_board",
    "spec": {
      "focus": "open-space",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s3.11",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "11",
    "subDomain": "fitness",
    "label": "Apply training principles to fitness",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s3.4",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "4",
    "subDomain": "fitness",
    "label": "Participate in fitness-related activity",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "35"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s3.9",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "9",
    "subDomain": "fitness",
    "label": "Design a personal fitness plan",
    "family": "pe_fitness_practice",
    "kind": "effort_planner",
    "spec": {
      "focus": "adjust",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s4.10",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "10",
    "subDomain": "personal-social-responsibility",
    "label": "Lead and collaborate in activity settings",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "912"
    },
    "status": "mapped"
  },
  {
    "skillId": "shape.pe.s4.6",
    "universeIds": [],
    "universeStatus": "unresolved",
    "grade": "6",
    "subDomain": "personal-social-responsibility",
    "label": "Demonstrate responsibility in physical activity",
    "family": "health_relationships_wellbeing",
    "kind": "decision_scene",
    "spec": {
      "focus": "safe-choice",
      "scenario": "everyday-choice",
      "gradeBand": "68"
    },
    "status": "mapped"
  }
];
export const VIGOR_UNBOUND_UNIVERSE_ENTRIES = [
  {
    "id": "u.physical-education.aivo.motor-skills.prek.hold-steady-balance",
    "subject": "physical-education",
    "subDomain": "motor-skills",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Hold a steady balance on a chosen base (feet, seat, or hands and knees) for three seconds",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.motor-skills.prek.roll-ball-target",
    "subject": "physical-education",
    "subDomain": "motor-skills",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Roll or push a large ball toward a partner or big target a few feet away",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.motor-skills.prek.travel-open-space",
    "subject": "physical-education",
    "subDomain": "motor-skills",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Travel across open space (walking, crawling, or wheeling) without bumping into people or objects",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.movement-concepts.prek.fast-slow-cues",
    "subject": "physical-education",
    "subDomain": "movement-concepts",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Change between fast and slow traveling when shown a picture or hand-signal cue",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.movement-concepts.prek.stay-personal-space",
    "subject": "physical-education",
    "subDomain": "movement-concepts",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Stay on or near their own spot during group movement, keeping a bubble of space from others",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.personal-social-responsibility.prek.stop-look-adult",
    "subject": "physical-education",
    "subDomain": "personal-social-responsibility",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Stop moving and look to the adult when the stop signal is given",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.personal-social-responsibility.prek.take-turn-equipment",
    "subject": "physical-education",
    "subDomain": "personal-social-responsibility",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Take a turn with shared equipment and hand or pass it on when an adult signals",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.safety.prek.stay-inside-boundaries",
    "subject": "physical-education",
    "subDomain": "safety",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Stay inside marked activity boundaries during play, checking for the cones or lines",
    "flags": [],
    "status": "proposed"
  },
  {
    "id": "u.physical-education.aivo.safety.prek.wait-go-signal",
    "subject": "physical-education",
    "subDomain": "safety",
    "grade": "PreK",
    "source": {
      "aivoScope": true
    },
    "descriptor": "Wait for the adult's go signal before getting on playground or gym equipment",
    "flags": [],
    "status": "proposed"
  }
] as const;
export function resolveVigorTopic(ids: readonly string[]): VigorTopicRow | null {
  for (const id of ids) { const key = id.toLowerCase(); const row = VIGOR_TOPIC_MAP.find(r => r.skillId.toLowerCase() === key || r.universeIds.some(u => u.toLowerCase() === key)); if (row) return row; }
  return null;
}
