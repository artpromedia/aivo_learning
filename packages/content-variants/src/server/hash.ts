/**
 * Canonical source hashing.
 *
 *   sourceHash(text) = "sha256:" + hex(SHA-256(UTF-8(canonicalSourceText(text))))
 *
 * canonicalSourceText:
 *   1. Unicode NFC (not NFKC, which would fold "x²" into "x2");
 *   2. CRLF and CR become LF;
 *   3. each run of spaces and tabs becomes one space, and spaces at the end
 *      of a line are removed;
 *   4. leading and trailing whitespace of the whole text is trimmed.
 *
 * A whitespace-only edit to the English keeps its translations current; any
 * other edit makes them stale.
 */
import { createHash } from "node:crypto";

export const SOURCE_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;

export function canonicalSourceText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").replace(/ +$/, ""))
    .join("\n")
    .trim();
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** The hash a variant records for the one English field it localizes. */
export function sourceHash(text: string): string {
  return `sha256:${sha256Hex(canonicalSourceText(text))}`;
}

/**
 * Hash of a whole unit: SHA-256 over the sorted lines `<path>\t<fieldHash>\n`
 * of the given fields. Source markers pin unit-level confirmations to it.
 */
export function unitSourceHash(fields: ReadonlyArray<{ path: string; sourceHash: string }>): string {
  const lines = fields
    .map((field) => `${field.path}\t${field.sourceHash}\n`)
    .sort();
  return `sha256:${sha256Hex(lines.join(""))}`;
}
