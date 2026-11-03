export const BAND_ACTIVITY_KINDS = [
  "fracline",
  "angle",
  "balance",
  "coordplot",
  "evidence",
  "funcgraph",
] as const;

export type BandActivityKind = (typeof BAND_ACTIVITY_KINDS)[number];
