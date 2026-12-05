/**
 * Curriculum source-document storage (GEN-ED Curriculum Alignment, ADR 0013).
 *
 * Unlike the legacy syllabus blob path this namespace is integrity-checked
 * (sha256), type-validated (extension + MIME + magic bytes), size-capped,
 * malware-scanned when a scanner is configured, and NEVER exposed through a
 * public URL — retrieval goes through the authenticated download route which
 * streams by storage key. S3-compatible bucket when SYLLABUS_S3_* is
 * configured (same bucket family, `curriculum/` prefix); local dir fallback
 * for dev.
 */
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import crypto from "node:crypto";
import net from "node:net";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";

const S3_BUCKET = process.env.SYLLABUS_S3_BUCKET || "";
const LOCAL_DIR =
  process.env.SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi");

export const CURRICULUM_MAX_BYTES = 20 * 1024 * 1024;
export const CURRICULUM_ACCEPTED_FORMATS_MESSAGE =
  "Accepted formats: PDF, DOCX, TXT, CSV, PNG, JPG, JPEG, and WEBP. Legacy .doc files are not supported.";

/** Allowed upload types: extension → acceptable MIME prefixes. */
const ALLOWED_TYPES: Record<string, string[]> = {
  ".pdf": ["application/pdf"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ".txt": ["text/plain"],
  ".csv": ["text/csv", "application/csv", "text/plain"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".webp": ["image/webp"],
};

/** Magic-byte signatures per extension (empty list = text formats, no magic). */
const MAGIC: Record<string, number[][]> = {
  ".pdf": [[0x25, 0x50, 0x44, 0x46]], // %PDF
  ".docx": [[0x50, 0x4b, 0x03, 0x04]], // zip
  ".png": [[0x89, 0x50, 0x4e, 0x47]],
  ".jpg": [[0xff, 0xd8, 0xff]],
  ".jpeg": [[0xff, 0xd8, 0xff]],
  ".webp": [[0x52, 0x49, 0x46, 0x46]], // RIFF
  ".txt": [],
  ".csv": [],
};

export type FileValidation =
  | { ok: true; ext: string }
  | { ok: false; code: "unsupported_type" | "mime_mismatch" | "magic_mismatch" | "too_large" | "empty_file" };

export function validateCurriculumFile(
  filename: string,
  contentType: string,
  body: Buffer,
): FileValidation {
  if (!body || body.length === 0) return { ok: false, code: "empty_file" };
  if (body.length > CURRICULUM_MAX_BYTES) return { ok: false, code: "too_large" };
  const ext = path.extname(filename || "").toLowerCase();
  const allowed = ALLOWED_TYPES[ext];
  if (!allowed) return { ok: false, code: "unsupported_type" };
  const mime = (contentType || "").split(";")[0]!.trim().toLowerCase();
  if (mime && !allowed.includes(mime)) return { ok: false, code: "mime_mismatch" };
  const sigs = MAGIC[ext] ?? [];
  if (sigs.length > 0) {
    const matches = sigs.some((sig) => sig.every((b, i) => body[i] === b));
    if (!matches) return { ok: false, code: "magic_mismatch" };
  }
  return { ok: true, ext };
}

export function sha256Of(body: Buffer): string {
  return crypto.createHash("sha256").update(body).digest("hex");
}

/**
 * Malware scan via a clamd INSTREAM socket when CLAMAV_HOST is configured
 * (same protocol + env contract as the repo's approved scanner,
 * services/assessment-svc/src/lib/av-scan.ts). No scanner configured →
 * "unavailable" (recorded honestly on the document row; the pipeline
 * proceeds but the status is visible, never claimed clean). Scanner errors
 * → "unavailable". A FOUND verdict → "infected" and the caller must refuse
 * to parse/serve the file.
 */
export async function scanForMalware(
  body: Buffer,
): Promise<"clean" | "infected" | "unavailable"> {
  const host = process.env.CLAMAV_HOST || "";
  if (!host) return "unavailable";
  const port = Number.parseInt(process.env.CLAMAV_PORT || "3310", 10);
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout: 10_000 });
    let response = "";
    const finish = (verdict: "clean" | "infected" | "unavailable") => {
      socket.destroy();
      resolve(verdict);
    };
    socket.on("error", () => finish("unavailable"));
    socket.on("timeout", () => finish("unavailable"));
    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (response.includes("\0") || response.includes("\n")) {
        if (response.includes("FOUND")) return finish("infected");
        if (response.includes("OK")) return finish("clean");
        finish("unavailable");
      }
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const size = Buffer.alloc(4);
      size.writeUInt32BE(body.length, 0);
      socket.write(size);
      socket.write(body);
      const zero = Buffer.alloc(4);
      socket.write(zero);
    });
  });
}

let client: S3Client | null = null;
function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.SYLLABUS_S3_REGION || "eu-central",
      endpoint: process.env.SYLLABUS_S3_ENDPOINT || undefined,
      forcePathStyle: (process.env.SYLLABUS_S3_FORCE_PATH_STYLE || "true") === "true",
      credentials: process.env.SYLLABUS_S3_ACCESS_KEY_ID
        ? {
            accessKeyId: process.env.SYLLABUS_S3_ACCESS_KEY_ID,
            secretAccessKey: process.env.SYLLABUS_S3_SECRET_ACCESS_KEY || "",
          }
        : undefined,
    });
  }
  return client;
}

/** Store the document body; returns the storage key only — no URL, ever. */
export async function storeCurriculumDocument(
  tenantKey: string,
  uploaderId: string,
  filename: string,
  body: Buffer,
  contentType: string,
): Promise<{ key: string; storage: "s3" | "local" }> {
  const safe = (filename || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `curriculum/${tenantKey}/${uploaderId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safe}`;
  if (S3_BUCKET) {
    await s3().send(
      new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: body, ContentType: contentType }),
    );
    return { key, storage: "s3" };
  }
  const dest = path.join(LOCAL_DIR, key);
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, body);
  return { key, storage: "local" };
}

/** Authenticated retrieval by storage key (S3 or local). Null when missing. */
export async function readCurriculumDocument(key: string): Promise<Buffer | null> {
  if (!key.startsWith("curriculum/") || key.includes("..")) return null;
  if (S3_BUCKET) {
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  }
  const src = path.join(LOCAL_DIR, key);
  if (!path.resolve(src).startsWith(path.resolve(LOCAL_DIR))) return null;
  if (!existsSync(src)) return null;
  try {
    return readFileSync(src);
  } catch {
    return null;
  }
}

/**
 * D13: remove a stored document body by storage key (S3 or local). Only keys
 * in the `curriculum/` namespace are touched. Resolves true once the object
 * is gone (an already-missing object counts), false when the store refused.
 */
export async function deleteCurriculumDocument(key: string): Promise<boolean> {
  if (!key.startsWith("curriculum/") || key.includes("..")) return false;
  if (S3_BUCKET) {
    try {
      // S3 DeleteObject is idempotent: a missing key also succeeds.
      await s3().send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
      return true;
    } catch {
      return false;
    }
  }
  const src = path.join(LOCAL_DIR, key);
  if (!path.resolve(src).startsWith(path.resolve(LOCAL_DIR))) return false;
  try {
    rmSync(src, { force: true });
    return true;
  } catch {
    return false;
  }
}
