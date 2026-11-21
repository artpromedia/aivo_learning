import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { scan, count, excess } from "../check-brand-style-drift.mjs";

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "brand-style-drift-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), source);
  }
  return root;
}

test("new hex colors fail, including shorthand and alpha", (t) => {
  const root = fixture(t, { "apps/web/src/button.tsx": 'const colors = ["#abc", "#123456", "#12345678"];' });
  assert.equal(excess(scan(root), {}).length, 3);
});

test("counted baseline ignores line moves and casing but rejects additional occurrences", (t) => {
  const root = fixture(t, { "apps/shop/src/a.css": ".a { color: #ABC; }" });
  const baseline = count(scan(root));
  writeFileSync(join(root, "apps/shop/src/a.css"), "\n\n.a { color: #abc; }");
  assert.deepEqual(excess(scan(root), baseline), []);
  writeFileSync(join(root, "apps/shop/src/a.css"), ".a { color: #abc; background: #ABC; }");
  assert.equal(excess(scan(root), baseline).length, 1);
});

test("remote font providers and remote font CSS imports fail", (t) => {
  const root = fixture(t, {
    "apps/web/src/font.ts": 'import { Inter } from "next/font/google";',
    "apps/help-center/src/a.css": '@import url("https://fonts.googleapis.com/css2?family=Inter");',
    "apps/shop/src/font.jsx": '<link href="https://fonts.gstatic.com/a.woff2" />',
    "apps/platform-admin/src/font.js": 'const url = "https://use.typekit.net/abc.css";',
    "apps/mobile/src/font.mjs": '@import "https://example.com/fonts.css";',
  });
  const found = scan(root);
  assert.equal(new Set(found.map((f) => f.file)).size, 5);
  assert.ok(found.every((f) => f.rule === "remote-font"));
});

test("universal resets, global system font resets, and reset imports fail", (t) => {
  const root = fixture(t, {
    "apps/web/src/a.scss": '* { padding: 0; margin: 0 } body { font-family: system-ui, sans-serif; }',
    "apps/web/src/a.ts": 'import "normalize.css"; import "./reset.css";',
  });
  assert.equal(scan(root).filter((f) => f.rule === "global-reset").length, 4);
});

test("allowlisted tests ignore hex only and generated/build output is skipped", (t) => {
  const root = fixture(t, {
    "apps/web/src/a.test.ts": 'expect(color).toBe("#abc"); import "next/font/google";',
    "apps/mobile/src/__tests__/color.ts": 'const color = "#abc";',
    "apps/shop/generated/a.ts": 'const color = "#abc";',
    "apps/shop/.next-cache/a.js": 'const color = "#abc";',
    "apps/shop/dist/a.js": 'const color = "#abc";',
    "apps/shop/node_modules/a.js": 'const color = "#abc";',
    "apps/shop/build/a.js": 'const color = "#abc";',
    "apps/shop/coverage/a.js": 'const color = "#abc";',
  });
  assert.deepEqual(scan(root).map((f) => f.rule), ["remote-font"]);
});

test("empty sources, comments, local fonts, semantic tokens and scoped styles pass", (t) => {
  const root = fixture(t, {
    "apps/web/src/a.css": '/* #abc */ .card { margin: 0; padding: 0; font-family: Arial; color: var(--fg-1); } body { font-family: var(--font-body), sans-serif; }',
    "apps/web/src/a.ts": '// #abc\nimport localFont from "next/font/local";',
    "apps/mobile/src/empty.ts": "",
  });
  assert.deepEqual(scan(root), []);
});
