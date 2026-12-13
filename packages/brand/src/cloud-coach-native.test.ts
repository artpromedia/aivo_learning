import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { fileURLToPath } from "node:url";
import { NATIVE_TOKENS } from "../../design-tokens/src/generated/tokens";

const generator = fileURLToPath(new URL("../scripts/cloud-coach-native.mjs", import.meta.url));
const masters = new URL("../../../design/samples/2026-12-clean/cloud-coach/", import.meta.url);
const generate = () => execFileSync(process.execPath, [generator], { encoding: "utf8" });

test("native output uses the mobile ART palette for every colour, including white", () => {
  const source = generate();
  assert.equal(source.match(/#[\da-f]{3,8}\b/gi)?.length ?? 0, 0);
  assert.match(source, /^import \{ ART \} from "\.\.\/theme";$/m);
  assert.match(source, /ART\.cloudCoach/);
});

test("native output is repeatable and contains exactly the approved drawings in both themes", () => {
  const source = generate();
  assert.equal(source, generate());
  assert.match(source, /export function CloudCoachArt\(/);
  const drawings = [...source.matchAll(/^  "([a-z-]+)": (".*"),$/gm)];
  const names = ["adult", "break", "hint", "icon", "listening", "pointing", "presenting", "quiet", "reading", "teen", "wave", "well-done"];
  assert.deepEqual(drawings.map(([, name]) => name), names);
  for (const [, name, encoded] of drawings) {
    const master = readFileSync(new URL(name + ".svg", masters), "utf8").replaceAll("\r\n", "\n");
    for (const art of [NATIVE_TOKENS.illustration, NATIVE_TOKENS.illustrationWarm]) {
      // Resolve only token references. Never execute generated TypeScript to inspect a drawing.
      const resolved = encoded.replace(/" \+ ART\.(\w+) \+ "/g, (_, token: string) => {
        assert.ok(Object.hasOwn(art, token), `Unknown ART.${token} in ${name}`);
        return art[token as keyof typeof art];
      });
      assert.equal(JSON.parse(resolved), master, name);
    }
  }
});
