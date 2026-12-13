/**
 * Private artifact storage for scratch pad work (vector JSON, previews,
 * exports). Modeled on identity-svc/lib/avatar-storage.ts:
 *
 *  - S3-compatible bucket when SCRATCH_PAD_S3_BUCKET is set (Hetzner/MinIO
 *    path-style supported), local-disk fallback for dev/test.
 *  - Keys are tenant + learner + session scoped:
 *      scratch-pad/<tenantId>/<learnerId>/<sessionId>/<name>
 *  - NO public URLs, NO public listing: reads go through the authenticated
 *    streaming route only, which enforces the learner-scope check and
 *    ledgers review access. Bucket must be private; encryption at rest is
 *    the bucket's SSE config.
 *  - Size caps + content-type allowlist; keys are validated against
 *    traversal before every read/write.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";

const S3_BUCKET = process.env.SCRATCH_PAD_S3_BUCKET || "";
const S3_ENDPOINT = process.env.SCRATCH_PAD_S3_ENDPOINT || "";
const S3_REGION = process.env.SCRATCH_PAD_S3_REGION || "us-east-1";
const S3_ACCESS_KEY_ID = process.env.SCRATCH_PAD_S3_ACCESS_KEY_ID || "";
const S3_SECRET_ACCESS_KEY = process.env.SCRATCH_PAD_S3_SECRET_ACCESS_KEY || "";
const S3_FORCE_PATH_STYLE = (process.env.SCRATCH_PAD_S3_FORCE_PATH_STYLE ?? "true") !== "false";

const LOCAL_DIR = process.env.SCRATCH_PAD_LOCAL_DIR || ".data/scratch-pad";

/** 4 MB vector JSON / preview cap — large artifacts must be compressed client-side. */
export const SCRATCH_PAD_MAX_ARTIFACT_BYTES = 4 * 1024 * 1024;

const ALLOWED_CONTENT_TYPES = new Set([
  "application/json",
  "image/svg+xml",
  "application/pdf",
]);

const KEY_RE = /^scratch-pad\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/;

export function buildArtifactKey(
  tenantId: string,
  learnerId: string,
  sessionId: string,
  name: string,
): string {
  const safe = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeName = name.replace(/[^A-Za-z0-9._-]/g, "_");
  return `scratch-pad/${safe(tenantId)}/${safe(learnerId)}/${safe(sessionId)}/${safeName}`;
}

export function isValidArtifactKey(key: string): boolean {
  return KEY_RE.test(key) && !key.includes("..");
}

/** Key must belong to the given tenant + learner (defense in depth on reads). */
export function keyBelongsTo(key: string, tenantId: string, learnerId: string): boolean {
  const safe = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_");
  return key.startsWith(`scratch-pad/${safe(tenantId)}/${safe(learnerId)}/`);
}

/**
 * LJ WS7 / INK-03 (service side). In production and staging the only store is
 * the bucket. The chart mounts the root filesystem read-only and runs more
 * than one replica, so the local-disk fallback there fails with EROFS (a raw
 * 500) or, on a writable volume, splits a learner's work across pods.
 *
 * With no bucket in a production-like process nothing is written to or read
 * from disk: writes refuse with `ScratchPadStorageUnconfiguredError`, which the
 * routes turn into the typed 503 below, and reads answer "not stored".
 * Development and tests (any other NODE_ENV) keep the local directory.
 */
export const SCRATCH_PAD_STORAGE_UNCONFIGURED_CODE = "scratch_pad_storage_unconfigured";

export type ScratchPadStorageMode = "s3" | "local" | "unconfigured";

export function scratchPadStorageMode(env: NodeJS.ProcessEnv = process.env): ScratchPadStorageMode {
  if (S3_BUCKET) return "s3";
  const nodeEnv = env.NODE_ENV;
  return nodeEnv === "production" || nodeEnv === "staging" ? "unconfigured" : "local";
}

export function assertScratchPadStorageConfigured(): void {
  if (scratchPadStorageMode() === "unconfigured") {
    throw new ScratchPadStorageUnconfiguredError();
  }
}

