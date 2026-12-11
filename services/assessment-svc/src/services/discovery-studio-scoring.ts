import {
  parseDiscoveryActivity, parseDiscoveryAnswer,
  type DiscoveryActivity, type DiscoveryAnswer, type DiscoverySupport,
} from "@aivo/aivo-intelligence-contracts";
import type { ScoredBankItem } from "./baseline-bank.js";
import { isPlacementAnchor } from "./discovery-placement-eligibility.js";

export type StudioSection = "math" | "ela.reading" | "ela.writing" | "sel";
export type StudioKind = DiscoveryActivity["interaction"]["kind"];
export type DiscoveryEngineContext = {
  firstActivityByDomain?: import("./discovery-first-activity.js").FirstActivityByDomain;
  supports: DiscoverySupport[];
  locale?: string;
  /** A vetted, non-identifying topic chosen in intake. */
  theme?: string;
  avoidTopics?: string[];
  responseMode?: string;
  functioningLevel?: string;
  /** Pinned, server-resolved placement language; never construct from a browser locale. */
  placementLanguage?: import("./placement-language.js").PlacementLanguagePin;
};

const presentationTopics = new Set(["trains","railways","lego","building","blocks","space","animals","music","art","sports","gardening","nature","robots","cooking","science","games"]);
const topicAliases = new Map([["building blocks","blocks"],["lego blocks","lego"],["train","trains"],["everyday stories",""],["neutral",""]]);
export function studioTopic(raw?: string): string | null {
  if (typeof raw !== "string") return null;
  const plain = raw.trim().toLowerCase().replace(/[-_]+/g," ").replace(/\s+/g," ");
  const topic = topicAliases.get(plain) ?? plain;
  return presentationTopics.has(topic) ? topic : null;
}

export const STUDIO_PROMPT_VERSION = "discovery-studio/1.0.0";
export const STUDIO_MODEL_POLICY = "discovery-studio-owned/1.0.0";
export const ALLOWED_KINDS: Record<StudioSection, readonly StudioKind[]> = {
  math: ["number", "numberLine", "group", "order", "draw", "choice", "text"],
  "ela.reading": ["highlight", "order", "choice", "text", "speech"],
  "ela.writing": ["order", "text", "draw", "speech", "highlight"],
  sel: ["choice", "text", "draw", "speech", "group"],
};

export class DiscoveryEngineUnavailable extends Error {
  constructor(readonly reason: "model" | "configuration" | "unsupported" | "conflict", readonly code: string) {
    super(code);
    this.name = "DiscoveryEngineUnavailable";
  }
}
export type DiscoveryIssue = {
  activity: DiscoveryActivity;
  section: StudioSection;
  cursor: Pick<import("./baseline-discovery-session.js").DiscoveryPersistFields,"discovery" | "bankRef" | "itemsAnswered">;
  supportedRetest: boolean;
  /** Public option tokens to original frozen bank choice ids, for the canonical engine. */
  choiceIds: string[];
  bankItemId: string;
  bankVersion: string;
  bankHash: string;
  bankContentHash: string;
  bankSkillId: string;
  contentLanguage: string;
  placementLanguage: import("./placement-language.js").PlacementLanguagePin;
  gradeBand: string;
  difficulty: number;
  discrimination: number;
  guessing: number;
  graphSkillId: string | null;
  calibrationVersion: string | null;
  evidenceScope: "reviewed" | "supplemental" | "observation";
  /** Private frozen grading data. A null rubric requires review except for SEL observations. */
  privateRubric: { expected: DiscoveryAnswer } | null;
  provenance: {
    source: "reviewed_bank" | "reviewed_bank_fallback" | "model_frame" | "model_probe";
    model: string | null;
    modelVersion: string | null;
    deploymentId: string | null;
    receiptId: string | null;
    promptVersion: string | null;
    fallbackReason: string | null;
  };
};
export type DiscoveryScore = {
  /** Stored only in the server's immutable response ledger. */
  anchorChoiceId: string | null;
  barrier: boolean;
  status: "scored" | "review_required" | "insufficient" | "observed";
  credit: number | null;
  independent: boolean;
  eligibleForPlacement: boolean;
};
export type DiscoveryHistoryEntry = { issue: DiscoveryIssue; score: DiscoveryScore };

