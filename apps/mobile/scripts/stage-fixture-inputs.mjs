import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const STAGE_FIXTURE_INPUTS = [
  "MAESTRO_STAGE_TASK_ID",
  "MAESTRO_STAGE_WRONG_OPTION",
  "MAESTRO_STAGE_CORRECT_OPTION",
];

export function missingStageFixtureInputs(flows, env) {
  const selected = flows.some((flow) => /(?:^|\/)learner-stage-v1(?:\.yaml)?$/.test(flow));
  return selected ? STAGE_FIXTURE_INPUTS.filter((name) => !env[name]?.trim()) : [];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flows = [process.env.ANDROID_SELECTED_FLOWS, process.env.IOS_SELECTED_FLOWS]
    .filter(Boolean).join(" ").split(/\s+/);
  console.log(missingStageFixtureInputs(flows, process.env).join(" "));
}
