import type { CaseExpression, ChronoCaseExample, ChronoCaseRecord } from "./chrono-case-reasoning.js";

export const literal = (value: number | string): CaseExpression => ({ literal: value });
export const fact = (id: string): CaseExpression => ({ fact: id });
export const operation = (op: Extract<CaseExpression, { op: string }>["op"], a: CaseExpression, b: CaseExpression): CaseExpression => ({ op, args: [a, b] });
type Source = ChronoCaseRecord["sources"][number];
type Domain = "civic" | "economic";
type Roles = readonly [readonly [string, string], readonly [string, string], readonly [string, string]];
type CaseRoles = readonly [Roles, Roles, Roles];
function sharedRoles(roles: Roles | CaseRoles): roles is Roles { return typeof roles[0][0] === "string"; }
export function recordComparison(domain: Domain, construct: string, point: string, roles: Roles | CaseRoles, questions: readonly [string, string, string], sources: readonly Source[] = []): ChronoCaseExample {
  const cases = questions.map((question, phase): ChronoCaseRecord => {
    const records = sharedRoles(roles) ? roles : roles[phase]!;
    return {
    title: `${construct}: ${["worked case", "another case", "new case"][phase]}`,
    context: `Teaching notes and made-up practice cases. Read the information below.${sources.length ? " Original quotations are shown separately with their sources." : ""}`,
    question, point, limit: "Use the information in this example. Another example may be different.",
    givens: [{ id: "case-detail", label: "Information for this case", value: records[phase]![1] }],
    claims: records.map(([label, value], index) => ({ id: `reading-${index}`, label: [label], predicate: operation("eq", literal(value), fact("case-detail")), reason: [`${label}: ${value}. ${point}`], misconception: index === phase ? "reading-the-supplied-record" : "substituting-a-different-role-or-condition" })).sort((a, b) => (Number(a.id.slice(-1)) + phase) % 3 - (Number(b.id.slice(-1)) + phase) % 3),
    sources: sources.map((source) => ({ ...source })),
    };
  }) as [ChronoCaseRecord, ChronoCaseRecord, ChronoCaseRecord];
  return { kind: domain === "civic" ? "chrono-civic-process" : "chrono-economic-choice", familyId: domain === "civic" ? "CHR-09" : "CHR-10", construct, cases };
}
export function numericalComparison(construct: string, question: string, point: string, labels: readonly string[], data: readonly [readonly number[], readonly number[], readonly number[]], calculation: CaseExpression, alternatives: readonly [CaseExpression, CaseExpression], unit: string, limit: string): ChronoCaseExample {
  const cases = data.map((numbers, phase): ChronoCaseRecord => ({
    title: `${construct}: ${["worked figures", "different figures", "fresh figures"][phase]}`, context: "Made-up practice numbers, not a real account, forecast or report about a country. All comparisons use the stated common period and assumptions.",
    question: `${question} Use the ${["worked", "second", "new"] [phase]} record below.`, point, limit,
    givens: labels.map((label, index) => ({ id: `n${index}`, label, value: numbers[index]! })),
    claims: [calculation, ...alternatives].map((expression, index) => ({ id: `reading-${index}`, label: [expression, unit], predicate: operation("eq", expression, calculation), reason: ["Compare ", expression, unit, " with the value from the stated relationship: ", calculation, unit, ". ", point], misconception: ["using-the-stated-relationship", "using-the-wrong-base-or-total", "reversing-the-comparison"][index]! })).sort((a, b) => (Number(a.id.slice(-1)) + phase) % 3 - (Number(b.id.slice(-1)) + phase) % 3), sources: [],
  })) as [ChronoCaseRecord, ChronoCaseRecord, ChronoCaseRecord];
  return { kind: "chrono-economic-choice", familyId: "CHR-10", construct, cases };
}
export const LEGISLATIVE_SOURCE: Source = { title: "Congress in the United States Constitution", author: "United States Constitution, Article I, Section 1 (1787)", citation: "National Archives, Constitution transcript — https://www.archives.gov/founding-docs/constitution-transcript", original: "All legislative Powers herein granted shall be vested in a Congress of the United States, which shall consist of a Senate and House of Representatives.", provenance: "Public-domain original wording. The practice situations and interpretations are separate teaching summaries." };
export const UDHR_SOURCE: Source = { title: "Freedom of opinion and expression", author: "United Nations, Universal Declaration of Human Rights, Article 19 (1948)", citation: "United Nations — https://www.un.org/en/about-us/universal-declaration-of-human-rights", original: "Everyone has the right to freedom of opinion and expression; this right includes freedom to hold opinions without interference and to seek, receive and impart information and ideas through any media and regardless of frontiers.", provenance: "Original wording of the declaration. A declaration and a country's enforceable legal procedure are not the same thing." };
