// =============================================================================
// source-comments.test.mjs — the comment tokenizer the public-claims gate uses
// to judge only rendered copy in ts/tsx (scripts/release/source-comments.mjs).
// -----------------------------------------------------------------------------
// Real comments are blanked character for character (positions and newlines
// kept); every construct in which "//" or "/*" is NOT a comment — strings,
// template and regex literals, JSX attributes, JSX text, URLs — is kept, and
// anything the tokenizer cannot classify is kept too (fail-closed). The P11
// recheck's bypasses ("/api/*" before copy; `{/* hero */} <p>…</p>`) are
// pinned here and, through the real gate, in public-scope-claims.test.mjs.
//
// Run: node --test scripts/release/__tests__/source-comments.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { blankSourceComments } from "../source-comments.mjs";

const tsx = (src) => blankSourceComments(src, { jsx: true });
const ts = (src) => blankSourceComments(src, { jsx: false });
const COPY = "Aivo works with all curricula.";

describe("real comments are blanked, positions kept", () => {
  test("line, block, JSDoc, JSX and trailing comments", () => {
    const src = [`// ${COPY}`, `/* ${COPY} */`, "/**", ` * ${COPY}`, " */", "export const P = () => (", "  <div>", `    {/* ${COPY} */}`, "    <p>Adaptive practice.</p>", "  </div>", `); // ${COPY}`, ""].join("\n");
    const out = tsx(src);
    assert.equal(out.length, src.length);
    assert.deepEqual([...out.matchAll(/\n/g)].map((m) => m.index), [...src.matchAll(/\n/g)].map((m) => m.index));
    assert.doesNotMatch(out, /all curricula/);
    assert.match(out, /<p>Adaptive practice\.<\/p>/);
  });

  test("a multi-line JSX comment and a comment inside an expression", () => {
    const out = tsx(`export const P = ({ on }) => (\n  <div>\n    {/*\n      ${COPY}\n    */}\n    {on && /* ${COPY} */ <b>kept</b>}\n  </div>\n);\n`);
    assert.doesNotMatch(out, /all curricula/);
    assert.match(out, /<b>kept<\/b>/);
  });

  test("comments between JSX attributes", () => {
    const out = tsx(`export const P = () => <a /* ${COPY} */ href="/x">kept</a>;\n`);
    assert.doesNotMatch(out, /all curricula/);
    assert.match(out, /href="\/x">kept<\/a>/);
  });
});

describe("'//' and '/*' that are NOT comments are kept (the recheck's bypasses)", () => {
  // Every case ends with a REAL block comment: a "/*" mistaken for a comment
  // opener would run to that comment's "*/" and blank the copy in between.
  const TAIL = "/* a later real comment */\n";
  const kept = [
    ["a double-quoted string holding /*, then copy", `const glob = "/api/*";\nexport const P = () => <p>${COPY}</p>;\n`],
    ["a single-quoted string holding /*, then copy", `const g = 'assets/*';\nexport const P = () => <p>${COPY}</p>;\n`],
    ["a template literal holding /*", "const t = `/docs/*`;\nexport const P = () => <p>" + COPY + "</p>;\n"],
    ["a template expression holding a /* string", 'const t = `${"/*"}`;\nexport const P = () => <p>' + COPY + "</p>;\n"],
    ["a regex literal holding /*", `const re = /\\/*x/g;\nexport const P = () => <p>${COPY}</p>;\n`],
    ["copy after a JSX comment on the same line", `export const P = () => (\n  <div>\n    {/* hero */} <p>${COPY}</p>\n  </div>\n);\n`],
    ["JSX text starting with *", `export const P = () => (\n  <p>\n    * ${COPY}\n  </p>\n);\n`],
    ["JSX text holding // and /*", `export const P = () => <p>and/or // x /* y ${COPY}</p>;\n`],
    ["a URL in JSX text", `export const P = () => <p>See https://aivo.example — ${COPY}</p>;\n`],
    ["a JSX attribute string holding /* and //", `export const P = () => <a href="https://x/*" title="${COPY}">x</a>;\n`],
    ["an unterminated /* (a syntax error, never a comment)", `export const x = 1 /* no close\nexport const P = () => <p>${COPY}</p>;\n`],
  ];
  for (const [name, src] of kept) {
    test(name, () => {
      const unterminated = /unterminated/.test(name);
      const out = tsx(unterminated ? src : src + TAIL);
      assert.match(out, /all curricula/, name);
      if (!unterminated) assert.doesNotMatch(out, /a later real comment/, `${name}: the real comment is still blanked`);
    });
  }

  test("a URL where code is expected is kept as text (fail-closed), never read as a '//' comment", () => {
    // Not valid TypeScript — it is what a mis-classified JSX region looks like to the code state.
    const out = ts(`const a = 1; See https://aivo.example ${COPY}\n/* end */\n`);
    assert.match(out.split("\n")[0], /all curricula/);
  });

  test("division is not a regex; a comment after a division is still blanked", () => {
    const out = tsx(`const a = 1 / 2; const b = 3 /* ${COPY} */ / 4; // ${COPY}\nexport const P = () => <p>kept</p>;\n`);
    assert.doesNotMatch(out, /all curricula/);
    assert.match(out, /const a = 1 \/ 2; const b = 3 +\/ 4;/);
  });

  test("in a .ts source, '<' is a comparison or a generic, never JSX; its strings and comments are still told apart", () => {
    const out = ts(`const n = a < b ? "/*" : 'x'; // ${COPY}\nexport const f = <T,>(x: T): Array<T> => [x]; /* ${COPY} */\np("${COPY}");\n`);
    assert.equal(out.split("\n")[0].includes("all curricula"), false);
    assert.equal(out.split("\n")[1].includes("all curricula"), false);
    assert.match(out.split("\n")[2], /all curricula/);
  });

  test("a mis-detected JSX start (a generic arrow in TSX) can only KEEP later comments as text, never hide copy", () => {
    const out = tsx(`const id = <T,>(x: T) => x; // ${COPY}\nexport const P = () => <p>${COPY}</p>;\n`);
    assert.match(out.split("\n")[1], /all curricula/);
  });
});
