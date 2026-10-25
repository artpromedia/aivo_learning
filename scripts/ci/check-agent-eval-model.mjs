#!/usr/bin/env node
/**
 * B08 (G-106): agent certification must target the self-hosted serving model.
 *
 * AIVO serves only its own open-weight models through model-serving-svc, so a
 * release certified against a vendor model certifies nothing production
 * serves. Usage (CI):
 *
 *   AGENT_EVAL_MODEL=aivo-tutor AGENT_EVAL_GATEWAY_URL=https://... \
 *     node scripts/ci/check-agent-eval-model.mjs
 *
 * Exits 1 with an explicit error when the model is empty, not an aivo-* id,
 * or an id the serving ceilings never allow (aivo-reasoner: adaptation only;
 * aivo-educore: offline), or when no gateway URL is configured (certification
 * must run from a runner with network access to the self-hosted gateway).
 */

export const NEVER_SERVE = Object.freeze({
  "aivo-reasoner": "adaptation_only",
  "aivo-educore": "offline_not_servable",
});

const SERVING_MODEL_MESSAGE = "agent certification must target the serving model";

/** @returns {string[]} every reason the inputs cannot certify a release. */
export function agentEvalModelErrors({ model, gatewayUrl }) {
  const errors = [];
  const id = String(model ?? "").trim();
  if (!id) {
    errors.push(`${SERVING_MODEL_MESSAGE}: AGENT_EVAL_MODEL is unset (no default is assumed)`);
  } else if (!/^aivo-[a-z0-9][a-z0-9-]*$/.test(id)) {
    errors.push(`${SERVING_MODEL_MESSAGE}: '${id}' is not an aivo-* model id`);
  } else if (NEVER_SERVE[id]) {
    errors.push(`${SERVING_MODEL_MESSAGE}: '${id}' may never serve (${NEVER_SERVE[id]})`);
  }
  const url = String(gatewayUrl ?? "").trim();
  if (!url) {
    errors.push(
      "AGENT_EVAL_GATEWAY_URL is unset: certification must run from a runner with network access to the self-hosted model gateway",
    );
  } else if (!/^https?:\/\/[^\s/]+/.test(url)) {
    errors.push(`AGENT_EVAL_GATEWAY_URL '${url}' is not an http(s) URL`);
  }
  return errors;
}

function main() {
  const errors = agentEvalModelErrors({
    model: process.env.AGENT_EVAL_MODEL,
    gatewayUrl: process.env.AGENT_EVAL_GATEWAY_URL,
  });
  if (errors.length > 0) {
    for (const error of errors) console.error(`::error title=Agent certification model::${error}`);
    process.exit(1);
  }
  console.log(`agent certification targets ${process.env.AGENT_EVAL_MODEL.trim()}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
