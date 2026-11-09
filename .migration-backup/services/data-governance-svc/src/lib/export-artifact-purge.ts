/**
 * Shared subject-export purge (R14, hardened for B14 in the 2026-09-17
 * final pack).
 *
 * No export bundle may outlive its subject's erasure — and BOTH finalization
 * entry points must prove that, not just the canonical DSAR one. The purge
 * deletes stored bytes, revokes download authority (token hash + expiry) and
 * marks the rows erased.
 *
 * B14: the previous version treated a `building` artifact with no storage
 * reference as already erased, so an in-flight exporter (paused between
 * gathering data and publishing) could store bytes and unconditionally mark
 * the artifact ready AFTER erasure reported complete. The purge now
 *
 *  1. raises a DURABLE subject-scoped erasure fence BEFORE touching any
 *     artifact — export publication and new intake validate the fence
 *     inside their own atomic UPDATE, so a stale worker loses publication
 *     rights whatever its pause/restart timing;
 *  2. transitions every artifact with compare-and-set and re-reads on a
 *     lost race (an exporter that published in the window before the fence
 *     committed leaves a ready row + bytes; the next round deletes them);
 *  3. reports `complete` only when a FINAL verification pass shows every
 *     artifact for the subject settled in `erased`.
 *
 * A storage failure keeps the artifact's storage reference and download
 * metadata intact so a retry can finish the job — the caller must treat any
 * `failedArtifactIds` (or `complete === false`) as an INCOMPLETE erasure and
 * must not issue a receipt or a terminal status over it.
 */
import { deleteArtifact } from "./export-storage.js";
import { exportArtifactStore, type ExportArtifactRecord } from "../services/export-artifact-store.js";

export interface ExportArtifactPurgeOutcome {
  /** Rows verified deleted-from-storage and marked erased in this run. */
  erasedCount: number;
  /** Artifacts whose storage delete or row update failed — erasure is NOT complete. */
  failedArtifactIds: string[];
  /** True when every artifact for the subject is verifiably gone. */
  complete: boolean;
  /** The fence generation this purge raised (for receipts/audit). */
  fenceGeneration: number;
}

const ERASED_PATCH: Partial<ExportArtifactRecord> = {
  status: "erased",
  storageRef: null,
  downloadTokenHash: null,
  downloadExpiresAt: null,
};

/** Every non-erased status an artifact row can be observed in. */
const SETTLEABLE: ExportArtifactRecord["status"][] = [
  "queued",
  "building",
  "ready",
  "partial",
  "failed",
  "expired",
];

export async function purgeSubjectExportArtifacts(
  subjectId: string,
): Promise<ExportArtifactPurgeOutcome> {
  // 1) Durable fence FIRST. Once this commit is visible, no exporter can
  //    publish (its CAS requires no active fence) and no new export intake
  //    is accepted for the subject.
  const fence = await exportArtifactStore.raiseErasureFence(subjectId);

  const failed = new Set<string>();
  let erasedCount = 0;

  // 2) Settle every artifact. Bounded rounds: after the fence, no NEW
  //    ready/partial row can appear, so one re-read per lost CAS converges;
  //    the extra round is belt-and-braces against slow interleavings.
  for (let round = 0; round < 3; round++) {
    const artifacts = await exportArtifactStore.listBySubject(subjectId);
    const unsettled = artifacts.filter((a) => a.status !== "erased");
    if (unsettled.length === 0) break;
    for (const artifact of unsettled) {
      try {
        if (artifact.storageRef) await deleteArtifact(artifact.storageRef);
        const settled = await exportArtifactStore.updateIf(
          artifact.id,
          [artifact.status],
          ERASED_PATCH,
        );
        if (settled) {
          erasedCount += 1;
          failed.delete(artifact.id);
        }
        // CAS lost → the row changed under us (e.g. an exporter published
        // in the pre-fence window). The next round re-reads it, deletes the
        // new bytes and settles it from its CURRENT status.
      } catch {
        // Preserve the storage reference and download metadata for a safe
        // retry. Never report erased bytes we cannot prove were deleted.
        failed.add(artifact.id);
      }
    }
  }

  // 3) Final verification — completion is what the store PROVES, not what
  //    this run believes it did. In-flight writers that already lost the
  //    fence can no longer change this answer.
  const finalRows = await exportArtifactStore.listBySubject(subjectId);
  const remaining = finalRows.filter((a) => a.status !== "erased");
  for (const row of remaining) {
    if (SETTLEABLE.includes(row.status)) failed.add(row.id);
  }
  const complete = remaining.length === 0 && failed.size === 0;
  if (complete) await exportArtifactStore.markErasureFenceCompleted(subjectId);

  return {
    erasedCount,
    failedArtifactIds: [...failed],
    complete,
    fenceGeneration: fence.generation,
  };
}
