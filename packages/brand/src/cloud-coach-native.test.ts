import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { fileURLToPath } from "node:url";

const generator = fileURLToPath(new URL("../scripts/cloud-coach-native.mjs", import.meta.url));
const masters = new URL("../../../design/samples/2026-12-clean/cloud-coach/", import.meta.url);

test("native output is repeatable and contains exactly the approved drawings", () => {
  const generate = () => execFileSync(process.execPath, [generator], { encoding: "utf8" });
  const source = generate();
  assert.equal(source, generate());
  assert.match(source, /export function CloudCoachArt\(/);
  const drawings = [...source.matchAll(/^  "([a-z-]+)": (".*"),$/gm)];
  const names = ["adult", "break", "hint", "icon", "listening", "pointing", "presenting", "quiet", "reading", "teen", "wave", "well-done"];
  assert.deepEqual(drawings.map(([, name]) => name), names);
  for (const [, name, encoded] of drawings) {
    const master = readFileSync(new URL(name + ".svg", masters), "utf8").replaceAll("\r\n", "\n");
    assert.equal(JSON.parse(encoded), master, name);
  }
});
