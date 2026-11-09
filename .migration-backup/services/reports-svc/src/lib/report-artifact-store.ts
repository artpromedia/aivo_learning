/**
 * Report artifact storage — rendered report bytes (CSV/JSON/Parquet/PDF) live
 * here, NOT in Postgres rows. Cloned from data-governance-svc's
 * export-storage (DSAR artifacts) pattern:
 *
 *   - Production and staging are fail-closed: REPORTS_ARTIFACT_S3_BUCKET must
 *     select durable S3-compatible storage. Local filesystem storage is
 *     intentionally limited to development and tests.
 *   - Encryption at rest: SSE-KMS with the customer-managed key in
 *     REPORTS_ARTIFACT_S3_KMS_KEY_ID when set (the production posture),
 *     otherwise SSE AES256.
 *   - Integrity: every put computes a sha256 checksum which the caller
 *     persists on the run row and the download route re-verifies before
 *     serving bytes; the same digest is sent as S3 ChecksumSHA256 so the
 *     object store verifies the received bytes server-side too.
 *   - Retention: ensureReportArtifactLifecycle() applies a bucket lifecycle
 *     rule expiring artifacts after REPORTS_ARTIFACT_RETENTION_DAYS
 *     (default 90) — call it at boot; failures are logged loudly but do not
 *     crash the service (bucket-policy permissions vary by platform; artifact
 *     writes themselves stay fail-closed).
 *   - The authenticated download route deliberately STREAMS bytes through the
 *     service (no ambient public URL). presignReportArtifactDownload() exists
 *     for S3-native consumers (integrity tooling, future DSAR export
 *     hand-off) and is covered by the realinfra suite; it is not the client
 *     download path.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketLifecycleConfigurationCommand,
  PutObjectCommand,
  S3Client,
  type ServerSideEncryption,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface StoredReportArtifact {
  storageRef: string;
  sizeBytes: number;
  /** sha256 hex of the stored bytes. */
  checksum: string;
}

export const DEFAULT_PRESIGN_TTL_SECONDS = 300;
export const DEFAULT_RETENTION_DAYS = 90;

export function sha256Hex(body: Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

function isProductionLike(): boolean {
  const env = process.env.NODE_ENV;
  const aivoEnv = process.env.AIVO_ENV;
  return (
    env === "production" || aivoEnv === "production" || aivoEnv === "staging" || env === "staging"
  );
}

function localDir(): string {
  return (
    process.env.REPORTS_ARTIFACT_LOCAL_DIR || path.join(os.tmpdir(), "aivo-reports-artifacts")
  );
}

function s3Config() {
  const bucket = process.env.REPORTS_ARTIFACT_S3_BUCKET;
  if (!bucket) return null;
  const kmsKeyId = process.env.REPORTS_ARTIFACT_S3_KMS_KEY_ID;
  return {
    bucket,
    endpoint: process.env.REPORTS_ARTIFACT_S3_ENDPOINT,
    region: process.env.REPORTS_ARTIFACT_S3_REGION || "us-east-1",
    accessKeyId: process.env.REPORTS_ARTIFACT_S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.REPORTS_ARTIFACT_S3_SECRET_ACCESS_KEY,
    // Customer-managed KMS when a key is configured; AES256 otherwise.
    sse: (process.env.REPORTS_ARTIFACT_S3_SSE ||
      (kmsKeyId ? "aws:kms" : "AES256")) as ServerSideEncryption,
    kmsKeyId,
    retentionDays: Number(process.env.REPORTS_ARTIFACT_RETENTION_DAYS) || DEFAULT_RETENTION_DAYS,
  };
}

/** Refuse to boot production/staging with ephemeral report-artifact storage. */
export function assertReportArtifactStorageConfigured(): void {
  if (isProductionLike() && !s3Config()) {
    throw new Error(
      "reports-svc: REPORTS_ARTIFACT_S3_BUCKET is required in production/staging; " +
        "report artifacts must use durable object storage",
    );
  }
}

let cachedClient: S3Client | null = null;
let cachedClientKey = "";

function s3Client(cfg: NonNullable<ReturnType<typeof s3Config>>): S3Client {
  const key = `${cfg.endpoint ?? ""}|${cfg.region}|${cfg.accessKeyId ?? ""}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = new S3Client({
      region: cfg.region,
      ...(cfg.endpoint ? { endpoint: cfg.endpoint, forcePathStyle: true } : {}),
      ...(cfg.accessKeyId && cfg.secretAccessKey
        ? { credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } }
        : {}),
    });
    cachedClientKey = key;
  }
  return cachedClient;
}

/** Test hook: drop the cached S3 client so a new endpoint/creds take effect. */
export function resetReportArtifactS3Client(): void {
  cachedClient = null;
  cachedClientKey = "";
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
    const client = s3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ServerSideEncryption: cfg.sse,
        ...(cfg.sse === "aws:kms" && cfg.kmsKeyId ? { SSEKMSKeyId: cfg.kmsKeyId } : {}),
        // S3 re-computes and verifies this digest on receipt, so a corrupted
        // upload fails the put instead of persisting bad bytes.
        ChecksumSHA256: Buffer.from(checksum, "hex").toString("base64"),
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
    const client = s3Client(cfg);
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
    const client = s3Client(cfg);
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
    const client = s3Client(cfg);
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

/**
 * Short-lived presigned GET for an S3-resident artifact. NOT the client
 * download path (the authenticated route streams bytes) — this exists for
 * S3-native consumers and is exercised by the realinfra suite. Throws for
 * local-filesystem refs.
 */
export async function presignReportArtifactDownload(
  storageRef: string,
  ttlSeconds = DEFAULT_PRESIGN_TTL_SECONDS,
): Promise<{ url: string; expiresAt: string }> {
  if (!storageRef.startsWith("s3://")) {
    throw new Error("presign requires an S3 storage ref");
  }
  const cfg = s3Config();
  if (!cfg) throw new Error("S3 storage is not configured but the artifact is on S3");
  const client = s3Client(cfg);
  const { bucket, key } = parseS3Ref(storageRef);
  const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: ttlSeconds,
  });
  return { url, expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString() };
}

/**
 * Apply the artifact-retention lifecycle rule to the configured bucket
 * (expire report artifacts after REPORTS_ARTIFACT_RETENTION_DAYS, default
 * 90). Idempotent — safe to call at every boot. Returns false (after loud
 * logging by the caller) instead of throwing when S3 is not configured, so
 * dev/test boots skip cleanly.
 */
export async function ensureReportArtifactLifecycle(): Promise<boolean> {
  const cfg = s3Config();
  if (!cfg) return false;
  const client = s3Client(cfg);
  await client.send(
    new PutBucketLifecycleConfigurationCommand({
      Bucket: cfg.bucket,
      LifecycleConfiguration: {
        Rules: [
          {
            ID: "aivo-report-artifact-retention",
            Status: "Enabled",
            Filter: { Prefix: "" },
            Expiration: { Days: cfg.retentionDays },
          },
        ],
      },
    }),
  );
  return true;
}
