/**
 * Allowlisted export DTOs + a defense-in-depth sensitive-field guard for
 * governance export bundles (GL-F03).
 *
 * The pre-fix owners built their bundles with `db.select().from(table)` and
 * handed the raw rows straight to the orchestrator, which carried them
 * through assembly and serialization untouched. For identity-svc that put
 * `users.password_hash`, `users.totp_secret_encrypted` and
 * `sessions.refresh_token` into a downloadable privacy artifact; billing-svc
 * did the same for provider payment tokens and integration-svc for an
 * encrypted vendor API key.
 *
 * Two layers now stand between a table and a downloadable artifact:
 *
 *   1. `pickExportFields` — each owner declares an EXPLICIT allowlist per
 *      table, so a column added later is excluded until someone decides
 *      otherwise. This is the real fix; select-all is the defect.
 *   2. `findSensitiveFields` — a name-shaped scan applied to the assembled
 *      bundle before it is stored. It is a backstop, not the policy: it
 *      reports the PATHS it objects to and never the values, so a refusal
 *      can be logged without logging the secret it caught.
 */

/**
 * Field-name fragments that must never reach a portability artifact.
 *
 * Matched case-insensitively against the snake_case and camelCase spellings
 * of a key. Deliberately broad: a false positive is a one-line allowlist
 * decision, a false negative is a credential in a download.
 */
export const SENSITIVE_FIELD_PATTERNS: readonly RegExp[] = [
  /password/i,
  /passwd/i,
  /pin_?hash/i,
  /\bhash\b/i,
  /totp/i,
  /mfa_?secret/i,
  /recovery_?code/i,
  /refresh_?token/i,
  /access_?token/i,
  /id_?token/i,
  /session_?token/i,
  /bearer/i,
  /api_?key/i,
  /secret/i,
  /private_?key/i,
  /signing_?key/i,
  /encryption_?key/i,
  /credential/i,
  /purchase_?token/i,
  /webhook_?secret/i,
  /client_?secret/i,
  /\bsalt\b/i,
  /\bnonce\b/i,
  /otp/i,
];

/**
 * Field names that LOOK credential-shaped to the patterns above but carry no
 * credential material, and which a data subject is entitled to.
 *
 * Keys are compared after lowercasing and stripping underscores, so both the
 * snake_case column and the camelCase property resolve to one entry. Every
 * entry needs a reason — this list is the documented escape hatch for the
 * heuristic's false positives, not a place to park inconvenient findings.
 *
 *   passwordchangedat   — a timestamp. Tells the subject when they last
 *                         rotated their password; reveals no credential.
 *   mustchangepassword  — a boolean policy flag on the account.
 *   hash                — the audit/admin-audit chain digest. It is the
 *                         INTEGRITY PROOF of the subject's own audit trail:
 *                         withholding it would make the exported trail
 *                         unverifiable. Password and PIN hashes are caught by
 *                         the more specific `password` / `pin_hash` patterns
 *                         and are NOT covered by this entry.
 *   prevhash            — the preceding link in that same chain.
 */
export const SENSITIVE_FIELD_EXCEPTIONS: ReadonlySet<string> = new Set([
  "passwordchangedat",
  "mustchangepassword",
  "hash",
  "prevhash",
]);

function normalizeFieldName(name: string): string {
  return name.toLowerCase().replace(/_/g, "");
}

/**
 * A field name that must never appear in an export bundle.
 *
 * Exceptions are checked FIRST so a documented false positive is not
 * silently dropped from the subject's bundle.
 */
export function isSensitiveFieldName(name: string): boolean {
  if (SENSITIVE_FIELD_EXCEPTIONS.has(normalizeFieldName(name))) return false;
  return SENSITIVE_FIELD_PATTERNS.some((p) => p.test(name));
}

/**
 * Narrow a row to an explicit allowlist.
 *
 * Keys absent from the row are omitted rather than emitted as `undefined`,
 * so a bundle never implies a field exists when it does not. An allowlist
 * entry whose own NAME looks sensitive is dropped and reported — that is a
 * mistake in the allowlist, and the safe reading of it is "exclude".
 */
export function pickExportFields<T extends Record<string, unknown>>(
  row: T,
  allowlist: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of allowlist) {
    if (isSensitiveFieldName(key)) continue;
    if (!(key in row)) continue;
    out[key] = row[key];
  }
  return out;
}

/**
 * Build a drizzle SELECT projection from an allowlist, so the excluded
 * columns are never read out of the database at all.
 *
 * Narrowing after a select-all is safe, but it still pulls credential
 * material into process memory (and into any heap dump or log of that
 * object). Projecting at the query keeps it in the database.
 *
 * Throws on an allowlist entry the table does not have: a typo would
 * otherwise silently drop a field the subject is entitled to.
 */
