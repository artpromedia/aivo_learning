/**
 * B12 — the server-held, versioned math surface task catalogue.
 *
 * The canonical surface route used to serve ONE fixed fraction task
 * ("2/3 − 1/6") to every learner and score it with one key, while the web
 * fallback resolved a different task per grade with its own key. Both are
 * replaced by this catalogue: tasks are keyed by (taskId, version), carry a
 * PUBLIC presentation (prompt, number-line ticks, response modes — never the
 * key) and a SERVER-SIDE key with item-defined precision / equivalence rules
 * that reuse the B12 rational scorer (`parseRationalAnswer`,
 * `ratioCellEquals`). No eval anywhere: every typed answer is read by the
 * safe rational parser.
 *
 * A learner is routed to a band's task by the per-subject instructional
 * level (see math-surface-level.ts), never by a client-supplied grade.
 */
import { gradeBandGroupOf, normalizeGradeBand } from "@aivo/scoring";
import { parseRationalAnswer, ratioCellEquals, SCORER_VERSION } from "./domain-scorers.js";

export const MATH_SURFACE_CATALOGUE_VERSION = "math-surface-catalogue/1";
export const MATH_SURFACE_SUBJECT = "math";

/** The four served bands. PreK has no measured math placement and is routed to K-2 presentation. */
export type MathSurfaceBand = "K-2" | "3-5" | "6-8" | "9-12";
export const MATH_SURFACE_BANDS: readonly MathSurfaceBand[] = ["K-2", "3-5", "6-8", "9-12"];

/** Presentation register derived from the learner's PRESENTATION grade (age), not the instructional band. */
export type PresentationRegister = "early" | "elementary" | "middle" | "secondary";

export type MathResponseMode = "tick" | "expression";

/** Everything the learner-facing payload may carry. No key fields exist on this type. */
export interface MathSurfaceTaskPublic {
  taskId: string;
  version: number;
  band: MathSurfaceBand;
  title: string;
  problem: string;
  /** Number-line tick labels, left to right. */
  ticks: string[];
  /** Range the number line spans, for clients that draw their own ruler. */
  line: { min: number; max: number; step: string };
  responseModes: MathResponseMode[];
  /** Forms a typed answer may take; the server accepts any equivalent form. */
  acceptedForms: Array<"integer" | "decimal" | "fraction" | "mixed">;
  /** Content-free a11y hint for the surface. */
  hint: string;
}

export interface MathSurfaceAnswerKey {
  /** Exact numeric value of the keyed answer. */
  value: number;
  /** Decimal places that count (half a unit in the last place); omitted → exact (1e-9). */
  precision?: number;
  /** Absolute tolerance; wins over `precision` when set. */
  tolerance?: number;
}

interface MathSurfaceTaskEntry {
  public: MathSurfaceTaskPublic;
  key: MathSurfaceAnswerKey;
}

const integerTicks = (min: number, max: number): string[] =>
  Array.from({ length: max - min + 1 }, (_, i) => String(min + i));

/* ----------------------------- The catalogue ---------------------------- */

const TASKS: readonly MathSurfaceTaskEntry[] = [
  {
    public: {
      taskId: "math.k2.add-within-10",
      version: 1,
      band: "K-2",
      title: "Adding on the number line",
      problem: "What is 3 + 4?",
      ticks: integerTicks(0, 10),
      line: { min: 0, max: 10, step: "1" },
      responseModes: ["tick", "expression"],
      acceptedForms: ["integer"],
      hint: "Start at 3 and hop 4 to the right.",
    },
    // Exact: "7", "7.0" and "14/2" equal 7; "7.4" does not (no rounding on a whole-number task).
    key: { value: 7 },
  },
  {
    // The original fraction number-line task — now ONLY for the 3-5 band.
    public: {
      taskId: "math.35.fraction-line",
      version: 1,
      band: "3-5",
      title: "Fractions on the number line",
      problem: "What is 2/3 − 1/6?",
      ticks: ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"],
      line: { min: 0, max: 1, step: "1/6" },
      responseModes: ["tick", "expression"],
      acceptedForms: ["fraction", "decimal", "mixed"],
      hint: "Tap where the answer lands, or type it. Equivalent fractions count.",
    },
    // 1/2: any equivalent rational form (2/4, 3/6, 0.5) is accepted exactly.
    key: { value: 1 / 2 },
  },
  {
    public: {
      taskId: "math.68.integer-line",
      version: 1,
      band: "6-8",
      title: "Integers on the number line",
      problem: "What is −3 + 5?",
      ticks: integerTicks(-5, 5),
      line: { min: -5, max: 5, step: "1" },
      responseModes: ["tick", "expression"],
      acceptedForms: ["integer", "decimal"],
      hint: "Start at −3 and move 5 to the right.",
    },
    key: { value: 2 },
  },
  {
    public: {
      taskId: "math.912.linear-equation",
      version: 1,
      band: "9-12",
      title: "Solving a one-step equation",
      problem: "Solve for x: 2x = 6",
      ticks: integerTicks(0, 6),
      line: { min: 0, max: 6, step: "1" },
      responseModes: ["tick", "expression"],
      acceptedForms: ["integer", "decimal", "fraction"],
      hint: "Divide both sides by 2, then mark x on the line.",
    },
    key: { value: 3 },
  },
];

