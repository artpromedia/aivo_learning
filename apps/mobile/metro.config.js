// Monorepo-aware Metro: watch the repo root so the mobile bundle can pull in the
// shared src/lib + messages, while resolving node_modules from this app first.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");
const { assertClientModule } = require("./metro.server-only");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

// SINGLETON GUARD: libraries that hold per-instance global state must resolve
// to exactly ONE copy — this app's own. Hierarchical lookup otherwise resolves
// "react" for the shared apps/web/src data layer from apps/web/node_modules
// (pnpm → react 19.2.7), landing a SECOND React in the bundle whose hooks
// dispatcher is never wired to the native renderer. Every post-login screen
// then throws "Cannot read property 'useState' of null" inside useResult —
// the App Review "error after login" and the repo-wide Mobile E2E red.
const SINGLETONS = new Set(["react", "react-native", "react-dom", "scheduler"]);
const singletonPath = (name) => path.resolve(projectRoot, "node_modules", name);

// The shared packages (billing-entitlements, lesson-shell, …) are NodeNext TS:
// their sources import siblings as "./x.js". Metro resolves specifiers verbatim,
// so retry relative .js specifiers extensionless (→ .ts) when the literal path
// doesn't exist. Real .js files still win because the literal path is tried first.
//
// BK-F1: every resolution then passes assertClientModule, which fails the
// export if it lands on a server-only module of @aivo/skill-graphs,
// @aivo/content-pack or @aivo/lesson-shell (seed graphs, seeded packs, seed
// scenes, the lesson template registry, the answer key, the package roots),
// or on a web-DOM-only package (lucide-react, next, next-intl).
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) =>
  assertClientModule(resolveWithFallback(context, moduleName, platform), moduleName, context.originModulePath);

function resolveWithFallback(context, moduleName, platform) {
  const resolve = defaultResolveRequest ?? context.resolveRequest;
  const bare = moduleName.startsWith("@")
    ? moduleName.split("/").slice(0, 2).join("/")
    : moduleName.split("/")[0];
  if (SINGLETONS.has(bare)) {
    const subpath = moduleName.slice(bare.length); // "" or "/jsx-runtime" etc.
    return resolve({ ...context, originModulePath: path.join(projectRoot, "index.js") }, singletonPath(bare) + subpath, platform);
  }
  try {
    return resolve(context, moduleName, platform);
  } catch (e) {
    if (/^\.\.?\//.test(moduleName) && moduleName.endsWith(".js")) {
      return resolve(context, moduleName.replace(/\.js$/, ""), platform);
    }
    throw e;
  }
}

module.exports = config;
