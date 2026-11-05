/**
 * Grade-placement backfill report (read-only by default).
 *
 *   pnpm --filter @aivo/identity-svc run report:grade-backfill
 *   pnpm --filter @aivo/identity-svc run report:grade-backfill -- --apply-markers
 *
 * Reads DATABASE_URL (identity-svc) and, for the legacy_band / legacy_default
 * evidence, the web BFF's own database (WEB_DATABASE_URL or
 * --web-database-url <url>). Options: --tenant <uuid>, --ids (list learner
 * ids per section), --json, --apply-markers (sets grade_source legacy_band /
 * legacy_default where it is NULL and the grade is unchanged since the
 * audited creation; audited per learner). Runs on the database before and
 * after migration 0382. Never prints a date of birth or a name.
 *
 * Exit codes: 0 done, 2 configuration or database error.
 */
import { createDb } from "@aivo/db";
import { applyGradeSourceMarkers, buildBackfillReport, formatBackfillReport } from "../src/lib/grade-backfill.js";

export async function runBackfillCli(
  argv: string[],
  io: { out: (l: string) => void; err: (l: string) => void; env: NodeJS.ProcessEnv; db?: any; webDb?: any },
): Promise<number> {
  const at = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const apply = argv.includes("--apply-markers");
  const tenantId = at("--tenant");
  if (tenantId !== undefined && !/^[0-9a-f-]{36}$/i.test(tenantId)) {
    io.err("[grade-backfill] --tenant needs a tenant id (uuid)");
    return 2;
  }
  const webUrl = at("--web-database-url") ?? io.env.WEB_DATABASE_URL;
  let db = io.db;
  let webDb = io.webDb;
  const owned: any[] = [];
  try {
    if (!db) {
      if (!io.env.DATABASE_URL) {
        io.err("[grade-backfill] DATABASE_URL is not set");
        return 2;
      }
      db = createDb(io.env.DATABASE_URL);
      owned.push(db);
    }
    if (!webDb && webUrl) {
      webDb = createDb(webUrl);
      owned.push(webDb);
    }
    const report = await buildBackfillReport(db, { webDb, tenantId });
    if (argv.includes("--json")) io.out(JSON.stringify(report));
    else for (const line of formatBackfillReport(report, { ids: argv.includes("--ids") })) io.out(line);
    if (!apply) {
      io.out("[grade-backfill] dry run: nothing written (pass --apply-markers to set legacy_band / legacy_default)");
      return 0;
    }
    if (!report.shape.hasGradeSource) {
      io.err("[grade-backfill] --apply-markers needs migration 0382 (grade_source column) first");
      return 2;
    }
    const { marked } = await applyGradeSourceMarkers(db, report);
    io.out(`[grade-backfill] marked ${marked} learner(s)`);
    return 0;
  } catch (err: any) {
    io.err(`[grade-backfill] failed: ${err?.code ?? err?.name ?? "error"}`);
    return 2;
  } finally {
    for (const d of owned) await d?.$client?.end?.({ timeout: 5 });
  }
}

if (process.argv[1] && /grade-backfill-report\.[cm]?[jt]s$/.test(process.argv[1])) {
  runBackfillCli(process.argv.slice(2), {
    out: (l) => console.log(l),
    err: (l) => console.error(l),
    env: process.env,
  }).then((code) => process.exit(code));
}
