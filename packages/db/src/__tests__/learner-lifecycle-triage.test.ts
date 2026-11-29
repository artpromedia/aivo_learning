import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test, expect } from "vitest";
import { LEARNER_LIFECYCLE_INVENTORY } from "../learner-lifecycle-inventory.js";

/**
 * CC-3 phase 1 (E2E-06). The triage in docs/e2e-closure/cc-3-lifecycle-triage.csv
 * must cover exactly the inventory rows that are still `review_required`, so it
 * cannot go stale without a failing test:
 *  - a new learner-keyed table added as `review_required` needs a triage row;
 *  - a row that gets a real owner in the inventory must leave the triage.
 *
 * To fix a failure: edit packages/db/scripts/learner-lifecycle-triage.judgments.json,
 * then run `pnpm --filter @aivo/db run triage:lifecycle`.
 *
 * This test proves coverage only. It does not prove that any export or erase
 * handler exists, and it does not check the proposals themselves.
 */
const CSV_URL = new URL("../../../../docs/e2e-closure/cc-3-lifecycle-triage.csv", import.meta.url);
const JUDGMENTS_URL = new URL("../../scripts/learner-lifecycle-triage.judgments.json", import.meta.url);

const REQUIRED_COLUMNS = [
  "export_name",
  "sql_table",
  "learner_key_columns",
  "writers",
  "holds_personal_data",
  "derived",
  "populated_evidence",
  "proposed_owner",
  "proposed_action",
  "decision_needed",
  "confidence",
  "phase2_group",
];
const ACTIONS = [
  "export+erase",
  "erase only",
  "anonymize",
  "retain with a stated legal basis",
  "decision needed",
];

/** RFC 4180 reader: quoted cells may hold commas, quotes ("") and newlines. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function triageRows(): Array<Record<string, string>> {
  const [header, ...body] = parseCsv(readFileSync(fileURLToPath(CSV_URL), "utf8"));
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

const reviewRequired = LEARNER_LIFECYCLE_INVENTORY.filter(
  ([, , , disposition]) => disposition === "review_required",
);

test("CC-3 the lifecycle triage covers exactly the review_required inventory rows", () => {
  const rows = triageRows();
  expect(rows.map((r) => [r.export_name, r.sql_table, r.learner_key_columns])).toEqual(
    reviewRequired.map(([key, name, columns]) => [key, name, columns.join(" ")]),
  );
  const judgments = JSON.parse(readFileSync(fileURLToPath(JUDGMENTS_URL), "utf8")) as Record<string, unknown>;
  expect(Object.keys(judgments).sort()).toEqual(reviewRequired.map(([key]) => key as string).sort());
});

test("CC-3 every triage row carries an owner, a known action and, where a decision gates it, the question", () => {
  const rows = triageRows();
  expect(rows.length).toBeGreaterThan(0);
  for (const column of REQUIRED_COLUMNS) expect(Object.keys(rows[0]), column).toContain(column);
  for (const r of rows) {
    const where = r.export_name;
    expect(r.proposed_owner.trim(), where).not.toBe("");
    expect(ACTIONS, where).toContain(r.proposed_action);
    expect(r.holds_personal_data, where).toMatch(/^(yes|no|unclear): \S/);
    expect(["yes", "no"], where).toContain(r.derived);
    expect(["verified", "inferred"], where).toContain(r.confidence);
    expect(r.phase2_group, where).toMatch(/^CC-3[A-J] /);
    expect(r.populated_evidence.trim(), where).not.toBe("");
    if (r.proposed_action === "decision needed") expect(r.decision_needed.trim(), where).not.toBe("");
    // A stated basis is the point of this action: the row must say where it is stated.
    if (r.proposed_action === "retain with a stated legal basis") expect(r.note, where).toMatch(/Stated basis: /);
  }
});
