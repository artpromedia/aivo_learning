/**
 * CX10 (HM1): no clip reaches a photosensitive learner without passing the
 * flash check. The thresholds come from WCAG 2.2 SC 2.3.1 (see the header of
 * src/photosensitivity-frames.ts). These tests use synthetic frames for the method
 * and real FFmpeg encodes for the decoder.
 */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ApprovedGeneratedClip, GeneratedClipSpec } from "@aivo/lesson-media";
import {
  buildGeneratedClipCacheKey,
  checkDecodedFramesPhotosensitivity as checkClipPhotosensitivity,
  composeSlideshowWithApprovedClips,
  decodeClipFramesForFlashCheck,
  evaluateGeneratedClipGates,
  FLASH_CHECK_METHOD,
  generateOrReuseReserveClip,
  isClipEligibleForSceneInsertion,
  type FlashCheckInput,
  type GeneratedClipGateHooks,
  type SampledClipFrame,
} from "../src/index.js";
import { ReserveGeneratedClipStore, TenantVideoBudgetTracker } from "./fixtures/generated-clip-test-doubles.js";

type Rgb = readonly [number, number, number];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
const RED: Rgb = [255, 0, 0];
/** sRGB 127 grey: relative luminance 0.212, the same as pure red (0.2126). */
const RED_LUMINANCE_GREY: Rgb = [127, 127, 127];
/** sRGB 237 grey: relative luminance about 0.85, so a change to white is never a general flash. */
const LIGHT_GREY: Rgb = [237, 237, 237];
/** sRGB 225 grey: relative luminance about 0.75, below the 0.80 darker-state limit. */
const BELOW_LIMIT_GREY: Rgb = [225, 225, 225];

const W = 100;
const H = 75;

/**
 * A clip of `durationMs` at `fps`, every frame painted by `paint(time, x, y)`.
 * 100 x 75 px: at the 1024 px reference width a cell is one pixel and a
 * 10 degree field is 33 x 25 cells.
 */
function clip(fps: number, durationMs: number, paint: (timeMs: number, x: number, y: number) => Rgb): FlashCheckInput {
  const count = Math.floor((durationMs * fps) / 1000);
  const frames = [];
  for (let i = 0; i < count; i++) {
    const t = (i * 1000) / fps;
    const rgba = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [r, g, b] = paint(t, x, y);
        const o = (y * W + x) * 4;
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = 255;
      }
    }
    frames.push({ timestampMs: t, width: W, height: H, rgba });
  }
  return { frameRateHz: fps, durationMs, frames };
}

/** Alternates between two colours `hz` times a second (one flash per cycle). */
function alternating(hz: number, a: Rgb, b: Rgb) {
  return (t: number) => (Math.floor((t * 2 * hz) / 1000 + 1e-9) % 2 === 0 ? a : b);
}

/** A square of `size` px at (10, 10) that alternates; the rest stays grey. */
function flashingSquare(hz: number, size: number) {
  const flash = alternating(hz, BLACK, WHITE);
  return (t: number, x: number, y: number): Rgb =>
    x >= 10 && x < 10 + size && y >= 10 && y < 10 + size ? flash(t) : RED_LUMINANCE_GREY;
}

