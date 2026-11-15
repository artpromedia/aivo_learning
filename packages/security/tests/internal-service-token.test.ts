import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  internalServiceToken,
  matchesInternalServiceToken,
  hasInternalServiceToken,
  internalServiceTokenCandidates,
  internalSenderSecret,
  isDeployedEnvironment,
} from "../src/internal-service-token.js";

const SAVED = {
  TOKEN: process.env.INTERNAL_SERVICE_TOKEN,
  KEY: process.env.INTERNAL_SERVICE_KEY,
  NODE_ENV: process.env.NODE_ENV,
  ENV: process.env.ENV,
};

function setEnv(env: { TOKEN?: string; KEY?: string; prod?: boolean }) {
  if (env.TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = env.TOKEN;
  if (env.KEY === undefined) delete process.env.INTERNAL_SERVICE_KEY;
  else process.env.INTERNAL_SERVICE_KEY = env.KEY;
  process.env.NODE_ENV = env.prod ? "production" : "test";
}

describe("internal-service-token", () => {
  beforeEach(() => setEnv({}));
  afterEach(() => {
    if (SAVED.TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = SAVED.TOKEN;
    if (SAVED.KEY === undefined) delete process.env.INTERNAL_SERVICE_KEY;
    else process.env.INTERNAL_SERVICE_KEY = SAVED.KEY;
    if (SAVED.NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = SAVED.NODE_ENV;
    if (SAVED.ENV === undefined) delete process.env.ENV;
    else process.env.ENV = SAVED.ENV;
  });

  it("sender prefers INTERNAL_SERVICE_TOKEN, then INTERNAL_SERVICE_KEY", () => {
    setEnv({ TOKEN: "tok", KEY: "key" });
    assert.equal(internalServiceToken(), "tok");
    setEnv({ KEY: "key" });
    assert.equal(internalServiceToken(), "key");
  });

  it("sender falls back to the dev token off-prod, empty in prod", () => {
    setEnv({});
    assert.equal(internalServiceToken(), "aivo-internal-dev-token");
    setEnv({ prod: true });
    assert.equal(internalServiceToken(), "");
  });

  it("receiver accepts either configured name with the same value", () => {
    setEnv({ TOKEN: "shared", prod: true });
    assert.equal(matchesInternalServiceToken("shared"), true);
    setEnv({ KEY: "shared", prod: true });
    assert.equal(matchesInternalServiceToken("shared"), true);
  });

  it("receiver fixes the cross-name footgun: a TOKEN-only deploy accepts the sender's value", () => {
    // identity-svc sends internalServiceToken(); billing/comms verify with the
    // matcher. With only INTERNAL_SERVICE_TOKEN set, both ends now agree.
    setEnv({ TOKEN: "only-token", prod: true });
    assert.equal(matchesInternalServiceToken(internalServiceToken()), true);
  });

  it("receiver accepts both legacy dev fallbacks off-prod", () => {
    setEnv({});
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), true);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-key"), true);
  });

  it("receiver rejects wrong/empty tokens and everything when unconfigured in prod", () => {
    setEnv({ TOKEN: "shared", prod: true });
    assert.equal(matchesInternalServiceToken("wrong"), false);
    assert.equal(matchesInternalServiceToken(""), false);
    assert.equal(matchesInternalServiceToken(undefined), false);
    setEnv({ prod: true });
    assert.equal(hasInternalServiceToken(), false);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), false);
    assert.equal(internalServiceTokenCandidates().length, 0);
  });

  // Deferred item X9: a deployed service (production OR staging) never sends
  // or accepts the public dev fallbacks; the old guard only covered production.
  it("staging is deployed: no dev fallback is sent or accepted", () => {
    setEnv({});
    process.env.NODE_ENV = "staging";
    assert.equal(internalServiceToken(), "");
    assert.equal(hasInternalServiceToken(), false);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), false);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-key"), false);
    process.env.NODE_ENV = "test";
    process.env.ENV = "staging";
    assert.equal(internalServiceToken(), "");
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), false);
  });

  it("isDeployedEnvironment reads NODE_ENV and ENV, any case", () => {
    for (const env of [
      { NODE_ENV: "production" },
      { NODE_ENV: "staging" },
      { NODE_ENV: " Production " },
      { ENV: "production" },
      { NODE_ENV: "development", ENV: "staging" },
    ]) {
      assert.equal(isDeployedEnvironment(env), true, JSON.stringify(env));
    }
    for (const env of [{}, { NODE_ENV: "test" }, { NODE_ENV: "development" }, { NODE_ENV: "" }]) {
      assert.equal(isDeployedEnvironment(env), false, JSON.stringify(env));
    }
  });

  it("internalSenderSecret sends the configured value, the dev value only locally, else nothing", () => {
    assert.equal(internalSenderSecret("INTERNAL_SERVICE_TOKEN", { INTERNAL_SERVICE_TOKEN: "tok" }), "tok");
    assert.equal(internalSenderSecret("INTERNAL_SERVICE_KEY", { INTERNAL_SERVICE_KEY: "key", NODE_ENV: "production" }), "key");
    // Each name keeps its own value: KEY never borrows TOKEN.
    assert.equal(internalSenderSecret("INTERNAL_SERVICE_KEY", { INTERNAL_SERVICE_TOKEN: "tok", NODE_ENV: "production" }), "");
    for (const env of [{}, { NODE_ENV: "test" }, { NODE_ENV: "development" }]) {
      assert.equal(internalSenderSecret("INTERNAL_SERVICE_TOKEN", env), "aivo-internal-dev-token");
      assert.equal(internalSenderSecret("INTERNAL_SERVICE_KEY", env), "aivo-internal-dev-key");
    }
    for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "staging" }, { ENV: "production" }, { NODE_ENV: "staging", INTERNAL_SERVICE_TOKEN: "" }]) {
      assert.equal(internalSenderSecret("INTERNAL_SERVICE_TOKEN", env), "", JSON.stringify(env));
      assert.equal(internalSenderSecret("INTERNAL_SERVICE_KEY", env), "", JSON.stringify(env));
    }
  });
});
