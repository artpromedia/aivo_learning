/**
 * Artifact storage backend for the curriculum source-sync engine.
 *
 * Same S3 family + env contract as the curriculum document store
 * (services/family-svc/src/lib/curriculum-storage.ts and this service's
 * read path in district-curriculum-library.ts): SYLLABUS_S3_* bucket when
 * configured, local directory fallback for dev. Keys live under the
 * engine's content-addressed `curriculum-sync/` prefix; immutability is
 * enforced here exactly like the package's own backends — an existing key
 * with different content REFUSES to overwrite.
 */
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import path from "node:path";
import {
  ArtifactImmutabilityError,
  LocalDirArtifactStorage,
  type ArtifactStorage,
} from "@aivo/curriculum-sync";

const S3_BUCKET = process.env.SYLLABUS_S3_BUCKET || "";
const LOCAL_DIR =
  process.env.SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi");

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

const KEY_RE = /^curriculum-sync\/[a-z0-9-]+\/(raw|normalized|diff)\/[a-f0-9]{64}\.json$/;

class S3ArtifactStorage implements ArtifactStorage {
  async put(key: string, body: Buffer, mediaType: string): Promise<void> {
    if (!KEY_RE.test(key)) throw new Error(`invalid artifact storage key: ${key}`);
    // Content-addressed keys make same-content rewrites harmless; a
    // DIFFERENT body under an existing key is an integrity violation.
    const existing = await this.get(key);
    if (existing !== null) {
      if (!existing.equals(body)) throw new ArtifactImmutabilityError(key);
      return;
    }
    await s3().send(
      new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: body, ContentType: mediaType }),
    );
  }

  async get(key: string): Promise<Buffer | null> {
    if (!KEY_RE.test(key)) throw new Error(`invalid artifact storage key: ${key}`);
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  }
}

/** The configured backend: S3 when the bucket is set, local dir otherwise. */
export function createCurriculumSyncStorage(): ArtifactStorage {
  if (S3_BUCKET) return new S3ArtifactStorage();
  return new LocalDirArtifactStorage(LOCAL_DIR);
}
