import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { CadenceStudio } from "./CadenceStudio";
import { CADENCE_KINDS } from "./view-types";

export const cadenceTeachingDomain = {
  kinds: CADENCE_KINDS,
  Studio: CadenceStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
