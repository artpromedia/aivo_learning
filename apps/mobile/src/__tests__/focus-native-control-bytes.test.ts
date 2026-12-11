/**
 * Native Focus source hygiene guard: fails if any source file under the
 * Android lesson-lock module or the iOS aivo-focus module contains a raw ASCII
 * control byte (< 0x20) other than tab (0x09), LF (0x0a), or CR (0x0d).
 *
 * Regression guard for FocusSessionStore.kt:212, which carried a raw NUL byte
 * (0x00) inside a Kotlin string literal and broke compilation.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "../..");
const NATIVE_MODULE_ROOTS = [
  path.join(MOBILE_ROOT, "modules/lesson-lock/android"),
  path.join(MOBILE_ROOT, "modules/aivo-focus/ios"),
];
const IGNORED_DIRS = new Set([".gradle", "build", ".build", "DerivedData", "Pods"]);

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      results.push(...collectSourceFiles(path.join(dir, entry.name)));
    } else if (entry.isFile()) {
      results.push(path.join(dir, entry.name));
    }
  }
  return results;
}

function findDisallowedControlBytes(buf: Buffer): Array<{ line: number; col: number; hex: string }> {
  const findings: Array<{ line: number; col: number; hex: string }> = [];
  let line = 1;
  let col = 1;
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b === 0x0a) {
      line += 1;
      col = 1;
      continue;
    }
    if (b < 0x20 && b !== 0x09 && b !== 0x0d) {
      findings.push({
        line,
        col,
        hex: `0x${b.toString(16).padStart(2, "0")}`,
      });
    }
    col += 1;
  }
  return findings;
}

describe("native Focus module source control-byte scan", () => {
  it("contains no raw control bytes below 0x20 (except tab, LF, CR) in Android lesson-lock and iOS aivo-focus sources", () => {
    const files = NATIVE_MODULE_ROOTS.flatMap(collectSourceFiles);
    assert.ok(files.length > 0, "expected at least one native Focus source file to scan");

    const violations: string[] = [];
    for (const file of files) {
      const hits = findDisallowedControlBytes(fs.readFileSync(file));
      if (hits.length > 0) {
        const rel = path.relative(MOBILE_ROOT, file);
        const summary = hits.slice(0, 5).map((h) => `${h.line}:${h.col} (${h.hex})`).join(", ");
        violations.push(`${rel}: ${summary}`);
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Found disallowed control bytes in native Focus source:\n${violations.join("\n")}`,
    );
  });

  it("detector flags raw NUL and other disallowed control bytes while allowing tab/LF/CR", () => {
    assert.deepEqual(findDisallowedControlBytes(Buffer.from("val s = \"\\u0000\"\r\n\tok\n")), []);
    assert.deepEqual(findDisallowedControlBytes(Buffer.from([0x61, 0x00, 0x62])), [
      { line: 1, col: 2, hex: "0x00" },
    ]);
    assert.deepEqual(findDisallowedControlBytes(Buffer.from("line1\n\x07bell")), [
      { line: 2, col: 1, hex: "0x07" },
    ]);
  });
});
