import type {
  Activity,
  DiscoveryPlan,
  Disagreement,
  Observation,
  Receipt,
  ReceiptRef,
  Scope,
} from "./types.js";
import { PrelearnerError } from "./types.js";
import type { ConstructAnswer } from "./constructs.js";
import { sameScope, receiptMatches } from "./discovery.js";

function ref(r: Receipt): ReceiptRef {
  return {
    tenantId: r.tenantId,
    learnerId: r.learnerId,
    source: r.source,
    cycleId: r.cycleId,
    requestId: r.requestId,
    respondentId: r.respondentId,
    role: r.role,
    revision: r.revision,
    submissionId: r.submissionId,
    submittedAt: r.submittedAt,
    consentedAt: r.consentedAt,
    canonical: r.canonical,
    instrumentVersion: r.instrumentVersion,
  };
}
function values(cell?: ConstructAnswer): string[] {
  if (!cell || cell.k || cell.v == null) return [];
  return Array.isArray(cell.v) ? cell.v : [cell.v];
}
const openings = {
  blocks: {
    title: "Build a pattern with blocks",
    prompt: "Which block would you add next?",
    display: "■　●　■　●　?",
    desc: "Square block, round block, square block, round block.",
    options: [
      { id: "square", label: "Square block" },
      { id: "circle", label: "Round block" },
    ],
    correct: "square",
    clue: "Try grouping one square and one round block.",
  },
  pattern: {
    title: "Spot the repeating pattern",
    prompt: "Which shape comes next?",
    display: "●　■　●　■　?",
    desc: "Circle, square, circle, square.",
    options: [
      { id: "circle", label: "Circle" },
      { id: "square", label: "Square" },
    ],
    correct: "circle",
    clue: "Try reading the shapes in pairs.",
  },
  story: {
    title: "Find the story pattern",
    prompt: "Which word comes next in this repeating line?",
    display: "Up · Down · Up · Down · ?",
    desc: "Read the line from left to right.",
    options: [
      { id: "up", label: "Up" },
      { id: "down", label: "Down" },
    ],
    correct: "up",
    clue: "Look at the first two words, then the next two.",
  },
  neutral: {
    title: "Explore a short pattern",
    prompt: "What comes next?",
    display: "●　●　■　●　●　?",
    desc: "Two circles, one square, then two circles.",
    options: [
      { id: "square", label: "Square" },
      { id: "circle", label: "Circle" },
    ],
    correct: "square",
    clue: "Find the group that repeats.",
  },
};
function opening(reports: readonly Receipt[]) {
  const strengths = reports.flatMap((r) =>
    values(r.answers["strengths.STR-01"]),
  );
  if (strengths.some((s) => /building|making/i.test(s))) return openings.blocks;
  if (strengths.some((s) => /patterns/i.test(s))) return openings.pattern;
  if (strengths.some((s) => /reading|stories/i.test(s))) return openings.story;
  return openings.neutral;
}
function supportKeys(reports: readonly Receipt[]): string[] {
  const keys = new Set<string>();
  for (const report of reports) {
    const selected = values(report.answers["attention.REG-01"]);
    if (selected.some((s) => /visual|first.then/i.test(s))) keys.add("visual");
    if (selected.some((s) => /movement/i.test(s))) keys.add("movement");
    if (selected.some((s) => /repeat|routine/i.test(s))) keys.add("repeat");
  }
  return [...keys];
}
/** The approved unscored opening is not a scored bank item. Never send its expected answer to a learner. */
export function activityFor(reports: readonly Receipt[]): Activity {
  const item = opening(reports);
  const spoken = item.desc + " " + item.prompt;
  const choices: Record<string, { id: string; label: string; text: string }> = {
    visual: { id: "visual", label: "Picture prompt", text: item.clue },
    movement: {
      id: "movement",
      label: "Pause for a stretch",
      text: "Take a break. Your activity will be here when you return.",
    },
    repeat: { id: "repeat", label: "Show directions again", text: spoken },
  };
  return {
    title: item.title,
    prompt: item.prompt,
    display: item.display,
    spoken,
    options: item.options.map((x) => ({ ...x })),
    supports: supportKeys(reports).map((id) => choices[id]),
  };
}
export function evaluateOption(
  reports: readonly Receipt[],
  optionId: string,
): string {
  const item = opening(reports);
  if (!item.options.some((o) => o.id === optionId))
    throw new PrelearnerError(
      "invalid",
      "Choose one of the displayed answers.",
      "respond",
    );
  return optionId === item.correct
    ? "You spotted the pattern. This sample ends here."
    : item.clue + " You can choose again.";
}
function differentValues(o: Observation[]): boolean {
  const observations = o.filter((item) => values(item.answer).length);
  return (
    new Set(observations.map((item) => item.respondentId)).size > 1 &&
    new Set(
      observations.map((item) =>
        JSON.stringify([...values(item.answer)].sort()),
      ),
    ).size > 1
  );
}
/** Called with authorized, current collection receipts only, inside the start transaction when freezing. */
export function buildPlan(
  scope: Scope,
  receipts: readonly Receipt[],
  frozenAt: string | null,
): DiscoveryPlan {
  const seen = new Set<string>();
  for (const receipt of receipts) {
    if (
      !sameScope(scope, receipt) ||
      !receiptMatches(receipt, receipt) ||
      seen.has(receipt.requestId)
    ) {
      throw new PrelearnerError(
        "conflict",
        "The reports do not match the current collection.",
        "plan",
      );
    }
    seen.add(receipt.requestId);
  }
  // Snapshot values detached from mutable draft/receipt instances.
  const reports: Receipt[] = JSON.parse(JSON.stringify(receipts));
  const evidence = reports.flatMap((r) =>
    Object.entries(r.answers).map(
      ([key, answer]): Observation => ({
        key,
        answer,
        submissionId: r.submissionId,
        respondentId: r.respondentId,
        role: r.role,
      }),
    ),
  );
  const grouped = new Map<string, Observation[]>();
  for (const o of evidence) {
    const same = grouped.get(o.key);
    if (same) same.push(o);
    else grouped.set(o.key, [o]);
  }
  const disagreements: Disagreement[] = [...grouped.entries()]
    .filter(([, observations]) => differentValues(observations))
    .map(([key, observations]) => ({ key, observations }));
  const words: Record<string, string> = {
    visual: "a visual example",
    movement: "a movement break",
    repeat: "repeatable directions",
  };
  const supports = supportKeys(reports).map((x) => words[x]);
  const differentSupports = disagreements.some(
    (x) => x.key === "attention.REG-01",
  );
  const summary = !reports.length
    ? "No submitted assessments yet."
    : differentSupports
      ? "Adults described different supports. The plan keeps the observations in their settings and offers more than one way to begin."
      : supports.length
        ? "Start with " +
          supports[0] +
          ". The learner can change supports during discovery."
        : "Start with accessible defaults and observe which supports the learner chooses.";
  return {
    tenantId: scope.tenantId,
    learnerId: scope.learnerId,
    source: scope.source,
    cycleId: scope.cycleId,
    frozenAt,
    reports,
    manifest: reports.map(ref),
    summary,
    supports,
    activityTitle: opening(reports).title,
    evidence,
    disagreements,
  };
}
