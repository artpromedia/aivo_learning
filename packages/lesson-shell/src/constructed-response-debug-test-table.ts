/**
 * constructed-response/v1: the Grade 8 debugging test table (`csta.2-AP-17`).
 *
 * The objective asks for a learner-created test table: "Creates a test table
 * with ordinary and boundary inputs, expected results, and actual results
 * for a supplied program", then "Uses a failing test and an execution trace
 * to identify the responsible instruction or assumption". A selection cannot
 * show either. This definition reads the table the learner designed and the
 * repair they propose.
 *
 * One definition, four programs. Each program is a short list routine with
 * one boundary defect, held here as the text the lesson prints AND as two
 * pure functions: what the rule expects (`intended`) and what the printed
 * program does (`observed`). The criteria are computed from those, so many
 * different tables are right:
 *   1. `test-inputs`      at least three different inputs, with at least one
 *                         boundary list (no values, or one value) and one
 *                         ordinary list (two or more values);
 *   2. `expected-results` each row's expected result is what the RULE gives
 *                         for that input;
 *   3. `observed-as-reported` each row's third cell agrees with what the
 *                         printed program does for that input;
 *   4. `exposes-defect`   at least one chosen input is one the program gets
 *                         wrong, so the table shows the defect;
 *   5. `repair`           a listed sound repair of the responsible line.
 *
 * WHAT "OBSERVED" IS. The third column is the learner's own report: a hand
 * trace, or a run they made somewhere else. No program is run for this step.
 * The verified execution evidence this codebase has is the assessed-code
 * receipt (`@aivo/security` `parseCodeRunReceipt`), which the runner issues
 * for a learner's PROGRAM against a banked PIXEL-CODE item's declared cases
 * and binds to that item and version. An evidence-form step has no banked
 * item, the learner submits no program, and the cases are the learner's
 * own, so no receipt can exist for it; the practice runner returns no
 * receipt by design. Criterion 3 therefore compares the report with what
 * the program text defines. It is a reading of a report, never a verified
 * result, and its statement says so.
 *
 * WHAT GOES TO REVIEW (never a miss):
 *   - a "next diagnostic step" written in place of a repair, or a repair in
 *     a form that is not listed: whether it is justified is a person's call;
 *   - a cell the reader cannot parse (an input described in words, a result
 *     written as a sentence).
 *
 * Server-held: this module contains accepted values. Never import it from
 * `client.ts`. It imports nothing from `constructed-response-scoring.ts`
 * at run time (types only), because the registry there imports this module.
 */
import { CONSTRUCTED_RESPONSE_CONTRACT_VERSION } from "./constructed-response.js";
import type { ConstructedResponseDefinition, CriterionReading, FormReading } from "./constructed-response-scoring.js";

/** What a routine gives back: a truth value, a number, or a stop with an error. */
export type ProgramResult = boolean | number | "error";

export interface BoundaryProgram {
  formId: string;
  /** Adult-facing name of the definition. */
  title: string;
  /** The rule, as the lesson prints it above the program. Learner-facing. */
  rule: string;
  /** The program, one printed line per entry. Learner-facing. */
  program: readonly string[];
  /** What the rule gives for a list. */
  intended: (list: readonly number[]) => boolean | number;
  /** What the printed program does for a list. Must stay in step with `program`. */
  observed: (list: readonly number[]) => ProgramResult;
  /** The defect, for a reviewer. */
  defect: string;
  /**
   * Repairs, compared after `normalizeCode`. `accept`: each inner list is one
   * sound repair; it is given when every fragment of it appears. `reject`:
   * fragments of a known unsound repair (checked after `accept`).
   */
  repairs: { accept: readonly (readonly string[])[]; reject: readonly string[] };
}

export const DEBUG_TEST_TABLE_ROWS = 5;
/** Finished rows a table needs before it is read. */
export const DEBUG_TEST_TABLE_MIN_ROWS = 3;
/** The basis of the "observed" column on every receipt of this definition. */
export const DEBUG_TEST_TABLE_OBSERVED_BASIS = "learner_report" as const;

/* --------------------------------- Reading -------------------------------- */

