import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { checkClipPhotosensitivity, runProcess } from "../src/index.js";

let work: string;

async function clip(name: string, filter?: string, frames = 81): Promise<string> {
  const output = join(work, `${name}.mp4`);
  await runProcess("ffmpeg", [
    "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=32x32:r=16",
    ...(filter ? ["-vf", filter] : []),
    "-frames:v", String(frames), "-an", "-c:v", "libx264", "-y", output,
  ], { timeoutMs: 15_000 });
  return output;
}

beforeAll(async () => { work = await mkdtemp(join(tmpdir(), "aivo-clip-flash-")); });
afterAll(async () => { await rm(work, { recursive: true, force: true }); });

describe("CC12 decoded photosensitivity screen", () => {
  it("accepts still media and exactly three general flashes per second", async () => {
    const still = await clip("static");
    const slow = await clip("three-per-second", "drawbox=color=white:t=fill:enable='lt(mod(t*3,1),0.5)'");
    for (const path of [still, slow]) {
      expect(await checkClipPhotosensitivity(path)).toMatchObject({ passed: true, frameCount: 81, reasonCodes: [] });
    }
  });

  it("refuses a four-per-second general flash using every decoded frame", async () => {
    const path = await clip("general", "drawbox=color=white:t=fill:enable='lt(mod(n,4),2)'");
    expect(await checkClipPhotosensitivity(path)).toMatchObject({
      passed: false, frameCount: 81, generalFlashExceeded: true, redFlashExceeded: false,
      reasonCodes: ["flash_threshold_exceeded"],
    });
  });

  it("refuses dark saturated-red flashes below the general luminance threshold", async () => {
    const path = await clip("red-only", "drawbox=color=0x900000:t=fill:enable='lt(mod(n,4),2)'");
    expect(await checkClipPhotosensitivity(path)).toMatchObject({
      passed: false, frameCount: 81, generalFlashExceeded: false, redFlashExceeded: true,
      reasonCodes: ["flash_threshold_exceeded"],
    });
  });

  it("distinguishes malformed, truncated and canceled decodes from actual flashes", async () => {
    const invalid = join(work, "invalid.mp4");
    await writeFile(invalid, "not a video");
    const short = await clip("short", undefined, 80);
    const long = await clip("long", undefined, 82);
    const valid = await clip("aborted");
    for (const [path, signal] of [[invalid], [short], [long], [valid, AbortSignal.abort()]] as const) {
      expect(await checkClipPhotosensitivity(path, { signal })).toMatchObject({
        passed: false, reasonCodes: ["photosensitivity_unavailable"],
      });
    }
  });
});
