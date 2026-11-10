import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { ForgeStudio } from "./ForgeStudio";

export const FORGE_KINDS = ["forge_design_cycle", "forge_structure", "forge_mechanism", "forge_circuit"] as const;

export const forgeTeachingDomain = {
  kinds: FORGE_KINDS,
  Studio: ForgeStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
