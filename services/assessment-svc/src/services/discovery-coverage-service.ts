/**
 * The ONE async seam that turns a persisted Discovery bundle into its
 * `DiscoveryBundleCoverage` (contract §6): it loads the governed external
 * evidence (Speech SLP assessments) and the governed adult SEL observations
 * (structured therapist behavioral assessments, migration 0300), judges the
 * pinned snapshot against the blueprint, and runs the shared pure evaluator with
 * the REAL @aivo/scoring sufficiency rule. The start route, the respond route,
 * the pause route and the finalizer all go through here, so a bundle's coverage
 * is computed identically on every write and never drifts between them.
 */
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import { assessSnapshotCoverage } from "./baseline-bank-readiness.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 } from "./discovery-coverage-blueprint.js";
import { buildDiscoveryCoverage, type DiscoveryBundleState } from "./baseline-discovery-session.js";
import { loadSpeechExternalEvidence } from "./discovery-external-evidence.js";
import { loadSelAdultObservations, selCoverageObservations } from "./speech-sel-producer.js";
import type { BankSnapshot } from "./baseline-bank.js";

export interface ResolveBundleCoverageInput {
  learnerId: string;
  bundleId: string;
  snapshot: BankSnapshot;
  discovery: DiscoveryBundleState;
  gradeBand: string | null;
  finalized: boolean;
  evaluatedAt: string;
  estimator: "sgd" | "posterior";
}

/** Resolve a bundle's four-area coverage. `db` may be a transaction. */
export async function resolveBundleCoverage(
  db: any,
  input: ResolveBundleCoverageInput,
): Promise<DiscoveryBundleCoverage> {
  const bp = DISCOVERY_COVERAGE_BLUEPRINT_V1;
  const snapshotReport = assessSnapshotCoverage(input.snapshot, bp, { gradeBand: input.gradeBand });
  const externalEvidence = await loadSpeechExternalEvidence(db, input.learnerId);
  const adultObservations = selCoverageObservations(await loadSelAdultObservations(db, input.learnerId));
  return buildDiscoveryCoverage({
    discovery: input.discovery,
    bundleId: input.bundleId,
    snapshot: input.snapshot,
    bp,
    snapshotReport,
    barriers: [],
    externalEvidence,
    adultObservations,
    finalized: input.finalized,
    evaluatedAt: input.evaluatedAt,
    estimator: input.estimator,
  });
}
