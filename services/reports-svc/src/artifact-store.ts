/**
 * S3-compatible object storage for rendered report artifacts (moves result
 * bytes out of the in-memory store / Postgres runtime-state row).
 *
 *  - Keys are tenant-scoped: `tenants/{tenantId}/reports/{runId}.{ext}`
 *    (platform-scope runs use the `_platform` sentinel, mirroring quotaKey).
 *    Segments are charset-validated — never interpolate raw input into keys.
 *  - Every upload is encrypted with SSE-KMS (customer-managed key,
 *    REPORTS_KMS_KEY_ID) and carries a SHA-256 checksum S3 verifies on write;
 *    the hex digest is recorded on the run and re-verified on read.
 *  - Downloads are served via short-lived presigned URLs (default 300s), so
 *    replicas never have to hold artifact bytes in memory.
 *  - Retention: purgeExpiredArtifacts deletes objects older than
 *    REPORTS_RETENTION_DAYS (default 90); wired to a daily unref'd interval
 *    in server.ts (learning-svc sweeper pattern).
 *
 * In production/staging the bucket + KMS key are REQUIRED (boot fails
 * closed in server.ts); outside those envs the service may fall back to the
 * legacy in-memory buffer path when no bucket is configured (dev ergonomics).
 */
import { createHash } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const DEFAULT_PRESIGN_TTL_SECONDS = 300;
export const DEFAULT_RETENTION_DAYS = 90;

/** Production-like envs must never fall back to in-memory artifact bytes. */
export function isProductionLike(env: string | undefined = process.env.NODE_ENV): boolean {
  return env === "production" || env === "staging";
}

