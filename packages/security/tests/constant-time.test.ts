/**
 * Constant-time secret comparison (red team 2026-11-04, SEC-2).
 *
 * `===`, `!==` and Array.includes on a secret return at the first differing
 * byte. The shared helpers hash both sides to a fixed-length SHA-256 digest
 * and compare with crypto.timingSafeEqual, over EVERY candidate, so neither
 * the position of the first difference, the length of the guess, nor which
 * candidate matched changes the work done.
 *
 * Synthetic values only.
 */
import { describe, it, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { timingSafeEqualAny, timingSafeEqualString } from "../src/timing-safe.js";
import {
  internalServiceTokenCandidates,
  matchesInternalServiceToken,
  matchesLegacyInternalSecret,
} from "../src/internal-service-token.js";

const SAVED = {
  TOKEN: process.env.INTERNAL_SERVICE_TOKEN,
  KEY: process.env.INTERNAL_SERVICE_KEY,
  NODE_ENV: process.env.NODE_ENV,
};

function restore() {
  const put = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
  put("INTERNAL_SERVICE_TOKEN", SAVED.TOKEN);
  put("INTERNAL_SERVICE_KEY", SAVED.KEY);
  put("NODE_ENV", SAVED.NODE_ENV);
}

/** Count node:crypto timingSafeEqual calls made while `fn` runs. */
function countTimingSafeEqualCalls(fn: () => void): number {
  const spy = mock.method(crypto, "timingSafeEqual");
  syncBuiltinESMExports();
  try {
    fn();
    return spy.mock.callCount();
  } finally {
    spy.mock.restore();
    syncBuiltinESMExports();
  }
}

describe("timingSafeEqualString", () => {
  it("matches equal non-empty strings only", () => {
    assert.equal(timingSafeEqualString("secret", "secret"), true);
    assert.equal(timingSafeEqualString("secret", "secreT"), false);
    assert.equal(timingSafeEqualString("secret", "secret-longer"), false);
    assert.equal(timingSafeEqualString("secret-longer", "secret"), false);
    assert.equal(timingSafeEqualString("", ""), false);
    assert.equal(timingSafeEqualString("x", ""), false);
    assert.equal(timingSafeEqualString("", "x"), false);
    assert.equal(timingSafeEqualString(undefined, undefined), false);
    assert.equal(timingSafeEqualString(null, null), false);
    assert.equal(timingSafeEqualString(["secret"], "secret"), false);
    assert.equal(timingSafeEqualString("secret", undefined), false);
    assert.equal(timingSafeEqualString(42, "42"), false);
  });

  it("compares fixed-length digests, so a length difference does not throw or short-circuit", () => {
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(timingSafeEqualString("a", "a-much-longer-secret"), false)), 1);
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(timingSafeEqualString("a-much-longer-guess", "a"), false)), 1);
  });

  it("does the same work whether the guess is right, wrong at the first byte or wrong at the last", () => {
    const secret = "synthetic-shared-secret-0123456789";
    for (const guess of [secret, `X${secret.slice(1)}`, `${secret.slice(0, -1)}X`]) {
      assert.equal(countTimingSafeEqualCalls(() => timingSafeEqualString(guess, secret)), 1, guess);
    }
  });

  it("distinguishes multi-byte strings that share a UTF-16 length", () => {
    assert.equal(timingSafeEqualString("sécret", "sécret"), true);
    assert.equal(timingSafeEqualString("sécret", "sècret"), false);
  });
});

describe("timingSafeEqualAny", () => {
  it("checks every candidate", () => {
    assert.equal(timingSafeEqualAny("b", ["a", "b", "c"]), true);
    assert.equal(timingSafeEqualAny("z", ["a", "b", "c"]), false);
    assert.equal(timingSafeEqualAny("", ["", "a"]), false);
    assert.equal(timingSafeEqualAny("a", []), false);
    assert.equal(timingSafeEqualAny(undefined, ["a"]), false);
    // A first-candidate match still compares the rest.
    assert.equal(countTimingSafeEqualCalls(() => timingSafeEqualAny("a", ["a", "b", "c"])), 3);
    assert.equal(countTimingSafeEqualCalls(() => timingSafeEqualAny("c", ["a", "b", "c"])), 3);
    assert.equal(countTimingSafeEqualCalls(() => timingSafeEqualAny("z", ["a", "b", "c"])), 3);
  });

  it("skips empty and non-string candidates instead of matching them", () => {
    assert.equal(timingSafeEqualAny("a", ["", undefined, null, 7, "a"]), true);
    assert.equal(countTimingSafeEqualCalls(() => timingSafeEqualAny("a", ["", undefined, null, 7, "a"])), 1);
  });
});

