/**
 * S3 artifact store unit tests (aws-sdk-client-mock): SSE-KMS + checksum on
 * upload, presigned downloads, integrity verification, tenant-scoped keys,
 * retention purge, multi-replica visibility, and env boot configuration.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import { mockClient } from "aws-sdk-client-mock";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import {
  S3ArtifactStore,
  ArtifactIntegrityError,
  buildArtifactKey,
  isValidArtifactKey,
  createArtifactStoreFromEnv,
  DEFAULT_PRESIGN_TTL_SECONDS,
} from "../src/artifact-store.js";

const s3Mock = mockClient(S3Client);

function testClient(): S3Client {
  // Explicit fake credentials so getSignedUrl can sign offline.
  return new S3Client({
    region: "us-east-1",
    credentials: { accessKeyId: "test-access-key", secretAccessKey: "test-secret" },
  });
}

function makeStore(overrides: Partial<ConstructorParameters<typeof S3ArtifactStore>[0]> = {}) {
  return new S3ArtifactStore({
    bucket: "reports-test-bucket",
    kmsKeyId: "arn:aws:kms:us-east-1:000000000000:key/test-cmk",
    client: testClient(),
    ...overrides,
  });
}

beforeEach(() => {
  s3Mock.reset();
});

describe("tenant-scoped artifact keys", () => {
  it("builds tenants/{tenantId}/reports/{runId}.{ext}", () => {
    expect(buildArtifactKey("tenant-springfield", "run_abc-123", "csv")).toBe(
      "tenants/tenant-springfield/reports/run_abc-123.csv",
    );
  });

  it("maps platform runs (tenantId null) to the _platform segment", () => {
    expect(buildArtifactKey(null, "run_x", "pdf")).toBe("tenants/_platform/reports/run_x.pdf");
  });

  it("rejects tenant ids and run ids outside the allowed charset", () => {
    expect(() => buildArtifactKey("../evil", "run_x", "csv")).toThrow(/Invalid tenantId/);
    expect(() => buildArtifactKey("a/b", "run_x", "csv")).toThrow(/Invalid tenantId/);
    expect(() => buildArtifactKey("", "run_x", "csv")).toThrow(/Invalid tenantId/);
    expect(() => buildArtifactKey("tenant-a", "run/../../x", "csv")).toThrow(/Invalid runId/);
    expect(() => buildArtifactKey("tenant-a", "run x", "csv")).toThrow(/Invalid runId/);
    expect(() => buildArtifactKey("tenant-a", "run_x", "c/sv")).toThrow(/Invalid extension/);
    expect(() => buildArtifactKey("tenant-a", "run_x", "CSV")).toThrow(/Invalid extension/);
  });

  it("isValidArtifactKey accepts only well-formed keys", () => {
    expect(isValidArtifactKey("tenants/tenant-a/reports/run_1.csv")).toBe(true);
    expect(isValidArtifactKey("tenants/../reports/run_1.csv")).toBe(false);
    expect(isValidArtifactKey("other/tenant-a/reports/run_1.csv")).toBe(false);
    expect(isValidArtifactKey("tenants/tenant-a/run_1.csv")).toBe(false);
  });
});

describe("putArtifact", () => {
  it("uploads with SSE-KMS, SHA-256 checksum, and content type; returns {key, sha256hex, size}", async () => {
    s3Mock.on(PutObjectCommand).resolves({});
    const store = makeStore();
    const body = Buffer.from("School,Enrollment\nSpringfield,42\n", "utf8");

    const result = await store.putArtifact({
      tenantId: "tenant-springfield",
      runId: "run_1",
      body,
      contentType: "text/csv; charset=utf-8",
      extension: "csv",
    });

    expect(result).toEqual({
      key: "tenants/tenant-springfield/reports/run_1.csv",
      sha256hex: createHash("sha256").update(body).digest("hex"),
      size: body.byteLength,
    });

    const calls = s3Mock.commandCalls(PutObjectCommand);
    expect(calls).toHaveLength(1);
    const input = calls[0].args[0].input;
    expect(input.Bucket).toBe("reports-test-bucket");
    expect(input.Key).toBe("tenants/tenant-springfield/reports/run_1.csv");
    expect(input.ContentType).toBe("text/csv; charset=utf-8");
    expect(input.ServerSideEncryption).toBe("aws:kms");
    expect(input.SSEKMSKeyId).toBe("arn:aws:kms:us-east-1:000000000000:key/test-cmk");
    expect(input.ChecksumSHA256).toBe(createHash("sha256").update(body).digest("base64"));
    expect(input.CacheControl).toBe("private, no-store");
  });

  it("refuses to upload under an invalid tenant id (no S3 call made)", async () => {
    const store = makeStore();
    await expect(
      store.putArtifact({
        tenantId: "evil/../tenant",
        runId: "run_1",
        body: Buffer.from("x"),
        contentType: "text/csv",
        extension: "csv",
      }),
    ).rejects.toThrow(/Invalid tenantId/);
    expect(s3Mock.commandCalls(PutObjectCommand)).toHaveLength(0);
  });
});

describe("getArtifact / verifyArtifact integrity", () => {
  const body = Buffer.from("artifact-bytes", "utf8");
  const goodSha = createHash("sha256").update(body).digest("hex");

  it("returns bytes and passes when the recorded checksum matches", async () => {
    s3Mock.on(GetObjectCommand).resolves({
      Body: Readable.from([body]) as never,
      ContentType: "text/csv; charset=utf-8",
    });
    const store = makeStore();
    const got = await store.getArtifact("tenants/tenant-a/reports/run_1.csv", goodSha);
    expect(got.body.equals(body)).toBe(true);
    expect(got.contentType).toBe("text/csv; charset=utf-8");
    expect(got.sha256hex).toBe(goodSha);
  });

  it("throws ArtifactIntegrityError when bytes do not match the recorded checksum", async () => {
    s3Mock.on(GetObjectCommand).resolves({
      Body: Readable.from([Buffer.from("tampered-bytes")]) as never,
      ContentType: "text/csv",
    });
    const store = makeStore();
    await expect(
      store.getArtifact("tenants/tenant-a/reports/run_1.csv", goodSha),
    ).rejects.toBeInstanceOf(ArtifactIntegrityError);
  });

  it("verifyArtifact returns true on match, false on checksum mismatch", async () => {
    s3Mock.on(GetObjectCommand).resolves({
      Body: Readable.from([body]) as never,
    });
    const store = makeStore();
    await expect(store.verifyArtifact("tenants/tenant-a/reports/run_1.csv", goodSha)).resolves.toBe(
      true,
    );

    s3Mock.on(GetObjectCommand).resolves({
      Body: Readable.from([Buffer.from("tampered")]) as never,
    });
    await expect(store.verifyArtifact("tenants/tenant-a/reports/run_1.csv", goodSha)).resolves.toBe(
      false,
    );
  });

  it("rejects malformed keys before touching S3", async () => {
    const store = makeStore();
    await expect(store.getArtifact("tenants/../secrets")).rejects.toThrow(/Invalid artifact key/);
    expect(s3Mock.commandCalls(GetObjectCommand)).toHaveLength(0);
  });
});

describe("presignDownload", () => {
  it("returns a signed URL for the object with the default 300s expiry", async () => {
    const store = makeStore();
    const before = Date.now();
    const { url, expiresAt } = await store.presignDownload(
      "tenants/tenant-a/reports/run_1.csv",
    );
    expect(url).toContain("/tenants/tenant-a/reports/run_1.csv");
    expect(url).toContain(`X-Amz-Expires=${DEFAULT_PRESIGN_TTL_SECONDS}`);
    expect(url).toContain("X-Amz-Signature=");
    const expiry = new Date(expiresAt).getTime();
    expect(expiry).toBeGreaterThanOrEqual(before + (DEFAULT_PRESIGN_TTL_SECONDS - 5) * 1000);
    expect(expiry).toBeLessThanOrEqual(Date.now() + (DEFAULT_PRESIGN_TTL_SECONDS + 5) * 1000);
  });

  it("honours a custom TTL and attachment filename", async () => {
    const store = makeStore();
    const { url } = await store.presignDownload("tenants/tenant-a/reports/run_1.csv", {
      ttlSeconds: 60,
      filename: "enrollment-run_1.csv",
    });
    expect(url).toContain("X-Amz-Expires=60");
    expect(decodeURIComponent(url)).toContain('attachment; filename="enrollment-run_1.csv"');
  });

  it("rejects malformed keys", async () => {
    const store = makeStore();
    await expect(store.presignDownload("nope/../etc")).rejects.toThrow(/Invalid artifact key/);
  });
});

describe("retention purge", () => {
  const now = new Date("2026-07-15T00:00:00Z");
  const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

  it("deletes only objects older than the retention window (default 90 days)", async () => {
    s3Mock.on(ListObjectsV2Command).resolves({
      Contents: [
        { Key: "tenants/tenant-a/reports/run_old.csv", LastModified: daysAgo(120) },
        { Key: "tenants/tenant-a/reports/run_edge.csv", LastModified: daysAgo(89) },
        { Key: "tenants/tenant-b/reports/run_new.pdf", LastModified: daysAgo(1) },
      ],
      IsTruncated: false,
    });
    s3Mock.on(DeleteObjectCommand).resolves({});
    const store = makeStore();

    const result = await store.purgeExpiredArtifacts({ now });

    expect(result.scanned).toBe(3);
    expect(result.deleted).toBe(1);
    expect(result.deletedKeys).toEqual(["tenants/tenant-a/reports/run_old.csv"]);
    const deletes = s3Mock.commandCalls(DeleteObjectCommand);
    expect(deletes).toHaveLength(1);
    expect(deletes[0].args[0].input.Key).toBe("tenants/tenant-a/reports/run_old.csv");
    // Scan is scoped to the reports prefix — never the whole bucket.
    expect(s3Mock.commandCalls(ListObjectsV2Command)[0].args[0].input.Prefix).toBe("tenants/");
  });

  it("honours a custom retention window and paginates listings", async () => {
    s3Mock
      .on(ListObjectsV2Command)
      .resolvesOnce({
        Contents: [{ Key: "tenants/t/reports/run_a.csv", LastModified: daysAgo(10) }],
        IsTruncated: true,
        NextContinuationToken: "page-2",
      })
      .resolvesOnce({
        Contents: [{ Key: "tenants/t/reports/run_b.csv", LastModified: daysAgo(2) }],
        IsTruncated: false,
      });
    s3Mock.on(DeleteObjectCommand).resolves({});
    const store = makeStore();

    const result = await store.purgeExpiredArtifacts({ retentionDays: 7, now });

    expect(result.scanned).toBe(2);
    expect(result.deletedKeys).toEqual(["tenants/t/reports/run_a.csv"]);
    expect(s3Mock.commandCalls(ListObjectsV2Command)).toHaveLength(2);
    expect(s3Mock.commandCalls(ListObjectsV2Command)[1].args[0].input.ContinuationToken).toBe(
      "page-2",
    );
  });
});

describe("multi-replica: two store instances over the same bucket", () => {
  it("replica B reads (checksum-verified) and presigns what replica A uploaded", async () => {
    // Stateful S3 stub shared by every S3Client instance in this process —
    // exactly the property two replicas rely on in production.
    const objects = new Map<string, { body: Buffer; contentType?: string }>();
    s3Mock.on(PutObjectCommand).callsFake((input) => {
      objects.set(input.Key, {
        body: Buffer.from(input.Body as Buffer),
        contentType: input.ContentType,
      });
      return {};
    });
    s3Mock.on(GetObjectCommand).callsFake((input) => {
      const stored = objects.get(input.Key);
      if (!stored) throw new Error("NoSuchKey");
      return { Body: Readable.from([stored.body]) as never, ContentType: stored.contentType };
    });

    const replicaA = makeStore();
    const replicaB = makeStore(); // separate instance + separate S3Client

    const body = Buffer.from("shared-artifact", "utf8");
    const uploaded = await replicaA.putArtifact({
      tenantId: "tenant-shared",
      runId: "run_shared",
      body,
      contentType: "application/pdf",
      extension: "pdf",
    });

    // Replica B sees the artifact and the integrity check passes.
    const got = await replicaB.getArtifact(uploaded.key, uploaded.sha256hex);
    expect(got.body.equals(body)).toBe(true);
    expect(got.contentType).toBe("application/pdf");

    // Replica B can presign a download for the same key.
    const { url } = await replicaB.presignDownload(uploaded.key);
    expect(url).toContain("/tenants/tenant-shared/reports/run_shared.pdf");

    // deleteArtifact removes it for everyone.
    s3Mock.on(DeleteObjectCommand).callsFake((input) => {
      objects.delete(input.Key);
      return {};
    });
    await replicaA.deleteArtifact(uploaded.key);
    await expect(replicaB.getArtifact(uploaded.key)).rejects.toThrow(/NoSuchKey/);
  });
});

describe("createArtifactStoreFromEnv", () => {
  it("throws in production when REPORTS_S3_BUCKET / REPORTS_KMS_KEY_ID are missing", () => {
    expect(() => createArtifactStoreFromEnv({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(
      /REPORTS_S3_BUCKET and REPORTS_KMS_KEY_ID are required in production/,
    );
    expect(() =>
      createArtifactStoreFromEnv({
        NODE_ENV: "production",
        REPORTS_S3_BUCKET: "bucket",
      } as NodeJS.ProcessEnv),
    ).toThrow(/REPORTS_KMS_KEY_ID is required in production/);
  });

  it("throws in staging too (production-like)", () => {
    expect(() => createArtifactStoreFromEnv({ NODE_ENV: "staging" } as NodeJS.ProcessEnv)).toThrow(
      /required in staging/,
    );
  });

  it("returns null (dev in-memory fallback) outside production/staging", () => {
    expect(createArtifactStoreFromEnv({ NODE_ENV: "test" } as NodeJS.ProcessEnv)).toBeNull();
    expect(createArtifactStoreFromEnv({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBeNull();
  });

  it("builds a store from env when the bucket is configured", () => {
    const store = createArtifactStoreFromEnv({
      NODE_ENV: "test",
      REPORTS_S3_BUCKET: "dev-bucket",
      REPORTS_KMS_KEY_ID: "dev-key",
      REPORTS_S3_ENDPOINT: "http://localhost:9000",
    } as NodeJS.ProcessEnv);
    expect(store).toBeInstanceOf(S3ArtifactStore);
    expect(store?.bucket).toBe("dev-bucket");
    expect(store?.kmsKeyId).toBe("dev-key");
  });
});
