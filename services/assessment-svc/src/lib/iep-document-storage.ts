import { eraseS3Object } from "@aivo/security/s3-erasure";
/**
 * Object storage for IEP source documents (WS7), modeled on the repo's
 * hardened attachment store (apps/help-center/src/lib/attachments/storage.ts):
 *
 *   · S3-compatible bucket when IEP_DOCS_S3_BUCKET is set — production +
 *     staging (in-cluster MinIO / AWS S3). Endpoint/region/keys via
 *     IEP_DOCS_S3_* with AWS_* fallback credentials. Server-side checksum
 *     verification via ChecksumSHA256; SSE AES256 by default.
 *   · Local directory under IEP_DOCS_DATA_DIR otherwise — dev/test only.
 *
 * Keys are SERVER-GENERATED ("iep-documents/<tenantId>/<uuid>") — user input
 * never reaches the key, so path traversal is impossible by construction; the
 * sanitized display filename lives only on the DB row. There is NO public
 * access path: bytes stream exclusively through the authorized assessment-svc
 * routes (clean scan verdict + checkIepAccess), never via signed URLs.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

export interface StoredIepDocument {
  storageKey: string;
  sizeBytes: number;
  sha256: string;
}

/** tenant segment is a uuid, or the fixed "untenanted" bucket-prefix for
 * learners without a tenant — never user-controlled text. */
const KEY_RE = /^iep-documents\/(?:[0-9a-f-]{36}|untenanted)\/[0-9a-f-]{36}$/;

export function iepDocumentStorageBackend(): "s3" | "local" {
  return process.env.IEP_DOCS_S3_BUCKET ? "s3" : "local";
}

function localDir(): string {
  return process.env.IEP_DOCS_DATA_DIR ?? path.join(process.cwd(), ".data", "iep-documents");
}

/** Generated, non-user-controlled object key. */
export function newIepDocumentKey(tenantId: string | null | undefined): string {
  const tenant = tenantId && /^[0-9a-f-]{36}$/i.test(tenantId) ? tenantId.toLowerCase() : "untenanted";
  return `iep-documents/${tenant}/${randomUUID()}`;
}

export function isValidIepDocumentKey(key: string): boolean {
  return KEY_RE.test(key);
}

export function sha256Hex(body: Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

// ── S3 client (lazy, cached; test seam via resetIepDocumentS3Client) ─────────
let s3Client: unknown | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function s3(): Promise<any> {
  if (s3Client) return s3Client;
  const { S3Client } = await import("@aws-sdk/client-s3");
  const endpoint = process.env.IEP_DOCS_S3_ENDPOINT;
  const accessKeyId = process.env.IEP_DOCS_S3_ACCESS_KEY_ID ?? process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.IEP_DOCS_S3_SECRET_ACCESS_KEY ?? process.env.AWS_SECRET_ACCESS_KEY;
  s3Client = new S3Client({
    region: process.env.IEP_DOCS_S3_REGION ?? process.env.AWS_REGION ?? "us-east-1",
    ...(endpoint
      ? { endpoint, forcePathStyle: (process.env.IEP_DOCS_S3_FORCE_PATH_STYLE ?? "true") === "true" }
      : {}),
    ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
  });
  return s3Client;
}

export function resetIepDocumentS3Client(): void {
  s3Client = null;
}

function localPathFor(key: string): string {
  if (!isValidIepDocumentKey(key)) throw new Error(`invalid iep document key: ${key}`);
  // Key charset is [0-9a-f/-] + the fixed prefix by construction; still
  // resolve + prefix-check.
  const p = path.resolve(localDir(), key);
  if (!p.startsWith(path.resolve(localDir()) + path.sep)) {
    throw new Error("iep document key escapes storage root");
  }
  return p;
}

/** Durably store bytes under a generated key. Returns size + content sha256. */
export async function putIepDocumentObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<StoredIepDocument> {
  if (!isValidIepDocumentKey(key)) throw new Error(`invalid iep document key: ${key}`);
  const digest = sha256Hex(body);
  if (iepDocumentStorageBackend() === "s3") {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.IEP_DOCS_S3_BUCKET!,
        Key: key,
        Body: body,
        ContentType: contentType,
        // S3 verifies the payload against this digest server-side.
        ChecksumSHA256: Buffer.from(digest, "hex").toString("base64"),
        ServerSideEncryption: process.env.IEP_DOCS_S3_SSE === "none" ? undefined : "AES256",
      }), { abortSignal: AbortSignal.timeout(10_000) },
    );
  } else {
    const p = localPathFor(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body);
  }
  return { storageKey: key, sizeBytes: body.length, sha256: digest };
}

/** Read the full object. Throws when absent — callers surface honest 404/410. */
export async function readIepDocumentObject(key: string): Promise<Buffer> {
  if (iepDocumentStorageBackend() === "s3") {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3();
    const res = await client.send(
      new GetObjectCommand({ Bucket: process.env.IEP_DOCS_S3_BUCKET!, Key: key }),
    );
    const bytes = await res.Body!.transformToByteArray();
    return Buffer.from(bytes);
  }
  return fs.readFile(localPathFor(key));
}

/** Whether the object exists (HEAD). */
export async function headIepDocumentObject(key: string): Promise<boolean> {
  if (iepDocumentStorageBackend() === "s3") {
    const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3();
    try {
      await client.send(
        new HeadObjectCommand({ Bucket: process.env.IEP_DOCS_S3_BUCKET!, Key: key }),
      );
      return true;
    } catch {
      return false;
    }
  }
  try {
    await fs.stat(localPathFor(key));
    return true;
  } catch {
    return false;
  }
}

/** Delete the object (idempotent — absent objects are fine). */
export async function deleteIepDocumentObject(key: string): Promise<void> {
  if (!isValidIepDocumentKey(key)) throw new Error("iep_document_key_invalid");
  if (iepDocumentStorageBackend() === "s3") {
    const sdk = await import("@aws-sdk/client-s3");
    const client = await s3();
    await eraseS3Object({ send: command => client.send(command, { abortSignal: AbortSignal.timeout(10_000) }) },
      sdk, process.env.IEP_DOCS_S3_BUCKET!, key);
    return;
  }
  await fs.rm(localPathFor(key), { force: true });
}

