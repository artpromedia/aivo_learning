/**
 * BK-F1: `./client` must never reach a seed registry, a fixture module or
 * `validate-floor` (which imports the skill-graph seeds); `./server` must
 * keep the whole root API; `./gallery` must stay off the skill-graph seeds
 * and seeded packs; and package.json must declare the entries, the guard's
 * condition order and the audited `sideEffects` list.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import * as root from "../index.js";
import * as client from "../client.js";
import * as server from "../server.js";
import * as gallery from "../gallery.js";

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const srcDir = join(pkgRoot, "src");
const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8"));

/** Value (non type-only) import and re-export specifiers of one module. */
function valueSpecifiers(file: string): string[] {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      const clause = st.importClause;
      const typeOnly =
        clause?.isTypeOnly ||
        (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) out.push(st.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
      const typeOnly =
        st.isTypeOnly ||
        (st.exportClause && ts.isNamedExports(st.exportClause) && st.exportClause.elements.length > 0 &&
          st.exportClause.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) out.push(st.moduleSpecifier.text);
    }
  }
  return out;
}

/** Every source module `entry` loads at runtime, plus its external specifiers. */
function moduleGraph(entry: string): { files: string[]; external: string[] } {
  const files = new Set<string>();
  const external = new Set<string>();
  const stack = [entry];
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    for (const spec of valueSpecifiers(file)) {
      if (!spec.startsWith(".")) { external.add(spec); continue; }
      const base = resolve(dirname(file), spec).replace(/\.js$/, "");
      const target = [`${base}.ts`, join(base, "index.ts")].find((p) => existsSync(p));
      if (!target) throw new Error(`${relative(pkgRoot, file)}: cannot resolve ${spec}`);
      stack.push(target);
    }
  }
  return { files: [...files].map((f) => relative(pkgRoot, f)).sort(), external: [...external].sort() };
}

/** Modules that hold registries, seeds, fixtures or the floor (server-only). */
const SERVER_ONLY_MODULE = [
  /^src\/(index|server|server-only|authoring|gallery)\.ts$/,
  /^src\/seeds\//,
  /^src\/scenes\//,
  /^src\/lessons\//,
  /^src\/(validate|validate-floor|digest|locale-certification)\.ts$/,
  /^src\/(pattern-coverage|pattern-gallery-fixtures|nova-exemplars|whole-learner-exemplars|whole-learner-coverage)\.ts$/,
];
const isServerOnly = (file: string) => SERVER_ONLY_MODULE.some((re) => re.test(file));

/**
 * Workspace modules the client graph may load. Each is a pure helper with no
 * registry, seed or fixture behind it: K-T3's numeral parser, whose only
 * dependency is @aivo/i18n-contract's root (already in every web and mobile
 * client). Anything else from @aivo/* stays forbidden.
 */
const CLIENT_SAFE_EXTERNAL = new Set(["@aivo/i18n-contract/numerals"]);

describe("@aivo/content-pack/client", () => {
  it("never loads a registry, seed, fixture, validate-floor or a package root", () => {
    const { files, external } = moduleGraph(join(srcDir, "client.ts"));
    expect(files.filter(isServerOnly)).toEqual([]);
    expect(external.filter((s) => s.startsWith("@aivo/") && !CLIENT_SAFE_EXTERNAL.has(s))).toEqual([]);
  });

  it("the workspace modules it may load reach no other workspace package", () => {
    const numerals = moduleGraph(join(pkgRoot, "../i18n-contract/src/numerals.ts"));
    expect(numerals.files.length).toBeGreaterThan(0);
    expect(numerals.external.filter((s) => s.startsWith("@aivo/"))).toEqual([]);
  });

  it("exports only root names, bound to the same values, and none of the registries", () => {
    for (const [name, value] of Object.entries(client)) {
      expect(root, name).toHaveProperty(name);
      expect((root as Record<string, unknown>)[name], name).toBe(value);
    }
    for (const name of [
      "SEEDED_PACKS", "getSeededPack", "assertSeedRegistryValid", "mathKFall2026",
      "validateAuthoredPackFloor", "validateContentPack", "computeContentDigest",
      "SEED_SCENES", "BAND_SCENES", "getSeedScene", "findFallbackScene",
      "ALL_TUTORS_LESSON_CONTENT", "PATTERN_COVERAGE", "GALLERY_CARD_PATTERN_IDS", "NOVA_EXEMPLARS",
      "P3_SCENE_EXEMPLARS", "gateInstructionalLocale",
    ]) {
      expect(client, name).not.toHaveProperty(name);
    }
    // The pure helpers clients use today, named in the BK-F1 prompt.
    for (const name of ["atomBalance", "canonicalProofOrder", "isP4ActivityKind", "projectSceneForClient", "sceneSpecSchema"]) {
      expect(client, name).toHaveProperty(name);
    }
  });
});

