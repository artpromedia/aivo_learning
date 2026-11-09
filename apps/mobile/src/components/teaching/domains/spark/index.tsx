import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { SparkStudioNative } from "./SparkStudioNative";

export const SPARK_KINDS = ["fair_test", "measurement_lab"] as const;

export const sparkTeachingDomain = {
  kinds: SPARK_KINDS,
  Studio: SparkStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
