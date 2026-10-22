/**
 * Every `@aivo/*` specifier the mobile app imports has an explicit source
 * alias in babel.config.js.
 *
 * apps/mobile is a standalone npm project OUTSIDE the pnpm workspace, and
 * babel.config.js states the resulting convention: a workspace package the
 * mobile bundle imports is aliased to its source, "so these can't resolve
 * from node_modules". `@aivo/role-tasks` (CC-05, the real role-task feed that
 * TeacherHome reads) arrived with only a `tsconfig.json` "paths" entry, which
 * teaches `tsc` and nothing else, and reached the bundle by resolving through
 * apps/web/node_modules — a package apps/mobile does not declare.
 *
 * Scope, measured rather than assumed: the Metro export and the jest
 * component suite BOTH resolve that specifier today without the alias, so
 * this pins the convention and the declared dependency edge, not a repair of
 * a broken build. What it buys is that the bundle stops depending on a
 * neighbour app's node_modules for a package this app imports directly, and
 * that the next such import cannot land with a tsconfig-only entry.
 *
 * tsconfig `paths` and the babel alias map are two independent resolvers, and
 * only the babel one describes what ships. This test reads BOTH real files —
 * no fixtures — and fails if a specifier mobile actually imports has no
 * alias, or has one pointing at a file that does not exist.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

const projectRoot = path.resolve(import.meta.dirname, "..", "..");
const babelConfigPath = path.join(projectRoot, "babel.config.js");

/**
 * The alias map, read in DECLARATION ORDER — which is significant:
 * babel-plugin-module-resolver takes the FIRST key that matches, so
 * "@aivo/learner-ui/presentation/safeUnknown" must precede the shorter
 * "@aivo/learner-ui/presentation" prefix (babel.config.js says so too).
 */
function aliasEntries(): Array<[string, string]> {
  const source = fs.readFileSync(babelConfigPath, "utf8");
  // Tolerates the value sitting on the next line (prettier wraps long ones).
  const pattern = /^\s*"(@aivo\/[^"]+)":\s*\n?\s*"([^"]+)"/gm;
  return [...source.matchAll(pattern)].map(([, key, value]) => [key, value]);
}

/** Include the shared lesson selector and its transitive pedagogy imports. */
function importedSpecifiers(): string[] {
  const roots = [
    "App.tsx", "src", "modules",
    "../../packages/lesson-shell/src",
    "../../packages/pedagogy/src",
  ].map((p) => path.join(projectRoot, p));
  const sharedRoots = roots.slice(3);
  const files: string[] = [];
  const walk = (target: string, shared: boolean) => {
    const stat = fs.statSync(target, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isFile()) {
      // A shared package's own tests run under that package's runner and are
      // never bundled or run by the mobile app, so they need no alias here.
      if (shared && /\.test\.tsx?$/.test(target)) return;
      if (/\.(ts|tsx)$/.test(target)) files.push(target);
      return;
    }
    if (shared && path.basename(target) === "__tests__") return;
    for (const entry of fs.readdirSync(target)) walk(path.join(target, entry), shared);
  };
  roots.forEach((root) => walk(root, sharedRoots.includes(root)));

  const found = new Set<string>();
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const [, specifier] of source.matchAll(/\bfrom\s+"(@aivo\/[^"]+)"/g)) {
      found.add(specifier);
    }
  }
  return [...found].sort();
}

/** module-resolver's rule: exact key, or a key that is a path prefix. */
function aliasFor(specifier: string, entries: Array<[string, string]>) {
  return entries.find(
    ([key]) => specifier === key || specifier.startsWith(`${key}/`),
  );
}

/** Does the aliased target exist as a module (file, extensionless, or dir index)? */
function resolvesOnDisk(target: string): boolean {
  const absolute = path.resolve(projectRoot, target);
  const extensions = ["", ".ts", ".tsx", ".js", ".jsx", ".json"];
  for (const extension of extensions) {
    const candidate = absolute + extension;
    const stat = fs.statSync(candidate, { throwIfNoEntry: false });
    if (stat?.isFile()) return true;
    if (stat?.isDirectory()) {
      if (extensions.some((e) => e && fs.existsSync(path.join(candidate, `index${e}`)))) {
        return true;
      }
    }
  }
  return false;
}

test("every @aivo/* specifier the mobile app imports has a babel alias", () => {
  const entries = aliasEntries();
  assert.ok(entries.length > 0, "read no aliases out of babel.config.js");

  const missing = importedSpecifiers().filter((s) => !aliasFor(s, entries));
  assert.deepEqual(
    missing,
    [],
    `No babel module-resolver alias for: ${missing.join(", ")}. ` +
      "apps/mobile is outside the pnpm workspace, so babel.config.js aliases each " +
      "imported workspace package to its source. A tsconfig `paths` entry only " +
      "satisfies tsc — add the alias to apps/mobile/babel.config.js so the bundle " +
      "does not depend on a neighbour app's node_modules to resolve it.",
  );
});

test("@aivo/role-tasks is aliased, not tsconfig-only", () => {
  // The specifier that shipped with a tsconfig `paths` entry and no alias.
  const entry = aliasFor("@aivo/role-tasks", aliasEntries());
  assert.ok(entry, "@aivo/role-tasks has no babel alias");
  assert.ok(resolvesOnDisk(entry[1]), `alias target missing on disk: ${entry[1]}`);
});

test("@aivo/pedagogy resolves to shared source in Babel and TypeScript", () => {
  const entry = aliasFor("@aivo/pedagogy", aliasEntries());
  assert.ok(entry, "the shared lesson selector requires a pedagogy source alias");
  assert.equal(entry[1], "../../packages/pedagogy/src/index");
  assert.ok(resolvesOnDisk(entry[1]), `alias target missing on disk: ${entry[1]}`);
  const tsconfig = JSON.parse(fs.readFileSync(path.join(projectRoot, "tsconfig.json"), "utf8"));
  assert.deepEqual(tsconfig.compilerOptions.paths["@aivo/pedagogy"], [entry[1]]);
});

test("every @aivo/* alias target exists on disk", () => {
  const broken = aliasEntries()
    .filter(([, target]) => !resolvesOnDisk(target))
    .map(([key, target]) => `${key} -> ${target}`);
  assert.deepEqual(broken, [], `Alias targets missing on disk: ${broken.join(", ")}`);
});

test("each imported specifier resolves to a real module through its alias", () => {
  const entries = aliasEntries();
  const unresolved: string[] = [];
  for (const specifier of importedSpecifiers()) {
    const entry = aliasFor(specifier, entries);
    if (!entry) continue; // reported by the first test
    const [key, target] = entry;
    // module-resolver rewrites the matched prefix and keeps the remainder.
    const rewritten = target + specifier.slice(key.length);
    if (!resolvesOnDisk(rewritten)) unresolved.push(`${specifier} -> ${rewritten}`);
  }
  assert.deepEqual(unresolved, [], `Aliased but unresolvable: ${unresolved.join(", ")}`);
});
