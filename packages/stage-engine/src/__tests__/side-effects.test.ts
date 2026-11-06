/**
 * BK-F1: `"sideEffects": false` must stay true. The web learner stage
 * imports the stage-engine root for motion, sound, geometry and theme
 * packs; with the flag, webpack drops `agent-boundary.ts` (unused on web),
 * and with it the content-pack seed scene registry it imports, from every
 * client chunk. That is only correct while no module here runs code at
 * import time beyond declaring its exports.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const srcDir = join(pkgRoot, "src");

describe("@aivo/stage-engine sideEffects", () => {
  it("is declared false", () => {
    expect(JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")).sideEffects).toBe(false);
  });

  it("holds: no module runs a top-level statement beyond declarations", () => {
    const files = readdirSync(srcDir).filter((f) => f.endsWith(".ts")).map((f) => join(srcDir, f));
    expect(files.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of files) {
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
