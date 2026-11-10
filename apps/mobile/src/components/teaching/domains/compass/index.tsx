import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { CompassStudioNative } from "./CompassStudioNative";

export const compassTeachingDomain = {
  kinds: ["compass_routine_sequence", "compass_plan_timeline", "compass_money_ledger", "compass_check_revise", "compass_sort_rules", "compass_safe_choice"] as readonly string[],
  Studio: CompassStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
