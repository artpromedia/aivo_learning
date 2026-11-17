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
import { TEACHING_STUDIOS, type TeachingDomain } from "@aivo/lesson-shell/client";
import type * as React from "react";
import type { RegisteredStudioRendererKey } from "@aivo/tutor-surface-protocol";

export interface TeachingStudioDomain {
  kinds: readonly string[];
  Studio: React.ComponentType<TeachingStudioNativeProps>;
}

/** Each tutor's studio, keyed by the tutor that owns the segment's domain (TEACHING_STUDIOS). */
export const TEACHING_STUDIO_DOMAINS_BY_TUTOR = {
  sage: sageTeachingDomain, spark: sparkTeachingDomain, chrono: chronoTeachingDomain, atlas: atlasTeachingDomain,
  echo: echoTeachingDomain, harmony: harmonyTeachingDomain, pixel: pixelTeachingDomain, forge: forgeTeachingDomain,
  muse: museTeachingDomain, cadence: cadenceTeachingDomain, vigor: vigorTeachingDomain, lingua: linguaTeachingDomain,
  compass: compassTeachingDomain, nova: novaTeachingDomain,
} satisfies Record<RegisteredStudioRendererKey, TeachingStudioDomain>;

export const TEACHING_STUDIO_DOMAINS: readonly TeachingStudioDomain[] = Object.values(TEACHING_STUDIO_DOMAINS_BY_TUTOR);

/** The tutor that owns a validated segment domain; null for an unknown domain. */
export function teachingStudioOwner(domain: string): keyof typeof TEACHING_STUDIO_DOMAINS_BY_TUTOR | null {
  const tutor = Object.prototype.hasOwnProperty.call(TEACHING_STUDIOS, domain) ? TEACHING_STUDIOS[domain as TeachingDomain].tutor : null;
  return tutor && Object.prototype.hasOwnProperty.call(TEACHING_STUDIO_DOMAINS_BY_TUTOR, tutor) ? tutor as keyof typeof TEACHING_STUDIO_DOMAINS_BY_TUTOR : null;
}

/**
 * The studio for a segment: the renderer of the tutor that OWNS the segment's
 * domain, and only when that tutor implements the model kind. Kinds are not
 * unique across tutors (Sage and Echo both have `sentence_builder`), so the
 * kind alone never picks a renderer. Null ⇒ the host keeps its authored-chunk
 * recovery, never another subject's studio.
 */
export function getTeachingStudioForSegment(segment: { domain: string; model: { kind: string } }): React.ComponentType<TeachingStudioNativeProps> | null {
  const owner = teachingStudioOwner(segment.domain);
  const domain = owner ? TEACHING_STUDIO_DOMAINS_BY_TUTOR[owner] : null;
  return domain && domain.kinds.includes(segment.model.kind) ? domain.Studio : null;
}

/** The studio for a kind exactly one tutor implements; null for an unknown or shared kind. */
export function getTeachingStudioForKind(kind: string): React.ComponentType<TeachingStudioNativeProps> | null {
  const owners = TEACHING_STUDIO_DOMAINS.filter((domain) => domain.kinds.includes(kind));
  return owners.length === 1 ? owners[0]!.Studio : null;
}