describe("CX10 WCAG 2.3.1 general flash threshold", () => {
  it("fails a full-frame black and white flicker at 4 Hz", () => {
    const r = checkClipPhotosensitivity(clip(24, 3000, alternating(4, BLACK, WHITE)));
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual(["general_flash"]);
    expect(r.maxGeneralFlashesPerSecond).toBe(4);
    expect(r.method).toBe(FLASH_CHECK_METHOD);
    expect(r.analyzedFrameCount).toBe(72);
  });

  it("passes the same flicker at 3 Hz, the most WCAG allows, and slower", () => {
    for (const hz of [3, 2, 1]) {
      const r = checkClipPhotosensitivity(clip(24, 3000, alternating(hz, BLACK, WHITE)));
      expect(r.passed, `${hz} Hz`).toBe(true);
      expect(r.maxGeneralFlashesPerSecond).toBe(hz);
    }
  });

  it("finds a 4 Hz flicker at 30 fps and 25 fps, where a half period is not a whole number of frames", () => {
    for (const fps of [30, 25]) {
      const r = checkClipPhotosensitivity(clip(fps, 3000, alternating(4, BLACK, WHITE)));
      expect(r.failures, `${fps} fps`).toContain("general_flash");
    }
  });

  it("passes a flashing square inside 25% of a 10 degree field, and fails a larger one", () => {
    // A field is 33 x 25 = 825 cells; 25% is 206.
    const small = checkClipPhotosensitivity(clip(24, 3000, flashingSquare(6, 12))); // 144 cells
    expect(small.passed).toBe(true);
    const large = checkClipPhotosensitivity(clip(24, 3000, flashingSquare(6, 18))); // 324 cells
    expect(large.passed).toBe(false);
    expect(large.failures).toEqual(["general_flash"]);
  });

  it("counts a flash that reaches its area over two frames, as a staggered or rolling flicker does", () => {
    // An 18 x 18 square at 6 Hz whose bottom half changes one frame after its
    // top half: each half is 162 cells, under 25% of a field; together 324.
    const top = alternating(6, BLACK, WHITE);
    const staggered = (t: number, x: number, y: number): Rgb => {
      if (x < 10 || x >= 28 || y < 10 || y >= 28) return RED_LUMINANCE_GREY;
      return y < 19 ? top(t) : top(Math.max(0, t - 1000 / 24));
    };
    expect(checkClipPhotosensitivity(clip(24, 3000, staggered)).failures).toEqual(["general_flash"]);
  });

  it("ignores a flicker whose darker state is at or above 0.80, and fails one whose darker state is below", () => {
    const bright = checkClipPhotosensitivity(clip(24, 3000, alternating(6, WHITE, LIGHT_GREY)));
    expect(bright.passed).toBe(true);
    const dimmer = checkClipPhotosensitivity(clip(24, 3000, alternating(6, WHITE, BELOW_LIMIT_GREY)));
    expect(dimmer.failures).toEqual(["general_flash"]);
  });

  it("passes a slow fade between black and white", () => {
    const fade = (t: number): Rgb => {
      const phase = (t % 4000) / 2000; // 0..2: up for 2 s, down for 2 s
      const level = Math.round(255 * (phase <= 1 ? phase : 2 - phase));
      return [level, level, level];
    };
    const r = checkClipPhotosensitivity(clip(24, 8000, fade));
    expect(r.passed).toBe(true);
    expect(r.maxGeneralFlashesPerSecond).toBeLessThanOrEqual(1);
  });

  it("passes a steady frame and counts every frame it analysed", () => {
    const r = checkClipPhotosensitivity(clip(30, 6000, () => RED_LUMINANCE_GREY));
    expect(r).toMatchObject({ passed: true, analyzedFrameCount: 180, frameRateHz: 30, maxGeneralFlashesPerSecond: 0, maxRedFlashesPerSecond: 0 });
  });
});

describe("CX10 WCAG 2.3.1 red flash threshold", () => {
  it("fails saturated red against a grey of the same luminance at 6 Hz, which is no general flash", () => {
    const r = checkClipPhotosensitivity(clip(24, 3000, alternating(6, RED, RED_LUMINANCE_GREY)));
    expect(r.failures).toEqual(["red_flash"]);
    expect(r.maxGeneralFlashesPerSecond).toBe(0);
    expect(r.maxRedFlashesPerSecond).toBeGreaterThan(3);
  });

  it("passes the same red change at 3 Hz", () => {
    const r = checkClipPhotosensitivity(clip(24, 3000, alternating(3, RED, RED_LUMINANCE_GREY)));
    expect(r.passed).toBe(true);
  });

  it("does not count a change between two colours when neither is a saturated red", () => {
    const blue: Rgb = [0, 0, 255];
    const green: Rgb = [0, 160, 0];
    const r = checkClipPhotosensitivity(clip(24, 3000, alternating(6, blue, green)));
    expect(r.maxRedFlashesPerSecond).toBe(0);
  });
});

