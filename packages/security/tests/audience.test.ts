import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AUDIENCE_MODE_ENV,
  CUSTOMER_ACCESS_AUDIENCES,
  PLATFORM_ACCESS_AUDIENCES,
  PLATFORM_ADMIN_AUDIENCE,
  WEB_AUDIENCE,
  _resetAudienceWarnings,
  assertTokenAudience,
  audienceMode,
  serviceAudience,
} from "../src/audience.js";
import { _resetVerifyJWTWarnings, initKeys, signJWT, verifyJWT } from "../src/index.js";

/**
 * Token audience (red team 2026-11-04, SEC-2).
 *
 * Built by tsconfig.test.json to dist-test/tests/audience.test.js, so the
 * repository root is four directories up.
 */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

// Keys come from the environment so this file never touches the shared
// development key dir.
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
process.env.JWT_PUBLIC_KEY = publicKey;
process.env.JWT_PRIVATE_KEY = privateKey;

const ME = serviceAudience("tutor-svc");

async function token(extra: Record<string, unknown> = {}): Promise<string> {
  await initKeys();
  return signJWT({ sub: "u1", tenantId: "t1", role: "PARENT", token_use: "access", ...extra }, "5m");
}

function withMode<T>(mode: string | undefined, fn: () => Promise<T>): Promise<T> {
  const prev = process.env[AUDIENCE_MODE_ENV];
  if (mode === undefined) delete process.env[AUDIENCE_MODE_ENV];
  else process.env[AUDIENCE_MODE_ENV] = mode;
  return fn().finally(() => {
    if (prev === undefined) delete process.env[AUDIENCE_MODE_ENV];
    else process.env[AUDIENCE_MODE_ENV] = prev;
  });
}

describe("serviceAudience", () => {
  it("names a service as aivo:<service dir>", () => {
    assert.equal(serviceAudience("tutor-svc"), "aivo:tutor-svc");
    assert.equal(serviceAudience("identity-svc"), "aivo:identity-svc");
  });

  it("refuses values that are not service names", () => {
    for (const bad of ["", " ", "Tutor-Svc", "tutor/svc", "aivo:tutor-svc", "-svc"]) {
      assert.throws(() => serviceAudience(bad), /not a service name/, `expected refusal for "${bad}"`);
    }
  });
});

describe("audienceMode", () => {
  beforeEach(() => _resetAudienceWarnings());

  it("defaults to accept", () => {
    assert.equal(audienceMode({}), "accept");
    assert.equal(audienceMode({ [AUDIENCE_MODE_ENV]: "" }), "accept");
    assert.equal(audienceMode({ [AUDIENCE_MODE_ENV]: "accept" }), "accept");
  });

  it("reads enforce", () => {
    assert.equal(audienceMode({ [AUDIENCE_MODE_ENV]: "enforce" }), "enforce");
    assert.equal(audienceMode({ [AUDIENCE_MODE_ENV]: " ENFORCE " }), "enforce");
  });

  it("treats an unknown value as enforce (fail closed)", () => {
    const warn = console.warn;
    const seen: unknown[] = [];
    console.warn = (...a: unknown[]) => void seen.push(a);
    try {
      assert.equal(audienceMode({ [AUDIENCE_MODE_ENV]: "enforced" }), "enforce");
      assert.equal(audienceMode({ [AUDIENCE_MODE_ENV]: "off" }), "enforce");
    } finally {
      console.warn = warn;
    }
    assert.equal(seen.length, 1, "the unknown-mode warning is printed once");
  });
});

describe("assertTokenAudience", () => {
  it("accepts a string or array audience that includes the expected value", () => {
    assertTokenAudience(ME, ME, "enforce");
    assertTokenAudience([WEB_AUDIENCE, ME], ME, "enforce");
  });

  it("refuses a present audience that does not include the expected value", () => {
    for (const mode of ["accept", "enforce"] as const) {
      assert.throws(() => assertTokenAudience("aivo:web", ME, mode), /does not include/);
      assert.throws(() => assertTokenAudience(["aivo:web"], ME, mode), /does not include/);
      assert.throws(() => assertTokenAudience([], ME, mode), /does not include/);
      assert.throws(() => assertTokenAudience("", ME, mode), /does not include/);
    }
  });

  it("refuses a malformed audience claim", () => {
    assert.throws(() => assertTokenAudience(7, ME, "accept"), /malformed/);
    assert.throws(() => assertTokenAudience([ME, 7], ME, "accept"), /malformed/);
    assert.throws(() => assertTokenAudience({ aud: ME }, ME, "accept"), /malformed/);
  });

  it("refuses an empty expected audience", () => {
    assert.throws(() => assertTokenAudience(ME, "", "accept"), /non-empty/);
  });
});