function comparable(answer: DiscoveryAnswer): string {
  switch (answer.kind) {
    case "choice": case "highlight": return JSON.stringify([...answer.selected].sort());
    case "number": case "numberLine": return String(answer.value);
    case "order": return JSON.stringify(answer.ordered);
    case "group": return JSON.stringify(answer.assignments.map(a => [a.itemId, a.groupId]).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0));
    default: throw new Error("No objective scoring rule for this interaction");
  }
}

export function scoreDiscoveryResponse(issue: DiscoveryIssue, raw: unknown): DiscoveryScore {
  const answer = parseDiscoveryAnswer(raw, issue.activity);
  const idx = answer.kind === "choice" && issue.activity.interaction.kind === "choice" ?
    issue.activity.interaction.options.findIndex(o => o.id === answer.selected[0]) : -1;
  const anchorChoiceId = issue.choiceIds[idx] ?? null;
  const barrier = answer.kind === "unavailable" && answer.reason === "access_barrier";
  const noGrade = { anchorChoiceId, barrier, credit: null, independent: false, eligibleForPlacement: false };
  if (answer.kind === "unavailable") return { ...noGrade, status: "insufficient" };
  if (issue.section === "sel") return { ...noGrade, status: "observed" };
  if (!issue.privateRubric) return { ...noGrade, status: "review_required" };
  const expected = parseDiscoveryAnswer(issue.privateRubric.expected, issue.activity);
  if (expected.kind !== answer.kind) throw new Error("Invalid stored rubric");
  const independent = !issue.supportedRetest && !(issue.section === "ela.reading" && issue.activity.supports.includes("readPassage"));
  return {
    status: "scored", anchorChoiceId, barrier,
    credit: +(comparable(answer) === comparable(expected)),
    independent,
    eligibleForPlacement: independent && isPlacementAnchor(issue),
  };
}

export function validateProbe(
  raw: unknown, context: Pick<DiscoveryActivity, "id" | "skillId" | "strand" | "domain" | "supports">,
  section: StudioSection,
): { activity: DiscoveryActivity; privateRubric: DiscoveryIssue["privateRubric"] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Missing probe");
  const data = raw as Record<string, unknown>;
  if (Object.keys(data).some(k => !["prompt","passage","interaction","expected"].includes(k))) throw new Error("Unexpected probe field");
  const { expected, ...surface } = data;
  const activity = parseDiscoveryActivity({ schemaVersion: "aivo.discovery.activity/1", ...context, ...surface });
  const kind = activity.interaction.kind;
  if (!ALLOWED_KINDS[section].includes(kind)) throw new Error("Interaction outside section policy");
  if (section === "ela.reading" && !activity.passage) throw new Error("Reading probe needs a passage");
  if (section === "sel" || kind === "text" || kind === "draw" || kind === "speech") {
    if (expected !== null) throw new Error("Open response cannot carry a model score");
    return { activity, privateRubric: null };
  }
  const answer = parseDiscoveryAnswer(expected, activity);
  if (answer.kind !== kind) throw new Error("Missing objective rubric");
  if (kind === "order" && answer.kind === "order" &&
    activity.interaction.kind === "order" && activity.interaction.items.every((itm,i) => itm.id === answer.ordered[i])) {
    throw new Error("Order starts solved");
  }
  return { activity, privateRubric: { expected: answer } };
}

export function isServeableAnchor(item: ScoredBankItem): boolean {
  return !item.uncalibrated && !!item.section && item.section !== "speech" &&
    Number.isFinite(item.baseline.difficulty) && !!item.baseline.gradeBand &&
    item.choices.length >= 2 && (item.section === "sel" || item.choices.some(c => c.id === item.answerKey)) &&
    ["multiple_choice","single_choice","mcq","choice"].includes(item.surface);
}
