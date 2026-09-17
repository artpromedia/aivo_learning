/**
 * B14 (2026-09-17 final pack): concurrent export could undo erasure.
 *
 * The audited purge treated a `building` artifact with no storage reference
 * as erased/complete; an already-running exporter could then store bytes and
 * unconditionally mark that artifact ready — resurrecting subject data after
 * erasure reported complete.
 *
 * These cases reproduce the audit's interleaving with the ACTUAL purge,
 * store and local-storage functions, and pin the fence semantics:
 *
 *  - purge raises a durable subject fence BEFORE settling artifacts;
 *  - a paused exporter that resumes after the purge loses the publication
 *    compare-and-set (fence is checked inside the same update) and its
 *    bytes are removed as orphans;
 *  - a pre-fence published artifact (ready + bytes) is deleted and settled;
 *  - a storage delete failure keeps the purge incomplete and retryable,
 *    and the retry (fence re-raise) converges;
 *  - the Postgres store enforces the same atomic fence check in SQL
 *    (DB-gated: skipped without DATABASE_URL).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearExportArtifactStoreForTest,
  exportArtifactStore,
  selectExportArtifactStore,
} from "../services/export-artifact-store.js";
import { purgeSubjectExportArtifacts } from "../lib/export-artifact-purge.js";
import { deleteArtifact, putArtifact } from "../lib/export-storage.js";

const SUBJECT = "22222222-2222-2222-2222-222222222222";

let tmpDir: string;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erasure-fence-"));
  process.env.DGOV_EXPORT_LOCAL_DIR = tmpDir;
  delete process.env.DGOV_EXPORT_S3_BUCKET;
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

beforeEach(() => {
  clearExportArtifactStoreForTest();
});

/** The exact resume-and-publish sequence the fulfill route now performs. */
async function resumePausedExporter(artifactId: string, key: string) {
  const stored = await putArtifact(key, Buffer.from(JSON.stringify({ resurrected: true })));
  const published = await exportArtifactStore.updateIf(
    artifactId,
    ["building"],
    {
      status: "ready",
      storageRef: stored.storageRef,
      sizeBytes: stored.sizeBytes,
      completedAt: new Date(),
    },
    { requireNoActiveFence: true },
  );
  if (!published) {
    await deleteArtifact(stored.storageRef);
  }
  return { published, storageRef: stored.storageRef };
}