type Cell<T> = { status: "blank" } | { status: "ok"; value: T } | { status: "unreadable" };

const tidy = (text: string): string => text.normalize("NFKC").replace(/[−–—]/g, "-").replace(/[`'"“”‘’]/g, "").trim().toLowerCase();

const EMPTY_LIST = /^(\[\s*\]|\(\s*\)|(an |the )?empty( list)?|(a )?list with (no|0|zero) (values|items|numbers|heights|readings|entries)|no (values|items|numbers|entries)|nothing|none)\.?$/;

/** One input cell as a list of numbers: `[]`, `empty list`, `[4]`, `4`, `[2, 5, 9]`, `2 5 9`. */
export function readListCell(text: string): Cell<number[]> {
  const cleaned = tidy(text);
  if (cleaned.length === 0) return { status: "blank" };
  if (EMPTY_LIST.test(cleaned)) return { status: "ok", value: [] };
  const inner = /^\[(.*)\]$/.exec(cleaned)?.[1] ?? /^\((.*)\)$/.exec(cleaned)?.[1] ?? cleaned;
  const tokens = inner.split(/[\s,;]+/).filter((token) => token.length > 0);
  if (tokens.length === 0 || tokens.length > 12 || tokens.some((token) => !/^-?\d+(\.\d+)?$/.test(token))) return { status: "unreadable" };
  return { status: "ok", value: tokens.map(Number) };
}

const ERROR_WORDS = /^((it|the program|this) )?((gives|shows|raises|throws|hits|has|returns|ends in|ends with|stops with) )?(an? )?((index|list index|range|runtime) ?)?(error|errors|crash|crashes|crashed|exception|stops|out of range|out of bounds)( .*)?$/;

/** One result cell: a truth value or a number as the program kind expects, or a stop with an error. */
export function readResultCell(text: string, kind: "boolean" | "number"): Cell<ProgramResult> {
  const cleaned = tidy(text).replace(/[.!]+$/, "");
  if (cleaned.length === 0) return { status: "blank" };
  if (kind === "boolean") {
    if (/^(true|t|yes|y)$/.test(cleaned)) return { status: "ok", value: true };
    if (/^(false|f|no|n)$/.test(cleaned)) return { status: "ok", value: false };
  } else if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return { status: "ok", value: Number(cleaned) };
  }
  // "no error", "not an error": a sentence about an error is not a report of one.
  if (/^(no|not|without|never)\b/.test(cleaned)) return { status: "unreadable" };
  if (/^(indexerror|index error)\b/.test(cleaned) || ERROR_WORDS.test(cleaned)) return { status: "ok", value: "error" };
  return { status: "unreadable" };
}

/** Program text as it is compared: lower case, no spaces, one spelling of minus. */
export function normalizeCode(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[−–—]/g, "-").replace(/\s+/g, "");
}

interface Row {
  /** 1-based, as the learner counts rows. */
  number: number;
  empty: boolean;
  finished: boolean;
  input: Cell<number[]>;
  expected: Cell<ProgramResult>;
  observed: Cell<ProgramResult>;
}

function readRows(reading: FormReading, kind: "boolean" | "number"): Row[] {
  return reading.table("tests").map((cells, index) => {
    const [input = "", expected = "", observed = ""] = cells;
    const filled = [input, expected, observed].filter((cell) => cell.length > 0).length;
    return { number: index + 1, empty: filled === 0, finished: filled === 3, input: readListCell(input), expected: readResultCell(expected, kind), observed: readResultCell(observed, kind) };
  });
}

const same = (a: ProgramResult, b: ProgramResult): boolean => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : a === b);
const isBoundary = (list: readonly number[]): boolean => list.length <= 1;
const rowDetail = (row: Row): string => `row_${row.number}`;

/* -------------------------------- Criteria -------------------------------- */

function kindOf(program: BoundaryProgram): "boolean" | "number" {
  return typeof program.intended([]) === "boolean" ? "boolean" : "number";
}

function readTestInputs(program: BoundaryProgram, reading: FormReading): CriterionReading {
  const rows = readRows(reading, kindOf(program));
  if (rows.every((row) => row.empty)) return { outcome: "blank" };
  if (rows.some((row) => !row.empty && !row.finished)) return { outcome: "blank", detail: "row_unfinished" };
  const finished = rows.filter((row) => row.finished);
  if (finished.length < DEBUG_TEST_TABLE_MIN_ROWS) return { outcome: "blank", detail: "too_few_rows" };
  const lists: number[][] = [];
  for (const row of finished) {
    if (row.input.status !== "ok") return { outcome: "outside_rubric", detail: "unreadable" };
    lists.push(row.input.value);
  }
  if (new Set(lists.map((list) => list.join(","))).size !== lists.length) return { outcome: "not_met", detail: "repeated_input" };
  if (!lists.some(isBoundary)) return { outcome: "not_met", detail: "no_boundary_input" };
  if (!lists.some((list) => !isBoundary(list))) return { outcome: "not_met", detail: "no_ordinary_input" };
  return { outcome: "met" };
}

/** Rows a per-row criterion reads: the finished ones. None: the criterion has nothing to read yet. */
function finishedRows(program: BoundaryProgram, reading: FormReading): Row[] {
  return readRows(reading, kindOf(program)).filter((row) => row.finished);
}

function readColumn(program: BoundaryProgram, reading: FormReading, column: "expected" | "observed"): CriterionReading {
  const rows = finishedRows(program, reading);
  if (rows.length === 0) return { outcome: "blank" };
  let unread = false;
  for (const row of rows) {
    const cell = row[column];
    if (row.input.status !== "ok" || cell.status !== "ok") {
      unread = true;
      continue;
    }
    const truth = column === "expected" ? program.intended(row.input.value) : program.observed(row.input.value);
    if (!same(cell.value, truth)) return { outcome: "not_met", detail: rowDetail(row) };
  }
  return unread ? { outcome: "outside_rubric", detail: "unreadable" } : { outcome: "met" };
}

function readExposesDefect(program: BoundaryProgram, reading: FormReading): CriterionReading {
  const rows = finishedRows(program, reading);
  if (rows.length === 0) return { outcome: "blank" };
  const readable = rows.flatMap((row) => (row.input.status === "ok" ? [row.input.value] : []));
  if (readable.some((list) => !same(program.intended(list), program.observed(list)))) return { outcome: "met" };
  return readable.length < rows.length ? { outcome: "outside_rubric", detail: "unreadable" } : { outcome: "not_met" };
}

/** A line without its keyword and colon, so `while i < len(xs):` and `i < len(xs)` compare equal. */
const lineCore = (normalized: string): string => normalized.replace(/^(while|if)/, "").replace(/:$/, "");

function readRepair(program: BoundaryProgram, reading: FormReading): CriterionReading {
  const typed = normalizeCode(reading.text("repair"));
  if (typed.length === 0) return { outcome: "blank" };
  const reject = program.repairs.reject.map(normalizeCode);
  const matched = program.repairs.accept.map((fragments) => fragments.map(normalizeCode)).filter((fragments) => fragments.every((fragment) => typed.includes(fragment)));
  if (matched.length > 0) {
    // A listed repair written beside a known unsound change is not read as either: a person decides.
    const covered = matched.flat();
    const conflicting = reject.some((fragment) => typed.includes(fragment) && !covered.some((accepted) => accepted.includes(fragment)));
    return conflicting ? { outcome: "outside_rubric", detail: "mixed_repair" } : { outcome: "met" };
  }
  const unchanged = program.program.map((line) => lineCore(normalizeCode(line.replace(/^\s*\d+\s+/, ""))));
  if (unchanged.includes(lineCore(typed))) return { outcome: "not_met", detail: "unchanged_line" };
  if (reject.some((fragment) => typed.includes(fragment))) return { outcome: "not_met" };
  // A next diagnostic step in words, or a repair in a form that is not listed: a person reads it.
  return { outcome: "outside_rubric" };
}

const rowCues = (line: (row: number) => string): Record<string, string> =>
  Object.fromEntries(Array.from({ length: DEBUG_TEST_TABLE_ROWS }, (_, index) => [`row_${index + 1}`, line(index + 1)]));

const listed = (fragments: readonly (readonly string[])[]): string => fragments.map((set) => set.map((f) => `\`${f}\``).join(" with ")).join("; ");

