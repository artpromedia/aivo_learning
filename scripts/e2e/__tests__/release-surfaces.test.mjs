import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import http from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ReleaseSurfaceRefused, resolveReleaseSurfaces } from "../release-surfaces.mjs";

const COMPONENTS = JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url), "utf8"));
const SCRIPT = fileURLToPath(new URL("../staging-release-verify.mjs", import.meta.url));
const SHA = "c".repeat(40);
const OTHER = "d".repeat(40);
const digest = "sha256:" + "0".repeat(64);
/** A manifest carrying every image components.json can build (the full release). */
const fullManifest = () => ({ images: Object.fromEntries(COMPONENTS.components.map((c) => [c.name, { digest }])) });

test("every manifest app and service becomes a surface; nothing is hard-coded", () => {
  const { surfaces, notHttp, namespace } = resolveReleaseSurfaces({ manifest: fullManifest(), components: COMPONENTS, base: "https://staging.aivolearning.com" });
  assert.equal(namespace, "aivo-staging");
  const withHealth = COMPONENTS.components.filter((c) => c.health).map((c) => c.name).sort();
  assert.deepEqual(surfaces.map((s) => s.component).sort(), withHealth);
  for (const app of ["web-learner", "web-platform-admin", "web-shop", "web-help-center"]) {
    assert.ok(surfaces.some((s) => s.component === app), app);
  }
  assert.deepEqual(notHttp.map((n) => n.component).sort(), COMPONENTS.components.filter((c) => !c.health).map((c) => c.name).sort());
  const byComp = Object.fromEntries(surfaces.map((s) => [s.component, s]));
  assert.equal(byComp["web-learner"].name, "web", "certification pins the web app as `web`");
  assert.equal(byComp["web-learner"].url, "https://staging.aivolearning.com/api/health");
  assert.equal(byComp["web-platform-admin"].url, "https://admin.staging.aivolearning.com/api/health");
  assert.equal(byComp["ai-svc"].url, "http://ai-svc.aivo-staging.svc.cluster.local:3000/health");
  assert.equal(byComp["media-worker"].url, "http://media-worker.aivo-staging.svc.cluster.local:8091/healthz");
});

test("only images in the manifest are verified", () => {
  const { surfaces } = resolveReleaseSurfaces({ manifest: { images: { "identity-svc": {}, "web-shop": {} } }, components: COMPONENTS });
  assert.deepEqual(surfaces.map((s) => s.name), ["identity-svc", "web-shop"]);
});

test("SURFACE_URLS, APP_HOSTS and SERVICE_URL_TEMPLATE override resolution", () => {
  const { surfaces } = resolveReleaseSurfaces({
    manifest: { images: { "identity-svc": {}, "family-svc": {}, "web-help-center": {} } },
    components: COMPONENTS,
    env: {
      SURFACE_URLS: JSON.stringify({ "identity-svc": "http://localhost:3001/health" }),
      APP_HOSTS: JSON.stringify({ "web-help-center": "http://localhost:3100/" }),
      SERVICE_URL_TEMPLATE: "http://localhost:9/{name}{health}",
    },
  });
  assert.deepEqual(
    surfaces.map((s) => s.url),
    ["http://localhost:9/family-svc/health", "http://localhost:3001/health", "http://localhost:3100/api/health"],
  );
});

test("production is refused: environment, namespace and production hosts", () => {
  const m = fullManifest();
  assert.throws(() => resolveReleaseSurfaces({ manifest: m, components: COMPONENTS, env: { ENVIRONMENT: "production" } }), ReleaseSurfaceRefused);
  const prodNs = structuredClone(COMPONENTS);
  prodNs.environments.staging.namespace = prodNs.environments.production.namespace;
  assert.throws(() => resolveReleaseSurfaces({ manifest: m, components: prodNs }), ReleaseSurfaceRefused);
  assert.throws(
    () => resolveReleaseSurfaces({ manifest: m, components: COMPONENTS, base: "https://app.aivolearning.com" }),
    /production host app\.aivolearning\.com/,
  );
  assert.throws(
    () => resolveReleaseSurfaces({ manifest: m, components: COMPONENTS, env: { APP_HOSTS: JSON.stringify({ "web-shop": "https://shop.aivolearning.com" }) } }),
    ReleaseSurfaceRefused,
  );
});

test("unknown images, empty manifests and bad JSON fail closed", () => {
  assert.throws(() => resolveReleaseSurfaces({ manifest: { images: { "ghost-svc": {} } }, components: COMPONENTS }), /not a component/);
  assert.throws(() => resolveReleaseSurfaces({ manifest: { images: {} }, components: COMPONENTS }), /no `images`/);
  assert.throws(() => resolveReleaseSurfaces({ manifest: fullManifest(), components: COMPONENTS, env: { SURFACE_URLS: "{" } }), /SURFACE_URLS/);
});

function runVerify(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT], {
      env: { PATH: process.env.PATH, MODE: "strict", EXPECTED_SHA: SHA, RETRIES: "1", RETRY_DELAY_S: "0", DEPLOY_WAIT_MAX_S: "0", ...env },
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("exit", (code) => resolve({ code, out }));
  });
}

async function withHealth(shaFor, fn) {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "ok", sha: shaFor(req.url) }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

function writeManifest(images) {
  const dir = mkdtempSync(join(tmpdir(), "rel-verify-"));
  const p = join(dir, "release-manifest.json");
  writeFileSync(p, JSON.stringify({ schemaVersion: 1, images: Object.fromEntries(images.map((n) => [n, { digest }])) }));
  return { p, out: join(dir, "served.json") };
}

test("manifest mode: every surface must serve the candidate; the record lists them all", async () => {
  const names = ["web-learner", "web-platform-admin", "identity-svc", "family-svc", "tutor-svc", "learning-svc", "ai-svc", "mobile"];
  const { p, out } = writeManifest(names);
  await withHealth(() => SHA, async (base) => {
    const r = await runVerify({
      BASE: base,
      RELEASE_MANIFEST: p,
      RELEASE_VERIFY_OUT: out,
      APP_HOSTS: JSON.stringify({ "web-platform-admin": `${base}/admin` }),
      SERVICE_URL_TEMPLATE: `${base}/{name}{health}`,
    });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /manifest \(staging, 7 surfaces\)/);
    assert.match(r.out, /mobile .*no HTTP surface/);
    const rec = JSON.parse(readFileSync(out, "utf8"));
    assert.equal(rec.schema, "aivo.staging-release-verify/v1");
    assert.equal(rec.verified, true);
    assert.deepEqual(rec.surfaces.map((s) => s.name).sort(), ["ai-svc", "family-svc", "identity-svc", "learning-svc", "tutor-svc", "web", "web-platform-admin"]);
  });
});

test("manifest mode: one stale service fails the candidate", async () => {
  const { p } = writeManifest(["web-learner", "ai-svc", "homework-svc"]);
  await withHealth((url) => (url.startsWith("/homework-svc") ? OTHER : SHA), async (base) => {
    const r = await runVerify({ BASE: base, RELEASE_MANIFEST: p, SERVICE_URL_TEMPLATE: `${base}/{name}{health}` });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /homework-svc .*expected release not deployed/);
  });
});

test("manifest mode refuses production with exit 2 before any request", async () => {
  const { p } = writeManifest(["web-learner"]);
  const r = await runVerify({ BASE: "https://app.aivolearning.com", RELEASE_MANIFEST: p });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /refused/);
});
