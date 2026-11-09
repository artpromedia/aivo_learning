import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";

const text = z.string().trim().min(1).max(2200);
const money = z.number().int().nonnegative().max(1_000_000_000_000);
const common = z.object({ display: chronoDisplaySchema.optional(), title: text, context: text, unit: z.enum(["USD", "tokens"]), view: z.enum(["inputs", "worked"]) });
const item = z.object({ id: z.string().min(1), label: text, cost: money, quantity: z.number().positive().finite(), rank: z.number().int().nonnegative(), need: z.boolean() }).strict();
const allocation = z.object({ label: text, amount: money, category: z.enum(["need", "want", "saving", "giving"]) }).strict();
const schedule = z.array(z.object({ price: money, supply: z.number().int().nonnegative(), demand: z.number().int().nonnegative() }).strict()).min(3).max(12);
const offer = z.object({ id: z.string().min(1), label: text, principal: money, annualRateBps: z.number().int().min(0).max(10000), months: z.number().int().min(1).max(480), fee: money }).strict();
export const chronoEconomicStateSchema = z.discriminatedUnion("mode", [
  common.extend({ mode: z.literal("choice"), query: z.enum(["affordable", "opportunity-cost", "needs-first", "cheaper", "unit-price"]), budget: money, items: z.array(item).min(2).max(8), chosenId: z.string().min(1) }).strict(),
  common.extend({ mode: z.literal("budget"), query: z.enum(["remaining", "balanced-plan", "saving-total"]), income: money, allocations: z.array(allocation).min(1).max(16), proposals: z.array(z.object({ id: z.string().min(1), label: text, allocations: z.array(allocation).min(1).max(16) }).strict()).min(2).max(5), emergencyMonths: z.number().int().min(0).max(12), requiredSavingBps: z.number().int().min(0).max(10000).optional(), debtAccounts: z.array(z.object({ label: text, balance: money, annualRateBps: z.number().int().min(0).max(10000), minimum: money }).strict()).max(6).optional() }).strict(),
  common.extend({ mode: z.literal("savings"), query: z.enum(["balance", "interest", "periods-to-goal", "compare-interest", "save-or-spend"]), principal: money, deposit: money, rateBps: z.number().int().min(0).max(10000), periods: z.number().int().min(1).max(60), periodLabel: text, interest: z.enum(["simple", "compound"]), goal: money, account: z.enum(["saving", "debt"]) }).strict(),
  common.extend({ mode: z.literal("market"), query: z.enum(["clearing-price", "shortage", "surplus", "price-change"]), schedule, changedSchedule: schedule, controlledPrice: money, good: text, change: text }).strict(),
  common.extend({ mode: z.literal("trade"), query: z.enum(["specialize", "opportunity-cost", "mutual-gain-rate"]), goods: z.tuple([text, text]), producers: z.tuple([z.object({ id: z.string().min(1), label: text, capacities: z.tuple([z.number().int().positive(), z.number().int().positive()]) }).strict(), z.object({ id: z.string().min(1), label: text, capacities: z.tuple([z.number().int().positive(), z.number().int().positive()]) }).strict()]) }).strict(),
  common.extend({ mode: z.literal("loan"), query: z.literal("total-repayment"), offers: z.array(offer).min(2).max(4) }).strict(),
  common.extend({ mode: z.literal("insurance"), query: z.literal("claim-shares"), claim: money, deductible: money, insurerLimit: money, premium: money }).strict(),
  common.extend({ mode: z.literal("tax"), query: z.enum(["tax-liability", "net-pay", "refund-or-owed"]), wages: money, standardDeduction: money, withholding: money, otherDeductions: z.array(z.object({ label: text, amount: money }).strict()).max(8), brackets: z.array(z.object({ upTo: money.nullable(), rateBps: z.number().int().min(0).max(10000) }).strict()).min(1).max(10), source: text, year: z.number().int().min(2000).max(2100), roundLiabilityToDollar: z.boolean(), form1040Year: z.literal(2024).optional() }).strict(),
  common.extend({ mode: z.literal("pay"), query: z.literal("net-pay"), gross: money, withholdings: z.array(z.object({ label: text, amount: money }).strict()).min(1).max(8), periodLabel: text }).strict(),
  common.extend({ mode: z.literal("aid"), query: z.literal("remaining-cost"), costs: z.array(z.object({ label: text, amount: money }).strict()).min(2).max(8), grants: z.array(z.object({ label: text, amount: money }).strict()).min(1).max(8), loans: z.array(z.object({ label: text, amount: money }).strict()).min(1).max(8), year: z.number().int().min(2000).max(2100) }).strict(),
  common.extend({ mode: z.literal("ledger"), query: z.literal("recording-error"), opening: money, transactions: z.array(z.object({ id: z.string().min(1), label: text, amount: z.number().int().min(-1_000_000_000).max(1_000_000_000), recordedBalance: money }).strict()).min(2).max(20) }).strict(),
  common.extend({ mode: z.literal("costs"), query: z.literal("net-cost"), horizon: text, options: z.array(z.object({ id: z.string().min(1), label: text, entries: z.array(z.object({ label: text, unitAmount: money, quantity: z.number().nonnegative().finite(), flow: z.enum(["cost", "benefit"]) }).strict()).min(2).max(12), unpricedEffect: text }).strict()).min(2).max(4) }).strict(),
  common.extend({ mode: z.literal("retirement"), query: z.literal("start-early"), startAge: z.number().int().min(18).max(80), laterStartAge: z.number().int().min(18).max(80), endAge: z.number().int().min(18).max(100), contribution: money, rateBps: z.number().int().min(0).max(2000), alternateRateBps: z.number().int().min(0).max(2000) }).strict(),
  common.extend({ mode: z.literal("compensation"), query: z.literal("offer-value"), contributionBps: z.number().int().min(0).max(10000), offers: z.array(z.object({ id: z.string().min(1), label: text, salary: money, annualHealthPremium: money, matchCapBps: z.number().int().min(0).max(10000), matchRateBps: z.number().int().min(0).max(10000), vestedBps: z.number().int().min(0).max(10000), unpricedFeature: text }).strict()).min(2).max(4) }).strict(),
  common.extend({ mode: z.literal("investment"), query: z.enum(["rank-risk", "rank-return"]), period: text, assets: z.array(z.object({ id: z.string().min(1), label: text, returnBps: z.number().int().min(-10000).max(10000), largestDrawdownBps: z.number().int().min(0).max(10000) }).strict()).length(4) }).strict(),
  common.extend({ mode: z.literal("housing"), query: z.literal("housing-cost"), months: z.number().int().min(1).max(120), monthlyRent: money, rentalFees: money, refundableRentalDeposit: money, price: money, downPayment: money, annualRateBps: z.number().int().min(0).max(10000), mortgageMonths: z.number().int().min(120).max(480), monthlyUpkeepTaxInsurance: money, purchaseFees: money, saleValue: money, sellingFees: money, alternateSaleValue: money }).strict(),
  common.extend({ mode: z.literal("payments"), query: z.enum(["payment-source", "payment-method", "account-fit"]), price: money, cash: money, bankBalance: money, creditLimit: money, requireNoBorrowing: z.boolean(), requireCard: z.boolean(), requiresDailyPayments: z.boolean(), requiresInterest: z.boolean(), accounts: z.array(z.object({ id: z.string().min(1), label: text, directPayments: z.boolean(), interestBps: z.number().int().min(0).max(2000), monthlyFee: money, withdrawalLimit: z.number().int().nonnegative().nullable() }).strict()).min(2).max(4) }).strict(),
  common.extend({ mode: z.literal("credit"), query: z.literal("credit-actions"), actions: z.array(z.object({ id: z.string().min(1), label: text, onTime: z.boolean(), oldUtilizationBps: z.number().int().min(0).max(10000), newUtilizationBps: z.number().int().min(0).max(10000), hardApplications: z.number().int().min(0).max(20) }).strict()).min(3).max(8) }).strict(),
  common.extend({ mode: z.literal("income-source"), query: z.literal("money-source"), story: text, paidForTask: z.boolean(), regularAllowance: z.boolean(), gift: z.boolean(), amount: money }).strict(),
]).superRefine((state, ctx) => {
  const unique = (entries: readonly { id: string }[]) => new Set(entries.map((entry) => entry.id)).size === entries.length;
  if (state.mode === "choice" && (!unique(state.items) || !state.items.some((entry) => entry.id === state.chosenId))) ctx.addIssue({ code: "custom", message: "Choices need distinct IDs and a stated prior choice" });
  if (state.mode === "budget" && !unique(state.proposals)) ctx.addIssue({ code: "custom", message: "Budget proposal IDs must be unique" });
  if (state.mode === "market" && (!state.schedule.some((entry) => entry.price === state.controlledPrice) || new Set(state.schedule.map((entry) => entry.price)).size !== state.schedule.length || new Set(state.changedSchedule.map((entry) => entry.price)).size !== state.changedSchedule.length)) ctx.addIssue({ code: "custom", message: "Market schedules need distinct prices and the stated controlled price" });
  if (state.mode === "trade" && !unique(state.producers)) ctx.addIssue({ code: "custom", message: "Producers must have distinct IDs" });
  if (state.mode === "loan" && (!unique(state.offers) || state.offers.some((entry) => entry.principal !== state.offers[0]!.principal))) ctx.addIssue({ code: "custom", message: "Compare distinct offers for the same principal" });
  if (state.mode === "pay" && state.withholdings.reduce((sum, entry) => sum + entry.amount, 0) > state.gross) ctx.addIssue({ code: "custom", message: "Deductions cannot exceed the supplied gross pay" });
  if (state.mode === "retirement" && (state.endAge <= state.laterStartAge || state.laterStartAge <= state.startAge || state.endAge - state.startAge > 60)) ctx.addIssue({ code: "custom", message: "Retirement starts must differ and share a later horizon within sixty years" });
  if (state.mode === "housing" && (state.downPayment > state.price || state.months > state.mortgageMonths)) ctx.addIssue({ code: "custom", message: "Housing needs a nonnegative mortgage and an in-term comparison horizon" });
  if (state.mode === "income-source" && [state.paidForTask, state.regularAllowance, state.gift].filter(Boolean).length !== 1) ctx.addIssue({ code: "custom", message: "A first income-source story must have one clear mechanism" });
  if (state.mode === "tax") {
    if (state.form1040Year && (state.year !== state.form1040Year || state.unit !== "USD" || !state.roundLiabilityToDollar || state.wages - state.standardDeduction < 10000000)) ctx.addIssue({ code: "custom", message: "The selected 2024 wages-only worksheet requires matching USD assumptions and taxable income of at least $100,000" });
    if (state.brackets.at(-1)?.upTo !== null || state.brackets.slice(0, -1).some((entry, index) => entry.upTo === null || entry.upTo <= (index ? state.brackets[index - 1]!.upTo! : 0))) ctx.addIssue({ code: "custom", message: "Tax brackets must increase and end with an open bracket" });
    if (state.withholding + state.otherDeductions.reduce((sum, entry) => sum + entry.amount, 0) > state.wages) ctx.addIssue({ code: "custom", message: "Pay deductions cannot exceed the supplied gross pay" });
  }
});
export type ChronoEconomicState = z.infer<typeof chronoEconomicStateSchema>;
export function chronoMoney(amount: number, unit: ChronoEconomicState["unit"]): string {
  return unit === "tokens" ? `${amount} token${amount === 1 ? "" : "s"}` : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(amount / 100);
}
export function chronoSavingsTable(state: Extract<ChronoEconomicState, { mode: "savings" }>, interest = state.interest) {
  let balance = state.principal;
  let deposits = state.principal;
  const rows = [{ period: 0, deposits, balance, interest: 0 }];
  for (let period = 1; period <= state.periods; period++) {
    const earned = Math.round((interest === "compound" ? balance : deposits) * state.rateBps / 10000);
    balance += earned + state.deposit;
    deposits += state.deposit;
    rows.push({ period, deposits, balance, interest: balance - deposits });
  }
  return rows;
}
export function chronoLoanSchedule(principal: number, annualRateBps: number, months: number) {
  const rate = annualRateBps / 120000;
  const scheduledPayment = rate === 0 ? Math.ceil(principal / months) : Math.ceil(principal * rate / (1 - (1 + rate) ** -months));
  let balance = principal;
  let interestTotal = 0;
  const rows = [];
  for (let month = 1; month <= months && balance > 0; month++) {
    const interest = Math.round(balance * rate);
    const payment = month === months ? balance + interest : Math.min(scheduledPayment, balance + interest);
    balance -= payment - interest;
    interestTotal += interest;
    rows.push({ month, payment, interest, balance });
  }
  return { scheduledPayment, interestTotal, totalPayments: principal + interestTotal, rows };
}
function fraction(numerator: number, denominator: number): string {
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
  const divisor = gcd(numerator, denominator);
  return denominator / divisor === 1 ? String(numerator / divisor) : `${numerator / divisor}/${denominator / divisor}`;
}
interface EconomicResult { options: { id: string; label: string }[]; supportedIds: string[]; explanation: string; inputLabels: string[]; workedLabels: string[] }
function numericOptions(value: number, alternatives: readonly number[], state: ChronoEconomicState): { id: string; label: string }[] {
  return [...new Set([value, ...alternatives])].map((amount) => ({ id: String(amount), label: chronoMoney(amount, state.unit) }));
}
export function chronoEconomicResult(input: ChronoEconomicState): EconomicResult {
  const state = chronoEconomicStateSchema.parse(input);
  const fmt = (value: number) => chronoMoney(value, state.unit);
  if (state.mode === "choice") {
    const feasible = state.items.filter((entry) => entry.cost <= state.budget);
    const chosen = state.items.find((entry) => entry.id === state.chosenId)!;
    const next = feasible.filter((entry) => entry.id !== chosen.id).sort((a, b) => a.rank - b.rank)[0];
    const minimum = Math.min(...state.items.map((entry) => state.query === "unit-price" ? entry.cost / entry.quantity : entry.cost));
    const supported = state.query === "opportunity-cost" ? (next ? [next.id] : ["none"])
      : state.query === "affordable" ? feasible.map((entry) => entry.id)
      : state.query === "needs-first" ? feasible.filter((entry) => entry.need).map((entry) => entry.id)
      : state.items.filter((entry) => (state.query === "unit-price" ? entry.cost / entry.quantity : entry.cost) === minimum).map((entry) => entry.id);
    const inputLabels = [`Available: ${fmt(state.budget)}.${state.query === "opportunity-cost" ? ` The stated prior choice is ${chosen.label}.` : ""}`, ...state.items.map((entry) => `${entry.label}: ${fmt(entry.cost)}${state.query === "unit-price" ? ` for ${entry.quantity} equal units` : ""}${state.query === "opportunity-cost" ? `; stated preference rank ${entry.rank + 1}` : ""}${state.query === "needs-first" ? entry.need ? "; listed need" : "; listed want" : ""}`)];
    const explanation = state.query === "opportunity-cost" ? `${chosen.label} is the stated choice. The highest-ranked affordable alternative left behind is ${next?.label ?? "none in this list"}. Opportunity cost is this next-best feasible alternative, not the sum of every rejected option or merely the posted price.`
      : state.query === "unit-price" ? state.items.map((entry) => `${entry.label}: ${fmt(entry.cost)} ÷ ${entry.quantity} = ${fmt(entry.cost / entry.quantity)} per unit`).join("; ") + ". Compare equal units; a smaller package price does not necessarily mean a lower unit price."
      : state.query === "needs-first" ? `The scenario's listed needs that fit the available ${fmt(state.budget)} are ${feasible.filter((entry) => entry.need).map((entry) => entry.label).join(", ") || "none"}. These needs belong to this fictional story; learners need not disclose their own family spending.`
      : `${state.items.map((entry) => `${entry.label} costs ${fmt(entry.cost)}`).join("; ")}. Compare each cost with the same available ${fmt(state.budget)}. A lower price is not a claim about quality or every person's needs.`;
    return { options: [...state.items.map(({ id, label }) => ({ id, label })), { id: "none", label: "None of these alternatives fits" }], supportedIds: supported.length ? supported : ["none"], explanation, inputLabels, workedLabels: [explanation] };
  }
  if (state.mode === "budget") {
    const total = state.allocations.reduce((sum, entry) => sum + entry.amount, 0);
    const saving = state.allocations.filter((entry) => entry.category === "saving").reduce((sum, entry) => sum + entry.amount, 0);
    const needs = state.allocations.filter((entry) => entry.category === "need");
    const essentials = needs.reduce((sum, entry) => sum + entry.amount, 0);
    const requiredSaving = Math.round(state.income * (state.requiredSavingBps ?? 0) / 10000);
    const feasible = state.proposals.filter((proposal) => proposal.allocations.reduce((sum, entry) => sum + entry.amount, 0) <= state.income && needs.every((need) => proposal.allocations.filter((entry) => entry.label === need.label).reduce((sum, entry) => sum + entry.amount, 0) >= need.amount) && proposal.allocations.filter((entry) => entry.category === "saving").reduce((sum, entry) => sum + entry.amount, 0) >= requiredSaving);
    const value = state.query === "saving-total" ? saving : state.income - total;
    const inputLabels = [`Income: ${fmt(state.income)}`, ...(state.requiredSavingBps ? [`Stated saving target: ${state.requiredSavingBps / 100}% of income = ${fmt(requiredSaving)}`] : []), ...state.allocations.map((entry) => `${entry.label}: ${fmt(entry.amount)}`), ...state.proposals.map((proposal) => `${proposal.label}: ${proposal.allocations.map((entry) => `${entry.label} ${fmt(entry.amount)}`).join(", ")}`)];
    const explanation = `Allocations total ${fmt(total)}, including ${fmt(saving)} assigned to saving. Income ${fmt(state.income)} − allocations ${fmt(total)} = ${fmt(state.income - total)} unassigned. Saving is still an allocation, not extra income. ${state.emergencyMonths ? `The stated emergency target is ${state.emergencyMonths} months × ${fmt(essentials)} of listed essentials = ${fmt(state.emergencyMonths * essentials)}.` : ""}`;
    const debts = [...(state.debtAccounts ?? [])].sort((a, b) => b.annualRateBps - a.annualRateBps);
    const debtLabel = debts.length ? `Pay all stated minimums, totalling ${fmt(debts.reduce((sum, entry) => sum + entry.minimum, 0))}; under the stated interest-cost priority, extra debt payments go first to ${debts[0]!.label} at ${debts[0]!.annualRateBps / 100}%. This is one modelled objective, not a judgement about someone's finances.` : "";
    return { options: state.query === "balanced-plan" ? [...state.proposals.map(({ id, label }) => ({ id, label })), { id: "none", label: "None fits the stated income and essential costs" }] : numericOptions(value, [state.income, state.income - total + saving, total], state), supportedIds: state.query === "balanced-plan" ? feasible.length ? feasible.map((entry) => entry.id) : ["none"] : [String(value)], explanation: explanation + (state.query === "balanced-plan" ? ` Eligible plans are ${feasible.map((entry) => entry.label).join(", ") || "none"}; check every allocation and preserve each stated essential cost.` : "") + ` ${debtLabel}`, inputLabels: [...inputLabels, ...debts.map((entry) => `${entry.label}: balance ${fmt(entry.balance)}; annual rate ${entry.annualRateBps / 100}%; minimum ${fmt(entry.minimum)}`)], workedLabels: [explanation, debtLabel, ...state.proposals.map((proposal) => `${proposal.label}: total ${fmt(proposal.allocations.reduce((sum, entry) => sum + entry.amount, 0))}`)].filter(Boolean) };
  }
  if (state.mode === "savings") {
    const table = chronoSavingsTable(state);
    const last = table.at(-1)!;
    const simple = chronoSavingsTable(state, "simple").at(-1)!;
    const compound = chronoSavingsTable(state, "compound").at(-1)!;
    const goalPeriod = table.find((row) => row.balance >= state.goal)?.period;
    const value = state.query === "interest" ? last.interest : last.balance;
    const periodChoices = [...new Set([goalPeriod ?? state.periods, Math.max(0, (goalPeriod ?? state.periods) - 1), Math.min(state.periods, (goalPeriod ?? 0) + 1), state.periods])];
    const options = state.query === "save-or-spend" ? [{ id: "save", label: "Save jar: keep tokens for the bigger goal" }, { id: "spend", label: "Spend jar: use tokens on something now" }] : state.query === "periods-to-goal" ? [...periodChoices.map((period) => ({ id: String(period), label: `${period} ${state.periodLabel}${period === 1 ? "" : "s"}` })), { id: "beyond-table", label: "The goal is not reached in the shown period" }]
      : state.query === "compare-interest" ? [{ id: "compound", label: "The compound model is larger" }, { id: "simple", label: "The simple model is larger" }, { id: "same", label: "The balances are equal" }] : numericOptions(value, [last.deposits, state.principal, last.balance + last.interest], state);
    const supported = state.query === "save-or-spend" ? "save" : state.query === "periods-to-goal" ? String(goalPeriod ?? "beyond-table") : state.query === "compare-interest" ? compound.balance > simple.balance ? "compound" : compound.balance < simple.balance ? "simple" : "same" : String(value);
    if (state.query === "save-or-spend") return { options, supportedIds: [supported], explanation: `The child wants the posted goal costing ${fmt(state.goal)} later. The save jar keeps the current ${fmt(state.principal)} for that goal. Spending those tokens now does not put them in both jars. New tokens can be added to the save jar; saving does not create new money.`, inputLabels: [`Tokens now: ${fmt(state.principal)}. Goal price: ${fmt(state.goal)}.`, `New tokens that can be saved each ${state.periodLabel}: ${fmt(state.deposit)}.`], workedLabels: [`Kept now: ${fmt(state.principal)}; amount still needed for the posted goal: ${fmt(Math.max(0, state.goal - state.principal))}.`] };
    const additions = state.account === "debt" ? "initial borrowing and any added borrowing" : "deposits";
    if (state.rateBps === 0 && state.account === "saving") {
      const explanation = `Start with ${fmt(state.principal)} already saved. Add ${fmt(state.deposit)} at the end of each ${state.periodLabel}. After ${state.periods} ${state.periodLabel}${state.periods === 1 ? "" : "s"}, the total is ${fmt(last.balance)}. The posted goal is ${fmt(state.goal)}: ${goalPeriod === undefined ? "not reached in the shown chart" : `first reached after ${goalPeriod} ${state.periodLabel}${goalPeriod === 1 ? "" : "s"}`}. The starting amount is already there at day or period zero; do not count it again as a new addition. No interest or fees are included in this story.`;
      return { options, supportedIds: [supported], explanation, inputLabels: [`Already saved: ${fmt(state.principal)}. Add each ${state.periodLabel}: ${fmt(state.deposit)}. Goal: ${fmt(state.goal)}.`], workedLabels: table.map((row) => `After ${row.period} ${state.periodLabel}${row.period === 1 ? "" : "s"}: ${fmt(row.balance)}`) };
    }
    const explanation = `After ${state.periods} ${state.periodLabel}${state.periods === 1 ? "" : "s"}, ${additions} total ${fmt(last.deposits)} and ${state.account === "debt" ? "modelled charges" : "modelled interest"} total ${fmt(last.interest)}, giving a balance of ${fmt(last.balance)}. Simple: ${fmt(simple.balance)}; compound: ${fmt(compound.balance)} under the same inputs. ${state.query === "periods-to-goal" ? `Goal ${fmt(state.goal)}: ${goalPeriod === undefined ? "not reached within this table" : `first reached at period ${goalPeriod}`}.` : ""} ${state.account === "debt" ? `Repaying the full ${fmt(state.principal)} before the first charge, with no new borrowing, would leave ${fmt(chronoSavingsTable({ ...state, principal: 0, deposit: 0 }).at(-1)!.interest)} modelled interest. This comparison assumes no other fees.` : ""} Interest is rounded to the smallest stated currency unit each period; additions arrive at the end of each period. These are stated model rates, not promised returns.`;
    return { options, supportedIds: [supported], explanation, inputLabels: [`Starting balance ${fmt(state.principal)}; end-of-period ${state.account === "debt" ? "additional borrowing" : "contribution"} ${fmt(state.deposit)}; ${state.rateBps / 100}% per ${state.periodLabel}; ${state.periods} periods; goal ${fmt(state.goal)}.`], workedLabels: table.map((row) => `Period ${row.period}: ${additions} ${fmt(row.deposits)}; ${state.account === "debt" ? "charges" : "interest"} ${fmt(row.interest)}; balance ${fmt(row.balance)}`) };
  }
  if (state.mode === "market") {
    const clearing = state.schedule.find((entry) => entry.supply === entry.demand);
    const later = state.changedSchedule.find((entry) => entry.supply === entry.demand);
    const controlled = state.schedule.find((entry) => entry.price === state.controlledPrice)!;
    const shortage = Math.max(0, controlled.demand - controlled.supply);
    const surplus = Math.max(0, controlled.supply - controlled.demand);
    const value = state.query === "shortage" ? shortage : surplus;
    const options = state.query === "clearing-price" ? [...state.schedule.map((entry) => ({ id: String(entry.price), label: fmt(entry.price) })), { id: "no-exact-price", label: "No exact clearing price appears in this schedule" }]
      : state.query === "price-change" ? [{ id: "higher", label: "The clearing price rises" }, { id: "lower", label: "The clearing price falls" }, { id: "same", label: "The clearing price is unchanged" }, { id: "not-shown", label: "Both clearing prices are not supplied" }]
      : [...new Set([value, 0, controlled.demand, controlled.supply])].map((amount) => ({ id: String(amount), label: `${amount} units` }));
    const supported = state.query === "clearing-price" ? String(clearing?.price ?? "no-exact-price") : state.query === "price-change" ? !clearing || !later ? "not-shown" : later.price > clearing.price ? "higher" : later.price < clearing.price ? "lower" : "same" : String(value);
    const explanation = `At ${fmt(state.controlledPrice)}, buyers demand ${controlled.demand} ${state.good} and sellers supply ${controlled.supply}: shortage ${shortage}, surplus ${surplus}. ${clearing ? `The original schedule clears at ${fmt(clearing.price)}, with ${clearing.supply} units.` : "No row of the original schedule clears exactly."} ${later ? `After the stated change, the schedule clears at ${fmt(later.price)}, with ${later.supply} units.` : "The later schedule has no exact clearing row."} A change in demand or supply is different from moving along one unchanged schedule.`;
    return { options, supportedIds: [supported], explanation, inputLabels: [state.change, ...state.schedule.map((entry) => `Original price ${fmt(entry.price)}: supply ${entry.supply}, demand ${entry.demand}`), ...state.changedSchedule.map((entry) => `Later price ${fmt(entry.price)}: supply ${entry.supply}, demand ${entry.demand}`)], workedLabels: [explanation] };
  }
  if (state.mode === "trade") {
    const [a, b] = state.producers;
    const costA = a.capacities[1] / a.capacities[0];
    const costB = b.capacities[1] / b.capacities[0];
    const selected = costA < costB ? a.id : costB < costA ? b.id : "neither";
    const rate = fraction(a.capacities[1] * b.capacities[0] + b.capacities[1] * a.capacities[0], 2 * a.capacities[0] * b.capacities[0]);
    const explanation = state.producers.map((producer) => `${producer.label}: one ${state.goods[0]} costs ${fraction(producer.capacities[1], producer.capacities[0])} ${state.goods[1]}; one ${state.goods[1]} costs ${fraction(producer.capacities[0], producer.capacities[1])} ${state.goods[0]}`).join(". ") + `. Compare foregone output, not just who makes more. ${costA === costB ? "Equal opportunity costs leave no strict gain interval in this simple model." : `A trade rate strictly between ${Math.min(costA, costB)} and ${Math.max(costA, costB)} ${state.goods[1]} per ${state.goods[0]} can benefit both under these assumptions.`}`;
    const options = state.query === "specialize" ? [...state.producers.map(({ id, label }) => ({ id, label })), { id: "neither", label: "Neither has a lower opportunity cost" }]
      : state.query === "opportunity-cost" ? [...new Set([fraction(a.capacities[1], a.capacities[0]), fraction(a.capacities[0], a.capacities[1]), String(a.capacities[0])])].map((label) => ({ id: label, label: `${label} ${state.goods[1]} per ${state.goods[0]}` }))
      : [{ id: "between", label: `${rate} ${state.goods[1]} per ${state.goods[0]}` }, { id: "endpoint", label: `${Math.min(costA, costB)} ${state.goods[1]} per ${state.goods[0]}` }, { id: "outside", label: `${Math.max(costA, costB) + 1} ${state.goods[1]} per ${state.goods[0]}` }, { id: "none", label: "No rate strictly benefits both in this model" }];
    return { options, supportedIds: [state.query === "specialize" ? selected : state.query === "opportunity-cost" ? fraction(a.capacities[1], a.capacities[0]) : costA === costB ? "none" : "between"], explanation, inputLabels: state.producers.map((producer) => `${producer.label}, in the same work period: either ${producer.capacities[0]} ${state.goods[0]} or ${producer.capacities[1]} ${state.goods[1]}, with resources fully assigned to one good.`), workedLabels: [explanation] };
  }
  if (state.mode === "loan") {
    const totals = state.offers.map((entry) => ({ ...entry, ...chronoLoanSchedule(entry.principal, entry.annualRateBps, entry.months) }));
    const minimum = Math.min(...totals.map((entry) => entry.totalPayments + entry.fee));
    const workedLabels = totals.map((entry) => `${entry.label}: scheduled monthly payment ${fmt(entry.scheduledPayment)}; interest ${fmt(entry.interestTotal)}; fees ${fmt(entry.fee)}; total repayment and fees ${fmt(entry.totalPayments + entry.fee)}`);
    return { options: state.offers.map(({ id, label }) => ({ id, label })), supportedIds: totals.filter((entry) => entry.totalPayments + entry.fee === minimum).map((entry) => entry.id), explanation: `${workedLabels.join("; ")}. A smaller monthly payment does not necessarily mean a smaller total cost. This fixed-rate model rounds monthly interest and adjusts the final payment; no new borrowing or missed payments is assumed.`, inputLabels: state.offers.map((entry) => `${entry.label}: principal ${fmt(entry.principal)}, annual rate ${entry.annualRateBps / 100}%, ${entry.months} monthly payments, upfront fee ${fmt(entry.fee)}`), workedLabels };
  }
  if (state.mode === "insurance") {
    const insurer = Math.min(Math.max(state.claim - state.deductible, 0), state.insurerLimit);
    const owner = state.claim - insurer;
    const options = [{ id: "shares", label: `Insurer ${fmt(insurer)}; policyholder ${fmt(owner)}` }, { id: "all-insurer", label: `Insurer ${fmt(state.claim)}; policyholder ${fmt(0)}` }, { id: "premium-as-deductible", label: `Insurer ${fmt(Math.max(0, state.claim - state.premium))}; policyholder ${fmt(Math.min(state.premium, state.claim))}` }];
    const explanation = `Claim ${fmt(state.claim)} − deductible ${fmt(state.deductible)}, with an insurer-payment cap of ${fmt(state.insurerLimit)}, gives insurer payment ${fmt(insurer)} and policyholder share ${fmt(owner)}. The premium ${fmt(state.premium)} pays for the policy; it is not the deductible and is not subtracted again from this claim.`;
    return { options, supportedIds: ["shares", ...(insurer === state.claim ? ["all-insurer"] : []), ...(Math.min(state.premium, state.claim) === owner ? ["premium-as-deductible"] : [])], explanation, inputLabels: [`Covered claim ${fmt(state.claim)}; deductible ${fmt(state.deductible)}; insurer-payment cap ${fmt(state.insurerLimit)}; premium ${fmt(state.premium)}.`], workedLabels: [explanation] };
  }
  if (state.mode === "pay") {
    const deductions = state.withholdings.reduce((sum, entry) => sum + entry.amount, 0);
    const net = state.gross - deductions;
    const explanation = `For ${state.periodLabel}, gross pay ${fmt(state.gross)} − total deductions ${fmt(deductions)} = net pay ${fmt(net)}. ${state.withholdings.map((entry) => `${entry.label}: ${fmt(entry.amount)}`).join("; ")}. These are supplied pay-record amounts, not a calculation of the worker's final annual tax liability.`;
    return { options: numericOptions(net, [state.gross, deductions, state.gross - state.withholdings[0]!.amount], state), supportedIds: [String(net)], explanation, inputLabels: [`Gross pay: ${fmt(state.gross)} for ${state.periodLabel}`, ...state.withholdings.map((entry) => `${entry.label}: ${fmt(entry.amount)}`)], workedLabels: [explanation] };
  }
  if (state.mode === "aid") {
    const costs = state.costs.reduce((sum, entry) => sum + entry.amount, 0);
    const grants = state.grants.reduce((sum, entry) => sum + entry.amount, 0);
    const loans = state.loans.reduce((sum, entry) => sum + entry.amount, 0);
    const netPrice = costs - grants;
    const explanation = `Total stated costs ${fmt(costs)} − grants and scholarships ${fmt(grants)} = net price ${fmt(netPrice)}. Offered loans total ${fmt(loans)}; using them could reduce today's funding gap to ${fmt(Math.max(0, netPrice - loans))}, but creates debt. A loan is not a discount or free grant.`;
    return { options: numericOptions(netPrice, [costs, netPrice - loans, grants], state), supportedIds: [String(netPrice)], explanation, inputLabels: [`Fictional award-letter year: ${state.year}`, ...state.costs.map((entry) => `${entry.label}: ${fmt(entry.amount)}`), ...state.grants.map((entry) => `${entry.label}, grant or scholarship: ${fmt(entry.amount)}`), ...state.loans.map((entry) => `${entry.label}, offered loan: ${fmt(entry.amount)}`)], workedLabels: [explanation] };
  }
  if (state.mode === "ledger") {
    let balance = state.opening;
    const rows = state.transactions.map((entry) => { balance += entry.amount; return { ...entry, computedBalance: balance }; });
    const wrong = rows.find((entry) => entry.recordedBalance !== entry.computedBalance);
    const explanation = `Opening balance ${fmt(state.opening)}. ${rows.map((entry) => `${entry.label}: change ${fmt(entry.amount)}, running balance ${fmt(entry.computedBalance)}`).join("; ")}. ${wrong ? `The first recording error is at ${wrong.label}: recorded ${fmt(wrong.recordedBalance)}, computed ${fmt(wrong.computedBalance)}.` : "Every recorded balance matches the computed running balance."} Income adds and spending subtracts; a balance is not the same as total receipts.`;
    return { options: [...state.transactions.map(({ id, label }) => ({ id, label })), { id: "none", label: "No recording error in these entries" }], supportedIds: [wrong?.id ?? "none"], explanation, inputLabels: [`Opening balance ${fmt(state.opening)}`, ...state.transactions.map((entry) => `${entry.label}: signed change ${fmt(entry.amount)}; recorded running balance ${fmt(entry.recordedBalance)}`)], workedLabels: rows.map((entry) => `${entry.label}: computed balance ${fmt(entry.computedBalance)}`) };
  }
  if (state.mode === "costs") {
    const rows = state.options.map((entry) => ({ ...entry, costs: entry.entries.filter((flow) => flow.flow === "cost").reduce((sum, flow) => sum + flow.unitAmount * flow.quantity, 0), benefits: entry.entries.filter((flow) => flow.flow === "benefit").reduce((sum, flow) => sum + flow.unitAmount * flow.quantity, 0) }));
    const best = Math.min(...rows.map((entry) => entry.costs - entry.benefits));
    const explanation = `Common horizon: ${state.horizon}. ${rows.map((entry) => `${entry.label}: costs ${fmt(entry.costs)} − priced benefits ${fmt(entry.benefits)} = net cost ${fmt(entry.costs - entry.benefits)}; not priced: ${entry.unpricedEffect}`).join(". ")}. The difference between the lowest and highest net costs is ${fmt(Math.max(...rows.map((entry) => entry.costs - entry.benefits)) - best)}. A money balance does not erase the unpriced effects.`;
    return { options: state.options.map(({ id, label }) => ({ id, label })), supportedIds: rows.filter((entry) => entry.costs - entry.benefits === best).map((entry) => entry.id), explanation, inputLabels: [state.horizon, ...state.options.flatMap((entry) => [entry.label, ...entry.entries.map((flow) => `${flow.label}, ${flow.flow === "cost" ? "cost" : "priced benefit"}: ${fmt(flow.unitAmount)} × ${flow.quantity}`), `Unpriced: ${entry.unpricedEffect}`])], workedLabels: [explanation] };
  }
  if (state.mode === "retirement") {
    const projection = (start: number, rate: number) => chronoSavingsTable({ mode: "savings", query: "balance", title: state.title, context: state.context, unit: state.unit, view: "worked", principal: 0, deposit: state.contribution, rateBps: rate, periods: state.endAge - start, periodLabel: "year", interest: "compound", goal: 0, account: "saving" }).at(-1)!;
    const early = projection(state.startAge, state.rateBps);
    const late = projection(state.laterStartAge, state.rateBps);
    const alternative = projection(state.startAge, state.alternateRateBps);
    const explanation = `At the same end age ${state.endAge}, starting at ${state.startAge} gives deposits ${fmt(early.deposits)}, modelled growth ${fmt(early.interest)}, balance ${fmt(early.balance)}. Starting at ${state.laterStartAge} gives deposits ${fmt(late.deposits)}, growth ${fmt(late.interest)}, balance ${fmt(late.balance)}. At the alternative annual rate ${state.alternateRateBps / 100}%, the earlier start projects ${fmt(alternative.balance)}, not a guaranteed result. Earlier starting changes both deposit count and compounding time; do not attribute the whole difference to interest alone.`;
    const options = [{ id: "early", label: `Start at ${state.startAge}` }, { id: "late", label: `Start at ${state.laterStartAge}` }, { id: "equal", label: "Both projected balances are equal" }];
    return { options, supportedIds: [early.balance > late.balance ? "early" : late.balance > early.balance ? "late" : "equal"], explanation, inputLabels: [`Annual end-of-year contribution ${fmt(state.contribution)}; annual model rate ${state.rateBps / 100}%; alternative ${state.alternateRateBps / 100}%; starts ${state.startAge} and ${state.laterStartAge}; common end age ${state.endAge}. No fees, taxes or withdrawals are included.`], workedLabels: [explanation] };
  }
  if (state.mode === "compensation") {
    const rows = state.offers.map((entry) => {
      const employeeContribution = Math.round(entry.salary * state.contributionBps / 10000);
      const eligibleMatch = Math.round(entry.salary * Math.min(state.contributionBps, entry.matchCapBps) / 10000 * entry.matchRateBps / 10000);
      const vestedMatch = Math.round(eligibleMatch * entry.vestedBps / 10000);
      return { ...entry, employeeContribution, eligibleMatch, vestedMatch, cashAfterPremium: entry.salary - entry.annualHealthPremium };
    });
    const maximum = Math.max(...rows.map((entry) => entry.cashAfterPremium + entry.eligibleMatch));
    const workedLabels = rows.map((entry) => `${entry.label}: cash after employee health premiums ${fmt(entry.cashAfterPremium)}; employee retirement contribution ${fmt(entry.employeeContribution)}; eligible employer match ${fmt(entry.eligibleMatch)}, of which ${fmt(entry.vestedMatch)} is vested under the stated assumption; comparison total ${fmt(entry.cashAfterPremium + entry.eligibleMatch)}. Not captured by that total: ${entry.unpricedFeature}`);
    return { options: rows.map(({ id, label }) => ({ id, label })), supportedIds: rows.filter((entry) => entry.cashAfterPremium + entry.eligibleMatch === maximum).map((entry) => entry.id), explanation: `${workedLabels.join(" ")} The comparison total is not take-home cash: employee retirement contributions and taxes are separate, and an unvested match may not be retained.`, inputLabels: [`Common employee contribution rate: ${state.contributionBps / 100}%`, ...state.offers.map((entry) => `${entry.label}: annual salary ${fmt(entry.salary)}, annual employee health premium ${fmt(entry.annualHealthPremium)}, match ${entry.matchRateBps / 100}% of contributions up to ${entry.matchCapBps / 100}% of salary, stated vested fraction ${entry.vestedBps / 100}%. ${entry.unpricedFeature}`)], workedLabels };
  }
  if (state.mode === "investment") {
    const sorted = [...state.assets].sort((a, b) => state.query === "rank-risk" ? a.largestDrawdownBps - b.largestDrawdownBps : b.returnBps - a.returnBps);
    const orders = [sorted, [...sorted].reverse(), [sorted[1]!, sorted[0]!, sorted[2]!, sorted[3]!]];
    const options = orders.map((order, index) => ({ id: `order-${index}`, label: order.map((entry) => entry.label).join(" → ") }));
    const supportedIds = orders.flatMap((order, index) => order.every((entry, at) => !at || (state.query === "rank-risk" ? order[at - 1]!.largestDrawdownBps <= entry.largestDrawdownBps : order[at - 1]!.returnBps >= entry.returnBps)) ? [`order-${index}`] : []);
    const explanation = `For the common ${state.period}, lowest-to-highest largest drawdown is ${[...state.assets].sort((a, b) => a.largestDrawdownBps - b.largestDrawdownBps).map((entry) => `${entry.label} (${entry.largestDrawdownBps / 100}%)`).join(" → ")}; highest-to-lowest annualised model return is ${[...state.assets].sort((a, b) => b.returnBps - a.returnBps).map((entry) => `${entry.label} (${entry.returnBps / 100}%)`).join(" → ")}. Risk measured by drawdown and realised model return are different measures. A later window could reverse an order; this is not investment advice or a promised return.`;
    return { options, supportedIds, explanation, inputLabels: [state.period, ...state.assets.map((entry) => `${entry.label}: annualised model return ${entry.returnBps / 100}%; largest model drawdown ${entry.largestDrawdownBps / 100}%`)], workedLabels: [explanation] };
  }
  if (state.mode === "housing") {
    const principal = state.price - state.downPayment;
    const loan = chronoLoanSchedule(principal, state.annualRateBps, state.mortgageMonths);
    const period = loan.rows.slice(0, state.months);
    const mortgagePayments = period.reduce((sum, row) => sum + row.payment, 0);
    const interest = period.reduce((sum, row) => sum + row.interest, 0);
    const remaining = period.at(-1)?.balance ?? principal;
    const ownershipOutflow = state.downPayment + state.purchaseFees + mortgagePayments + state.months * state.monthlyUpkeepTaxInsurance;
    const saleEquity = state.saleValue - state.sellingFees - remaining;
    const ownershipNet = ownershipOutflow - saleEquity;
    const rentalOutflow = state.months * state.monthlyRent + state.rentalFees + state.refundableRentalDeposit;
    const rentalNet = rentalOutflow - state.refundableRentalDeposit;
    const alternativeNet = ownershipOutflow - (state.alternateSaleValue - state.sellingFees - remaining);
    const explanation = `Over ${state.months} months: rent-related outflow ${fmt(rentalOutflow)}, including a fully refundable deposit ${fmt(state.refundableRentalDeposit)}, gives net rental cost ${fmt(rentalNet)}. Ownership outflow ${fmt(ownershipOutflow)} includes down payment, fees, mortgage payments ${fmt(mortgagePayments)} and upkeep/tax/insurance ${fmt(state.months * state.monthlyUpkeepTaxInsurance)}. Mortgage interest is ${fmt(interest)}; principal repaid ${fmt(principal - remaining)} is not the same as an expense. Sale equity after selling fees and remaining mortgage is ${fmt(saleEquity)}, giving net ownership cost ${fmt(ownershipNet)}. With the alternative sale value, net ownership cost becomes ${fmt(alternativeNet)}. Timing, returns on other investments and personal housing needs are not priced here.`;
    return { options: [{ id: "rent", label: "Rent has the lower modelled net cost" }, { id: "own", label: "Ownership has the lower modelled net cost" }, { id: "same", label: "The modelled net costs are equal" }], supportedIds: [rentalNet < ownershipNet ? "rent" : ownershipNet < rentalNet ? "own" : "same"], explanation, inputLabels: [`Horizon ${state.months} months; monthly rent ${fmt(state.monthlyRent)}; rental fees ${fmt(state.rentalFees)}; refundable rental deposit ${fmt(state.refundableRentalDeposit)}.`, `Purchase price ${fmt(state.price)}, down payment ${fmt(state.downPayment)}, purchase fees ${fmt(state.purchaseFees)}, mortgage annual rate ${state.annualRateBps / 100}% over ${state.mortgageMonths} months.`, `Monthly upkeep, tax and insurance ${fmt(state.monthlyUpkeepTaxInsurance)}; sale value ${fmt(state.saleValue)}, alternative sale value ${fmt(state.alternateSaleValue)}, selling fees ${fmt(state.sellingFees)}. Constant nominal prices, no refinancing, no investment-return assumption.`], workedLabels: [explanation] };
  }
  if (state.mode === "payments") {
    if (state.query === "account-fit") {
      const fits = state.accounts.filter((entry) => (!state.requiresDailyPayments || entry.directPayments) && (!state.requiresInterest || entry.interestBps > 0) && entry.monthlyFee <= state.bankBalance);
      const explanation = `Under this fictional bank's stated terms, ${fits.map((entry) => entry.label).join(", ") || "no account"} fits the requested ${state.requiresDailyPayments ? "direct daily payments" : "no daily-payment requirement"} and ${state.requiresInterest ? "interest feature" : "no interest requirement"}. ${state.accounts.map((entry) => `${entry.label}: monthly fee ${fmt(entry.monthlyFee)}; ${entry.withdrawalLimit === null ? "no withdrawal-count limit stated" : `this bank's stated limit is ${entry.withdrawalLimit} withdrawals per month`}`).join("; ")}. These are supplied product terms, not a universal legal withdrawal rule.`;
      return { options: [...state.accounts.map(({ id, label }) => ({ id, label })), { id: "none", label: "None meets these stated requirements" }], supportedIds: fits.length ? fits.map((entry) => entry.id) : ["none"], explanation, inputLabels: [`Available account balance ${fmt(state.bankBalance)}. Requires direct daily payments: ${state.requiresDailyPayments ? "yes" : "no"}; requires interest: ${state.requiresInterest ? "yes" : "no"}.`, ...state.accounts.map((entry) => `${entry.label}: direct payments ${entry.directPayments ? "available" : "not available"}; annual rate ${entry.interestBps / 100}%; monthly fee ${fmt(entry.monthlyFee)}; withdrawal limit ${entry.withdrawalLimit ?? "none stated"}.`)], workedLabels: [explanation] };
    }
    const debitFits = state.bankBalance >= state.price;
    const choices = state.query === "payment-source" ? [{ id: "bank", label: "The stated bank account supplies the debit-card payment" }, { id: "extra", label: "The card creates extra money" }, { id: "cash", label: "The debit card takes money from the cash jar" }, { id: "insufficient", label: "The stated account cannot cover this debit-card payment" }]
      : [{ id: "debit", label: "Pay by debit from the available account balance" }, { id: "cash", label: "Pay with the available cash" }, { id: "credit", label: "Borrow using the stated credit facility" }, { id: "none", label: "None meets the stated amount and no-borrowing/card requirements" }];
    const eligible = [...(debitFits ? ["debit"] : []), ...(!state.requireCard && state.cash >= state.price ? ["cash"] : []), ...(!state.requireNoBorrowing && state.creditLimit >= state.price ? ["credit"] : [])];
    const explanation = `The purchase costs ${fmt(state.price)}. Cash ${fmt(state.cash)}, bank balance ${fmt(state.bankBalance)} and credit limit ${fmt(state.creditLimit)} are different things. ${debitFits ? `A debit payment leaves ${fmt(state.bankBalance - state.price)} in this account.` : "This account does not cover the debit payment under the no-overdraft assumption."} A credit payment borrows against a limit and creates a later repayment duty; a card is not extra income. ${state.requireNoBorrowing ? "The case requires avoiding new borrowing." : "The case allows borrowing under its supplied assumptions, but does not promise it is cost-free or the best personal choice."} ${state.requireCard ? "This purchase requires a card, so cash does not fit." : "This case accepts cash as well as cards."}`;
    return { options: choices, supportedIds: state.query === "payment-source" ? [debitFits ? "bank" : "insufficient"] : eligible.length ? eligible : ["none"], explanation, inputLabels: [`Price ${fmt(state.price)}; cash ${fmt(state.cash)}; bank balance ${fmt(state.bankBalance)}; credit limit ${fmt(state.creditLimit)}.`, `Avoid new borrowing: ${state.requireNoBorrowing ? "yes" : "no"}. Card required: ${state.requireCard ? "yes" : "no"}. Debit overdrafts are not allowed in this model.`], workedLabels: [explanation] };
  }
  if (state.mode === "credit") {
    const supported = state.actions.filter((entry) => entry.onTime && entry.newUtilizationBps <= entry.oldUtilizationBps && entry.hardApplications === 0);
    const labels = state.actions.map((entry) => `${entry.label}: due dates ${entry.onTime ? "met" : "missed"}; utilisation ${entry.oldUtilizationBps / 100}% → ${entry.newUtilizationBps / 100}%; new hard applications ${entry.hardApplications}`);
    const explanation = `${labels.join("; ")}. Under the supplied general guidance, on-time payments, lower utilisation and avoiding unnecessary new applications align with a lower-risk pattern. Actual credit models and timing vary; none of these statements predicts a numerical score or guarantees a change. Lenders use other information too, and a score is not a person's worth.`;
    return { options: state.actions.map(({ id, label }) => ({ id, label })), supportedIds: supported.map((entry) => entry.id), explanation, inputLabels: labels, workedLabels: [explanation] };
  }
  if (state.mode === "income-source") {
    const source = state.paidForTask ? "work" : state.regularAllowance ? "allowance" : "gift";
    const labels = { work: "Payment for work", allowance: "A regular allowance", gift: "A gift" };
    const explanation = `${state.story} This story's ${fmt(state.amount)} came from ${labels[source].toLowerCase()}. Other people may get money in different ways; no one needs to tell us their own family's income.`;
    return { options: Object.entries(labels).map(([id, label]) => ({ id, label })), supportedIds: [source], explanation, inputLabels: [state.story], workedLabels: [explanation] };
  }
  const taxable = Math.max(0, state.wages - state.standardDeduction);
  let previous = 0;
  let liability = 0;
  const parts = state.brackets.map((bracket) => {
    const portion = Math.max(0, Math.min(taxable, bracket.upTo ?? taxable) - previous);
    const tax = Math.round(portion * bracket.rateBps / 10000);
    previous = bracket.upTo ?? taxable;
    liability += tax;
    return `${fmt(portion)} × ${bracket.rateBps / 100}% = ${fmt(tax)}`;
  });
  if (state.roundLiabilityToDollar) liability = Math.round(liability / 100) * 100;
  const other = state.otherDeductions.reduce((sum, entry) => sum + entry.amount, 0);
  const net = state.wages - state.withholding - other;
  const reconciliation = state.withholding - liability;
  const value = state.query === "net-pay" ? net : state.query === "refund-or-owed" ? reconciliation : liability;
  const explanation = `Taxable income is wages less the stated deduction, floored at zero: ${fmt(state.wages)} − ${fmt(state.standardDeduction)} gives ${fmt(taxable)} taxable. Marginal portions: ${parts.join("; ")}. Liability ${fmt(liability)} is separate from withholding ${fmt(state.withholding)}. ${reconciliation >= 0 ? `Modelled overpayment ${fmt(reconciliation)}` : `Modelled amount owed ${fmt(-reconciliation)}`}. Pay after withholding and the other stated deductions is ${fmt(net)}. ${state.source}`;
  const formLines = state.form1040Year ? [`Authored selected-line annotations for 2024 Form 1040, not a reproduction of the original form. Wages-only, no adjustments, credits or additional taxes; the entire overpayment is assumed refunded.`, `Line 1a, wage record: ${fmt(state.wages)}`, `Line 11, adjusted gross income under these assumptions: ${fmt(state.wages)}`, `Line 12, stated standard deduction: ${fmt(state.standardDeduction)}`, `Line 15, taxable income: ${fmt(taxable)}`, `Line 16, rounded worksheet tax: ${fmt(liability)}`, `Line 25a, wage withholding: ${fmt(state.withholding)}`, `Line 34, overpayment: ${fmt(Math.max(0, reconciliation))}`, `Line 35a, assumed refund: ${fmt(Math.max(0, reconciliation))}`, `Line 37, amount owed: ${fmt(Math.max(0, -reconciliation))}`] : [];
  return { options: numericOptions(value, [state.wages, state.withholding, taxable, -reconciliation], state), supportedIds: [String(value)], explanation, inputLabels: [`Dated practice assumptions: ${state.year}. Wages ${fmt(state.wages)}; deduction ${fmt(state.standardDeduction)}; withholding ${fmt(state.withholding)}.`, ...state.otherDeductions.map((entry) => `${entry.label}: ${fmt(entry.amount)}`), ...state.brackets.map((entry) => `Marginal rate ${entry.rateBps / 100}% up to ${entry.upTo === null ? "no upper limit" : fmt(entry.upTo)}`), state.source], workedLabels: [explanation, ...formLines] };
}
export function chronoEconomicFacts(state: ChronoEconomicState) {
  const result = chronoEconomicResult(state);
  return { title: state.title, context: state.context, inputLabels: result.inputLabels, ...(state.view === "worked" ? { workedLabels: result.workedLabels } : {}) };
}
export function chronoEconomicChoices(state: ChronoEconomicState) {
  const options = chronoEconomicResult(state).options;
  const offset = [...state.title].reduce((sum, char) => sum + char.charCodeAt(0), 0) % options.length;
  return [...options.slice(offset), ...options.slice(0, offset)];
}
export function chronoEconomicFeedback(state: ChronoEconomicState, choice: string) {
  const result = chronoEconomicResult(state);
  return { accepted: result.options.some((entry) => entry.id === choice) && result.supportedIds.includes(choice), explanation: result.options.some((entry) => entry.id === choice) ? result.explanation : "Choose one of the economic-model options provided." };
}
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoEconomicStateSchema }).strict();
const task = z.object({ presentation: chronoTaskPresentationSchema.optional(), id: z.string().min(1), action: text, prompt: text, state: chronoEconomicStateSchema, hints: z.tuple([text, text]) }).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "inputs" || entry.action !== entry.state.query) ctx.addIssue({ code: "custom", message: "Economic tasks must hide results and match their query" });
});
export const chronoEconomicModelSchema = z.object({
  kind: z.literal("chrono-economic-choice"), construct: text, beats: z.array(beat).min(2).max(6), guided: task, fresh: task,
  misconception: z.object({ name: z.literal("misreading-model"), claim: text, explanation: text, reteach: z.array(beat).min(1).max(3) }).strict(),
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "An economic model needs a key explanation" });
  const content = (state: ChronoEconomicState) => JSON.stringify({ ...state, display: undefined, title: "", context: "", view: "inputs" });
  if (model.beats.some((entry) => content(entry.state) === content(model.fresh.state))) ctx.addIssue({ code: "custom", message: "Fresh economic content must differ, not only the title" });
});
export type ChronoEconomicModel = z.infer<typeof chronoEconomicModelSchema>;
export interface ChronoEconomicExample { construct: string; point: string; demo: ChronoEconomicState; guided: ChronoEconomicState; fresh: ChronoEconomicState }
function economicPrompt(state: ChronoEconomicState): string {
  if (state.mode === "savings" && state.query === "periods-to-goal") return `For “${state.title}”: how many ${state.periodLabel}s until the posted goal is first reached? Start with what is already saved, then count the new additions in the chart.`;
  if (state.mode === "trade" && state.query === "opportunity-cost") return `For “${state.title}”: how many units of ${state.goods[1]} does ${state.producers[0].label} give up to make one unit of ${state.goods[0]}?`;
  const questions: Record<ChronoEconomicState["query"], string> = {
    affordable: "Which listed choice fits the available amount?", "opportunity-cost": "Given the stated choice and preference order, which next-best affordable alternative was given up?",
    "needs-first": "Which listed need should come before a want while fitting the available amount?", cheaper: "Which comparable item has the lower package price?", "unit-price": "Which package has the lower price for one equal unit?",
    remaining: "How much income is still unassigned after every listed allocation, including saving?", "balanced-plan": "Which revised plan fits income and preserves every listed essential cost?", "saving-total": "How much has this plan assigned to saving?",
    balance: "What is the ending balance under the stated contribution and interest assumptions?", interest: "How much of the ending balance is modelled interest or charges, rather than money put in?", "periods-to-goal": "At which period is the goal first reached, counting the stated end-of-period contributions?", "compare-interest": "Which model has the larger ending balance under the same starting amount, rate and contribution schedule?",
    "clearing-price": "Which supplied price makes quantity supplied equal quantity demanded?", shortage: "At the stated controlled price, how many buyers' desired units exceed the units supplied?", surplus: "At the stated controlled price, how many supplied units exceed the units demanded?", "price-change": "How does the clearing price change between the original and later schedules?",
    specialize: "Which producer has the lower opportunity cost for the first named good?", "mutual-gain-rate": "Which proposed exchange rate lies strictly between the two opportunity costs, so both can gain under the model?",
    "total-repayment": "Which same-principal loan offer has the lowest total repayment including the stated upfront fee?", "claim-shares": "How is the covered claim split between the insurer and policyholder under these stated terms?",
    "tax-liability": "What is the tax liability after applying each marginal bracket only to its own portion?", "net-pay": "What pay remains after the supplied withholding and every other listed pay deduction?", "refund-or-owed": "What is withholding minus liability? A positive result is a modelled overpayment; a negative result is still owed.",
    "save-or-spend": "Which jar helps the child keep tokens for the bigger goal later?", "remaining-cost": "What is the net price after grants and scholarships, without treating loans as discounts?", "recording-error": "At which entry is the recorded running balance first different from the balance computed from the transactions?", "net-cost": "Which option has the lowest net priced cost over the same stated horizon? Keep unpriced effects separate.",
    "start-early": "Which start produces the larger balance at the same end age under the common contribution and rate assumptions?", "offer-value": "Which offer has the larger comparison total of cash after health premiums plus the eligible employer match? Keep vesting and non-cash features separate.", "rank-risk": "Which order goes from lowest to highest largest drawdown in the common model window?", "rank-return": "Which order goes from highest to lowest annualised model return in the common window?", "housing-cost": "Which housing option has the lower net modelled cost over the common horizon, including sale equity and the refundable rental deposit?",
    "payment-source": "Where does this story's debit-card payment get its money?", "payment-method": "Which payment method meets the supplied amount, borrowing and card requirements? More than one may fit.", "account-fit": "Which fictional account meets the stated payment and interest requirements at an affordable stated fee?", "credit-actions": "Which action aligns with the supplied lower-risk guidance, without claiming a guaranteed numerical score?", "money-source": "How did the child in this story get the tokens?",
  };
  return `For “${state.title}”: ${questions[state.query]}`;
}
export function generateChronoEconomicModel(example: ChronoEconomicExample): ChronoEconomicModel {
  const demo = chronoEconomicStateSchema.parse(example.demo);
  const result = chronoEconomicResult(demo);
  const misconception = demo.mode === "choice" ? demo.query === "opportunity-cost" ? "Opportunity cost means adding up every option we did not choose, rather than the next-best feasible alternative." : demo.query === "unit-price" ? "The package with the smaller total price must also have the lower price per equal unit." : demo.query === "cheaper" ? "The larger price tag means the item is cheaper." : "An item being available means it must fit this story's budget and needs."
    : demo.mode === "budget" ? "The money assigned to saving does not count as an allocation, so it can be spent again."
    : demo.mode === "savings" ? demo.query === "save-or-spend" ? "Putting tokens in the spend jar today also keeps those same tokens in the save jar for later." : demo.rateBps === 0 && demo.account === "saving" ? "The starting savings can be counted again as a new addition, so the goal comes sooner." : "The modelled ending balance is guaranteed for any real account, regardless of its actual rate or fees."
    : demo.mode === "market" ? "Posting a controlled price automatically makes the quantities buyers and sellers want equal."
    : demo.mode === "trade" ? "Whoever can produce more has the lower opportunity cost for every good."
    : demo.mode === "loan" ? "The smallest monthly payment must mean the smallest total repayment."
    : demo.mode === "insurance" ? "The premium can be used in place of the deductible when splitting this claim."
    : demo.mode === "pay" ? "The whole gross pay is available to spend even after the listed deductions are taken out."
    : demo.mode === "aid" ? "An offered loan reduces the net price in exactly the same way as a grant, with no later repayment."
    : demo.mode === "ledger" ? "A written running balance must already be accurate, so the transactions never need checking."
    : demo.mode === "costs" ? "The lowest priced net cost proves this option is best for everyone, even when some consequences have not been priced."
    : demo.mode === "retirement" ? "The entire difference between these end balances comes from growth; the number of deposits is the same."
    : demo.mode === "compensation" ? "The entire comparison total is take-home cash, including an unvested employer match."
    : demo.mode === "investment" ? "The largest drawdown and the largest annualised return are the same measure, so only one ranking is needed."
    : demo.mode === "housing" ? "Every mortgage dollar is an expense, and there is no need to account for principal or sale equity."
    : demo.mode === "payments" ? demo.query === "account-fit" ? "Every bank account has the same fees, payment features and withdrawal rules." : "A card's credit limit is extra income that never needs repaying."
    : demo.mode === "credit" ? "These general action rules guarantee a fixed numerical change in every credit model."
    : demo.mode === "income-source" ? "This one made-up story proves every family gets money in exactly the same way."
    : "The amount withheld must already equal the final tax liability, so no reconciliation is needed.";
  const taskFor = (id: string, state: ChronoEconomicState) => ({ id, action: state.query, prompt: economicPrompt(state), state: { ...state, view: "inputs" },
    hints: [state.mode === "income-source" ? "Read what the child did or what someone gave them in this story." : state.unit === "tokens" ? "Check the token amounts and what the child wants to do." : "Keep the stated units, period and constraints the same when comparing.", state.mode === "income-source" ? "Was this payment for a job, a regular allowance, or a gift?" : state.mode === "savings" && state.query === "save-or-spend" ? "The save jar keeps tokens together for a goal later." : state.mode === "savings" || state.mode === "retirement" ? "Separate money put in from interest; follow when each contribution arrives." : state.mode === "trade" ? "Compare what is given up for one unit, not just total output." : state.mode === "market" ? "Compare supply and demand at the same price, or match equal quantities to find the clearing row." : state.mode === "tax" ? "Withholding, taxable income and liability are different amounts. Apply the supplied assumptions only." : state.mode === "insurance" ? "Apply the deductible first, then the stated insurer-payment cap; the premium is separate." : state.mode === "aid" ? "Add costs, subtract grants and scholarships, and keep loans in a separate debt column." : state.mode === "investment" ? "Use the same window and distinguish the drawdown percentage from the return percentage." : state.mode === "compensation" ? "Apply the employee contribution rate, the match cap and the match rate separately; eligible is not the same as vested." : "Account for every stated cost or allocation; a single attractive number may leave others out."] as [string, string],
  });
  return chronoEconomicModelSchema.parse({ kind: "chrono-economic-choice", construct: example.construct,
    beats: [{ id: "inputs", caption: demo.context, state: { ...demo, view: "inputs" } }, { id: "work", caption: result.explanation, why: example.point, state: { ...demo, view: "worked" } }],
    guided: taskFor("guided", example.guided), fresh: taskFor("fresh", example.fresh),
    misconception: { name: "misreading-model", claim: `Someone says: “${misconception}” Is that right?`, explanation: result.explanation, reteach: [{ id: "separate-amounts", caption: result.explanation, why: example.point, state: { ...demo, view: "worked" } }] },
  });
}
