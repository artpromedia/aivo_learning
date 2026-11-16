#!/usr/bin/env tsx
/**
 * K12-7 — Field calibration CLI for `assessment-bank-v3`.
 *
 * Reads real completed `adaptive_baseline_sessions` and
 * `baseline_item_response_logs` rows from PostgreSQL (`DATABASE_URL`), runs
 * `@aivo/item-bank` `fitBankItemsMle` with `minSampleSize >= 30`, and refuses
 * every item with fewer than 30 usable responses.
 *
 * Never invents responses or parameters. With no v3 responses in the database,
 * honestly reports `fieldCalibratedCount: 0` and `insufficientCount: 18810`.
 *
 * Usage:
 *   DATABASE_URL=postgres://... pnpm --filter @aivo/assessment-svc exec tsx scripts/calibrate-v3-items.ts [--json] [--min-sample 30]
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import {
  adaptiveBaselineSessions,
  baselineItemResponseLogs,
  createDb,
} from "@aivo/db";
import { DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE } from "@aivo/item-bank";
import {
  calibrateV3ItemsFromDbRows,
  type V3CalibrationCatalogItem,
} from "../src/services/v3-field-calibration.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const DEFAULT_CALIBRATION_DIR = join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v3-calibration");
const DEFAULT_BANK_DIR = join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v3");

function loadCatalog(calibrationDir: string, bankDir: string): V3CalibrationCatalogItem[] {
  const index = JSON.parse(readFileSync(join(calibrationDir, "calibration.json"), "utf8")) as {
    shards: Array<{ subject: string; file: string }>;
  };
  const skillByKey = new Map<string, string>();
  for (const name of readdirSync(bankDir)) {
    if (!name.endsWith(".json") || name === "bank.json") continue;
    const shard = JSON.parse(readFileSync(join(bankDir, name), "utf8")) as {
      items: Array<{ itemKey: string; skillId: string }>;
    };
    for (const it of shard.items) skillByKey.set(it.itemKey, it.skillId);
  }
  const out: V3CalibrationCatalogItem[] = [];
  for (const shardInfo of index.shards) {
    const shard = JSON.parse(readFileSync(join(calibrationDir, shardInfo.file), "utf8")) as {
      entries: Array<{
        itemKey: string;
        subject: string;
        responseKind: "multiple_choice" | "constructed";
        irt: { a: number; b: number; c: number };
      }>;
    };
    for (const entry of shard.entries) {
      out.push({
        itemKey: entry.itemKey,
        subject: entry.subject,
        skillId: skillByKey.get(entry.itemKey) ?? entry.itemKey,
        responseKind: entry.responseKind,
        irt: entry.irt,
      });
    }
  }
  return out;
}

function parseArgs(argv: readonly string[]) {
  let json = false;
  let minSampleSize = DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE;
  let calibrationDir = DEFAULT_CALIBRATION_DIR;
  let bankDir = DEFAULT_BANK_DIR;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") json = true;
    else if (arg === "--min-sample") {
      minSampleSize = Number(argv[++i]);
      if (!Number.isInteger(minSampleSize) || minSampleSize < DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE) {
        throw new Error(`--min-sample must be an integer >= ${DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE}`);
      }
    } else if (arg === "--calibration") {
      calibrationDir = resolve(argv[++i]);
    } else if (arg === "--bank") {
      bankDir = resolve(argv[++i]);
    } else {
      throw new Error(`unknown argument ${arg}`);
    }
  }
  return { json, minSampleSize, calibrationDir, bankDir };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required");
    process.exitCode = 1;
    return;
  }
  if (!existsSync(join(opts.calibrationDir, "calibration.json"))) {
    console.error(`calibration index missing at ${opts.calibrationDir}`);
    process.exitCode = 1;
    return;
  }

  const catalog = loadCatalog(opts.calibrationDir, opts.bankDir);
  const db = createDb(databaseUrl);

  const sessions = await db
    .select({
      id: adaptiveBaselineSessions.id,
      status: adaptiveBaselineSessions.status,
      state: adaptiveBaselineSessions.state,
    })
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.status, "completed"));

  const responseLogs = await db
    .select({
      itemKey: baselineItemResponseLogs.itemKey,
      correct: baselineItemResponseLogs.correct,
      skipped: baselineItemResponseLogs.skipped,
      thetaBefore: baselineItemResponseLogs.thetaBefore,
    })
    .from(baselineItemResponseLogs);

  const report = calibrateV3ItemsFromDbRows({
    catalog,
    sessions,
    responseLogs,
    minSampleSize: opts.minSampleSize,
  });

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `assessment-bank-v3 field calibration (minSampleSize=${report.minSampleSize}):\n` +
        `  completed baseline sessions inspected : ${report.sessionsInspected} (${report.v3SessionsUsed} for assessment-bank-v3)\n` +
        `  response log rows inspected           : ${report.responseLogsInspected} (${report.v3ResponseLogsMatched} matching v3 itemKeys)\n` +
        `  usable observations collected         : ${report.observationsCollected}\n` +
        `  total v3 items                        : ${report.itemsTotal}\n` +
        `  field-calibrated items                : ${report.fieldCalibratedCount}\n` +
        `  refused (< ${report.minSampleSize} usable responses)   : ${report.insufficientCount}`,
    );
  }
}

await main();
