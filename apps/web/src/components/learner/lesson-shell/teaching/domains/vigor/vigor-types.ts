export const vigorKinds = ["movement_pathway", "rhythm_sequence", "object_trajectory", "tactics_board", "balance_base", "effort_planner", "label_compare", "decision_scene"] as const;
export type VigorKind = typeof vigorKinds[number];
export interface Cell { x: number; y: number }
interface Base { title: string }
export interface Movement extends Base {
  cols: number; rows: number; start: Cell; goal: Cell; blocked: (Cell & { label: string })[];
  derived: { visited: Cell[]; end: Cell; steps: number; turns: number; pathway: string; collisions: string[]; inBounds: boolean; reachesGoal: boolean };
}
export interface Rhythm extends Base {
  askCount: number;
  derived: { totalCounts: number; landings: { count: number; move: string }[]; patternForm: string; countsPerMove: { move: string; counts: number[]; total: number }[] };
}
export interface Trajectory extends Base {
  object: string; sendType: string; force: string; direction: string; releaseHeight: string; surface: string;
  target: { label: string; center: Cell }; aimPoint: Cell; obstacle?: { cell: Cell; label: string };
  derived: { path: Cell[]; landing: Cell; landingZone: string; bounceCount: number };
}
export interface Tactics extends Base {
  cols: number; rows: number; ballHolder: string; rolePlayer: string; goal: Cell;
  ownTeam: { id: string; name: string; cell: Cell; turns: number }[];
  opponents: { id: string; name: string; cell: Cell }[];
  supportCandidates: { id: string; cell: Cell }[]; defenseCandidates: { id: string; cell: Cell }[];
  derived: { lanes: { teammate: string; cells: Cell[]; open: boolean }[]; openSpace: Cell[]; defensiveLaneCells?: Cell[] };
}
export interface Balance extends Base {
  positions: { id: string; shape: string; basePoints: string[]; baseWidth: "narrow" | "medium" | "wide"; centerHeight: "low" | "middle" | "high"; centerOverBase: boolean }[];
  derived: { positions: { id: string; contactCount: number; rank: number }[]; tipReason: string };
}
export interface Effort extends Base {
  character: string; mode: string; referenceMinutes: number; bodySystem: string;
  bodyActivity: "dance_picture" | "push_pull_picture" | "reach_picture";
  talkEvidence: "can_sing" | "whole_sentences" | "few_words";
  warmupStage: "before" | "warm" | "ready";
  fittEdit: { text: string }; fictionalPulse: { before: number; after: number };
  conditions: string; waterAvailable: boolean; shadeAvailable: boolean;
  goal: { components: string[]; minRestDays: number };
  weeklyPlan: { day: string; activity: string; component: string; intensity: string; minutes: number }[];
  derived: { totals: Record<string, number>; restDays: string[]; bodySignalText: string; bodyEffect: string; talkScale?: { level: string; evidence: Effort["talkEvidence"] }[] };
}
export interface Labels extends Base {
  nutrient: "sugar" | "fiber" | "protein" | "sodium";
  foods: { name: string; servingLabel: string; servingsPerPack: number; servingsEaten: number; perServing: Record<string, number> }[];
  derived: { packTotals: Record<string, number>[]; eatenTotals: Record<string, number>[] };
}
export interface Decision extends Base {
  setting: string; cues: { id: string; text: string }[]; options: { id: string; label: string }[];
  derived: { flaggedCueTexts: string[] };
}
export type VigorState = Movement | Rhythm | Trajectory | Tactics | Balance | Effort | Labels | Decision;
export interface Beat { id: string; caption: string; why?: string; state: VigorState }
export interface Task { id: string; prompt: string; state: VigorState; correct: number; choices: { label: string; feedback?: string }[]; hints: string[]; right: string }
export interface VigorModel {
  kind: VigorKind; construct: string; focus: string; beats: Beat[]; guided: Task;
  misconception: { id: string; prompt: string; state: VigorState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task };
  apply: { prompt: string; options: { id: string; label: string; mode: string; state: VigorState }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
  access: { alternatives: string[]; stopNote: string }; safety: string[]; evidence: { knowledge: string; performance: string };
}
