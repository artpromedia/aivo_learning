import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AUDIENCE_MODE_ENV,
  BEARER_VERIFYING_SERVICES,
  CUSTOMER_PLANE_AUDIENCE,
  PLATFORM_PLANE_AUDIENCE,
  _resetAudienceWarnings,
  assertTokenAudience,
  audienceMode,
  bearerAudiences,
  serviceAudience,
} from "../src/audience.js";
import { _resetVerifyJWTWarnings, initKeys, signJWT, verifyJWT } from "../src/index.js";

/**
 * Token audience (red team 2026-11-04, SEC-2): one plane audience on user
 * tokens (aivo:customer / aivo:platform), aivo:<service> on tokens for one
 * callee, and per-service accepted lists from bearerAudiences().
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

const TUTOR = bearerAudiences("tutor-svc");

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

const PLATFORM_CONSOLE = Object.entries(BEARER_VERIFYING_SERVICES)
  .filter(([, p]) => p.platformConsole)
  .map(([svc]) => svc)
  .sort();
const NOT_ON_CONSOLE = Object.entries(BEARER_VERIFYING_SERVICES)
  .filter(([, p]) => !p.platformConsole)
  .map(([svc]) => svc)
  .sort();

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

describe("plane audiences", () => {
  it("are aivo:customer and aivo:platform", () => {
    assert.equal(CUSTOMER_PLANE_AUDIENCE, "aivo:customer");
    assert.equal(PLATFORM_PLANE_AUDIENCE, "aivo:platform");
  });
});

describe("bearerAudiences", () => {
  it("is own audience + customer plane + platform plane for a console service", () => {
    assert.deepEqual([...bearerAudiences("tutor-svc")], [
      "aivo:tutor-svc",
      CUSTOMER_PLANE_AUDIENCE,
      PLATFORM_PLANE_AUDIENCE,
    ]);
    assert.deepEqual([...bearerAudiences("identity-svc")], [
      "aivo:identity-svc",
      CUSTOMER_PLANE_AUDIENCE,
      PLATFORM_PLANE_AUDIENCE,
    ]);
  });

  it("is own audience + customer plane for a service the console does not call", () => {
    assert.deepEqual([...bearerAudiences("research-svc")], ["aivo:research-svc", CUSTOMER_PLANE_AUDIENCE]);
    assert.deepEqual([...bearerAudiences("brain-svc")], ["aivo:brain-svc", CUSTOMER_PLANE_AUDIENCE]);
  });

  it("refuses a service that is not in the map", () => {
    assert.throws(() => bearerAudiences("unknown-svc"), /not in BEARER_VERIFYING_SERVICES/);
    assert.throws(() => bearerAudiences("constructor"), /not in BEARER_VERIFYING_SERVICES/);
  });

  it("returns frozen lists and a frozen map", () => {
    assert.ok(Object.isFrozen(bearerAudiences("tutor-svc")));
    assert.ok(Object.isFrozen(BEARER_VERIFYING_SERVICES));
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
  it("passes when aud contains any accepted audience", () => {
    assertTokenAudience("aivo:tutor-svc", "aivo:tutor-svc", "enforce");
    assertTokenAudience(CUSTOMER_PLANE_AUDIENCE, TUTOR, "enforce");
    assertTokenAudience(PLATFORM_PLANE_AUDIENCE, TUTOR, "enforce");
    assertTokenAudience(["aivo:other-svc", CUSTOMER_PLANE_AUDIENCE], TUTOR, "enforce");
  });

  it("refuses a present audience that contains none of the accepted ones", () => {
    for (const mode of ["accept", "enforce"] as const) {
      assert.throws(() => assertTokenAudience("aivo:web", TUTOR, mode), /includes none of/);
      assert.throws(() => assertTokenAudience(["aivo:billing-svc"], TUTOR, mode), /includes none of/);
      assert.throws(() => assertTokenAudience([], TUTOR, mode), /includes none of/);
      assert.throws(() => assertTokenAudience("", TUTOR, mode), /includes none of/);
    }
  });

  it("refuses a malformed audience claim", () => {
    assert.throws(() => assertTokenAudience(7, TUTOR, "accept"), /malformed/);
    assert.throws(() => assertTokenAudience([CUSTOMER_PLANE_AUDIENCE, 7], TUTOR, "accept"), /malformed/);
    assert.throws(() => assertTokenAudience({ aud: CUSTOMER_PLANE_AUDIENCE }, TUTOR, "accept"), /malformed/);
  });

  it("refuses an empty expected audience", () => {
    assert.throws(() => assertTokenAudience(CUSTOMER_PLANE_AUDIENCE, "", "accept"), /non-empty/);
    assert.throws(() => assertTokenAudience(CUSTOMER_PLANE_AUDIENCE, [], "accept"), /non-empty/);
    assert.throws(() => assertTokenAudience(CUSTOMER_PLANE_AUDIENCE, ["aivo:customer", " "], "accept"), /non-empty/);
  });
});

describe("verifyJWT audience option", () => {
  afterEach(() => _resetVerifyJWTWarnings());

  it("accepts a customer-plane token at every verifying service (enforce mode)", async () => {
    const t = await token({ aud: CUSTOMER_PLANE_AUDIENCE });
    await withMode("enforce", async () => {
      for (const svc of Object.keys(BEARER_VERIFYING_SERVICES)) {
        assert.equal((await verifyJWT(t, { audience: bearerAudiences(svc) })).sub, "u1", svc);
      }
    });
  });

  it("refuses a platform-plane token at every service the console does not call", async () => {
    assert.ok(NOT_ON_CONSOLE.length > 5);
    const t = await token({ aud: PLATFORM_PLANE_AUDIENCE, role: "PLATFORM_ADMIN" });
    for (const mode of ["enforce", "accept"]) {
      await withMode(mode, async () => {
        for (const svc of NOT_ON_CONSOLE) {
          await assert.rejects(verifyJWT(t, { audience: bearerAudiences(svc) }), /includes none of/, svc);
        }
      });
    }
  });

  it("accepts a platform-plane token at the services the console calls", async () => {
    const t = await token({ aud: PLATFORM_PLANE_AUDIENCE, role: "PLATFORM_ADMIN" });
    await withMode("enforce", async () => {
      for (const svc of PLATFORM_CONSOLE) {
        assert.equal((await verifyJWT(t, { audience: bearerAudiences(svc) })).sub, "u1", svc);
      }
    });
  });

  it("refuses a token minted for another service and accepts one minted for this one", async () => {
    const forBilling = await token({ aud: serviceAudience("billing-svc") });
    const forTutor = await token({ aud: serviceAudience("tutor-svc") });
    for (const mode of ["accept", "enforce"]) {
      await withMode(mode, async () => {
        await assert.rejects(verifyJWT(forBilling, { audience: TUTOR }), /includes none of/);
        assert.equal((await verifyJWT(forTutor, { audience: TUTOR })).sub, "u1");
      });
    }
  });

  it("accepts a single string audience option", async () => {
    const t = await token({ aud: "aivo:tutor-svc" });
    assert.equal((await verifyJWT(t, { audience: "aivo:tutor-svc" })).sub, "u1");
    await assert.rejects(verifyJWT(t, { audience: "aivo:billing-svc" }), /includes none of/);
  });

  it("accepts a token without aud in accept mode (the default)", async () => {
    const t = await token();
    await withMode(undefined, async () => {
      assert.equal((await verifyJWT(t, { audience: TUTOR })).sub, "u1");
    });
    await withMode("accept", async () => {
      assert.equal((await verifyJWT(t, { audience: TUTOR })).sub, "u1");
    });
  });

  it("refuses a token without aud in enforce mode", async () => {
    const t = await token();
    await withMode("enforce", () =>
      assert.rejects(verifyJWT(t, { audience: TUTOR }), /token has no audience/),
    );
  });

  it("checks the audience before the token-family policy is applied", async () => {
    // A step-up grant carries no aud: with an audience required in enforce
    // mode it is refused for the audience, and without one for its family.
    const t = await token({ purpose: "step-up", token_use: "step_up" });
    await withMode("enforce", () => assert.rejects(verifyJWT(t, { audience: TUTOR }), /no audience/));
    await withMode("accept", () => assert.rejects(verifyJWT(t, { audience: TUTOR }), /not an access token/));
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
      await verifyJWT(t, { audience: TUTOR });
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

// ── The map is derived from the code ───────────────────────────────────────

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
  /\.tsx?$/.test(f) && !f.endsWith(".d.ts") && !/\.(test|spec)\.tsx?$/.test(f);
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

/**
 * The services apps/platform-admin calls: every `<NAME>_SVC_URL` peer it
 * reads (NAME lower-cased, `_` → `-`, plus `-svc`) and every `service:
 * "<svc>"` entry of its support-view proxy.
 */
