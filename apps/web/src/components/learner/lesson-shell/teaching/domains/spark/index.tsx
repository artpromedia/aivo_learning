import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { SparkStudio } from "./SparkStudio";

export const SPARK_KINDS = ["fair_test", "measurement_lab", "particle_matter", "reaction_ledger", "force_motion", "energy_bar", "wave_lab", "circuit_bench"] as const;

export const sparkTeachingDomain = {
  kinds: SPARK_KINDS,
  Studio: SparkStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