/** The definition for one program. Every variant has the same fields, criteria and cues; only the program differs. */
export function debugTestTableDefinition(program: BoundaryProgram, version = 1): ConstructedResponseDefinition {
  const kind = kindOf(program);
  return {
    contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
    formId: program.formId,
    version,
    title: program.title,
    fields: [
      {
        id: "tests",
        kind: "table",
        label: "Design your test table. Choose at least three input lists, some ordinary and some at the boundary. For each, write the result the rule expects and what the program does when you trace it.",
        rows: DEBUG_TEST_TABLE_ROWS,
        cols: 3,
        columns: ["Input list", "Expected result", "What the program does"],
      },
      {
        id: "repair",
        kind: "text",
        label: "Write the corrected line. If you cannot tell yet, write the next test you would run and what it would show you.",
      },
    ],
    criteria: [
      {
        id: "test-inputs",
        statement: `At least ${DEBUG_TEST_TABLE_MIN_ROWS} finished rows with different input lists, at least one boundary list (no values, or one value) and at least one ordinary list (two or more values). Any such choice is accepted. A row with an empty cell is unfinished; an input that is not a list of numbers is kept for review.`,
        check: { kind: "custom", fieldIds: ["tests"], evaluate: (reading) => readTestInputs(program, reading) },
        cue: "Look again at the inputs you chose for your table.",
        cues: {
          row_unfinished: "One row of your table is not finished yet. Each row needs an input, an expected result and what the program does.",
          too_few_rows: "Your table needs at least three finished rows.",
          repeated_input: "Two rows use the same input. Change one of them to a list that tests something new.",
          no_boundary_input: "Every input you chose is an ordinary list. Add an input at the edge of what the program could be given.",
          no_ordinary_input: "Every input you chose is at the edge. Add an ordinary list with several values.",
        },
      },
      {
        id: "expected-results",
        statement: `Each row's expected result is what the rule gives for that input (a ${kind === "boolean" ? "truth value" : "number"}). Rule as printed: ${program.rule}`,
        check: { kind: "custom", fieldIds: ["tests"], evaluate: (reading) => readColumn(program, reading, "expected") },
        cue: "Check each expected result against the rule.",
        cues: rowCues((row) => `Check the expected result in row ${row}. Use the rule, not the program, to decide what a correct program gives for that input.`),
      },
      {
        id: "observed-as-reported",
        statement: `REPORTED BY THE LEARNER, NOT VERIFIED BY A RUN. Each row's third cell is the learner's own report of what the printed program does for that input (a hand trace, or a run made elsewhere). The report is compared with what the program text defines; no program is run for this step, no execution receipt exists for it, and no receipt presents this column as a verified result. Program as printed: ${program.program.join(" / ")}`,
        check: { kind: "custom", fieldIds: ["tests"], evaluate: (reading) => readColumn(program, reading, "observed") },
        cue: "Trace each row again and check what you wrote for the program.",
        cues: rowCues((row) => `Trace row ${row} again, one line at a time, with that input. Write what the program does, even when that is not what the rule expects.`),
      },
      {
        id: "exposes-defect",
        statement: `At least one chosen input is one the printed program gets differently from the rule, so the table shows the defect. Defect: ${program.defect}`,
        check: { kind: "custom", fieldIds: ["tests"], evaluate: (reading) => readExposesDefect(program, reading) },
        cue: "In every row the program does what the rule expects, so your table has not found the defect yet. Which kinds of input have you not tried?",
      },
      {
        id: "repair",
        statement: `Gives a sound repair of the responsible line. Accepted, in any spacing: ${listed(program.repairs.accept)}. Not met: the unchanged line, or a known unsound repair (${program.repairs.reject.map((f) => `\`${f}\``).join(", ")}). Anything else, including a next diagnostic step written in place of a repair, is kept for review: whether it is justified is an educator's judgement.`,
        check: { kind: "custom", fieldIds: ["repair"], evaluate: (reading) => readRepair(program, reading) },
        cue: "Trace your repair against every row of your table. Does each row now match the rule?",
        cues: { unchanged_line: "That line is the same as in the program. Write the line as it should be after your repair." },
      },
    ],
    review: {
      route: "adult_review",
      reviewerNote:
        "Read (1) a next diagnostic step written in place of a repair: is it a test that would separate the possible causes, with a reason; (2) a repair in a form the list does not hold: trace it on an empty list, a one-value list and an ordinary list; (3) any table cell the reader could not parse. The observed column is the learner's report, not a run.",
    },
  };
}

