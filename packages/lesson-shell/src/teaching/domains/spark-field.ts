import { lifeKit } from "./spark-life.js";
import { inheritanceKit } from "./spark-inheritance.js";
import { ecologyKit } from "./spark-ecology.js";
import { geologyKit } from "./spark-geology.js";
import { skyKit } from "./spark-sky.js";
import { earthCycleKit } from "./spark-earth-cycle.js";
import type { FieldKind, FieldKit, FieldSpec } from "./spark-field-kit.js";

export type { FieldKind, FieldKit, FieldModel, FieldSpec, FieldState } from "./spark-field-kit.js";
export const FIELD_KINDS = ["life_process", "inheritance_lab", "food_web", "rock_record", "sky_model", "earth_cycle"] as const satisfies readonly FieldKind[];
export function fieldKitFor(kind: string): FieldKit | null {
  return ({ life_process: lifeKit, inheritance_lab: inheritanceKit, food_web: ecologyKit, rock_record: geologyKit, sky_model: skyKit, earth_cycle: earthCycleKit } as Record<string, FieldKit>)[kind] ?? null;
}
export interface FieldKindSpec extends FieldSpec { kind: FieldKind }
