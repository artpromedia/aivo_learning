import type { KeyValueStore } from "@/lib/offline/storage";
import { secureKeyValueStore } from "./secureStorage";

interface Manifest {
  v: 1;
  gen: number;
  n: number;
  bytes: number;
}

export class ChunkedValueTooLargeError extends Error {
  constructor() {
    super("Secure value exceeds the configured chunk limit");
    this.name = "ChunkedValueTooLargeError";
  }
}

export class ChunkedValueCorruptError extends Error {
  constructor() {
    super("Chunked secure value is corrupt");
    this.name = "ChunkedValueCorruptError";
  }
}

function byteLength(value: string): number {
  let bytes = 0;
  for (const point of value) {
    const code = point.codePointAt(0)!;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  }
  return bytes;
}

function parseManifest(raw: string): Manifest {
  try {
    const value = JSON.parse(raw) as Partial<Manifest>;
    const keys = Object.keys(value).sort();
    if (keys.length !== 4 || keys.join(",") !== "bytes,gen,n,v" ||
      value.v !== 1 || !Number.isSafeInteger(value.gen) || value.gen! < 1 ||
      !Number.isSafeInteger(value.n) || value.n! < 0 ||
      !Number.isSafeInteger(value.bytes) || value.bytes! < 0) throw new Error();
    return value as Manifest;
  } catch {
    throw new ChunkedValueCorruptError();
  }
}

export function createChunkedKeyValueStore(
  base: KeyValueStore,
  opts: { maxChunkBytes?: number; maxChunks?: number } = {},
): KeyValueStore {
  const maxChunkBytes = opts.maxChunkBytes ?? 1_800;
  const maxChunks = opts.maxChunks ?? 64;
  if (!Number.isSafeInteger(maxChunkBytes) || maxChunkBytes < 1 ||
    !Number.isSafeInteger(maxChunks) || maxChunks < 1) {
    throw new RangeError("Chunk limits must be positive integers");
  }

  const readManifest = async (key: string): Promise<Manifest | null> => {
    const raw = await base.getItem(key);
    if (raw === null) return null;
    const manifest = parseManifest(raw);
    if (manifest.n > maxChunks) throw new ChunkedValueCorruptError();
    return manifest;
  };
  const chunkKey = (key: string, gen: number, index: number) => `${key}.g${gen}.c${index}`;
  const removeChunks = async (key: string, gen: number, count: number) => {
    for (let index = 0; index < count; index += 1) {
      try { await base.removeItem(chunkKey(key, gen, index)); } catch { /* best effort */ }
    }
  };
  const removeChunkRange = async (key: string, gen: number, start: number, end: number) => {
    for (let index = start; index < end; index += 1) {
      try { await base.removeItem(chunkKey(key, gen, index)); } catch { /* best effort */ }
    }
  };

  return {
    async getItem(key) {
      const manifest = await readManifest(key);
      if (!manifest) return null;
      if (manifest.n > maxChunks) throw new ChunkedValueCorruptError();
      const chunks: string[] = [];
      for (let index = 0; index < manifest.n; index += 1) {
        const chunk = await base.getItem(chunkKey(key, manifest.gen, index));
        if (chunk === null || byteLength(chunk) > maxChunkBytes) throw new ChunkedValueCorruptError();
        chunks.push(chunk);
      }
      const value = chunks.join("");
      if (byteLength(value) !== manifest.bytes) throw new ChunkedValueCorruptError();
      return value;
    },
    async setItem(key, value) {
      const oldManifest = await readManifest(key);
      const gen = (oldManifest?.gen ?? 0) + 1;
      const chunks: string[] = [];
      let chunk = "";
      let chunkBytes = 0;
      for (const point of value) {
        const pointBytes = byteLength(point);
        if (pointBytes > maxChunkBytes) throw new ChunkedValueTooLargeError();
        if (chunk && chunkBytes + pointBytes > maxChunkBytes) {
          chunks.push(chunk);
          chunk = "";
          chunkBytes = 0;
        }
        chunk += point;
        chunkBytes += pointBytes;
      }
      if (chunk) chunks.push(chunk);
      if (chunks.length > maxChunks) throw new ChunkedValueTooLargeError();

      for (let index = 0; index < chunks.length; index += 1) {
        await base.setItem(chunkKey(key, gen, index), chunks[index]);
      }
      const manifest: Manifest = { v: 1, gen, n: chunks.length, bytes: byteLength(value) };
      await base.setItem(key, JSON.stringify(manifest));
      if (oldManifest) await removeChunks(key, oldManifest.gen, oldManifest.n);
      await removeChunkRange(key, gen, chunks.length, maxChunks);
    },
    async removeItem(key) {
      let manifest: Manifest | null = null;
      try {
        const raw = await base.getItem(key);
        if (raw !== null) {
          const parsed = parseManifest(raw);
          if (parsed.n <= maxChunks) manifest = parsed;
        }
      } catch {
        manifest = null;
      }
      await base.removeItem(key);
      if (manifest) await removeChunks(key, manifest.gen, manifest.n);
    },
  };
}

export const chunkedSecureKeyValueStore = createChunkedKeyValueStore(secureKeyValueStore);
