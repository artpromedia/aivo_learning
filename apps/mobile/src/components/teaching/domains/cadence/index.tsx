import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { CadenceStudioNative } from "./CadenceStudioNative";
import { CADENCE_KINDS } from "./view-types";

export const cadenceTeachingDomain = {
  kinds: CADENCE_KINDS,
  Studio: CadenceStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
