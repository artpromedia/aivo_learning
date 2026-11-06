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
