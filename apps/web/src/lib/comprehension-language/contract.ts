/**
 * Comprehension & language support — frontend consumer of the PROPOSED
 * `comprehension-language/v1` domain-task payloads
 * (docs/comprehension-language/frontend-consumer-contract.md).
 *
 * The backend (Claude Code, Prompt 1) owns the canonical contract: when it
 * publishes different names they win and only this file changes. Every parser
 * here fails closed: a payload that does not match returns null and the
 * surface renders the honest "content unavailable" state — never a guess.
 *
 * Zero dependencies on purpose: apps/mobile imports this module through the
 * shared `@/` alias.
 */

export const CL_CONTRACT_VERSION = "comprehension-language/v1";

export const CL_SCHEMAS = {
  wordProblem: "NOVA-WP@v1",
  sentence: "SENT-BUILD@v1",
  tense: "TENSE-TIME@v1",
} as const;
export type ClSchema = (typeof CL_SCHEMAS)[keyof typeof CL_SCHEMAS];

/** Canonical task identity: every draft, response and receipt carries it. */
export interface TaskIdentity {
  taskId: string;
  itemVersion: number;
  planRevision: number;
}

export interface LanguageContext {
  targetLanguage: string | null;
  responseLanguage: string | null;
  dir: "ltr" | "rtl";
}

/**
 * A selectable span of the ORIGINAL problem text. Deliberately carries no
 * classification (question / relevant fact / distractor): that is the answer
 * key and stays on the server.
 */
export interface SourceAnchor {
  id: string;
  text: string;
}

export const SUPPORT_KINDS = ["what_is_it_asking", "read_aloud", "repeat", "vocabulary", "visual_model"] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];

/** How the server classifies a support's effect on evidence. Access supports
 *  (read-aloud, repeat) never lower independence; the rest are recorded by
 *  the server before any content is shown. */
export type SupportClass = "access" | "strategy" | "linguistic_cue" | "partial_model" | "complete_model";

export interface TaskSupport {
  supports: Array<{ kind: SupportKind; countsAs: SupportClass }>;
  /** "access": language is a way in, the subject target is unchanged.
   *  "target": language itself is what this task measures. */
  languageRole: "access" | "target";
  /** Server-authored, domain-native framing ("What does this map question
   *  want you to find?"). Learner-safe; rendered verbatim. */
  framing?: string | null;
}

/* ---------------- word problems (NOVA-WP@v1) ---------------- */

export const WP_STAGES = ["understand", "show", "solve", "check"] as const;
export type WpStageId = (typeof WP_STAGES)[number];
export type StageStatus = "upcoming" | "current" | "done" | "skipped";

export interface WpWork {
  understand?: { questionAnchorId: string | null; factAnchorIds: string[]; notEnoughInfo: boolean };
  show?: { relation: "part_whole" | "compare" | "equal_groups" | null; parts: Array<{ id: string; label: string; value: string; unknown: boolean }> };
  solve?: { strategyId: string | null; value: string; unit: string | null };
  check?: { makesSense: "yes" | "no" | null; explanation: string };
}

export interface WordProblemPayload {
  contractVersion: typeof CL_CONTRACT_VERSION;
  task: TaskIdentity;
  problem: { text: string; anchors: SourceAnchor[]; language: LanguageContext };
  stages: Array<{ id: WpStageId; status: StageStatus }>;
  representation: { kinds: Array<"bar_model" | "table">; maxParts: number } | null;
  strategies: Array<{ id: string; label: string }>;
  unitOptions: string[];
  allowNotEnoughInfo: boolean;
  savedWork: WpWork | null;
  taskSupport: TaskSupport | null;
}

/* ---------------- sentence building (SENT-BUILD@v1) ---------------- */

export const SENTENCE_DEMANDS = ["reconstruct", "combine", "frame", "create"] as const;
export type SentenceDemand = (typeof SENTENCE_DEMANDS)[number];

export interface BankToken {
  tokenId: string;
  text: string;
}

export interface SentencePayload {
  contractVersion: typeof CL_CONTRACT_VERSION;
  task: TaskIdentity;
  demand: SentenceDemand;
  /** Shown only for `reconstruct` — the server's instructional model. A
   *  model on any other demand is a contract violation and is refused. */
  model: string | null;
  clauses: string[];
  frame: Array<{ id: string; role: "who" | "action" | "detail" | "connector" | "other"; label: string }>;
  bank: BankToken[];
  allowTyping: boolean;
  prompt: string;
  stimulus: { text: string | null; imageAlt: string | null } | null;
  language: LanguageContext;
  savedWork: ComposerSnapshot | null;
  taskSupport: TaskSupport | null;
}

export interface ComposerSnapshot {
  method: "chips" | "typed";
  tokens: Array<{ instanceId: string; tokenId: string | null; text: string }>;
  text: string;
}

/* ---------------- tense & time (TENSE-TIME@v1) ---------------- */

