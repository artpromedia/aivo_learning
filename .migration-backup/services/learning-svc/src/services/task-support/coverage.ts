/**
 * task-support@v1 coverage matrix + handoff fixtures, generated from the
 * REAL contracts: the canonical subject policy table, the content set, the
 * client projection and the server scorer. Nothing here is hand-written
 * output — `scripts/task-support-fixtures.ts` writes it and
 * `tests/task-support-coverage.test.ts` fails when the checked-in copy
 * drifts, so a missing subject row or an uncovered combination cannot be
 * hidden by editing a document.
 *
 * Coverage is reported at subject × family × grade band × target language ×
 * composition method × task demand, with the review status of the content
 * that backs it. Engineering-authored content is `in_review`: it is
 * development content (practice_only) until a named reviewer approves it.
 */
import {
  COMPOSITION_METHODS,
  FAMILY_FOR_SCHEMA,
  projectStepForClient,
  scoreTaskSupportAttempt,
  SUBJECT_TASK_SUPPORT_POLICIES,
  TASK_FAMILIES,
  TASK_SUPPORT_APPROVED_LANGUAGES,
  TASK_SUPPORT_CONTRACT_VERSION,
  UNSUPPORTED_WORD_PROBLEM_STRUCTURES,
  WORD_PROBLEM_STRUCTURES,
  type TaskFamily,
  type TaskSupportItemDraft,
  type TaskSupportSchema,
} from "@aivo/lesson-shell";
import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import { TASK_SUPPORT_ITEMS } from "./index.js";
import { taskSupportStepFor } from "./runtime.js";

const GRADE_BANDS = ["K-2", "3-5", "6-8", "9-12"] as const;

interface ItemFacts {
  itemKey: string;
  schema: TaskSupportSchema;
  family: TaskFamily;
  subjects: string[];
  gradeBand: string;
  language: string;
  demand: string;
  methods: string[];
  status: string;
  structure?: string;
  unknown?: string;
  phase?: string;
  progression?: string;
}

function factsOf(item: TaskSupportItemDraft): ItemFacts {
  const p = item.payload as Record<string, any>;
  const k = item.answerKey as Record<string, any>;
  return {
    itemKey: item.itemKey,
    schema: item.schema as TaskSupportSchema,
    family: FAMILY_FOR_SCHEMA[item.schema as TaskSupportSchema],
    subjects: p.subjects,
    gradeBand: p.gradeBand,
    language: (p.language.target ?? p.language.instruction) as string,
    demand: p.demand,
    methods: p.responseMethods,
    status: item.status,
    ...(k.structure ? { structure: k.structure, unknown: k.unknown } : {}),
    ...(p.phase ? { phase: p.phase } : {}),
    ...(p.progression ? { progression: p.progression } : {}),
  };
}

export interface CoverageCell {
  subject: string;
  family: TaskFamily;
  gradeBand: string;
  language: string;
  /** "usable" needs approved items + the binding flag; engineering content is practice_only. */
  state: "practice_only" | "awaiting_reviewed_content" | "usable";
  items: string[];
  demands: string[];
  methods: string[];
  missingMethods: string[];
}

export interface CoverageMatrix {
  contractVersion: typeof TASK_SUPPORT_CONTRACT_VERSION;
  generatedFrom: string;
  subjects: Array<{
    subject: string;
    tutor: string;
    adapter: string;
    taskUnderstanding: { applies: boolean; languageDemands: string[]; domainSchemas: string[] };
    explicitInstruction: TaskFamily[];
    expression: string;
    grammarScoring: string;
    notApplicable: TaskFamily[];
  }>;
  cells: CoverageCell[];
  wordProblemStructures: Array<{ structure: string; items: string[]; unknowns: string[]; state: "covered_in_review" | "gap" | "unsupported" }>;
  items: ItemFacts[];
  gaps: string[];
}

