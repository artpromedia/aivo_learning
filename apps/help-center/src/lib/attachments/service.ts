/**
 * Support-attachment lifecycle (Finding B / D-06, D-07).
 *
 * Upload-first flow: bytes are validated (extension + MIME + magic + size),
 * malware-scanned, durably stored, and recorded BEFORE the form submits; the
 * submit then claims the attachment ids transactionally with the request
 * insert. Success is never reported before the durable state exists.
 *
 *   · infected upload  → rejected, bytes deleted, no row — nothing infected
 *     is ever associated or served.
 *   · unassociated rows expire (ORPHAN_TTL) and are swept opportunistically,
 *     deleting their stored objects (lifecycle/retention).
 *   · dual persistence mirrors the rest of the help center: Postgres when
 *     DATABASE_URL is set, per-id JSON metadata under HELP_DATA_DIR otherwise
 *     (the standalone container's writable volume).
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { hasDb } from "@/lib/db/client";
import {
  dbDeleteAttachmentRow,
  dbDeleteUnassociatedAttachment,
  dbFindAttachmentById,
  dbInsertAttachment,
  dbListAttachmentsForRequest,
  dbListExpiredUnassociatedAttachments,
  type AttachmentRow,
} from "@/lib/db/repos";
import {
  deleteAttachmentObject,
  newAttachmentKey,
  putAttachmentObject,
  readAttachmentObject,
} from "./storage";
import { validateAttachmentContent, type AttachmentValidation } from "./validate";
import { scanAttachment, type ScanVerdict } from "./scan";

export type SupportAttachmentRecord = AttachmentRow & { scanStatus: ScanVerdict | string };

/** Public shape stored on the request record + rendered by confirmations. */
export interface AttachmentSummary {
  id: string;
  name: string;
  size: number;
  type: string;
  scanStatus: string;
}

export function toSummary(a: AttachmentRow): AttachmentSummary {
  return { id: a.id, name: a.name, size: a.sizeBytes, type: a.contentType, scanStatus: a.scanStatus };
}

const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000; // unassociated uploads live 24h

// ── file-backend metadata (per-id JSON so association can mutate) ────────────
function metaDir(): string {
  return path.join(process.env.HELP_DATA_DIR ?? path.join(process.cwd(), ".data"), "attachment-meta");
}
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function metaPath(id: string): string {
  if (!ID_RE.test(id)) throw new Error("invalid attachment id");
  return path.join(metaDir(), `${id}.json`);
}

async function fileReadMeta(id: string): Promise<AttachmentRow | undefined> {
  try {
    return JSON.parse(await fs.readFile(metaPath(id), "utf8")) as AttachmentRow;
  } catch {
    return undefined;
  }
}

async function fileWriteMeta(rec: AttachmentRow): Promise<void> {
  await fs.mkdir(metaDir(), { recursive: true });
  await fs.writeFile(metaPath(rec.id), JSON.stringify(rec), "utf8");
}

async function fileDeleteMeta(id: string): Promise<void> {
  await fs.rm(metaPath(id), { force: true }).catch(() => {});
}

async function fileListMeta(): Promise<AttachmentRow[]> {
  let names: string[];
  try {
    names = await fs.readdir(metaDir());
  } catch {
    return [];
  }
  const out: AttachmentRow[] = [];
  for (const n of names) {
    if (!n.endsWith(".json")) continue;
    const rec = await fileReadMeta(n.slice(0, -5)).catch(() => undefined);
    if (rec) out.push(rec);
  }
  return out;
}

// ── lifecycle ────────────────────────────────────────────────────────────────

export type CreateAttachmentResult =
  | { ok: true; record: SupportAttachmentRecord }
  | { ok: false; status: 422; validation: AttachmentValidation }
  | { ok: false; status: 422; infected: true }
  | { ok: false; status: 503 };

/** Validate → scan → store → record. Storage failure returns 503 (honest
 * "attachments unavailable" — the form still submits without files). */
