import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

// RT-35: control arrows mirror in right-to-left locales, and the lint rule keeps literal arrows out of JSX.
const MOBILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);

test("RT-35: the lint rule rejects literal arrows in control JSX and exempts lesson-content notation", async () => {
  // ESLint 8 reads eslint.config.mjs only through the flat-config class.
  const { loadESLint } = require("eslint") as { loadESLint: (o: { useFlatConfig: boolean }) => Promise<typeof import("eslint").ESLint> };
  const FlatESLint = await loadESLint({ useFlatConfig: true });
  const eslint = new FlatESLint({ cwd: MOBILE });
  const code = [
    'import { Text } from "react-native";',
    'export const A = ({ label }: { label: string }) => <Text>←  {label}</Text>;',
    'export const B = ({ label }: { label: string }) => <Text>{`${label} →`}</Text>;',
    'export const C = ({ parts }: { parts: string[] }) => <Text>{parts.join(" › ")}</Text>;',
    "",
  ].join("\n");
  const [control] = await eslint.lintText(code, { filePath: path.join(MOBILE, "src/screens/Rt35Fixture.tsx") });
  const rt35 = control.messages.filter((m) => m.ruleId === "no-restricted-syntax" && m.message.startsWith("RT-35"));
  assert.equal(rt35.length, 3, JSON.stringify(control.messages, null, 2));
  const [content] = await eslint.lintText(code, { filePath: path.join(MOBILE, "src/components/teaching/domains/pixel/Rt35Fixture.tsx") });
  assert.equal(content.messages.filter((m) => m.message.startsWith("RT-35")).length, 0);
});

test("RT-35: arrowGlyph flips back and forward, arrows and chevrons, in RTL only", async () => {
  const source = (await import("node:fs")).readFileSync(path.join(MOBILE, "src/components/DirArrow.tsx"), "utf8");
  // The component imports React Native, so node:test checks the glyph table and flip rule in the source.
  assert.match(source, /arrow: \{ forward: "\u2192", back: "\u2190" \}/u);
  assert.match(source, /chevron: \{ forward: "\u203A", back: "\u2039" \}/u);
  assert.match(source, /const visual: ArrowDirection = rtl \? \(direction === "forward" \? "back" : "forward"\) : direction;/);
});
