/**
 * Metro singleton-resolution contract.
 *
 * The bundle must contain exactly ONE copy of react (and the other
 * per-instance-state libraries). The shared data layer lives in
 * apps/web/src, where hierarchical node_modules lookup finds the pnpm
 * workspace's OWN react (a different version with no native renderer wired) —
 * two Reacts in one bundle made every useResult hook throw
 * "Cannot read property 'useState' of null" on device: the App Review
 * "error after login" and 10 days of red Mobile E2E. This test runs the REAL
 * metro.config.js resolver from a web-src origin and fails if react ever
 * resolves outside this app's node_modules again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(import.meta.dirname, "..", "..");
const workspaceRoot = path.resolve(projectRoot, "..", "..");

const config = require(path.join(projectRoot, "metro.config.js"));
const { resolve: metroResolve } = require("metro-resolver");

/** Minimal but real metro-resolver context (mirrors metro's buildResolutionContext defaults). */
function contextFor(originModulePath: string) {
  return {
    allowHaste: false,
    assetExts: new Set<string>(config.resolver.assetExts ?? []),
    customResolverOptions: {},
    dev: false,
    disableHierarchicalLookup: config.resolver.disableHierarchicalLookup ?? false,
    doesFileExist: (p: string) => {
      try { return require("node:fs").statSync(p).isFile(); } catch { return false; }
    },
    extraNodeModules: config.resolver.extraNodeModules ?? null,
    fileSystemLookup: (p: string) => {
      const fs = require("node:fs");
      try {
        const real = fs.realpathSync(p);
        const type = fs.statSync(real).isDirectory() ? "d" : "f";
        return { exists: true, realPath: real, type };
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

/** Resolve `moduleName` from `origin` through the app's configured resolver chain. */
function resolveFrom(origin: string, moduleName: string): string {
  const ctx = contextFor(origin);
  // The config's resolveRequest delegates to context.resolveRequest when metro
  // provides no default — hand it the real metro-resolver, exactly like metro does.
  ctx.resolveRequest = (c: unknown, m: string, p: string | null) =>
    metroResolve({ ...(c as object), resolveRequest: undefined } as never, m, p);
  const res = config.resolver.resolveRequest(ctx, moduleName, "android");
  assert.equal(res.type, "sourceFile", `${moduleName} from ${origin} must resolve to a source file`);
  return res.filePath as string;
}

const WEB_ORIGIN = path.join(workspaceRoot, "apps", "web", "src", "lib", "api", "useResult.ts");
const MOBILE_ORIGIN = path.join(projectRoot, "src", "AppContext.tsx");
const APP_REACT = path.join(projectRoot, "node_modules", "react") + path.sep;

test("react resolves to THIS app's copy from the shared web data layer (no duplicate React)", () => {
  const resolved = resolveFrom(WEB_ORIGIN, "react");
  assert.ok(
    resolved.startsWith(APP_REACT),
    `react resolved to ${resolved} — a second React copy outside ${APP_REACT} breaks every hook on device`,
  );
});

test("react/jsx-runtime resolves to THIS app's copy from web-src", () => {
  const resolved = resolveFrom(WEB_ORIGIN, "react/jsx-runtime");
  assert.ok(resolved.startsWith(APP_REACT), `react/jsx-runtime resolved to ${resolved}`);
});

test("react from mobile src and web src is the SAME file", () => {
  assert.equal(resolveFrom(MOBILE_ORIGIN, "react"), resolveFrom(WEB_ORIGIN, "react"));
});
