import { coreWordsForLocale } from "./coreWords.js";

export type StudioCommunicationSymbol = { id: string; label: string; imageUrl?: string; glyph?: string };

const coreGlyphs: Record<string, string> = {
  i: "🙋", you: "🫵", want: "🤲", go: "➡️", more: "➕", stop: "🛑", help: "🆘", like: "❤️",
  yes: "👍", no: "👎", all_done: "🏁", play: "▶️", it: "☝️", that: "👉", what: "❓", feel: "💭",
  hurt: "🤕", bathroom: "🚻", sick: "🤢", scared: "😨", break: "⏸️", too_loud: "🔇",
};

/** Preserve the learner's established board order. Append missing core and activity-specific words. */
export function studioCommunicationSymbols(
  saved: readonly StudioCommunicationSymbol[],
  fringe: readonly StudioCommunicationSymbol[],
  locale = "en",
): StudioCommunicationSymbol[] {
  const symbols = new Map<string, StudioCommunicationSymbol>();
  for (const item of [...saved, ...coreWordsForLocale(locale).map(w => ({ id: w.symbolKey, label: w.label })), ...fringe]) {
    if (item.id && item.label.trim() && !symbols.has(item.id)) {
      symbols.set(item.id, { glyph: coreGlyphs[item.id], ...item });
    }
  }
  return [...symbols.values()];
}
