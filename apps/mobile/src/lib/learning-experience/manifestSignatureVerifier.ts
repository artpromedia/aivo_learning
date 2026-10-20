import { ed25519 } from "@noble/curves/ed25519";
import type { OfflineManifest } from "@mobile/lib/learning-experience/types";
import type { ManifestSignatureVerifier, OfflineManifestKeySet } from "./offlinePackages";

function decodeBase64(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error("Invalid base64");
  const unpadded = value.replace(/=+$/, "");
  const padding = value.length - unpadded.length;
  const remainder = unpadded.length % 4;
  const expectedPadding = remainder === 2 ? 2 : remainder === 3 ? 1 : 0;
  if (remainder === 1 || (padding > 0 && padding !== expectedPadding)) throw new Error("Invalid base64");

  const bytes = new Uint8Array(Math.floor(unpadded.length * 6 / 8));
  let buffer = 0;
  let bits = 0;
  let offset = 0;
  for (const character of unpadded) {
    const value = alphabet.indexOf(character);
    if (value < 0) throw new Error("Invalid base64");
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset++] = (buffer >> bits) & 0xff;
    }
  }
  return bytes;
}

function utf8Bytes(value: string): Uint8Array {
  const encoded = encodeURIComponent(value);
  const bytes: number[] = [];
  for (let index = 0; index < encoded.length; index += 1) {
    if (encoded[index] === "%") {
      bytes.push(Number.parseInt(encoded.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(encoded.charCodeAt(index));
    }
  }
  return Uint8Array.from(bytes);
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .filter((key) => record[key] !== undefined)
        .map((key) => [key, canonicalize(record[key])]),
    );
  }
  return value;
}

export function createManifestSignatureVerifier(isProduction: () => boolean): ManifestSignatureVerifier {
  return {
    async verify(manifest: OfflineManifest, keys: OfflineManifestKeySet): Promise<boolean> {
      if (keys.algorithm !== "Ed25519") return false;
      const [algorithm, keyId, encodedSignature, extra] = manifest.signature.split(":");
      if (algorithm !== "ed25519" || !keyId || !encodedSignature || extra !== undefined) return false;
      const key = keys.keys.find((candidate) => candidate.keyId === keyId);
      if (!key || key.algorithm !== "Ed25519" || (isProduction() && key.ephemeral)) return false;

      try {
        const publicKey = decodeBase64(key.publicKeyRaw);
        const signature = decodeBase64(encodedSignature);
        if (publicKey.length !== 32 || signature.length !== 64) return false;
        const { signature: _signature, ...unsignedManifest } = manifest;
        const message = utf8Bytes(JSON.stringify(canonicalize(unsignedManifest)));
        return ed25519.verify(signature, message, publicKey);
      } catch {
        return false;
      }
    },
  };
}

export const productionManifestSignatureVerifier = createManifestSignatureVerifier(() => !__DEV__);
