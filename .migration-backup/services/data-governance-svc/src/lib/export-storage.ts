/**
 * DSAR export artifact storage (PR3-P1-08) — private, encrypted at rest.
 *
 * Production is fail-closed: DGOV_EXPORT_S3_BUCKET must select durable,
 * encrypted S3-compatible storage. Local filesystem storage is intentionally
 * limited to development and tests. There is no public URL path; bytes leave
 * only through the authenticated one-time download route.
 */
import fs from "node:fs";
import path from "node:path";

export interface StoredArtifact {
  storageRef: string;
  sizeBytes: number;
}

function localDir(): string {
  return process.env.DGOV_EXPORT_LOCAL_DIR || "data/dsar-exports";
}

function s3Config() {
  const bucket = process.env.DGOV_EXPORT_S3_BUCKET;
  if (!bucket) return null;
  return {
    bucket,
    endpoint: process.env.DGOV_EXPORT_S3_ENDPOINT,
    region: process.env.DGOV_EXPORT_S3_REGION || "us-east-1",
    accessKeyId: process.env.DGOV_EXPORT_S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.DGOV_EXPORT_S3_SECRET_ACCESS_KEY,
    sse: process.env.DGOV_EXPORT_S3_SSE || "AES256",
  };
}

/** Refuse to boot production with ephemeral DSAR export storage. */
export function assertExportStorageConfigured(): void {
  if (process.env.NODE_ENV === "production" && !s3Config()) {
    throw new Error(
      "data-governance-svc: DGOV_EXPORT_S3_BUCKET is required in production; " +
        "DSAR artifacts must use durable encrypted object storage",
    );
  }
}

async function s3Client(cfg: NonNullable<ReturnType<typeof s3Config>>) {
  const { S3Client } = await import("@aws-sdk/client-s3");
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

/** Persist an artifact body. Returns the opaque storage ref. */
export async function putArtifact(key: string, body: Buffer): Promise<StoredArtifact> {
  assertExportStorageConfigured();
  const cfg = s3Config();
  if (cfg) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: body,
        ContentType: "application/json",
        ServerSideEncryption: cfg.sse as any,
        ACL: "private",
      }),
    );
    return { storageRef: `s3://${cfg.bucket}/${key}`, sizeBytes: body.length };
  }
  const p = safeLocalPath(key);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body, { mode: 0o600 });
  return { storageRef: p, sizeBytes: body.length };
}

/** Read an artifact's bytes. Throws when missing (treated as unavailable). */
export async function readArtifact(storageRef: string): Promise<Buffer> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client(cfg);
    const { bucket, key } = parseS3Ref(storageRef);
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error("artifact body missing");
    return Buffer.from(bytes);
  }
  return fs.readFileSync(storageRef);
}

async function artifactExists(storageRef: string): Promise<boolean> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
    const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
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

/**
 * Hard-delete an artifact and verify it is gone.
 *
 * Missing artifacts are treated as an idempotent success. Configuration,
 * authorization, I/O, and post-delete verification failures are surfaced so
 * the DSAR cannot be marked fulfilled while subject data still exists.
 */
export async function deleteArtifact(storageRef: string): Promise<void> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client(cfg);
    const { bucket, key } = parseS3Ref(storageRef);
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } else {
    try {
      fs.unlinkSync(storageRef);
    } catch (error: any) {
      if (error?.code !== "ENOENT") throw error;
    }
  }

  if (await artifactExists(storageRef)) {
    throw new Error("artifact deletion could not be verified");
  }
}