function servicesThePlatformConsoleCalls(): Set<string> {
  const called = new Set<string>();
  for (const file of listFiles(path.join(REPO_ROOT, "apps", "platform-admin", "src"), isTsSource)) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/\b([A-Z][A-Z_]*)_SVC_URL\b/g)) {
      called.add(`${m[1].toLowerCase().replace(/_/g, "-")}-svc`);
    }
    for (const m of text.matchAll(/\bservice:\s*"([a-z0-9-]+-svc)"/g)) called.add(m[1]);
  }
  return called;
}

describe("BEARER_VERIFYING_SERVICES", () => {
  it("names every service that verifies user bearer tokens", () => {
    const verifying = servicesThatVerifyBearers();
    assert.ok(verifying.size > 10, `scan found too few services (${verifying.size}); is REPO_ROOT right?`);
    const missing = [...verifying]
      .filter(([svc]) => !Object.prototype.hasOwnProperty.call(BEARER_VERIFYING_SERVICES, svc))
      .map(([svc, file]) => `${svc} (verifies bearers in ${file})`);
    assert.deepEqual(missing, [], "add these services to BEARER_VERIFYING_SERVICES");
  });

  it("names no service that does not exist or does not verify bearers", () => {
    const verifying = servicesThatVerifyBearers();
    const extra = Object.keys(BEARER_VERIFYING_SERVICES).filter((svc) => !verifying.has(svc));
    assert.deepEqual(extra, []);
  });

  it("marks exactly the verifying services the platform admin console calls", () => {
    const verifying = servicesThatVerifyBearers();
    const called = [...servicesThePlatformConsoleCalls()].filter((svc) => verifying.has(svc)).sort();
    assert.ok(called.length > 5, `scan found too few console peers (${called.length})`);
    assert.deepEqual(PLATFORM_CONSOLE, called);
  });
});

