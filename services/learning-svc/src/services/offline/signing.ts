/**
 * E4 offline manifest signing (offline-manifest/v1).
 *
 * Ed25519 so a DEVICE can verify manifest integrity while disconnected with
 * only the published public key: the private key never leaves the server.
 * The signature covers canonical JSON (sorted keys) of the manifest without
 * its `signature` field and is self-describing: `ed25519:<keyId>:<base64>`.
 *
 *   AIVO_OFFLINE_MANIFEST_SIGNING_KEY   PKCS#8 PEM Ed25519 private key
 *   AIVO_OFFLINE_MANIFEST_KEY_ID        key id published with the public key
 *   AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS JSON [{ keyId, publicKeyPem }] still
 *                                       accepted for verification (rotation)
 *
 * Outside production a missing key yields one ephemeral per-process dev key
 * (labelled as such). In production a missing/invalid key returns null and
 * grant issue fails closed — no unsigned manifest is ever issued.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";

export interface ManifestSigner {
  keyId: string;
  privateKey: KeyObject;
  publicKeyPem: string;
  ephemeral: boolean;
}

export interface PublishedManifestKey {
  keyId: string;
  algorithm: "Ed25519";
  publicKeyPem: string;
  /** The same key as 32 raw bytes, base64 — what device Ed25519 libraries verify with (no ASN.1 parsing). */
  publicKeyRaw: string;
  status: "current" | "previous";
  ephemeral: boolean;
}

let devSigner: ManifestSigner | null = null;
let cached: { pem: string; keyId: string; signer: ManifestSigner | null } | null = null;

export function canonicalJson(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
          .map((k) => [k, norm((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return JSON.stringify(norm(value));
}

/** The active signer, or null when production has no valid key (fail closed). */
export function manifestSigner(): ManifestSigner | null {
  const pem = process.env.AIVO_OFFLINE_MANIFEST_SIGNING_KEY ?? "";
  const keyId = process.env.AIVO_OFFLINE_MANIFEST_KEY_ID ?? "";
  if (pem) {
    if (cached && cached.pem === pem && cached.keyId === keyId) return cached.signer;
    let signer: ManifestSigner | null = null;
    try {
      const privateKey = createPrivateKey(pem.includes("\\n") ? pem.replace(/\\n/g, "\n") : pem);
      if (privateKey.asymmetricKeyType !== "ed25519" || !keyId) throw new Error("ed25519 key and key id required");
      signer = {
        keyId,
        privateKey,
        publicKeyPem: createPublicKey(privateKey).export({ type: "spki", format: "pem" }).toString(),
        ephemeral: false,
      };
    } catch {
      signer = null;
    }
    cached = { pem, keyId, signer };
    return signer;
  }
  if (process.env.NODE_ENV === "production") return null;
  if (!devSigner) {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    devSigner = {
      keyId: `dev-ephemeral-${process.pid}`,
      privateKey,
      publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
      ephemeral: true,
    };
  }
  return devSigner;
}

/** Raw 32-byte Ed25519 public key (base64) from a PEM, or null when it is not an Ed25519 key. */
export function rawEd25519PublicKey(publicKeyPem: string): string | null {
  try {
    const key = createPublicKey(publicKeyPem);
    if (key.asymmetricKeyType !== "ed25519") return null;
    const x = key.export({ format: "jwk" }).x;
    return x ? Buffer.from(x, "base64url").toString("base64") : null;
  } catch {
    return null;
  }
}

export function publishedManifestKeys(): PublishedManifestKey[] {
  const out: PublishedManifestKey[] = [];
  const current = manifestSigner();
  const currentRaw = current ? rawEd25519PublicKey(current.publicKeyPem) : null;
  if (current && currentRaw) out.push({ keyId: current.keyId, algorithm: "Ed25519", publicKeyPem: current.publicKeyPem, publicKeyRaw: currentRaw, status: "current", ephemeral: current.ephemeral });
  try {
    const previous = JSON.parse(process.env.AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS ?? "[]") as Array<{ keyId?: unknown; publicKeyPem?: unknown }>;
    for (const p of Array.isArray(previous) ? previous : []) {
      // A previous key that is not a valid Ed25519 public key can verify nothing: not published.
      const raw = typeof p.publicKeyPem === "string" ? rawEd25519PublicKey(p.publicKeyPem) : null;
      if (typeof p.keyId === "string" && typeof p.publicKeyPem === "string" && raw && p.keyId !== current?.keyId)
        out.push({ keyId: p.keyId, algorithm: "Ed25519", publicKeyPem: p.publicKeyPem, publicKeyRaw: raw, status: "previous", ephemeral: false });
    }
  } catch {
    // A malformed rotation list publishes only the current key.
  }
  return out;
}

function signingInput(manifest: Record<string, unknown>): Buffer {
  const { signature: _omit, ...rest } = manifest;
  return Buffer.from(canonicalJson(rest), "utf8");
}

export function signManifest(manifest: Record<string, unknown>, signer: ManifestSigner): string {
  return `ed25519:${signer.keyId}:${sign(null, signingInput(manifest), signer.privateKey).toString("base64")}`;
}

/** Verify a signed manifest against published keys (devices do the same offline). */
export function verifyManifestSignature(
  manifest: Record<string, unknown> & { signature?: unknown },
  keys: readonly { keyId: string; publicKeyPem: string }[] = publishedManifestKeys(),
): boolean {
  if (typeof manifest.signature !== "string") return false;
  const [alg, keyId, b64] = manifest.signature.split(":");
  if (alg !== "ed25519" || !keyId || !b64) return false;
  const key = keys.find((k) => k.keyId === keyId);
  if (!key) return false;
  try {
    return verify(null, signingInput(manifest), createPublicKey(key.publicKeyPem), Buffer.from(b64, "base64"));
  } catch {
    return false;
  }
}
