/**
 * smoke-store-listings.test.mjs — pass/fail matrix for
 * scripts/smoke/smoke-store-listings.sh against a LOCAL fixture server (no
 * network egress). Run with:
 *
 *   node --test scripts/smoke/__tests__/smoke-store-listings.test.mjs
 *
 * Wired into `pnpm release:gate:meta`. The store origins are redirected to
 * the fixture server through the script's STORE_PROBE_ORIGIN_* seams; the
 * configured URLs themselves keep the real store shape (the shape rule is
 * what the deploy pipeline and the web resolver enforce), and the expected
 * Android package is read from packages/mobile-store-contract so the "good"
 * fixtures can never drift from the contract.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const SCRIPT = path.join(REPO_ROOT, "scripts", "smoke", "smoke-store-listings.sh");

const contractSrc = readFileSync(
  path.join(REPO_ROOT, "packages", "mobile-store-contract", "src", "index.ts"),
  "utf8",
);
const tsConst = (name, src) => {
  const m = src.match(new RegExp(`^export const ${name} = "([^"]+)"`, "m"));
  if (!m) throw new Error(`cannot parse ${name} from contract source`);
  return m[1];
};
const ANDROID_PACKAGE = tsConst("ANDROID_PACKAGE_NAME", contractSrc);

const APPLE_PATH = "/us/app/aivo-learning/id6740000001";
const PLAY_PATH = `/store/apps/details?id=${ANDROID_PACKAGE}`;
const APPLE_URL = `https://apps.apple.com${APPLE_PATH}`;
const PLAY_URL = `https://play.google.com${PLAY_PATH}`;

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

const ok = (res) => {
  res.writeHead(200, { "content-type": "text/html" });
  res.end("<html><body>listing</body></html>");
};
const html = (body) => (res) => {
  res.writeHead(200, { "content-type": "text/html" });
  res.end(body);
};

function pageWith({ apple, google } = {}) {
  const a = apple
    ? `<a href="${apple.replace(/&/g, "&amp;")}" target="_blank" rel="noopener noreferrer" aria-label="Download AIVO Learning on the Apple App Store" data-store="apple" data-surface="homepage_final_cta" class="pill">App Store</a>`
    : "";
  const g = google
    ? `<a href="${google.replace(/&/g, "&amp;")}" target="_blank" rel="noopener noreferrer" aria-label="Get AIVO Learning on Google Play" data-store="google" data-surface="homepage_final_cta" class="pill">Google Play</a>`
    : "";
  return `<html><body><div data-app-download-surface="homepage_final_cta">${a}${g}</div></body></html>`;
}

async function run(env, args = []) {
  try {
    const { stdout, stderr } = await execFileP("bash", [SCRIPT, "--env", "staging", ...args], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        AIVO_APP_STORE_URL: "",
        AIVO_PLAY_STORE_URL: "",
        STORE_LISTINGS_PAGE_URL: "",
        STORE_PROBE_ORIGIN_APPLE: baseUrl,
        STORE_PROBE_ORIGIN_GOOGLE: baseUrl,
        SMOKE_TIMEOUT: "5",
        ...env,
      },
    });
    return { code: 0, out: stdout + stderr };
  } catch (err) {
    return { code: err.code ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

test("nothing configured -> both stores SKIP, exit 0 (absence is allowed and fail-closed)", async () => {
  scenario = {};
  const r = await run({});
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /SKIP store-listing apple/);
  assert.match(r.out, /SKIP store-listing google/);
});

test("both live listings -> PASS", async () => {
  scenario = { [APPLE_PATH]: ok, [PLAY_PATH]: ok };
  const r = await run({ AIVO_APP_STORE_URL: APPLE_URL, AIVO_PLAY_STORE_URL: PLAY_URL });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS store-listing apple/);
  assert.match(r.out, /PASS store-listing google/);
});

test("one store configured (Apple only) -> PASS with Google skipped", async () => {
  scenario = { [APPLE_PATH]: ok };
  const r = await run({ AIVO_APP_STORE_URL: APPLE_URL });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS store-listing apple/);
  assert.match(r.out, /SKIP store-listing google/);
});

test("malformed shape (no numeric Apple id) -> FAIL", async () => {
  scenario = {};
  const r = await run({ AIVO_APP_STORE_URL: "https://apps.apple.com/us/app/aivo-learning" });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /shape/);
});

test("Play URL with the wrong package (the iOS bundle id) -> FAIL", async () => {
  scenario = {};
  const r = await run({ AIVO_PLAY_STORE_URL: "https://play.google.com/store/apps/details?id=com.aivolearning.aivo" });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /shape/);
});

test("listing answers 404 -> FAIL (not live)", async () => {
  scenario = {};
  const r = await run({ AIVO_APP_STORE_URL: APPLE_URL });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /returned 404/);
});

test("listing redirects off the store host -> FAIL", async () => {
  scenario = {
    [PLAY_PATH]: (res) => {
      res.writeHead(302, { location: "https://example.invalid/elsewhere" });
      res.end();
    },
  };
  const r = await run({ AIVO_PLAY_STORE_URL: PLAY_URL });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /off-store|ended on host/);
});

test("rendered page matches configuration -> PASS", async () => {
  scenario = { [APPLE_PATH]: ok, [PLAY_PATH]: ok, "/": html(pageWith({ apple: APPLE_URL, google: PLAY_URL })) };
  const r = await run({
    AIVO_APP_STORE_URL: APPLE_URL,
    AIVO_PLAY_STORE_URL: PLAY_URL,
    STORE_LISTINGS_PAGE_URL: `${baseUrl}/`,
  });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS store-listing page: apple/);
  assert.match(r.out, /PASS store-listing page: google/);
});

test("configured store with no rendered action -> FAIL (config never reached the pods)", async () => {
  scenario = { [APPLE_PATH]: ok, "/": html(pageWith({})) };
  const r = await run({ AIVO_APP_STORE_URL: APPLE_URL, STORE_LISTINGS_PAGE_URL: `${baseUrl}/` });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /no apple action is rendered/);
});

test("rendered action for an unconfigured store -> FAIL (a badge nobody verified)", async () => {
  scenario = { "/": html(pageWith({ google: PLAY_URL })) };
  const r = await run({ STORE_LISTINGS_PAGE_URL: `${baseUrl}/` });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /although no google listing is configured/);
});

test("rendered action pointing somewhere else -> FAIL", async () => {
  scenario = { [APPLE_PATH]: ok, "/": html(pageWith({ apple: "https://apps.apple.com/us/app/other/id6749999999" })) };
  const r = await run({ AIVO_APP_STORE_URL: APPLE_URL, STORE_LISTINGS_PAGE_URL: `${baseUrl}/` });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /href mismatch|points at/);
});
