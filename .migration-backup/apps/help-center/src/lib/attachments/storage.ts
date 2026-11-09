/**
 * Attachment object storage for Contact Support (Finding B / D-06).
 *
 * Bytes are NEVER stored in database rows. Two backends, mirroring the
 * help-center's established dual-backend model (Postgres-or-JSONL in
 * lib/store.ts) and the platform's S3 adapters (reports-svc
 * report-artifact-store is the pattern source):
 *
 *   · S3-compatible bucket when HELP_ATTACH_S3_BUCKET is set — production +
 *     staging (in-cluster MinIO / AWS S3). Server-side checksum verification
 *     via ChecksumSHA256; SSE AES256 by default.
 *   · Local directory under HELP_DATA_DIR/attachments otherwise — dev and the
 *     standalone single-container deploy with its documented writable volume.
 *
 * Keys are GENERATED (uuid-based, date-partitioned) — user-controlled
 * filenames never reach the key, so path traversal is impossible by
 * construction. The original filename lives only in the metadata row.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

export interface StoredObject {
  storageKey: string;
  sizeBytes: number;
  sha256: string;
}

const KEY_RE = /^support-attachments\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/;

export function attachmentStorageBackend(): "s3" | "local" {
  return process.env.HELP_ATTACH_S3_BUCKET ? "s3" : "local";
}

function localDir(): string {
  return path.join(process.env.HELP_DATA_DIR ?? path.join(process.cwd(), ".data"), "attachments");
}

/** Generated, non-user-controlled object key. */
export function newAttachmentKey(now = new Date()): string {
  const y = String(now.getUTCFullYear());
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `support-attachments/${y}/${m}/${randomUUID()}`;
}

export function isValidAttachmentKey(key: string): boolean {
  return KEY_RE.test(key);
}

export function sha256Hex(body: Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

// ── S3 client (lazy, cached; test seam via resetAttachmentS3Client) ──────────
let s3Client: unknown | null = null;

async function s3(): Promise<any> {
  if (s3Client) return s3Client;
  const { S3Client } = await import("@aws-sdk/client-s3");
  const endpoint = process.env.HELP_ATTACH_S3_ENDPOINT;
  const accessKeyId = process.env.HELP_ATTACH_S3_ACCESS_KEY_ID ?? process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.HELP_ATTACH_S3_SECRET_ACCESS_KEY ?? process.env.AWS_SECRET_ACCESS_KEY;
  s3Client = new S3Client({
    region: process.env.HELP_ATTACH_S3_REGION ?? "us-east-1",
    ...(endpoint ? { endpoint, forcePathStyle: (process.env.HELP_ATTACH_S3_FORCE_PATH_STYLE ?? "true") === "true" } : {}),
    ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
  });
  return s3Client;
}

export function resetAttachmentS3Client(): void {
  s3Client = null;
}

function localPathFor(key: string): string {
  if (!isValidAttachmentKey(key)) throw new Error(`invalid attachment key: ${key}`);
  // Key charset is [0-9a-f/-] by construction; still resolve + prefix-check.
  const p = path.resolve(localDir(), key);
  if (!p.startsWith(path.resolve(localDir()) + path.sep)) throw new Error("attachment key escapes storage root");
  return p;
}

/** Durably store bytes under a generated key. Returns size + content sha256. */
export async function putAttachmentObject(key: string, body: Buffer, contentType: string): Promise<StoredObject> {
  if (!isValidAttachmentKey(key)) throw new Error(`invalid attachment key: ${key}`);
  const digest = sha256Hex(body);
  if (attachmentStorageBackend() === "s3") {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.HELP_ATTACH_S3_BUCKET!,
        Key: key,
        Body: body,
        ContentType: contentType,
        // S3 verifies the payload against this digest server-side.
        ChecksumSHA256: Buffer.from(digest, "hex").toString("base64"),
        ServerSideEncryption: process.env.HELP_ATTACH_S3_SSE === "none" ? undefined : "AES256",
      }),
    );
  } else {
    const p = localPathFor(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body);
  }
  return { storageKey: key, sizeBytes: body.length, sha256: digest };
}

/** Read the full object. Throws when absent — callers surface honest 404/410. */
export async function readAttachmentObject(key: string): Promise<Buffer> {
  if (attachmentStorageBackend() === "s3") {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3();
    const res = await client.send(
      new GetObjectCommand({ Bucket: process.env.HELP_ATTACH_S3_BUCKET!, Key: key }),
    );
    const bytes = await res.Body!.transformToByteArray();
    return Buffer.from(bytes);
  }
  return fs.readFile(localPathFor(key));
}

/** Delete the object (idempotent — absent objects are fine). */
export async function deleteAttachmentObject(key: string): Promise<void> {
  if (attachmentStorageBackend() === "s3") {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3();
    await client.send(
      new DeleteObjectCommand({ Bucket: process.env.HELP_ATTACH_S3_BUCKET!, Key: key }),
    );
    return;
  }
  await fs.rm(localPathFor(key), { force: true });
}