export interface TensePayload {
  contractVersion: typeof CL_CONTRACT_VERSION;
  task: TaskIdentity;
  /** recognize = select a form; produce = the learner writes/builds it. */
  demand: "recognize" | "produce";
  scenario: string;
  timeCue: { text: string; label: string };
  timeline: { points: Array<{ id: string; label: string }>; markerId: string | null } | null;
  choices: Array<{ id: string; label: string }>;
  stem: string | null;
  responseModes: Array<"select" | "build" | "type">;
  bank: BankToken[];
  language: LanguageContext;
  savedWork: { mode: "select" | "build" | "type"; choiceId: string | null; composer: ComposerSnapshot | null } | null;
  taskSupport: TaskSupport | null;
}

/* ---------------- parsing (fail closed) ---------------- */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const optStr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const int = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

function parseTask(v: unknown): TaskIdentity | null {
  if (!isObj(v) || !str(v.taskId) || !int(v.itemVersion) || !int(v.planRevision)) return null;
  return { taskId: v.taskId, itemVersion: v.itemVersion, planRevision: v.planRevision };
}

function parseLanguage(v: unknown): LanguageContext {
  const o = isObj(v) ? v : {};
  return {
    targetLanguage: optStr(o.targetLanguage),
    responseLanguage: optStr(o.responseLanguage),
    dir: o.dir === "rtl" ? "rtl" : "ltr",
  };
}

function parseIdLabels(v: unknown): Array<{ id: string; label: string }> | null {
  if (v == null) return [];
  if (!Array.isArray(v)) return null;
  const out: Array<{ id: string; label: string }> = [];
  for (const e of v) {
    if (!isObj(e) || !str(e.id) || !str(e.label)) return null;
    out.push({ id: e.id, label: e.label });
  }
  return out;
}

function parseBank(v: unknown): BankToken[] | null {
  if (v == null) return [];
  if (!Array.isArray(v)) return null;
  const out: BankToken[] = [];
  const seen = new Set<string>();
  for (const e of v) {
    if (!isObj(e) || !str(e.tokenId) || typeof e.text !== "string" || seen.has(e.tokenId)) return null;
    seen.add(e.tokenId);
    out.push({ tokenId: e.tokenId, text: e.text });
  }
  return out;
}

const SUPPORT_CLASSES: readonly SupportClass[] = ["access", "strategy", "linguistic_cue", "partial_model", "complete_model"];

export function parseTaskSupport(v: unknown): TaskSupport | null {
  if (!isObj(v) || !Array.isArray(v.supports)) return null;
  const supports: TaskSupport["supports"] = [];
  for (const e of v.supports) {
    // Unknown kinds are skipped (a newer server), never rendered as a guess.
    if (!isObj(e) || !SUPPORT_KINDS.includes(e.kind as SupportKind)) continue;
    if (!SUPPORT_CLASSES.includes(e.countsAs as SupportClass)) continue;
    supports.push({ kind: e.kind as SupportKind, countsAs: e.countsAs as SupportClass });
  }
  return {
    supports,
    languageRole: v.languageRole === "target" ? "target" : "access",
    framing: optStr(v.framing),
  };
}

function parseSnapshot(v: unknown): ComposerSnapshot | null {
  if (!isObj(v) || !Array.isArray(v.tokens)) return null;
  const tokens: ComposerSnapshot["tokens"] = [];
  for (const e of v.tokens) {
    if (!isObj(e) || !str(e.instanceId) || typeof e.text !== "string") return null;
    tokens.push({ instanceId: e.instanceId, tokenId: optStr(e.tokenId), text: e.text });
  }
  return { method: v.method === "typed" ? "typed" : "chips", tokens, text: typeof v.text === "string" ? v.text : "" };
}

function versioned(v: unknown): Obj | null {
  return isObj(v) && v.contractVersion === CL_CONTRACT_VERSION ? v : null;
}

export function parseWordProblem(raw: unknown): WordProblemPayload | null {
  const v = versioned(raw);
  const task = v && parseTask(v.task);
  if (!v || !task || !isObj(v.problem) || !str(v.problem.text) || !Array.isArray(v.problem.anchors)) return null;
  const anchors: SourceAnchor[] = [];
  for (const a of v.problem.anchors) {
    if (!isObj(a) || !str(a.id) || !str(a.text)) return null;
    anchors.push({ id: a.id, text: a.text });
  }
  if (!Array.isArray(v.stages) || v.stages.length === 0) return null;
  const stages: WordProblemPayload["stages"] = [];
  for (const s of v.stages) {
    if (!isObj(s) || !WP_STAGES.includes(s.id as WpStageId)) return null;
    const status = s.status;
    if (status !== "upcoming" && status !== "current" && status !== "done" && status !== "skipped") return null;
    stages.push({ id: s.id as WpStageId, status });
  }
  if (stages.filter((s) => s.status === "current").length > 1) return null;
  const strategies = parseIdLabels(v.strategies);
  if (!strategies) return null;
  let representation: WordProblemPayload["representation"] = null;
  if (isObj(v.representation) && Array.isArray(v.representation.kinds)) {
    const kinds = v.representation.kinds.filter((k): k is "bar_model" | "table" => k === "bar_model" || k === "table");
    const maxParts = int(v.representation.maxParts) ? Math.min(8, Math.max(2, v.representation.maxParts)) : 4;
    representation = kinds.length ? { kinds, maxParts } : null;
  }
  return {
    contractVersion: CL_CONTRACT_VERSION,
    task,
    problem: { text: v.problem.text, anchors, language: parseLanguage(v.problem.language) },
    stages,
    representation,
    strategies,
    unitOptions: Array.isArray(v.unitOptions) ? v.unitOptions.filter(str) : [],
    allowNotEnoughInfo: v.allowNotEnoughInfo === true,
    savedWork: isObj(v.savedWork) ? (v.savedWork as WpWork) : null,
    taskSupport: parseTaskSupport(v.taskSupport),
  };
}

