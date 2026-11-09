import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Syllabus upload storage (M4/Phase-2). Uploads to an S3-compatible bucket (Hetzner Object Storage)
 * when SYLLABUS_S3_* is configured; otherwise writes to a local dir so dev works without creds.
 * `forcePathStyle` defaults true for Hetzner/MinIO-style endpoints.
 */
const S3_BUCKET = process.env.SYLLABUS_S3_BUCKET || "";
const LOCAL_DIR = process.env.SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi");

let client: S3Client | null = null;
function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.SYLLABUS_S3_REGION || "eu-central",
      endpoint: process.env.SYLLABUS_S3_ENDPOINT || undefined,
      forcePathStyle: (process.env.SYLLABUS_S3_FORCE_PATH_STYLE || "true") === "true",
      credentials: process.env.SYLLABUS_S3_ACCESS_KEY_ID
        ? { accessKeyId: process.env.SYLLABUS_S3_ACCESS_KEY_ID, secretAccessKey: process.env.SYLLABUS_S3_SECRET_ACCESS_KEY || "" }
        : undefined,
    });
  }
  return client;
}

export interface StoredSyllabus {
  key: string;
  url: string;
  storage: "s3" | "local";
}

export async function storeSyllabus(teacherId: string, filename: string, body: Buffer, contentType: string): Promise<StoredSyllabus> {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `syllabi/${teacherId}/${Date.now()}-${safe}`;
  if (S3_BUCKET) {
    await s3().send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
    const base = (process.env.SYLLABUS_S3_PUBLIC_URL_PREFIX || `${process.env.SYLLABUS_S3_ENDPOINT}/${S3_BUCKET}`).replace(/\/+$/, "");
    return { key, url: `${base}/${key}`, storage: "s3" };
  }
  const dest = path.join(LOCAL_DIR, key);
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, body);
  return { key, url: `/data/${key}`, storage: "local" };
}
