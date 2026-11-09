import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { zodToJsonSchema } from "zod-to-json-schema";

import { applyCrossFieldRefinements } from "./json-schema-refinements.js";
import { CONTRACT_SCHEMAS } from "./schema.js";
import { CONTRACT_VERSION } from "./version.js";

const schemasDir = join(__dirname, "..", "schemas");

/** Mirrors scripts/generate-json-schemas.mjs so drift fails the suite. */
function expectedArtifact(name: string) {
  const schema = CONTRACT_SCHEMAS[name as keyof typeof CONTRACT_SCHEMAS];
  const json = applyCrossFieldRefinements(
    name,
    zodToJsonSchema(schema, {
      name,
      target: "jsonSchema7",
      errorMessages: false,
    }),
  );
  return {
    $id: `https://contracts.aivolearning.com/${CONTRACT_VERSION}/${name}.schema.json`,
    contractVersion: CONTRACT_VERSION,
    ...json,
  };
}

describe("checked-in JSON Schema artifacts", () => {
  it("exist for every contract in the registry", () => {
    const files = readdirSync(schemasDir).filter((f) => f.endsWith(".schema.json"));
    const expected = Object.keys(CONTRACT_SCHEMAS).map((n) => `${n}.schema.json`);
    expect(files.sort()).toEqual(expected.sort());
  });

  for (const name of Object.keys(CONTRACT_SCHEMAS)) {
    it(`${name}.schema.json matches src/schema.ts`, () => {
      const onDisk = JSON.parse(
        readFileSync(join(schemasDir, `${name}.schema.json`), "utf8"),
      );
      expect(onDisk).toEqual(expectedArtifact(name));
    });
  }
});
