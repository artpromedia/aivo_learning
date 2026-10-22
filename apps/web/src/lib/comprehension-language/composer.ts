/**
 * Sentence composer state: a pure reducer shared by web and mobile.
 *
 * Every placed word is a token INSTANCE with a stable id, so repeated words
 * ("I think that that is right") are two separate, independently movable
 * tokens — unlike the free AAC board, which toggles unique symbols and stays
 * a communication surface, not a grammar editor.
 */
import type { BankToken, ComposerSnapshot } from "./contract";

export interface TokenInstance {
  instanceId: string;
  tokenId: string | null;
  text: string;
}

export interface ComposerState {
  method: "chips" | "typed";
  tokens: TokenInstance[];
  text: string;
  /** Past token arrangements for undo (most recent last). */
  history: Array<{ tokens: TokenInstance[]; text: string; method: "chips" | "typed" }>;
  seq: number;
}

export type ComposerAction =
  | { type: "add"; token: BankToken; at?: number }
  | { type: "remove"; instanceId: string }
  | { type: "move"; instanceId: string; to: number }
  | { type: "setText"; text: string }
  | { type: "setMethod"; method: "chips" | "typed" }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "restore"; snapshot: ComposerSnapshot };

const HISTORY_LIMIT = 50;

export function initialComposer(snapshot?: ComposerSnapshot | null): ComposerState {
  const base: ComposerState = { method: "chips", tokens: [], text: "", history: [], seq: 0 };
  return snapshot ? composerReducer(base, { type: "restore", snapshot }) : base;
}

function push(state: ComposerState): ComposerState["history"] {
  const h = [...state.history, { tokens: state.tokens, text: state.text, method: state.method }];
  return h.length > HISTORY_LIMIT ? h.slice(h.length - HISTORY_LIMIT) : h;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function composerReducer(state: ComposerState, action: ComposerAction): ComposerState {
  switch (action.type) {
    case "add": {
      const seq = state.seq + 1;
      const inst: TokenInstance = { instanceId: `${action.token.tokenId}#${seq}`, tokenId: action.token.tokenId, text: action.token.text };
      const at = clamp(action.at ?? state.tokens.length, 0, state.tokens.length);
      const tokens = [...state.tokens.slice(0, at), inst, ...state.tokens.slice(at)];
      return { ...state, method: "chips", tokens, history: push(state), seq };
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
      // Typing is coalesced: one undo entry per switch into typing, not per key.
      return { ...state, method: "typed", text: action.text, history: state.method === "typed" ? state.history : push(state) };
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
      const s = action.snapshot;
      // Re-issue ids that are unique within this composer, preserving order.
      let seq = state.seq;
      const tokens = s.tokens.map((t) => ({ instanceId: `${t.tokenId ?? "typed"}#${++seq}`, tokenId: t.tokenId, text: t.text }));
      return { method: s.method, tokens, text: s.text, history: [], seq };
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
  return state.method === "typed" ? state.text : joinTokens(state.tokens);
}

export function composerSnapshot(state: ComposerState): ComposerSnapshot {
  return {
    method: state.method,
    tokens: state.method === "chips" ? state.tokens.map(({ instanceId, tokenId, text }) => ({ instanceId, tokenId, text })) : [],
    text: composerText(state),
  };
}

export function isComposerEmpty(state: ComposerState): boolean {
  return composerText(state).trim().length === 0;
}
