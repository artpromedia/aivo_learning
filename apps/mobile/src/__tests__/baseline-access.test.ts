import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// F06 regression locks (static source contract; RN harness is dep-gated).
const src = readFileSync(join(import.meta.dirname, "../screens/Baseline.tsx"), "utf8");
const en = JSON.parse(readFileSync(join(import.meta.dirname, "../../../web/messages/en.json"), "utf8")).mobile.pages.baseline;

test("read-aloud is wired to the item prompt: auto for 'always', on request otherwise, never for 'off'", () => {
  assert.match(src, /if \(readAloud === "always" && !showBreak && !isDecodingConstruct\(item\) && item\?\.prompt\) speak\(item\.prompt\)/);
  assert.match(src, /const canReadAloud = readAloud !== "off" && !readAloudBlocked/);
  assert.match(src, /testID="baseline-read-aloud"/);
});

test("decoding items never become listening items and say why", () => {
  assert.match(src, /new Set\(\["letter_sounds"\]\)/);
  assert.match(src, /readAloud !== "off" && readAloudBlocked \?/);
  assert.ok(en.readAloudConstruct);
});

test("speech response mode states the unavailable capture honestly with a valid alternative", () => {
  assert.match(src, /responseMode === "speech" \?/);
  assert.match(en.speechCaptureUnavailable, /Tap your choice|helper/);
});
