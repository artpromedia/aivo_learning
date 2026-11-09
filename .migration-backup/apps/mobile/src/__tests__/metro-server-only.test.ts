/**
 * BK-F1: Metro refuses the server-only modules of @aivo/skill-graphs,
 * @aivo/content-pack and @aivo/lesson-shell, so seed graphs, seeded packs,
 * seed scenes and the lesson template registry can never re-enter the
 * mobile bundle through a package root.
 *
 * Runs the REAL metro.config.js resolver (same harness as
 * metro-singleton-resolution.test.ts) on the specifiers babel's
 * module-resolver produces from the source aliases in babel.config.js.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(import.meta.dirname, "..", "..");
const workspaceRoot = path.resolve(projectRoot, "..", "..");

const config = require(path.join(projectRoot, "metro.config.js"));
const { isServerOnlyModule } = require(path.join(projectRoot, "metro.server-only.js"));
const { resolve: metroResolve } = require("metro-resolver");

function contextFor(originModulePath: string) {
  return {
    allowHaste: false,
    assetExts: new Set<string>(config.resolver.assetExts ?? []),
    customResolverOptions: {},
    dev: false,
    disableHierarchicalLookup: config.resolver.disableHierarchicalLookup ?? false,
    doesFileExist: (p: string) => {
      try { return fs.statSync(p).isFile(); } catch { return false; }
    },
    extraNodeModules: config.resolver.extraNodeModules ?? null,
    fileSystemLookup: (p: string) => {
      try {
        const real = fs.realpathSync(p);
        return { exists: true, realPath: real, type: fs.statSync(real).isDirectory() ? "d" : "f" };
      } catch {
        return { exists: false };
      }
    },
    getPackage: (p: string) => require(p),
    getPackageForModule: () => null,
    isESMImport: false,
    mainFields: config.resolver.resolverMainFields ?? ["react-native", "browser", "main"],
    nodeModulesPaths: config.resolver.nodeModulesPaths ?? [],
    originModulePath,
    preferNativePlatform: true,
    redirectModulePath: (p: string) => p,
    resolveAsset: () => null,
    resolveHasteModule: () => null,
    resolveHastePackage: () => null,
    sourceExts: config.resolver.sourceExts ?? ["ts", "tsx", "js", "jsx", "json"],
    unstable_conditionNames: ["require", "react-native"],
    unstable_conditionsByPlatform: {},
    unstable_enablePackageExports: true,
    unstable_logWarning: () => {},
    resolveRequest: undefined as unknown,
  };
}

function resolveFrom(origin: string, moduleName: string) {
  const ctx = contextFor(origin);
  ctx.resolveRequest = (c: unknown, m: string, p: string | null) =>
    metroResolve({ ...(c as object), resolveRequest: undefined } as never, m, p);
  return config.resolver.resolveRequest(ctx, moduleName, "android");
}

// What babel's module-resolver turns the aliased specifiers into, from a
// component one directory below apps/mobile/src.
const ORIGIN = path.join(projectRoot, "src", "components", "lessonShell.tsx");
const toPackages = path.relative(path.dirname(ORIGIN), path.join(workspaceRoot, "packages"));

test("the package roots of the three BK-F1 packages are refused", () => {
  for (const target of ["lesson-shell/src/index", "content-pack/src", "content-pack/src/index"]) {
    assert.throws(
      () => resolveFrom(ORIGIN, `${toPackages}/${target}`),
      /is server-only .* Import @aivo\/(lesson-shell|content-pack)\/client/s,
      target,
    );
  }
});

test("server entries, seeds, registries, fixtures and the answer key are refused", () => {
  for (const target of [
    "lesson-shell/src/server",
    "lesson-shell/src/templates/index",
    "lesson-shell/src/answer-key",
    "lesson-shell/src/select",
    "content-pack/src/server",
    "content-pack/src/seeds/index",
    "content-pack/src/scenes/index",
    "content-pack/src/lessons/index",
    "content-pack/src/validate-floor",
    "content-pack/src/gallery",
    "content-pack/src/nova-exemplars",
    "skill-graphs/src/index",
    "skill-graphs/src/seeds/ccss-math-k",
  ]) {
    assert.throws(() => resolveFrom(ORIGIN, `${toPackages}/${target}`), /is server-only/, target);
  }
});

test("the client entries and the client-safe subpaths mobile imports still resolve", () => {
  for (const target of [
    "lesson-shell/src/client",
    "content-pack/src/client",
    "content-pack/src/scene-client",
    "content-pack/src/scene-answer",
    "content-pack/src/scene-spec",
    "content-pack/src/science-engine",
    "content-pack/src/nova-math",
    "content-pack/src/nova-board",
    "content-pack/src/nova-diagram",
    "skill-graphs/src/client",
  ]) {
    const res = resolveFrom(ORIGIN, `${toPackages}/${target}`);
    assert.equal(res.type, "sourceFile", target);
    assert.equal(isServerOnlyModule(res.filePath), false, target);
  }
});

test("a lesson-shell sibling import inside the client graph resolves (relative .js to .ts)", () => {
  const origin = path.join(workspaceRoot, "packages", "lesson-shell", "src", "client.ts");
  const res = resolveFrom(origin, "./registry.js");
  assert.equal(res.type, "sourceFile");
  assert.match(res.filePath, /lesson-shell\/src\/registry\.ts$/);
});

test("babel aliases @aivo/lesson-shell/client before the bare root", () => {
  const source = fs.readFileSync(path.join(projectRoot, "babel.config.js"), "utf8");
  const client = source.indexOf('"@aivo/lesson-shell/client": "../../packages/lesson-shell/src/client"');
  const bare = source.indexOf('"@aivo/lesson-shell": "../../packages/lesson-shell/src/index"');
  assert.ok(client >= 0, "babel.config.js has no exact @aivo/lesson-shell/client alias");
  assert.ok(bare > client, "the exact /client alias must precede the bare @aivo/lesson-shell prefix");
  const tsconfig = JSON.parse(fs.readFileSync(path.join(projectRoot, "tsconfig.json"), "utf8"));
  assert.deepEqual(tsconfig.compilerOptions.paths["@aivo/lesson-shell/client"], ["../../packages/lesson-shell/src/client"]);
});

// The shared web ladder core, aliased into the native bundle as `@/…`.
const WEB_SRC = path.join(workspaceRoot, "apps", "web", "src");
const LADDER_CORE = path.join(WEB_SRC, "components", "learner", "stage", "band", "useSupportLadderCore.ts");

test("web-DOM-only packages are refused even when a shared web module imports them", () => {
  for (const name of ["lucide-react", "next-intl", "next/link"]) {
    assert.throws(
      () => resolveFrom(LADDER_CORE, name),
      /is the web-only package (lucide-react|next-intl|next), which renders DOM elements React Native cannot mount/,
      name,
    );
  }
});

test("only the web-DOM-only packages themselves are flagged, never native lookalikes", () => {
  const { webDomOnlyPackage } = require(path.join(projectRoot, "metro.server-only.js"));
  assert.equal(webDomOnlyPackage("/r/node_modules/.pnpm/lucide-react@0.1/node_modules/lucide-react/dist/esm/icons/leaf.js"), "lucide-react");
  assert.equal(webDomOnlyPackage("C:\\r\\node_modules\\next\\dist\\client\\link.js"), "next");
  assert.equal(webDomOnlyPackage("/r/node_modules/next-intl/dist/index.js"), "next-intl");
  for (const file of [
    "/r/node_modules/lucide-react-native/dist/index.js",
    "/r/node_modules/react-native-svg/src/index.ts",
    "/r/node_modules/@next/env/dist/index.js",
    "/r/node_modules/react-dom/index.js",
  ]) {
    assert.equal(webDomOnlyPackage(file), null, file);
  }
});

const RESOLVE_EXTS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];
function resolveSource(base: string): string | null {
  for (const ext of RESOLVE_EXTS) {
    const file = base + ext;
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__" && entry.name !== "node_modules") sourceFiles(full, out);
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}
/** Runtime module specifiers of a TS source (type-only imports are erased by Babel). */
function runtimeSpecifiers(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  const specs: string[] = [];
  for (const m of code.matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(type\s+)?[^;]*?\bfrom\s*["']([^"']+)["']/g)) if (!m[1]) specs.push(m[2]);
  for (const m of code.matchAll(/(?:^|[;\n])\s*import\s*["']([^"']+)["']/g)) specs.push(m[1]);
  for (const m of code.matchAll(/\b(?:require|import)\(\s*["']([^"']+)["']\s*\)/g)) specs.push(m[1]);
  return specs;
}

