import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const itemSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), attrs: z.record(z.string().min(1).max(60)) }).strict();
const factsSchema = z.object({ groups: z.record(z.array(z.string())), groupOf: z.record(z.string()), switchedGroups: z.record(z.array(z.string())), switchedGroupOf: z.record(z.string()), movedItems: z.array(z.string()) }).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), items: z.array(itemSchema).min(1).max(8), rule: z.string().min(1), switchedRule: z.string().min(1), targetId: z.string().min(1), derived: factsSchema }).strict();
export type SortState = z.infer<typeof rawSchema>;
export function deriveSort(s: Omit<SortState, "derived"> | SortState): SortState["derived"] {
  const ids = s.items.map(i => i.id);
  if (!s.rule || !s.switchedRule || s.rule === s.switchedRule || new Set(ids).size !== ids.length || new Set(s.items.map(i => i.label)).size !== ids.length || (ids.length && !ids.includes(s.targetId)) || s.items.some(i => !Object.hasOwn(i.attrs, s.rule) || !Object.hasOwn(i.attrs, s.switchedRule) || !i.attrs[s.rule] || !i.attrs[s.switchedRule])) throw new Error("Invalid sorting rules or item references");
  const group = (rule: string) => {
    const groups = new Map<string, string[]>();
    for (const item of s.items) { const value = item.attrs[rule]!; groups.set(value, [...(groups.get(value) ?? []), item.label]); }
    return Object.fromEntries(groups);
  };
  return {
    groups: group(s.rule), groupOf: Object.fromEntries(s.items.map(i => [i.id, i.attrs[s.rule]!])),
    switchedGroups: group(s.switchedRule), switchedGroupOf: Object.fromEntries(s.items.map(i => [i.id, i.attrs[s.switchedRule]!])),
    movedItems: s.items.filter(i => i.attrs[s.rule] !== i.attrs[s.switchedRule]).map(i => i.label),
  };
}
export const sortStateSchema = rawSchema.superRefine((s, ctx) => { try { deriveSort(s); } catch { ctx.addIssue({ code: "custom", message: "Invalid sorting state" }); } });
export const SORT_FOCUSES = ["group_of", "after_switch", "moved_item"] as const;
export function sortAnswer(s: SortState, ask: string): string {
  const d = deriveSort(s);
  switch (ask) {
    case "group_of": return d.groupOf[s.targetId] ?? "No selected item";
    case "after_switch": return d.switchedGroupOf[s.targetId] ?? "No selected item";
    case "moved_item": return d.movedItems[0] ?? "No item changes group";
    default: throw new Error("Unknown sorting question");
  }
}
export function sortClaim(s: SortState, c: CompassClaim): boolean { return sortAnswer(s, c.type) === c.params.answer; }
function schema(family: CompassFamily) {
  return compassModelSchemaForKind("compass_sort_rules", family, { state: sortStateSchema, asks: [...SORT_FOCUSES], focuses: [...SORT_FOCUSES], claims: [...SORT_FOCUSES], derive: deriveSort, answer: sortAnswer, claim: sortClaim, applyValid: s => sortStateSchema.safeParse(s).success });
}
export const sortModelSchema = z.union([schema("COM-E04"), schema("COM-E06"), schema("COM-L03")]);
const scenes = [
  { id: "lunchbox", family: "COM-E04", person: "Mia", title: "Mia sorts lunchbox picture cards", rule: "food group", switched: "storage label", groups: ["Fruit", "Grain", "Drink"], next: ["Keep cool", "Room shelf", "Keep cool"], extra: ["Vegetable", "Use today"], cards: ["Apple card", "Bread card", "Water card", "Pear card", "Rice card"], added: "Carrot card", plan: "Sort pretend lunch cards by food group or storage label" },
  { id: "art-supplies", family: "COM-E04", person: "Eli", title: "Eli sorts art supply cards", rule: "use", switched: "storage place", groups: ["Drawing", "Joining", "Painting"], next: ["Pencil pot", "Tool box", "Paint tray"], extra: ["Shaping", "Clay shelf"], cards: ["Pencil card", "Glue card", "Brush card", "Crayon card", "Tape card"], added: "Clay card", plan: "Sort art cards by use, then by their storage place" },
  { id: "school-papers", family: "COM-E06", person: "Noor", title: "Noor changes the paper sorting rule", rule: "subject", switched: "due date", groups: ["Math", "Reading", "Science"], next: ["Monday", "Tuesday", "Friday"], extra: ["Art", "Thursday"], cards: ["Number puzzle", "Book note", "Plant sheet", "Shape sheet", "Story draft"], added: "Drawing sheet", plan: "Choose subject folders or due-date folders for pretend papers" },
  { id: "changing-game", family: "COM-E06", person: "Sam", title: "Sam tries a new card game rule", rule: "shape", switched: "number of dots", groups: ["Circle", "Square", "Triangle"], next: ["One dot", "Two dots", "Three dots"], extra: ["Star", "Four dots"], cards: ["Moon card", "House card", "Roof card", "Wheel card", "Window card"], added: "Night card", plan: "Make a game that switches from shapes to dot counts" },
  { id: "laundry", family: "COM-L03", person: "Ava", title: "Ava reads the pretend laundry labels", rule: "color", switched: "wash label", groups: ["Red", "Blue", "White"], next: ["Cold", "Warm", "Cold"], extra: ["Green", "Hand wash"], cards: ["Red sock card", "Blue shirt card", "White towel card", "Red scarf card", "Blue sock card"], added: "Green hat card", plan: "Sort laundry cards by color, then read the wash labels with a helper" },
  { id: "household-shelf", family: "COM-L03", person: "Leo", title: "Leo organizes household picture cards", rule: "room", switched: "shelf label", groups: ["Kitchen", "Bedroom", "Hall"], next: ["Low shelf", "Middle shelf", "High shelf"], extra: ["Bathroom", "Helper shelf"], cards: ["Cup card", "Pillow card", "Umbrella card", "Plate card", "Blanket card"], added: "Towel card", plan: "Plan shelves using room names or the supplied shelf labels" },
  {"id":"animal-cards","family":"COM-E04","person":"Rae","title":"Rae changes the animal card rule","rule":"home","switched":"movement","groups":["Pond","Field","Tree"],"next":["Swim","Walk","Fly"],"extra":["Garden","Crawl"],"cards":["Duck card","Cow card","Robin card","Frog card","Horse card"],"added":"Snail card","plan":"Try animal cards by home, then by how they move"},
  {"id":"supply-trays","family":"COM-E06","person":"Luca","title":"Luca organizes a class supply tray","rule":"job","switched":"tray label","groups":["Writing","Joining","Measuring"],"next":["Blue tray","Green tray","Yellow tray"],"extra":["Drawing","Red tray"],"cards":["Pencil card","Tape card","Ruler card","Pen card","Glue card"],"added":"Crayon card","plan":"Choose job groups or labeled trays for class supplies"},
  {"id":"linen-cupboard","family":"COM-L03","person":"Tess","title":"Tess sorts household cloth cards","rule":"use","switched":"care label","groups":["Drying","Bedding","Cleaning"],"next":["Warm wash","Cool wash","Warm wash"],"extra":["Table setting","Gentle wash"],"cards":["Towel card","Sheet card","Cloth card","Hand towel card","Pillowcase card"],"added":"Tablecloth card","plan":"Sort cloth cards by use, then read their care labels with a helper"},
] as const;
export const SORT_SCENARIOS = ["lunchbox", "art-supplies", "school-papers", "changing-game", "laundry", "household-shelf", "animal-cards", "supply-trays", "linen-cupboard"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): SortState {
  const row = scenes.find(r => r.id === scenario), count = { prek2: 3, "35": 3, "68": 4, "912": 5 }[band];
  if (!row || !count) throw new Error("Unsupported sorting scenario or band");
  const items = row.cards.slice(0, count).map((label, i) => ({ id: `card-${i}`, label, attrs: { [row.rule]: row.groups[i % 3]!, [row.switched]: row.next[i % 3]!, appearance: ["Gold border", "Silver border", "Black border"][(i + variant) % 3]! } }));
  const raw = { title: row.title, items, rule: row.rule, switchedRule: row.switched, targetId: items[0]!.id };
  return { ...raw, derived: deriveSort(raw) };
}
export function generateSortModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<SortState> {
  const row = scenes.find(r => r.id === spec.scenario);
  if (!row || !SORT_FOCUSES.includes(spec.focus as typeof SORT_FOCUSES[number]) || !Number.isSafeInteger(variant) || variant < 0) throw new Error("Unsupported sorting spec");
  const focus = spec.focus as typeof SORT_FOCUSES[number], young = spec.gradeBand === "prek2", other = scenes.find(r => r.family === row.family && r.id !== row.id)!;
  const a = scene(row.id, spec.gradeBand, variant), b = scene(other.id, spec.gradeBand, variant + 1);
  const changed = (s: SortState, context: typeof scenes[number]): SortState => {
    const items = [{ id: "new-card", label: context.added, attrs: { [s.rule]: context.extra[0], [s.switchedRule]: context.extra[1], appearance: "Striped border" } }, ...s.items];
    const raw = { ...s, items, targetId: "new-card" };
    return { ...raw, derived: deriveSort(raw) };
  };
  const guided = changed(a, row), fresh = changed(b, other);
  const beats = a.items.map((item, i) => {
    const raw = { ...a, items: a.items.slice(0, i + 1) }, state = { ...raw, derived: deriveSort(raw) };
    const caption = i % 3 === 0 ? `${row.person} reads ${a.rule} on “${item.label}”: “${item.attrs[a.rule]}”. Place this card in that group.` : i % 3 === 1 ? `Next, check “${item.label}”. Its ${a.rule} mark says “${item.attrs[a.rule]}”. Add it to the matching group.` : `For “${item.label}”, ${row.person} finds “${item.attrs[a.rule]}” under ${a.rule}. Put this card with that label.`;
    return { id: `place-${i}`, state, caption, ...(i === 1 ? { why: `“${item.label}” belongs with its ${a.rule} label. A matching border cannot replace the named rule.` } : {}) };
  });
  const switched = { ...a, rule: a.switchedRule, switchedRule: a.rule }; switched.derived = deriveSort(switched);
  beats.push({ id: "switch", state: switched, caption: `Now ${row.person} switches to ${a.switchedRule}. Read “${a.items[0]!.label}” again: “${a.items[0]!.attrs[a.switchedRule]}”. The card stays the same; the sorting question changes.` });
  const mistakes = (s: SortState): CompassTask<SortState>["choices"] => {
    const target = s.items.find(i => i.id === s.targetId)!;
    if (focus === "moved_item") return [
      { label: "No item changes group", misconception: "An item can only belong in one group", feedback: `For “${s.title}”: the new card has different marks for the two rules. A card can change groups when the question changes.` },
      { label: s.items[1]!.label, misconception: "Ignore newly added items when switching rules", feedback: `For “${s.title}”: this was first on the earlier sheet. The new card now comes before it. Recheck the whole list in its current order.` },
    ];
    return [
      { label: target.attrs[focus === "after_switch" ? s.rule : s.switchedRule]!, misconception: focus === "after_switch" ? "Keep the old rule after a switch" : "Use the future rule too soon", feedback: `For “${s.title}”: that mark answers the other rule. Read the rule named in the question before choosing a group.` },
      { label: target.attrs.appearance!, misconception: "Sort by a surface feature", feedback: `For “${s.title}”: the border describes the card's look. It does not answer the named sorting rule.` },
    ];
  };
  const task = (state: SortState, id: string): CompassTask<SortState> => {
    const answer = sortAnswer(state, focus), correct = compassChoicePosition(segmentId, id), choices = mistakes(state); choices.splice(correct, 0, { label: answer });
    return { id, state, ask: focus, prompt: focus === "moved_item" ? "A new card is first on the sheet. Read down the list. Which is the first card that changes group when the rule switches?" : `Use the updated sheet. Where does the newly added card go by ${focus === "group_of" ? state.rule : state.switchedRule}?`, choices, correct, hints: young ? ["Point to the rule.", "Read that mark on the card."] : ["Use only the attribute named by the rule.", "A rule switch can change a group without changing the item."], right: `${state.title}: ${answer}. Compare the card's marks using the rule in the question.` };
  };
  const claim = { type: focus, params: { answer: mistakes(guided)[0]!.label } };
  const explanation = `${row.person} needs the updated sheet, not the earlier groups. Read the named rule on each card; the border does not decide its group.`;
  return sortModelSchema.parse({ kind: "compass_sort_rules", family: row.family, focus, construct: young ? "Read the rule. Find the matching group." : "Sort by the named attribute, then recheck each item when the rule changes.", beats, guided: task(guided, "guided"),
    misconception: { id: "claim", state: guided, prompt: `${row.person} chooses “${claim.params.answer}” on the updated sheet. Does that match the question's rule?`, claim, claimHolds: sortClaim(guided, claim), feedbackYes: `Check the rule again. ${explanation}`, feedbackNo: explanation, reteach: [
      { id: "cover", state: guided, caption: `Try a cover-up check for ${row.person}. Cover the border and all marks except the rule being asked about on “${guided.items[0]!.label}”.` },
      { id: "two-columns", state: guided, caption: `Make two columns for “${guided.items[0]!.label}”: ${guided.rule} and ${guided.switchedRule}. Copy one mark into each column, then compare.`, why: "A card can belong in different groups for different questions. Comparing the two marks shows whether it moves." },
    ], fresh: task(fresh, "fresh") },
    apply: { prompt: young ? "Make a pretend sorting game. Pick a plan. Choose your own rule." : "Design a sorting plan using picture cards. Choose a starting idea, then change the rule and explain one move.", options: [{ id: "one", label: row.plan, state: guided }, { id: "two", label: other.plan, state: fresh }], reflectionStems: ["My first rule would be…", "If I change the rule, I would recheck…"] }, themes: [{ variant: "plain", label: "Cards and rules", nouns: {} }],
  });
}