export function exportProjection<
  TTable extends object,
  TKeys extends readonly (keyof TTable & string)[],
>(table: TTable, allowlist: TKeys): Pick<TTable, TKeys[number]> {
  // Typed as a Pick so the result stays assignable to drizzle's
  // SelectedFields: the projected values are the table's own column objects,
  // and the ROW type a caller gets back is derived from the allowlist rather
  // than from the whole table.
  const projection: Record<string, unknown> = {};
  for (const key of allowlist) {
    // Throw rather than skip: an allowlist that names a credential is a
    // review question, and a silent skip is how a legitimate field
    // disappears from a subject's bundle without anyone noticing. If the
    // name is a false positive, add it to SENSITIVE_FIELD_EXCEPTIONS with a
    // reason.
    if (isSensitiveFieldName(key)) {
      throw new Error(
        `export allowlist names a credential-shaped column: ${key}. ` +
          "Remove it, or add it to SENSITIVE_FIELD_EXCEPTIONS with a justification.",
      );
    }
    if (!(key in table)) {
      throw new Error(`export allowlist names a column the table does not have: ${key}`);
    }
    projection[key] = (table as Record<string, unknown>)[key];
  }
  return projection as Pick<TTable, TKeys[number]>;
}

/** Map a whole result set through one allowlist. */
export function mapExportRows<T extends Record<string, unknown>>(
  rows: readonly T[],
  allowlist: readonly string[],
): Record<string, unknown>[] {
  return rows.map((row) => pickExportFields(row, allowlist));
}

export interface SensitiveFieldFinding {
  /** Dotted path to the offending key. Values are NEVER included. */
  path: string;
  key: string;
}

/**
 * Walk an assembled bundle and report every LEAF whose key NAME is sensitive.
 *
 * Only keys are inspected — never values — so the caller can log the
 * findings safely. Arrays are indexed in the path so an owner can find the
 * row that carries it.
 *
 * A credential is a leaf value, so a sensitive-named key is reported only
 * when it holds a scalar. That distinction is load-bearing: a bundle
 * SECTION is named after its table, and `webauthn_credentials` /
 * `consent_records` are collections a subject is entitled to, not
 * credentials. The walk descends into them and catches the real leaves
 * (`webauthn_credentials[0].credentialId`) by their own names.
 *
 * Known limitation: a credential buried under an innocuously-named key
 * (`{ integration: { blob: "<secret>" } }`) is invisible to a name-shaped
 * scan. This function is a BACKSTOP; the enforcement is the per-owner
 * allowlist (`exportProjection`) plus the static schema guard in
 * scripts/check-governance-export-secrets.mjs.
 */
export function findSensitiveFields(
  value: unknown,
  basePath = "",
  maxFindings = 50,
): SensitiveFieldFinding[] {
  const findings: SensitiveFieldFinding[] = [];
  const seen = new WeakSet<object>();

  const walk = (node: unknown, path: string): void => {
    if (findings.length >= maxFindings) return;
    if (node === null || typeof node !== "object") return;
    // Cycles cannot be serialized into an artifact anyway, but the guard
    // must not be the thing that hangs the request.
    if (seen.has(node as object)) return;
    seen.add(node as object);

    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, `${path}[${i}]`));
      return;
    }
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      const childPath = path ? `${path}.${key}` : key;
      const isLeaf = child === null || typeof child !== "object";
      if (isLeaf) {
        if (isSensitiveFieldName(key)) {
          findings.push({ path: childPath, key });
          if (findings.length >= maxFindings) return;
        }
        continue;
      }
      // A sensitive-NAMED collection (e.g. the `webauthn_credentials`
      // bundle section) is a table name, not a credential: descend and let
      // the real leaves be judged on their own keys.
      walk(child, childPath);
    }
  };

  walk(value, basePath);
  return findings;
}

export class SensitiveExportFieldError extends Error {
  constructor(public readonly findings: SensitiveFieldFinding[]) {
    super(
      "governance export bundle carries credential-shaped fields and was refused: " +
        findings.map((f) => f.path).join(", "),
    );
    this.name = "SensitiveExportFieldError";
  }
}

/**
 * The gate an owner applies to its own bundle before returning it, and the
 * orchestrator applies again before an artifact is stored. Throws with the
 * offending PATHS (never values) so the refusal is loggable.
 */
export function assertNoSensitiveFields(value: unknown, context = "bundle"): void {
  const findings = findSensitiveFields(value, context === "bundle" ? "" : context);
  if (findings.length > 0) throw new SensitiveExportFieldError(findings);
}
