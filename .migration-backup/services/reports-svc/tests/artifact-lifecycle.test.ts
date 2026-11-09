/**
 * S3 artifact path — mocked-client coverage of the mandated storage
 * properties (the realinfra suite re-proves them against a live endpoint):
 *
 *   - SSE-KMS with the customer-managed key when configured (aws:kms +
 *     SSEKMSKeyId on every put), SSE AES256 otherwise;
 *   - ChecksumSHA256 sent on every put so the object store verifies the
 *     received bytes server-side;
 *   - the persisted run pointer is an s3:// ref + checksum, never bytes;
 *   - presignReportArtifactDownload returns a short-lived URL with expiry;
 *   - ensureReportArtifactLifecycle applies the retention rule
 *     (REPORTS_ARTIFACT_RETENTION_DAYS, default 90) at boot.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import {
  GetObjectCommand,
  PutBucketLifecycleConfigurationCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  DEFAULT_RETENTION_DAYS,
  ensureReportArtifactLifecycle,
  presignReportArtifactDownload,
  putReportArtifact,
  readReportArtifact,
  resetReportArtifactS3Client,
  sha256Hex,
} from "../src/lib/report-artifact-store.js";

const s3Mock = mockClient(S3Client);

beforeEach(() => {
  s3Mock.reset();
  resetReportArtifactS3Client();
  vi.stubEnv("REPORTS_ARTIFACT_S3_BUCKET", "aivo-reports-test");
  vi.stubEnv("REPORTS_ARTIFACT_S3_REGION", "us-east-1");
  vi.stubEnv("REPORTS_ARTIFACT_S3_KMS_KEY_ID", "");
  vi.stubEnv("REPORTS_ARTIFACT_S3_SSE", "");
  vi.stubEnv("REPORTS_ARTIFACT_RETENTION_DAYS", "");
  // Static credentials keep the presigner hermetic — without them the SDK
  // walks the ambient provider chain, which only exists on some machines.
  vi.stubEnv("REPORTS_ARTIFACT_S3_ACCESS_KEY_ID", "testing");
  vi.stubEnv("REPORTS_ARTIFACT_S3_SECRET_ACCESS_KEY", "testing");
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetReportArtifactS3Client();
});

describe("S3 put — encryption + integrity params", () => {
  it("sends SSE-KMS with the customer-managed key when configured", async () => {
    vi.stubEnv("REPORTS_ARTIFACT_S3_KMS_KEY_ID", "arn:aws:kms:us-east-1:1:key/report-key");
    s3Mock.on(PutObjectCommand).resolves({});
    const body = Buffer.from("School,Enrolled\nSpringfield,120\n");

    const stored = await putReportArtifact("t1/runs/run_1.csv", body, "text/csv");

    const put = s3Mock.commandCalls(PutObjectCommand)[0]!.args[0].input;
    expect(put.ServerSideEncryption).toBe("aws:kms");
    expect(put.SSEKMSKeyId).toBe("arn:aws:kms:us-east-1:1:key/report-key");
    expect(put.ACL).toBe("private");
    // Pointer + checksum persisted, never bytes.
    expect(stored.storageRef).toBe("s3://aivo-reports-test/t1/runs/run_1.csv");
    expect(stored.checksum).toBe(sha256Hex(body));
  });

  it("defaults to AES256 SSE when no KMS key is provisioned", async () => {
    s3Mock.on(PutObjectCommand).resolves({});
    await putReportArtifact("t1/runs/run_2.csv", Buffer.from("x"), "text/csv");
    const put = s3Mock.commandCalls(PutObjectCommand)[0]!.args[0].input;
    expect(put.ServerSideEncryption).toBe("AES256");
    expect(put.SSEKMSKeyId).toBeUndefined();
  });

  it("sends the sha256 as ChecksumSHA256 so S3 verifies the received bytes", async () => {
    s3Mock.on(PutObjectCommand).resolves({});
    const body = Buffer.from("integrity-checked bytes");
    await putReportArtifact("t1/runs/run_3.csv", body);
    const put = s3Mock.commandCalls(PutObjectCommand)[0]!.args[0].input;
    expect(put.ChecksumSHA256).toBe(Buffer.from(sha256Hex(body), "hex").toString("base64"));
  });
});

describe("presigned download (S3-native consumers, not the client path)", () => {
  it("returns a short-lived URL with an expiry", async () => {
    const { url, expiresAt } = await presignReportArtifactDownload(
      "s3://aivo-reports-test/t1/runs/run_1.csv",
      60,
    );
    expect(url).toMatch(/^https:\/\//);
    expect(url).toContain("t1/runs/run_1.csv");
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("refuses local-filesystem refs", async () => {
    await expect(presignReportArtifactDownload("/tmp/local.csv")).rejects.toThrow(
      /presign requires an S3 storage ref/,
    );
  });
});

describe("retention lifecycle", () => {
  it("applies the default 90-day expiration rule to the bucket", async () => {
    s3Mock.on(PutBucketLifecycleConfigurationCommand).resolves({});
    const applied = await ensureReportArtifactLifecycle();
    expect(applied).toBe(true);
    const call = s3Mock.commandCalls(PutBucketLifecycleConfigurationCommand)[0]!.args[0].input;
    expect(call.Bucket).toBe("aivo-reports-test");
    const rule = call.LifecycleConfiguration!.Rules![0]!;
    expect(rule.Status).toBe("Enabled");
    expect(rule.Expiration!.Days).toBe(DEFAULT_RETENTION_DAYS);
  });

  it("honours REPORTS_ARTIFACT_RETENTION_DAYS", async () => {
    vi.stubEnv("REPORTS_ARTIFACT_RETENTION_DAYS", "30");
    s3Mock.on(PutBucketLifecycleConfigurationCommand).resolves({});
    await ensureReportArtifactLifecycle();
    const call = s3Mock.commandCalls(PutBucketLifecycleConfigurationCommand)[0]!.args[0].input;
    expect(call.LifecycleConfiguration!.Rules![0]!.Expiration!.Days).toBe(30);
  });

  it("skips cleanly (returns false) when S3 is not configured — dev/test boots", async () => {
    vi.stubEnv("REPORTS_ARTIFACT_S3_BUCKET", "");
    resetReportArtifactS3Client();
    expect(await ensureReportArtifactLifecycle()).toBe(false);
    expect(s3Mock.commandCalls(PutBucketLifecycleConfigurationCommand)).toHaveLength(0);
  });
});

describe("read path", () => {
  it("resolves an s3:// pointer through GetObject (fresh replica semantics)", async () => {
    const body = Buffer.from("bytes fetched from object storage");
    s3Mock.on(GetObjectCommand).resolves({
      Body: { transformToByteArray: async () => new Uint8Array(body) } as never,
    });
    const back = await readReportArtifact("s3://aivo-reports-test/t1/runs/run_1.csv");
    expect(back.equals(body)).toBe(true);
  });
});
