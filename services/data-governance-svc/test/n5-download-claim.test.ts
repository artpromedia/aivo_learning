import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  selectExportArtifactStore,
  hashToken,
} from "../src/services/export-artifact-store.js";
import { createDb } from "@aivo/db";
const skip = !process.env.DATABASE_URL;
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("N5 requires DATABASE_URL");
test(
  "T14 the same token has one durable claim across separate store instances; rotation and erasure win",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    const a = selectExportArtifactStore(db);
    const b = selectExportArtifactStore(db);
    const row = await a.create({ subjectId: randomUUID() });
    const now = new Date();
    const token = hashToken("synthetic-export-claim");
    await a.update(row.id, {
      status: "ready",
      storageRef: "test-only",
      downloadTokenHash: token,
      downloadExpiresAt: new Date(now.getTime() + 60_000),
    });
    const claims = await Promise.all([
      a.claimDownload(row.id, token, now),
      b.claimDownload(row.id, token, now),
    ]);
    assert.equal(claims.filter(Boolean).length, 1);
    // Storage failure never reopens that claim; restart/another store still refuses it.
    assert.equal(await b.claimDownload(row.id, token, now), undefined);
    const next = hashToken("synthetic-new-generation");
    await a.updateIf(
      row.id,
      ["ready"],
      { downloadTokenHash: next, downloadedAt: null },
      { requireNoActiveFence: true, expectedTokenHash: token },
    );
    assert.equal(
      await b.updateIf(
        row.id,
        ["ready"],
        { downloadTokenHash: token },
        { expectedTokenHash: token },
      ),
      undefined,
    );
    assert.equal(await a.downloadClaimCurrent(row.id, token, now), false);
    await a.raiseErasureFence(row.subjectId);
    assert.equal(await b.claimDownload(row.id, next, now), undefined);
    assert.equal(
      await a.updateIf(
        row.id,
        ["ready"],
        { downloadTokenHash: token },
        { requireNoActiveFence: true },
      ),
      undefined,
    );
    await (db as any).$client?.end?.();
  },
);
