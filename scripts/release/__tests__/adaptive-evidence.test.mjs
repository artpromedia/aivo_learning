/**
 * K12-7 gate runner and evidence packet: the record can only say what ran.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describeDatabase, loadGates, parseCounts } from "../adaptive-gates.mjs";
import { canonicalJson, sealOf } from "../adaptive-evidence-packet.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const PACKAGE = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

describe("the gate list runs existing commands only", () => {
  const doc = loadGates();

  test("every pnpm script a gate calls exists in the root package.json", () => {
    for (const gate of doc.gates) {
      const [bin, ...rest] = gate.command;
      if (bin !== "pnpm") continue;
      const args = rest.filter((a) => a !== "-s");
      if (args[0] === "--filter" || args[0] === "exec") continue; // workspace-scoped: checked by the workspace itself
      assert.ok(PACKAGE.scripts[args[0]], `${gate.id}: root script "${args[0]}" does not exist`);
    }
  });

  test("every file a gate names exists", () => {
    for (const gate of doc.gates) {
      const base = join(ROOT, gate.cwd ?? ".");
      for (const arg of gate.command) {
        if (!/\.(mjs|ts|json)$/.test(arg) || arg.includes("*")) continue;
        const path = arg.startsWith("packages/") || arg.startsWith("scripts/") || arg.startsWith("services/") ? join(ROOT, arg) : join(base, arg);
        assert.ok(existsSync(path), `${gate.id}: ${arg} does not exist`);
      }
    }
  });

  test("every gate says what it proves, and a database gate is marked as one", () => {
    for (const gate of doc.gates) {
      assert.ok(typeof gate.proves === "string" && gate.proves.length > 10, `${gate.id} must say what it proves`);
      if (/coverage:matrix|DATABASE_URL/.test(gate.command.join(" "))) assert.equal(gate.needsDatabase, true, `${gate.id} needs a database`);
    }
    assert.ok(doc.gates.some((g) => g.needsDatabase), "the database-backed lane is listed, so its absence is reported as not_run");
  });
});

describe("results are read from output, never assumed", () => {
  test("node:test TAP summaries are summed across files", () => {
    const text = "# tests 4\n# pass 3\n# fail 1\n# skipped 0\n# todo 0\n...\n# tests 2\n# pass 2\n# fail 0\n# skipped 1\n";
    assert.deepEqual(parseCounts(text), { runner: "node:test", passed: 5, failed: 1, skipped: 1 });
  });

  test("vitest summaries are read with their failures and skips", () => {
    assert.deepEqual(parseCounts(" Test Files  29 passed (29)\n      Tests  2 failed | 3 skipped | 1172 passed (1177)\n"), { runner: "vitest", passed: 1172, failed: 2, skipped: 3 });
    assert.deepEqual(parseCounts("      Tests  1172 passed (1172)\n"), { runner: "vitest", passed: 1172, failed: 0, skipped: 0 });
  });

  test("output without a test summary yields no counts", () => {
    assert.equal(parseCounts("k12 depth ledger fresh\n"), null);
  });

  test("a connection string is reduced to host and database: no credential enters a result", () => {
    const d = describeDatabase("postgres://user:s3cret@db.internal:5432/aivo_gate");
    assert.deepEqual(d, { host: "db.internal", port: "5432", database: "aivo_gate" });
    assert.ok(!JSON.stringify(d).includes("s3cret") && !JSON.stringify(d).includes("user"));
    assert.equal(describeDatabase(undefined), null);
  });
});

describe("the packet seal", () => {
  test("canonical JSON ignores key order and drops undefined", () => {
    assert.equal(canonicalJson({ b: 1, a: [2, { d: 1, c: undefined }] }), canonicalJson({ a: [2, { d: 1 }], b: 1 }));
  });

  test("the seal covers the whole body and excludes itself", () => {
    const packet = { schema: "x", identity: { candidate: { sha: "a".repeat(40) } }, files: [] };
    const sealed = { ...packet, seal: { algorithm: "sha256", digest: sealOf(packet) } };
    assert.equal(sealOf(sealed), sealed.seal.digest, "adding the seal does not change it");
    const tampered = { ...sealed, identity: { candidate: { sha: "b".repeat(40) } } };
    assert.notEqual(sealOf(tampered), sealed.seal.digest, "any change to the body breaks the seal");
  });
});
