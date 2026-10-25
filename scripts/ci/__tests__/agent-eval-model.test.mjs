import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { agentEvalModelErrors } from "../check-agent-eval-model.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "check-agent-eval-model.mjs");
const GATEWAY = "https://model-gateway.internal.example";

function run(env) {
  return spawnSync(process.execPath, [SCRIPT], {
    env: { PATH: process.env.PATH, ...env },
    encoding: "utf8",
  });
}

test("a non-aivo model fails the check with the explicit error", () => {
  for (const model of ["anthropic/claude-opus-5", "openai/gpt-5.5", "gemini/gemini-3.0-pro"]) {
    const res = run({ AGENT_EVAL_MODEL: model, AGENT_EVAL_GATEWAY_URL: GATEWAY });
    assert.equal(res.status, 1, model);
    assert.match(res.stderr, /agent certification must target the serving model/);
  }
});

test("an unset model fails closed (no Anthropic default)", () => {
  const res = run({ AGENT_EVAL_GATEWAY_URL: GATEWAY });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /AGENT_EVAL_MODEL is unset/);
});

test("never-serve AIVO ids fail", () => {
  assert.match(agentEvalModelErrors({ model: "aivo-reasoner", gatewayUrl: GATEWAY })[0], /adaptation_only/);
  assert.match(agentEvalModelErrors({ model: "aivo-educore", gatewayUrl: GATEWAY })[0], /offline/);
});

test("a missing gateway URL fails: certification needs gateway network access", () => {
  const res = run({ AGENT_EVAL_MODEL: "aivo-tutor" });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /network access to the self-hosted model gateway/);
});

test("the serving model with a gateway passes", () => {
  const res = run({ AGENT_EVAL_MODEL: "aivo-tutor", AGENT_EVAL_GATEWAY_URL: GATEWAY });
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(agentEvalModelErrors({ model: "aivo-tutor", gatewayUrl: GATEWAY }), []);
});
