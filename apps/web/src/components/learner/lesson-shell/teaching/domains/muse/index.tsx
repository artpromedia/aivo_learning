import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { MuseStudio } from "./MuseStudio";

export const museTeachingDomain = {
  kinds: ["composition_canvas", "color_lab"] as readonly string[],
  Studio: MuseStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
