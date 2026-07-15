/**
 * Starter content packs — one per catalog tutor.
 *
 * These are reviewed, floor-compliant packs that give every tutor enough
 * validated activities to drive `planSession()` end-to-end; deeper packs
 * are published through the admin-svc content-cms behind the same publish
 * floor and take precedence via `defaultContentPackRefs` (see
 * `routes/tutorSession.ts`).
 *
 * Each pack:
 *   - declares the same `Subject` / skill-graph the matching tutor does
 *   - has activities at multiple difficulty tiers (intro/core/stretch)
 *     so retrieval, scaffolding, and stretch selection all have material
 *   - serves all FIVE functioning levels (STANDARD, SUPPORTED, LOW_VERBAL,
 *     NON_VERBAL, PRE_SYMBOLIC) — enforced by `validateAuthoredPackFloor`
 *   - carries a code-reviewed review block whose contentDigest is computed
 *     at module load (`sealAuthoredPack`), so any content drift fails boot
 *   - is validated at module load via `assertStarterPacksValid` (both the
 *     structural validator AND the publish floor) so a regression fails
 *     the tutor-svc build instead of failing at request time
 *
 * The plan route falls back to this map when no `contentPack` is supplied
 * in the request body and no authored seeded pack clears the floor (see
 * `routes/tutorSession.ts`).
 */
import type { TutorKey } from "@aivo/brand";
import {
  validateAuthoredPackFloor,
  validateContentPack,
  type ContentPack,
  type ContentPackIssue,
} from "@aivo/content-pack";

import { atlasStarterPack } from "./atlas.pack.js";
import { cadenceStarterPack } from "./cadence.pack.js";
import { chronoStarterPack } from "./chrono.pack.js";
import { compassStarterPack } from "./compass.pack.js";
import { echoStarterPack } from "./echo.pack.js";
import { forgeStarterPack } from "./forge.pack.js";
import { harmonyStarterPack } from "./harmony.pack.js";
import { linguaStarterPack } from "./lingua.pack.js";
import { museStarterPack } from "./muse.pack.js";
import { novaStarterPack } from "./nova.pack.js";
import { pixelStarterPack } from "./pixel.pack.js";
import { sageStarterPack } from "./sage.pack.js";
import { sparkStarterPack } from "./spark.pack.js";
import { vigorStarterPack } from "./vigor.pack.js";

/** Every catalog tutor → its starter `ContentPack`. */
export const STARTER_CONTENT_PACKS: Readonly<Record<TutorKey, ContentPack>> = {
  nova: novaStarterPack,
  sage: sageStarterPack,
  spark: sparkStarterPack,
  chrono: chronoStarterPack,
  pixel: pixelStarterPack,
  echo: echoStarterPack,
  harmony: harmonyStarterPack,
  atlas: atlasStarterPack,
  cadence: cadenceStarterPack,
  vigor: vigorStarterPack,
  lingua: linguaStarterPack,
  forge: forgeStarterPack,
  compass: compassStarterPack,
  muse: museStarterPack,
};

/** Look up the starter pack for a given tutor key. Returns `undefined`
 *  for unknown keys (defensive — type checker normally catches this). */
export function getStarterContentPack(key: string): ContentPack | undefined {
  return (STARTER_CONTENT_PACKS as Record<string, ContentPack>)[key];
}

function formatIssues(issues: ContentPackIssue[]): string {
  return issues
    .map((i) => `[${i.code}${i.refId ? ` ${i.refId}` : ""}] ${i.detail}`)
    .join("\n  ");
}

/**
 * Run validation on every starter pack — BOTH the structural validator and
 * the authored publish floor (review/digest chain, skill-graph membership,
 * asset checksums, five-level coverage). Throws on the first invalid pack
 * so the host (tests, server boot) fails fast.
 */
export function assertStarterPacksValid(): void {
  for (const [key, pack] of Object.entries(STARTER_CONTENT_PACKS)) {
    const structural = validateContentPack(pack);
    if (structural.length > 0) {
      throw new Error(
        `Starter content pack for tutor "${key}" failed validation:\n  ${formatIssues(structural)}`,
      );
    }
    const floor = validateAuthoredPackFloor(pack);
    if (floor.length > 0) {
      throw new Error(
        `Starter content pack for tutor "${key}" failed the authored publish floor:\n  ${formatIssues(floor)}`,
      );
    }
  }
}