// The catalogue is authored content (frozen, versioned source), not a runtime
// store: nothing is written to it, and learner state lives in Postgres
// (math_surface_attempts / math_surface_artifacts via the routes).
const versionsOf = (taskId: string): readonly MathSurfaceTaskEntry[] => TASKS.filter((e) => e.public.taskId === taskId);

/** The current (highest) version of a task id, or null for an unknown id. */
export function currentTaskVersion(taskId: string): number | null {
  const list = versionsOf(taskId);
  if (list.length === 0) return null;
  return Math.max(...list.map((e) => e.public.version));
}

function entryFor(taskId: string, version: number): MathSurfaceTaskEntry | null {
  return versionsOf(taskId).find((e) => e.public.version === version) ?? null;
}

/** Public projection of (taskId, version), or null when the pair is not in the catalogue. */
export function publicTask(taskId: string, version: number): MathSurfaceTaskPublic | null {
  const entry = entryFor(taskId, version);
  return entry ? structuredClone(entry.public) : null;
}

/** The current task for a band (every band has exactly one served task today). */
export function currentTaskForBand(band: MathSurfaceBand): MathSurfaceTaskPublic {
  const candidates = TASKS.filter((e) => e.public.band === band);
  const latest = candidates.reduce((best, e) => (e.public.version > best.public.version ? e : best), candidates[0]!);
  return structuredClone(latest.public);
}

/** Whether (taskId, version) is a served catalogue entry (the launch allowlist). */
export function isAllowlistedTask(taskId: unknown, version: unknown): boolean {
  return typeof taskId === "string" && typeof version === "number" && Number.isInteger(version) && entryFor(taskId, version) !== null;
}

/* ------------------------------ Band routing ---------------------------- */

/**
 * Operational grade band ("K", "3", "11", "PreK"…) → served task band.
 * Unknown / unparseable → null (callers refuse honestly rather than default).
 */
export function taskBandForGrade(grade: string | null | undefined): MathSurfaceBand | null {
  if (grade === null || grade === undefined) return null;
  // normalizeGradeBand floors every PreK spelling to K (the catalogue's lowest band).
  const normalized = normalizeGradeBand(String(grade));
  if (!normalized) return null;
  return gradeBandGroupOf(normalized);
}

/** Age-appropriate presentation register from the learner's presentation grade (enrolled/target). */
export function presentationRegisterForGrade(grade: string | null | undefined): PresentationRegister {
  const band = taskBandForGrade(grade);
  switch (band) {
    case "K-2":
      return "early";
    case "3-5":
      return "elementary";
    case "6-8":
      return "middle";
    case "9-12":
      return "secondary";
    default:
      return "elementary";
  }
}

/* -------------------------------- Scoring ------------------------------- */

export type MathSurfaceVerdict = "correct" | "incorrect" | "unreadable";
export type MathSurfaceResponseForm = "tick" | "integer" | "decimal" | "fraction" | "mixed" | "unreadable";

