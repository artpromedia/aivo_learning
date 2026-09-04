/**
 * Pedagogy pack registry — one versioned `TutorPedagogyPack` per canonical
 * tutor (14-Tutor Agentic Completeness).
 *
 * The registry replaces the persona-only agent context: planning binds the
 * pack wholesale (taxonomy, ladder, transfer rules, register ladder), and
 * every turn carries a compact rendered slice of it. The registry test
 * asserts exactly 14 packs, each passing the frozen contract validator
 * against its tutor's DECLARED grade bands — a pack that covers less than
 * the catalog claims is a CI failure, not a runtime surprise.
 */
import type { TutorKey } from "@aivo/brand";
import {
  validateTutorPedagogyPack,
  type TutorAgentContractIssue,
  type TutorPedagogyPack,
} from "@aivo/aivo-intelligence-contracts";
import { TUTOR_REGISTRY } from "../../modes/registry.js";

import { novaPedagogyPack } from "./nova.pedagogy.js";
import { sagePedagogyPack } from "./sage.pedagogy.js";
import { sparkPedagogyPack } from "./spark.pedagogy.js";
import { chronoPedagogyPack } from "./chrono.pedagogy.js";
import { pixelPedagogyPack } from "./pixel.pedagogy.js";
import { echoPedagogyPack } from "./echo.pedagogy.js";
import { harmonyPedagogyPack } from "./harmony.pedagogy.js";
import { atlasPedagogyPack } from "./atlas.pedagogy.js";
import { cadencePedagogyPack } from "./cadence.pedagogy.js";
import { vigorPedagogyPack } from "./vigor.pedagogy.js";
import { linguaPedagogyPack } from "./lingua.pedagogy.js";
import { forgePedagogyPack } from "./forge.pedagogy.js";
import { compassPedagogyPack } from "./compass.pedagogy.js";
import { musePedagogyPack } from "./muse.pedagogy.js";

/** Every canonical tutor → its versioned pedagogy pack. */
export const TUTOR_PEDAGOGY_PACKS: Readonly<Record<TutorKey, TutorPedagogyPack>> = {
  nova: novaPedagogyPack,
  sage: sagePedagogyPack,
  spark: sparkPedagogyPack,
  chrono: chronoPedagogyPack,
  pixel: pixelPedagogyPack,
  echo: echoPedagogyPack,
  harmony: harmonyPedagogyPack,
  atlas: atlasPedagogyPack,
  cadence: cadencePedagogyPack,
  vigor: vigorPedagogyPack,
  lingua: linguaPedagogyPack,
  forge: forgePedagogyPack,
  compass: compassPedagogyPack,
  muse: musePedagogyPack,
};

export function getPedagogyPack(tutorKey: string): TutorPedagogyPack | undefined {
  return (TUTOR_PEDAGOGY_PACKS as Record<string, TutorPedagogyPack>)[tutorKey];
}

/**
 * Validate every pack against its tutor's declared grade bands. Empty =
 * acceptable. Shared by boot and tests so a pack that cannot be proven
 * valid never serves.
 */
export function validateAllPedagogyPacks(): Array<
  { tutorKey: string } & TutorAgentContractIssue
> {
  const issues: Array<{ tutorKey: string } & TutorAgentContractIssue> = [];
  for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY)) {
    const pack = getPedagogyPack(tutorKey);
    if (!pack) {
      issues.push({
        tutorKey,
        code: "missing_pedagogy_pack",
        detail: `no pedagogy pack registered for "${tutorKey}"`,
      });
      continue;
    }
    if (pack.tutorKey !== tutorKey) {
      issues.push({
        tutorKey,
        code: "pack_key_mismatch",
        detail: `pack declares "${pack.tutorKey}" under registry key "${tutorKey}"`,
      });
    }
    for (const issue of validateTutorPedagogyPack(pack, def.gradeBands)) {
      issues.push({ tutorKey, ...issue });
    }
  }
  return issues;
}