describe("CX10 frames that cannot show every flash fail closed", () => {
  const steady = () => RED_LUMINANCE_GREY;

  it("refuses no frames", () => {
    expect(checkClipPhotosensitivity({ frameRateHz: 24, durationMs: 6000, frames: [] }).failures).toEqual(["frames_unavailable"]);
  });

  it("refuses frames below 10 fps", () => {
    expect(checkClipPhotosensitivity(clip(8, 6000, steady)).failures).toEqual(["frame_rate_too_low"]);
  });

  it("refuses a gap in the frames, which a flash could hide in", () => {
    const input = clip(24, 6000, steady);
    const gapped = { ...input, frames: input.frames.filter((_, i) => i !== 40 && i !== 41) };
    expect(checkClipPhotosensitivity(gapped).failures).toEqual(["frames_incomplete"]);
  });

  it("refuses frames that stop short of the clip's end or start late", () => {
    const input = clip(24, 6000, steady);
    expect(checkClipPhotosensitivity({ ...input, durationMs: 8000 }).failures).toEqual(["frames_incomplete"]);
    expect(checkClipPhotosensitivity({ ...input, frames: input.frames.slice(5) }).failures).toEqual(["frames_incomplete"]);
  });

  it("refuses frames of different sizes, short pixel buffers or out-of-order timestamps", () => {
    const input = clip(24, 3000, steady);
    const resized = input.frames.map((f, i) => (i === 10 ? { ...f, width: W - 1 } : f));
    expect(checkClipPhotosensitivity({ ...input, frames: resized }).failures).toEqual(["frames_inconsistent"]);
    const short = input.frames.map((f, i) => (i === 10 ? { ...f, rgba: f.rgba.subarray(4) } : f));
    expect(checkClipPhotosensitivity({ ...input, frames: short }).failures).toEqual(["frames_inconsistent"]);
    const reordered = [...input.frames];
    [reordered[10], reordered[11]] = [reordered[11]!, reordered[10]!];
    expect(checkClipPhotosensitivity({ ...input, frames: reordered }).failures).toEqual(["frames_inconsistent"]);
    expect(checkClipPhotosensitivity({ ...input, frameRateHz: Number.NaN }).failures).toEqual(["frames_inconsistent"]);
  });
});