export function retentionDays(): number {
  const raw = Number(process.env.REPORTS_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_RETENTION_DAYS;
}

export function sha256Hex(body: Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

function sha256Base64(body: Buffer): string {
  return createHash("sha256").update(body).digest("base64");
}

/** Sentinel tenant segment for platform-scope runs (tenantId === null). */
export const PLATFORM_TENANT_SEGMENT = "_platform";

const SEGMENT_RE = /^[A-Za-z0-9_-]{1,128}$/;
const EXTENSION_RE = /^[a-z0-9]{1,16}$/;
const KEY_RE = /^tenants\/[A-Za-z0-9_-]{1,128}\/reports\/[A-Za-z0-9_-]{1,128}\.[a-z0-9]{1,16}$/;

/**
 * Build the tenant-scoped object key. Throws on any segment outside the
 * allowed charset so hostile tenant/run ids can never escape the prefix.
 */
export function buildArtifactKey(tenantId: string | null, runId: string, extension: string): string {
  const tenantSegment = tenantId ?? PLATFORM_TENANT_SEGMENT;
  if (!SEGMENT_RE.test(tenantSegment)) {
    throw new Error(`Invalid tenantId for artifact key: ${JSON.stringify(tenantId)}`);
  }
  if (!SEGMENT_RE.test(runId)) {
    throw new Error(`Invalid runId for artifact key: ${JSON.stringify(runId)}`);
  }
  if (!EXTENSION_RE.test(extension)) {
    throw new Error(`Invalid extension for artifact key: ${JSON.stringify(extension)}`);
  }
  return `tenants/${tenantSegment}/reports/${runId}.${extension}`;
}

export function isValidArtifactKey(key: string): boolean {
  return KEY_RE.test(key) && !key.includes("..");
}

/** Thrown when downloaded bytes do not match the checksum recorded at upload. */
export class ArtifactIntegrityError extends Error {
  constructor(
    public readonly key: string,
    public readonly expectedSha256: string,
    public readonly actualSha256: string,
  ) {
    super(
      `Artifact integrity check failed for ${key}: expected sha256 ${expectedSha256}, got ${actualSha256}`,
    );
    this.name = "ArtifactIntegrityError";
  }
}

export interface ArtifactStoreConfig {
  bucket: string;
  /** SSE-KMS customer-managed key. Required in production/staging. */
  kmsKeyId?: string;
  region?: string;
  /** S3-compatible endpoint (MinIO/R2/Hetzner). */
  endpoint?: string;
  forcePathStyle?: boolean;
  credentials?: { accessKeyId: string; secretAccessKey: string };
  /** Injectable client for tests; defaults to one built from this config. */
  client?: S3Client;
}

export interface PutArtifactInput {
  tenantId: string | null;
  runId: string;
  body: Buffer;
  contentType: string;
  extension: string;
}

export interface PutArtifactResult {
  key: string;
  sha256hex: string;
  size: number;
}

export class S3ArtifactStore {
  readonly bucket: string;
  readonly kmsKeyId?: string;
  private readonly client: S3Client;

  constructor(config: ArtifactStoreConfig) {
    if (!config.bucket) throw new Error("S3ArtifactStore requires a bucket");
    this.bucket = config.bucket;
    this.kmsKeyId = config.kmsKeyId;
    this.client =
      config.client ??
      new S3Client({
        region: config.region ?? process.env.AWS_REGION ?? "us-east-1",
        ...(config.endpoint ? { endpoint: config.endpoint } : {}),
        // Path-style is the norm for S3-compatible stores behind one host.
        forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
        ...(config.credentials ? { credentials: config.credentials } : {}),
      });
  }

  /**
   * Upload one rendered artifact: SSE-KMS encrypted, SHA-256 checksum
   * (verified server-side via ChecksumSHA256), correct content type.
   */
  async putArtifact(input: PutArtifactInput): Promise<PutArtifactResult> {
    const key = buildArtifactKey(input.tenantId, input.runId, input.extension);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.body,
        ContentType: input.contentType,
        ChecksumSHA256: sha256Base64(input.body),
        // Encrypt at rest with the customer-managed key when configured
        // (always configured in production/staging — see boot guard).
        ...(this.kmsKeyId
          ? { ServerSideEncryption: "aws:kms" as const, SSEKMSKeyId: this.kmsKeyId }
          : {}),
        // Reports can contain student PII — never cacheable by intermediaries.
        CacheControl: "private, no-store",
      }),
    );
    return { key, sha256hex: sha256Hex(input.body), size: input.body.byteLength };
  }

  /**
   * Fetch artifact bytes. When `expectedSha256hex` is provided the received
   * bytes are re-hashed and an ArtifactIntegrityError is thrown on mismatch.
   */
  async getArtifact(
    key: string,
    expectedSha256hex?: string,
  ): Promise<{ body: Buffer; contentType: string; sha256hex: string }> {
    if (!isValidArtifactKey(key)) throw new Error(`Invalid artifact key: ${JSON.stringify(key)}`);
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    const chunks: Buffer[] = [];
    for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks);
    const actual = sha256Hex(body);
    if (expectedSha256hex && actual !== expectedSha256hex) {
      throw new ArtifactIntegrityError(key, expectedSha256hex, actual);
    }
    return {
      body,
      contentType: result.ContentType ?? "application/octet-stream",
      sha256hex: actual,
    };
  }

  /** True when the stored object still matches the recorded checksum. */
  async verifyArtifact(key: string, expectedSha256hex: string): Promise<boolean> {
    try {
      await this.getArtifact(key, expectedSha256hex);
      return true;
    } catch (err) {
      if (err instanceof ArtifactIntegrityError) return false;
      throw err;
    }
  }

  async deleteArtifact(key: string): Promise<void> {
    if (!isValidArtifactKey(key)) throw new Error(`Invalid artifact key: ${JSON.stringify(key)}`);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /**
   * Delete artifacts older than the retention window (REPORTS_RETENTION_DAYS,
   * default 90 days), judged by S3 LastModified. Scans only the tenants/
   * prefix so unrelated objects in a shared bucket are never touched.
   */
  async purgeExpiredArtifacts(
    options: { retentionDays?: number; now?: Date } = {},
  ): Promise<{ scanned: number; deleted: number; deletedKeys: string[] }> {
    const days = options.retentionDays ?? retentionDays();
    const now = options.now ?? new Date();
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    let scanned = 0;
    const deletedKeys: string[] = [];
    let continuationToken: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: "tenants/",
          ContinuationToken: continuationToken,
        }),
      );
      for (const object of page?.Contents ?? []) {
        if (!object.Key) continue;
        scanned += 1;
        if (object.LastModified && object.LastModified.getTime() < cutoff.getTime()) {
          await this.client.send(
            new DeleteObjectCommand({ Bucket: this.bucket, Key: object.Key }),
          );
          deletedKeys.push(object.Key);
        }
      }
      continuationToken = page?.IsTruncated ? page?.NextContinuationToken : undefined;
    } while (continuationToken);
    return { scanned, deleted: deletedKeys.length, deletedKeys };
  }

  /** Short-lived signed GET URL (default 300s) for browser/API download. */
  async presignDownload(
    key: string,
    options: { ttlSeconds?: number; filename?: string } = {},
  ): Promise<{ url: string; expiresAt: string }> {
    if (!isValidArtifactKey(key)) throw new Error(`Invalid artifact key: ${JSON.stringify(key)}`);
    const ttlSeconds = options.ttlSeconds ?? DEFAULT_PRESIGN_TTL_SECONDS;
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(options.filename
        ? {
            ResponseContentDisposition: `attachment; filename="${options.filename.replace(/["\\\r\n]/g, "_")}"`,
          }
        : {}),
    });
    const url = await getSignedUrl(this.client, command, { expiresIn: ttlSeconds });
    return { url, expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString() };
  }
}