/* -------------------------------- Programs -------------------------------- */

/** Repairs of a loop that reads `name[i + 1]` while `i` runs to the last position. */
const readsPastEndRepairs = (name: string, fromSecond: readonly string[] | null, unsound: readonly string[]): BoundaryProgram["repairs"] => ({
  accept: [
    [`i < len(${name}) - 1`],
    [`i + 1 < len(${name})`],
    [`i <= len(${name}) - 2`],
    [`len(${name}) - 1 > i`],
    [`len(${name}) > i + 1`],
    // Another strategy: start at the second value and compare each value with the one before it.
    ...(fromSecond ? [["i = 1", ...fromSecond]] : []),
  ],
  reject: [`i <= len(${name})`, `i < len(${name}) + 1`, `i < len(${name}) - 2`, `len(${name}) == 1`, `len(${name}) <= 1`, `len(${name}) < 2`, ...unsound],
});

/** Independent check: a loop that reads one element beyond the end. */
export const HEIGHTS_IN_ORDER: BoundaryProgram = {
  formId: "pixel.debug-test-table",
  title: "Grade 8 debugging: test table and repair for a loop that reads one element beyond the end (heights in order)",
  rule: "Rule: in_order(heights) gives True when each height is less than or equal to the next one. A list with no heights, or with one height, is in order.",
  program: ["1  i = 0", "2  while i < len(heights):", "3      if heights[i] > heights[i + 1]: return False", "4      i = i + 1", "5  return True"],
  intended: (list) => list.every((value, index) => index === 0 || list[index - 1]! <= value),
  observed: (list) => {
    for (let i = 0; i < list.length; i++) {
      if (i + 1 >= list.length) return "error";
      if (list[i]! > list[i + 1]!) return false;
    }
    return true;
  },
  defect: "line 2 lets i reach the last position, so line 3 reads heights[i + 1] one element beyond the end. A list that is in order and has at least one value stops with an error; an empty list and a list that is out of order before its last pair give the right result.",
  repairs: readsPastEndRepairs("heights", ["heights[i - 1] > heights[i]"], ["heights[i] >= heights[i + 1]", "heights[i] < heights[i + 1]"]),
};

