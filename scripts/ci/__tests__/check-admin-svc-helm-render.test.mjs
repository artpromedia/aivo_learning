// =============================================================================
// check-admin-svc-helm-render.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for the admin-svc rendered-deployment release gate —
// the configuration class of the 2026-08 district dashboard outage.
//
// Pure fixtures prove the analyzer and the overlay-drift comparator without
// requiring helm: envFrom extraction with optionality, probe-path capture,
// missing-ref/optional:true detection shapes, and production↔staging drift
// (a ref present in one overlay only; probe path divergence). The live gate
// itself runs in CI as `pnpm ci:admin-svc-render`.
//
// Run: node --test scripts/ci/__tests__/check-admin-svc-helm-render.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeRender,
  compareOverlays,
  REQUIRED_REFS,
} from "../check-admin-svc-helm-render.mjs";

const RENDER_OK = `
apiVersion: apps/v1
kind: Deployment
spec:
  template:
    spec:
      containers:
        - name: admin-svc
          envFrom:
            - secretRef:
                name: admin-svc-external
                optional: false
            - configMapRef:
                name: aivo-svc-urls
                optional: false
            - configMapRef:
                name: aivo-enterprise-flags
                optional: false
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
          readinessProbe:
            httpGet:
              path: /ready
              port: 3000
`;

test("analyzeRender extracts every envFrom ref with kind, name, optionality", () => {
  const { envFrom, readinessPath, livenessPath } = analyzeRender(RENDER_OK);
  assert.equal(envFrom.length, 3);
  assert.deepEqual(envFrom[2], { kind: "configMapRef", name: "aivo-enterprise-flags", optional: false });
  assert.equal(readinessPath, "/ready");
  assert.equal(livenessPath, "/health");
});

test("REQUIRED_REFS pins the exact envelope of the outage fix", () => {
  // SEC-2: the credential Secret is the release's own admin-svc-external
  // (scoped by check-secret-scoping.mjs), no longer the fleet-wide
  // aivo-common-env — still required, still non-optional.
  assert.deepEqual(
    REQUIRED_REFS.map((r) => `${r.kind}:${r.name}`).sort(),
    [
      "configMapRef:aivo-enterprise-flags",
      "configMapRef:aivo-svc-urls",
      "secretRef:admin-svc-external",
    ],
  );
  assert.ok(!REQUIRED_REFS.some((r) => r.name === "aivo-common-env"), "the fleet-wide Secret must not come back");
});

test("a ref rendered optional: true is visible to the gate (never coerced to false)", () => {
  const render = RENDER_OK.replace(
    "name: aivo-enterprise-flags\n                optional: false",
    "name: aivo-enterprise-flags\n                optional: true",
  );
  const { envFrom } = analyzeRender(render);
  const flags = envFrom.find((e) => e.name === "aivo-enterprise-flags");
  assert.equal(flags.optional, true); // main() fails on anything !== false
});

test("a ref with NO optional key reads as null — also a gate failure shape", () => {
  const render = RENDER_OK.replace("\n                optional: false\n          livenessProbe", "\n          livenessProbe");
  const { envFrom } = analyzeRender(render);
  const flags = envFrom.find((e) => e.name === "aivo-enterprise-flags");
  assert.equal(flags.optional, null);
});

test("compareOverlays: identical overlays produce zero drift", () => {
  const analysis = analyzeRender(RENDER_OK);
  assert.deepEqual(compareOverlays({ production: analysis, staging: analysis }), []);
});

test("compareOverlays: a ref present in one env only is named drift, both directions", () => {
  const production = analyzeRender(RENDER_OK);
  const staging = analyzeRender(
    RENDER_OK.replace(
      `            - configMapRef:
                name: aivo-enterprise-flags
                optional: false
`,
      "",
    ),
  );
  const drift = compareOverlays({ production, staging });
  assert.equal(drift.length, 1);
  assert.match(drift[0], /aivo-enterprise-flags.*present in production but not staging/);

  const reverse = compareOverlays({ production: staging, staging: production });
  assert.match(reverse[0], /present in staging but not production/);
});

test("compareOverlays: optionality divergence is drift even when both envs carry the ref", () => {
  const production = analyzeRender(RENDER_OK);
  const staging = analyzeRender(
    RENDER_OK.replace(
      "name: aivo-svc-urls\n                optional: false",
      "name: aivo-svc-urls\n                optional: true",
    ),
  );
  const drift = compareOverlays({ production, staging });
  assert.equal(drift.length, 2); // optional=false missing in staging + optional=true missing in production
  assert.ok(drift.every((d) => d.includes("aivo-svc-urls")));
});

test("compareOverlays: readiness-path divergence is drift", () => {
  const production = analyzeRender(RENDER_OK);
  const staging = analyzeRender(RENDER_OK.replace("path: /ready", "path: /health"));
  const drift = compareOverlays({ production, staging });
  assert.ok(drift.some((d) => d.includes("readinessProbe path drift")));
});

test("a render failure in one env is not misreported as drift (handled upstream)", () => {
  const production = analyzeRender(RENDER_OK);
  assert.deepEqual(compareOverlays({ production, staging: undefined }), []);
});
