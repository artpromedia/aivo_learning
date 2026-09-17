/**
 * Shared subject-export purge (R14, 2026-09-17 recheck).
 *
 * No export bundle may outlive its subject's erasure — and BOTH finalization
 * entry points must prove that, not just the canonical DSAR one. The legacy
 * deletion-request finalizer previously ran the owner fan-out and advanced to
 * HARD_DELETED while previously generated subject export artifacts (and their
 * live download tokens) stayed retained: the export store is owned by
 * data-governance-svc itself, so no downstream owner in the fan-out manifest
 * could ever clean it up.
 *
 * This is that missing coordinator: one purge, called by every path that
 * claims subject erasure. It deletes the stored bytes, revokes download
 * authority (token hash + expiry) and marks the rows erased. A storage
 * failure keeps the artifact's storage reference and download metadata
 * intact so a retry can finish the job — the caller must treat any
 * `failedArtifactIds` as an INCOMPLETE erasure and must not issue a receipt
 * or a terminal status over it.
 */
import { deleteArtifact } from "./export-storage.js";
import { exportArtifactStore } from "../services/export-artifact-store.js";

export interface ExportArtifactPurgeOutcome {
  /** Rows verified deleted-from-storage and marked erased in this run. */
  erasedCount: number;
  /** Artifacts whose storage delete or row update failed — erasure is NOT complete. */
  failedArtifactIds: string[];
  /** True when every artifact for the subject is verifiably gone. */
  complete: boolean;
}

export async function purgeSubjectExportArtifacts(
  subjectId: string,
): Promise<ExportArtifactPurgeOutcome> {
  const artifacts = await exportArtifactStore.listBySubject(subjectId);
  const failedArtifactIds: string[] = [];
  let erasedCount = 0;
  for (const artifact of artifacts) {
    try {
      if (artifact.storageRef) await deleteArtifact(artifact.storageRef);
      await exportArtifactStore.update(artifact.id, {
        status: "erased",
        storageRef: null,
        downloadTokenHash: null,
        downloadExpiresAt: null,
      });
      erasedCount += 1;
    } catch {
      // Preserve the storage reference and download metadata for a safe
      // retry. Never report erased bytes we cannot prove were deleted.
      failedArtifactIds.push(artifact.id);
    }
  }
  return { erasedCount, failedArtifactIds, complete: failedArtifactIds.length === 0 };
}
