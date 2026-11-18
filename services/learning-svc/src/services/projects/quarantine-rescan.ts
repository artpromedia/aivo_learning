/**
 * Pending-quarantine re-scan sweep for E2 project media uploads.
 *
 * When ClamAV is temporarily unavailable at upload time, raw bytes remain
 * isolated under `quarantine/projects/<tenantId>/<uuid>` with status
 * `pending_validation` (or legacy `pending_scan`) and `byte_size` populated.
 * This sweeper re-runs malware scanning on held objects:
 *   - `clean` (or non-production `skipped`): promotes `quarantine/<key>` to
 *     the primary `projects/<tenantId>/<uuid>` key, deletes the quarantine
 *     object, and transitions the row to `ready`.
 *   - `infected` or integrity mismatch: deletes stored quarantine/primary
 *     objects, queues physical deletion tasks in the same transaction, and
 *     marks the row `rejected`.
 *   - `unavailable`: keeps bytes in quarantine for the next sweep.
 */
import { createHash } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { learnerProjectMedia as media } from "@aivo/db";
import { queueMediaDeletion } from "./media-deletion.js";
import {
  promoteMediaObject,
  quarantineMediaStorageKey,
  type MediaStorage,
} from "./media-storage.js";
import { sniffMime, type MediaScanner } from "./media-validation.js";

export const PROJECT_MEDIA_QUARANTINE_RESCAN_JOB = "project-media-quarantine-rescan";

export interface QuarantineRescanStats {
  promoted: number;
  rejected: number;
  held: number;
  erased: number;
}

const sha256Hex = (buf: Buffer): string => createHash("sha256").update(buf).digest("hex");

export async function rescanQuarantinedProjectMediaOnce(
  db: any,
  storage: MediaStorage,
  scanner: MediaScanner,
  opts: { limit?: number; now?: Date } = {},
): Promise<QuarantineRescanStats> {
  const now = opts.now ?? new Date();
  const stats: QuarantineRescanStats = { promoted: 0, rejected: 0, held: 0, erased: 0 };
  const pendingStatuses = ["pending_validation", "pending_scan"];

  const candidates = await db
    .select({ id: media.id })
    .from(media)
    .where(
      and(
        inArray(media.status, pendingStatuses),
        isNull(media.deletedAt),
        or(isNotNull(media.byteSize), eq(media.status, "pending_scan")),
      ),
    )
    .orderBy(asc(media.createdAt))
    .limit(Math.max(1, Math.min(opts.limit ?? 50, 200)));

  for (const { id } of candidates) {
    const [row] = await db
      .select()
      .from(media)
      .where(and(eq(media.id, id), inArray(media.status, pendingStatuses), isNull(media.deletedAt)))
      .limit(1);
    if (!row) continue;

    const quarantineKey = quarantineMediaStorageKey(row.storageKey);
    const purgeAndReject = async (reason: string) => {
      await storage.delete(quarantineKey).catch(() => undefined);
      await storage.delete(row.storageKey).catch(() => undefined);
      await db.transaction(async (tx: any) => {
        await tx
          .update(media)
          .set({ status: "rejected", rejectionReason: reason, validatedAt: now })
          .where(and(eq(media.id, row.id), inArray(media.status, pendingStatuses)));
        await queueMediaDeletion(tx, row.tenantId, quarantineKey, "upload_rejected");
        await queueMediaDeletion(tx, row.tenantId, row.storageKey, "upload_rejected");
      });
      stats.rejected++;
    };

    const quarantinedBytes = await storage.get(quarantineKey);
    const fromQuarantine = quarantinedBytes !== null;
    const bytes = quarantinedBytes ?? (await storage.get(row.storageKey));
    if (!bytes) {
      await purgeAndReject("quarantine_bytes_missing");
      continue;
    }

    const detected = sniffMime(bytes);
    if (
      bytes.length !== row.declaredBytes ||
      sha256Hex(bytes) !== row.sha256 ||
      !detected ||
      detected !== row.declaredMime
    ) {
      await purgeAndReject("integrity_mismatch");
      continue;
    }

    const rawVerdict = await scanner.scan(bytes);
    const verdict =
      rawVerdict.status === "skipped" && process.env.NODE_ENV === "production"
        ? ({ status: "unavailable" as const, reason: "scanner_unavailable" })
        : rawVerdict;

    if (verdict.status === "infected") {
      await purgeAndReject("malware_detected");
      continue;
    }

    if (verdict.status === "unavailable") {
      await db
        .update(media)
        .set({ status: "pending_validation", rejectionReason: verdict.reason })
        .where(and(eq(media.id, row.id), inArray(media.status, pendingStatuses)));
      stats.held++;
      continue;
    }

    if (fromQuarantine) {
      await promoteMediaObject(storage, quarantineKey, row.storageKey, detected);
    }

    const [still] = await db.select().from(media).where(eq(media.id, row.id)).limit(1);
    if (!still || still.deletedAt || still.status === "deleted") {
      await storage.delete(quarantineKey).catch(() => undefined);
      await storage.delete(row.storageKey).catch(() => undefined);
      await queueMediaDeletion(db, row.tenantId, quarantineKey, "upload_after_erasure");
      await queueMediaDeletion(db, row.tenantId, row.storageKey, "upload_after_erasure");
      stats.erased++;
      continue;
    }

    await db
      .update(media)
      .set({
        status: "ready",
        detectedMime: detected,
        byteSize: bytes.length,
        rejectionReason: null,
        validatedAt: now,
      })
      .where(and(eq(media.id, row.id), inArray(media.status, pendingStatuses)));
    stats.promoted++;
  }

  return stats;
}