export function buildCoverageMatrix(items: readonly TaskSupportItemDraft[] = TASK_SUPPORT_ITEMS): CoverageMatrix {
  const facts = items.map(factsOf);
  const cells: CoverageCell[] = [];
  const gaps: string[] = [];
  for (const subject of SUBJECT_IDS) {
    const policy = SUBJECT_TASK_SUPPORT_POLICIES[subject];
    for (const family of policy.explicitInstruction) {
      for (const language of TASK_SUPPORT_APPROVED_LANGUAGES[family][subject] ?? []) {
        for (const gradeBand of GRADE_BANDS) {
          const here = facts.filter((f) => f.family === family && f.subjects.includes(subject) && f.gradeBand === gradeBand && f.language.split("-")[0] === language);
          const methods = [...new Set(here.flatMap((f) => f.methods))].sort();
          const approved = here.filter((f) => f.status === "approved");
          const state: CoverageCell["state"] = here.length === 0 ? "awaiting_reviewed_content" : approved.length > 0 ? "usable" : "practice_only";
          const missingMethods = here.length === 0 ? [] : COMPOSITION_METHODS.filter((m) => !methods.includes(m));
          cells.push({ subject, family, gradeBand, language, state, items: here.map((f) => f.itemKey).sort(), demands: [...new Set(here.map((f) => f.demand))].sort(), methods, missingMethods });
          if (state === "awaiting_reviewed_content") gaps.push(`no content: ${subject} × ${family} × ${gradeBand} × ${language}`);
        }
      }
    }
  }
  const wordProblemStructures = [
    ...WORD_PROBLEM_STRUCTURES.map((structure) => {
      const here = facts.filter((f) => f.structure === structure);
      if (here.length === 0) gaps.push(`no word-problem item for structure ${structure}`);
      return {
        structure,
        items: here.map((f) => f.itemKey).sort(),
        unknowns: [...new Set(here.map((f) => f.unknown!))].sort(),
        state: here.length > 0 ? ("covered_in_review" as const) : ("gap" as const),
      };
    }),
    ...UNSUPPORTED_WORD_PROBLEM_STRUCTURES.map((structure) => ({ structure, items: [], unknowns: [], state: "unsupported" as const })),
  ];
  if (facts.every((f) => f.status !== "approved")) gaps.push("no item is approved: every combination is practice_only until a named reviewer approves content");
  return {
    contractVersion: TASK_SUPPORT_CONTRACT_VERSION,
    generatedFrom: "services/learning-svc/src/services/task-support (content set) × @aivo/lesson-shell SUBJECT_TASK_SUPPORT_POLICIES",
    subjects: SUBJECT_IDS.map((subject) => {
      const p = SUBJECT_TASK_SUPPORT_POLICIES[subject];
      return {
        subject,
        tutor: p.tutor,
        adapter: p.adapter,
        taskUnderstanding: p.taskUnderstanding,
        explicitInstruction: p.explicitInstruction,
        expression: p.expression,
        grammarScoring: p.grammarScoring,
        notApplicable: TASK_FAMILIES.filter((f) => !p.explicitInstruction.includes(f)),
      };
    }),
    cells,
    wordProblemStructures,
    items: facts.sort((a, b) => a.itemKey.localeCompare(b.itemKey)),
    gaps,
  };
}

export function coverageMarkdown(m: CoverageMatrix): string {
  const lines: string[] = [];
  lines.push("# task-support@v1 coverage matrix (generated)");
  lines.push("");
  lines.push("<!-- Generated by `pnpm --filter @aivo/learning-svc task-support:fixtures`. Do not edit by hand: tests/task-support-coverage.test.ts fails on drift. -->");
  lines.push("");
  lines.push("States: `usable` = approved content + qualified scorer (binding still needs `AIVO_FEATURE_TASK_SUPPORT_BINDING`); `practice_only` = content exists but is engineering-authored / in review, responses are recorded without scored claims; `awaiting_reviewed_content` = no content at this scope. Integration-verified is NOT reviewed-curriculum-available, and neither is learning-outcomes-demonstrated.");
  lines.push("");
  lines.push("## Canonical subjects (16 rows, 14 tutors)");
  lines.push("");
  lines.push("| Subject | Tutor | Adapter | Task-understanding anchors | Explicit families | Expression | Grammar scoring | Not applicable |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const s of m.subjects) {
    lines.push(`| ${s.subject} | ${s.tutor} | ${s.adapter} | ${s.taskUnderstanding.languageDemands.join(", ")} | ${s.explicitInstruction.join(", ") || "—"} | ${s.expression} | ${s.grammarScoring} | ${s.notApplicable.join(", ") || "—"} |`);
  }
  lines.push("");
  lines.push("## Subject × family × grade band × target language");
  lines.push("");
  lines.push("| Subject | Family | Band | Lang | State | Demands | Methods | Missing methods | Items |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const c of m.cells) {
    lines.push(`| ${c.subject} | ${c.family} | ${c.gradeBand} | ${c.language} | ${c.state} | ${c.demands.join(", ") || "—"} | ${c.methods.join(", ") || "—"} | ${c.missingMethods.join(", ") || "—"} | ${c.items.length} |`);
  }
  lines.push("");
  lines.push("## Word-problem structures");
  lines.push("");
  lines.push("| Structure | State | Unknown positions | Items |");
  lines.push("|---|---|---|---|");
  for (const s of m.wordProblemStructures) lines.push(`| ${s.structure} | ${s.state} | ${s.unknowns.join(", ") || "—"} | ${s.items.join(", ") || "—"} |`);
  lines.push("");
  lines.push("## Explicit gaps");
  lines.push("");
  for (const g of m.gaps) lines.push(`- ${g}`);
  lines.push("");
  return lines.join("\n");
}

/* ------------------------------- Fixtures -------------------------------- */

const byKey = (key: string) => {
  const item = TASK_SUPPORT_ITEMS.find((i) => i.itemKey === key);
  if (!item) throw new Error(`fixture item ${key} missing`);
  return item;
};

function rowOf(item: TaskSupportItemDraft) {
  return {
    id: `fixture-${item.itemKey}`,
    itemKey: item.itemKey,
    version: item.version,
    schema: item.schema,
    construct: item.construct,
    payload: item.payload,
    answerKey: item.answerKey,
    scoringMode: item.scoringMode,
    rubric: null,
    status: "approved",
    authoredBy: "engineering:task-support",
    reviewedBy: "fixture",
  };
}

