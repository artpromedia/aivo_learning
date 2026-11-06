import type { ClientBandActivity } from "@aivo/content-pack/scene-client";

export type BandActivityKind = ClientBandActivity["kind"];

/**
 * Every band activity kind `BandActivityNative` renders. Keyed by the
 * canonical content-pack union, so a new kind fails typecheck here until it
 * has a native renderer (and a `case` in `BandActivityNative`).
 */
const NATIVE_BAND_ACTIVITY_KINDS: Record<BandActivityKind, true> = {
  mathlab: true,
  novaMath: true,
  fracline: true,
  angle: true,
  balance: true,
  coordplot: true,
  evidence: true,
  funcgraph: true,
  timeline: true,
  casefile: true,
  classify: true,
  mapgrid: true,
  datachart: true,
  flow: true,
  program: true,
  algoviz: true,
  fairtest: true,
  particles: true,
  atoms: true,
  forces: true,
  wave: true,
  circuit: true,
  linkdiagram: true,
  labeldiagram: true,
  design: true,
  lever: true,
  orbit: true,
  punnett: true,
  observe: true,
  compose: true,
  organizer: true,
  trace: true,
  soundbox: true,
  reader: true,
  annotate: true,
  listen: true,
  rehearse: true,
  converse: true,
};

export const BAND_ACTIVITY_KINDS = Object.keys(NATIVE_BAND_ACTIVITY_KINDS) as readonly BandActivityKind[];
