import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseForbiddenTokens, scanMetadataFiles } from "../check-release-scope.mjs";

const tokens = parseForbiddenTokens(readFileSync(new URL("../../../packages/mobile-store-contract/src/index.ts", import.meta.url), "utf8"));
const scan = (text) => scanMetadataFiles([{ rel: "LISTING.md", text }], tokens);

test("metadata contract flags devices branding, escaped entities and case variants", () => {
  for (const text of ["Focus & devices", "Focus &amp; devices", "fOcUs & DeViCeS", "FOCUS &AMP; DEVICES"]) {
    const findings = scan(text);
    assert.equal(findings.length, 1, text);
    assert.equal(findings[0].rule, "focus-in-store-metadata");
    assert.equal(findings[0].evidence, text);
  }
});

test("exemption is line-local and clean copy does not false-positive", () => {
  assert.deepEqual(scan("Focus & devices excluded (release-scope:post-v1)\nFocus &amp; devices excluded (release-scope:post-v1)"), []);
  assert.equal(scan("Focus & devices (release-scope:post-v1)\nFocus & devices").length, 1);
  for (const text of ["AIVO Pro and AIVO Premium", "distraction-free", "a:focus { color: blue; }"]) assert.deepEqual(scan(text), []);
});
