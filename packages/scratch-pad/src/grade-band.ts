/**
 * Grade band → scratch pad age tier mapping.
 *
 * The platform's canonical per-grade band type is GradeBand in
 * @aivo/skill-graphs ("PRE_K" | "K" | "1" … "12" | "ADULT"). The scratch pad
 * registries gate on coarser tiers; this is the single mapping between them.
 */
import type { AgeTier } from "./types.js";

export function gradeBandToAgeTier(gradeBand: string | undefined | null): AgeTier {
  switch ((gradeBand ?? "").toUpperCase()) {
    case "PRE_K":
    case "K":
    case "1":
    case "2":
      return "K_2";
    case "3":
    case "4":
    case "5":
      return "3_5";
    case "6":
    case "7":
    case "8":
      return "6_8";
    case "9":
    case "10":
    case "11":
    case "12":
    case "ADULT":
      return "9_12";
    default:
      return "3_5";
  }
}
