import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Stage-owned learner surfaces must play and capture only through the shared stage media owner.
const root = join(__dirname, "..", "..", "..");
const scoped = ["components/learner/stage", "components/learner/lesson-shell", "components/learner/kindergarten", "lib/lesson-shell"];
// webMediaPort owns playback/capture; clientCapabilities only feature-detects TTS for the capability handshake.
const owners = new Set(["components/learner/stage/webMediaPort.ts", "lib/lesson-shell/clientCapabilities.ts"]);
const direct = /\bspeechSynthesis\b|SpeechSynthesisUtterance|new Audio\(|getUserMedia|new MediaRecorder/;
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : files(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}
describe("stage audio ownership", () => {
  it("no stage, lesson-shell, studio or K surface calls the Web Speech/Audio/recorder APIs directly", () => {
    const offenders = scoped.flatMap((dir) => files(join(root, dir))).map((path) => relative(root, path).split("\\\\").join("/"))
      .filter((path) => !owners.has(path) && direct.test(readFileSync(join(root, path), "utf8")));
    expect(offenders).toEqual([]);
  });
});
