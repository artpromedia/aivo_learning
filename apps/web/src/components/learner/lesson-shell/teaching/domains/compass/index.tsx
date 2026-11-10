import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { CompassStudio } from "./CompassStudio";

export const compassTeachingDomain = {
  kinds: ["compass_routine_sequence", "compass_plan_timeline", "compass_money_ledger", "compass_check_revise", "compass_sort_rules", "compass_safe_choice"] as readonly string[],
  Studio: CompassStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
