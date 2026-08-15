/**
 * Support-attachment lifecycle (Finding B / D-06, D-07; hardened by WS8).
 *
 * Upload-first flow: bytes are validated (extension + MIME + magic + size),
 * malware-scanned, durably stored, and recorded BEFORE the form submits; the
 * submit then claims the attachment ids transactionally with the request
 * insert. Success is never reported before the durable state exists.
 *
 *   · infected upload  → rejected, bytes deleted, no row — nothing infected
 *     is ever associated or served.
 *   · scanner unavailable → QUARANTINE: the row records `pending_scan` and the
 *     bytes are stored but NOT downloadable until a later rescan says clean.
 *     Opportunistic maintenance (and the protected maintenance endpoint)
 *     retries pending rows; an infected rescan deletes the object, and after
 *     MAX_SCAN_ATTEMPTS failed tries the row parks as `scan_failed` (still
 *     never downloadable).
 *   · unassociated rows expire (ORPHAN_TTL) and are swept, deleting their
 *     stored objects; CLAIMED rows get a 90-day retention expiry at claim time
 *     (matching the published 90-day retention disclosure) and are swept the
 *     same way once past it.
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
  dbListExpiredAttachments,
  dbListPendingScanAttachments,
  dbUpdateAttachmentScanState,
  type AttachmentRow,
} from "@/lib/db/repos";
import {
  deleteAttachmentObject,
  newAttachmentKey,
  putAttachmentObject,
  readAttachmentObject,
} from "./storage";
import { validateAttachmentContent, type AttachmentValidation } from "./validate";
import { scanAttachment, scannerConfigured, avRequired, type ScanStatus } from "./scan";
import { emitAudit } from "@/lib/audit";

export type SupportAttachmentRecord = AttachmentRow & { scanStatus: ScanStatus | string };

/** Public shape stored on the request record + rendered by confirmations. */
export interface AttachmentSummary {
  id: string;
  name: string;
  size: number;
  type: string;
  scanStatus: string;
}

/** Legacy rows recorded "unscanned" before the quarantine model; read it as
 * the equivalent pending state so every consumer sees one vocabulary. */
export function normalizeScanStatus(status: string): string {
  return status === "unscanned" ? "pending_scan" : status;
}

function normalizeRow<T extends AttachmentRow>(rec: T): T {
  return { ...rec, scanStatus: normalizeScanStatus(rec.scanStatus) };
}

export function toSummary(a: AttachmentRow): AttachmentSummary {
  return { id: a.id, name: a.name, size: a.sizeBytes, type: a.contentType, scanStatus: normalizeScanStatus(a.scanStatus) };
}

const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000; // unassociated uploads live 24h
/** Claimed attachments follow the published 90-day support-data retention. */
export const CLAIMED_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
/** Rescan attempts (counting the upload-time try) before a row parks as scan_failed. */
export const MAX_SCAN_ATTEMPTS = 5;
/** Don't hammer clamd: a pending row is retried at most once per interval. */
const RETRY_MIN_INTERVAL_MS = 60_000;
const RETRY_BATCH = 10;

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

  const outcome = await scanAttachment(input.body);
  if (outcome === "infected") return { ok: false, status: 422, infected: true };

  let scanStatus: ScanStatus;
  let scanAttempts: number;
  let lastScanAt: string | undefined;
  if (outcome === "clean") {
    scanStatus = "clean";
    scanAttempts = 1;
    lastScanAt = now.toISOString();
  } else {
    // No verdict → QUARANTINE. Bytes are stored, the row records pending_scan,
    // and downloads stay blocked until a rescan returns clean. A configured
    // scanner counts this as attempt 1; with no scanner there was no attempt.
    scanStatus = "pending_scan";
    scanAttempts = scannerConfigured() ? 1 : 0;
    lastScanAt = scannerConfigured() ? now.toISOString() : undefined;
    if (!scannerConfigured() && !avRequired()) {
      console.warn(
        "[attachments] malware scanning not configured - local development only; staging/production quarantine unscanned uploads (set CLAMAV_HOST to scan)",
      );
    } else {
      console.error(
        "[attachments] scanner unavailable — upload quarantined as pending_scan (no downloads until a clean verdict)",
      );
    }
  }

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
    scanStatus,
    scanAttempts,
    lastScanAt,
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
  const rec = hasDb() ? await dbFindAttachmentById(id) : await fileReadMeta(id);
  return rec ? normalizeRow(rec) : undefined;
}

