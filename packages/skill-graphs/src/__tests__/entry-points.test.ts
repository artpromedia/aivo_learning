/**
 * BK-F1: the client entry point must never reach the seed registry, the
 * server entry must keep the whole root API, and package.json must declare
 * both with the condition order the web guard relies on.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import * as root from "../index.js";
import * as client from "../client.js";
import * as server from "../server.js";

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

describe("@aivo/skill-graphs/client", () => {
  it("never loads the package root or a seed graph", () => {
    const { files, external } = moduleGraph(join(srcDir, "client.ts"));
    expect(files).not.toContain("src/index.ts");
    expect(files.filter((f) => f.startsWith("src/seeds/"))).toEqual([]);
    expect(external).toEqual([]);
  });

  it("exports only root names, bound to the same values, and none of the seed registry", () => {
    for (const [name, value] of Object.entries(client)) {
      expect(root, name).toHaveProperty(name);
      expect((root as Record<string, unknown>)[name], name).toBe(value);
    }
    for (const name of ["SEED_GRAPHS", "SERVING_GRAPHS", "getSeedGraph", "ccssMathKindergarten", "k12w1MathK8"]) {
      expect(client, name).not.toHaveProperty(name);
    }
    expect(client.normalizeCurriculumSkillId("ccss-math.K.CC.A.1")).toBe("ccss.math.k.cc.a.1");
    expect(client.isServableGraph({ status: "draft" } as Parameters<typeof client.isServableGraph>[0])).toBe(false);
  });
});

describe("@aivo/skill-graphs/server", () => {
  it("exports every root name, bound to the same value", () => {
    expect(Object.keys(server).sort()).toEqual(Object.keys(root).sort());
    for (const name of Object.keys(root)) {
      expect((server as Record<string, unknown>)[name], name).toBe((root as Record<string, unknown>)[name]);
    }
  });
});

describe("package.json", () => {
  it("keeps the root entry and declares ./client and the guarded ./server", () => {
    expect(pkg.exports["."]).toEqual({ types: "./dist/index.d.ts", import: "./dist/index.js", default: "./dist/index.js" });
    expect(pkg.exports["./client"]).toEqual({ types: "./dist/client.d.ts", import: "./dist/client.js", default: "./dist/client.js" });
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

  it("declares no side effects except the web guard, which holds: no other module runs top-level code", () => {
    // The guard's bare `import "server-only"` IS its side effect. Every other
    // module only declares data and functions (the seeds are object literals
    // and pure factories; `graph.ts` throws only inside functions).
    expect(pkg.sideEffects).toEqual(["./dist/server-only.js", "./src/server-only.ts"]);
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? (e.name === "__tests__" ? [] : walk(join(dir, e.name))) : e.name.endsWith(".ts") ? [join(dir, e.name)] : [],
      );
    const offenders: string[] = [];
    for (const file of walk(srcDir)) {
      if (file === join(srcDir, "server-only.ts")) continue;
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
  });
});
