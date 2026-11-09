export const SAGE_KINDS = ["sound_boxes", "print_tracker", "morpheme_builder", "phrase_reader", "word_meaning", "text_evidence"] as const;
export interface SageState { content: string; mode: string; oral?: boolean; reveal?: boolean; claim?: string; units?: string[]; sounds?: string[]; focusIndex?: number; visibleUnits?: number; passages?: { title: string; sentences: string[] }[]; highlights?: { passage: number; sentence: number; words?: number[] }[]; sentenceNumbers?: number[] }
interface Beat { id: string; caption: string; why?: string; state: SageState }
interface Task { id: string; prompt: string; state: SageState; choices: { label: string; state?: SageState }[]; correct: number; hints: string[]; right: string }
export interface SageModel { kind: typeof SAGE_KINDS[number]; beats: Beat[]; guided: Task; misconception: { id: string; prompt: string; state: SageState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task } }
