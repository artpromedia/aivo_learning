import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { SparkStudio } from "./SparkStudio";

export const SPARK_KINDS = ["fair_test", "measurement_lab", "particle_matter", "reaction_ledger", "force_motion", "energy_bar", "wave_lab", "circuit_bench", "life_process", "inheritance_lab", "food_web", "rock_record", "sky_model", "earth_cycle"] as const;

export const sparkTeachingDomain = {
  kinds: SPARK_KINDS,
  Studio: SparkStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
