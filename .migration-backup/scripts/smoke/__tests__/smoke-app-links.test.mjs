/**
 * smoke-app-links.test.mjs — pass/fail matrix for the app-links section of
 * scripts/smoke/smoke-host-routing.sh, exercised against a LOCAL fixture
 * server (no network egress). Run with:
 *
 *   node --test scripts/smoke/__tests__/smoke-app-links.test.mjs
 *
 * NOT auto-wired into `pnpm release:gate:meta` (its glob is
 * scripts/__tests__/*.test.mjs + write-kubeconfig only) — wiring it into a
 * gate is an orchestrator decision. It IS runnable standalone and in CI.
 *
 * How it isolates the app-links section: COMPONENTS_JSON points at a fixture
 * with empty hostRouting maps (the script's existing override convention), so
 * no live host is probed; APP_LINKS_BASE_URL points at the local fixture
 * server. Expected identities are read from packages/mobile-store-contract —
 * the same source the script parses — so the "good" fixtures can never drift
 * from the contract.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const SCRIPT = path.join(REPO_ROOT, "scripts", "smoke", "smoke-host-routing.sh");

// ── expected identities from the canonical contract (never re-declared) ──────
const contractSrc = readFileSync(
  path.join(REPO_ROOT, "packages", "mobile-store-contract", "src", "index.ts"),
  "utf8",
);
const tsConst = (name, src) => {
  const m = src.match(new RegExp(`^export const ${name} = "([^"]+)"`, "m"));
  if (!m) throw new Error(`cannot parse ${name} from contract source`);
  return m[1];
};
const IOS_BUNDLE_ID = tsConst("IOS_BUNDLE_IDENTIFIER", contractSrc);
const ANDROID_PACKAGE = tsConst("ANDROID_PACKAGE_NAME", contractSrc);
const webAppLinksSrc = readFileSync(
  path.join(REPO_ROOT, "apps", "web", "src", "app", ".well-known", "app-links.ts"),
  "utf8",
);
const TEAM_PLACEHOLDER = tsConst("APPLE_TEAM_ID_PLACEHOLDER", webAppLinksSrc);

const GOOD_TEAM_ID = "TEAM1234XY";
const GOOD_FP =
  "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5";

function aasaBody(appId) {
  return {
    applinks: { apps: [], details: [{ appIDs: [appId], components: [{ "/": "/learner" }] }] },
    webcredentials: { apps: [appId] },
  };
}
function assetlinksBody({ pkg = ANDROID_PACKAGE, fingerprints = [GOOD_FP], relation } = {}) {
  return [
    {
      relation: relation ?? ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: pkg,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}

// ── fixture server: per-run scenario switches what the two paths serve ───────
let server;
let baseUrl;
let scenario = {};

before(async () => {
  server = http.createServer((req, res) => {
    const route = scenario[req.url];
    if (!route) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
      return;
    }
    route(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

const json = (body) => (res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

// Minimal components fixture: empty routing maps -> only app-links section runs.
const scratch = mkdtempSync(path.join(tmpdir(), "smoke-app-links-"));
const componentsFixture = path.join(scratch, "components.json");
writeFileSync(componentsFixture, JSON.stringify({ hostRouting: {}, components: [] }));

async function runSmoke() {
  try {
    const { stdout, stderr } = await execFileP("bash", [SCRIPT, "--env", "staging"], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        COMPONENTS_JSON: componentsFixture,
        APP_LINKS_BASE_URL: baseUrl,
        SMOKE_TIMEOUT: "5",
      },
    });
    return { code: 0, out: stdout + stderr };
  } catch (err) {
    return { code: err.code ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

test("good AASA + assetlinks -> PASS (exit 0)", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": json(aasaBody(`${GOOD_TEAM_ID}.${IOS_BUNDLE_ID}`)),
    "/.well-known/assetlinks.json": json(assetlinksBody()),
  };
  const r = await runSmoke();
  assert.equal(r.code, 0, `expected pass, got:\n${r.out}`);
  assert.match(r.out, /PASS app-links AASA/);
  assert.match(r.out, /PASS app-links assetlinks/);
});

test(`placeholder team id (${TEAM_PLACEHOLDER}) in appID -> FAIL`, async () => {
  scenario = {
    "/.well-known/apple-app-site-association": json(
      aasaBody(`${TEAM_PLACEHOLDER}.${IOS_BUNDLE_ID}`),
    ),
    "/.well-known/assetlinks.json": json(assetlinksBody()),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `placeholder team id must fail:\n${r.out}`);
  assert.match(r.out, /placeholder/);
});

test("appID not ending in the iOS bundle id -> FAIL", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": json(aasaBody(`${GOOD_TEAM_ID}.${ANDROID_PACKAGE}`)),
    "/.well-known/assetlinks.json": json(assetlinksBody()),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `wrong bundle id must fail:\n${r.out}`);
  assert.match(r.out, /does not end with/);
});

test("EMPTY sha256_cert_fingerprints -> FAIL", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": json(aasaBody(`${GOOD_TEAM_ID}.${IOS_BUNDLE_ID}`)),
    "/.well-known/assetlinks.json": json(assetlinksBody({ fingerprints: [] })),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `empty fingerprints must fail:\n${r.out}`);
  assert.match(r.out, /EMPTY/);
});

test("wrong Android package_name -> FAIL", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": json(aasaBody(`${GOOD_TEAM_ID}.${IOS_BUNDLE_ID}`)),
    "/.well-known/assetlinks.json": json(assetlinksBody({ pkg: "com.example.wrong" })),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `wrong package must fail:\n${r.out}`);
  assert.match(r.out, /package_name/);
});

test("missing handle_all_urls relation -> FAIL", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": json(aasaBody(`${GOOD_TEAM_ID}.${IOS_BUNDLE_ID}`)),
    "/.well-known/assetlinks.json": json(
      assetlinksBody({ relation: ["delegate_permission/common.get_login_creds"] }),
    ),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `missing relation must fail:\n${r.out}`);
  assert.match(r.out, /handle_all_urls/);
});

test("3xx redirect -> FAIL (fetchers refuse redirects)", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": (res) => {
      res.writeHead(301, { location: "/aasa-moved" });
      res.end();
    },
    "/.well-known/assetlinks.json": json(assetlinksBody()),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `redirect must fail:\n${r.out}`);
  assert.match(r.out, /redirect/);
});

test("wrong MIME (text/html) -> FAIL", async () => {
  scenario = {
    "/.well-known/apple-app-site-association": (res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(JSON.stringify(aasaBody(`${GOOD_TEAM_ID}.${IOS_BUNDLE_ID}`)));
    },
    "/.well-known/assetlinks.json": json(assetlinksBody()),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `wrong MIME must fail:\n${r.out}`);
  assert.match(r.out, /content-type/);
});

test("404 on the association path -> FAIL", async () => {
  scenario = {
    "/.well-known/assetlinks.json": json(assetlinksBody()),
  };
  const r = await runSmoke();
  assert.notEqual(r.code, 0, `404 must fail:\n${r.out}`);
  assert.match(r.out, /returned 404/);
});
