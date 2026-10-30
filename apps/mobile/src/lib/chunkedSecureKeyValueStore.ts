import type { KeyValueStore } from "@/lib/offline/storage";
import { secureKeyValueStore } from "./secureStorage";

interface Manifest {
  v: 2;
  gen: number;
  bank: 0 | 1;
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
    if (keys.length !== 5 || keys.join(",") !== "bank,bytes,gen,n,v" ||
      value.v !== 2 || (value.bank !== 0 && value.bank !== 1) ||
      !Number.isSafeInteger(value.gen) || value.gen! < 1 || value.bank !== value.gen! % 2 ||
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
  const chunkKey = (key: string, bank: 0 | 1, index: number) => `${key}.b${bank}.c${index}`;
  const removeChunkRange = async (key: string, bank: 0 | 1, start: number, end: number) => {
    for (let index = start; index < end; index += 1) {
      try { await base.removeItem(chunkKey(key, bank, index)); } catch { /* best effort */ }
    }
  };

  return {
    async getItem(key) {
      const manifest = await readManifest(key);
      if (!manifest) return null;
      if (manifest.n > maxChunks) throw new ChunkedValueCorruptError();
      const chunks: string[] = [];
      for (let index = 0; index < manifest.n; index += 1) {
        const chunk = await base.getItem(chunkKey(key, manifest.bank, index));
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
      const bank = (gen % 2) as 0 | 1;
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
        await base.setItem(chunkKey(key, bank, index), chunks[index]);
      }
      const manifest: Manifest = { v: 2, gen, bank, n: chunks.length, bytes: byteLength(value) };
      await base.setItem(key, JSON.stringify(manifest));
      await removeChunkRange(key, bank, chunks.length, maxChunks);
      await removeChunkRange(key, (1 - bank) as 0 | 1, 0, maxChunks);
    },
    async removeItem(key) {
      const errors: unknown[] = [];
      try { await base.removeItem(key); } catch (error) { errors.push(error); }
      for (const bank of [0, 1] as const) {
        for (let index = 0; index < maxChunks; index += 1) {
          try { await base.removeItem(chunkKey(key, bank, index)); } catch (error) { errors.push(error); }
        }
      }
      if (errors.length) throw new AggregateError(errors, "Could not remove every chunked secure-store key");
    },
  };
}

export const chunkedSecureKeyValueStore = createChunkedKeyValueStore(secureKeyValueStore);
