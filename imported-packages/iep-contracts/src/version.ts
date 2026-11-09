/**
 * Contract-freeze identity for the canonical IEP platform V1 machine
 * contracts (docs/iep-platform/CANONICAL_OWNERSHIP.md).
 *
 * Freeze rules:
 * - After V1 is frozen, changes are ADDITIVE ONLY (new optional fields, new
 *   enum members appended at the end of a vocabulary). Removing or renaming a
 *   field, enum member, tool, action, or refusal code is a V2 event and
 *   requires compatibility adapters in iep-svc.
 * - Semantics are frozen, not storage: field names, enum vocabularies, id
 *   formats, and validation bounds are the contract; internal service storage
 *   may differ as long as the wire shape validates.
 * - The agent's ACTION and TOOL vocabularies are closed lists. A model output
 *   naming an action or tool outside these lists is a validation failure, not
 *   an extension point.
 */

/** Semantic version of the frozen contract set. Additive changes bump minor. */
export const IEP_CONTRACTS_VERSION = "1.0.0" as const;

/** Stable identifier used in manifests, receipts, and event envelopes. */
export const IEP_CONTRACTS_ID = "iep-contracts" as const;

/** Major version — consumers pin on this for compatibility routing. */
export const IEP_CONTRACTS_MAJOR = 1 as const;
