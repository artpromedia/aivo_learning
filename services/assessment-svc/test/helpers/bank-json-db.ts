/**
 * A checked-in bank JSON served through a minimal drizzle-shaped fake, so the
 * no-DB selection tests run the REAL loader + selection code over the real
 * v2 content (no Postgres needed).
 *
 * `bankRowsFromJson` mirrors packages/db/scripts/import-assessment-bank.ts
 * `insertItems` column-for-column (surface default "multiple_choice",
 * per-item calibrationMethod over the bank-level method, irt c default 0,
 * run id from the bank-level calibration block), so a row here is what
 * `SELECT * FROM assessment_bank_items` returns after an import (the DB
 * pinning test proves the loaded items of both are identical).
 *
 * The fake answers the two queries `loadFrozenBank` issues:
 *   versions: select().from(versions).where(...).orderBy(...) — rows returned
 *             in LEXICAL-descending `version` order, exactly what the SQL
 *             `ORDER BY version DESC` on the varchar column returns, so a test
 *             can prove the loader does not trust that order;
 *   items:    select().from(items).where(...) — the rows of the version whose
 *             `id` the loader read last.
 *
 * Lives under test/helpers/, outside the `test/*.test.ts` glob.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assessmentBankItems, assessmentBankVersions } from "@aivo/db";

export interface BankJson {
  bankId: string;
  version: string;
  calibration?: { method?: string; runId?: string };
  items: Array<Record<string, any>>;
}

const here = path.dirname(fileURLToPath(import.meta.url));

/** The checked-in bank JSON (`assessment-bank-v2.json` by default). */
export function readBankJson(file = "assessment-bank-v2.json"): BankJson {
  return JSON.parse(readFileSync(path.resolve(here, "../../../../packages/item-bank/data", file), "utf8"));
}

/** Rows as the importer writes them (see file header). */
export function bankRowsFromJson(bank: BankJson): Array<Record<string, any>> {
  const calibration = bank.calibration ?? {};
  return bank.items.map((item) => ({
    itemKey: item.itemKey,
    subject: item.subject,
    skillId: item.skillId,
    gradeBand: item.gradeBand ?? null,
    standardCode: item.standardCode ?? null,
    surface: item.surface ?? "multiple_choice",
    prompt: item.prompt,
    choices: item.choices,
    answerKey: item.answerKey,
    hints: item.hints ?? [],
    modalities: item.modalities ?? [],
    lightReading: Boolean(item.lightReading),
    irtA: item.irt.a,
    irtB: item.irt.b,
    irtC: item.irt.c ?? 0,
    calibrationMethod: item.calibrationMethod ?? calibration.method ?? "authored",
    calibrationSampleSize: item.calibrationSampleSize ?? 0,
    calibrationRunId: calibration.runId ?? null,
  }));
}

export interface FakeVersion {
  id: string;
  version: string;
  reviewState: string;
  frozen?: boolean;
  contentHash?: string;
}

/** Records what the fake served, for assertions on which version was loaded. */
export interface BankFakeDb {
  db: any;
  itemQueries: string[];
  versionQueries: number;
}

export function fakeBankDb(versions: FakeVersion[], itemsByVersionId: Record<string, any[]>): BankFakeDb {
  let lastVersionId = "";
  const state: BankFakeDb = { db: null, itemQueries: [], versionQueries: 0 };
  const rows = versions.map((v) => ({
    get id() {
      lastVersionId = v.id;
      return v.id;
    },
    version: v.version,
    reviewState: v.reviewState,
    frozen: v.frozen ?? true,
    contentHash: v.contentHash ?? `sha256:${v.id}`,
  }));
  state.db = {
    select() {
      return {
        from(table: unknown) {
          if (table === assessmentBankVersions) {
            return {
              where() {
                return {
                  orderBy() {
                    state.versionQueries += 1;
                    // varchar ORDER BY version DESC: lexical, NOT semver.
                    return Promise.resolve([...rows].sort((a, b) => (a.version < b.version ? 1 : -1)));
                  },
                };
              },
            };
          }
          if (table === assessmentBankItems) {
            return {
              where() {
                state.itemQueries.push(lastVersionId);
                return Promise.resolve(itemsByVersionId[lastVersionId] ?? []);
              },
            };
          }
          throw new Error("unexpected table");
        },
      };
    },
  };
  return state;
}
