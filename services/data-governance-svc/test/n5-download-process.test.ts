import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { createDb } from "@aivo/db";
import {
  selectExportArtifactStore,
  hashToken,
} from "../src/services/export-artifact-store.js";
const skip = !/^postgres(?:ql)?:/.test(process.env.DATABASE_URL ?? "");
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("Native PostgreSQL is required for the N5 process race");
test(
  "T14 two native database client processes consume a token only once",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const store = selectExportArtifactStore(db);
      const artifact = await store.create({ subjectId: randomUUID() });
      const token = hashToken(randomUUID());
      await store.update(artifact.id, {
        status: "ready",
        storageRef: "synthetic-no-object",
        downloadTokenHash: token,
        downloadExpiresAt: new Date(Date.now() + 60_000),
      });
      const worker = fileURLToPath(
        new URL("./n5-download-process-worker.mts", import.meta.url),
      );
      const run = () =>
        promisify(execFile)(
          process.execPath,
          ["--import", "tsx", worker, artifact.id, token],
          { timeout: 20_000 },
        );
      const results = await Promise.all([run(), run()]);
      assert.deepEqual(results.map((r) => r.stdout).sort(), [
        "claimed",
        "denied",
      ]);
    } finally {
      await (db as any).$client?.end?.();
    }
  },
);
