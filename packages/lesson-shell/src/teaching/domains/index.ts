import { sageTeachingDomain } from "./sage.js";
import { sparkTeachingDomain } from "./spark.js";
import { chronoTeachingDomain } from "./chrono.js";
import { atlasTeachingDomain } from "./atlas.js";
import { echoTeachingDomain } from "./echo.js";
import { harmonyTeachingDomain } from "./harmony.js";
import { pixelTeachingDomain } from "./pixel.js";
import { forgeTeachingDomain } from "./forge.js";
import { museTeachingDomain } from "./muse.js";
import { cadenceTeachingDomain } from "./cadence.js";
import { vigorTeachingDomain } from "./vigor.js";
import { linguaTeachingDomain } from "./lingua.js";
import { compassTeachingDomain } from "./compass.js";
import { novaTeachingDomain } from "./nova.js";
import type { TeachingDomainModule, TeachingTutor } from "./types.js";

export * from "./types.js";

export const TEACHING_DOMAIN_MODULES = [
  sageTeachingDomain, sparkTeachingDomain, chronoTeachingDomain, atlasTeachingDomain,
  echoTeachingDomain, harmonyTeachingDomain, pixelTeachingDomain, forgeTeachingDomain,
  museTeachingDomain, cadenceTeachingDomain, vigorTeachingDomain, linguaTeachingDomain,
  compassTeachingDomain, novaTeachingDomain,
] as const satisfies readonly TeachingDomainModule[];

export const TEACHING_DOMAIN_REGISTRY: Readonly<Record<string, TeachingDomainModule>> =
  Object.fromEntries(TEACHING_DOMAIN_MODULES.map((module) => [module.tutor, module]));

export function getTeachingDomain(tutor: string): TeachingDomainModule | undefined {
  return TEACHING_DOMAIN_REGISTRY[tutor];
}

export function getTeachingDomainModelSchemas(): readonly import("zod").ZodTypeAny[] {
  return TEACHING_DOMAIN_MODULES.flatMap((module) => [...module.modelSchemas]);
}

export function isTeachingTutor(value: string): value is TeachingTutor {
  return Object.hasOwn(TEACHING_DOMAIN_REGISTRY, value);
}