/** Bytes for download — callers enforce authorization AND the clean-only gate first. */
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
 * so the caller can report an honest error. Claimed rows carry the 90-day
 * retention expiry instead of the orphan TTL.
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
  const retentionIso = new Date(new Date(nowIso).getTime() + CLAIMED_RETENTION_MS).toISOString();
  const claimed: AttachmentRow[] = [];
  try {
    for (const rec of records) {
      const next = { ...rec, requestId, expiresAt: retentionIso };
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
  const rows = hasDb()
    ? await dbListAttachmentsForRequest(requestId)
    : (await fileListMeta()).filter((r) => r.requestId === requestId);
  return rows.map(normalizeRow);
}

/**
 * Sweep every expired row — unassociated orphans past the 24h TTL AND claimed
 * attachments past their 90-day retention expiry. Object first, then row
 * (row delete, matching the pre-existing sweep semantics — no tombstones).
 */
export async function sweepExpiredAttachments(now = new Date()): Promise<number> {
  const nowIso = now.toISOString();
  let swept = 0;
  try {
    if (hasDb()) {
      const rows = await dbListExpiredAttachments(nowIso);
      for (const row of rows) {
        await deleteAttachmentObject(row.storageKey).catch(() => {});
        await dbDeleteAttachmentRow(row.id);
        swept++;
      }
    } else {
      for (const rec of await fileListMeta()) {
        if (rec.expiresAt && rec.expiresAt < nowIso) {
          await deleteAttachmentObject(rec.storageKey).catch(() => {});
          await fileDeleteMeta(rec.id);
          swept++;
        }
      }
    }
  } catch (err) {
    console.warn("[attachments] expiry sweep failed", (err as Error).message);
  }
  return swept;
}

export interface RetryScanReport {
  retried: number;
  clean: number;
  infected: number;
  failed: number; // rows that just reached MAX_SCAN_ATTEMPTS → scan_failed
  stillPending: number;
}

async function persistScanState(rec: AttachmentRow, next: { scanStatus: string; scanAttempts: number; lastScanAt: string }): Promise<void> {
  if (hasDb()) await dbUpdateAttachmentScanState(rec.id, next);
  else await fileWriteMeta({ ...rec, ...next });
}

/**
 * Retry quarantined rows against clamd. Clean → downloadable; infected →
 * object deleted + row marked infected (audited); still no verdict after
 * MAX_SCAN_ATTEMPTS tries → scan_failed. Skips entirely when no scanner is
 * configured (nothing to retry against — dev keeps honest pending rows).
 */
export async function retryPendingScans(now = new Date()): Promise<RetryScanReport> {
  const report: RetryScanReport = { retried: 0, clean: 0, infected: 0, failed: 0, stillPending: 0 };
  if (!scannerConfigured()) return report;
  const nowIso = now.toISOString();
  const cutoffIso = new Date(now.getTime() - RETRY_MIN_INTERVAL_MS).toISOString();
  try {
    let pending: AttachmentRow[];
    if (hasDb()) {
      pending = await dbListPendingScanAttachments(RETRY_BATCH);
    } else {
      pending = (await fileListMeta()).filter(
        (r) => r.scanStatus === "pending_scan" || r.scanStatus === "unscanned",
      ).slice(0, RETRY_BATCH);
    }
    for (const rec of pending) {
      if (rec.lastScanAt && rec.lastScanAt > cutoffIso) continue; // throttled
      report.retried++;
      const attempts = (rec.scanAttempts ?? 0) + 1;
      let bytes: Buffer;
      try {
        bytes = await readAttachmentObject(rec.storageKey);
      } catch {
        // Object vanished under the row (lifecycle raced) — the row can never
        // clear scanning; park it as scan_failed so operators see it.
        await persistScanState(rec, { scanStatus: "scan_failed", scanAttempts: attempts, lastScanAt: nowIso });
        report.failed++;
        continue;
      }
      const outcome = await scanAttachment(bytes);
      if (outcome === "clean") {
        await persistScanState(rec, { scanStatus: "clean", scanAttempts: attempts, lastScanAt: nowIso });
        report.clean++;
      } else if (outcome === "infected") {
        // Quarantine resolution: destroy the bytes, keep the row as the honest
        // infected record (it stays non-downloadable forever).
        await deleteAttachmentObject(rec.storageKey).catch(() => {});
        await persistScanState(rec, { scanStatus: "infected", scanAttempts: attempts, lastScanAt: nowIso });
        report.infected++;
        await emitAudit({
          action: "help_center.attachment.rescan_infected",
          entityType: "support_attachment",
          entityId: rec.id,
          outcome: "failure",
          details: { requestId: rec.requestId ?? null, scanAttempts: attempts },
          requestId: rec.requestId,
          occurredAt: nowIso,
        });
      } else if (attempts >= MAX_SCAN_ATTEMPTS) {
        await persistScanState(rec, { scanStatus: "scan_failed", scanAttempts: attempts, lastScanAt: nowIso });
        report.failed++;
      } else {
        await persistScanState(rec, { scanStatus: rec.scanStatus === "unscanned" ? "pending_scan" : rec.scanStatus, scanAttempts: attempts, lastScanAt: nowIso });
        report.stillPending++;
      }
    }
  } catch (err) {
    console.warn("[attachments] pending-scan retry failed", (err as Error).message);
  }
  return report;
}

/** Opportunistic maintenance: expiry sweep + quarantine rescan. The upload and
 * submit routes fire this without awaiting; the protected maintenance endpoint
 * awaits it and reports the counts (k8s CronJob). */
export async function runAttachmentMaintenance(now = new Date()): Promise<{ swept: number } & RetryScanReport> {
  const swept = await sweepExpiredAttachments(now);
  const retry = await retryPendingScans(now);
  return { swept, ...retry };
}
