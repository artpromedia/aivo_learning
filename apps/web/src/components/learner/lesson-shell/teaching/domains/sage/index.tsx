import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { SageStudio } from "./SageStudio";
import { SAGE_KINDS } from "./sage-types";

export const sageTeachingDomain = {
  kinds: SAGE_KINDS,
  Studio: SageStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
