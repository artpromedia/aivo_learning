/**
 * Private storage for E2 project media (photos of physical work, audio,
 * drawings, PDFs). Same posture as the scratch-pad store
 * (src/lib/scratch-pad-storage.ts): S3-compatible private bucket when
 * PROJECT_MEDIA_S3_BUCKET is set, local disk for dev/test ONLY (production
 * refuses local-disk fallback and fails closed if PROJECT_MEDIA_S3_BUCKET is
 * missing); no public URLs; reads go only through authenticated,
 * relationship-checked routes.
 *
 * Keys are OPAQUE (`projects/<tenantId>/<uuid>` for promoted objects and
 * `quarantine/projects/<tenantId>/<uuid>` prior to a clean malware verdict)
 * and carry no learner identity, so the physical-deletion queue can outlive
 * an erased learner without holding personal data. Keys are validated against
 * traversal on every operation. Deletion reports `absent` for a missing object
 * so a retry after a partial failure completes instead of looping.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, resolve } from "node:path";

export interface MediaStorage {
  readonly kind?: "local" | "s3";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<"deleted" | "absent">;
  promote?(fromKey: string, toKey: string, contentType: string): Promise<void>;
}

const PRIMARY_KEY_RE = /^projects\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
const QUARANTINE_KEY_RE = /^quarantine\/projects\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

export function newMediaStorageKey(tenantId: string): string {
  return `projects/${tenantId}/${randomUUID()}`;
}

export function quarantineMediaStorageKey(primaryKey: string): string {
  if (!PRIMARY_KEY_RE.test(primaryKey) || primaryKey.includes("..")) {
    throw new Error("invalid_media_key");
  }
  return `quarantine/${primaryKey}`;
}

export function isQuarantineMediaKey(key: string): boolean {
  return QUARANTINE_KEY_RE.test(key) && !key.includes("..");
}

export function isValidMediaKey(key: string): boolean {
  return (PRIMARY_KEY_RE.test(key) || QUARANTINE_KEY_RE.test(key)) && !key.includes("..");
}

export async function promoteMediaObject(
  storage: MediaStorage,
  fromKey: string,
  toKey: string,
  contentType: string,
): Promise<void> {
  if (!isQuarantineMediaKey(fromKey) || !PRIMARY_KEY_RE.test(toKey)) {
    throw new Error("invalid_media_key");
  }
  if (typeof storage.promote === "function") {
    await storage.promote(fromKey, toKey, contentType);
    return;
  }
  const body = await storage.get(fromKey);
  if (!body) throw new Error("quarantine_media_missing");
  await storage.put(toKey, body, contentType);
  await storage.delete(fromKey);
}

export function localMediaStorage(rootDir: string): MediaStorage {
  const root = resolve(rootDir);
  const pathOf = (key: string) => {
    if (!isValidMediaKey(key)) throw new Error("invalid_media_key");
    const p = normalize(join(root, key));
    if (!p.startsWith(root)) throw new Error("invalid_media_key");
    return p;
  };
  return {
    kind: "local",
    async put(key, body) {
      const p = pathOf(key);
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, body);
    },
    async get(key) {
      try {
        return await readFile(pathOf(key));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw err;
      }
    },
    async delete(key) {
      const p = pathOf(key);
      try {
        await readFile(p);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return "absent";
        throw err;
      }
      await rm(p, { force: true });
      return "deleted";
    },
    async promote(fromKey, toKey) {
      const src = pathOf(fromKey);
      const dst = pathOf(toKey);
      const body = await readFile(src);
      await mkdir(dirname(dst), { recursive: true });
      await writeFile(dst, body);
      await rm(src, { force: true });
    },
  };
}

function s3MediaStorage(bucket: string): MediaStorage {
  let clientPromise: Promise<{ mod: any; client: any }> | null = null;
  const s3 = () => {
    if (!clientPromise) {
      clientPromise = import("@aws-sdk/client-s3").then((mod: any) => ({
        mod,
        client: new mod.S3Client({
          region: process.env.PROJECT_MEDIA_S3_REGION || "us-east-1",
          ...(process.env.PROJECT_MEDIA_S3_ENDPOINT ? { endpoint: process.env.PROJECT_MEDIA_S3_ENDPOINT } : {}),
          forcePathStyle: (process.env.PROJECT_MEDIA_S3_FORCE_PATH_STYLE ?? "true") !== "false",
          ...(process.env.PROJECT_MEDIA_S3_ACCESS_KEY_ID && process.env.PROJECT_MEDIA_S3_SECRET_ACCESS_KEY
            ? { credentials: { accessKeyId: process.env.PROJECT_MEDIA_S3_ACCESS_KEY_ID, secretAccessKey: process.env.PROJECT_MEDIA_S3_SECRET_ACCESS_KEY } }
            : {}),
        }),
      }));
    }
    return clientPromise;
  };
  const check = (key: string) => {
    if (!isValidMediaKey(key)) throw new Error("invalid_media_key");
  };
  return {
    kind: "s3",
    async put(key, body, contentType) {
      check(key);
      const { mod, client } = await s3();
      await client.send(new mod.PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "private, no-store" }));
    },
    async get(key) {
      check(key);
      const { mod, client } = await s3();
      try {
        const res = await client.send(new mod.GetObjectCommand({ Bucket: bucket, Key: key }));
        const chunks: Buffer[] = [];
        for await (const chunk of res.Body as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
        return Buffer.concat(chunks);
      } catch (err) {
        if ((err as { name?: string }).name === "NoSuchKey") return null;
        throw err;
      }
    },
    async delete(key) {
      check(key);
      const { mod, client } = await s3();
      try {
        await client.send(new mod.HeadObjectCommand({ Bucket: bucket, Key: key }));
      } catch (err) {
        const name = (err as { name?: string }).name;
        if (name === "NotFound" || name === "NoSuchKey") return "absent";
        throw err;
      }
      await client.send(new mod.DeleteObjectCommand({ Bucket: bucket, Key: key }));
      return "deleted";
    },
    async promote(fromKey, toKey, contentType) {
      check(fromKey);
      check(toKey);
      const { mod, client } = await s3();
      await client.send(
        new mod.CopyObjectCommand({
          Bucket: bucket,
          CopySource: `${bucket}/${fromKey}`,
          Key: toKey,
          ContentType: contentType,
          CacheControl: "private, no-store",
          MetadataDirective: "REPLACE",
        }),
      );
      await client.send(new mod.DeleteObjectCommand({ Bucket: bucket, Key: fromKey }));
    },
  };
}

let configured: MediaStorage | null = null;

export function isProjectMediaS3Configured(): boolean {
  return Boolean((process.env.PROJECT_MEDIA_S3_BUCKET ?? "").trim());
}

/** The deployment's media store (env-selected, memoized; refuses local disk in production). */
export function defaultMediaStorage(): MediaStorage {
  if (!configured) {
    const bucket = (process.env.PROJECT_MEDIA_S3_BUCKET ?? "").trim();
    if (!bucket && process.env.NODE_ENV === "production") {
      throw new Error(
        "learning-svc: PROJECT_MEDIA_S3_BUCKET is required in production (local-disk project media fallback is disabled).",
      );
    }
    configured = bucket ? s3MediaStorage(bucket) : localMediaStorage(process.env.PROJECT_MEDIA_LOCAL_DIR || ".data/project-media");
  }
  return configured;
}

/** Test seam: replace or reset the memoized store. */
export function setMediaStorageForTests(storage: MediaStorage | null): void {
  configured = storage;
}
