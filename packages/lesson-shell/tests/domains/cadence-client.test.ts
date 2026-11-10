import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import * as cadence from "../../src/teaching/domains/cadence-client.js";

it("exposes exactly the fifteen implemented studio kinds without lesson selection", () => {
  expect(cadence.CADENCE_STUDIO_KINDS).toEqual(["pulse_grid", "rhythm_grid", "staff_reader", "pitch_contour", "chord_stack", "form_map", "expression_compare", "listening_map", "motif_workshop", "ensemble_parts", "context_listening", "track_mixer", "rehearsal_log", "practice_loop", "vocal_phrase"]);
  expect(cadence).not.toHaveProperty("generateCadenceSegment");
  expect(cadence).not.toHaveProperty("CADENCE_TOPIC_MAP");
  expect(cadence).not.toHaveProperty("cadenceScoredAnswerTokens");
  expect(cadence.cadenceInterval({ midi: 60, name: "C4" }, { midi: 64, name: "E4" })).toBe("Major third");
  expect(cadence.STAFF_GLYPHS.bass).toBe("𝄢");
});
it("exposes fail-closed validators for each studio", () => {
  const schemas = [cadence.pulseModelSchema, cadence.rhythmModelSchema, cadence.staffModelSchema, cadence.pitchModelSchema, cadence.chordModelSchema, cadence.formModelSchema, cadence.expressionModelSchema, cadence.listeningModelSchema, cadence.motifModelSchema];
  for (const schema of schemas) for (const value of [null, {}, { kind: "unknown" }]) expect(schema.safeParse(value).success).toBe(false);
});
it("keeps the complete barrel runtime graph inside CADENCE and zod", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../src/teaching/domains");
  const pending = [resolve(root, "cadence-client.ts")], seen = new Set<string>();
  while (pending.length) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    expect(file).toMatch(/\/cadence-(?:client|schema|model|copy|pulse|rhythm|staff|pitch|chord|form|theory|expression|listening|motif|ensemble|context|track|rehearsal|practice|vocal)\.ts$/);
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
      if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      if (ts.isImportDeclaration(statement) && statement.importClause?.isTypeOnly || ts.isExportDeclaration(statement) && statement.isTypeOnly) continue;
      const specifier = statement.moduleSpecifier.text;
      if (specifier.startsWith(".")) pending.push(resolve(dirname(file), specifier.replace(/\.js$/, ".ts")));
      else expect(specifier).toBe("zod");
    }
  }
  expect(seen.size).toBe(20);
});