/**
 * Build the store from environment configuration.
 *
 *  - REPORTS_S3_BUCKET       bucket name (REQUIRED in production/staging)
 *  - REPORTS_KMS_KEY_ID      SSE-KMS CMK (REQUIRED in production/staging)
 *  - REPORTS_S3_ENDPOINT | S3_ENDPOINT | AWS_ENDPOINT_URL_S3
 *                            optional S3-compatible endpoint
 *  - REPORTS_S3_FORCE_PATH_STYLE  "true"/"false" (default: true when a
 *                            custom endpoint is set)
 *  - REPORTS_S3_REGION | AWS_REGION  region (default us-east-1)
 *
 * Returns null (dev in-memory fallback) ONLY outside production/staging;
 * in production/staging a missing bucket or KMS key throws so the service
 * refuses to boot rather than silently keeping PII artifacts in memory.
 */
export function createArtifactStoreFromEnv(env: NodeJS.ProcessEnv = process.env): S3ArtifactStore | null {
  const bucket = env.REPORTS_S3_BUCKET;
  const kmsKeyId = env.REPORTS_KMS_KEY_ID;
  if (isProductionLike(env.NODE_ENV)) {
    const missing = [
      ...(bucket ? [] : ["REPORTS_S3_BUCKET"]),
      ...(kmsKeyId ? [] : ["REPORTS_KMS_KEY_ID"]),
    ];
    if (missing.length) {
      throw new Error(
        `reports-svc: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} required in ` +
          `${env.NODE_ENV}. Report artifacts must be stored in S3-compatible object storage with `
          + "SSE-KMS (customer-managed key); the in-memory buffer fallback is dev-only.",
      );
    }
  }
  if (!bucket) return null; // dev/test fallback: in-memory result buffers.
  const endpoint = env.REPORTS_S3_ENDPOINT || env.S3_ENDPOINT || env.AWS_ENDPOINT_URL_S3 || undefined;
  const forcePathStyleRaw = env.REPORTS_S3_FORCE_PATH_STYLE;
  return new S3ArtifactStore({
    bucket,
    kmsKeyId,
    endpoint,
    region: env.REPORTS_S3_REGION || env.AWS_REGION || undefined,
    forcePathStyle:
      forcePathStyleRaw !== undefined ? forcePathStyleRaw !== "false" : Boolean(endpoint),
  });
}

// ── Process-wide singleton (mirrors store.ts getStore/resetStore) ──────────
// `undefined` = not initialised yet; `null` = explicitly no store (dev).
let singleton: S3ArtifactStore | null | undefined;

export function getArtifactStore(): S3ArtifactStore | null {
  if (singleton === undefined) singleton = createArtifactStoreFromEnv();
  return singleton;
}

export function setArtifactStore(store: S3ArtifactStore | null): void {
  singleton = store;
}

export function resetArtifactStore(): void {
  singleton = undefined;
}
