/**
 * generate-journey-inventory-methods.test.mjs — T5: every API handler in
 * docs/completion/route-control-contract.json lists the HTTP methods its
 * route.ts really exports, whatever export form the file uses
 * (`export async function GET`, `export const POST = ...`,
 * `export { handler as GET }`). The function form alone left seven
 * const-exported handlers with `"methods": []`.
 *
 * Run: node --test scripts/__tests__/generate-journey-inventory-methods.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONTRACT = JSON.parse(readFileSync(path.join(ROOT, "docs/completion/route-control-contract.json"), "utf8"));
const APP_DIRS = { web: "apps/web/src/app", "platform-admin": "apps/platform-admin/src/app", "help-center": "apps/help-center/src/app" };

/** Independent reading of a route file's exported HTTP method names. */
function exportedMethods(text) {
  const names = new Set();
  const M = "GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS";
  for (const m of text.matchAll(new RegExp(`^export\\s+(?:async\\s+)?function\\s+(${M})\\b`, "gm"))) names.add(m[1]);
  for (const m of text.matchAll(new RegExp(`^export\\s+(?:const|let|var)\\s+(${M})\\b`, "gm"))) names.add(m[1]);
  for (const m of text.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const s of m[1].split(",")) {
      const n = s.trim().split(/\s+as\s+/).pop();
      if (new RegExp(`^(?:${M})$`).test(n)) names.add(n);
    }
  }
  return [...names].sort();
}

function apiEntries() {
  const out = [];
  for (const [app, dir] of Object.entries(APP_DIRS)) {
    for (const a of CONTRACT.apps[app]?.apis ?? []) {
      const file = a.file ?? path.posix.join(dir, a.route.replace(/^\//, ""), "route.ts");
      out.push({ app, ...a, file });
    }
  }
  return out;
}

test("no API handler in the route-control contract has an empty method list", () => {
  const empty = apiEntries().filter((a) => a.methods.length === 0).map((a) => `${a.app} ${a.route}`);
  assert.deepEqual(empty, []);
});

test("each listed method set equals what the route file exports (const-exported handlers included)", () => {
  const entries = apiEntries();
  assert.ok(entries.length > 50, `expected the three apps' API handlers, found ${entries.length}`);
  for (const a of entries) {
    let text;
    try {
      text = readFileSync(path.join(ROOT, a.file), "utf8");
    } catch {
      // web entries carry no file; a route group directory can hide the path.
      continue;
    }
    assert.deepEqual(a.methods, exportedMethods(text), `${a.app} ${a.route} (${a.file})`);
  }
  const handoffs = entries.find((a) => a.app === "web" && a.route === "/api/handoffs");
  assert.deepEqual(handoffs?.methods, ["POST"], "export const POST = ... is read");
  const logout = entries.find((a) => a.app === "platform-admin" && a.route === "/api/auth/logout");
  assert.deepEqual(logout?.methods, ["GET", "POST"], "export const GET = handle is read");
});

test("the generator's check mode passes on the committed contract (no stale output, no empty method list)", () => {
  const res = spawnSync(process.execPath, [path.join(ROOT, "scripts/generate-journey-inventory.mjs")], { cwd: ROOT, encoding: "utf8" });
  assert.equal(res.status, 0, res.stdout + res.stderr);
});
