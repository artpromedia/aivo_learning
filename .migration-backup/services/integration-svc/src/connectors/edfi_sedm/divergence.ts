/**
 * Read-back divergence detection (Interoperability Plan: "Ed-Fi is never
 * the internal source of truth — a divergence between an Ed-Fi read-back
 * and the canonical record is a finding, not an auto-fix").
 *
 * This branch has no live district Ed-Fi environment to read back from
 * (IMPLEMENTATION_REPORT.md §13.3: "District Ed-Fi environment access for
 * SEDM contract tests" is an unresolved external dependency), so this
 * comparator is exercised only against a caller-supplied read-back document
 * — e.g. a future sync step that actually queries the district's Ed-Fi ODS.
 * It NEVER mutates the canonical export, and it never "fixes" anything: it
 * only produces `readback_divergence` findings for a human/operator to
 * triage.
 */
import type { EdFiMappingFinding, EdFiSedmAnyDocument, EdFiSedmSurface } from "./types.js";

/** Structural, order-independent equality over JSON-safe values. */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return a === b;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (typeof a === "object" && typeof b === "object") {
    const aKeys = Object.keys(a as Record<string, unknown>).sort();
    const bKeys = Object.keys(b as Record<string, unknown>).sort();
    if (aKeys.length !== bKeys.length || aKeys.some((k, i) => k !== bKeys[i])) return false;
    return aKeys.every((k) =>
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    );
  }
  return false;
}

/**
 * Compare this adapter's canonical-derived export document against a
 * read-back document obtained independently (e.g. a GET against the
 * district's actual Ed-Fi ODS/API). Field-by-field on `body`; a difference
 * on ANY field is one finding — never averaged/summarized away.
 */
export function compareReadBack(
  surface: EdFiSedmSurface,
  canonical: EdFiSedmAnyDocument,
  readBack: EdFiSedmAnyDocument,
  recordId: string,
): EdFiMappingFinding[] {
  const findings: EdFiMappingFinding[] = [];
  const canonicalBody = canonical.body as unknown as Record<string, unknown>;
  const readBackBody = readBack.body as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(canonicalBody), ...Object.keys(readBackBody)]);
  for (const key of keys) {
    if (!deepEqual(canonicalBody[key], readBackBody[key])) {
      findings.push({
        kind: "readback_divergence",
        surface,
        sourceId: recordId,
        field: key,
        detail:
          `Read-back divergence on "${key}": canonical export has ` +
          `${JSON.stringify(canonicalBody[key])}, Ed-Fi read-back has ` +
          `${JSON.stringify(readBackBody[key])}. The canonical record is authoritative — this is ` +
          `a finding for human triage, never an auto-fix.`,
      });
    }
  }
  return findings;
}
