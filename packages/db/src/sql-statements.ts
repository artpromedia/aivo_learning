/**
 * Pure SQL statement splitter shared by the migrate-down runner and the
 * migration tests (migrate-down.ts runs its main() on import, so anything a
 * test needs from it must live in a side-effect-free module like this one).
 *
 * Split a .down.sql file into individually executable statements
 * (dollar-quote / quote / comment aware) for precise error reporting.
 */
export function splitSqlStatements(sqlText: string): string[] {
  const out: string[] = [];
  let cur = "";
  let i = 0;
  const n = sqlText.length;
  type State = null | "sq" | "dq" | "line" | "block" | { dollar: string };
  let state: State = null;
  while (i < n) {
    const ch = sqlText[i];
    const two = sqlText.slice(i, i + 2);
    if (state === null) {
      if (ch === "'") state = "sq";
      else if (ch === '"') state = "dq";
      else if (two === "--") state = "line";
      else if (two === "/*") state = "block";
      else if (ch === "$") {
        const m = /^\$[A-Za-z_0-9]*\$/.exec(sqlText.slice(i));
        if (m) {
          state = { dollar: m[0] };
          cur += m[0];
          i += m[0].length;
          continue;
        }
      } else if (ch === ";") {
        out.push(cur);
        cur = "";
        i++;
        continue;
      }
    } else if (state === "sq") {
      if (ch === "'" && sqlText[i + 1] === "'") {
        cur += "''";
        i += 2;
        continue;
      }
      if (ch === "'") state = null;
    } else if (state === "dq") {
      if (ch === '"') state = null;
    } else if (state === "line") {
      if (ch === "\n") state = null;
    } else if (state === "block") {
      if (two === "*/") {
        cur += two;
        i += 2;
        state = null;
        continue;
      }
    } else if (typeof state === "object" && state.dollar) {
      if (sqlText.startsWith(state.dollar, i)) {
        cur += state.dollar;
        i += state.dollar.length;
        state = null;
        continue;
      }
    }
    cur += ch;
    i++;
  }
  out.push(cur);
  // keep only statements with actual SQL (not pure comments/whitespace)
  return out
    .map((s) => s.trim())
    .filter((s) =>
      s
        .replace(/--[^\n]*/g, "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .trim()
        .length > 0
    );
}
