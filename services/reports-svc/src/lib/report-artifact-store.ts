/**
 * Report artifact storage — rendered report bytes (CSV/JSON/Parquet/PDF) live
 * here, NOT in Postgres rows. Cloned from data-governance-svc's
 * export-storage (DSAR artifacts) pattern:
 *
 *   - Production is fail-closed: REPORTS_ARTIFACT_S3_BUCKET must select
 *     durable S3-compatible storage (SSE AES256 by default). Local filesystem
 *     storage is intentionally limited to development and tests.
 *   - Every put computes a sha256 checksum which the caller persists on the
 *     run row and the download route re-verifies before serving bytes.
 *   - There is no public URL path: bytes leave only through the authenticated
 *     download route, which streams them through the service.
 *     (@aws-sdk/s3-request-presigner is not a repo dependency; if presigned
 *     S3 URLs are wanted later, add it and return a short-lived URL from the
 *     download route instead of streaming.)
 *
 * The @aws-sdk/client-s3 import uses a variable specifier — mirroring the
 * optional bullmq/ioredis pattern in runners/queue.ts — so reports-svc builds
 * without the SDK installed; the production image ships it.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";

export interface StoredReportArtifact {
  storageRef: string;
  sizeBytes: number;
  /** sha256 hex of the stored bytes. */
  checksum: string;
}

export function sha256Hex(body: Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

function localDir(): string {
  return (
    process.env.REPORTS_ARTIFACT_LOCAL_DIR || path.join(os.tmpdir(), "aivo-reports-artifacts")
  );
}

function s3Config() {
  const bucket = process.env.REPORTS_ARTIFACT_S3_BUCKET;
  if (!bucket) return null;
  return {
    bucket,
    endpoint: process.env.REPORTS_ARTIFACT_S3_ENDPOINT,
    region: process.env.REPORTS_ARTIFACT_S3_REGION || "us-east-1",
    accessKeyId: process.env.REPORTS_ARTIFACT_S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.REPORTS_ARTIFACT_S3_SECRET_ACCESS_KEY,
    sse: process.env.REPORTS_ARTIFACT_S3_SSE || "AES256",
  };
}

/** Refuse to boot production with ephemeral report-artifact storage. */
export function assertReportArtifactStorageConfigured(): void {
  if (process.env.NODE_ENV === "production" && !s3Config()) {
    throw new Error(
      "reports-svc: REPORTS_ARTIFACT_S3_BUCKET is required in production; " +
        "report artifacts must use durable object storage",
    );
  }
}

async function s3Client(cfg: NonNullable<ReturnType<typeof s3Config>>) {
  // Variable specifier keeps @aws-sdk/client-s3 an optional runtime dep
  // (ships in the production image; see module docblock).
  const s3Module = "@aws-sdk/client-s3";
  const { S3Client } = (await import(s3Module)) as any;
  return new S3Client({
    region: cfg.region,
    ...(cfg.endpoint ? { endpoint: cfg.endpoint, forcePathStyle: true } : {}),
    ...(cfg.accessKeyId && cfg.secretAccessKey
      ? { credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } }
      : {}),
  });
}

function safeLocalPath(key: string): string {
  const resolvedDir = path.resolve(localDir());
  const p = path.resolve(resolvedDir, key);
  if (!p.startsWith(resolvedDir + path.sep)) {
    throw new Error("path traversal rejected");
  }
  return p;
}

function parseS3Ref(storageRef: string): { bucket: string; key: string } {
  const [, , bucket, ...keyParts] = storageRef.split("/");
  const key = keyParts.join("/");
  if (!bucket || !key) throw new Error("invalid S3 artifact storage reference");
  return { bucket, key };
}

/** Persist an artifact body. Returns the opaque storage ref + checksum. */
export async function putReportArtifact(
  key: string,
  body: Buffer,
  contentType = "application/octet-stream",
): Promise<StoredReportArtifact> {
  assertReportArtifactStorageConfigured();
  const checksum = sha256Hex(body);
  const cfg = s3Config();
  if (cfg) {
    const s3Module = "@aws-sdk/client-s3";
    const { PutObjectCommand } = (await import(s3Module)) as any;
    const client = await s3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ServerSideEncryption: cfg.sse as any,
        ACL: "private",
      }),
    );
    return { storageRef: `s3://${cfg.bucket}/${key}`, sizeBytes: body.length, checksum };
  }
  const p = safeLocalPath(key);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body, { mode: 0o600 });
  return { storageRef: p, sizeBytes: body.length, checksum };
}

/** Read an artifact's bytes. Throws when missing (treated as unavailable). */
export async function readReportArtifact(storageRef: string): Promise<Buffer> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
    const s3Module = "@aws-sdk/client-s3";
    const { GetObjectCommand } = (await import(s3Module)) as any;
    const client = await s3Client(cfg);
    const { bucket, key } = parseS3Ref(storageRef);
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error("artifact body missing");
    return Buffer.from(bytes);
  }
  return fs.readFileSync(storageRef);
}

export async function reportArtifactExists(storageRef: string): Promise<boolean> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
    const s3Module = "@aws-sdk/client-s3";
    const { HeadObjectCommand } = (await import(s3Module)) as any;
    const client = await s3Client(cfg);
    const { bucket, key } = parseS3Ref(storageRef);
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch (error: any) {
      if (
        error?.name === "NotFound" ||
        error?.name === "NoSuchKey" ||
        error?.$metadata?.httpStatusCode === 404
      ) {
        return false;
      }
      throw error;
    }
  }
  return fs.existsSync(storageRef);
}

/** Hard-delete an artifact; missing artifacts are an idempotent success. */
export async function deleteReportArtifact(storageRef: string): Promise<void> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
    const s3Module = "@aws-sdk/client-s3";
    const { DeleteObjectCommand } = (await import(s3Module)) as any;
    const client = await s3Client(cfg);
    const { bucket, key } = parseS3Ref(storageRef);
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return;
  }
  try {
    fs.unlinkSync(storageRef);
  } catch (error: any) {
    if (error?.code !== "ENOENT") throw error;
  }
}