test("no shared web module the mobile bundle reaches through @/ imports a web-DOM-only package", () => {
  const reached = new Map<string, string>();
  const queue: string[] = [];
  const visit = (spec: string, from: string) => {
    const target = spec.startsWith("@/")
      ? resolveSource(path.join(WEB_SRC, spec.slice(2)))
      : spec.startsWith(".") && from.startsWith(WEB_SRC)
        ? resolveSource(path.resolve(path.dirname(from), spec))
        : null;
    if (target && target.startsWith(WEB_SRC) && !reached.has(target)) {
      reached.set(target, from);
      queue.push(target);
    }
  };
  for (const file of sourceFiles(path.join(projectRoot, "src"))) {
    for (const spec of runtimeSpecifiers(fs.readFileSync(file, "utf8"))) visit(spec, file);
  }
  const offenders: string[] = [];
  while (queue.length) {
    const file = queue.shift()!;
    for (const spec of runtimeSpecifiers(fs.readFileSync(file, "utf8"))) {
      if (/^(lucide-react|next|next-intl)(\/|$)/.test(spec)) {
        offenders.push(`${path.relative(workspaceRoot, file)} imports ${spec} (reached from ${path.relative(workspaceRoot, reached.get(file)!)})`);
      }
      visit(spec, file);
    }
  }
  assert.ok(reached.has(LADDER_CORE), "the walk must follow @/ aliases into the shared band ladder core");
  assert.deepEqual(offenders, []);
});

test("the shared band ladder names its icons and never builds an element", () => {
  const core = fs.readFileSync(LADDER_CORE, "utf8");
  assert.doesNotMatch(core, /createElement\(/, "the ladder core is shared with React Native: no element construction");
  assert.match(core, /icon: BandIconName;/);
  const nativeRail = fs.readFileSync(path.join(projectRoot, "src", "components", "stage", "band", "BandSupportRailNative.tsx"), "utf8");
  assert.match(nativeRail, /\{BAND_GLYPH\[card\.icon\]\}/);
  assert.match(nativeRail, /\{BAND_GLYPH\[feedback\.icon\]\}/);
});
