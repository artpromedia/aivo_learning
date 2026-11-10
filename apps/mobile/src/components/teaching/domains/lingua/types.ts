export interface LinguaState {
  lines: { speaker: string; text: string; purpose: string }[];
  display: { lexical?: { word: string; context: string; medium: string; referents: { meaning: string; glyph: string; description: string; category: string; quantity: string }[]; evidence: { span: string; language: "es" | "en"; explanation: string }[]; family: { word: string; meaning: string }[]; selected: { meaning: string; description: string; evidence: string[] } | null }; form?: { context: string; cue: string; intention: string; link: string; sentence: string; focus: string; features: string }; entry?: { target: string; instruction: string; home: string; cards: { text: string; language: "es" | "en"; context: string; label: string }[]; comparison: string; practice: string }; speech?: { message: string; purpose: string; audience: string; words: string[]; focus: string; pauses: { text: string; annotation: string }[]; repair: { original: string; repaired: string; reason: string }; alternative: string; contrast: string }; reading?: { title: string; spans: { text: string; source: string; number: number; label: string }[]; glosses: { word: string; gloss: string }[]; structure: { label: string; spans: string }[]; selectedEvidence: number[]; claim: string; support: string }; message: string; evidence: string; register: string; interaction?: { simulation: string; context: string; relationship: string; knowledge: string[]; repair: string } };
}
export interface LinguaBeat { id: string; caption: string; why?: string; state: LinguaState }
export interface LinguaTask { id: string; prompt: string; state: LinguaState; choices: { label: string; state: LinguaState }[]; correct: number; hints: string[]; right: string }
export interface LinguaSceneModel {
  kind: "lingua_lexical_map" | "lingua_form_builder" | "lingua_entry_map" | "lingua_listening_timeline" | "lingua_register_roleplay" | "lingua_text_reader" | "lingua_speech_rehearsal";
  construct: string; beats: LinguaBeat[]; guided: LinguaTask;
  misconception: { prompt: string; state: LinguaState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: LinguaBeat[]; fresh: LinguaTask };
  bridges?: { interest: string; caption: string }[];
}
