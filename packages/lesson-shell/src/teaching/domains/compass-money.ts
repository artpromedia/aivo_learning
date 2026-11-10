import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const cents = z.number().int().min(0).max(1000000);
const itemSchema = z.object({ label: z.string().min(1).max(80), priceCents: cents, qty: z.number().int().min(1).max(100), sizeUnits: z.number().int().min(1).max(10000).optional() }).strict();
const factsSchema = z.object({
  lines: z.array(z.object({ label: z.string(), totalCents: z.number().int(), totalText: z.string(), unitPriceCents: z.number().int().nullable(), unitPriceText: z.string().nullable() }).strict()),
  totalCents: z.number().int(), changeCents: z.number().int(), remainingCents: z.number().int(), affordable: z.boolean(), bestValue: z.string(),
  totalText: z.string(), changeText: z.string(), remainingText: z.string(), paidText: z.string(), budgetText: z.string(),
}).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), note: z.string().min(1).max(160), paidCents: cents, budgetCents: cents, items: z.array(itemSchema).min(1).max(8), derived: factsSchema }).strict();
export type MoneyState = z.infer<typeof rawSchema>;
export function formatCompassMoney(value: number): string {
  if (!Number.isSafeInteger(value)) throw new Error("Money requires integer cents");
  return `${value < 0 ? "-" : ""}$${Math.floor(Math.abs(value) / 100)}.${String(Math.abs(value) % 100).padStart(2, "0")}`;
}
export function deriveMoney(s: Omit<MoneyState, "derived"> | MoneyState): MoneyState["derived"] {
  if (![s.paidCents, s.budgetCents].every(n => Number.isSafeInteger(n) && n >= 0) || new Set(s.items.map(i => i.label)).size !== s.items.length || s.items.some(i => !Number.isSafeInteger(i.priceCents) || i.priceCents < 0 || !Number.isSafeInteger(i.qty) || i.qty < 1 || (i.sizeUnits !== undefined && (!Number.isSafeInteger(i.sizeUnits) || i.sizeUnits < 1)))) throw new Error("Invalid money amounts or units");
  const lines = s.items.map(i => {
    const totalCents = i.priceCents * i.qty;
    const unitPriceCents = i.sizeUnits === undefined ? null : Math.floor((2 * i.priceCents + i.sizeUnits) / (2 * i.sizeUnits));
    if (!Number.isSafeInteger(totalCents)) throw new Error("Money total exceeds integer range");
    return { label: i.label, totalCents, totalText: formatCompassMoney(totalCents), unitPriceCents, unitPriceText: unitPriceCents === null ? null : formatCompassMoney(unitPriceCents) };
  });
  const totalCents = lines.reduce((n, i) => n + i.totalCents, 0);
  if (!Number.isSafeInteger(totalCents)) throw new Error("Money total exceeds integer range");
  const best = lines.filter(i => i.unitPriceCents !== null).sort((a, b) => a.unitPriceCents! - b.unitPriceCents!)[0];
  const changeCents = s.paidCents - totalCents, remainingCents = s.budgetCents - totalCents;
  return { lines, totalCents, changeCents, remainingCents, affordable: remainingCents >= 0, bestValue: best?.label ?? "No size comparison", totalText: formatCompassMoney(totalCents), changeText: formatCompassMoney(changeCents), remainingText: formatCompassMoney(remainingCents), paidText: formatCompassMoney(s.paidCents), budgetText: formatCompassMoney(s.budgetCents) };
}
export const moneyStateSchema = rawSchema.superRefine((s, ctx) => { try { deriveMoney(s); } catch { ctx.addIssue({ code: "custom", message: "Invalid ledger" }); } });
export const MONEY_FOCUSES = ["total", "change", "remaining", "best_value"] as const;
export function moneyAnswer(s: MoneyState, ask: string): string {
  const d = deriveMoney(s);
  switch (ask) {
    case "total": return d.totalText;
    case "change": return d.changeText;
    case "remaining": return d.remainingText;
    case "best_value": return d.bestValue;
    default: throw new Error("Unknown money question");
  }
}
export function moneyClaim(s: MoneyState, c: CompassClaim): boolean { return moneyAnswer(s, c.type) === c.params.answer; }
function schema(family: CompassFamily) {
  return compassModelSchemaForKind("compass_money_ledger", family, { state: moneyStateSchema, asks: [...MONEY_FOCUSES], focuses: [...MONEY_FOCUSES], claims: [...MONEY_FOCUSES], derive: deriveMoney, answer: moneyAnswer, claim: moneyClaim, applyValid: s => moneyStateSchema.safeParse(s).success });
}
export const moneyModelSchema = z.union([schema("COM-L04"), schema("COM-L05")]);
const scenes = [
  { id: "snack-shop", family: "COM-L04", person: "Mia", title: "Mia plans snacks for the club", goods: "oat bar", fee: "Club packing fee", plan: "Choose snack packs before adding a treat" },
  { id: "saving-goal", family: "COM-L04", person: "Eli", title: "Eli saves for drawing supplies", goods: "pencil", fee: "Supply delivery fee", plan: "Keep some pretend money for a sketchbook" },
  { id: "receipt-fee", family: "COM-L04", person: "Ava", title: "Ava checks the art shop receipt", goods: "card", fee: "Art shop handling fee", plan: "List the handling fee before choosing card packs" },
  { id: "grocery-value", family: "COM-L05", person: "Noor", title: "Noor compares rice packs", goods: "rice", fee: "Grocery delivery fee", plan: "Compare equal rice portions before choosing packs" },
  { id: "phone-plans", family: "COM-L05", person: "Kai", title: "Kai compares pretend data plans", goods: "data", fee: "Plan setup fee", plan: "Compare data units and keep money for setup" },
  { id: "bus-passes", family: "COM-L05", person: "Leo", title: "Leo compares bus ticket packs", goods: "bus ticket", fee: "Ticket printing fee", plan: "Compare tickets per pack before setting a budget" },
] as const;
export const MONEY_SCENARIOS = ["snack-shop", "saving-goal", "receipt-fee", "grocery-value", "phone-plans", "bus-passes"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): MoneyState {
  const row = scenes.find(s => s.id === scenario);
  if (!row) throw new Error("Unsupported money scenario");
  const index = scenes.indexOf(row), young = band === "prek2", offset = variant % 2;
  const count = { prek2: 2, "35": 3, "68": 3, "912": 4 }[band];
  if (!count) throw new Error("Unsupported money band");
  const base = young ? 200 : 125 + index * 25;
  const items: MoneyState["items"] = [
    { label: `Small ${row.goods} pack`, priceCents: base + offset * (young ? 300 : 100), qty: 2, sizeUnits: 1 },
    { label: `Large ${row.goods} pack`, priceCents: base * 3 + offset * (young ? 300 : 100), qty: 1, sizeUnits: young ? 3 : 4 },
  ];
  if (count >= 3 || row.id === "receipt-fee") items.push({ label: row.fee, priceCents: young ? 100 : 100 + index * 5, qty: 1 });
  if (count >= 4) items.push({ label: `Medium ${row.goods} pack`, priceCents: base * 2, qty: 1, sizeUnits: 2 });
  const raw = { title: row.title, note: young ? "This is pretend money. Count whole dollars. Each pack holds matching units." : "Pretend dollars only. Packs have the same kind of units. Compare unit prices rounded to the nearest cent; a half cent rounds up.", paidCents: young ? 5000 : 10000, budgetCents: young ? 4000 : 8000, items };
  return { ...raw, derived: deriveMoney(raw) };
}
export function generateMoneyModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<MoneyState> {
  const row = scenes.find(s => s.id === spec.scenario);
  if (!row || !MONEY_FOCUSES.includes(spec.focus as typeof MONEY_FOCUSES[number]) || !Number.isInteger(variant) || variant < 0) throw new Error("Unsupported money spec");
  const focus = spec.focus as typeof MONEY_FOCUSES[number], young = spec.gradeBand === "prek2";
  const alternative = scenes.find(s => s.family === row.family && s.id !== row.id)!;
  const comparison = (state: MoneyState): MoneyState => {
    if (focus !== "best_value") return state;
    const base = young ? 200 + (variant % 2) * 200 : state.items[0]!.priceCents;
    const items = [
      { ...state.items[0]!, priceCents: base, qty: 1, sizeUnits: 1 },
      { ...state.items[1]!, priceCents: base * 4, qty: 1, sizeUnits: 4 },
      { label: `Medium ${state.items[0]!.label.slice(6)}`, priceCents: base * 6, qty: 1, sizeUnits: 2 },
    ];
    const raw = { ...state, items };
    return { ...raw, derived: deriveMoney(raw) };
  };
  const a = comparison(scene(row.id, spec.gradeBand, variant)), b = comparison(scene(alternative.id, spec.gradeBand, variant + 1));
  const changed = (state: MoneyState, goods: string, extra: number): MoneyState => {
    const raw = { ...state, items: [...state.items, { label: `Shared ${goods} bundle`, priceCents: focus === "best_value" ? state.items[0]!.priceCents * 2 : extra, qty: 1, sizeUnits: focus === "best_value" ? 4 : young ? extra / 100 : 10 }] };
    return { ...raw, derived: deriveMoney(raw) };
  };
  const beats = a.items.map((item, i) => {
    const raw = { ...a, items: a.items.slice(0, i + 1) }, state = { ...raw, derived: deriveMoney(raw) };
    const caption = focus === "best_value" && item.sizeUnits !== undefined
      ? `${row.person} compares “${item.label}”: ${formatCompassMoney(item.priceCents)} ÷ ${item.sizeUnits} matching units = ${state.derived.lines[i]!.unitPriceText} per unit, rounded to cents.`
      : `${row.person} lists “${item.label}”: ${item.qty} × ${formatCompassMoney(item.priceCents)} = ${state.derived.lines[i]!.totalText}. Running total: ${state.derived.totalText}.`;
    return { id: `line-${i}`, state, caption, ...(i === 1 ? { why: focus === "best_value" ? `The small and large ${row.goods} packs hold different numbers of units. Dividing each price by its units makes the comparison fair.` : `Each of the ${a.items[0]!.qty} small packs costs ${formatCompassMoney(a.items[0]!.priceCents)}. Count both before adding the large pack; one price tag does not pay for two packs.` } : {}) };
  });
  const payment = { ...a, paidCents: a.paidCents + 100 }; payment.derived = deriveMoney(payment);
  if (focus !== "best_value") beats.push({ id: "compare", state: payment, caption: `${row.person} chooses to pay ${payment.derived.paidText} for ${payment.derived.totalText}. Change: ${payment.derived.changeText}. From the ${payment.derived.budgetText} budget, ${payment.derived.remainingText} remains.` });
  const step = young ? 100 : 25;
  let extra = a.items[0]!.priceCents + 100, guided = changed(a, row.goods, extra);
  while (beats.some(beat => beat.caption.includes(moneyAnswer(guided, focus)))) { extra += step; guided = changed(a, row.goods, extra); }
  const freshAmount = b.items[0]!.priceCents + (young ? 100 : 150);
  let fresh = changed(b, alternative.goods, freshAmount);
  for (let amount = freshAmount + step; moneyAnswer(fresh, focus) === moneyAnswer(guided, focus); amount += step) fresh = changed(b, alternative.goods, amount);
  const mistakes = (s: MoneyState) => {
    const d = s.derived, first = s.items[0]!, last = s.items.at(-1)!;
    if (focus === "best_value") return [
      { label: s.items.filter(i => i.sizeUnits !== undefined).sort((x, y) => x.priceCents - y.priceCents)[0]!.label, misconception: "Cheapest pack must be best value", feedback: `For “${s.title}”: “${first.label}” has fewer units. Compare cost for one unit, not just the pack price.` },
      { label: s.items.filter(i => i.sizeUnits !== undefined).sort((x, y) => x.sizeUnits! * y.priceCents - y.sizeUnits! * x.priceCents)[0]!.label, misconception: "Minimize units per cent instead of cents per unit", feedback: `For “${s.title}”: units divided by price measures how much you get per cent. A smaller result gives less for the money. Compare cents for one unit instead.` },
    ];
    const singleCount = d.totalCents - first.priceCents * (first.qty - 1);
    const wrongQuantity = focus === "total" ? singleCount : (focus === "change" ? s.paidCents : s.budgetCents) - singleCount;
    const omitted = focus === "total" ? d.totalCents - last.priceCents * last.qty : (focus === "change" ? s.budgetCents : s.paidCents) - d.totalCents;
    return [
      { label: formatCompassMoney(wrongQuantity), misconception: "Count one price tag once", feedback: `For “${s.title}”: “${first.label}” appears ${first.qty} times. Count every pack, not just one price tag.` },
      { label: formatCompassMoney(omitted), misconception: focus === "total" ? "Leave a receipt line out" : "Subtract from the wrong amount", feedback: `For “${s.title}”: ${focus === "total" ? `“${last.label}” is also on the list. Include that line before adding.` : focus === "change" ? "change comes from what was paid, not the budget. Keep those two amounts separate." : "money left in the budget comes from the budget, not the amount paid."}` },
    ];
  };
  const task = (state: MoneyState, id: string): CompassTask<MoneyState> => {
    const answer = moneyAnswer(state, focus), correct = compassChoicePosition(segmentId, id), choices: CompassTask<MoneyState>["choices"] = mistakes(state);
    choices.splice(correct, 0, { label: answer });
    return { id, state, ask: focus, prompt: ({ total: "A shared bundle was added. What does the whole list cost now?", change: "A shared bundle was added. How much change comes back from the amount paid?", remaining: "A shared bundle was added. How much of the budget is left?", best_value: "A shared bundle was added. Which pack has the lowest rounded cost for one matching unit?" })[focus], choices, correct, hints: young ? ["Count every pack.", "Look at what each amount is for."] : ["Multiply price by quantity on every line, including fees.", focus === "best_value" ? "Compare prices for the same size unit." : "Keep the budget and amount paid separate."], right: `${state.title}: ${answer}. Use every line and the amount named in the question.` };
  };
  const claim = { type: focus, params: { answer: mistakes(guided)[0]!.label } };
  const comparisonUnits = 4;
  const explanation = focus === "best_value" ? `${row.person} compared pack prices, but the ${row.goods} packs contain different numbers of units. Compare one unit at a time.` : `${row.person} counted “${guided.items[0]!.label}” once. The list asks for ${guided.items[0]!.qty}. Multiply that line before checking the money.`;
  return moneyModelSchema.parse({ kind: "compass_money_ledger", family: row.family, focus, construct: young ? "Count pretend money for every pack." : "Use quantities, fees and matching units to explain a pretend spending plan.", beats, guided: task(guided, "guided"),
    misconception: { id: "claim", prompt: `${row.person} ${focus === "best_value" ? "compares only the price tags and chooses" : "counts the first price tag once and gets"} “${claim.params.answer}”. Does that match the list?`, state: guided, claim, claimHolds: moneyClaim(guided, claim), feedbackYes: `Check that shortcut. ${explanation}`, feedbackNo: explanation, reteach: [
      { id: "expand", state: guided, caption: focus === "best_value" ? `Try equal-size groups of ${comparisonUnits} ${row.goods} units. You need ${comparisonUnits / guided.items[0]!.sizeUnits!} small packs, costing ${formatCompassMoney(comparisonUnits / guided.items[0]!.sizeUnits! * guided.items[0]!.priceCents)}.` : `Try repeated addition for “${guided.items[0]!.label}”: ${Array.from({ length: guided.items[0]!.qty }, () => formatCompassMoney(guided.items[0]!.priceCents)).join(" + ")}. Then add the other lines.` },
      { id: "separate", state: guided, caption: focus === "best_value" ? `For ${row.person}, the same ${comparisonUnits} units need ${comparisonUnits / guided.items[1]!.sizeUnits!} large packs or ${comparisonUnits / guided.items.at(-1)!.sizeUnits!} shared bundles. Multiply each pack price by that count, then compare equal-size costs.` : `For ${row.person}, circle the amount named in the question. Paid money, budget money and prices per unit do different jobs.`, why: focus === "best_value" ? `Equal-size groups hold the same amount of ${row.goods}. Comparing those costs avoids mistaking a lower pack price for a lower cost per unit.` : `The ${row.goods} price tags tell costs, not change. Keep quantity, payment and budget in separate parts of the ledger.` },
    ], fresh: task(fresh, "fresh") },
    apply: { prompt: young ? "Make a pretend shopping list. Pick a plan to change. You do not need to buy anything." : "Make your own pretend spending plan. Choose an idea, change the quantities or budget, and explain what you would keep money for.", options: [{ id: "one", label: row.plan, state: guided }, { id: "two", label: alternative.plan, state: fresh }], reflectionStems: ["One cost I must include is…", "I would keep money for…"] }, themes: [{ variant: "plain", label: "Pretend shopping", nouns: {} }],
  });
}