/** Transfer: a different boundary defect. The loop starts one position late and never reads the first value. */
export const LOANS_ANY_OVERDUE: BoundaryProgram = {
  formId: "pixel.debug-test-table.transfer",
  title: "Grade 8 debugging transfer: test table and repair for a loop that skips the first element (overdue loans)",
  rule: "Rule: any_overdue(days) gives True when at least one book has been out for more than 14 days. A list with no books gives False.",
  program: ["1  i = 1", "2  while i < len(days):", "3      if days[i] > 14: return True", "4      i = i + 1", "5  return False"],
  intended: (list) => list.some((value) => value > 14),
  observed: (list) => list.slice(1).some((value) => value > 14),
  defect: "line 1 starts at position 1, so the first value is never read. Only a list whose one overdue value is in the first position gives the wrong result.",
  repairs: {
    accept: [["i = 0"], ["days[i - 1] > 14", "i <= len(days)"]],
    reject: ["i = 2", "i = -1", "i <= len(days)", "days[i - 1] > 14", "days[i] >= 14", "days[i] > 13", "len(days) - 1"],
  },
};

/** Reserve recheck: the same defect family as the independent check, a new program. */
export const LEVELS_FIRST_DROP: BoundaryProgram = {
  formId: "pixel.debug-test-table.recheck",
  title: "Grade 8 debugging recheck: test table and repair for a loop that reads one element beyond the end (first drop in river levels)",
  rule: "Rule: first_drop(levels) gives the position of the first reading that is lower than the reading before it. Positions start at 0. When no reading is lower than the one before it, the result is -1.",
  program: ["1  i = 0", "2  while i < len(levels):", "3      if levels[i + 1] < levels[i]: return i + 1", "4      i = i + 1", "5  return -1"],
  intended: (list) => {
    for (let i = 1; i < list.length; i++) if (list[i]! < list[i - 1]!) return i;
    return -1;
  },
  observed: (list) => {
    for (let i = 0; i < list.length; i++) {
      if (i + 1 >= list.length) return "error";
      if (list[i + 1]! < list[i]!) return i + 1;
    }
    return -1;
  },
  defect: "line 2 lets i reach the last position, so line 3 reads levels[i + 1] one element beyond the end. A list with at least one value and no drop stops with an error.",
  // The start-at-the-second-value strategy also changes what is returned; it is not listed, so it goes to review.
  repairs: readsPastEndRepairs("levels", null, ["levels[i + 1] <= levels[i]", "levels[i + 1] > levels[i]"]),
};