// ── Every bearer verifyJWT call in services/ passes an audience ────────────

/**
 * Files whose bearer verification is changed by the service-to-service
 * identity work (SEC-2 step 3), which owns them. Each must pass
 * `{ audience: BEARER_AUDIENCE }` once that lands; remove the entry then.
 */
// Both tenant helpers pass an audience since the service-identity change;
// nothing is exempt from the guard any more.
const AUDIENCE_PENDING_OTHER_CHANGE = new Set<string>([]);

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

  it("take BEARER_AUDIENCE from bearerAudiences(<own service dir>)", () => {
    const wrong: string[] = [];
    const servicesDir = path.join(REPO_ROOT, "services");
    for (const svc of fs.readdirSync(servicesDir).sort()) {
      const lib = path.join(servicesDir, svc, "src", "lib", "bearer-audience.ts");
      if (!fs.existsSync(lib)) continue;
      const text = fs.readFileSync(lib, "utf8");
      if (!text.includes(`export const BEARER_AUDIENCE = bearerAudiences("${svc}");`)) wrong.push(svc);
    }
    assert.deepEqual(wrong, []);
  });

  it("Python verifiers accept the same audiences as bearerAudiences()", () => {
    const checked: string[] = [];
    const servicesDir = path.join(REPO_ROOT, "services");
    for (const svc of fs.readdirSync(servicesDir).sort()) {
      const files = listFiles(path.join(servicesDir, svc, "src"), (f) => f.endsWith("token_audience.py"));
      for (const file of files) {
        const text = fs.readFileSync(file, "utf8");
        const consts = new Map<string, string>();
        for (const m of text.matchAll(/^([A-Z_]+) = "([^"]+)"$/gm)) consts.set(m[1], m[2]);
        const tuple = /^ACCEPTED_AUDIENCES[^=]*=\s*\(([^)]*)\)/m.exec(text);
        assert.ok(tuple, `${file}: ACCEPTED_AUDIENCES not found`);
        const accepted = tuple[1]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name) => consts.get(name) ?? name.replace(/^"|"$/g, ""));
        assert.deepEqual(accepted, [...bearerAudiences(svc)], file);
        checked.push(svc);
      }
    }
    assert.deepEqual(checked.sort(), ["ai-svc", "brain-svc", "curriculum-svc", "mastery-svc"]);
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
