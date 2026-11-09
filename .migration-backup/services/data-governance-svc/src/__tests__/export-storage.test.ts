import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertExportStorageConfigured,
  deleteArtifact,
  putArtifact,
} from "../lib/export-storage.js";

const originalNodeEnv = process.env.NODE_ENV;
const originalBucket = process.env.DGOV_EXPORT_S3_BUCKET;
const originalLocalDir = process.env.DGOV_EXPORT_LOCAL_DIR;

afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalBucket === undefined) delete process.env.DGOV_EXPORT_S3_BUCKET;
  else process.env.DGOV_EXPORT_S3_BUCKET = originalBucket;
  if (originalLocalDir === undefined) delete process.env.DGOV_EXPORT_LOCAL_DIR;
  else process.env.DGOV_EXPORT_LOCAL_DIR = originalLocalDir;
});

describe("DSAR export storage production invariants", () => {
  it("refuses production startup without durable object storage", () => {
    process.env.NODE_ENV = "production";
    delete process.env.DGOV_EXPORT_S3_BUCKET;

    expect(() => assertExportStorageConfigured()).toThrow(/DGOV_EXPORT_S3_BUCKET is required/);
  });

  it("does not silently fall back to local storage in production", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.DGOV_EXPORT_S3_BUCKET;

    await expect(putArtifact("dsar/test/export.json", Buffer.from("{}"))).rejects.toThrow(
      /DGOV_EXPORT_S3_BUCKET is required/,
    );
  });

  it("treats an already missing local artifact as an idempotent success", async () => {
    process.env.NODE_ENV = "test";
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsar-storage-"));
    const missing = path.join(dir, "missing.json");

    await expect(deleteArtifact(missing)).resolves.toBeUndefined();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("surfaces local deletion failures instead of claiming erasure", async () => {
    process.env.NODE_ENV = "test";
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsar-storage-"));

    await expect(deleteArtifact(dir)).rejects.toBeTruthy();
    expect(fs.existsSync(dir)).toBe(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
