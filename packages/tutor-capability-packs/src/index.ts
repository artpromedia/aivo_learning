/**
 * @aivo/tutor-capability-packs — the adapter that closes C2C-001 / B1.
 *
 * The product plane authored its domain catalogue
 * (`@aivo/content-pack` → DOMAIN_EXPERIENCE_CAPABILITIES) deliberately NOT
 * shaped as the shared contract, holding the adapter until the frozen
 * `TutorCapabilityPack` was available to consume. It now is. This package
 * is that adapter and nothing more: it projects the product catalogue into
 * frozen-contract packs, consuming `@aivo/aivo-intelligence-contracts`
 * read-only and never restating it.
 *
 * What the adapter refuses to do is the important part:
 *
 *  - it emits ONLY capability kinds the product catalogue can actually
 *    evidence (lesson-delivery, homework-support, explainer). The other
 *    contract kinds — assessment-probe, baseline-assessment,
 *    rubric-feedback, goal-tracking — are CORE-plane capabilities whose
 *    readiness must come from core read models; fabricating them from
 *    product metadata would claim knowledge the catalogue does not have.
 *  - the product's 13-state display readiness maps onto the contract's
 *    machine vocabulary through an explicit table, and the ORIGINAL product
 *    state always survives in `reasonCodes` as `product:<STATE>` — the
 *    projection is lossy in shape, never in information.
 *  - response modes are mapped only where the frozen vocabulary has the
 *    same word. The product's `mouse` (pointer hardware), `screen-reader`
 *    (an access layer over keyboard semantics) and `partner-assisted`
 *    (attribution, not input — invariant: co-view/assisted presentation is
 *    who acted, not how) have no contract twin and are NOT smuggled in
 *    under approximate names.
 */

export {
  buildTutorCapabilityPacks,
  buildPackForTutor,
  CONTRACT_READINESS_BY_PRODUCT_STATE,
  mapProductReadiness,
  mapProductResponseModes,
  mapProductGradeBand,
  PACK_VERSION,
} from "./build-packs.js";
export { validatePackCatalogue } from "./validate.js";
export type { PackBuildOptions } from "./build-packs.js";
