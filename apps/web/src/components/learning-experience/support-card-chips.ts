/**
 * The support card as chips a learner can read, and back (design sweep P3).
 *
 * A request the learner picked from the closed vocabulary arrives as
 * `{ requestKey: "more_time", expression: null }`. The screens used to print
 * the key (`more_time`) and, on save, send it back as the learner's "own
 * words", which both showed an identifier and turned a keyed request into
 * free text. Each chip now keeps the item it came from, shows its message,
 * and saves the item unchanged; only a chip the learner typed is new.
 */
import { SUPPORT_CARD_SECTIONS, type LearnerExpression, type SupportCardSection, type SupportRequestKey } from "@aivo/aivo-intelligence-contracts";
import type { LearnerSupportCard } from "@/lib/api/learning-experience/learner-voice";
import { isRequestKey, SECTION_PROPERTY } from "@/lib/learning-experience/support-card-text";

export { previewTexts, SECTION_PROPERTY } from "@/lib/learning-experience/support-card-text";

export const CARD_SECTIONS = SUPPORT_CARD_SECTIONS;

type CardItem = LearnerSupportCard[(typeof SECTION_PROPERTY)[SupportCardSection]][number];

export interface CardChip {
  text: string;
  /** The server item this chip shows; absent for a chip the learner typed. */
  source?: CardItem;
}

export type CardChips = Record<SupportCardSection, CardChip[]>;

type CardSections = Pick<LearnerSupportCard, "strengths" | "preferences" | "usefulSupports" | "requests">;

/** Readable chips for a card. `requestLabel` is `t("voice.requestKeys.<key>")`. */
export function cardChips(card: CardSections, requestLabel: (key: SupportRequestKey) => string): CardChips {
  const words = (expression: LearnerExpression | null | undefined) => expression?.value?.trim() ?? "";
  return {
    strengths: card.strengths.map((item) => ({ text: words(item.expression) || item.key || "", source: item })),
    preferences: card.preferences.map((item) => ({ text: words(item.expression), source: item })),
    useful_supports: card.usefulSupports.map((item) => ({ text: words(item.expression), source: item })),
    requests: card.requests.map((item) => ({
      text: words(item.expression) || (isRequestKey(item.requestKey) && item.requestKey !== "own_words" ? requestLabel(item.requestKey) : ""),
      source: item,
    })),
  };
}

const typed = (value: string): LearnerExpression => ({ mode: "text", value, symbolRefs: [] });

/** The revision body: server items unchanged, typed chips as the learner's own words. */
export function supportCardInput(chips: CardChips): CardSections {
  const kept = <T>(section: SupportCardSection, make: (text: string) => T): T[] =>
    chips[section].filter((chip) => chip.source || chip.text.trim()).map((chip) => (chip.source as T | undefined) ?? make(chip.text.trim()));
  return {
    strengths: kept("strengths", (text) => ({ key: null, expression: typed(text) })),
    preferences: kept("preferences", (text) => ({ context: "general", expression: typed(text) })),
    usefulSupports: kept("useful_supports", (text) => ({ expression: typed(text), example: null })),
    requests: kept("requests", (text) => ({ requestKey: "own_words" as const, expression: typed(text), context: null })),
  };
}

/** Chips that show something; a source item with no words and no key is not shown. */
export function visibleChips(chips: CardChip[]): Array<CardChip & { index: number }> {
  return chips.map((chip, index) => ({ ...chip, index })).filter((chip) => chip.text !== "");
}
