/**
 * Connector registry — the closed set of implemented source adapters.
 * A connector row whose sourceId has no registered adapter cannot run
 * (typed failure), and the registry parity test pins that every
 * registered adapter's kind is a contract CONNECTOR_KINDS member.
 */
import type { CurriculumSourceConnector } from "../types.js";
import { CcssConnector } from "./ccss.js";
import { GbNationalCurriculumConnector } from "./gb-nc.js";
import { AeMoeConnector, NgNerdcConnector } from "./pdf-publication.js";
import { StateStandardsConnector, US_TX_TEA } from "./us-state-standards.js";

const CONNECTORS: ReadonlyArray<() => CurriculumSourceConnector> = [
  () => new CcssConnector(),
  () => new GbNationalCurriculumConnector(),
  () => new NgNerdcConnector(),
  () => new AeMoeConnector(),
  // BX10: Texas is registered so a us-tx-tea row yields a visible
  // `blocked: source_terms_not_cleared` receipt — its CC-23 card is awaiting
  // review. The synthetic US-ZZ fixture connector is NEVER registered here.
  () => new StateStandardsConnector(US_TX_TEA),
];

let cache: Map<string, CurriculumSourceConnector> | null = null;

function registry(): Map<string, CurriculumSourceConnector> {
  if (cache === null) {
    cache = new Map();
    for (const make of CONNECTORS) {
      const c = make();
      if (cache.has(c.sourceId)) {
        throw new Error(`duplicate connector sourceId: ${c.sourceId}`);
      }
      cache.set(c.sourceId, c);
    }
  }
  return cache;
}

/** The adapter for a sourceId, or null (callers must treat null as terminal). */
export function connectorForSource(sourceId: string): CurriculumSourceConnector | null {
  return registry().get(sourceId) ?? null;
}

/** All registered sourceIds (coverage reporting + parity tests). */
export function registeredSourceIds(): string[] {
  return [...registry().keys()].sort();
}
