import { eraseS3Object } from "@aivo/security/s3-erasure";
/**
 * Private object storage for kindergarten artifacts (R15 / R6), on the SAME
 * private store the scratch pad writes to (learning-svc
 * src/lib/scratch-pad-storage.ts): the same bucket and environment
 * (`SCRATCH_PAD_S3_*`, local-disk fallback `SCRATCH_PAD_LOCAL_DIR`) and the
 * same key scheme, so a drawing's preview and a photo are read the same way.
 *
 *   scratch-pad/<tenantId>/<learnerId>/<container>/<name>
 *
 * A kindergarten photo's container is `k-photo-<photoId>`; homework ink's
 * is `hw-ink-<inkId>` (one object per revision, `ink-r<n>.json`); a
 * drawing's preview key is written by the scratch pad itself and only READ
 * here.
 *
 *  - NO public URLs and no listing: bytes leave the service only through
 *    tutor-svc's signed, short-lived, authenticated read route.
 *  - Writes are photos (image/jpeg, image/png) and homework ink strokes
 *    (application/json), size-capped by the caller; keys are validated
 *    against traversal on every operation.
 *  - Nothing here sends bytes anywhere but the store.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, resolve } from "node:path";

type Env = Record<string, string | undefined>;

const KEY_RE = /^scratch-pad\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/;
// Photos (kindergarten), and homework ink strokes (homework-ink/1 JSON).
const WRITABLE_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "application/json"]);

const safeSegment = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_");

export function isValidKArtifactKey(key: string): boolean {
  return KEY_RE.test(key) && !key.includes("..");
}

/** The key belongs to this tenant + learner (defence in depth on every read and delete). */
export function kArtifactKeyBelongsTo(key: string, tenantId: string, learnerId: string): boolean {
  return key.startsWith(`scratch-pad/${safeSegment(tenantId)}/${safeSegment(learnerId)}/`);
}

export function kPhotoStorageKey(tenantId: string, learnerId: string, photoId: string, contentType: "image/jpeg" | "image/png"): string {
  const ext = contentType === "image/png" ? "png" : "jpg";
  return `scratch-pad/${safeSegment(tenantId)}/${safeSegment(learnerId)}/k-photo-${safeSegment(photoId)}/photo.${ext}`;
}

export interface KStoredObject {
  body: Buffer;
  contentType: string;
}

/** The store a route reads and writes through. Injected by tests. */
export interface KArtifactStore {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<KStoredObject | null>;
  /** Idempotent: an object that is already gone is not an error. */
  delete(key: string): Promise<void>;
}

interface S3Handle {
  mod: any;
  client: any;
}

/** The scratch pad's store, configured from the scratch pad's environment, read per call. */
export function scratchPadKArtifactStore(env: Env = process.env): KArtifactStore {
  let s3Promise: Promise<S3Handle> | null = null;
  const bucket = () => env.SCRATCH_PAD_S3_BUCKET || "";
  const localDir = () => resolve(env.SCRATCH_PAD_LOCAL_DIR || ".data/scratch-pad");
  const s3 = (): Promise<S3Handle> => {
    if (!s3Promise) {
      s3Promise = import("@aws-sdk/client-s3").then((mod) => {
        const accessKeyId = env.SCRATCH_PAD_S3_ACCESS_KEY_ID || "";
        const secretAccessKey = env.SCRATCH_PAD_S3_SECRET_ACCESS_KEY || "";
        return {
          mod,
          client: new mod.S3Client({
            region: env.SCRATCH_PAD_S3_REGION || "us-east-1",
            ...(env.SCRATCH_PAD_S3_ENDPOINT ? { endpoint: env.SCRATCH_PAD_S3_ENDPOINT } : {}),
            forcePathStyle: (env.SCRATCH_PAD_S3_FORCE_PATH_STYLE ?? "true") !== "false",
            ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
          }),
        };
      });
    }
    return s3Promise;
  };
  const localPath = (key: string): string => {
    const base = localDir();
    const path = normalize(join(base, key));
    if (!path.startsWith(base)) throw new Error("invalid_storage_key");
    return path;
  };
  return {
    async put(key, body, contentType) {
      if (!isValidKArtifactKey(key)) throw new Error("invalid_storage_key");
      if (!WRITABLE_CONTENT_TYPES.has(contentType)) throw new Error("unsupported_content_type");
      if (bucket()) {
        const { mod, client } = await s3();
        await client.send(
          new mod.PutObjectCommand({
            Bucket: bucket(),
            Key: key,
            Body: body,
            ContentType: contentType,
            // Never public: the bucket is private; no ACL grant is ever sent.
            CacheControl: "private, no-store",
          }),
        );
        return;
      }
      const path = localPath(key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
      await writeFile(`${path}.meta`, contentType, "utf8");
    },
    async get(key) {
      if (!isValidKArtifactKey(key)) return null;
      if (bucket()) {
        try {
          const { mod, client } = await s3();
          const result = await client.send(new mod.GetObjectCommand({ Bucket: bucket(), Key: key }));
          const chunks: Buffer[] = [];
          for await (const chunk of result.Body as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
          return { body: Buffer.concat(chunks), contentType: result.ContentType || "application/octet-stream" };
        } catch {
          return null;
        }
      }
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
    },
    async delete(key) {
      if (!bucket() && ["production", "staging"].includes(env.NODE_ENV ?? "")) throw new Error("private_object_store_unconfigured");
      if (!isValidKArtifactKey(key)) throw new Error("invalid_storage_key");
      if (bucket()) {
        const { mod, client } = await s3();
        await eraseS3Object(client, mod, bucket(), key);
        return;
      }
      const path = localPath(key);
      await rm(path, { force: true });
      await rm(`${path}.meta`, { force: true });
    },
  };
}