/** The projected client step for a content item (what prepare/GET send). */
function clientStep(key: string) {
  const step = taskSupportStepFor(rowOf(byKey(key)) as never);
  if (!step) throw new Error(`fixture step ${key} did not parse`);
  return projectStepForClient(step);
}

function verdict(key: string, response: unknown, assistance: Array<Record<string, unknown>> = []) {
  const item = byKey(key);
  const out = scoreTaskSupportAttempt({
    schema: item.schema as TaskSupportSchema,
    itemKey: item.itemKey,
    itemVersion: item.version,
    payload: item.payload,
    key: item.answerKey,
    approved: true,
    response,
    assistance: assistance as never,
  });
  return out;
}

const supportRecord = (supportId: string, kind: string, affects: unknown, category: string | null) => ({
  requestId: `req-${supportId}`,
  supportId,
  category,
  kind,
  affects,
  planVersion: 0,
  at: "2026-10-22T00:00:00.000Z",
  source: "task_support",
});

/** Deterministic, contract-generated fixtures for the frontend handoff. */
export function buildHandoffFixtures(): Record<string, unknown> {
  return {
    "word-problem.client-step": clientStep("nova.wp.compare-smaller.k2-001"),
    "word-problem.keyword-trap.receipt": verdict("nova.wp.compare-smaller.k2-001", { method: "text", represent: { kind: "equation", equations: ["12 + 5 = 17"] }, solve: { value: 17 } }),
    "word-problem.full-workspace-after-vocab-cue.receipt": verdict(
      "nova.wp.compare-smaller.k2-001",
      {
        method: "choice",
        understand: { choiceId: "q1" },
        facts: { quantities: [{ segmentId: "s1", value: 12, unit: "cards" }, { segmentId: "s2", value: 5, unit: "cards" }] },
        represent: { kind: "equation", equations: ["12 - 5 = ?"] },
        strategy: { choiceId: "st1" },
        solve: { value: 7, unit: "cards" },
        check: { choiceId: "c1" },
      },
      [supportRecord("sp-read", "accommodation", "all", "read_aloud"), supportRecord("sp-vocab", "linguistic_cue", ["relationship"], "vocabulary")],
    ),
    "word-problem.not-enough-information.receipt": verdict("nova.wp.missing-start.k2-003", { method: "choice", solve: { notEnoughInfo: true }, check: { choiceId: "c1" } }),
    "word-problem.math-with-agreement-companion.receipt": verdict("nova.wp.explain-agreement.k2-009", { method: "text", represent: { kind: "equation", equations: ["3 + 4 = 7"] }, solve: { value: 7 }, check: { explanation: { text: "She have seven cards." } } }),
    "sentence.reconstruction.client-step": clientStep("sage.sent.reconstruct-model.k2-001"),
    "sentence.reconstruction.receipt": verdict("sage.sent.reconstruct-model.k2-001", { method: "tokens", tokens: ["w1", "w2", "w3", "w4"] }),
    "sentence.compose-repeated-tokens.client-step": clientStep("sage.sent.compose-picture.k2-002"),
    "sentence.compose-repeated-tokens.receipt": verdict("sage.sent.compose-picture.k2-002", { method: "tokens", tokens: ["t1", "t4", "t5", "t6", "t2", "t3"] }),
    "sentence.generation-outside-rubric.receipt": verdict("sage.sent.generate-picture.k2-003", { method: "text", text: "We play outside after lunch." }),
    "sentence.connector-only.receipt": verdict("sage.sent.combine-because.6-8-004", { method: "choice", connectiveId: "k1" }),
    "tense.produce.client-step": clientStep("sage.tense.past-produce.k2-002"),
    "tense.overregularised.receipt": verdict("sage.tense.past-produce.k2-002", { method: "text", text: "I goed to the park." }),
    "tense.after-complete-model.receipt": verdict("sage.tense.past-produce.k2-002", { method: "text", text: "Yesterday I went to the park." }, [supportRecord("sp-model", "complete_model", "all", "show_a_model")]),
    "tense.dictation-uncertain.receipt": verdict("sage.tense.past-produce.k2-002", { method: "dictation", text: "Yesterday I went to the park." }),
    "tense.handwriting-unconfirmed.receipt": verdict("sage.tense.past-produce.k2-002", { method: "handwriting", text: "Yesterday I went to the park.", recognition: { confirmedByLearner: false } }),
    "tense.contrast-frame.client-step": clientStep("sage.tense.now-vs-yesterday.3-5-003"),
    "tense.spanish-preterite.receipt": verdict("lingua.tense.preterite-ar-frame.es-9-12-002", { method: "text", slots: { verbo: "hable" } }),
    "invalid.client-classification-smuggled": verdict("nova.wp.compare-smaller.k2-001", { method: "text", solve: { value: 7 }, independence: "independent" }),
    "invalid.method-not-permitted": verdict("sage.sent.reconstruct-model.k2-001", { method: "dictation", text: "I like the park." }),
  };
}
