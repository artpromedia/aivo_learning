/**
 * Baseline runner policy — ONE server-side decision, shared by every consumer.
 *
 * The legacy `/onboarding/baseline` flow is a four-question, CLIENT-SCORED quiz
 * (correctness lives in the browser bundle, the score is computed in the page and
 * POSTed as fact). It cannot measure ability: no subjects, no grade placement,
 * no adaptation, and a learner can read the answer key out of the JS. It exists
 * only as a dev/self-contained-topology tool.
 *
 * Before this module the "is legacy allowed?" rule was duplicated in the
 * baseline-config route and re-derived by two client pages, and the legacy page
 * itself had NO server guard at all — so in production it stayed directly
 * routable by URL even though nothing was supposed to route there. Centralising
 * it here means the page guard, the config probe and the tests cannot drift.
 *
 * Rule: the legacy runner is allowed ONLY outside production and staging.
 * Deployed environments get the server-authoritative adaptive baseline or an
 * honest error — never a silent downgrade to a client-scored quiz.
 */

/** Deployment environments where a client-scored baseline must never execute. */
const DEPLOYED_ENVS = new Set(["production", "staging"]);

/**
 * May the legacy client-scored baseline run in this environment?
 *
 * @param env - the resolved NODE_ENV. Defaults to process.env.NODE_ENV.
 *              An unset/unknown value is treated as non-deployed (dev/test).
 */
export function legacyBaselineAllowed(env: string | undefined = process.env.NODE_ENV): boolean {
  return !DEPLOYED_ENVS.has(String(env));
}
