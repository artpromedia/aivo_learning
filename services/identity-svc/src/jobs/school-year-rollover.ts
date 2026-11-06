/**
 * New-school-year job entry point (see ../lib/school-year-rollover.ts).
 *
 *   node dist/jobs/school-year-rollover.js [--apply] [--tenant <uuid>] [--json]
 *   pnpm --filter @aivo/identity-svc run rollover:school-year -- [--apply] …
 *
 * Dry run by default: prints the plan and writes nothing. `--apply` writes
 * (one transaction per learner; a rerun in the same school year is a
 * no-op). `--today YYYY-MM-DD` previews another day and is refused with
 * `--apply`. The school year starts on AIVO_SCHOOL_YEAR_START (MM-DD,
 * default 08-01). The output names learners by id only: no names and no
 * dates of birth.
 *
 * Exit codes: 0 done, 1 some learners failed to write, 2 configuration or
 * database error.
 */
import { pathToFileURL } from "node:url";
import { createDb } from "@aivo/db";
import { parseSchoolYearStart } from "../lib/learner-grade.js";
import { runSchoolYearRollover, type RolloverResult } from "../lib/school-year-rollover.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RolloverCliIo {
  out: (line: string) => void;
  err: (line: string) => void;
  env: NodeJS.ProcessEnv;
  /** Injected in tests; defaults to a connection on DATABASE_URL. */
  db?: any;
}

export function formatRolloverPlan(result: RolloverResult): string[] {
  const lines = [
    `[school-year-rollover] school year ${result.schoolYear} — ${result.apply ? "APPLY" : "DRY RUN (nothing written; pass --apply to write)"}`,
  ];
  for (const item of result.items) {
    const move =
      item.status === "move_up" || item.status === "at_top"
        ? ` ${item.fromGrade} -> ${item.toGrade}${item.gradeOffset !== null ? ` (offset ${item.gradeOffset >= 0 ? "+" : ""}${item.gradeOffset})` : ""}`
        : item.fromGrade !== null
          ? ` grade ${item.fromGrade}`
          : "";
    lines.push(
      `  ${item.status.padEnd(26)} learner ${item.learnerId} tenant ${item.tenantId}${move}` +
        `${item.placedFor ? ` placed for ${item.placedFor}` : ""}${item.error ? ` error ${item.error}` : ""}`,
    );
  }
  lines.push(
    `[school-year-rollover] ${Object.entries(result.counts)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ")} written=${result.written}`,
  );
  return lines;
}

export async function runRolloverCli(argv: string[], io: RolloverCliIo): Promise<number> {
  const apply = argv.includes("--apply");
  const json = argv.includes("--json");
  const tenantAt = argv.indexOf("--tenant");
  const tenantId = tenantAt >= 0 ? argv[tenantAt + 1] : undefined;
  const todayAt = argv.indexOf("--today");
  const today = todayAt >= 0 ? argv[todayAt + 1] : undefined;
  if (tenantId !== undefined && !UUID_RE.test(tenantId)) {
    io.err("[school-year-rollover] --tenant needs a tenant id (uuid)");
    return 2;
  }
  if (today !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    io.err("[school-year-rollover] --today needs YYYY-MM-DD");
    return 2;
  }
  if (today !== undefined && apply) {
    io.err("[school-year-rollover] --today previews a plan; it cannot be combined with --apply");
    return 2;
  }
  const schoolYearStart = parseSchoolYearStart(io.env.AIVO_SCHOOL_YEAR_START);
  if (!schoolYearStart) {
    io.err("[school-year-rollover] AIVO_SCHOOL_YEAR_START must be MM-DD (for example 08-01)");
    return 2;
  }
  let db = io.db;
  let owned = false;
  if (!db) {
    if (!io.env.DATABASE_URL) {
      io.err("[school-year-rollover] DATABASE_URL is not set");
      return 2;
    }
    db = createDb(io.env.DATABASE_URL);
    owned = true;
  }
  try {
    const result = await runSchoolYearRollover(db, {
      apply,
      schoolYearStart,
      today,
      tenantId,
      webBaseUrl: io.env.WEB_BASE_URL,
    });
    if (json) io.out(JSON.stringify(result));
    else for (const line of formatRolloverPlan(result)) io.out(line);
    return result.counts.failed > 0 ? 1 : 0;
  } catch (err: any) {
    io.err(`[school-year-rollover] failed: ${err?.code ?? err?.name ?? "error"}`);
    return 2;
  } finally {
    if (owned) await db?.$client?.end?.({ timeout: 5 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runRolloverCli(process.argv.slice(2), {
    out: (l) => console.log(l),
    err: (l) => console.error(l),
    env: process.env,
  }).then((code) => process.exit(code));
}
