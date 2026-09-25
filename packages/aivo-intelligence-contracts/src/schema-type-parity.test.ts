import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { V1_6_SCHEMAS_PARSE_AS_CONTRACT_TYPES } from "./schema.js";

/**
 * `SchemaParsesAs` (schema.ts) makes `tsc` refuse a V1.6 schema whose parsed
 * output is not usable as its TypeScript contract — e.g. a bare `z.unknown()`
 * that silently turns a required 1.0 field optional. vitest never
 * type-checks, so these probes run the compiler on snippets next to the real
 * module to prove the guard is not vacuous.
 */
function typeErrors(snippet: string): string[] {
  const fileName = join(__dirname, "__schema_parity_probe__.ts");
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  host.getSourceFile = (name, languageVersion, onError, shouldCreate) =>
    name === fileName
      ? ts.createSourceFile(name, snippet, languageVersion)
      : getSourceFile(name, languageVersion, onError, shouldCreate);
  host.fileExists = (name) => name === fileName || fileExists(name);
  const program = ts.createProgram([fileName], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file?.fileName === fileName)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

describe("V1.6 schemas parse as their TypeScript contracts", () => {
  it("the shipped guard covers every V1.6 contract and holds", () => {
    expect(Object.keys(V1_6_SCHEMAS_PARSE_AS_CONTRACT_TYPES)).toEqual(
      expect.arrayContaining([
        "DiscoveryBundleCoverage",
        "MeasurementClaim",
        "SubjectMeasurement",
        "CommunicationProfile",
        "SelProfile",
        "FamilyLearningProfileViewV2",
        "RoleScopedPlacementSummary",
        "SubjectInstructionalContext",
      ]),
    );
    for (const holds of Object.values(V1_6_SCHEMAS_PARSE_AS_CONTRACT_TYPES)) expect(holds).toBe(true);
  });

  it(
    "the family view schema's output is assignable to FamilyLearningProfileViewV2",
    () => {
      expect(
        typeErrors(`
import type { FamilyLearningProfileViewV2 } from "./family-profile.js";
import type { SchemaParsesAs, familyLearningProfileViewV2Schema } from "./schema.js";
export const guard: SchemaParsesAs<typeof familyLearningProfileViewV2Schema, FamilyLearningProfileViewV2> = true;
`),
      ).toEqual([]);
    },
    60_000,
  );

  it(
    "fails to compile when a schema leaves a required key optional or widens a field",
    () => {
      const errors = typeErrors(`
import { z } from "zod";
import type { SchemaParsesAs } from "./schema.js";
const optionalKey = z.object({ evidenceSufficiency: z.unknown() });
export const optional: SchemaParsesAs<typeof optionalKey, { evidenceSufficiency: unknown[] | null }> = true;
const widened = z.object({ area: z.string() });
export const wide: SchemaParsesAs<typeof widened, { area: "math" | "ela" }> = true;
const exact = z.object({ evidenceSufficiency: z.array(z.unknown()).nullable() });
export const ok: SchemaParsesAs<typeof exact, { evidenceSufficiency: unknown[] | null }> = true;
`);
      expect(errors).toHaveLength(2);
      for (const e of errors) expect(e).toMatch(/Type 'true' is not assignable to type 'false'/);
    },
    60_000,
  );
});
