export const LINGUA_KINDS = ["lingua_entry_map", "lingua_script_board", "lingua_listening_timeline", "lingua_lexical_map", "lingua_form_builder", "lingua_speech_rehearsal", "lingua_text_reader", "lingua_composer", "lingua_register_roleplay", "lingua_mediation_bridge"] as const;
export type LinguaKind = typeof LINGUA_KINDS[number];
export type LinguaFamily = `lingua-${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10"}`;
export const LISTENING_MISCONCEPTIONS = ["detail_from_wrong_line", "guess_without_evidence", "confuses_speakers", "detail_as_main_idea", "reverses_sequence", "ignores_sentence_meaning"] as const;
export type ListeningMisconception = typeof LISTENING_MISCONCEPTIONS[number];
export const REGISTER_MISCONCEPTIONS = ["partner_detail_mismatch", "repair_without_clarification"] as const;
export interface LinguaLine { speaker: string; text: string; purpose: string }
export interface LinguaOption { message: string; detail: string; value: string; evidence: number | null }
export interface LinguaState {
  lines: LinguaLine[];
  options: LinguaOption[];
  selected: number | null;
  goal: { detail: string; value: string };
  register: "tú" | "usted" | "not_applicable";
  display: { message: string; evidence: string; register: string };
}
export function linguaDisplay(state: Omit<LinguaState, "display">): LinguaState["display"] {
  const option = state.selected === null ? undefined : state.options[state.selected];
  return {
    message: option?.message ?? "No message selected yet.",
    evidence: option ? option.evidence === null ? "No transcript line supports this detail. Treat it as a guess, not an established fact." : state.lines[option.evidence]?.text ?? "" : "Read the full transcript before choosing.",
    register: state.register === "not_applicable" ? "Read the transcript; audio is not required." : state.register === "tú" ? "This fictional partner uses familiar address." : "This fictional partner uses formal address.",
  };
}
export function linguaSelect(state: LinguaState, selected: number | null): LinguaState {
  const next = { ...state, selected };
  return { ...next, display: linguaDisplay(next) };
}
export function linguaChoiceSatisfies(state: LinguaState): boolean {
  const option = state.selected === null ? undefined : state.options[state.selected];
  return !!option && linguaEvidenceSupported(state) && option.detail === state.goal.detail && option.value === state.goal.value;
}
export function linguaEvidenceSupported(state: LinguaState): boolean {
  const option = state.selected === null ? undefined : state.options[state.selected];
  return !!option && option.evidence !== null && !!state.lines[option.evidence];
}
export function linguaClaimHolds(state: LinguaState): boolean { return linguaChoiceSatisfies(state); }
