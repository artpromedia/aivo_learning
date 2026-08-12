/**
 * Contract identity for the Global Curriculum Authority Synchronization
 * source contract.
 *
 * The descriptor shape defined by this package is shared between:
 *   - the connector engine (@aivo/curriculum-sync) that executes syncs,
 *   - identity-svc's platform sync administration APIs,
 *   - the durable `curriculum_source_connectors.descriptor` column, and
 *   - the JSON Schema artifacts under `schemas/` for non-TS consumers.
 *
 * Freeze rules follow the house convention (@aivo/aivo-intelligence-contracts):
 * additive changes bump minor; breaking changes require a major bump plus
 * compatibility adapters. Field names, vocabularies and validation bounds are
 * the contract.
 */

/** Semantic version of the source-descriptor contract. */
export const CURRICULUM_SOURCE_CONTRACT_VERSION = "1.0.0" as const;

/** Stable identifier used in receipts, events and audit records. */
export const CURRICULUM_SOURCE_CONTRACT_ID = "curriculum-source-contract" as const;

/** Major version — consumers pin on this for compatibility routing. */
export const CURRICULUM_SOURCE_CONTRACT_MAJOR = 1 as const;
