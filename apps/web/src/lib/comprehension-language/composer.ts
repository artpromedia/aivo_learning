/**
 * Sentence composer state: a pure reducer shared by web and mobile.
 *
 * task-support@v1 bank chips are already INSTANCES — each has its own server
 * id, and repeated words ("The" / "the") are separate chips. A chip is placed
 * at most once; the response is the ordered instance ids. Unlike the free AAC
 * board this is a language-form editor, never a communication surface.
 */
import type { LanguageTaskResponse, SentenceToken } from "@aivo/lesson-shell/client";

export interface TokenInstance {
  instanceId: string;
  text: string;
}

export type ComposerMethod = "tokens" | "text";

export interface ComposerState {
  method: ComposerMethod;
  tokens: TokenInstance[];
  text: string;
  history: Array<{ tokens: TokenInstance[]; text: string; method: ComposerMethod }>;
}

/** What a draft stores: learner work only, never a verdict. */
export interface ComposerDraft {
  method: ComposerMethod;
  tokens: string[];
  text: string;
}

export type ComposerAction =
  | { type: "add"; token: SentenceToken; at?: number }
  | { type: "remove"; instanceId: string }
  | { type: "move"; instanceId: string; to: number }
  | { type: "setText"; text: string }
  | { type: "setMethod"; method: ComposerMethod }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "restore"; draft: ComposerDraft; bank: readonly SentenceToken[] };

const HISTORY_LIMIT = 50;

export function initialComposer(draft?: ComposerDraft | null, bank: readonly SentenceToken[] = []): ComposerState {
  const base: ComposerState = { method: "tokens", tokens: [], text: "", history: [] };
  return draft ? composerReducer(base, { type: "restore", draft, bank }) : base;
}

function push(state: ComposerState): ComposerState["history"] {
  const h = [...state.history, { tokens: state.tokens, text: state.text, method: state.method }];
  return h.length > HISTORY_LIMIT ? h.slice(h.length - HISTORY_LIMIT) : h;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function composerReducer(state: ComposerState, action: ComposerAction): ComposerState {
  switch (action.type) {
    case "add": {
      if (state.tokens.some((t) => t.instanceId === action.token.id)) return state;
      const inst: TokenInstance = { instanceId: action.token.id, text: action.token.text };
      const at = clamp(action.at ?? state.tokens.length, 0, state.tokens.length);
      const tokens = [...state.tokens.slice(0, at), inst, ...state.tokens.slice(at)];
      return { ...state, method: "tokens", tokens, history: push(state) };
    }
    case "remove": {
      if (!state.tokens.some((t) => t.instanceId === action.instanceId)) return state;
      return { ...state, tokens: state.tokens.filter((t) => t.instanceId !== action.instanceId), history: push(state) };
    }
    case "move": {
      const from = state.tokens.findIndex((t) => t.instanceId === action.instanceId);
      if (from < 0) return state;
      const to = clamp(action.to, 0, state.tokens.length - 1);
      if (to === from) return state;
      const tokens = [...state.tokens];
      const [inst] = tokens.splice(from, 1);
      tokens.splice(to, 0, inst!);
      return { ...state, tokens, history: push(state) };
    }
    case "setText":
      return { ...state, method: "text", text: action.text, history: state.method === "text" ? state.history : push(state) };
    case "setMethod":
      return state.method === action.method ? state : { ...state, method: action.method };
    case "undo": {
      const prev = state.history[state.history.length - 1];
      if (!prev) return state;
      return { ...state, ...prev, history: state.history.slice(0, -1) };
    }
    case "clear":
      if (state.tokens.length === 0 && state.text === "") return state;
      return { ...state, tokens: [], text: "", history: push(state) };
    case "restore": {
      const byId = new Map(action.bank.map((t) => [t.id, t]));
      const seen = new Set<string>();
      const tokens: TokenInstance[] = [];
      for (const id of action.draft.tokens) {
        const t = byId.get(id);
        if (!t || seen.has(id)) continue;
        seen.add(id);
        tokens.push({ instanceId: t.id, text: t.text });
      }
      return { method: action.draft.method === "text" ? "text" : "tokens", tokens, text: action.draft.text ?? "", history: [] };
    }
  }
}

const NO_SPACE_BEFORE = /^[.,!?;:%)\]}’'»。、，！？]/;

/** Join chip tokens into display text without inventing words or casing. */
export function joinTokens(tokens: TokenInstance[]): string {
  let out = "";
  for (const t of tokens) {
    if (!t.text) continue;
    out += out && !NO_SPACE_BEFORE.test(t.text) ? ` ${t.text}` : t.text;
  }
  return out;
}

export function composerText(state: ComposerState): string {
  return state.method === "text" ? state.text : joinTokens(state.tokens);
}

export function composerDraft(state: ComposerState): ComposerDraft {
  return { method: state.method, tokens: state.tokens.map((t) => t.instanceId), text: state.method === "text" ? state.text : "" };
}

export function isComposerEmpty(state: ComposerState): boolean {
  return composerText(state).trim().length === 0;
}

/**
 * The LANG-SENT / LANG-TENSE response. `tokenMethod` is "aac" when the
 * learner composed with their AAC method rather than chips.
 */
export function composerResponse(state: ComposerState, tokenMethod: "tokens" | "aac" = "tokens"): LanguageTaskResponse {
  return state.method === "text"
    ? { method: "text", text: state.text.trim() }
    : { method: tokenMethod, tokens: state.tokens.map((t) => t.instanceId) };
}
