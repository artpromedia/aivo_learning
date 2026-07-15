import { assertServiceProductionEnv } from "@aivo/security";
import { assertBootEnv } from "@aivo/security";
import { buildApp } from "./server.js";
import { bootEnvContract } from "./boot-env.js";

export { buildApp } from "./server.js";
export * from "./services/homework-step-engine.js";
export * from "./services/homework-profile-adapter.js";
export * from "./services/focus-monitor.js";
export * from "./services/self-regulation-recommender.js";
export * from "./services/homework-ocr.js";

const PORT = parseInt(process.env.PORT || process.env.HOMEWORK_PORT || "3065", 10);

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  // Fail-closed env preflight: throws (and the pod crash-loops visibly) in
  // production/staging on missing/placeholder/localhost configuration; in dev
  // it only returns a report. Sessions persist to Postgres, the audit client
  // signs with INTERNAL_SERVICE_TOKEN, and the enterprise auth hook enforces
  // INTERNAL_SERVICE_KEY.
  const envReport = assertServiceProductionEnv("homework-svc", [
    { name: "DATABASE_URL", format: "postgres" },
    { name: "INTERNAL_SERVICE_TOKEN" },
    { name: "INTERNAL_SERVICE_KEY" },
  ]);
  if (!envReport.ok) {
    console.warn(`homework-svc env preflight: ${envReport.problems.join("; ")}`);
  }
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  buildApp()
    .then((app) => app.listen({ port: PORT, host: "0.0.0.0" }))
    .then(() => {
      console.log(`Homework service listening on port ${PORT}`);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
