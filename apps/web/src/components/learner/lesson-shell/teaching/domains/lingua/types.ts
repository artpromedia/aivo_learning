export interface LinguaState {
  lines: { speaker: string; text: string; purpose: string }[];
  display: { message: string; evidence: string; register: string; interaction?: { simulation: string; context: string; relationship: string; knowledge: string[]; repair: string } };
}
export interface LinguaBeat { id: string; caption: string; why?: string; state: LinguaState }
export interface LinguaTask { id: string; prompt: string; state: LinguaState; choices: { label: string; state: LinguaState }[]; correct: number; hints: string[]; right: string }
export interface LinguaSceneModel {
  kind: "lingua_listening_timeline" | "lingua_register_roleplay";
  construct: string; beats: LinguaBeat[]; guided: LinguaTask;
  misconception: { prompt: string; state: LinguaState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: LinguaBeat[]; fresh: LinguaTask };
  bridges?: { interest: string; caption: string }[];
}
