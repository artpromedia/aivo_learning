import type { ChronoEconomicExample, ChronoEconomicState } from "./chrono-economic-choice.js";

type State<M extends ChronoEconomicState["mode"]> = Extract<ChronoEconomicState, { mode: M }>;
const caseNames = ["Mina's worked case", "Jo's new case", "Tari's fresh case"] as const;
export function chronoEconomicExample(construct: string, point: string, states: readonly [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]): ChronoEconomicExample {
  return { construct, point, demo: states[0], guided: states[1], fresh: states[2] };
}
export function economicBase(construct: string, phase: number, unit: ChronoEconomicState["unit"] = "USD") {
  return { title: `${construct}: ${caseNames[phase]}`, context: unit === "tokens" ? "A made-up class-store story using practice tokens. No real money or family information is needed." : "Made-up practice numbers for fictional people. USD notation is used for arithmetic; no personal financial information is needed. This learning model is not financial or investment advice.", unit, view: "inputs" as const };
}
export function choiceExample(construct: string, point: string, query: State<"choice">["query"], unit: ChronoEconomicState["unit"], budget: number, entries: readonly (readonly [label: string, cost: number, quantity: number, need: boolean])[]): ChronoEconomicExample {
  const states = [0, 1, 2].map((phase): State<"choice"> => ({ ...economicBase(construct, phase, unit), mode: "choice", query, budget: budget + phase * (unit === "tokens" ? 1 : 100), chosenId: "item-0", items: entries.map(([label, cost, quantity, need], index) => ({ id: `item-${index}`, label, cost: cost + phase * (unit === "tokens" ? 1 : 50), quantity, need, rank: index })) }));
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
export function savingsExample(construct: string, point: string, query: State<"savings">["query"], principal: number, deposit: number, rateBps: number, periods: number, goal: number, periodLabel: string, interest: State<"savings">["interest"] = "compound", unit: ChronoEconomicState["unit"] = "USD", account: State<"savings">["account"] = "saving"): ChronoEconomicExample {
  const step = unit === "tokens" ? 1 : 1000;
  const states = [0, 1, 2].map((phase): State<"savings"> => ({ ...economicBase(construct, phase, unit), mode: "savings", query, principal: principal + phase * step, deposit: deposit ? deposit + phase * (unit === "tokens" ? 0 : 100) : 0, rateBps, periods, periodLabel, interest, goal: goal + phase * step * 2, account }));
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
export function budgetExample(construct: string, point: string, income: number, entries: readonly (readonly [string, number, State<"budget">["allocations"][number]["category"]])[], incomeChange: number, savingBps = 0, emergencyMonths = 0, debts: State<"budget">["debtAccounts"] = []): ChronoEconomicExample {
  const states = [0, 1, 2].map((phase): State<"budget"> => {
    const available = income + phase * incomeChange;
    const allocations = entries.map(([label, amount, category]) => ({ label, amount: category === "saving" && savingBps ? Math.round(available * savingBps / 10000) : amount, category }));
    const nonWants = allocations.filter((entry) => entry.category !== "want");
    const amountForWants = Math.max(0, available - nonWants.reduce((sum, entry) => sum + entry.amount, 0));
    const revised = [...nonWants, { label: "Optional spending", amount: amountForWants, category: "want" as const }];
    return { ...economicBase(construct, phase), mode: "budget", query: "balanced-plan", income: available, allocations,
      proposals: [{ id: "revised", label: "Plan A: the listed revised allocations", allocations: revised }, { id: "extra", label: "Plan B: the listed allocations with another optional purchase", allocations: [...revised, { label: "Extra optional purchase", amount: 500 + phase * 100, category: "want" }] }], emergencyMonths, requiredSavingBps: savingBps, debtAccounts: debts };
  });
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
export function marketExample(construct: string, point: string, query: State<"market">["query"], good: string): ChronoEconomicExample {
  const states = [0, 1, 2].map((phase): State<"market"> => ({ ...economicBase(construct, phase), mode: "market", query, good,
    schedule: [{ price: 100 + phase * 50, supply: 4 + phase, demand: 12 + phase }, { price: 200 + phase * 50, supply: 8 + phase, demand: 8 + phase }, { price: 300 + phase * 50, supply: 12 + phase, demand: 4 + phase }],
    changedSchedule: [{ price: 100 + phase * 50, supply: 0, demand: 12 + phase }, { price: 200 + phase * 50, supply: phase, demand: 8 + phase }, { price: 300 + phase * 50, supply: 4 + phase, demand: 4 + phase }],
    controlledPrice: query === "surplus" ? 300 + phase * 50 : 100 + phase * 50,
    change: "Supplied fictional schedules: a disruption reduces supply by eight units at each listed price, with a floor of zero; the demand schedule stays unchanged. Use these model assumptions rather than assuming every real price rise has this cause.",
  }));
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
export function tradeExample(construct: string, point: string, query: State<"trade">["query"]): ChronoEconomicExample {
  const states = [0, 1, 2].map((phase): State<"trade"> => ({ ...economicBase(construct, phase), mode: "trade", query, goods: phase === 0 ? ["cloth units", "grain units"] : phase === 1 ? ["tool units", "pottery units"] : ["basket units", "fruit units"], producers: [{ id: "alder", label: "Fictional Alder workshop", capacities: [12 + phase * 2, 18 + phase * 2] }, { id: "birch", label: "Fictional Birch workshop", capacities: [4 + phase, 8 + phase * 2] }] }));
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
export function loanExample(construct: string, point: string): ChronoEconomicExample {
  const states = [0, 1, 2].map((phase): State<"loan"> => ({ ...economicBase(construct, phase), mode: "loan", query: "total-repayment", offers: [{ id: "shorter", label: "Shorter fixed-rate offer", principal: 500000 + phase * 100000, annualRateBps: 600, months: 24, fee: 5000 }, { id: "longer", label: "Longer fixed-rate offer", principal: 500000 + phase * 100000, annualRateBps: 500, months: 36, fee: 0 }] }));
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
export function taxExample(construct: string, point: string, query: State<"tax">["query"], federal2024 = false): ChronoEconomicExample {
  const states = [0, 1, 2].map((phase): State<"tax"> => ({ ...economicBase(construct, phase), mode: "tax", query, wages: federal2024 ? 12000000 + phase * 500000 : 3000000 + phase * 250000, standardDeduction: federal2024 ? 1460000 : 200000, withholding: federal2024 ? 2000000 + phase * 50000 : 400000, otherDeductions: [],
    brackets: federal2024 ? [{ upTo: 1160000, rateBps: 1000 }, { upTo: 4715000, rateBps: 1200 }, { upTo: 10052500, rateBps: 2200 }, { upTo: 19195000, rateBps: 2400 }, { upTo: 24372500, rateBps: 3200 }, { upTo: 60935000, rateBps: 3500 }, { upTo: null, rateBps: 3700 }] : [{ upTo: 1000000, rateBps: 1000 }, { upTo: null, rateBps: 1500 }],
    source: federal2024 ? "Selected 2024 US single-filer training assumptions: wages only; no adjustments, credits or additional taxes; standard deduction $14,600; taxable income over $100,000 uses the tax-computation worksheet. Source: IRS 2024 Form 1040 Instructions and Revenue Procedure 2023-34. This authored worksheet is not the original form or a filing service." : "Fictional 2026 W-2-style training record with an explicitly simplified marginal table, not actual federal or state tax rules. Withholding is a supplied amount, not automatically the liability.", year: federal2024 ? 2024 : 2026, roundLiabilityToDollar: federal2024, ...(federal2024 ? { form1040Year: 2024 as const } : {}),
  }));
  return chronoEconomicExample(construct, point, states as [ChronoEconomicState, ChronoEconomicState, ChronoEconomicState]);
}
