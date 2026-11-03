#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PATTERN_COVERAGE } from "../packages/content-pack/src/pattern-coverage.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || i === text.length - 1) && !quoted) {
      if (i === text.length - 1 && char !== "\n") field += char;
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  return rows;
}

let report;
try {
  const docs = read("docs/subject-screens/pattern-library.md");
  const csvRows = parseCsv(read("docs/subject-screens/coverage-matrix.csv"));
  const header = csvRows[0] ?? [];
  const patternColumn = header.indexOf("pattern ID");
  const rows = csvRows.slice(1);
  const entries = PATTERN_COVERAGE.map((entry) => {
    const missingPaths = [...(entry.web ?? []), ...(entry.native ?? []), ...entry.tests]
      .filter((relative) => !fs.existsSync(path.join(root, relative)));
    const docPresent = new RegExp(`\\b${entry.id}\\b`).test(docs);
    const matrixRows = rows
      .filter((values) => (values[patternColumn] ?? "").split(";").map((id) => id.trim()).includes(entry.id))
      .map((values) => ({ subject: values[0], band: values[3] }));
    return {
      ...entry,
      docsPresent: docPresent,
      matrixRowCount: matrixRows.length,
      subjectBands: matrixRows,
      gaps: [
        ...(docPresent ? [] : ["missing from pattern-library.md"]),
        ...(matrixRows.length ? [] : ["missing from coverage-matrix.csv"]),
        ...missingPaths.map((relative) => `missing path: ${relative}`),
      ],
    };
  });
  const pairs = new Set(entries.flatMap(({ subjectBands }) => subjectBands.map(({ subject, band }) => `${subject}×${band}`)));
  const gaps = entries.flatMap((entry) => entry.gaps.map((gap) => ({ id: entry.id, gap })));
  report = { patternCount: entries.length, subjectBandCount: pairs.size, gapCount: gaps.length, patterns: entries, gaps };
} catch (error) {
  report = { patternCount: 0, subjectBandCount: 0, gapCount: 1, patterns: [], gaps: [{ error: String(error) }] };
}

if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`Subject-screen coverage: ${report.patternCount} patterns; ${report.subjectBandCount} subject×band pairs; ${report.gapCount} gaps`);
  for (const pattern of report.patterns) {
    console.log(`${pattern.id} [${pattern.status}] ${pattern.name}: ${pattern.subjects.join(", ")}; ${pattern.bands.join(", ")}${pattern.gaps.length ? ` — ${pattern.gaps.join("; ")}` : ""}`);
  }
  for (const gap of report.gaps.filter((entry) => entry.error)) console.log(`Report error: ${gap.error}`);
}