export async function createAttachment(input: {
  name: string;
  contentType: string;
  body: Buffer;
  now?: Date;
}): Promise<CreateAttachmentResult> {
  const now = input.now ?? new Date();
  const validation = validateAttachmentContent(input.name, input.contentType, input.body);
  if (!validation.ok) return { ok: false, status: 422, validation };

  const verdict = await scanAttachment(input.body);
  if (verdict === "infected") return { ok: false, status: 422, infected: true };

  const key = newAttachmentKey(now);
  let stored;
  try {
    stored = await putAttachmentObject(key, input.body, input.contentType || "application/octet-stream");
  } catch (err) {
    console.error("[attachments] object store write failed", (err as Error).message);
    return { ok: false, status: 503 };
  }

  const record: AttachmentRow = {
    id: randomUUID(),
    name: input.name.slice(0, 256),
    sizeBytes: stored.sizeBytes,
    contentType: input.contentType || "application/octet-stream",
    sha256: stored.sha256,
    storageKey: stored.storageKey,
    scanStatus: verdict,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ORPHAN_TTL_MS).toISOString(),
  };
  try {
    if (hasDb()) await dbInsertAttachment(record);
    else await fileWriteMeta(record);
  } catch (err) {
    // Metadata write failed after the bytes landed → remove the orphan object
    // rather than leaking storage, then report honestly.
    await deleteAttachmentObject(key).catch(() => {});
    console.error("[attachments] metadata write failed", (err as Error).message);
    return { ok: false, status: 503 };
  }
  return { ok: true, record };
}

export async function getAttachment(id: string): Promise<SupportAttachmentRecord | undefined> {
  if (!ID_RE.test(id)) return undefined;
  return hasDb() ? dbFindAttachmentById(id) : fileReadMeta(id);
}

/** Bytes for download — callers enforce authorization first. */
export async function readAttachmentBytes(rec: SupportAttachmentRecord): Promise<Buffer> {
  return readAttachmentObject(rec.storageKey);
}

/** Remove an UNASSOCIATED upload (user pressed Remove / cancel cleanup). */
export async function deleteUnassociatedAttachment(id: string): Promise<boolean> {
  if (!ID_RE.test(id)) return false;
  if (hasDb()) {
    const row = await dbDeleteUnassociatedAttachment(id);
    if (!row) return false;
    await deleteAttachmentObject(row.storageKey).catch(() => {});
    return true;
  }
  const rec = await fileReadMeta(id);
  if (!rec || rec.requestId) return false;
  await fileDeleteMeta(id);
  await deleteAttachmentObject(rec.storageKey).catch(() => {});
  return true;
}

/**
 * File-backend association (the Postgres path uses
 * dbInsertSupportRequestWithAttachments' real transaction instead). Validates
 * every id first, then claims each; a partial failure un-claims what it took
 * so the caller can report an honest error.
 */
export async function fileAssociateAttachments(ids: string[], requestId: string, nowIso: string): Promise<AttachmentRow[]> {
  const records: AttachmentRow[] = [];
  for (const id of ids) {
    const rec = await fileReadMeta(id);
    if (!rec || rec.requestId || rec.scanStatus === "infected" || (rec.expiresAt && rec.expiresAt < nowIso)) {
      throw new Error(`attachment ${id} is not associable`);
    }
    records.push(rec);
  }
  const claimed: AttachmentRow[] = [];
  try {
    for (const rec of records) {
      const next = { ...rec, requestId, expiresAt: undefined };
      await fileWriteMeta(next);
      claimed.push(next);
    }
  } catch (err) {
    for (const rec of claimed) {
      await fileWriteMeta({ ...rec, requestId: undefined, expiresAt: rec.expiresAt }).catch(() => {});
    }
    throw err;
  }
  return claimed;
}

export async function listAttachmentsForRequest(requestId: string): Promise<SupportAttachmentRecord[]> {
  if (hasDb()) return dbListAttachmentsForRequest(requestId);
  return (await fileListMeta()).filter((r) => r.requestId === requestId);
}

/** Opportunistic orphan sweep: expired unassociated rows + their objects. */
export async function sweepExpiredAttachments(now = new Date()): Promise<number> {
  const nowIso = now.toISOString();
  let swept = 0;
  try {
    if (hasDb()) {
      const rows = await dbListExpiredUnassociatedAttachments(nowIso);
      for (const row of rows) {
        await deleteAttachmentObject(row.storageKey).catch(() => {});
        await dbDeleteAttachmentRow(row.id);
        swept++;
      }
    } else {
      for (const rec of await fileListMeta()) {
        if (!rec.requestId && rec.expiresAt && rec.expiresAt < nowIso) {
          await deleteAttachmentObject(rec.storageKey).catch(() => {});
          await fileDeleteMeta(rec.id);
          swept++;
        }
      }
    }
  } catch (err) {
    console.warn("[attachments] orphan sweep failed", (err as Error).message);
  }
  return swept;
}
