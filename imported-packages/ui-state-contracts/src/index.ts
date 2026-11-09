/**
 * @aivo/ui-state-contracts — per-surface UI state unions + the stable
 * identifier registry (design/e2e-state-contracts, docs 07 + 09).
 *
 * One vocabulary for web (`data-testid` + `data-state`), mobile (`testID`)
 * and the E2E suites: state is machine-readable, never display copy.
 * Relationship to @aivo/state-contract: that package names the 22 generic
 * states ANY surface can be in (loading.initial, perm.denied, …); this one
 * names the five journey surfaces' OWN lifecycles and their id grammar.
 * RecoveryKind stays with RecoveryCard/RecoveryState (parity-tested there).
 */
export * from "./lessonShell";
export * from "./tutors";
export * from "./invite";
export * from "./teacher";
export * from "./launch";
// IX01: the six frozen learner/parent wire payloads + fixtures.
export * from "./payloads";
