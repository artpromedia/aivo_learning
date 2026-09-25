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
 * inventory test proves the digest of both is identical).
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
import { inventoryItemsFromBankJson } from "../../src/services/bank-inventory.js";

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

/**
 * Rows as the importer writes them — the bank inventory's own mapping
 * (`inventoryItemsFromBankJson`), so tests and the offline inventory can
 * never disagree about what an imported row holds.
 */
export function bankRowsFromJson(bank: BankJson): Array<Record<string, any>> {
  return inventoryItemsFromBankJson(bank) as unknown as Array<Record<string, any>>;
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
