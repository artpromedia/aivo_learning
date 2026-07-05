/**
 * Grade band → scratch pad age tier mapping.
 *
 * The platform's canonical per-grade band type is GradeBand in
 * @aivo/skill-graphs ("PRE_K" | "K" | "1" … "12" | "ADULT"). The scratch pad
 * registries gate on coarser tiers; this is the single mapping between them.
 */
import type { AgeTier } from "./types.js";
export declare function gradeBandToAgeTier(gradeBand: string | undefined | null): AgeTier;
//# sourceMappingURL=grade-band.d.ts.map