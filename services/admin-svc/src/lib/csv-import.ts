/**
 * Generic CSV import core for enterprise bulk provisioning (§15).
 *
 * The learner import has its own COPPA/grade-specific validator
 * (@aivo/learner-import). Schools and teachers are simpler entities, so this
 * config-driven validator covers both: declare a field spec (required, aliases,
 * email/enum checks) and get header auto-detection, per-row issue reporting,
 * normalized rows, an error-report CSV, and a template — the same preview →
 * validate → run contract the learner wizard uses. Parsing is reused from
 * @aivo/learner-import so every surface agrees on CSV semantics.
 */
import { parseCsv, toCsv } from "@aivo/learner-import";

export interface FieldSpec {
  key: string;
  required?: boolean;
  aliases?: string[];
  /** Validate as an email address when present. */
  email?: boolean;
  /** Allowed (lowercased) values when present. */
  enum?: readonly string[];
  maxLen?: number;
}

export type IssueLevel = "error" | "warning";

export interface RowIssue {
  rowNumber: number;
  lineNumber?: number;
  field: string;
  level: IssueLevel;
  code: string;
  message: string;
}

export interface EntityValidationResult {
  mapping: Record<string, number>;
  missingColumns: string[];
  valid: Array<Record<string, string>>;
  issues: RowIssue[];
  summary: { totalRows: number; validRows: number; errorRows: number; warningRows: number };
}

const normalizeHeader = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, "");
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function detectMapping(header: string[], specs: FieldSpec[]): Record<string, number> {
  const normalized = header.map(normalizeHeader);
  const mapping: Record<string, number> = {};
  for (const spec of specs) {
    const aliases = (spec.aliases ?? []).map(normalizeHeader);
    let idx = normalized.indexOf(normalizeHeader(spec.key));
    if (idx === -1) idx = normalized.findIndex((h) => aliases.includes(h));
    if (idx !== -1) mapping[spec.key] = idx;
  }
  return mapping;
}

/** Validate raw CSV text against a field spec. Pure + deterministic. */
export function validateEntityCsv(
  text: string,
  specs: FieldSpec[],
  overrides?: Record<string, number>,
): EntityValidationResult {
  const parsed = parseCsv(text);
  const mapping = { ...detectMapping(parsed.header, specs), ...(overrides ?? {}) };
  const required = specs.filter((s) => s.required).map((s) => s.key);
  const missingColumns = required.filter((k) => mapping[k] === undefined);

  const issues: RowIssue[] = [];
  const valid: Array<Record<string, string>> = [];
  const rowsWithError = new Set<number>();
  const rowsWithWarning = new Set<number>();

  const cell = (row: string[], key: string): string => {
    const idx = mapping[key];
    return idx === undefined ? "" : (row[idx] ?? "").trim();
  };

  parsed.rows.forEach((row, i) => {
    const rowNumber = i + 1;
    const lineNumber = parsed.rowLineNumbers[i];
    const add = (field: string, level: IssueLevel, code: string, message: string) => {
      issues.push({ rowNumber, lineNumber, field, level, code, message });
      (level === "error" ? rowsWithError : rowsWithWarning).add(rowNumber);
    };

    for (const spec of specs) {
      if (mapping[spec.key] === undefined) continue;
      const value = cell(row, spec.key);
      if (spec.required && value === "") {
        add(spec.key, "error", "required_missing", `Missing required ${spec.key}`);
        continue;
      }
      if (value === "") continue;
      if (spec.email && !EMAIL_RE.test(value)) {
        add(spec.key, "error", "email_invalid", `Invalid email "${value}"`);
      }
      if (spec.enum && !spec.enum.includes(value.toLowerCase())) {
        add(spec.key, "error", "enum_invalid", `${spec.key} "${value}" must be one of: ${spec.enum.join(", ")}`);
      }
      if (spec.maxLen && value.length > spec.maxLen) {
        add(spec.key, "error", "too_long", `${spec.key} exceeds ${spec.maxLen} characters`);
      }
    }

    if (!rowsWithError.has(rowNumber) && missingColumns.length === 0) {
      const obj: Record<string, string> = {};
      for (const spec of specs) obj[spec.key] = cell(row, spec.key);
      valid.push(obj);
    }
  });

  return {
    mapping,
    missingColumns,
    valid,
    issues,
    summary: {
      totalRows: parsed.rows.length,
      validRows: valid.length,
      errorRows: rowsWithError.size,
      warningRows: rowsWithWarning.size,
    },
  };
}

/** Original rows that had issues, plus a trailing `_issues` column. */
export function entityErrorReportCsv(text: string, result: EntityValidationResult): string {
  const parsed = parseCsv(text);
  const byRow = new Map<number, RowIssue[]>();
  for (const issue of result.issues) {
    const list = byRow.get(issue.rowNumber) ?? [];
    list.push(issue);
    byRow.set(issue.rowNumber, list);
  }
  const header = [...parsed.header, "_row", "_issues"];
  const rows: string[][] = [];
  for (const [rowNumber, list] of [...byRow.entries()].sort((a, b) => a[0] - b[0])) {
    const source = parsed.rows[rowNumber - 1] ?? [];
    const summary = list.map((x) => `${x.level.toUpperCase()}:${x.field}:${x.message}`).join(" | ");
    rows.push([...source, String(rowNumber), summary]);
  }
  return toCsv(header, rows);
}

/** A header-only template CSV from a field spec. */
export function entityTemplateCsv(specs: FieldSpec[]): string {
  return toCsv(specs.map((s) => s.key), []);
}
