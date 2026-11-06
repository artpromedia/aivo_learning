/**
 * Whole-learner (health & SEL) district policy — the server-side module
 * behind `docs/redesign/whole-learner-district-policy.md`:
 *
 *   vocab.ts          the shared vocabulary and wire shapes (client names win)
 *   floors.ts         the pure layered floor resolver + tighten-only check
 *   proposal.ts       pure district-proposal validation (typed client errors)
 *   consent-state.ts  pure parent/student consent evaluation (fail closed)
 *   read.ts           drizzle readers for the resolver and routes
 *   packs/            reviewed legal packs as draft data (never active)
 *
 * identity-svc (district policy routes, pack lifecycle), family-svc (parent
 * consents) and learning-svc (the BH-09 resolver) all evaluate the SAME rules
 * through this module; the web and mobile clients never compute a legal
 * outcome. The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL stays OFF.
 */
export * from "./vocab.js";
export * from "./floors.js";
export * from "./proposal.js";
export * from "./consent-state.js";
export * from "./read.js";
export * from "./packs/us-federal-baseline.js";
