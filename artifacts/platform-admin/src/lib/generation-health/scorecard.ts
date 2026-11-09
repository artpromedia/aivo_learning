/**
 * Sealed scorecard validation — SERVER-ONLY (node:crypto). Split out of
 * ./parse so the pure parse helpers (used by client islands and the platform
 * shell via serve-mode/parse) never pull node:crypto into the browser graph.
 */
import { createHash } from "node:crypto";
import type { ScorecardState } from "./parse";

/** Recursively key-sort a JSON value (the assessment scorecard's canonical form). */
function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/**
 * Validate a sealed scorecard document: JSON carrying a `sha256` self-hash
 * over the remaining body. Two canonical forms exist in the platform and
 * both are accepted:
 *   • recursively key-sorted JSON (assessment scorecards —
 *     scripts/ci/verify-assessment-scorecard.mjs), and
 *   • file-order JSON with sha256 appended last (agent-eval scorecards —
 *     scripts/agent-eval.mjs writeScorecard).
 * A file without a verifiable seal is reported invalid, never trusted.
 */
export function validateScorecard(path: string, raw: string | null): ScorecardState {
  if (raw == null) return { state: "missing", path };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "invalid", path, reason: "not valid JSON" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { state: "invalid", path, reason: "not a JSON object" };
  }
  const doc = parsed as Record<string, unknown>;
  const seal = doc.sha256;
  if (typeof seal !== "string" || !/^[0-9a-f]{64}$/.test(seal)) {
    return { state: "invalid", path, reason: "missing sha256 seal" };
  }
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) if (k !== "sha256") body[k] = v;
  const fileOrderDigest = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const sortedDigest = createHash("sha256").update(JSON.stringify(sortKeysDeep(body))).digest("hex");
  if (fileOrderDigest !== seal && sortedDigest !== seal) {
    return { state: "invalid", path, reason: "sha256 seal does not match the document body" };
  }
  const str = (k: string): string | null => (typeof doc[k] === "string" ? (doc[k] as string) : null);
  const fields: Record<string, string> = {};
  for (const k of [
    "schema",
    "model",
    "modelPolicyVersion",
    "boundModelPolicy",
    "promptVersion",
    "evaluatorVersion",
    "imageDigest",
    "codeSha",
    "runtimeImage",
  ]) {
    const v = str(k);
    if (v) fields[k] = v;
  }
  if (typeof doc.schemaVersion === "number") fields.schemaVersion = String(doc.schemaVersion);
  return {
    state: "sealed",
    path,
    status: str("status") ?? str("result"),
    sealedAt: str("sealedAt") ?? str("generatedAt") ?? str("timestamp"),
    fields,
  };
}
