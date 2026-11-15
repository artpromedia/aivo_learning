/**
 * The durable Speech Buddy safety queue (one JSON file per hard flag).
 *
 * The file name used to be `${correlationId}.json` taken straight from the
 * request body, so an authenticated internal caller could name a file
 * outside the queue directory (`../../etc/x`, `/abs/path`) — X15. The name
 * is now either the correlation id itself, when it is a plain token
 * (letters, digits, `_`, `-`, at most 128 characters), or a name derived
 * from its SHA-256 otherwise. A flag is never refused for its id: refusing
 * would drop a child-safety alert. The original id is kept inside the entry.
 */
import crypto from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const DEFAULT_SAFETY_QUEUE_DIR = ".data/safety-queue";

const PLAIN_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** The queue file name for a correlation id; never contains a path separator. */
export function safetyQueueFileName(correlationId: unknown): string {
  const id = String(correlationId);
  if (PLAIN_ID.test(id)) return `${id}.json`;
  return `cid-sha256-${crypto.createHash("sha256").update(id, "utf8").digest("hex")}.json`;
}

/** The queue file path; always a direct child of the queue directory. */
export function safetyQueueFilePath(dir: string, correlationId: unknown): string {
  const root = path.resolve(dir);
  const file = path.resolve(root, safetyQueueFileName(correlationId));
  if (path.dirname(file) !== root) {
    // Unreachable with the allowlist above; kept as the invariant's guard.
    throw new Error("safety queue file escaped its directory");
  }
  return file;
}

export function safetyQueueDir(env: Record<string, string | undefined> = process.env): string {
  return env.SAFETY_QUEUE_DIR || DEFAULT_SAFETY_QUEUE_DIR;
}

/** Write one entry; throws when the queue is not writable. Returns the file. */
export async function writeSafetyQueueEntry(
  correlationId: unknown,
  entry: Record<string, unknown>,
  dir: string = safetyQueueDir(),
): Promise<string> {
  await mkdir(dir, { recursive: true });
  const file = safetyQueueFilePath(dir, correlationId);
  await writeFile(file, JSON.stringify(entry));
  return file;
}