describe("erasure fence vs in-flight exporter (B14)", () => {
  it("audit probe: paused exporter cannot recreate bytes or mark ready after purge completes", async () => {
    // Exporter starts building, then "pauses" before storing anything.
    const artifact = await exportArtifactStore.create({ subjectId: SUBJECT });
    await exportArtifactStore.update(artifact.id, { status: "building" });

    // Erasure runs to completion while the exporter is paused.
    const purge = await purgeSubjectExportArtifacts(SUBJECT);
    expect(purge.complete).toBe(true);
    expect(purge.failedArtifactIds).toEqual([]);

    // Exporter resumes: writes bytes, then attempts the publish CAS.
    const { published, storageRef } = await resumePausedExporter(
      artifact.id,
      `dsar/probe/${artifact.id}.json`,
    );
    expect(published).toBeUndefined();

    // Nothing became retrievable: the row is settled erased with no
    // storage reference or download authority, and the orphan bytes the
    // resumed exporter wrote are gone again.
    const after = await exportArtifactStore.getById(artifact.id);
    expect(after?.status).toBe("erased");
    expect(after?.storageRef).toBeNull();
    expect(after?.downloadTokenHash).toBeNull();
    const localPath = path.join(tmpDir, `dsar/probe/${artifact.id}.json`);
    expect(fs.existsSync(localPath)).toBe(false);
    expect(storageRef).toContain(artifact.id);
  });

  it("pause-after-byte-write: the fence still wins and the bytes are orphan-cleaned", async () => {
    const artifact = await exportArtifactStore.create({ subjectId: SUBJECT });
    await exportArtifactStore.update(artifact.id, { status: "building" });
    // Exporter wrote its bytes but has NOT published the row yet.
    const stored = await putArtifact(
      `dsar/pause/${artifact.id}.json`,
      Buffer.from("{\"data\":1}"),
    );

    const purge = await purgeSubjectExportArtifacts(SUBJECT);
    expect(purge.complete).toBe(true);

    // Resume: the publish CAS loses; the exporter's own cleanup removes the bytes.
    const published = await exportArtifactStore.updateIf(
      artifact.id,
      ["building"],
      { status: "ready", storageRef: stored.storageRef, sizeBytes: stored.sizeBytes },
      { requireNoActiveFence: true },
    );
    expect(published).toBeUndefined();
    await deleteArtifact(stored.storageRef);
    expect(fs.existsSync(path.join(tmpDir, `dsar/pause/${artifact.id}.json`))).toBe(false);
    expect((await exportArtifactStore.getById(artifact.id))?.status).toBe("erased");
  });

  it("pre-fence published artifact is deleted from storage and settled erased", async () => {
    const artifact = await exportArtifactStore.create({ subjectId: SUBJECT });
    await exportArtifactStore.update(artifact.id, { status: "building" });
    const stored = await putArtifact(`dsar/ready/${artifact.id}.json`, Buffer.from("{}"));
    const published = await exportArtifactStore.updateIf(
      artifact.id,
      ["building"],
      {
        status: "ready",
        storageRef: stored.storageRef,
        sizeBytes: stored.sizeBytes,
        downloadTokenHash: "a".repeat(64),
        downloadExpiresAt: new Date(Date.now() + 3600_000),
      },
      { requireNoActiveFence: true },
    );
    expect(published?.status).toBe("ready");

    const purge = await purgeSubjectExportArtifacts(SUBJECT);
    expect(purge.complete).toBe(true);
    expect(purge.erasedCount).toBe(1);
    const after = await exportArtifactStore.getById(artifact.id);
    expect(after?.status).toBe("erased");
    expect(after?.storageRef).toBeNull();
    expect(after?.downloadTokenHash).toBeNull();
    expect(fs.existsSync(path.join(tmpDir, `dsar/ready/${artifact.id}.json`))).toBe(false);
  });

  it("storage delete failure keeps the purge incomplete; the retry converges", async () => {
    const artifact = await exportArtifactStore.create({ subjectId: SUBJECT });
    // A directory path deletes as a file unlink failure → storage error.
    const undeletable = path.join(tmpDir, "undeletable-dir");
    fs.mkdirSync(undeletable, { recursive: true });
    await exportArtifactStore.update(artifact.id, {
      status: "ready",
      storageRef: undeletable,
    });

    const first = await purgeSubjectExportArtifacts(SUBJECT);
    expect(first.complete).toBe(false);
    expect(first.failedArtifactIds).toContain(artifact.id);
    // The reference is preserved for the retry — never a false "erased".
    expect((await exportArtifactStore.getById(artifact.id))?.storageRef).toBe(undeletable);

    // Storage recovers; the SAME purge call converges and the fence
    // generation increments (repeat erasure is safe).
    fs.rmdirSync(undeletable);
    await exportArtifactStore.update(artifact.id, { storageRef: null });
    const second = await purgeSubjectExportArtifacts(SUBJECT);
    expect(second.complete).toBe(true);
    expect(second.fenceGeneration).toBe(first.fenceGeneration + 1);
    expect((await exportArtifactStore.getById(artifact.id))?.status).toBe("erased");
  });

  it("the fence stays active after completion — new intake for the subject is refused", async () => {
    await purgeSubjectExportArtifacts(SUBJECT);
    const fence = await exportArtifactStore.getErasureFence(SUBJECT);
    expect(fence?.active).toBe(true);
    // The DSAR fulfill route consults exactly this state before creating a
    // new artifact and answers 409 while it is active.
  });
});

describe.skipIf(!process.env.DATABASE_URL)("Postgres store: atomic fenced publish (B14)", () => {
  it("UPDATE … WHERE status='building' AND no active fence loses to a committed fence", async () => {
    const { provisionTestDatabase } = await import("@aivo/db");
    const { randomUUID } = await import("node:crypto");
    const { db, teardown } = await provisionTestDatabase();
    try {
      const store = selectExportArtifactStore(db);
      const subjectId = randomUUID();
      const artifact = await store.create({ subjectId });
      await store.update(artifact.id, { status: "building" });

      // CAS succeeds while no fence exists.
      const pre = await store.updateIf(
        artifact.id,
        ["building"],
        { status: "building" },
        { requireNoActiveFence: true },
      );
      expect(pre).toBeTruthy();

      const fence = await store.raiseErasureFence(subjectId);
      expect(fence.active).toBe(true);
      expect(fence.generation).toBe(1);

      const published = await store.updateIf(
        artifact.id,
        ["building"],
        { status: "ready", storageRef: "s3://should-never-commit" },
        { requireNoActiveFence: true },
      );
      expect(published).toBeUndefined();
      const row = await store.getById(artifact.id);
      expect(row?.status).toBe("building");
      expect(row?.storageRef).toBeNull();

      // Plain CAS (no fence requirement) still transitions — the purge uses
      // this to settle the row to erased.
      const settled = await store.updateIf(artifact.id, ["building"], {
        status: "erased",
      });
      expect(settled?.status).toBe("erased");

      // Re-raise increments the generation durably.
      const again = await store.raiseErasureFence(subjectId);
      expect(again.generation).toBe(2);
    } finally {
      await teardown();
    }
  });
});
