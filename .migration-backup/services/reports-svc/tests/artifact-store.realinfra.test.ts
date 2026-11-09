/**
 * Real-endpoint S3 integration suite. Unlike artifact-lifecycle.test.ts
 * (mocked client), this exercises the facade against a LIVE S3-compatible
 * API — bucket creation, real byte round-trips, real presigned URLs fetched
 * over HTTP, tamper detection via the persisted checksum, and the retention
 * lifecycle rule landing on the bucket.
 *
 * Infra-gated the same way DATABASE_URL-gated suites are: it runs whenever
 * REPORTS_S3_TEST_ENDPOINT points at an S3-compatible endpoint (CI real-infra
 * boots a moto server; locally: `pip install 'moto[server]' && moto_server -p 9911`
 * then REPORTS_S3_TEST_ENDPOINT=http://127.0.0.1:9911).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CreateBucketCommand,
  GetBucketLifecycleConfigurationCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  deleteReportArtifact,
  ensureReportArtifactLifecycle,
  presignReportArtifactDownload,
  putReportArtifact,
  readReportArtifact,
  reportArtifactExists,
  resetReportArtifactS3Client,
  sha256Hex,
} from "../src/lib/report-artifact-store.js";

const ENDPOINT = process.env.REPORTS_S3_TEST_ENDPOINT;
const BUCKET = "reports-realinfra-test";

const describeReal = ENDPOINT ? describe : describe.skip;

const savedEnv: Record<string, string | undefined> = {};
const ENV = {
  REPORTS_ARTIFACT_S3_BUCKET: BUCKET,
  REPORTS_ARTIFACT_S3_ENDPOINT: ENDPOINT ?? "",
  REPORTS_ARTIFACT_S3_REGION: "us-east-1",
  REPORTS_ARTIFACT_S3_ACCESS_KEY_ID: "testing",
  REPORTS_ARTIFACT_S3_SECRET_ACCESS_KEY: "testing",
  REPORTS_ARTIFACT_RETENTION_DAYS: "45",
};

function rawClient(): S3Client {
  return new S3Client({
    endpoint: ENDPOINT,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: { accessKeyId: "testing", secretAccessKey: "testing" },
  });
}

describeReal("report artifact facade against a live S3-compatible endpoint", () => {
  beforeAll(async () => {
    for (const [k, v] of Object.entries(ENV)) {
      savedEnv[k] = process.env[k];
      process.env[k] = v;
    }
    resetReportArtifactS3Client();
    await rawClient()
      .send(new CreateBucketCommand({ Bucket: BUCKET }))
      .catch((err: unknown) => {
        if (!String(err).includes("BucketAlreadyOwnedByYou")) throw err;
      });
  });

  afterAll(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetReportArtifactS3Client();
  });

  it("round-trips real bytes and returns a verifiable checksum", async () => {
    const body = Buffer.from(`real-infra artifact ${Math.random()}`);
    const stored = await putReportArtifact("tenant-real/run-roundtrip.csv", body, "text/csv");
    expect(stored.storageRef).toBe(`s3://${BUCKET}/tenant-real/run-roundtrip.csv`);
    expect(stored.checksum).toBe(sha256Hex(body));
    expect(stored.sizeBytes).toBe(body.length);

    const back = await readReportArtifact(stored.storageRef);
    expect(Buffer.compare(back, body)).toBe(0);
    expect(sha256Hex(back)).toBe(stored.checksum);
    expect(await reportArtifactExists(stored.storageRef)).toBe(true);
  });

  it("detects tampering through the real endpoint via the persisted checksum", async () => {
    const original = Buffer.from("original artifact bytes");
    const stored = await putReportArtifact("tenant-real/run-tamper.txt", original, "text/plain");
    // Overwrite the object out-of-band (simulates corruption/tamper).
    await putReportArtifact("tenant-real/run-tamper.txt", Buffer.from("tampered"), "text/plain");
    const back = await readReportArtifact(stored.storageRef);
    // The download route persists stored.checksum and refuses on mismatch;
    // assert the mismatch is observable exactly as the route sees it.
    expect(sha256Hex(back)).not.toBe(stored.checksum);
  });

  it("presigned URLs are fetchable over real HTTP and expire-scoped", async () => {
    const body = Buffer.from("presigned download bytes");
    const stored = await putReportArtifact(
      "tenant-real/run-presign.bin",
      body,
      "application/octet-stream",
    );
    const { url, expiresAt } = await presignReportArtifactDownload(stored.storageRef, 300);
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());
    const res = await fetch(url);
    expect(res.status).toBe(200);
    const fetched = Buffer.from(await res.arrayBuffer());
    expect(Buffer.compare(fetched, body)).toBe(0);
  });

  it("multi-replica: a fresh client resolves the persisted pointer", async () => {
    const body = Buffer.from("cross-replica bytes");
    const stored = await putReportArtifact("tenant-real/run-replica.json", body);
    resetReportArtifactS3Client(); // second replica = brand-new client
    const back = await readReportArtifact(stored.storageRef);
    expect(Buffer.compare(back, body)).toBe(0);
  });

  it("delete removes the object; missing delete stays idempotent", async () => {
    const stored = await putReportArtifact("tenant-real/run-delete.txt", Buffer.from("bye"));
    await deleteReportArtifact(stored.storageRef);
    expect(await reportArtifactExists(stored.storageRef)).toBe(false);
    await expect(deleteReportArtifact(stored.storageRef)).resolves.toBeUndefined();
  });

  it("the retention lifecycle rule lands on the real bucket", async () => {
    expect(await ensureReportArtifactLifecycle()).toBe(true);
    const conf = await rawClient().send(
      new GetBucketLifecycleConfigurationCommand({ Bucket: BUCKET }),
    );
    const rule = conf.Rules?.find((r) => r.ID === "aivo-report-artifact-retention");
    expect(rule?.Status).toBe("Enabled");
    expect(rule?.Expiration?.Days).toBe(45);
  });
});
