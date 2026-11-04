import { test } from "node:test";
import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as path from "node:path";
import * as os from "node:os";
import * as fs from "node:fs";
import * as jose from "jose";

/**
 * Verify-only key mode (red team 2026-11-04, SEC-2): a service that only
 * verifies tokens is configured with JWT_PUBLIC_KEY alone. initKeys must
 * accept that (in production too), verifyJWT must work, and signJWT must
 * refuse with a clear error instead of signing with anything.
 *
 * Each case runs in a child process so the module-level key state and
 * NODE_ENV are isolated, with a fresh empty JWT_KEY_DIR so no key file on
 * disk can stand in for the configured key.
 */

const builtIndexUrl = pathToFileURL(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js"),
).href;

const { publicKey: PUBLIC_PEM, privateKey: PRIVATE_PEM } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

async function signWith(privatePem: string, claims: Record<string, unknown>): Promise<string> {
  const key = await jose.importPKCS8(privatePem, "RS256");
  return new jose.SignJWT(claims)
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .setIssuer("aivo:identity-svc")
    .sign(key);
}

interface ChildResult {
  lines: string[];
  keyDirEntries: string[];
}

function runChild(script: string, env: Record<string, string | undefined>): ChildResult {
  const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), "aivo-jwt-verify-only-"));
  const childEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (typeof v === "string") childEnv[k] = v;
  delete childEnv.JWT_PRIVATE_KEY;
  delete childEnv.JWT_PUBLIC_KEY;
  delete childEnv.AIVO_JWT_AUDIENCE_MODE;
  childEnv.JWT_KEY_DIR = keyDir;
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete childEnv[k];
    else childEnv[k] = v;
  }
  try {
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      env: childEnv,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { lines: out.trim().split(/\r?\n/), keyDirEntries: fs.readdirSync(keyDir) };
  } finally {
    fs.rmSync(keyDir, { recursive: true, force: true });
  }
}

const childScript = (token: string, foreignToken: string) => `
  import { initKeys, verifyJWT, signJWT } from ${JSON.stringify(builtIndexUrl)};
  const out = (s) => console.log(s);
  try { await initKeys(); out("INIT:ok"); } catch (e) { out("INIT:threw:" + e.message); }
  try { const p = await verifyJWT(${JSON.stringify(token)}); out("VERIFY:" + p.sub); }
  catch (e) { out("VERIFY:threw:" + e.message); }
  try { await verifyJWT(${JSON.stringify(foreignToken)}); out("FOREIGN:accepted"); }
  catch (e) { out("FOREIGN:refused"); }
  try { await signJWT({ sub: "x", tenantId: "t", role: "PARENT" }); out("SIGN:signed"); }
  catch (e) { out("SIGN:threw:" + e.message); }
`;

async function scriptWithTokens(): Promise<string> {
  const token = await signWith(PRIVATE_PEM, { sub: "user-1", tenantId: "t1", role: "PARENT" });
  const other = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const foreign = await signWith(other.privateKey, { sub: "user-2", tenantId: "t1", role: "PARENT" });
  return childScript(token, foreign);
}

for (const nodeEnv of ["production", "development"]) {
  test(`JWT_PUBLIC_KEY alone is a verify-only configuration (NODE_ENV=${nodeEnv})`, async () => {
    const r = runChild(await scriptWithTokens(), {
      NODE_ENV: nodeEnv,
      JWT_PUBLIC_KEY: PUBLIC_PEM,
    });
    assert.ok(r.lines.includes("INIT:ok"), `initKeys must accept a public key alone: ${r.lines.join(" | ")}`);
    assert.ok(r.lines.includes("VERIFY:user-1"), `verifyJWT must work: ${r.lines.join(" | ")}`);
    assert.ok(r.lines.includes("FOREIGN:refused"), `a token from another key must fail: ${r.lines.join(" | ")}`);
    const sign = r.lines.find((l) => l.startsWith("SIGN:")) ?? "";
    assert.match(sign, /^SIGN:threw:.*signing key not configured: this service is verify-only/);
    assert.deepEqual(r.keyDirEntries, [], "verify-only mode must not generate or persist a keypair");
  });
}

test("signJWT in verify-only mode refuses even without an explicit initKeys call", async () => {
  const script = `
    import { signJWT } from ${JSON.stringify(builtIndexUrl)};
    try { await signJWT({ sub: "x" }); console.log("SIGN:signed"); }
    catch (e) { console.log("SIGN:threw:" + e.message); }
  `;
  const r = runChild(script, { NODE_ENV: "production", JWT_PUBLIC_KEY: PUBLIC_PEM });
  assert.match(r.lines.at(-1) ?? "", /^SIGN:threw:.*signing key not configured: this service is verify-only/);
  assert.deepEqual(r.keyDirEntries, []);
});

test("JWT_PRIVATE_KEY + JWT_PUBLIC_KEY still sign and verify", async () => {
  const script = `
    import { initKeys, verifyJWT, signJWT } from ${JSON.stringify(builtIndexUrl)};
    await initKeys();
    const t = await signJWT({ sub: "round-trip", tenantId: "t", role: "PARENT" });
    const p = await verifyJWT(t);
    console.log("ROUNDTRIP:" + p.sub);
  `;
  const r = runChild(script, {
    NODE_ENV: "production",
    JWT_PUBLIC_KEY: PUBLIC_PEM,
    JWT_PRIVATE_KEY: PRIVATE_PEM,
  });
  assert.equal(r.lines.at(-1), "ROUNDTRIP:round-trip");
});
