/**
 * DSAR export artifact storage (PR3-P1-08) — private, encrypted at rest.
 *
 * S3-compatible object storage when DGOV_EXPORT_S3_BUCKET is configured
 * (PutObject with server-side encryption; MinIO-compatible via _ENDPOINT +
 * forcePathStyle), else a local filesystem fallback under a directory that no
 * static route serves (dev/test). There is deliberately NO public URL path:
 * bytes leave only through the authenticated one-time download route.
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

/** Persist an artifact body. Returns the opaque storage ref. */
export async function putArtifact(key: string, body: Buffer): Promise<StoredArtifact> {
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
    const [, , bucket, ...keyParts] = storageRef.split("/");
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: keyParts.join("/") }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error("artifact body missing");
    return Buffer.from(bytes);
  }
  return fs.readFileSync(storageRef);
}

/** Hard-delete an artifact's bytes (erasure linkage). Best-effort idempotent. */
export async function deleteArtifact(storageRef: string): Promise<void> {
  if (storageRef.startsWith("s3://")) {
    const cfg = s3Config();
    if (!cfg) return;
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client(cfg);
    const [, , bucket, ...keyParts] = storageRef.split("/");
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: keyParts.join("/") }));
    return;
  }
  try {
    fs.unlinkSync(storageRef);
  } catch {
    /* already gone */
  }
}
