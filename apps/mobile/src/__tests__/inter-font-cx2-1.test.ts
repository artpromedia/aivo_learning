import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "..", "..");
const REPO_ROOT = path.resolve(MOBILE_ROOT, "..", "..");

function assertValidSfnt(filePath: string) {
  const stat = fs.statSync(filePath);
  assert.ok(stat.size > 50_000, `${path.basename(filePath)} should be > 50 KB, got ${stat.size}`);
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 4);
  const isTrueType = sig[0] === 0x00 && sig[1] === 0x01 && sig[2] === 0x00 && sig[3] === 0x00;
  const isOpenType = sig.toString("ascii") === "OTTO";
  assert.ok(isTrueType || isOpenType, `${path.basename(filePath)} must have a valid TTF/OTF header`);
}

test("CX2-1: bundles Inter_400Regular and Inter_700Bold TTFs and SIL OFL license", () => {
  const fontsDir = path.join(MOBILE_ROOT, "assets/fonts");
  const regular = path.join(fontsDir, "Inter_400Regular.ttf");
  const bold = path.join(fontsDir, "Inter_700Bold.ttf");
  const license = path.join(fontsDir, "Inter-OFL.txt");

  assert.ok(fs.existsSync(regular), "Inter_400Regular.ttf must exist under apps/mobile/assets/fonts");
  assert.ok(fs.existsSync(bold), "Inter_700Bold.ttf must exist under apps/mobile/assets/fonts");
  assert.ok(fs.existsSync(license), "Inter-OFL.txt must exist under apps/mobile/assets/fonts");

  assertValidSfnt(regular);
  assertValidSfnt(bold);
  assert.match(fs.readFileSync(license, "utf8"), /SIL Open Font License/);
});

test("CX2-1: app.json embeds Inter TTFs and aligns native splash and status bar to #F9F8FE", () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(MOBILE_ROOT, "app.json"), "utf8")) as {
    expo: {
      plugins: Array<unknown>;
      androidStatusBar?: { backgroundColor?: string };
    };
  };

  const fontPlugin = appJson.expo.plugins.find(
    (entry): entry is [string, { fonts: string[] }] => Array.isArray(entry) && entry[0] === "expo-font",
  );
  assert.ok(fontPlugin, "app.json must configure expo-font plugin");
  assert.ok(
    fontPlugin[1].fonts.includes("./assets/fonts/Inter_400Regular.ttf"),
    "expo-font plugin must embed ./assets/fonts/Inter_400Regular.ttf",
  );
  assert.ok(
    fontPlugin[1].fonts.includes("./assets/fonts/Inter_700Bold.ttf"),
    "expo-font plugin must embed ./assets/fonts/Inter_700Bold.ttf",
  );

  const splashPlugin = appJson.expo.plugins.find(
    (entry): entry is [string, { backgroundColor?: string }] =>
      Array.isArray(entry) && entry[0] === "expo-splash-screen",
  );
  assert.ok(splashPlugin, "app.json must configure expo-splash-screen plugin");
  assert.equal(
    splashPlugin[1].backgroundColor?.toUpperCase(),
    "#F9F8FE",
    "expo-splash-screen backgroundColor must match NATIVE_TOKENS.color.launchCanvas (#F9F8FE)",
  );
  assert.equal(
    appJson.expo.androidStatusBar?.backgroundColor?.toUpperCase(),
    "#F9F8FE",
    "androidStatusBar.backgroundColor must match NATIVE_TOKENS.color.launchCanvas (#F9F8FE)",
  );
});

test("CX2-1: App.tsx registers Inter_400Regular and Inter_700Bold before first paint (ahead of onOpened)", () => {
  const appTsx = fs.readFileSync(path.join(MOBILE_ROOT, "App.tsx"), "utf8");
  const appStart = appTsx.indexOf("export default function App()");
  assert.ok(appStart > -1, "App.tsx must export default function App()");
  const appBody = appTsx.slice(appStart);
  const onOpenedIdx = appBody.indexOf("const onOpened =");
  assert.ok(onOpenedIdx > -1, "App() must define onOpened");
  const beforeOnOpened = appBody.slice(0, onOpenedIdx);

  assert.match(
    beforeOnOpened,
    /Inter_400Regular:\s*require\(["']\.\/assets\/fonts\/Inter_400Regular\.ttf["']\)/,
    "App() must register Inter_400Regular before onOpened (before first paint)",
  );
  assert.match(
    beforeOnOpened,
    /Inter_700Bold:\s*require\(["']\.\/assets\/fonts\/Inter_700Bold\.ttf["']\)/,
    "App() must register Inter_700Bold before onOpened (before first paint)",
  );
});

test("CX2-1: verify-launch-prebuild.py checks #F9F8FE splash canvas and embedded Inter fonts", () => {
  const script = fs.readFileSync(path.join(MOBILE_ROOT, "scripts/verify-launch-prebuild.py"), "utf8");
  assert.match(script, /#F9F8FE/, "verify-launch-prebuild.py must assert #F9F8FE");
  assert.match(script, /\(249,\s*248,\s*254\)/, "verify-launch-prebuild.py must assert RGB (249, 248, 254)");
  assert.match(script, /Inter_400Regular\.ttf/, "verify-launch-prebuild.py must verify Inter_400Regular.ttf");
  assert.match(script, /Inter_700Bold\.ttf/, "verify-launch-prebuild.py must verify Inter_700Bold.ttf");
});

test("CX2-1 / MT-11: audit-design-tokens.mjs verifies every default NATIVE_TOKENS font family is registered", () => {
  const auditScript = fs.readFileSync(path.join(MOBILE_ROOT, "scripts/audit-design-tokens.mjs"), "utf8");
  assert.match(auditScript, /unregistered-font-family/, "audit-design-tokens.mjs must check registered font families");
  assert.doesNotMatch(
    auditScript,
    /Adult surfaces use FONT\.adult\* \(Nunito\)/,
    "audit-design-tokens.mjs must not carry stale Nunito/Quicksand error copy",
  );
  const tokensTs = fs.readFileSync(path.join(REPO_ROOT, "packages/design-tokens/src/generated/tokens.ts"), "utf8");
  assert.match(tokensTs, /Inter_400Regular/);
  assert.match(tokensTs, /Inter_700Bold/);
});
