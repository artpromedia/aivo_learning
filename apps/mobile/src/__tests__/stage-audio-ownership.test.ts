import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

// Stage-owned native surfaces speak and record only through the shared stage media owner or its routed seams.
const root = join(import.meta.dirname, "..");
const scoped = ["components/learner-stage", "components/stage", "components/teaching", "components/kindergarten", "components/lessonShell.tsx"];
// nativeMediaPort owns playback/capture; StageAudioControlsNative hosts its recorder hook (capture build only); stageSpeech is the routed compatibility seam.
const owners = new Set(["components/learner-stage/nativeMediaPort.ts", "components/learner-stage/StageAudioControlsNative.tsx", "components/stage/stageSpeech.ts"]);
const direct = /from ["']expo-speech["']|from ["']expo-av["']|useAudioRecorder|createAudioPlayer|requestRecordingPermissionsAsync/;
function files(path: string): string[] {
  if (!statSync(path).isDirectory()) return /\.(ts|tsx)$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : [];
  return readdirSync(path).flatMap((name) => name === "__tests__" ? [] : files(join(path, name)));
}
test("no stage, studio, K or lesson-shell surface calls expo-speech/expo-audio directly", () => {
  const offenders = scoped.flatMap((entry) => files(join(root, entry))).map((path) => relative(root, path).split("\\").join("/"))
    .filter((path) => !owners.has(path) && direct.test(readFileSync(join(root, path), "utf8")));
  assert.deepEqual(offenders, []);
});
