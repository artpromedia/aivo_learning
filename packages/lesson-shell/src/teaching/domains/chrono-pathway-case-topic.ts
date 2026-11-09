import { fact, literal, operation } from "./chrono-case-examples.js";
import type { CaseExpression, ChronoCaseExample, ChronoCaseRecord } from "./chrono-case-reasoning.js";

const n = (index: number) => fact(`n${index}`);
const add = (a: CaseExpression, b: CaseExpression) => operation("add", a, b);
const sub = (a: CaseExpression, b: CaseExpression) => operation("sub", a, b);
const mul = (a: CaseExpression, b: CaseExpression) => operation("mul", a, b);
const positive = (value: CaseExpression) => operation("max", literal(0), value);
const afterTraining = sub(n(0), n(1));
const direct = [n(9), n(10), mul(n(1), n(6))];
const gross = [mul(mul(n(0), n(2)), n(11)), add(mul(n(1), n(5)), mul(afterTraining, n(4))), mul(mul(afterTraining, n(3)), n(11))];
const living = mul(n(0), n(8));
const grants = mul(n(1), n(7));
const balances = [sub(sub(gross[0]!, direct[0]!), living), sub(sub(gross[1]!, direct[1]!), living), sub(add(sub(gross[2]!, direct[2]!), grants), living)];
const debts = [positive(sub(n(9), n(12))), add(positive(sub(n(10), n(12))), positive(mul(n(1), sub(n(8), n(5))))), positive(sub(mul(n(1), sub(add(n(6), n(8)), n(7))), n(12)))];
const best = operation("max", balances[0]!, operation("max", balances[1]!, balances[2]!));
const labels = ["Common comparison horizon in years", "Training or college years", "Published high-school weekly earnings benchmark in US dollars", "Published bachelor's weekly earnings benchmark in US dollars", "Published electrician annual wage benchmark in US dollars", "Assumed annual pay during apprenticeship in US dollars", "Assumed annual college tuition in US dollars", "Assumed annual college grant in US dollars", "Assumed annual living costs for every route in US dollars", "Work route's starting cost in US dollars", "Apprenticeship tools cost in US dollars", "Assumed paid weeks per work year", "Same available starting savings for every route in US dollars"];
const point = "All routes use the same horizon and living cost. The model holds 2023-dollar benchmarks fixed, assumes completion and continuous paid work, and omits taxes, interest, fees and discounting. Loan principal finances costs; do not subtract it again as a second cost. Different source populations and personal circumstances make this a what-if comparison, not a forecast or recommendation.";
const parts: ChronoCaseRecord["claims"][number]["reason"] = ["Work / apprenticeship / college direct costs: ", direct[0]!, " / ", direct[1]!, " / ", direct[2]!, " dollars. Gross modeled pay: ", gross[0]!, " / ", gross[1]!, " / ", gross[2]!, " dollars. Potential training borrowing before repayment: ", debts[0]!, " / ", debts[1]!, " / ", debts[2]!, " dollars. Pay plus grants minus direct and living costs over the common horizon: ", balances[0]!, " / ", balances[1]!, " / ", balances[2]!, " dollars. ", point];
function pathway(horizon: number, phase: number): ChronoCaseRecord {
  const values = [horizon, 4, 899, 1493, 61590, 30000, 10000, 3000, 12000, 500, 2000, 52, 2000];
  return {
    title: `Three routes across a ${horizon}-year horizon`,
    context: "Made-up route budgets with dated published US earnings benchmarks. Work starts now; the hypothetical paid electrical apprenticeship lasts four years; college lasts four years with no study-time earnings. Living costs apply to all years of every route. The same starting savings fund initial costs. Annual cash flows are simplified; no within-year cash shortage is modeled.",
    question: `Which route has the largest modeled after-cost resource balance over these ${horizon} years, using only the supplied financial criterion?`,
    point, limit: "CPS medians describe full-time workers aged 25 and over; the electrician occupation estimate covers another population. Neither is a new graduate's guaranteed earnings or a causal return to a credential. Health, fit, access, caring time and longer-run uncertainty remain unpriced.",
    givens: labels.map((label, index) => ({ id: `n${index}`, label, value: values[index]! })),
    claims: ["Start work now", "Paid apprenticeship then electrician work", "Four-year college then work"].map((label, index) => ({ id: `reading-${index}`, label: [label], predicate: operation("eq", balances[index]!, best), reason: parts, misconception: "ignoring-training-time-or-double-counting-borrowed-principal" })).sort((a, b) => (Number(a.id.slice(-1)) + phase) % 3 - (Number(b.id.slice(-1)) + phase) % 3),
    sources: [{ title: "Published weekly benchmarks, not promised starting salaries", author: "US Bureau of Labor Statistics, Education pays, 2023, April 19, 2024", citation: "https://www.bls.gov/careeroutlook/2024/data-on-display/education-pays.htm", original: "Earnings data are for full-time wage and salary workers.", provenance: "Original sentence. The table reports 899 dollars weekly for high-school diploma and 1,493 dollars for bachelor's degree holders aged 25 and over. Multiplying by 52 creates this model's annualised benchmark, not an observed annual median or a causal credential effect." }, { title: "A published occupation benchmark", author: "US Bureau of Labor Statistics, Occupational Employment and Wages, May 2023, Electricians", citation: "https://www.bls.gov/oes/2023/may/oes472111.htm", original: "Install, maintain, and repair electrical wiring, equipment, and fixtures.", provenance: "Original occupation-description sentence. The table's median annual wage is 61,590 dollars for the occupation, not specifically new apprenticeship completers. The paid-training amount and all route budgets are explicit practice assumptions, not figures from this table." }],
  };
}
export const CHRONO_PATHWAY_CASE_TOPIC: ChronoCaseExample = { kind: "chrono-economic-choice", familyId: "CHR-10", construct: "Three routes, published benchmarks and a common horizon", cases: [pathway(6, 0), pathway(10, 1), pathway(15, 2)] };
