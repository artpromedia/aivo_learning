import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  validateAivoTutorTrainingExample,
  type AivoTutorTrainingExample,
} from "./aivo-tutor-training-example.js";
import { aivoTutorTrainingExampleFixture } from "./fixtures.js";
import { aivoTutorTrainingExampleSchema } from "./schema.js";

/**
 * Cross-language parity (CC-27): the Python twin
 * (ml/tests/test_sft_corpus_contract.py) generates this golden file from ITS
 * validator; this suite proves the TypeScript validator and the Zod schema
 * reach exactly the same verdicts, case for case.
 */
interface GoldenCase {
  name: string;
  example: AivoTutorTrainingExample;
  expectedCodes: string[];
}

const golden = JSON.parse(
  readFileSync(
    join(__dirname, "..", "schemas", "golden", "aivo-tutor-training-example.cases.json"),
    "utf8",
  ),
) as { contractVersion: string; cases: GoldenCase[] };

describe("golden parity with the Python twin", () => {
  it("pins the contract version and a non-trivial case set", () => {
    expect(golden.contractVersion).toBe("1.0.0");
    expect(golden.cases.length).toBeGreaterThanOrEqual(40);
  });

  it("the Python copy of the fixture is byte-equal to the TypeScript fixture", () => {
    const fixtureCase = golden.cases.find((c) => c.name === "fixture");
    expect(fixtureCase).toBeDefined();
    expect(fixtureCase!.example).toEqual(aivoTutorTrainingExampleFixture);
  });

  for (const goldenCase of golden.cases) {
    it(`validator agrees on: ${goldenCase.name}`, () => {
      const codes = [...new Set(validateAivoTutorTrainingExample(goldenCase.example).map((i) => i.code))].sort();
      expect(codes).toEqual([...goldenCase.expectedCodes].sort());
      expect(aivoTutorTrainingExampleSchema.safeParse(goldenCase.example).success).toBe(
        goldenCase.expectedCodes.length === 0,
      );
    });
  }
});
