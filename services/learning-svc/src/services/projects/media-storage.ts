/**
 * Private storage for E2 project media (photos of physical work, audio,
 * drawings, PDFs). Same posture as the scratch-pad store
 * (src/lib/scratch-pad-storage.ts): S3-compatible private bucket when
 * PROJECT_MEDIA_S3_BUCKET is set, local disk for dev/test; no public URLs;
 * reads go only through authenticated, relationship-checked routes.
 *
 * Keys are OPAQUE (`projects/<tenantId>/<uuid>`) and carry no learner
 * identity, so the physical-deletion queue can outlive an erased learner
 * without holding personal data. Keys are validated against traversal on
 * every operation. Deletion reports `absent` for a missing object so a retry
 * after a partial failure completes instead of looping.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, resolve } from "node:path";

export interface MediaStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<"deleted" | "absent">;
}

const KEY_RE = /^projects\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

export function newMediaStorageKey(tenantId: string): string {
  return `projects/${tenantId}/${randomUUID()}`;
}

export function isValidMediaKey(key: string): boolean {
  return KEY_RE.test(key) && !key.includes("..");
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
  };
}

let configured: MediaStorage | null = null;

/** The deployment's media store (env-selected, memoized). */
export function defaultMediaStorage(): MediaStorage {
  if (!configured) {
    const bucket = process.env.PROJECT_MEDIA_S3_BUCKET || "";
    configured = bucket ? s3MediaStorage(bucket) : localMediaStorage(process.env.PROJECT_MEDIA_LOCAL_DIR || ".data/project-media");
  }
  return configured;
}
