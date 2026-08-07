/**
 * Pure SVG chart geometry — delegated to the SHARED implementation in
 * @aivo/admin-contracts (one math, two visual surfaces; see the shared
 * module for docs). Re-exported here so every existing platform import
 * path keeps working unchanged.
 */
export {
  niceCeil,
  linePoints,
  linePath,
  areaPath,
  polar,
  donutArcs,
  bars,
  clampPct,
} from "@aivo/admin-contracts";
export type { Pt, DonutArc, BarRect } from "@aivo/admin-contracts";
