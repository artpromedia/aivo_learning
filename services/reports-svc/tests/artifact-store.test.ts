/**
 * report-artifact-store — local-fs fallback round-trip + integrity + the
 * production fail-closed guard. (The S3 path is covered by
 * artifact-lifecycle.test.ts with a mocked client and by
 * artifact-store.realinfra.test.ts against a live S3 endpoint.)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertReportArtifactStorageConfigured,
  deleteReportArtifact,
  putReportArtifact,
  readReportArtifact,
  reportArtifactExists,
  sha256Hex,
} from "../src/lib/report-artifact-store.js";

let dir: string;
const prevLocalDir = process.env.REPORTS_ARTIFACT_LOCAL_DIR;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "reports-artifacts-test-"));
  process.env.REPORTS_ARTIFACT_LOCAL_DIR = dir;
});
afterAll(() => {
  if (prevLocalDir === undefined) delete process.env.REPORTS_ARTIFACT_LOCAL_DIR;
  else process.env.REPORTS_ARTIFACT_LOCAL_DIR = prevLocalDir;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("local-fs artifact store (dev/test fallback)", () => {
  it("round-trips bytes and returns a verifiable sha256 checksum", async () => {
    const body = Buffer.from("School,Enrolled\nSpringfield Elementary,120\n");
    const stored = await putReportArtifact("enrollment/run_1.csv", body, "text/csv");
    expect(stored.sizeBytes).toBe(body.length);
    expect(stored.checksum).toBe(sha256Hex(body));
    expect(stored.storageRef.startsWith(dir)).toBe(true);

    const back = await readReportArtifact(stored.storageRef);
    expect(back.equals(body)).toBe(true);
    expect(sha256Hex(back)).toBe(stored.checksum);
    expect(await reportArtifactExists(stored.storageRef)).toBe(true);
  });

  it("detects tampering via the checksum", async () => {
    const body = Buffer.from("original bytes");
    const stored = await putReportArtifact("tamper/run_2.csv", body, "text/csv");
    fs.writeFileSync(stored.storageRef, "tampered bytes");
    const back = await readReportArtifact(stored.storageRef);
    expect(sha256Hex(back)).not.toBe(stored.checksum);
  });

  it("rejects path traversal in artifact keys", async () => {
    await expect(putReportArtifact("../escape.csv", Buffer.from("x"))).rejects.toThrow(
      /path traversal/,
    );
  });

  it("delete is idempotent and verifiable", async () => {
    const stored = await putReportArtifact("del/run_3.csv", Buffer.from("bye"));
    await deleteReportArtifact(stored.storageRef);
    expect(await reportArtifactExists(stored.storageRef)).toBe(false);
    await expect(deleteReportArtifact(stored.storageRef)).resolves.toBeUndefined();
  });

  it("fails closed in production when no S3 bucket is configured", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevBucket = process.env.REPORTS_ARTIFACT_S3_BUCKET;
    process.env.NODE_ENV = "production";
    delete process.env.REPORTS_ARTIFACT_S3_BUCKET;
    try {
      expect(() => assertReportArtifactStorageConfigured()).toThrow(
        /REPORTS_ARTIFACT_S3_BUCKET is required in production/,
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevBucket !== undefined) process.env.REPORTS_ARTIFACT_S3_BUCKET = prevBucket;
    }
  });
});
