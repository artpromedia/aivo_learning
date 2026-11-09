/**
 * Canonical JSON + content hashing for immutable IEP versions.
 *
 * `contentHash` on `sped_iep_versions` is the SHA-256 of THIS canonical
 * form — the exact bytes signatures bind to (contracts `IepVersion.reason`
 * doc comment, `IepSignature.versionHash`). Key order in the source object
 * must never affect the hash, so every object's keys are sorted recursively
 * before stringifying; arrays keep their given order (order is meaningful
 * there — objective sequence, trajectory checkpoints, etc.).
 */
import { createHash } from "node:crypto";

/** Deterministic stringify: object keys sorted recursively, arrays untouched. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/** SHA-256 hex digest of the canonical (stable-stringified) form of `content`. */
export function contentHashOf(content: unknown): string {
  return createHash("sha256").update(stableStringify(content), "utf8").digest("hex");
}