describe("CX10 the flash check is a fail-closed clip gate", () => {
  const frames: SampledClipFrame[] = [
    { frameIndex: 0, timestampMs: 0, frameDigest: "sha256:" + "1".repeat(64) },
    { frameIndex: 1, timestampMs: 3000, frameDigest: "sha256:" + "2".repeat(64) },
  ];
  const lessonScriptText = "Comparing fractions with visual bars. Thirds are larger pieces than fourths so 2/3 is greater than 2/4.";
  const prompt = "Flat vector animation of two fraction bars showing 2/3 larger than 2/4 on a clean light canvas";

  function spec(overrides: Partial<GeneratedClipSpec> = {}): GeneratedClipSpec {
    const base = { objectiveCode: "MATH.4.NF.A.2", deliveryLevel: "grade_4", locale: "en", scriptDerivedPrompt: prompt, modelSlug: "wan-video" };
    return {
      clipId: "clip-cx10",
      sceneId: "s-concept",
      ...base,
      durationSec: 6,
      sourceSceneFactRefs: ["steps[2]"],
      containsPersonalData: false,
      cacheKey: buildGeneratedClipCacheKey(base),
      ...overrides,
    };
  }

  function hooks(decoded: (durationMs: number) => FlashCheckInput): GeneratedClipGateHooks {
    return {
      classifyFrameSafety: async () => ({ allowed: true, classifierVersion: "aivo-safety/1.0", maxRiskScore: 0.01 }),
      checkDepictionPolicy: async () => ({ allowed: true, realisticPersonDetected: false, childFaceDetected: false }),
      extractOnScreenText: async () => ({ detectedStrings: ["2/3"] }),
      reviewWithVisionAgent: async () => ({ verdict: "approved", reviewerModelId: "ws9-vision-reviewer", reasons: [] }),
      decodeFramesForFlashCheck: async ({ spec: s }) => decoded(s.durationSec * 1000),
    };
  }
  const steadyClip = (ms: number) => clip(24, ms, () => RED_LUMINANCE_GREY);
  const flashingClip = (ms: number) => clip(24, ms, alternating(5, BLACK, WHITE));

  it("passes a steady clip and records the result on the receipt", async () => {
    const receipt = await evaluateGeneratedClipGates({ spec: spec(), frames, lessonScriptText, hooks: hooks(steadyClip) });
    expect(receipt.passed).toBe(true);
    expect(receipt.photosensitivity).toMatchObject({ passed: true, method: FLASH_CHECK_METHOD, analyzedFrameCount: 144 });
    expect(receipt.checks.map((c) => c.check)).toContain("photosensitivity_flash_check");
  });

  it("rejects a flashing clip that every other gate approved", async () => {
    const receipt = await evaluateGeneratedClipGates({ spec: spec(), frames, lessonScriptText, hooks: hooks(flashingClip) });
    expect(receipt.passed).toBe(false);
    expect(receipt.visionReviewerVerdict).toBe("approved");
    expect(receipt.rejectionReasons).toEqual(["photosensitivity:general_flash"]);
    expect(receipt.photosensitivity?.passed).toBe(false);
  });

  it("rejects a clip when the frame decoder is missing or fails", async () => {
    const { decodeFramesForFlashCheck: _omitted, ...withoutDecoder } = hooks(steadyClip);
    const missing = await evaluateGeneratedClipGates({ spec: spec(), frames, lessonScriptText, hooks: withoutDecoder });
    expect(missing.passed).toBe(false);
    expect(missing.rejectionReasons).toContain("photosensitivity_check_unavailable");
    expect(missing.photosensitivity).toBeUndefined();

    const crashed = await evaluateGeneratedClipGates({
      spec: spec(),
      frames,
      lessonScriptText,
      hooks: { ...hooks(steadyClip), decodeFramesForFlashCheck: async () => { throw new Error("ffmpeg exited 1"); } },
    });
    expect(crashed.passed).toBe(false);
    expect(crashed.rejectionReasons).toContain("photosensitivity_check_error");
  });

  it("passes the rendered clip's path to the decoder, and caches no flashing clip", async () => {
    const seen: Array<string | undefined> = [];
    const cache = new ReserveGeneratedClipStore();
    const outcome = await generateOrReuseReserveClip({
      trigger: "reserve_ahead_of_time",
      tenantId: "tenant-cx10",
      spec: spec(),
      lessonScriptText,
      gpuProfileId: "runpod-l40s-48gb",
      cache,
      budgetTracker: new TenantVideoBudgetTracker({ defaultDailyCapUsd: 100 }),
      generateClip: async () => ({ videoPath: "/tmp/cx10-flashing.mp4", durationMs: 6000, checksum: "sha256:" + "f".repeat(64), frames }),
      gateHooks: {
        ...hooks(flashingClip),
        decodeFramesForFlashCheck: async ({ spec: s, videoPath }) => {
          seen.push(videoPath);
          return flashingClip(s.durationSec * 1000);
        },
      },
    });
    expect(seen).toEqual(["/tmp/cx10-flashing.mp4"]);
    expect(outcome.status).toBe("rejected");
    expect(outcome.reason).toBe("photosensitivity:general_flash");
    expect(cache.get(spec().cacheKey)).toBeNull();
  });

  it("reuses a cached clip only when its receipt carries a passed flash check", async () => {
    // A cache written before the check existed still holds a clip whose
    // receipt has no flash result. It is generated and checked again, never served.
    const cache = new ReserveGeneratedClipStore();
    const receipt = await evaluateGeneratedClipGates({ spec: spec(), frames, lessonScriptText, hooks: hooks(steadyClip) });
    const { photosensitivity: _none, ...oldReceipt } = receipt;
    const old: ApprovedGeneratedClip = {
      spec: spec(),
      videoPath: "/tmp/cx10-old.mp4",
      durationMs: 6000,
      checksum: "sha256:" + "d".repeat(64),
      gateReceipt: oldReceipt,
      fromCache: false,
    };
    expect(cache.put(old)).toBe(true);
    let generated = 0;
    const run = () => generateOrReuseReserveClip({
      trigger: "reserve_ahead_of_time",
      tenantId: "tenant-cx10",
      spec: spec(),
      lessonScriptText,
      gpuProfileId: "runpod-l40s-48gb",
      cache,
      budgetTracker: new TenantVideoBudgetTracker({ defaultDailyCapUsd: 100 }),
      generateClip: async () => {
        generated += 1;
        return { videoPath: "/tmp/cx10-fresh.mp4", durationMs: 6000, checksum: "sha256:" + "a".repeat(64), frames };
      },
      gateHooks: hooks(steadyClip),
    });
    const first = await run();
    expect(first.status).toBe("approved");
    expect(generated).toBe(1);
    expect(first.clip?.videoPath).toBe("/tmp/cx10-fresh.mp4");
    expect(first.clip?.gateReceipt.photosensitivity?.passed).toBe(true);
    // The checked clip replaced the old entry and is the one reused.
    const second = await run();
    expect(second.status).toBe("reused_from_cache");
    expect(generated).toBe(1);
    expect(second.clip?.gateReceipt.photosensitivity?.passed).toBe(true);
  });

  it("never inserts a clip whose receipt has no passed flash check, including one cached before the check", async () => {
    const receipt = await evaluateGeneratedClipGates({ spec: spec(), frames, lessonScriptText, hooks: hooks(steadyClip) });
    const approved: ApprovedGeneratedClip = {
      spec: spec(),
      videoPath: "/tmp/cx10-steady.mp4",
      durationMs: 6000,
      checksum: "sha256:" + "e".repeat(64),
      gateReceipt: receipt,
      fromCache: false,
    };
    expect(isClipEligibleForSceneInsertion(approved)).toEqual({ eligible: true });
    const inserted = composeSlideshowWithApprovedClips({
      scenes: [{ scene: { id: "s-concept" } as never, durationMs: 6000, slideshowFramePath: "/tmp/scene-0.png" }],
      approvedClips: [approved],
      requestedMode: "deterministic_plus_generated_clips",
    });
    expect(inserted.segments[0]).toMatchObject({
      kind: "generated_clip",
      photosensitivity: { passed: true, method: FLASH_CHECK_METHOD, methodVersion: 1 },
    });

    // A receipt from before CX10: four checks, all passed, no flash check.
    const { photosensitivity: _none, ...oldReceipt } = receipt;
    const old: ApprovedGeneratedClip = {
      ...approved,
      fromCache: true,
      gateReceipt: { ...oldReceipt, checks: receipt.checks.filter((c) => c.check !== "photosensitivity_flash_check") },
    };
    expect(isClipEligibleForSceneInsertion(old).eligible).toBe(false);

    // Five passed checks but no flash result: still refused.
    const noResult: ApprovedGeneratedClip = { ...approved, gateReceipt: oldReceipt };
    expect(isClipEligibleForSceneInsertion(noResult)).toEqual({ eligible: false, reason: "photosensitivity_not_passed" });

    const plan = composeSlideshowWithApprovedClips({
      scenes: [{ scene: { id: "s-concept" } as never, durationMs: 6000, slideshowFramePath: "/tmp/scene-0.png" }],
      approvedClips: [noResult],
      requestedMode: "deterministic_plus_generated_clips",
    });
    expect(plan.effectiveMode).toBe("deterministic_video");
    expect(plan.insertedClipIds).toEqual([]);
    expect(plan.rejectedClipIds).toEqual([{ clipId: "clip-cx10", reason: "photosensitivity_not_passed" }]);
  });
});

