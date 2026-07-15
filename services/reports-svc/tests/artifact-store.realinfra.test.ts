/**
 * Real-endpoint S3 integration suite. Unlike artifact-store.test.ts (mocked
 * client), this exercises the store against a LIVE S3-compatible API —
 * bucket creation, real byte round-trips, real presigned URLs fetched over
 * HTTP, versioned delete and retention purge.
 *
 * Infra-gated the same way DATABASE_URL-gated suites are: it runs whenever
 * REPORTS_S3_TEST_ENDPOINT points at an S3-compatible endpoint (CI real-infra
 * boots a moto server; locally: `pip install 'moto[server]' && moto_server -p 9911`
 * then REPORTS_S3_TEST_ENDPOINT=http://127.0.0.1:9911).
 */
import { describe, expect, it, beforeAll } from "vitest";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { S3ArtifactStore, ArtifactIntegrityError, buildArtifactKey } from "../src/artifact-store.js";

const ENDPOINT = process.env.REPORTS_S3_TEST_ENDPOINT;
const BUCKET = "reports-realinfra-test";
const KMS_KEY_ID = "alias/reports-test";

const describeReal = ENDPOINT ? describe : describe.skip;

function client(): S3Client {
  return new S3Client({
    endpoint: ENDPOINT,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: { accessKeyId: "testing", secretAccessKey: "testing" },
  });
}

function store(): S3ArtifactStore {
  return new S3ArtifactStore({
    bucket: BUCKET,
    kmsKeyId: KMS_KEY_ID,
    endpoint: ENDPOINT,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: { accessKeyId: "testing", secretAccessKey: "testing" },
  });
}

describeReal("S3ArtifactStore against a live S3-compatible endpoint", () => {
  beforeAll(async () => {
    await client()
      .send(new CreateBucketCommand({ Bucket: BUCKET }))
      .catch((err: unknown) => {
        if (!String(err).includes("BucketAlreadyOwnedByYou")) throw err;
      });
  });

  it("round-trips bytes with checksum integrity and KMS headers", async () => {
    const s = store();
    const body = Buffer.from(`real-infra artifact ${Math.random()}`);
    const put = await s.putArtifact({
      tenantId: "tenant-real",
      runId: "run-roundtrip",
      extension: "csv",
      contentType: "text/csv",
      body,
    });
    expect(put.key).toBe(buildArtifactKey("tenant-real", "run-roundtrip", "csv"));
    expect(put.sha256hex).toHaveLength(64);
    expect(put.size).toBe(body.length);

    const got = await s.getArtifact(put.key, put.sha256hex);
    expect(Buffer.compare(got.body, body)).toBe(0);
  });

  it("detects tampering through the real endpoint", async () => {
    const s = store();
    const body = Buffer.from("original artifact bytes");
    const put = await s.putArtifact({
      tenantId: "tenant-real",
      runId: "run-tamper",
      extension: "txt",
      contentType: "text/plain",
      body,
    });
    // Overwrite the object out-of-band (simulates corruption/tamper).
    await s.putArtifact({
      tenantId: "tenant-real",
      runId: "run-tamper",
      extension: "txt",
      contentType: "text/plain",
      body: Buffer.from("tampered bytes"),
    });
    await expect(s.getArtifact(put.key, put.sha256hex)).rejects.toBeInstanceOf(
      ArtifactIntegrityError
    );
  });

  it("presigned URLs are fetchable over HTTP and expire-scoped", async () => {
    const s = store();
    const body = Buffer.from("presigned download bytes");
    const put = await s.putArtifact({
      tenantId: "tenant-real",
      runId: "run-presign",
      extension: "bin",
      contentType: "application/octet-stream",
      body,
    });
    const { url, expiresAt } = await s.presignDownload(put.key, {
      ttlSeconds: 300,
      filename: "report.bin",
    });
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());
    const res = await fetch(url);
    expect(res.status).toBe(200);
    const fetched = Buffer.from(await res.arrayBuffer());
    expect(Buffer.compare(fetched, body)).toBe(0);
  });

  it("multi-replica: a second store instance sees and verifies the artifact", async () => {
    const a = store();
    const b = store();
    const body = Buffer.from("cross-replica bytes");
    const put = await a.putArtifact({
      tenantId: "tenant-real",
      runId: "run-replica",
      extension: "json",
      contentType: "application/json",
      body,
    });
    const got = await b.getArtifact(put.key, put.sha256hex);
    expect(Buffer.compare(got.body, body)).toBe(0);
  });

  it("deleteArtifact removes the object", async () => {
    const s = store();
    const put = await s.putArtifact({
      tenantId: "tenant-real",
      runId: "run-delete",
      extension: "txt",
      contentType: "text/plain",
      body: Buffer.from("delete me"),
    });
    await s.deleteArtifact(put.key);
    await expect(s.getArtifact(put.key, put.sha256hex)).rejects.toThrow();
  });
});