export interface MathSurfaceScore {
  verdict: MathSurfaceVerdict;
  /** Evidence persisted with the response — never includes the keyed value. */
  evidence: {
    form: MathSurfaceResponseForm;
    /** The learner's own parsed value (null when unreadable). */
    parsedValue: number | null;
    precision: number | null;
    tolerance: number | null;
    scorerVersion: string;
  };
}

/** Detect the textual form of a typed answer (for evidence; the parser decides the value). */
function responseForm(raw: string): MathSurfaceResponseForm {
  const text = raw.trim().replace(/\s+/g, " ");
  if (/^[+-]?\d{1,9} \d{1,9}\/\d{1,9}$/.test(text)) return "mixed";
  if (/^[+-]?\d{1,9}\/\d{1,9}$/.test(text)) return "fraction";
  if (/^[+-]?\d{1,12}$/.test(text)) return "integer";
  if (/^[+-]?(\d{1,12}\.\d{1,12}|\.\d{1,12})$/.test(text)) return "decimal";
  return "unreadable";
}

/** The learner's response as the route accepts it: a tapped tick label OR a typed expression. */
export interface MathSurfaceResponse {
  tickLabel?: string;
  expr?: string;
}

export function normalizeResponse(raw: unknown): MathSurfaceResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out: MathSurfaceResponse = {};
  if (r.tickLabel !== undefined) {
    if (typeof r.tickLabel !== "string" || r.tickLabel.length > 40) return null;
    out.tickLabel = r.tickLabel;
  }
  if (r.expr !== undefined) {
    if (typeof r.expr !== "string" || r.expr.length > 200) return null;
    out.expr = r.expr;
  }
  if (out.tickLabel === undefined && out.expr === undefined) return null;
  return out;
}

/**
 * Score a response against the catalogue key for (taskId, version). Returns
 * null when the task is unknown. A tapped tick must be one of the task's
 * tick labels; a typed expression is read by the safe rational parser and
 * compared under the item's precision, so "1/2", "2/4", "3/6", "0.5" and
 * ".5" all equal a keyed 1/2.
 */
export function scoreMathSurfaceResponse(
  taskId: string,
  version: number,
  response: MathSurfaceResponse,
): MathSurfaceScore | null {
  const entry = entryFor(taskId, version);
  if (!entry) return null;
  const key = entry.key as Record<string, unknown> & MathSurfaceAnswerKey;
  const precision = typeof key.precision === "number" ? key.precision : null;
  const tolerance = typeof key.tolerance === "number" ? key.tolerance : null;
  const base = { precision, tolerance, scorerVersion: `${SCORER_VERSION}+${MATH_SURFACE_CATALOGUE_VERSION}` };

  // Normalise unicode minus so "−3" reads as "-3".
  const clean = (s: string) => s.replace(/[−‐-―]/g, "-");

  if (response.tickLabel !== undefined) {
    const label = response.tickLabel;
    if (!entry.public.ticks.includes(label)) {
      return { verdict: "incorrect", evidence: { ...base, form: "tick", parsedValue: parseRationalAnswer(clean(label)) } };
    }
    const value = parseRationalAnswer(clean(label));
    const correct = ratioCellEquals(clean(label), key.value, key);
    return { verdict: correct ? "correct" : "incorrect", evidence: { ...base, form: "tick", parsedValue: value } };
  }

  const expr = clean(response.expr ?? "");
  const form = responseForm(expr);
  const value = parseRationalAnswer(expr);
  if (value === null) {
    return { verdict: "unreadable", evidence: { ...base, form: "unreadable", parsedValue: null } };
  }
  const correct = ratioCellEquals(expr, key.value, key);
  return { verdict: correct ? "correct" : "incorrect", evidence: { ...base, form, parsedValue: value } };
}

/**
 * Guard used by tests and the route: a learner-facing object must never
 * carry a key-like field. Walks the object and returns the offending path.
 */
export function findKeyLeak(obj: unknown, path = "$"): string | null {
  if (!obj || typeof obj !== "object") return null;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const lower = k.toLowerCase();
    if (lower === "key" || lower === "answer" || lower === "answerlabel" || lower === "answerkey" || lower === "correctanswer" || lower === "expected") {
      return `${path}.${k}`;
    }
    const nested = findKeyLeak(v, `${path}.${k}`);
    if (nested) return nested;
  }
  return null;
}
