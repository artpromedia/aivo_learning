/**
 * Swagger UI exposure (deferred item X11; red team 2026-11-04, SEC-2).
 *
 * Thirteen services registered @fastify/swagger-ui unconditionally, so every
 * deployment served its full route map at /docs and /docs/json. They now
 * register it only when apiDocsEnabled(service) allows (tutor-svc's rule:
 * served in development/test, staging only with <SERVICE>_DOCS_ENABLED=1,
 * never in production, where the opt-in is refused).
 *
 * Pinned here: the rule itself, the exact /docs path match an auth hook may
 * exempt, and a sweep that every service registering @fastify/swagger-ui
 * does so behind apiDocsEnabled (or tutor-svc's equivalent module).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ApiDocsConfigError,
  apiDocsEnabled,
  apiDocsOptInEnv,
  isApiDocsPath,
  isServedApiDocsUrl,
} from "../src/api-docs.js";

const SVC = "admin-svc";
const OPT_IN = "ADMIN_SVC_DOCS_ENABLED";

describe("apiDocsEnabled", () => {
  it("names the opt-in after the service (the name tutor-svc already uses)", () => {
    assert.equal(apiDocsOptInEnv("admin-svc"), OPT_IN);
    assert.equal(apiDocsOptInEnv("speech-eval-svc"), "SPEECH_EVAL_SVC_DOCS_ENABLED");
    assert.equal(apiDocsOptInEnv("i18n-svc"), "I18N_SVC_DOCS_ENABLED");
    assert.equal(apiDocsOptInEnv("tutor-svc"), "TUTOR_SVC_DOCS_ENABLED");
  });

  it("serves docs in development and test", () => {
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "development" }), true);
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "test" }), true);
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: " Test " }), true);
  });

  it("never serves docs in production, and refuses the opt-in there", () => {
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "production" }), false);
    assert.equal(apiDocsEnabled(SVC, { ENV: "production", NODE_ENV: "development" }), false);
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "production", [OPT_IN]: "0" }), false);
    assert.throws(() => apiDocsEnabled(SVC, { NODE_ENV: "production", [OPT_IN]: "1" }), ApiDocsConfigError);
    // Another service's opt-in is not this service's.
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "production", TUTOR_SVC_DOCS_ENABLED: "1" }), false);
  });

  it("serves docs in staging only with the explicit opt-in", () => {
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "staging" }), false);
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "staging", [OPT_IN]: "true" }), false);
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "staging", [OPT_IN]: "1" }), true);
    assert.equal(apiDocsEnabled(SVC, { NODE_ENV: "staging", TUTOR_SVC_DOCS_ENABLED: "1" }), false);
  });

  it("fails closed when the environment does not say it is development or test", () => {
    for (const env of [{}, { NODE_ENV: "" }, { NODE_ENV: "prod" }, { NODE_ENV: "qa" }, { ENV: "development" }]) {
      assert.equal(apiDocsEnabled(SVC, env), false, JSON.stringify(env));
      assert.equal(apiDocsEnabled(SVC, { ...env, [OPT_IN]: "1" }), true, JSON.stringify(env));
    }
  });
});

describe("isApiDocsPath / isServedApiDocsUrl", () => {
  it("matches /docs and paths under it only", () => {
    for (const url of ["/docs", "/docs/", "/docs/json", "/docs/static/index.html", "/docs?x=1"]) {
      assert.equal(isApiDocsPath(url), true, url);
    }
    for (const url of ["/docs-anything", "/docsx", "/documents", "/json", "/json-anything", "/api/docs", "/", ""]) {
      assert.equal(isApiDocsPath(url), false, url);
    }
  });

  it("exempts a docs path only while the docs are served, and never throws", () => {
    assert.equal(isServedApiDocsUrl("/docs/json", SVC, { NODE_ENV: "test" }), true);
    assert.equal(isServedApiDocsUrl("/docs-anything", SVC, { NODE_ENV: "test" }), false);
    assert.equal(isServedApiDocsUrl("/json-anything", SVC, { NODE_ENV: "test" }), false);
    assert.equal(isServedApiDocsUrl("/docs/json", SVC, { NODE_ENV: "production" }), false);
    assert.equal(isServedApiDocsUrl("/docs/json", SVC, { NODE_ENV: "production", [OPT_IN]: "1" }), false);
    assert.equal(isServedApiDocsUrl("/docs/json", SVC, { NODE_ENV: "staging" }), false);
    assert.equal(isServedApiDocsUrl("/docs/json", SVC, { NODE_ENV: "staging", [OPT_IN]: "1" }), true);
  });
});

function repoRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error("repository root (pnpm-workspace.yaml) not found");
}

function tsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", "dist", "dist-test", "__tests__", "tests", "test"].includes(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) tsFiles(full, out);
    else if (/\.[cm]?ts$/.test(name) && !/\.(test|spec)\.[cm]?ts$/.test(name)) out.push(full);
  }
  return out;
}

describe("every service gates Swagger UI (sweep)", () => {
  const root = repoRoot();
  /** tutor-svc keeps its own module with the same rule (services/tutor-svc/tests/api-docs-exposure.test.ts). */
  const TUTOR_MODULE = "services/tutor-svc/src/lib/api-docs.ts";

  const registering = readdirSync(path.join(root, "services"))
    .map((svc) => path.join(root, "services", svc, "src"))
    .filter((dir) => existsSync(dir))
    .flatMap((dir) => tsFiles(dir))
    .filter((file) => /from\s+["']@fastify\/swagger-ui["']/.test(readFileSync(file, "utf8")));

  it("finds the services that serve Swagger UI", () => {
    assert.ok(registering.length >= 14, `saw ${registering.length} files importing @fastify/swagger-ui`);
  });

  it("registers @fastify/swagger-ui only behind apiDocsEnabled(<its own service>)", () => {
    const offenders: string[] = [];
    for (const file of registering) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      if (rel === TUTOR_MODULE) continue;
      const service = rel.split("/")[1];
      const src = readFileSync(file, "utf8");
      const registrations = src.match(/app\.register\(\s*swaggerUI\b/g) ?? [];
      const gated = src.match(
        new RegExp(String.raw`if \(apiDocsEnabled\("${service}"\)\) \{\s*await app\.register\(\s*swaggerUI\b`, "g"),
      ) ?? [];
      if (registrations.length === 0 || registrations.length !== gated.length) offenders.push(rel);
    }
    assert.deepEqual(offenders, [], "wrap app.register(swaggerUI, ...) in if (apiDocsEnabled(\"<service>\")) { ... }");
  });

  it("leaves no auth hook exempting a bare /docs or /json prefix", () => {
    const offenders: string[] = [];
    for (const top of ["services", "packages"]) {
      for (const file of tsFiles(path.join(root, top))) {
        const lines = readFileSync(file, "utf8").split("\n");
        lines.forEach((line, i) => {
          if (/url\.startsWith\(\s*["']\/(?:docs|json)["']\s*\)/.test(line)) {
            offenders.push(`${path.relative(root, file)}:${i + 1}`);
          }
        });
      }
    }
    assert.deepEqual(offenders, [], "use isServedApiDocsUrl / isApiDocsPath from @aivo/security");
  });
});

function pyFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["__pycache__", ".venv", "venv", "node_modules"].includes(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) pyFiles(full, out);
    else if (name.endsWith(".py")) out.push(full);
  }
  return out;
}