export function parseSentence(raw: unknown): SentencePayload | null {
  const v = versioned(raw);
  const task = v && parseTask(v.task);
  if (!v || !task || !SENTENCE_DEMANDS.includes(v.demand as SentenceDemand)) return null;
  const demand = v.demand as SentenceDemand;
  const model = optStr(v.model);
  // A displayed model on a combine/frame/create item would let a copied
  // answer pass as generation (T07/T18): refuse the payload instead.
  if (model && demand !== "reconstruct") return null;
  const bank = parseBank(v.bank);
  if (!bank) return null;
  const allowTyping = v.allowTyping === true;
  if (bank.length === 0 && !allowTyping) return null;
  const frame: SentencePayload["frame"] = [];
  if (Array.isArray(v.frame)) {
    for (const f of v.frame) {
      if (!isObj(f) || !str(f.id) || !str(f.label)) return null;
      const role = ["who", "action", "detail", "connector"].includes(f.role as string) ? (f.role as SentencePayload["frame"][number]["role"]) : "other";
      frame.push({ id: f.id, role, label: f.label });
    }
  }
  return {
    contractVersion: CL_CONTRACT_VERSION,
    task,
    demand,
    model: demand === "reconstruct" ? model : null,
    clauses: Array.isArray(v.clauses) ? v.clauses.filter(str) : [],
    frame,
    bank,
    allowTyping,
    prompt: typeof v.prompt === "string" ? v.prompt : "",
    stimulus: isObj(v.stimulus) ? { text: optStr(v.stimulus.text), imageAlt: optStr(v.stimulus.imageAlt) } : null,
    language: parseLanguage(v.language),
    savedWork: parseSnapshot(v.savedWork),
    taskSupport: parseTaskSupport(v.taskSupport),
  };
}

export function parseTense(raw: unknown): TensePayload | null {
  const v = versioned(raw);
  const task = v && parseTask(v.task);
  if (!v || !task || (v.demand !== "recognize" && v.demand !== "produce")) return null;
  if (!str(v.scenario) || !isObj(v.timeCue) || !str(v.timeCue.text) || !str(v.timeCue.label)) return null;
  const choices = parseIdLabels(v.choices);
  const bank = parseBank(v.bank);
  if (!choices || !bank) return null;
  const modes = Array.isArray(v.responseModes)
    ? v.responseModes.filter((m): m is "select" | "build" | "type" => m === "select" || m === "build" || m === "type")
    : [];
  // Recognition is selection only; production never offers the answer as a
  // choice to pick (that would turn generation into recognition).
  const responseModes: Array<"select" | "build" | "type"> = v.demand === "recognize" ? modes.filter((m) => m === "select") : modes.filter((m) => m !== "select");
  if (responseModes.length === 0) return null;
  if (responseModes.includes("select") && choices.length < 2) return null;
  if (responseModes.includes("build") && bank.length === 0) return null;
  let timeline: TensePayload["timeline"] = null;
  if (isObj(v.timeline)) {
    const points = parseIdLabels(v.timeline.points);
    if (points && points.length >= 2) timeline = { points, markerId: optStr(v.timeline.markerId) };
  }
  let savedWork: TensePayload["savedWork"] = null;
  if (isObj(v.savedWork) && responseModes.includes(v.savedWork.mode as "select")) {
    savedWork = {
      mode: v.savedWork.mode as "select" | "build" | "type",
      choiceId: optStr(v.savedWork.choiceId),
      composer: parseSnapshot(v.savedWork.composer),
    };
  }
  return {
    contractVersion: CL_CONTRACT_VERSION,
    task,
    demand: v.demand,
    scenario: v.scenario,
    timeCue: { text: v.timeCue.text, label: v.timeCue.label },
    timeline,
    choices: v.demand === "recognize" ? choices : [],
    stem: optStr(v.stem),
    responseModes,
    bank,
    language: parseLanguage(v.language),
    savedWork,
    taskSupport: parseTaskSupport(v.taskSupport),
  };
}

/** The response value a surface sends as `answer.domainResponse.value`. */
export function responseEnvelope<W>(task: TaskIdentity, body: W): { contractVersion: typeof CL_CONTRACT_VERSION; task: TaskIdentity } & W {
  return { contractVersion: CL_CONTRACT_VERSION, task, ...body };
}
