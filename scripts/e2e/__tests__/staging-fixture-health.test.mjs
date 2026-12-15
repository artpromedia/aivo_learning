import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const SCRIPT = path.join(ROOT, "scripts/e2e/staging-fixture-health.mjs");
const LEARNER = "11111111-1111-4111-8111-111111111111";
const PARENT_TOKEN = `e30.${Buffer.from(JSON.stringify({
  sub: "parent-user",
  tenantId: "parent-tenant",
  role: "PARENT",
})).toString("base64url")}.signature`;

async function runHealth(effectiveSources) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ method: req.method, url: req.url, headers: req.headers });
    res.setHeader("content-type", "application/json");
    if (req.method === "OPTIONS" && req.url === "/api/auth/token") {
      res.statusCode = 204;
      res.end();
    } else if (req.method === "POST" && req.url === "/api/auth/token") {
      res.end(JSON.stringify({
        status: "success",
        data: { accessToken: PARENT_TOKEN, userId: "parent-user", role: "PARENT" },
      }));
    } else if (req.url === "/api/bff/identity/api/users/me") {
      res.end(JSON.stringify({ id: "parent-user", tenantId: "parent-tenant", role: "PARENT" }));
    } else if (req.url === `/api/bff/family/api/family/learners/${LEARNER}/detail`) {
      res.end(JSON.stringify({ firstName: "Alpha", status: "active", age: null, gradeBand: "4" }));
    } else if (req.url?.startsWith(`/api/bff/family/api/family/learners/${LEARNER}/curriculum/effective-sources`)) {
      res.end(JSON.stringify(effectiveSources));
    } else if (req.method === "POST" && req.url === "/api/auth/clerk/exchange") {
      res.statusCode = 401;
      res.end(JSON.stringify({ code: "unauthorized" }));
    } else {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "not_found" }));
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  const child = spawn(process.execPath, [SCRIPT], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH ?? "",
      EXPO_PUBLIC_API_URL: `http://127.0.0.1:${port}`,
      MAESTRO_PARENT_EMAIL: "parent@example.test",
      MAESTRO_PARENT_PASSWORD: "local-test-password",
      MAESTRO_LEARNER_ID: LEARNER,
      REQUIRED_FIXTURES: "MAESTRO_PARENT_EMAIL MAESTRO_LEARNER_ID",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
  const [code] = await once(child, "close");
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return { code, output, requests };
}

test("health check reads learner ONE effective sources through the parent BFF session", async () => {
  const result = await runHealth({
    degraded: false,
    degradedSubjects: [],
    sources: [{ subject: "math", kind: "class_source", reason: "class_assignment_active" }],
  });

  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /\[VERIFIED\] learner ONE effective curriculum sources are not degraded/);
  const request = result.requests.find((entry) => entry.url?.includes("/curriculum/effective-sources"));
  assert.ok(request, "the effective-sources BFF route was requested");
  assert.equal(request.method, "GET");
  assert.match(request.url, new RegExp(`/api/bff/family/api/family/learners/${LEARNER}/curriculum/effective-sources\\?weekOf=\\d{4}-\\d{2}-\\d{2}`));
  assert.equal(request.headers.authorization, `Bearer ${PARENT_TOKEN}`);
  assert.equal(request.headers["x-aivo-client"], "native");
});

test("failed effective-sources check names degraded subjects and every unknown reason", async () => {
  const result = await runHealth({
    degraded: true,
    degradedSubjects: ["math", "science"],
    sources: [
      { subject: "math", kind: "unknown", reason: "resolver_unavailable" },
      { subject: "science", kind: "unknown", reason: "standard_validation_unavailable" },
    ],
  });

  assert.equal(result.code, 1, result.output);
  assert.match(result.output, /degradedSubjects=\[math, science\]/);
  assert.match(result.output, /unknownSources=\[math:resolver_unavailable, science:standard_validation_unavailable\]/);
});