function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-hide_banner", "-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
const FFMPEG = hasFfmpeg();

describe.skipIf(!FFMPEG)("CX10 flash check on real encoded clips (FFmpeg present)", () => {
  async function encode(dir: string, name: string, lavfi: string, codecArgs: string[]): Promise<string> {
    const out = join(dir, name);
    execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-f", "lavfi", "-i", lavfi, ...codecArgs, out], { stdio: "pipe" });
    return out;
  }

  it("decodes every frame and fails a 5 Hz flashing clip, passes a steady one", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cx10-"));
    try {
      const h264 = ["-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18"];
      // White for 0.1 s, black for 0.1 s: 5 flashes a second.
      const flashing = await encode(dir, "flashing.mp4", "color=c=black:s=320x240:r=24:d=6,geq=lum='if(lt(mod(T,0.2),0.1),255,0)':cb=128:cr=128", h264);
      const steady = await encode(dir, "steady.mp4", "color=c=0x7f7f7f:s=320x240:r=24:d=6", h264);

      const flashingFrames = await decodeClipFramesForFlashCheck(flashing);
      expect(flashingFrames.frameRateHz).toBe(24);
      expect(flashingFrames.frames).toHaveLength(144);
      expect(flashingFrames.frames[0]!.width).toBe(300);
      const flashingResult = checkClipPhotosensitivity(flashingFrames);
      expect(flashingResult.failures).toEqual(["general_flash"]);
      expect(flashingResult.maxGeneralFlashesPerSecond).toBeGreaterThan(3);

      const steadyResult = checkClipPhotosensitivity(await decodeClipFramesForFlashCheck(steady));
      expect(steadyResult.passed).toBe(true);
      expect(steadyResult.analyzedFrameCount).toBe(144);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it("refuses a file that is not a video", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cx10-"));
    try {
      const notVideo = join(dir, "not-video.mp4");
      execFileSync("sh", ["-c", `printf 'not a video' > "$1"`, "sh", notVideo]);
      await expect(decodeClipFramesForFlashCheck(notVideo)).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
