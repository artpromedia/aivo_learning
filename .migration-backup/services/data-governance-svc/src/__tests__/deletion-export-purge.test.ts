/**
 * R14 (2026-09-17 recheck): the LEGACY deletion finalizer ran the owner
 * fan-out and advanced to HARD_DELETED without the export-artifact purge the
 * canonical DSAR finalization performs. data-governance-svc is not one of
 * its own downstream owners, so a previously generated subject export (and
 * its live download token) stayed retained after the legacy path claimed
 * completion.
 *
 * These cases pin the shared coordinator: both finalization entry points now
 * purge stored subject exports and revoke download authority BEFORE any
 * terminal status or receipt, and a storage failure keeps the request
 * incomplete and retryable.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import {
  clearDeletionStoreForTest,
  getDeletionStoreForTest,
  setDeletionStore,
} from "../routes/deletion-requests.js";
import { clearLegalHoldStoreForTest } from "../routes/legal-holds.js";
import { InMemoryDeletionStore } from "../services/deletion-store.js";
import {
  clearExportArtifactStoreForTest,
  exportArtifactStore,
} from "../services/export-artifact-store.js";
import { putArtifact } from "../lib/export-storage.js";
import { createFakeDb, LEARNER_COLUMN_MAP } from "./helpers/fake-db.js";
import { learners } from "@aivo/db";
import * as stepUp from "../lib/step-up-internal.js";
import * as erasure from "../orchestrator/erasure.js";

const TENANT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const LEARNER = "11111111-1111-1111-1111-111111111111";
const ADMIN = "44444444-4444-4444-4444-44444444444a";

let tmpDir: string;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "deletion-exports-"));
  process.env.DGOV_EXPORT_LOCAL_DIR = tmpDir;
  delete process.env.DGOV_EXPORT_S3_BUCKET;
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function fakeDb() {
  return createFakeDb([
    {
      table: learners,
      columnMap: LEARNER_COLUMN_MAP,
      rows: [{ id: LEARNER, tenantId: TENANT, districtId: null, parentId: null }],
    },
  ]);
}

function stubFanoutConfirmed() {
  return vi.spyOn(erasure, "runErasureFanout").mockResolvedValue({
    subjectId: LEARNER,
    results: [{ service: "learning-svc", ok: true, counts: { lesson_runs: 3 } }],
    allConfirmed: true,
    failedServices: [],
    missingServices: [],
    retryableServices: [],
    requiredServices: ["learning-svc"],
    totalErased: 3,
    totalAnonymized: 0,
    checksum: "c".repeat(64),
  });
}

describe("legacy finalize purges retained subject exports (R14)", () => {
  let app: FastifyInstance | undefined;

  beforeEach(() => {
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
    clearExportArtifactStoreForTest();
    setDeletionStore(new InMemoryDeletionStore());
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.restoreAllMocks();
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
    clearExportArtifactStoreForTest();
  });

  async function bootReady(): Promise<{ instance: FastifyInstance; id: string }> {
    const built = await buildApp({ skipAuth: true, db: fakeDb() });
    // buildApp wires the Postgres-backed stores from the db it is handed;
    // the double only implements the learners SELECT, so put lifecycle AND
    // artifact persistence back in-memory for these cases.
    setDeletionStore(new InMemoryDeletionStore());
    clearLegalHoldStoreForTest();
    clearExportArtifactStoreForTest();
    built.addHook("onRequest", async (req) => {
      (req as { enterpriseContext?: unknown }).enterpriseContext = {
        actorId: ADMIN,
        actorRole: "district_admin",
        tenant: { tenantId: TENANT, role: "district_admin" },
        authSessionId: "test-sid",
      };
    });
    const store = getDeletionStoreForTest();
    const record = await Promise.resolve(
      store.create({
        learnerId: LEARNER,
        requesterId: ADMIN,
        requesterRole: "district_admin",
        retentionHolds: [],
      }),
    );
    await Promise.resolve(store.approve(record.id));
    await Promise.resolve(store.markReady(record.id));
    return { instance: built, id: record.id };
  }

  /** A READY export artifact with real stored bytes and a live download token. */
  async function seedReadyExport(): Promise<{ artifactId: string; storedPath: string }> {
    const artifact = await exportArtifactStore.create({
      dsarId: null,
      tenantId: TENANT,
      subjectId: LEARNER,
      subjectType: "learner",
    });
    const stored = await putArtifact(
      `${artifact.id}.json`,
      Buffer.from(JSON.stringify({ subject: LEARNER, records: [1, 2, 3] })),
    );
    await exportArtifactStore.update(artifact.id, {
      status: "ready",
      storageRef: stored.storageRef,
      sizeBytes: stored.sizeBytes,
      downloadTokenHash: "a".repeat(64),
      downloadExpiresAt: new Date(Date.now() + 60_000),
    });
    return { artifactId: artifact.id, storedPath: stored.storageRef };
  }

  it("finalize deletes stored export bytes and revokes download authority before HARD_DELETED", async () => {
    stubFanoutConfirmed();
    const booted = await bootReady();
    app = booted.instance;
    const { artifactId, storedPath } = await seedReadyExport();
    expect(fs.existsSync(storedPath)).toBe(true);

    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; receipt: { exportArtifactsErased: number } };
    expect(body.status).toBe("HARD_DELETED");
    // The receipt asserts the retained exports are gone too.
    expect(body.receipt.exportArtifactsErased).toBe(1);

    const after = await exportArtifactStore.getById(artifactId);
    expect(after?.status).toBe("erased");
    expect(after?.storageRef).toBeNull();
    expect(after?.downloadTokenHash).toBeNull();
    expect(after?.downloadExpiresAt).toBeNull();
    expect(fs.existsSync(storedPath)).toBe(false);
  });

  it("an unverifiable artifact deletion keeps the request READY_FOR_HARD_DELETE and retryable", async () => {
    stubFanoutConfirmed();
    const booted = await bootReady();
    app = booted.instance;
    const { artifactId } = await seedReadyExport();
    // Storage failure injection (same trick as the DSAR suite): a directory
    // cannot be unlinked, so the purge cannot verify the delete.
    const undeletableDir = fs.mkdtempSync(path.join(tmpDir, "undeletable-"));
    await exportArtifactStore.update(artifactId, { storageRef: undeletableDir });

    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(502);
    const body = res.json() as { error: string; failedArtifactIds: string[] };
    expect(body.error).toContain("NOT hard-deleted");
    expect(body.failedArtifactIds).toEqual([artifactId]);

    // The request is still finalizable and the artifact keeps its storage
    // reference for the retry — nothing pretended to be erased.
    expect((await Promise.resolve(getDeletionStoreForTest().get(booted.id)))?.status).toBe(
      "READY_FOR_HARD_DELETE",
    );
    const stillThere = await exportArtifactStore.getById(artifactId);
    expect(stillThere?.status).not.toBe("erased");
    expect(stillThere?.storageRef).toBe(undeletableDir);

    // Once storage recovers, the SAME request finalizes to completion.
    fs.rmdirSync(undeletableDir);
    await exportArtifactStore.update(artifactId, { storageRef: null });
    const retry = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(retry.statusCode).toBe(200);
    expect((retry.json() as { status: string }).status).toBe("HARD_DELETED");
    expect((await exportArtifactStore.getById(artifactId))?.status).toBe("erased");
  });

  it("a subject with no retained exports finalizes with a zero-count receipt", async () => {
    stubFanoutConfirmed();
    const booted = await bootReady();
    app = booted.instance;
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { receipt: { exportArtifactsErased: number } }).receipt.exportArtifactsErased).toBe(0);
  });

  it("a failed owner fan-out never reaches the export purge", async () => {
    vi.spyOn(erasure, "runErasureFanout").mockResolvedValue({
      subjectId: LEARNER,
      results: [{ service: "learning-svc", ok: false, counts: {}, error: "HTTP 500" }],
      allConfirmed: false,
      failedServices: ["learning-svc"],
      missingServices: [],
      retryableServices: ["learning-svc"],
      requiredServices: ["learning-svc"],
      totalErased: 0,
      totalAnonymized: 0,
      checksum: "d".repeat(64),
    });
    const booted = await bootReady();
    app = booted.instance;
    const { artifactId, storedPath } = await seedReadyExport();

    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(502);
    // The artifact is untouched: purging exports while owners still hold the
    // subject's data would destroy the requester's evidence for a retry.
    expect((await exportArtifactStore.getById(artifactId))?.status).toBe("ready");
    expect(fs.existsSync(storedPath)).toBe(true);
  });
});
