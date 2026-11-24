/** Verifies an operator-mounted certificate. Does not run, invent or seal evaluations. */
import { collectAssessmentCertificationErrors } from "../src/services/baseline-item-mode.js";
import { STUDIO_MODEL_POLICY, STUDIO_PROMPT_VERSION } from "../src/services/discovery-studio-scoring.js";

const errors = collectAssessmentCertificationErrors(
  { ...process.env, ASSESSMENT_SCORECARD_PATH: process.env.ASSESSMENT_STUDIO_SCORECARD_PATH },
  undefined,
  {promptVersion:STUDIO_PROMPT_VERSION,modelPolicyVersion:STUDIO_MODEL_POLICY},
);
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else {
  console.log("Verified Discovery Studio generation scorecard and assessment image binding.");
}
