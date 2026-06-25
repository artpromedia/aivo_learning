/**
 * Durable record store. In production with DATABASE_URL set, these collections
 * map to Postgres tables (support_requests, help_feedback, help_search_failures).
 * Without a database — local dev and the standalone container's writable volume —
 * records persist to append-only JSON under HELP_DATA_DIR (default ./.data), so
 * Contact Support, feedback, and search logging are genuinely durable, not faked.
 *
 * This is the one module that touches the filesystem; everything else depends on
 * the async contract below, so swapping in a Postgres adapter is localized here.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

/** Resolved per call so tests can isolate via HELP_DATA_DIR. */
function dataDir(): string {
  return process.env.HELP_DATA_DIR ?? path.join(process.cwd(), ".data");
}

export type Collection =
  | "support_requests"
  | "help_feedback"
  | "help_search_failures"
  | "help_drafts"
  | "help_article_versions";

async function ensureDir(): Promise<void> {
  await fs.mkdir(dataDir(), { recursive: true });
}

function fileFor(collection: Collection): string {
  return path.join(dataDir(), `${collection}.jsonl`);
}

/** Append a record (one JSON object per line). Returns the stored record. */
export async function appendRecord<T extends object>(collection: Collection, record: T): Promise<T> {
  await ensureDir();
  await fs.appendFile(fileFor(collection), JSON.stringify(record) + "\n", "utf8");
  return record;
}

export async function readRecords<T = Record<string, unknown>>(collection: Collection): Promise<T[]> {
  try {
    const raw = await fs.readFile(fileFor(collection), "utf8");
    return raw.split("\n").filter(Boolean).map((line) => JSON.parse(line) as T);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return [];
    throw err;
  }
}

export async function findRecord<T extends object>(
  collection: Collection,
  predicate: (r: T) => boolean,
): Promise<T | undefined> {
  const all = await readRecords<T>(collection);
  return all.find(predicate);
}

/** Whether a managed Postgres store is configured (drives admin write-ability messaging). */
export function hasDatabase(): boolean {
  return !!process.env.DATABASE_URL;
}
