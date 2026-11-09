export const SAGE_KINDS = ["sound_boxes", "print_tracker", "morpheme_builder"] as const;
export interface SageState { content: string; mode: string; oral?: boolean; reveal?: boolean; claim?: string; units?: string[]; sounds?: string[]; focusIndex?: number; visibleUnits?: number }
interface Beat { id: string; caption: string; why?: string; state: SageState }
interface Task { id: string; prompt: string; state: SageState; choices: { label: string; state?: SageState }[]; correct: number; hints: string[]; right: string }
export interface SageModel { kind: typeof SAGE_KINDS[number]; beats: Beat[]; guided: Task; misconception: { id: string; prompt: string; state: SageState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task } }
