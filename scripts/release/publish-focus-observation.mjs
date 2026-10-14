import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { importFocusCertification } from "./import-focus-certification.mjs";

const sha = process.env.CANDIDATE_SHA;
const bytes = readFileSync(process.env.RELEASE_MANIFEST_FILE);
const manifest = JSON.parse(bytes);
if (manifest.commit !== sha) throw new Error("manifest candidate mismatch");
const manifestSha256 = createHash("sha256").update(bytes).digest("hex");
const payload = importFocusCertification({
  evidence: process.env.FOCUS_EVIDENCE_FILE,
  sha,
  manifestSha256,
});
const doc = {
  schema: "aivo.protected-launch-observation/v1",
  kind: "focus-certification",
  candidateSha: sha,
  manifestSha256,
  repository: process.env.GITHUB_REPOSITORY,
  environment: process.env.TARGET_ENVIRONMENT,
  images: manifest.images,
  schemaJournals: JSON.parse(readFileSync(process.env.SCHEMA_JOURNALS_FILE)),
  observedAt: new Date().toISOString(),
  workflowRun: {
    id: process.env.GITHUB_RUN_ID,
    attempt: Number(process.env.GITHUB_RUN_ATTEMPT),
    path: ".github/workflows/focus-physical-certification.yml",
  },
  payload,
};
writeFileSync(
  process.env.FOCUS_OBSERVATION_OUT,
  `${JSON.stringify(doc, null, 2)}\n`,
);
process.exitCode = payload.exitCode;
