import { sageTeachingDomain } from "./sage";
import { sparkTeachingDomain } from "./spark";
import { chronoTeachingDomain } from "./chrono";
import { atlasTeachingDomain } from "./atlas";
import { echoTeachingDomain } from "./echo";
import { harmonyTeachingDomain } from "./harmony";
import { pixelTeachingDomain } from "./pixel";
import { forgeTeachingDomain } from "./forge";
import { museTeachingDomain } from "./muse";
import { cadenceTeachingDomain } from "./cadence";
import { vigorTeachingDomain } from "./vigor";
import { linguaTeachingDomain } from "./lingua";
import { compassTeachingDomain } from "./compass";
import { novaTeachingDomain } from "./nova";
import type { TeachingStudioNativeProps } from "../../TeachingStudioNative";
import type * as React from "react";

export interface TeachingStudioDomain {
  kinds: readonly string[];
  Studio: React.ComponentType<TeachingStudioNativeProps>;
}

export const TEACHING_STUDIO_DOMAINS = [
  sageTeachingDomain, sparkTeachingDomain, chronoTeachingDomain, atlasTeachingDomain,
  echoTeachingDomain, harmonyTeachingDomain, pixelTeachingDomain, forgeTeachingDomain,
  museTeachingDomain, cadenceTeachingDomain, vigorTeachingDomain, linguaTeachingDomain,
  compassTeachingDomain, novaTeachingDomain,
] satisfies readonly TeachingStudioDomain[];

export function getTeachingStudioForKind(kind: string): React.ComponentType<TeachingStudioNativeProps> | null {
  return TEACHING_STUDIO_DOMAINS.find((domain) => domain.kinds.includes(kind))?.Studio ?? null;
}
