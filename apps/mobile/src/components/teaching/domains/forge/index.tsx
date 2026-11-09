import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { ForgeStudioNative } from "./ForgeStudioNative";

export const FORGE_KINDS = ["forge_design_cycle", "forge_structure", "forge_mechanism", "forge_circuit"] as const;

export const forgeTeachingDomain = {
  kinds: FORGE_KINDS,
  Studio: ForgeStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
