import { REQUIRED_ENROLLMENT_ROUTES } from "../protected-observation-core.mjs";

// Synthetic transport fixtures only. No deployed route/provider qualification.
export function fixture() {
  let time = Date.parse("2026-10-13T12:00:00Z"),
    calls = 0;
  const sha = "a".repeat(40),
    digest = "b".repeat(64);
  const deployments = ["web", "billing"].map((service) => ({
    name: service,
    service,
    imageKey: service,
  }));
  const images = Object.fromEntries(
    deployments.map((entry) => [entry.name, { digest: `sha256:${digest}` }]),
  );
  const candidate = {
    sha,
    manifest: { sha256: digest, doc: { images } },
    schemaJournals: {},
    enrollmentDeployments: deployments,
    enrollmentPolicy: { policySha256: digest, readerSha256: digest },
  };
  const runtime = {
    schema: "aivo.protected-launch-observation/v1",
    kind: "enrollment-runtime",
    candidateSha: sha,
    manifestSha256: digest,
    repository: "fixture/repo",
    environment: "staging",
    images,
    schemaJournals: {},
    observedAt: new Date(time).toISOString(),
    payload: {
      routeExecutions: [],
      inventory: deployments.map((entry) => ({
        ...entry,
        replicas: 1,
        podUids: [`pod-${entry.name}`],
      })),
      workers: deployments.map((entry) => ({
        deployment: entry.name,
        service: entry.service,
        imageKey: entry.imageKey,
        podUid: `pod-${entry.name}`,
        ready: true,
        imageId: `fixture@sha256:${digest}`,
        snapshot: {
          state: "ACTIVE",
          workerId: `pod-${entry.name}`,
          candidateSha: sha,
          repository: "fixture/repo",
          environment: "staging",
          policySha256: digest,
          readerSha256: digest,
          configSha256: digest,
          currentConfigSha256: digest,
          observedAt: new Date(time).toISOString(),
        },
      })),
    },
  };
  const paths = [
    "/api/billing/checkout/session",
    "/api/billing/checkout/session",
    "/api/billing/free/activate",
    "/api/billing/learners/fixture-learner/subjects",
    "/api/billing/apple/verify",
    "/api/billing/fixture-tenant/allocate",
  ];
  const counts = Object.fromEntries(
    REQUIRED_ENROLLMENT_ROUTES.map((route) => [route, 0]),
  );
  const plan = {
    schema: "aivo.enrollment-route-plan/v1",
    environment: "staging",
    candidateSha: sha,
    manifestSha256: digest,
    fixtureAuthorizationSha256: digest,
    mutationAuthoritySha256: digest,
    observationWindowMs: 1000,
    origins: { web: "https://web.invalid", billing: "https://billing.invalid" },
    providerOrigins: ["https://provider.invalid"],
    routes: REQUIRED_ENROLLMENT_ROUTES.map((route, i) => ({
      route,
      service: [0, 3].includes(i) ? "web" : "billing",
      ...(route === "provider-assignment" ? { paymentProvider: "apple" } : {}),
      database: { sql: "SELECT $1 AS snapshot", params: [route] },
      provider: {
        url: `https://provider.invalid/${route}`,
        statePath: ["state"],
        writeIdsPath: ["writeIds"],
        sandboxAssertion: { path: ["livemode"], equals: false },
        headers: { Authorization: "AIVO_ROUTE_AUTH" },
      },
      ...Object.fromEntries(
        ["allowed", "denied"].map((variant) => [
          variant,
          {
            method: route === "subject-enrollment" ? "PUT" : "POST",
            path: paths[i],
            body: { fixture: variant, route },
            headers: { Authorization: "AIVO_ROUTE_AUTH" },
            ...(variant === "allowed"
              ? { expectation: { path: ["ok"], equals: true } }
              : {}),
          },
        ]),
      ),
    })),
  };
  const context = {
    candidate,
    runtime,
    repository: "fixture/repo",
    environment: "staging",
    approval: { verified: true },
    now: () => time,
    env: { AIVO_ROUTE_AUTH: "synthetic-only" },
    workflowRun: {
      id: "1",
      path: ".github/workflows/enrollment-route-certification.yml",
      attempt: 1,
    },
  };
  const state = (route) => ({
    state: [counts[route]],
    writeIds: counts[route] ? [`synthetic-${counts[route]}`] : [],
  });
  const io = {
    serving: async () => {},
    database: async (query) => state(query.params[0]),
    provider: async (config) => ({
      ...state(config.url.split("/").at(-1)),
      livemode: false,
    }),
    request: async (_url, request) => {
      calls++;
      if (request.body.route === "subject-enrollment" && request.method !== "PUT") return { status: 405, body: {} };
      if (request.body.fixture === "allowed") {
        counts[request.body.route]++;
        return { status: 201, body: { ok: true } };
      }
      return { status: 409, body: { code: "UNSUPPORTED_FEATURE" } };
    },
    wait: async (ms) => {
      time += ms;
    },
  };
  return { plan, context, io, calls: () => calls, counts };
}
