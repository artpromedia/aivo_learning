/**
 * Contract-freeze identity for the AIVO Adaptive Intelligence Engine V1
 * machine contracts.
 *
 * Freeze rules (docs/aivo-intelligence-engine/parallel/CONTRACT_FREEZE_V1.md):
 * - After V1 is frozen, the core lane may make additive V1.x changes only.
 * - Breaking changes require V2 contracts plus compatibility adapters.
 * - The product lane must not edit this package directly; contract needs are
 *   recorded in docs/aivo-intelligence-engine/parallel/codex-to-claude-api-needs.md.
 *
 * Semantics are frozen, not implementation details: field names, enum
 * vocabularies, id formats, and validation bounds are the contract; internal
 * service storage may differ as long as the wire shape validates.
 */

/**
 * Semantic version of the frozen contract set. Additive changes bump minor.
 *
 * 1.8.0 (additive, learner support — docs/release/special-needs-fix/
 * COORDINATION.md, "Contracts"): LearnerSupportProfile (the multi-axis
 * profile that replaces the functioning ladder at runtime, decision D1),
 * THE rules `presentationFor`, `academicTargetFor` and `subjectsAndTutorsFor`,
 * the `support_context` generation block (SupportContext), TrialRecord,
 * AdultAlert, the closed vocabularies they use (communication modes, access
 * inputs, regulation triggers and supports, early communication stages,
 * content topics, reported categories, support tokens), and the learner
 * safety categories. `DomainPlacement` and the access-plan response modes
 * move here as their one definition; @aivo/pedagogy re-exports them
 * unchanged. The learner safety screen is learner-safety-route/2 (CC12): a
 * category on every routed result, one English and Spanish lexicon with
 * word boundaries shared with the Python copy through
 * fixtures/learner-safety-lexicon.json, replies that never claim an adult
 * was told, and crisis resources only from verified rows. Its result gains
 * fields and its replies change; the version 1 pattern and reply stay
 * exported, deprecated, until their last callers move. AdultAlert's reasons
 * include `need_help` and `pin_help`, which the learner surface already sent,
 * and its recipients include the school `counselor`, whom D14 tells about
 * suicide and self-harm in a school context.
 * Every 1.7.0 shape is unchanged.
 *
 * 1.7.0 (additive, BK-F3 placement areas — docs/assessment/four-area-discovery/
 * bk-f3-discovery-areas-design.md): family-learning-profile/2.1 = 2.0 plus
 * `placementAreas` (one row per reported subject: the five Discovery subjects
 * from their coverage, every other subject from its own placement or the
 * served bank's placement items), THE rule `derivePlacementAreas`, the
 * placement-area reasons and display groups, and `isFamilyViewVersion2x`
 * (a 2.x reader reads any 2.y as 2.0). The four Discovery areas, the 2.0
 * schema and every 1.6.0 shape are unchanged.
 *
 * 1.6.0 (additive, four-area Discovery baseline — implementation contract
 * §2, docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md):
 * DiscoveryBundleCoverage (exactly Math, ELA reading/writing, Speech, SEL)
 * with the ELA roll-up and single legacy-inference rule, SubjectMeasurement
 * + MeasurementClaim (honest precision), the typed Speech/SEL sections
 * (CommunicationProfile, SelProfile — no academic keys by type and at
 * runtime), family-learning-profile/2.0 + RoleScopedPlacementSummary with
 * the shared point rule, and SubjectInstructionalContext + its golden
 * corpus (the requested subject pinned through resolveDiscoverySubject).
 *
 * 1.5.0 (additive, Day-One Adaptive Intelligence Workstreams 1/3/4/8/9):
 * LearnerInteractionEventV2, LearnerSkillMemoryState,
 * LearnerMisconceptionHypothesis + MisconceptionRemediationRecipe,
 * GroundingReceipt, LanguageContext, StandardRef — on top of the 1.4.0
 * additions (instructional targets, holiday plans, curriculum authority,
 * brain state commands) that shipped on main first.
 */
export const CONTRACT_VERSION = "1.8.0" as const;

/** Stable identifier used in manifests, receipts, and event envelopes. */
export const CONTRACT_ID = "aivo-intelligence-contracts" as const;

/** Major version — consumers pin on this for compatibility routing. */
export const CONTRACT_MAJOR = 1 as const;