export class ScratchPadStorageUnconfiguredError extends Error {
  readonly code = SCRATCH_PAD_STORAGE_UNCONFIGURED_CODE;
  constructor() {
    super("Scratch pad object storage is not configured (SCRATCH_PAD_S3_BUCKET is unset)");
    this.name = "ScratchPadStorageUnconfiguredError";
  }
}

/** The body every scratch pad write route answers with while storage is unconfigured. */
export function scratchPadStorageUnconfiguredBody() {
  return {
    error: "Turned-in work cannot be saved right now.",
    code: SCRATCH_PAD_STORAGE_UNCONFIGURED_CODE,
    // An operator has to configure the bucket; pressing Retry cannot fix it.
    retryable: false,
    learnerMessage: "We can't save your work right now. Your pad is still here. Please tell a grown-up.",
  } as const;
}

let s3ClientPromise: Promise<any> | null = null;

async function s3(): Promise<any> {
  if (!s3ClientPromise) {
    s3ClientPromise = import("@aws-sdk/client-s3").then((mod) => ({
      mod,
      client: new mod.S3Client({
        region: S3_REGION,
        ...(S3_ENDPOINT ? { endpoint: S3_ENDPOINT } : {}),
        forcePathStyle: S3_FORCE_PATH_STYLE,
        ...(S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY
          ? {
              credentials: {
                accessKeyId: S3_ACCESS_KEY_ID,
                secretAccessKey: S3_SECRET_ACCESS_KEY,
              },
            }
          : {}),
      }),
    }));
  }
  return s3ClientPromise;
}

function localPath(key: string): string {
  const path = normalize(join(LOCAL_DIR, key));
  if (!normalize(path).startsWith(normalize(LOCAL_DIR))) {
    throw new Error("Invalid storage key (path traversal)");
  }
  return path;
}

export interface StoredObject {
  body: Buffer;
  contentType: string;
}

export async function putScratchPadObject(
  key: string,
  body: Buffer | string,
  contentType: string,
): Promise<{ key: string; byteSize: number; storage: "s3" | "local" }> {
  if (!isValidArtifactKey(key)) throw new Error("Invalid scratch pad storage key");
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw new Error(`Unsupported scratch pad content type: ${contentType}`);
  }
  const buffer = typeof body === "string" ? Buffer.from(body, "utf8") : body;
  if (buffer.byteLength > SCRATCH_PAD_MAX_ARTIFACT_BYTES) {
    throw new Error("Scratch pad artifact exceeds size limit");
  }
  if (S3_BUCKET) {
    const { mod, client } = await s3();
    await client.send(
      new mod.PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        // Never public: rely on private bucket policy; no ACL grants here.
        CacheControl: "private, no-store",
      }),
    );
    return { key, byteSize: buffer.byteLength, storage: "s3" };
  }
  if (scratchPadStorageMode() === "unconfigured") throw new ScratchPadStorageUnconfiguredError();
  const path = localPath(key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buffer);
  await writeFile(`${path}.meta`, contentType, "utf8");
  return { key, byteSize: buffer.byteLength, storage: "local" };
}

export async function getScratchPadObject(key: string): Promise<StoredObject | null> {
  if (!isValidArtifactKey(key)) return null;
  if (S3_BUCKET) {
    try {
      const { mod, client } = await s3();
      const result = await client.send(
        new mod.GetObjectCommand({ Bucket: S3_BUCKET, Key: key }),
      );
      const chunks: Buffer[] = [];
      for await (const chunk of result.Body as AsyncIterable<Buffer>) {
        chunks.push(Buffer.from(chunk));
      }
      return {
        body: Buffer.concat(chunks),
        contentType: result.ContentType || "application/octet-stream",
      };
    } catch {
      return null;
    }
  }
  // Nothing was ever stored on this pod's disk in a production-like process.
  if (scratchPadStorageMode() === "unconfigured") return null;
  try {
    const path = localPath(key);
    const body = await readFile(path);
    let contentType = "application/octet-stream";
    try {
      contentType = (await readFile(`${path}.meta`, "utf8")).trim();
    } catch {
      /* default */
    }
    return { body, contentType };
  } catch {
    return null;
  }
}