describe("@aivo/content-pack/gallery", () => {
  it("stays off the skill-graph seeds, the seeded packs and the floor", () => {
    const { files, external } = moduleGraph(join(srcDir, "gallery.ts"));
    expect(files.filter((f) => /^src\/(seeds\/|lessons\/|index\.ts|validate-floor\.ts)/.test(f))).toEqual([]);
    expect(external.filter((s) => s.startsWith("@aivo/"))).toEqual([]);
  });

  it("exports only root names, bound to the same values", () => {
    for (const [name, value] of Object.entries(gallery)) {
      expect((root as Record<string, unknown>)[name], name).toBe(value);
    }
  });
});

describe("@aivo/content-pack/server", () => {
  it("exports every root name, bound to the same value", () => {
    expect(Object.keys(server).sort()).toEqual(Object.keys(root).sort());
    for (const name of Object.keys(root)) {
      expect((server as Record<string, unknown>)[name], name).toBe((root as Record<string, unknown>)[name]);
    }
  });
});

describe("package.json", () => {
  const entry = (name: string) => ({ types: `./dist/${name}.d.ts`, import: `./dist/${name}.js`, default: `./dist/${name}.js` });

  it("keeps every existing entry and adds ./client, ./gallery and the guarded ./server", () => {
    expect(pkg.exports["."]).toEqual(entry("index"));
    for (const name of ["authoring", "scene-spec", "scene-answer", "scene-client", "nova-math", "nova-board", "nova-diagram"]) {
      expect(pkg.exports[`./${name}`], name).toEqual(entry(name));
    }
    expect(pkg.exports["./scenes"]).toEqual(entry("scenes/index"));
    expect(pkg.exports["./lessons"]).toEqual(entry("lessons/index"));
    expect(pkg.exports["./client"]).toEqual(entry("client"));
    expect(pkg.exports["./gallery"]).toEqual(entry("gallery"));
    // Order matters: the first matching condition wins. `react-server` must
    // precede `browser`, and `browser` must precede `import`/`default`.
    expect(Object.entries(pkg.exports["./server"])).toEqual([
      ["types", "./dist/server.d.ts"],
      ["react-server", "./dist/server.js"],
      ["browser", "./dist/server-only.js"],
      ["import", "./dist/server.js"],
      ["default", "./dist/server.js"],
    ]);
    expect(readFileSync(join(srcDir, "server-only.ts"), "utf8")).toMatch(/^import "server-only";$/m);
    expect(readFileSync(join(srcDir, "server.ts"), "utf8")).not.toMatch(/^import "server-only"/m);
  });

  // Audited module by module (docs/perf/bk-f1-client-bundles-design.md):
  // these run fail-loud checks at load, or (index, server, gallery) are
  // documented to load modules that do; server-only is the web guard.
  const SIDE_EFFECT_MODULES = [
    "index", "server", "server-only", "gallery", "seeds/index", "scenes/index", "scenes/p4-science",
    "scenes/math-workbenches", "nova-exemplars", "pattern-gallery-fixtures",
  ];

  it("lists exactly the audited side-effect modules, in dist and src form", () => {
    expect(pkg.sideEffects).toEqual(SIDE_EFFECT_MODULES.flatMap((m) => [`./dist/${m}.js`, `./src/${m}.ts`]));
    for (const m of SIDE_EFFECT_MODULES) expect(existsSync(join(srcDir, `${m}.ts`)), m).toBe(true);
  });

  it("every module declared side-effect-free runs no top-level statement beyond declarations", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? (e.name === "__tests__" ? [] : walk(join(dir, e.name))) : e.name.endsWith(".ts") ? [join(dir, e.name)] : [],
      );
    const listed = new Set(SIDE_EFFECT_MODULES.map((m) => join(srcDir, `${m}.ts`)));
    const offenders: string[] = [];
    for (const file of walk(srcDir)) {
      if (listed.has(file)) continue;
      const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
      for (const st of sf.statements) {
        const declarative =
          (ts.isImportDeclaration(st) && st.importClause !== undefined) || ts.isExportDeclaration(st) ||
          ts.isVariableStatement(st) || ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) ||
          ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st) || ts.isEnumDeclaration(st) ||
          ts.isModuleDeclaration(st);
        if (!declarative) offenders.push(`${relative(pkgRoot, file)}: ${st.getText().slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
    // Parses every source file in the package. That is well under a second
    // alone, but it ran 5.2 s on a loaded CI runner and tripped the 5 s default.
  }, 30_000);
});
