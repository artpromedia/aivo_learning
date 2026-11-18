/**
 * Private storage for encoded explainer renditions (Profile Visibility &
 * Recap pack, Prompt 1 §8). Same posture as the project-media store: an
 * S3-compatible PRIVATE bucket when EXPLAINER_MEDIA_S3_BUCKET is set, local
 * disk otherwise; no public URLs — bytes leave only through the
 * authenticated, relationship-checked, session-scoped media route.
 *
 * Unlike the project store, reads are RANGED: video is served with HTTP
 * byte ranges, so a 206 never buffers the whole file. Keys are opaque and
 * carry no learner identity or lesson title:
 *   explainer-media/<assetUuid>/<jobUuid>/<kind>.<ext>
 */
import { mkdir, open, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, normalize, resolve } from "node:path";

export interface RangedObject {
  body: Buffer;
  /** Total object size in bytes. */
  size: number;
}

export interface ExplainerMediaStorage {
  readonly kind: "local" | "s3";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Object size, or null when absent. */
  size(key: string): Promise<number | null>;
  /** Inclusive byte range [start, end]; null when absent. */
  getRange(key: string, start: number, end: number): Promise<RangedObject | null>;
  delete(key: string): Promise<"deleted" | "absent">;
}

const EXT: Record<string, string> = {
  mp4: "mp4",
  low_data_mp4: "mp4",
  audio: "m4a",
  poster: "png",
  captions: "vtt",
  transcript: "json",
};

const KEY_RE = /^explainer-media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/(mp4|low_data_mp4|audio|poster|captions|transcript)\.(mp4|m4a|png|vtt|json)$/;

export function explainerMediaKey(assetId: string, jobId: string, kind: string): string {
  const ext = EXT[kind];
  if (!ext) throw new Error("invalid_rendition_kind");
  const key = `explainer-media/${assetId}/${jobId}/${kind}.${ext}`;
  if (!isValidExplainerMediaKey(key)) throw new Error("invalid_media_key");
  return key;
}

export function isValidExplainerMediaKey(key: string): boolean {
  return KEY_RE.test(key) && !key.includes("..");
}

export function localExplainerMediaStorage(rootDir: string): ExplainerMediaStorage {
  const root = resolve(rootDir);
  const pathOf = (key: string) => {
    if (!isValidExplainerMediaKey(key)) throw new Error("invalid_media_key");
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
    async size(key) {
      try {
        return (await stat(pathOf(key))).size;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw err;
      }
    },
    async getRange(key, start, end) {
      let fh;
      try {
        fh = await open(pathOf(key), "r");
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw err;
      }
      try {
        const size = (await fh.stat()).size;
        const last = Math.min(end, size - 1);
        const length = Math.max(0, last - start + 1);
        const body = Buffer.alloc(length);
        if (length > 0) await fh.read(body, 0, length, start);
        return { body, size };
      } finally {
        await fh.close();
      }
    },
    async delete(key) {
      const p = pathOf(key);
      try {
        await stat(p);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return "absent";
        throw err;
      }
      await rm(p, { force: true });
      return "deleted";
    },
  };
}

function s3ExplainerMediaStorage(bucket: string): ExplainerMediaStorage {
  let clientPromise: Promise<{ mod: any; client: any }> | null = null;
  const s3 = () => {
    if (!clientPromise) {
      clientPromise = import("@aws-sdk/client-s3").then((mod: any) => ({
        mod,
        client: new mod.S3Client({
          region: process.env.EXPLAINER_MEDIA_S3_REGION || "us-east-1",
          ...(process.env.EXPLAINER_MEDIA_S3_ENDPOINT ? { endpoint: process.env.EXPLAINER_MEDIA_S3_ENDPOINT } : {}),
          forcePathStyle: (process.env.EXPLAINER_MEDIA_S3_FORCE_PATH_STYLE ?? "true") !== "false",
          ...(process.env.EXPLAINER_MEDIA_S3_ACCESS_KEY_ID && process.env.EXPLAINER_MEDIA_S3_SECRET_ACCESS_KEY
            ? { credentials: { accessKeyId: process.env.EXPLAINER_MEDIA_S3_ACCESS_KEY_ID, secretAccessKey: process.env.EXPLAINER_MEDIA_S3_SECRET_ACCESS_KEY } }
            : {}),
        }),
      }));
    }
    return clientPromise;
  };
  const check = (key: string) => {
    if (!isValidExplainerMediaKey(key)) throw new Error("invalid_media_key");
  };
  const missing = (err: unknown) => ["NoSuchKey", "NotFound"].includes((err as { name?: string }).name ?? "");
  return {
    kind: "s3",
    async put(key, body, contentType) {
      check(key);
      const { mod, client } = await s3();
      await client.send(new mod.PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "private, no-store" }));
    },
    async size(key) {
      check(key);
      const { mod, client } = await s3();
      try {
        const head = await client.send(new mod.HeadObjectCommand({ Bucket: bucket, Key: key }));
        return Number(head.ContentLength ?? 0);
      } catch (err) {
        if (missing(err)) return null;
        throw err;
      }
    },
    async getRange(key, start, end) {
      check(key);
      const { mod, client } = await s3();
      try {
        const res = await client.send(new mod.GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=${start}-${end}` }));
        const chunks: Buffer[] = [];
        for await (const chunk of res.Body as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
        const total = String(res.ContentRange ?? "").split("/")[1];
        return { body: Buffer.concat(chunks), size: Number(total ?? res.ContentLength ?? 0) };
      } catch (err) {
        if (missing(err)) return null;
        throw err;
      }
    },
    async delete(key) {
      check(key);
      const { mod, client } = await s3();
      try {
        await client.send(new mod.HeadObjectCommand({ Bucket: bucket, Key: key }));
      } catch (err) {
        if (missing(err)) return "absent";
        throw err;
      }
      await client.send(new mod.DeleteObjectCommand({ Bucket: bucket, Key: key }));
      return "deleted";
    },
  };
}

let configured: ExplainerMediaStorage | null = null;

export function isExplainerMediaS3Configured(): boolean {
  return Boolean((process.env.EXPLAINER_MEDIA_S3_BUCKET ?? "").trim());
}

/** The deployment's explainer media store (env-selected, memoized; refuses local disk in production). */
export function defaultExplainerMediaStorage(): ExplainerMediaStorage {
  if (!configured) {
    const bucket = (process.env.EXPLAINER_MEDIA_S3_BUCKET ?? "").trim();
    if (!bucket && process.env.NODE_ENV === "production") {
      throw new Error(
        "learning-svc: EXPLAINER_MEDIA_S3_BUCKET is required in production (local-disk explainer media fallback is disabled).",
      );
    }
    configured = bucket
      ? s3ExplainerMediaStorage(bucket)
      : localExplainerMediaStorage(process.env.EXPLAINER_MEDIA_LOCAL_DIR || ".data/explainer-media");
  }
  return configured;
}

/** Test seam: replace the memoized store. */
export function setExplainerMediaStorageForTests(storage: ExplainerMediaStorage | null): void {
  configured = storage;
}