/** Reserve delayed form: the same defect family, a third program. */
export const CODES_HAS_REPEAT: BoundaryProgram = {
  formId: "pixel.debug-test-table.delayed",
  title: "Grade 8 debugging delayed check: test table and repair for a loop that reads one element beyond the end (repeated door codes)",
  rule: "Rule: has_repeat(codes) gives True when two codes next to each other are the same. A list with no codes, or with one code, gives False.",
  program: ["1  i = 0", "2  while i < len(codes):", "3      if codes[i] == codes[i + 1]: return True", "4      i = i + 1", "5  return False"],
  intended: (list) => list.some((value, index) => index > 0 && list[index - 1] === value),
  observed: (list) => {
    for (let i = 0; i < list.length; i++) {
      if (i + 1 >= list.length) return "error";
      if (list[i] === list[i + 1]) return true;
    }
    return false;
  },
  defect: "line 2 lets i reach the last position, so line 3 reads codes[i + 1] one element beyond the end. A list with at least one value and no neighbouring repeat stops with an error.",
  repairs: readsPastEndRepairs("codes", ["codes[i - 1] == codes[i]"], ["codes[i] != codes[i + 1]"]),
};

/** What every program's lesson step prints under the program. Learner-facing. */
export const DEBUG_TEST_TABLE_LANGUAGE_NOTE = "Positions start at 0. Reading a position that is not in the list stops the program with an error.";

export const PIXEL_DEBUG_TEST_TABLE = debugTestTableDefinition(HEIGHTS_IN_ORDER);
export const PIXEL_DEBUG_TEST_TABLE_TRANSFER = debugTestTableDefinition(LOANS_ANY_OVERDUE);
export const PIXEL_DEBUG_TEST_TABLE_RECHECK = debugTestTableDefinition(LEVELS_FIRST_DROP);
export const PIXEL_DEBUG_TEST_TABLE_DELAYED = debugTestTableDefinition(CODES_HAS_REPEAT);

/** Every version of the debugging test table a lesson may serve. */
export const DEBUG_TEST_TABLE_DEFINITIONS: readonly ConstructedResponseDefinition[] = [
  PIXEL_DEBUG_TEST_TABLE,
  PIXEL_DEBUG_TEST_TABLE_TRANSFER,
  PIXEL_DEBUG_TEST_TABLE_RECHECK,
  PIXEL_DEBUG_TEST_TABLE_DELAYED,
];

/** The program a registered debugging form is about, for the lesson step that prints it. */
export const DEBUG_TEST_TABLE_PROGRAMS: Readonly<Record<string, BoundaryProgram>> = Object.fromEntries(
  [HEIGHTS_IN_ORDER, LOANS_ANY_OVERDUE, LEVELS_FIRST_DROP, CODES_HAS_REPEAT].map((program) => [program.formId, program]),
);