describe("matchesInternalServiceToken (constant time, same accepted values)", () => {
  afterEach(restore);

  it("compares against every candidate in constant time", () => {
    process.env.NODE_ENV = "production";
    process.env.INTERNAL_SERVICE_TOKEN = "tok";
    process.env.INTERNAL_SERVICE_KEY = "key";
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesInternalServiceToken("tok"), true)), 2);
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesInternalServiceToken("key"), true)), 2);
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesInternalServiceToken("nope"), false)), 2);
  });

  it("allows the correct token and denies wrong and wrong-length tokens", () => {
    process.env.NODE_ENV = "production";
    process.env.INTERNAL_SERVICE_TOKEN = "synthetic-internal-token-abcdef";
    delete process.env.INTERNAL_SERVICE_KEY;
    assert.equal(matchesInternalServiceToken("synthetic-internal-token-abcdef"), true);
    assert.equal(matchesInternalServiceToken("synthetic-internal-token-abcdeX"), false); // same length
    assert.equal(matchesInternalServiceToken("synthetic-internal-token"), false); // shorter
    assert.equal(matchesInternalServiceToken("synthetic-internal-token-abcdef-more"), false); // longer
    assert.equal(matchesInternalServiceToken(""), false);
    assert.equal(matchesInternalServiceToken(undefined), false);
    assert.equal(matchesInternalServiceToken(["synthetic-internal-token-abcdef"]), false);
  });

  it("accepts exactly the candidate set it accepted before", () => {
    // Production: only configured values; the public dev fallbacks are refused.
    process.env.NODE_ENV = "production";
    process.env.INTERNAL_SERVICE_TOKEN = "tok";
    delete process.env.INTERNAL_SERVICE_KEY;
    assert.deepEqual(internalServiceTokenCandidates(), ["tok"]);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), false);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-key"), false);
    // Production with nothing configured: nothing matches, not even "".
    delete process.env.INTERNAL_SERVICE_TOKEN;
    assert.deepEqual(internalServiceTokenCandidates(), []);
    assert.equal(matchesInternalServiceToken(""), false);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), false);
    // Development/test: the dev fallbacks still work.
    process.env.NODE_ENV = "test";
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-token"), true);
    assert.equal(matchesInternalServiceToken("aivo-internal-dev-key"), true);
  });
});

describe("matchesLegacyInternalSecret (one exact value, constant time)", () => {
  it("keeps one exact value and never matches an unconfigured secret", () => {
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesLegacyInternalSecret("k", "k"), true)), 1);
    assert.equal(matchesLegacyInternalSecret("k", "other"), false);
    assert.equal(matchesLegacyInternalSecret("k", "kk"), false);
    assert.equal(matchesLegacyInternalSecret("kk", "k"), false);
    assert.equal(matchesLegacyInternalSecret("", ""), false);
    assert.equal(matchesLegacyInternalSecret("k", ""), false);
    assert.equal(matchesLegacyInternalSecret("k", undefined), false);
    assert.equal(matchesLegacyInternalSecret("k", null), false);
    assert.equal(matchesLegacyInternalSecret(undefined, "k"), false);
    assert.equal(matchesLegacyInternalSecret(["k"], "k"), false);
  });

  it("is not widened by the environment: only the value passed in is accepted", () => {
    process.env.NODE_ENV = "test";
    process.env.INTERNAL_SERVICE_TOKEN = "configured-token";
    try {
      assert.equal(matchesLegacyInternalSecret("configured-token", "route-specific"), false);
      assert.equal(matchesLegacyInternalSecret("aivo-internal-dev-token", "route-specific"), false);
      assert.equal(matchesLegacyInternalSecret("route-specific", "route-specific"), true);
    } finally {
      restore();
    }
  });
});

describe("package wiring", () => {
  it("exports the helpers from the root and the side-effect-free subpath", async () => {
    const { readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const { existsSync } = await import("node:fs");
    // dist-test/tests/<file>.js at run time, tests/<file>.ts in the source tree.
    const here = fileURLToPath(new URL(".", import.meta.url));
    const root = [`${here}../..`, `${here}..`].find((dir) => existsSync(`${dir}/package.json`) && existsSync(`${dir}/src/index.ts`));
    assert.ok(root, "package root located");
    const pkg = JSON.parse(readFileSync(`${root}/package.json`, "utf8"));
    assert.deepEqual(pkg.exports["./internal-service-token"], {
      types: "./dist/internal-service-token.d.ts",
      import: "./dist/internal-service-token.js",
    });
    const index = readFileSync(`${root}/src/index.ts`, "utf8");
    assert.match(index, /export \* from "\.\/timing-safe\.js";/);
    assert.match(index, /export \* from "\.\/internal-service-token\.js";/);
    // The subpath must stay free of the root index's key-loading imports.
    for (const file of ["internal-service-token.ts", "timing-safe.ts"]) {
      const src = readFileSync(`${root}/src/${file}`, "utf8");
      const imports = [...src.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]);
      for (const spec of imports) {
        assert.ok(spec === "node:crypto" || spec === "./timing-safe.js", `${file} imports ${spec}`);
      }
    }
  });
});