describe("verifyJWT audience option", () => {
  afterEach(() => _resetVerifyJWTWarnings());

  it("refuses a token whose aud names another service (accept mode)", async () => {
    const t = await token({ aud: serviceAudience("billing-svc") });
    await withMode(undefined, () =>
      assert.rejects(verifyJWT(t, { audience: ME }), /does not include "aivo:tutor-svc"/),
    );
  });

  it("refuses a token whose aud list does not include the service (both modes)", async () => {
    const t = await token({ aud: [WEB_AUDIENCE, serviceAudience("billing-svc")] });
    for (const mode of ["accept", "enforce"]) {
      await withMode(mode, () => assert.rejects(verifyJWT(t, { audience: ME }), /does not include/));
    }
  });

  it("accepts a token whose aud includes the service", async () => {
    const single = await token({ aud: ME });
    const list = await token({ aud: [...CUSTOMER_ACCESS_AUDIENCES] });
    for (const mode of ["accept", "enforce"]) {
      await withMode(mode, async () => {
        assert.equal((await verifyJWT(single, { audience: ME })).sub, "u1");
        assert.equal((await verifyJWT(list, { audience: ME })).sub, "u1");
      });
    }
  });

  it("accepts a token without aud in accept mode (the default)", async () => {
    const t = await token();
    await withMode(undefined, async () => {
      assert.equal((await verifyJWT(t, { audience: ME })).sub, "u1");
    });
    await withMode("accept", async () => {
      assert.equal((await verifyJWT(t, { audience: ME })).sub, "u1");
    });
  });

  it("refuses a token without aud in enforce mode", async () => {
    const t = await token();
    await withMode("enforce", () =>
      assert.rejects(verifyJWT(t, { audience: ME }), /token has no audience/),
    );
  });

  it("checks the audience before the token-family policy is applied", async () => {
    // A step-up grant carries no aud: with an audience required in enforce
    // mode it is refused for the audience, and without one for its family.
    const t = await token({ purpose: "step-up", token_use: "step_up" });
    await withMode("enforce", () => assert.rejects(verifyJWT(t, { audience: ME }), /no audience/));
    await withMode("accept", () => assert.rejects(verifyJWT(t, { audience: ME }), /not an access token/));
  });

  it("does not check the audience when the option is omitted", async () => {
    const t = await token({ aud: serviceAudience("billing-svc") });
    await withMode("enforce", async () => {
      assert.equal((await verifyJWT(t)).sub, "u1");
    });
  });

  it("warns once in production when an access token is verified without an audience", async () => {
    const t = await token();
    const prevEnv = process.env.NODE_ENV;
    const warn = console.warn;
    const seen: string[] = [];
    console.warn = (...a: unknown[]) => void seen.push(a.map(String).join(" "));
    try {
      process.env.NODE_ENV = "production";
      await verifyJWT(t);
      await verifyJWT(t);
      await verifyJWT(t, { audience: ME });
      await verifyJWT(await token({ purpose: "mfa" }), { tokenUse: "exchange" });
    } finally {
      console.warn = warn;
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
    }
    const missing = seen.filter((s) => s.includes("without an audience"));
    assert.equal(missing.length, 1, `expected one warning, got: ${JSON.stringify(seen)}`);
  });

  it("does not warn outside production", async () => {
    const t = await token();
    const prevEnv = process.env.NODE_ENV;
    const warn = console.warn;
    const seen: string[] = [];
    console.warn = (...a: unknown[]) => void seen.push(a.map(String).join(" "));
    try {
      process.env.NODE_ENV = "development";
      await verifyJWT(t);
    } finally {
      console.warn = warn;
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
    }
    assert.equal(seen.filter((s) => s.includes("without an audience")).length, 0);
  });
});

// ── The audience list is derived from the code ─────────────────────────────

function listFiles(dir: string, keep: (file: string) => boolean, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "__tests__" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, keep, out);
    else if (keep(full)) out.push(full);
  }
  return out;
}

const isTsSource = (f: string) =>
  f.endsWith(".ts") && !f.endsWith(".d.ts") && !/\.(test|spec)\.ts$/.test(f);
const isPySource = (f: string) => f.endsWith(".py") && !/(^|\/)test_[^/]*\.py$/.test(f);

