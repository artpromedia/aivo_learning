// Self-test for scripts/check-platform-admin-no-fixtures.mjs rule 1b: every read of
// NEXT_PUBLIC_PLATFORM_FIXTURES outside server.ts must carry the NODE_ENV guard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../check-platform-admin-no-fixtures.mjs", import.meta.url));
const GATED_SERVER =
  'const FIXTURES =\n  process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && process.env.NODE_ENV !== "production";\n';

function run(clientSrc) {
  const root = mkdtempSync(join(tmpdir(), "pa-fixtures-"));
  try {
    const api = join(root, "apps", "platform-admin", "src", "lib", "platform-api");
    mkdirSync(api, { recursive: true });
    writeFileSync(join(api, "server.ts"), GATED_SERVER);
    writeFileSync(join(api, "client.ts"), clientSrc);
    const r = spawnSync(process.execPath, [SCRIPT], {
      env: { ...process.env, CHECK_PLATFORM_ADMIN_ROOT: root },
      encoding: "utf8",
    });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("fails when a browser file reads the fixture flag without the NODE_ENV guard", () => {
  const r = run('const FIXTURES_ENABLED = process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true";\n');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /client\.ts:1/);
  assert.match(r.out, /without `&& process\.env\.NODE_ENV/);
});

test("passes when the read is ANDed with NODE_ENV !== production (multi-line)", () => {
  const r = run(
    'const FIXTURES_ENABLED =\n  process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && process.env.NODE_ENV !== "production";\n',
  );
  assert.equal(r.status, 0, r.out);
});

test("ignores the flag named in comments", () => {
  const r = run("/**\n * in production, where `process.env.NEXT_PUBLIC_PLATFORM_FIXTURES` is unset.\n */\nexport {};\n");
  assert.equal(r.status, 0, r.out);
});
