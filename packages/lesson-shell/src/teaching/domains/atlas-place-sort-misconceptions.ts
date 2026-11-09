import { classifyAtlasCard, orderAtlasCards, type AtlasPlaceSortState } from "./atlas-place-sort.js";
import type { AtlasDistractor } from "./atlas-misconceptions.js";

export function sorted_by_colour(s: AtlasPlaceSortState): AtlasDistractor {
  if (s.rule.mode !== "classify") throw new Error("Colour sorting needs categories");
  const card = s.cards.find(c => c.id === s.target)!, index = ["red", "blue", "green"].indexOf(card.colour ?? "red");
  return { misconceptionId: "sorted_by_colour", label: s.rule.categories[index % s.rule.categories.length]!.label, reasoning: `A ${card.colour ?? "red"} card belongs in this group because its colour decides the group.` };
}
export function sorted_by_size(s: AtlasPlaceSortState): AtlasDistractor {
  if (s.rule.mode !== "classify") throw new Error("Size sorting needs categories");
  const card = s.cards.find(c => c.id === s.target)!, index = ["small", "medium", "large"].indexOf(card.size ?? "small");
  return { misconceptionId: "sorted_by_size", label: s.rule.categories[index % s.rule.categories.length]!.label, reasoning: `The ${card.size ?? "small"} card's size decides its group, regardless of its clue.` };
}
export function service_as_object(s: AtlasPlaceSortState): AtlasDistractor {
  return { misconceptionId: "service_as_object", label: "goods", reasoning: "A lesson is a good because the teacher uses a physical instrument." };
}
export function two_groups_one_detail(): AtlasDistractor {
  return { misconceptionId: "two_groups_one_detail", label: "both groups", reasoning: "Any small matching detail is enough to put the whole card in both groups." };
}
export function reverse_time(s: AtlasPlaceSortState): AtlasDistractor {
  return { misconceptionId: "reverse_time", label: orderAtlasCards(s).reverse().map(c => c.label).join(" → "), reasoning: "The latest event comes first when showing the order in which events happen." };
}
export function sequence_starts_at_second(s: AtlasPlaceSortState): AtlasDistractor {
  const ordered = orderAtlasCards(s);
  return { misconceptionId: "sequence_starts_at_second", label: [...ordered.slice(1), ordered[0]!].map(c => c.label).join(" → "), reasoning: "The first required event can happen after the steps that depend on it." };
}
export function placeSortMisconceptions(s: AtlasPlaceSortState): AtlasDistractor[] {
  if (s.rule.mode === "sequence") return [reverse_time(s), sequence_starts_at_second(s)];
  const card = s.cards.find(c => c.id === s.target)!;
  return [...(s.focus === "goods_services" && classifyAtlasCard(s, card) === "service" ? [service_as_object(s)] : []), ...(card.colour && new Set(s.cards.map(c => c.colour)).size > 1 ? [sorted_by_colour(s)] : []), ...(card.size && new Set(s.cards.map(c => c.size)).size > 1 ? [sorted_by_size(s)] : []), ...s.rule.categories.map(c => ({ misconceptionId: "setting_is_category", label: c.label, reasoning: `Every card in this setting belongs with ${c.label}, whatever its individual clue.` })), two_groups_one_detail()];
}
