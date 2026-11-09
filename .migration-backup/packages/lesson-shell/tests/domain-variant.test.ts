import { describe, expect, it } from "vitest";
import { DOMAIN_TASK_GALLERY_FIXTURES } from "../../content-pack/src/pattern-gallery-fixtures.js";
import { DOMAIN_TASK_SCHEMAS, domainTaskSchema, type DomainTaskSchema } from "../src/domain-tasks.js";
import {
  AUDIO_FIRST_SCHEMAS,
  domainLevelForMode,
  domainSurfaceVariant,
  type DomainLevel,
} from "../src/workbench/domain-variant.js";

const registers = ["prek2", "g35", "g68", "g912"] as const;
const levels: DomainLevel[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

describe("domain surface variants", () => {
  it("produces a variant for every schema, register, and functioning level", () => {
    for (const schema of DOMAIN_TASK_SCHEMAS) {
      for (const register of registers) {
        for (const level of levels) {
          expect(domainSurfaceVariant(schema, register, level)).toMatchObject({ register, level });
        }
      }
    }
  });

  it("fails closed to supported when presentation is unknown", () => {
    expect(domainLevelForMode("safe_unknown")).toBe("SUPPORTED");
    const safeUnknown = domainSurfaceVariant(
      "SAGE-DEC@v1",
      "prek2",
      domainLevelForMode("safe_unknown"),
      { safeUnknown: true },
    );
    expect(safeUnknown.level).toBe("SUPPORTED");
    expect(safeUnknown.chunked).toBe(false);
    expect(domainSurfaceVariant("FRG-OUT@v1", "g35", "SUPPORTED").chunked).toBe(true);
  });

  it("enables audio-first only for listed schemas at prek2 and never for LING-R", () => {
    expect(AUDIO_FIRST_SCHEMAS).not.toContain("LING-R@v1");
    expect(domainSurfaceVariant("LING-R@v1", "prek2", "STANDARD").audioFirst).toBe(false);
    expect(domainSurfaceVariant("SAGE-DEC@v1", "prek2", "SUPPORTED").audioFirst).toBe(true);
    expect(domainSurfaceVariant("SAGE-DEC@v1", "g912", "STANDARD").audioFirst).toBe(false);
    expect(domainSurfaceVariant("unrecognized@v1", "prek2", "STANDARD").audioFirst).toBe(false);
  });

  it("validates every synthetic gallery task with the production payload schema", () => {
    expect(DOMAIN_TASK_GALLERY_FIXTURES).toHaveLength(DOMAIN_TASK_SCHEMAS.length);
    for (const fixture of DOMAIN_TASK_GALLERY_FIXTURES) {
      const task = fixture.step.domainTask;
      expect(domainTaskSchema(fixture.schema as DomainTaskSchema).safeParse(task).success).toBe(true);
    }
  });
});
