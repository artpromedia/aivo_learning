import { assertBootEnv, BootEnvError } from "@aivo/security";
import { buildApp } from "./server.js";
import { bootEnvContract } from "./boot-env.js";
import { handwritingBootProblems } from "./services/handwriting-provider.js";

export { buildApp } from "./server.js";
export * from "./services/provider-interface.js";
export * from "./services/provider-registry.js";
export * from "./services/rule-based-recognizer.js";
export * from "./services/expression-parser.js";
export * from "./services/geometry-work-analyzer.js";
export * from "./services/stroke-feature-extractor.js";
export * from "./services/verification.js";
export * from "./services/handwriting-provider.js";

const PORT = parseInt(process.env.PORT || process.env.MATH_RECOGNIZER_PORT || "3062", 10);

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);
  // A half-configured owned handwriting reader fails the rollout.
  const handwritingProblems = handwritingBootProblems();
  if (handwritingProblems.length > 0) {
    const error = new BootEnvError("math-recognizer-svc", handwritingProblems);
    if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging") throw error;
    console.warn(error.message);
  }

  buildApp()
    .then((app) => app.listen({ port: PORT, host: "0.0.0.0" }))
    .then(() => {
      console.log(`Math recognizer service listening on port ${PORT}`);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