describe("every FastAPI service gates /docs, /redoc and /openapi.json (sweep)", () => {
  const root = repoRoot();
  const constructing = readdirSync(path.join(root, "services"))
    .map((svc) => path.join(root, "services", svc, "src"))
    .filter((dir) => existsSync(dir))
    .flatMap((dir) => pyFiles(dir))
    .filter((file) => /^app = FastAPI\(/m.test(readFileSync(file, "utf8")));

  it("finds the FastAPI services", () => {
    assert.ok(constructing.length >= 5, `saw ${constructing.length} FastAPI apps`);
  });

  it("builds every FastAPI app with **fastapi_docs_kwargs() from the service's own api_docs.py", () => {
    const offenders: string[] = [];
    for (const file of constructing) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      const src = readFileSync(file, "utf8");
      const builds = src.match(/^app = FastAPI\(/gm) ?? [];
      const gated = src.match(/^app = FastAPI\((?:\s*#[^\n]*)?\s*\*\*fastapi_docs_kwargs\(\)/gm) ?? [];
      const imported = /^from (?:\.|[a-z_]+\.)api_docs import fastapi_docs_kwargs$/m.test(src);
      if (builds.length !== gated.length || !imported) offenders.push(rel);
    }
    assert.deepEqual(offenders, [], "pass **fastapi_docs_kwargs() first to FastAPI(...)");
  });

  it("vendors one api_docs.py, identical apart from SERVICE, naming its own service", () => {
    const normalise = (src: string) =>
      src.replace(/^SERVICE = "[^"]+"$/m, "SERVICE = <svc>").replace(/^"""Whether [a-z-]+ serves/, '"""Whether <svc> serves');
    let reference: string | undefined;
    const offenders: string[] = [];
    for (const file of constructing) {
      const pkgDir = path.dirname(file);
      const service = path.relative(path.join(root, "services"), file).split(path.sep)[0];
      const docs = path.join(pkgDir, "api_docs.py");
      if (!existsSync(docs)) {
        offenders.push(`${service}: no api_docs.py`);
        continue;
      }
      const src = readFileSync(docs, "utf8");
      if (!src.includes(`SERVICE = "${service}"`)) offenders.push(`${service}: SERVICE is not "${service}"`);
      reference ??= normalise(src);
      if (normalise(src) !== reference) offenders.push(`${service}: api_docs.py differs from the other copies`);
    }
    assert.deepEqual(offenders, []);
  });
});
