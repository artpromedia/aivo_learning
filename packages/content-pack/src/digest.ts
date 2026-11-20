/**
 * Content-integrity primitives for the authoring pipeline.
 *
 * A pack's `review.contentDigest` is the SHA-256 (hex) of a canonical JSON
 * serialization of the pack EXCLUDING the `review` block itself — reviewers
 * sign the *content*, so any post-review edit invalidates the digest and the
 * publish floor (`validateAuthoredPackFloor`) rejects the pack until it is
 * re-reviewed. The same digest is recomputed server-side by admin-svc's
 * publish route, which makes the review → digest → publish chain the pack
 * integrity mechanism (this replaced the earlier "pack signing" plan).
 *
 * The SHA-256 implementation is a small, dependency-free TypeScript port of
 * FIPS 180-4 so the package stays runtime-neutral (no `node:crypto` import);
 * it is cross-checked against `node:crypto` in the package tests. Where the
 * runtime is Node, `sha256Hex` uses Node's native hash instead: the seed
 * registry hashes every pack twice at load (seal, then the floor's digest
 * check), over 100 MB of content, and the port took most of that load time.
 */
import type { Asset, ContentPack, PackReview } from "./types.js";

// ─────────────────────────────── SHA-256 ───────────────────────────────

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

interface NativeHash {
  update(data: string | Uint8Array, inputEncoding?: "utf8"): NativeHash;
  digest(encoding: "hex"): string;
}
interface NativeCrypto {
  createHash(algorithm: "sha256"): NativeHash;
}

/**
 * Node's `node:crypto`, reached through `process.getBuiltinModule` (Node
 * 22.3+) so this file still has no `node:` import for a bundler or a
 * non-Node runtime to resolve. Undefined anywhere it is not available.
 */
const nativeCrypto: NativeCrypto | undefined = (() => {
  try {
    const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
    const mod = proc?.getBuiltinModule?.("node:crypto") as Partial<NativeCrypto> | undefined;
    return typeof mod?.createHash === "function" ? (mod as NativeCrypto) : undefined;
  } catch {
    return undefined;
  }
})();

/** SHA-256 of a string (UTF-8 encoded) or raw bytes, as lowercase hex. */
export function sha256Hex(input: string | Uint8Array): string {
  // A string goes to the native hash as is: Node encodes it to UTF-8 as
  // TextEncoder does (a lone surrogate becomes U+FFFD in both; the tests check
  // that), without a second copy of a pack that can be megabytes long.
  if (nativeCrypto) return nativeCrypto.createHash("sha256").update(input, "utf8").digest("hex");
  return sha256HexPortable(input);
}

/**
 * The dependency-free port. `sha256Hex` falls back to it where Node's native
 * hash is unavailable; exported so the tests can check it on its own.
 */
export function sha256HexPortable(input: string | Uint8Array): string {
  const data = typeof input === "string" ? new TextEncoder().encode(input) : input;

  // Pad the message (FIPS 180-4 §5.1.1).
  const bitLen = data.length * 8;
  const padded = new Uint8Array((((data.length + 8) >> 6) + 1) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const dv = new DataView(padded.buffer);
  // Message length as a 64-bit big-endian integer. Packs are far below
  // 2^32 bits, but write the high word anyway for correctness.
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(padded.length - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as number[];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  let out = "";
  for (let i = 0; i < 8; i++) out += h[i].toString(16).padStart(8, "0");
  return out;
}

/** Lowercase 64-char hex — the required format for asset checksums and
 * `review.contentDigest`. */
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

// ─────────────────────────── Canonical JSON ────────────────────────────

/**
 * Deterministic JSON serialization: object keys sorted lexicographically at
 * every depth, `undefined` object entries dropped (mirroring
 * `JSON.stringify`), array order preserved. Two structurally-equal packs
 * always canonicalize to the same string regardless of key insertion order.
 */
export function canonicalJson(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value === "number" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    let out = "[";
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out += ",";
      out += canonicalJson(value[i]);
    }
    return `${out}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    // The default sort orders strings by UTF-16 code unit, as `<` does.
    const keys = Object.keys(record).sort();
    let out = "{";
    let first = true;
    for (const key of keys) {
      const entry = record[key];
      if (entry === undefined) continue;
      if (!first) out += ",";
      first = false;
      out += `${JSON.stringify(key)}:${canonicalJson(entry)}`;
    }
    return `${out}}`;
  }
  // Functions / symbols have no JSON representation.
  return "null";
}

/**
 * The canonical content digest of a pack: SHA-256 hex over the canonical
 * JSON of every pack field EXCEPT `review`. Reviewers attest to the content,
 * so the attestation itself must not feed the digest (and adding a review
 * block never changes the digest it must match).
 */
export function computeContentDigest(pack: ContentPack | Omit<ContentPack, "review">): string {
  const { review: _review, ...content } = pack as ContentPack;
  return sha256Hex(canonicalJson(content));
}

// ─────────────────────── In-repo authoring helpers ─────────────────────

/**
 * Fill `checksum` for assets whose bytes live inside the pack itself
 * (`inline_svg`, where `src` IS the asset body). Checksum rule:
 *   - inline assets: SHA-256 hex of the exact `src` string (UTF-8 bytes);
 *   - CDN blobs (image/audio/video/captions URLs): SHA-256 hex of the
 *     fetched bytes — computed by the authoring pipeline and re-verified
 *     with `verifyAssetChecksums` by callers that can fetch.
 * Existing checksums are preserved.
 */
export function withInlineAssetChecksums<T extends { assets: Asset[] }>(pack: T): T {
  return {
    ...pack,
    assets: pack.assets.map((asset) =>
      asset.kind === "inline_svg" && !asset.checksum
        ? { ...asset, checksum: sha256Hex(asset.src) }
        : asset,
    ),
  };
}

/**
 * Seal an in-repo authored pack: compute inline-asset checksums, then attach
 * a review block whose `contentDigest` is computed from the sealed content
 * and whose `packVersion` defaults to `pack.version`.
 *
 * Seed/starter packs ship in-code, so their review blocks are code-reviewed
 * content — the reviewer identity comes from the pack's publisher metadata
 * and `reviewedAt` matches the pack's `publishedAt`. CMS-authored packs get
 * their review block via the admin-svc content-cms API instead.
 */
export function sealAuthoredPack(
  pack: Omit<ContentPack, "review">,
  review: Omit<PackReview, "contentDigest" | "packVersion"> & { packVersion?: string },
): ContentPack {
  const sealed = withInlineAssetChecksums(pack) as Omit<ContentPack, "review">;
  return {
    ...sealed,
    review: {
      ...review,
      packVersion: review.packVersion ?? sealed.version,
      contentDigest: computeContentDigest(sealed),
    },
  };
}
