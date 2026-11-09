/**
 * Immutable artifact storage seam. The engine writes raw-artifact bundles,
 * normalized drafts and diff documents through this interface; the hosting
 * service supplies the backend (identity-svc wires the repo's established
 * S3 pattern — SYLLABUS_S3_* env family, no public URLs, signed access
 * only; see services/family-svc/src/lib/curriculum-storage.ts for the
 * precedent this follows).
 *
 * Immutability contract: `put` REFUSES to overwrite an existing key. Keys
 * are content-addressed (`curriculum-sync/<sourceId>/<kind>/<sha256>.json`),
 * so the same content is naturally idempotent and different content can
 * never collide into a silent rewrite.
 */
import { createHash } from "node:crypto";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export class ArtifactImmutabilityError extends Error {
  constructor(key: string) {
    super(`artifact storage key already exists and is immutable: ${key}`);
    this.name = "ArtifactImmutabilityError";
  }
}

export interface ArtifactStorage {
  /** Store bytes at key. Throws ArtifactImmutabilityError if the key exists with different content. */
  put(key: string, body: Buffer, mediaType: string): Promise<void>;
  /** Read bytes; null when absent. */
  get(key: string): Promise<Buffer | null>;
}

const KEY_RE = /^curriculum-sync\/[a-z0-9-]+\/(raw|normalized|diff)\/[a-f0-9]{64}\.json$/;

/** Content-addressed storage key for a sync artifact. */
export function artifactStorageKey(
  sourceId: string,
  kind: "raw" | "normalized" | "diff",
  sha256: string,
): string {
  const key = `curriculum-sync/${sourceId}/${kind}/${sha256}.json`;
  if (!KEY_RE.test(key)) {
    throw new Error(`invalid artifact storage key: ${key}`);
  }
  return key;
}

export function sha256OfBuffer(body: Buffer | string): string {
  return createHash("sha256").update(body).digest("hex");
}

/** In-memory backend for unit tests. Enforces the same immutability rule. */
export class InMemoryArtifactStorage implements ArtifactStorage {
  private readonly blobs = new Map<string, Buffer>();

  async put(key: string, body: Buffer): Promise<void> {
    const existing = this.blobs.get(key);
    if (existing !== undefined) {
      if (!existing.equals(body)) throw new ArtifactImmutabilityError(key);
      return; // identical content — idempotent no-op
    }
    this.blobs.set(key, Buffer.from(body));
  }

  async get(key: string): Promise<Buffer | null> {
    const b = this.blobs.get(key);
    return b === undefined ? null : Buffer.from(b);
  }

  keys(): string[] {
    return [...this.blobs.keys()];
  }
}

/**
 * Local-directory backend (dev + on-disk tests). Path-traversal-safe: keys
 * are validated against the content-addressed grammar before touching the
 * filesystem, so `..` and absolute paths are unrepresentable.
 */
export class LocalDirArtifactStorage implements ArtifactStorage {
  constructor(private readonly baseDir: string) {}

  private resolve(key: string): string {
    if (!KEY_RE.test(key)) throw new Error(`invalid artifact storage key: ${key}`);
    const dest = path.join(this.baseDir, key);
    if (!path.resolve(dest).startsWith(path.resolve(this.baseDir))) {
      throw new Error(`storage key escapes base dir: ${key}`);
    }
    return dest;
  }

  async put(key: string, body: Buffer): Promise<void> {
    const dest = this.resolve(key);
    if (existsSync(dest)) {
      const existing = readFileSync(dest);
      if (!existing.equals(body)) throw new ArtifactImmutabilityError(key);
      return;
    }
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, body);
  }

  async get(key: string): Promise<Buffer | null> {
    const dest = this.resolve(key);
    if (!existsSync(dest)) return null;
    return readFileSync(dest);
  }
}
