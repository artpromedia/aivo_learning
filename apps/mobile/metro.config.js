// Monorepo-aware Metro: watch the repo root so the mobile bundle can pull in the
// shared src/lib + messages, while resolving node_modules from this app first.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
config.resolver.disableHierarchicalLookup = true;

// The shared packages (billing-entitlements, lesson-shell, …) are NodeNext TS:
// their sources import siblings as "./x.js". Metro resolves specifiers verbatim,
// so retry relative .js specifiers extensionless (→ .ts) when the literal path
// doesn't exist. Real .js files still win because the literal path is tried first.
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolveRequest ?? context.resolveRequest;
  try {
    return resolve(context, moduleName, platform);
  } catch (e) {
    if (/^\.\.?\//.test(moduleName) && moduleName.endsWith(".js")) {
      return resolve(context, moduleName.replace(/\.js$/, ""), platform);
    }
    throw e;
  }
};

module.exports = config;
