// BK-F1: server-only modules of @aivo/skill-graphs, @aivo/content-pack and
// @aivo/lesson-shell never enter the mobile bundle.
//
// The mobile app reaches these packages through babel source aliases
// (babel.config.js), not their package.json `exports`, so the `browser`
// guard on each package's `./server` entry (which fails a Next.js client
// build) never applies here. metro.config.js runs every resolution through
// `assertClientModule` instead: resolving one of these files fails the Metro
// export ("Bundle check" in the Mobile workflow) and names the client entry
// to use. Jest does not resolve through Metro, so component tests may still
// import the package roots for fixtures.
//
// Server-only here means: the package roots and `server` entries (they
// re-export everything), the skill-graph seeds, the seeded packs and their
// floor gate (`validate-floor` and `authoring` load the skill-graph seed
// registry), the seed scene and lesson content registries, the gallery
// fixtures, and the lesson template registry, selector and answer key.
const SERVER_ONLY_MODULES = [
  /\/packages\/(skill-graphs|content-pack|lesson-shell)\/(src|dist)\/(index|server|server-only)\.(ts|js)$/,
  /\/packages\/skill-graphs\/(src|dist)\/seeds\//,
  /\/packages\/content-pack\/(src|dist)\/(seeds|scenes|lessons)\//,
  /\/packages\/content-pack\/(src|dist)\/(authoring|validate-floor|gallery|pattern-gallery-fixtures|nova-exemplars|whole-learner-exemplars)\.(ts|js)$/,
  /\/packages\/lesson-shell\/(src|dist)\/templates\//,
  /\/packages\/lesson-shell\/(src|dist)\/(answer-key|select)\.(ts|js)$/,
];

/** Whether a resolved file is one of the server-only modules above. */
function isServerOnlyModule(filePath) {
  const normalized = String(filePath).replace(/\\/g, "/");
  return SERVER_ONLY_MODULES.some((pattern) => pattern.test(normalized));
}

// Web-DOM-only packages: they build HTML/SVG host elements (`<svg>`, `<path>`)
// or need Next.js, and React Native cannot mount either. The shared web
// modules mobile aliases (`@/…`) must hand native renderers data (an icon
// NAME), never these packages' elements — a lucide icon inside a native
// <Text> is the "View config getter callback for component `path`" crash
// that took down the iOS lesson walk on every band miss.
const WEB_DOM_ONLY_PACKAGE = /\/node_modules\/(lucide-react|next|next-intl)\//;

/** The web-DOM-only package a resolved file belongs to, or null. */
function webDomOnlyPackage(filePath) {
  const match = String(filePath).replace(/\\/g, "/").match(WEB_DOM_ONLY_PACKAGE);
  return match ? match[1] : null;
}

/** Return `resolution` unchanged, or throw if it resolves a server-only or web-DOM-only module. */
function assertClientModule(resolution, moduleName, originModulePath) {
  if (resolution && resolution.type === "sourceFile" && isServerOnlyModule(resolution.filePath)) {
    const pkg = String(resolution.filePath).replace(/\\/g, "/").match(/\/packages\/([^/]+)\//)[1];
    throw new Error(
      `${resolution.filePath} is server-only (seed data, a registry, fixtures or the answer key) ` +
        `and must not ship in the mobile bundle. "${moduleName}" was imported from ${originModulePath}. ` +
        `Import @aivo/${pkg}/client or a client-safe subpath instead (docs/perf/bk-f1-client-bundles-design.md).`,
    );
  }
  const webPkg = resolution && resolution.type === "sourceFile" ? webDomOnlyPackage(resolution.filePath) : null;
  if (webPkg) {
    throw new Error(
      `"${moduleName}" (imported from ${originModulePath}) is the web-only package ${webPkg}, ` +
        `which renders DOM elements React Native cannot mount. Keep it in the web renderer and pass ` +
        `the shared module data instead (e.g. an icon name the native renderer maps to a glyph).`,
    );
  }
  return resolution;
}

module.exports = { SERVER_ONLY_MODULES, WEB_DOM_ONLY_PACKAGE, isServerOnlyModule, webDomOnlyPackage, assertClientModule };