/** Calls that verify an identity-svc user bearer token. */
const TS_BEARER_VERIFIERS = [
  /(?<![\w.])verifyJWT\s*(?:<[^()]*?>)?\s*\(/, // direct
  /\.verifyJWT\s*(?:<[^()]*?>)?\s*\(/, // dynamically imported module
  /\bregisterEnterpriseAuthHook\s*\(/, // @aivo/enterprise-core hook (calls verifyJWT)
  /\bregisterActiveRoleHook\s*\(/, // @aivo/security active-role hook (calls verifyJWT)
];

/** The service directories under services/ that verify user bearers. */
function servicesThatVerifyBearers(): Map<string, string> {
  const found = new Map<string, string>();
  const servicesDir = path.join(REPO_ROOT, "services");
  for (const svc of fs.readdirSync(servicesDir).sort()) {
    const src = path.join(servicesDir, svc, "src");
    for (const file of listFiles(src, isTsSource)) {
      const text = fs.readFileSync(file, "utf8");
      if (TS_BEARER_VERIFIERS.some((re) => re.test(text))) {
        found.set(svc, path.relative(REPO_ROOT, file));
        break;
      }
    }
    if (found.has(svc)) continue;
    // Python mirrors of verifyJWT (PyJWT decode against the identity-svc issuer).
    for (const file of listFiles(src, isPySource)) {
      const text = fs.readFileSync(file, "utf8");
      if (/\b(?:py)?jwt\.decode\s*\(/.test(text) && text.includes("aivo:identity-svc")) {
        found.set(svc, path.relative(REPO_ROOT, file));
        break;
      }
    }
  }
  return found;
}

describe("CUSTOMER_ACCESS_AUDIENCES", () => {
  it("includes the web app", () => {
    assert.ok(CUSTOMER_ACCESS_AUDIENCES.includes(WEB_AUDIENCE));
  });

  it("names every service that verifies user bearer tokens", () => {
    const verifying = servicesThatVerifyBearers();
    assert.ok(verifying.size > 10, `scan found too few services (${verifying.size}); is REPO_ROOT right?`);
    const missing = [...verifying]
      .filter(([svc]) => !CUSTOMER_ACCESS_AUDIENCES.includes(serviceAudience(svc)))
      .map(([svc, file]) => `${serviceAudience(svc)} (verifies bearers in ${file})`);
    assert.deepEqual(missing, [], "add these audiences to CUSTOMER_ACCESS_AUDIENCES");
  });

  it("names no service that does not exist or does not verify bearers", () => {
    const verifying = servicesThatVerifyBearers();
    const extra = CUSTOMER_ACCESS_AUDIENCES.filter(
      (aud) => aud !== WEB_AUDIENCE && !verifying.has(aud.slice("aivo:".length)),
    );
    assert.deepEqual(extra, []);
  });

  it("has no duplicates and is frozen", () => {
    assert.equal(new Set(CUSTOMER_ACCESS_AUDIENCES).size, CUSTOMER_ACCESS_AUDIENCES.length);
    assert.ok(Object.isFrozen(CUSTOMER_ACCESS_AUDIENCES));
  });

  it("platform tokens carry every customer audience plus the platform console", () => {
    for (const aud of CUSTOMER_ACCESS_AUDIENCES) assert.ok(PLATFORM_ACCESS_AUDIENCES.includes(aud));
    assert.ok(PLATFORM_ACCESS_AUDIENCES.includes(PLATFORM_ADMIN_AUDIENCE));
    assert.ok(!CUSTOMER_ACCESS_AUDIENCES.includes(PLATFORM_ADMIN_AUDIENCE));
  });
});

// ── Every bearer verifyJWT call in services/ passes its service audience ──

/**
 * Files whose bearer verification is changed by the service-to-service
 * identity work (SEC-2 step 3), which owns them. Each must pass
 * `{ audience: BEARER_AUDIENCE }` once that lands; remove the entry then.
 */
const AUDIENCE_PENDING_OTHER_CHANGE = new Set([
  "services/learning-svc/src/lib/tenant.ts",
  "services/tutor-svc/src/lib/tenant.ts",
]);

/** Each verifyJWT call in `text` with its argument text. */
function verifyCalls(text: string): string[] {
  const calls: string[] = [];
  const re = /(?<![\w])verifyJWT\s*(?:<[^()]*?>)?\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < text.length && depth > 0) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")") depth--;
      i++;
    }
    calls.push(text.slice(m.index, i));
  }
  return calls;
}

describe("service verifyJWT call sites", () => {
  it("pass an audience on every bearer verification", () => {
    const offenders: string[] = [];
    const servicesDir = path.join(REPO_ROOT, "services");
    for (const svc of fs.readdirSync(servicesDir).sort()) {
      for (const file of listFiles(path.join(servicesDir, svc, "src"), isTsSource)) {
        const rel = path.relative(REPO_ROOT, file).split(path.sep).join("/");
        if (AUDIENCE_PENDING_OTHER_CHANGE.has(rel)) continue;
        for (const call of verifyCalls(fs.readFileSync(file, "utf8"))) {
          if (/tokenUse:\s*"exchange"/.test(call)) continue; // purpose-carrying exchange token
          if (!/\baudience\s*:/.test(call)) offenders.push(`${rel}: ${call.replace(/\s+/g, " ")}`);
        }
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("use their own service directory as the audience", () => {
    const wrong: string[] = [];
    const servicesDir = path.join(REPO_ROOT, "services");
    for (const svc of fs.readdirSync(servicesDir).sort()) {
      const lib = path.join(servicesDir, svc, "src", "lib", "bearer-audience.ts");
      if (!fs.existsSync(lib)) continue;
      const text = fs.readFileSync(lib, "utf8");
      if (!text.includes(`serviceAudience("${svc}")`)) wrong.push(svc);
    }
    assert.deepEqual(wrong, []);
  });
});

describe("@aivo/security/audience subpath", () => {
  it("is exported from package.json", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "packages", "security", "package.json"), "utf8"),
    ) as { exports: Record<string, { import?: string; types?: string }> };
    assert.equal(pkg.exports["./audience"]?.import, "./dist/audience.js");
    assert.equal(pkg.exports["./audience"]?.types, "./dist/audience.d.ts");
  });
});
