import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
function check(rules, source) {
  return rules.flatMap(([file, needles]) => {
    let text;
    try { text = source(file); } catch { text = ""; }
    return needles.filter((needle) => !text.includes(needle)).map((needle) => ({
      severity: "P1", file, line: 1, message: `learner-stage guardrail missing: ${needle}`,
    }));
  });
}
export function stageParityFindings(source = read) {
  return check([
    ["apps/mobile/src/routeParity.ts", ['"stage/[tutorId]"', 'component: "TutorStage"', '"resume"', '"assignmentVersion"']],
    ["apps/web/src/components/learner/stage/LearnerStageHost.tsx", ["stageWorkspaceRegistered", "!supported"]],
    ["apps/mobile/src/components/learner-stage/LearnerStageHost.native.tsx", ["stageWorkspaceRegistered", "!supported"]],
    ["packages/stage-runtime/src/learner/capability-matrix.ts", ['ink: "device-proof-pending"', 'spatial: "device-proof-pending"', '"speech-eval": "device-proof-pending"', 'READ_ALOUD_CAPTURE_STATUS: EvidenceStatus = "not-enabled"', "readAloudPlaybackServed === true"]],
    ["packages/lesson-shell/src/learner-stage-projection.ts", ["spatialWorkspaceV1", 'inputKinds.includes("manipulation")']],
  ], source);
}
export function stageAdaptiveFindings(source = read) {
  return check([
    ["apps/web/src/lib/lesson-shell/useLearnerStageSession.ts", ['type: "PATCH_RECEIVED"', "requestSupport:", "current.answer("]],
    ["apps/web/src/lib/api/lesson-shell.ts", ["/adapt", "LearnerStageCapabilities"]],
    ["services/learning-svc/src/routes/lesson-shell.ts", ["projectLearnerStageScaffold(", "learnerStagePatch", "basePlanVersion"]],
    ["packages/stage-runtime/src/learner/machine.ts", ["PATCH_RECEIVED", "parkedDrafts", "pending"]],
    ["packages/stage-runtime/src/learner/apply-scaffold-patch.ts", ["draft", "revision"]],
  ], source);
}
