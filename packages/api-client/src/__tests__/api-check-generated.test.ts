/**
 * api:check's drift gate (scripts/check-generated.mjs): a generated output
 * that differs from the committed file fails, and so does one that was
 * generated but never committed. The old gate (`git diff --exit-code`) only
 * saw tracked files, so an uncommitted openapi/<svc>.json passed.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, "..", "..", "scripts", "check-generated.mjs");
const PATHS = ["openapi", "src/tutor-svc.ts"];

let repo: string;
function sh(cmd: string, args: string[]) {
  return spawnSync(cmd, args, { cwd: repo, encoding: "utf8" });
}
function gate() {
  return sh("node", [SCRIPT, ...PATHS]);
}

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), "api-check-"));
  sh("git", ["init", "-q"]);
  sh("git", ["config", "user.email", "ci@example.invalid"]);
  sh("git", ["config", "user.name", "ci"]);
  mkdirSync(path.join(repo, "openapi"));
  mkdirSync(path.join(repo, "src"));
  writeFileSync(path.join(repo, "openapi", "tutor-svc.json"), "{}\n");
  writeFileSync(path.join(repo, "src", "tutor-svc.ts"), "export {};\n");
  writeFileSync(path.join(repo, ".gitignore"), "openapi/*.tmp\n");
  sh("git", ["add", "-A"]);
  sh("git", ["commit", "-q", "-m", "init"]);
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe("api:check generated-output gate", () => {
  it("passes when the generated outputs match the committed files", () => {
    const r = gate();
    expect(r.status, r.stderr).toBe(0);
  });

  it("fails when a tracked generated file differs", () => {
    writeFileSync(path.join(repo, "src", "tutor-svc.ts"), "export const x = 1;\n");
    const r = gate();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("differs from the committed file: src/tutor-svc.ts");
  });

  it("fails when a generated file was never committed", () => {
    writeFileSync(path.join(repo, "openapi", "comms-svc.json"), "{}\n");
    // The old gate's form passes this case: the file is untracked.
    expect(sh("git", ["diff", "--exit-code", "--", ...PATHS]).status).toBe(0);
    const r = gate();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("generated but never committed: openapi/comms-svc.json");
  });

  it("ignores an untracked file the repository ignores, and files outside the paths", () => {
    writeFileSync(path.join(repo, "openapi", "scratch.tmp"), "x\n");
    writeFileSync(path.join(repo, "notes.txt"), "x\n");
    const r = gate();
    expect(r.status, r.stderr).toBe(0);
  });

  it("is what the package's api:check script runs, over every generated client", () => {
    const pkg = JSON.parse(readFileSync(path.resolve(HERE, "..", "..", "package.json"), "utf8"));
    const check: string = pkg.scripts["api:check"];
    expect(check).toMatch(/node scripts\/check-generated\.mjs openapi /);
    const generated = [...String(pkg.scripts["api:generate"]).matchAll(/-o (src\/[\w-]+\.ts)/g)].map((m) => m[1]);
    expect(generated.length).toBeGreaterThan(0);
    for (const out of generated) expect(check.split(/\s+/)).toContain(out);
  });
});
