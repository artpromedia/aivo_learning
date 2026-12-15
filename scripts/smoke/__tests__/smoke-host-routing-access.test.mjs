/**
 * smoke-host-routing-access.test.mjs: the Cloudflare Access handling of
 * scripts/smoke/smoke-host-routing.sh for hosts listed in
 * ci/components.json hostRoutingAccessGated (admin.aivolearning.com). Run with:
 *
 *   node --test scripts/smoke/__tests__/smoke-host-routing-access.test.mjs
 *
 * No network: a fake `curl` placed first on PATH answers every request from a
 * per-test route table and records each call's argv and the config it read
 * from stdin (-K -). That proves:
 *   - a gated host with no service token FAILS, naming
 *     PLATFORM_GATE_CF_ACCESS_CLIENT_ID / _SECRET (never a silent pass);
 *   - a gated host whose token Access refuses (302 to the Access login) FAILS
 *     with "stopped at the Cloudflare Access login";
 *   - a gated host refused with a 403 and no redirect FAILS with its status
 *     and the secrets named, and every other check still runs;
 *   - any answer without a Location header where one is read (live host,
 *     canonical redirect, path redirect) is reported with its status, and the
 *     summary is printed: the script never ends without a message;
 *   - with an accepted token the host must still answer 200 with HSTS;
 *   - the token reaches curl only through the stdin config, never argv;
 *   - ungated hosts are probed without the token.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const SCRIPT = path.join(REPO_ROOT, "scripts", "smoke", "smoke-host-routing.sh");

const contractSrc = readFileSync(path.join(REPO_ROOT, "packages", "mobile-store-contract", "src", "index.ts"), "utf8");
const tsConst = (name, src) => {
  const m = src.match(new RegExp(`^export const ${name} = "([^"]+)"`, "m"));
  if (!m) throw new Error(`cannot parse ${name} from contract source`);
  return m[1];
};
const IOS_BUNDLE_ID = tsConst("IOS_BUNDLE_IDENTIFIER", contractSrc);
const ANDROID_PACKAGE = tsConst("ANDROID_PACKAGE_NAME", contractSrc);
const APP_LINKS_HOST = tsConst("APP_LINKS_HOST", contractSrc);

const TOKEN_ID = "test-client-id.access";
const TOKEN_SECRET = "test-client-secret-value";
const GATED = "admin.example.test";
const OPEN = "app.example.test";

const scratch = mkdtempSync(path.join(tmpdir(), "smoke-host-routing-access-"));
const binDir = path.join(scratch, "bin");
const routesFile = path.join(scratch, "routes.json");
const callsFile = path.join(scratch, "calls.jsonl");
const componentsFile = path.join(scratch, "components.json");

// Fake curl: supports the flags smoke-host-routing.sh uses.
const fakeCurl = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
let url = "", hdr = "", out = "", fmt = "", method = "GET", readCfg = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "-D") hdr = args[++i];
  else if (a === "-o") out = args[++i];
  else if (a === "-w") fmt = args[++i];
  else if (a === "-X") method = args[++i];
  else if (a === "-K") { readCfg = args[++i] === "-"; }
  else if (a === "--max-time" || a === "--resolve") i++;
  else if (/^https?:\\/\\//.test(a)) url = a;
}
const cfg = readCfg ? fs.readFileSync(0, "utf8") : "";
const headers = {};
for (const m of cfg.matchAll(/^header = "([^:]+): (.*)"$/gm)) headers[m[1].toLowerCase()] = m[2];
fs.appendFileSync(${JSON.stringify(callsFile)}, JSON.stringify({ argv: args, cfg, url, method }) + "\\n");
const routes = JSON.parse(fs.readFileSync(${JSON.stringify(routesFile)}, "utf8"));
let r = routes[method + " " + url] || routes[url] || { status: 404, headers: {}, body: "not found" };
if (r.requireAccess) {
  const ok = headers["cf-access-client-id"] === r.requireAccess.id && headers["cf-access-client-secret"] === r.requireAccess.secret;
  if (!ok) r = { status: 302, headers: { location: "https://team.cloudflareaccess.com/cdn-cgi/access/login/x" }, body: "" };
}
const head = "HTTP/2 " + r.status + "\\r\\n" + Object.entries(r.headers || {}).map(([k, v]) => k + ": " + v + "\\r\\n").join("") + "\\r\\n";
if (hdr) fs.writeFileSync(hdr, head);
const body = typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? "");
if (out && out !== "/dev/null") fs.writeFileSync(out, body);
else if (!out) process.stdout.write(body);
if (fmt) process.stdout.write(fmt.replace("%{http_code}", String(r.status)));
`;

async function prepare(routes, extraComponents = {}) {
  mkdirSync(binDir, { recursive: true });
  writeFileSync(path.join(binDir, "curl"), fakeCurl);
  chmodSync(path.join(binDir, "curl"), 0o755);
  writeFileSync(callsFile, "");
  writeFileSync(
    componentsFile,
    JSON.stringify({
      hostRouting: { [OPEN]: "web-learner", [GATED]: "web-platform-admin" },
      hostRoutingAccessGated: { _comment: "test", [GATED]: "Cloudflare Access" },
      components: [],
      ...extraComponents,
    }),
  );
  const json = { "content-type": "application/json" };
  const appLinks = {
    [`https://${APP_LINKS_HOST}/.well-known/apple-app-site-association`]: {
      status: 200,
      headers: json,
      body: { applinks: { details: [{ appIDs: [`TEAM1234XY.${IOS_BUNDLE_ID}`] }] } },
    },
    [`https://${APP_LINKS_HOST}/.well-known/assetlinks.json`]: {
      status: 200,
      headers: json,
      body: [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: ["AA:BB"] },
        },
      ],
    },
  };
  writeFileSync(routesFile, JSON.stringify({ ...appLinks, ...routes }));
}

const hsts = { "strict-transport-security": "max-age=63072000", "content-type": "application/json" };
const openRoute = { [`https://${OPEN}/api/health`]: { status: 200, headers: hsts, body: { marker: "web" } } };
const gatedRoute = {
  [`https://${GATED}/api/health`]: {
    status: 200,
    headers: hsts,
    body: { marker: "platform-admin" },
    requireAccess: { id: TOKEN_ID, secret: TOKEN_SECRET },
  },
};

async function run(env) {
  const base = { ...process.env };
  delete base.CF_ACCESS_CLIENT_ID;
  delete base.CF_ACCESS_CLIENT_SECRET;
  try {
    const { stdout, stderr } = await execFileP("bash", [SCRIPT, "--env", "production"], {
      cwd: REPO_ROOT,
      env: { ...base, PATH: `${binDir}:${process.env.PATH}`, COMPONENTS_JSON: componentsFile, SMOKE_TIMEOUT: "5", ...env },
    });
    return { code: 0, out: stdout + stderr };
  } catch (err) {
    return { code: err.code ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

function calls() {
  return readFileSync(callsFile, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

test("gated host with no service token fails and names the GitHub secrets", async () => {
  await prepare({ ...openRoute, ...gatedRoute });
  const r = await run({});
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /PLATFORM_GATE_CF_ACCESS_CLIENT_ID/);
  assert.match(r.out, /PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET/);
  assert.match(r.out, /FAIL admin\.example\.test .*service token missing/);
  assert.match(r.out, /PASS app\.example\.test/);
  assert.ok(!calls().some((c) => c.url.startsWith(`https://${GATED}/`)), "gated host is not probed without a token");
});

test("only one half of the token set: still fails by name", async () => {
  await prepare({ ...openRoute, ...gatedRoute });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /service token missing/);
});

test("token Access refuses (302 to the Access login) fails with a clear message", async () => {
  await prepare({ ...openRoute, ...gatedRoute });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: "wrong-secret" });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /stopped at the Cloudflare Access login \(302\)/);
  assert.ok(!r.out.includes("wrong-secret"), "secret value never printed");
});

test("accepted token: gated host passes with marker and HSTS; secret only in stdin config", async () => {
  await prepare({ ...openRoute, ...gatedRoute });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: TOKEN_SECRET });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS admin\.example\.test -> web-platform-admin \[200\] marker=platform-admin \(through Cloudflare Access/);
  assert.ok(!r.out.includes(TOKEN_SECRET), "secret value never printed");
  const all = calls();
  for (const c of all) assert.ok(!c.argv.join(" ").includes(TOKEN_SECRET), `secret in argv: ${c.argv.join(" ")}`);
  const gatedCall = all.find((c) => c.url === `https://${GATED}/api/health`);
  assert.match(gatedCall.cfg, /CF-Access-Client-Secret: test-client-secret-value/);
  const openCall = all.find((c) => c.url === `https://${OPEN}/api/health`);
  assert.ok(!openCall.cfg.includes("CF-Access"), "ungated host is probed without the token");
});

test("accepted token but no HSTS on the gated host still fails", async () => {
  await prepare({
    ...openRoute,
    [`https://${GATED}/api/health`]: {
      ...gatedRoute[`https://${GATED}/api/health`],
      headers: { "content-type": "application/json" },
    },
  });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: TOKEN_SECRET });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /admin\.example\.test -> web-platform-admin: missing Strict-Transport-Security/);
});

// Production run 126 (2026-12-15): the gated host answered a non-200 with no
// Location header and the script ended right after its banner, exit 1, with no
// FAIL line, no status and no summary. A header lookup with no match ended the
// script under `set -euo pipefail`. Each test below fails that way on the old
// script.
const SUMMARY = /host-routing summary \(production\)[\s\S]*FAILURES:/;

test("token refused with a 403 and no redirect: fails with the status, names the secrets, other hosts still checked", async () => {
  await prepare({
    ...openRoute,
    [`https://${GATED}/api/health`]: { status: 403, headers: { server: "cloudflare", "content-type": "text/html" }, body: "Forbidden" },
  });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: TOKEN_SECRET });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /FAIL admin\.example\.test \(web-platform-admin\) \[403\] refused in front of the app with the service token presented \(server=cloudflare\)/);
  assert.match(r.out, /returned 403 with the service token presented and no redirect to the Access login/);
  assert.match(r.out, /PLATFORM_GATE_CF_ACCESS_CLIENT_ID/);
  assert.match(r.out, /PASS app\.example\.test/);
  assert.match(r.out, SUMMARY);
  assert.ok(!r.out.includes(TOKEN_SECRET), "secret value never printed");
});

test("gated host answering 503 with no Location is reported as a plain status, not as a token fault", async () => {
  await prepare({ ...openRoute, [`https://${GATED}/api/health`]: { status: 503, headers: {}, body: "" } });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: TOKEN_SECRET });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /FAIL admin\.example\.test \(web-platform-admin\) \[503\]\n/);
  assert.match(r.out, /returned 503 \(want 200; possible default-backend\/404; server=<none>\)/);
  assert.ok(!/refused in front of the app/.test(r.out), r.out);
  assert.match(r.out, SUMMARY);
});

test("ungated host answering 503 with no Location is reported and the gated host is still checked", async () => {
  await prepare({ ...gatedRoute, [`https://${OPEN}/api/health`]: { status: 503, headers: {}, body: "" } });
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: TOKEN_SECRET });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /FAIL app\.example\.test \(web-learner\) \[503\]/);
  assert.match(r.out, /PASS admin\.example\.test -> web-platform-admin \[200\]/);
  assert.match(r.out, SUMMARY);
});

test("redirect and path-redirect hosts that answer without a Location header are reported, each with its status", async () => {
  const WWW = "www.example.test";
  const APEX = "apex.example.test";
  await prepare(
    {
      ...openRoute,
      ...gatedRoute,
      [`https://${WWW}/`]: { status: 200, headers: hsts, body: "ok" },
      // every other probe of WWW and APEX falls to the stand-in's 404, which has no Location either
    },
    {
      hostRedirects: { [WWW]: `https://${OPEN}` },
      hostPathRedirects: { [APEX]: { target: `https://${OPEN}`, status: 308, paths: ["/signin", "/welcome"] } },
    },
  );
  const r = await run({ CF_ACCESS_CLIENT_ID: TOKEN_ID, CF_ACCESS_CLIENT_SECRET: TOKEN_SECRET });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /FAIL redirect www\.example\.test\/ \[200\]/);
  assert.match(r.out, /FAIL redirect www\.example\.test\/pricing\?x=1 \[404\]/);
  assert.match(r.out, /FAIL path-redirect apex\.example\.test\/signin \[404\]/);
  assert.match(r.out, /FAIL path-redirect apex\.example\.test\/welcome \[404\]/);
  assert.match(r.out, /FAIL query-allowlist apex\.example\.test\/signin \[404\]/);
  assert.match(r.out, /PASS app\.example\.test/);
  assert.match(r.out, SUMMARY);
});

test("ci/components.json lists admin.aivolearning.com as Access-gated and it is a hostRouting host", () => {
  const components = JSON.parse(readFileSync(path.join(REPO_ROOT, "ci", "components.json"), "utf8"));
  assert.ok(components.hostRoutingAccessGated?.["admin.aivolearning.com"]);
  assert.equal(components.hostRouting["admin.aivolearning.com"], "web-platform-admin");
});
