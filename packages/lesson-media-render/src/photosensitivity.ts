import { stat } from "node:fs/promises";
import { resolve } from "node:path";

import { runProcess } from "./process.js";

const MAX_CLIP_BYTES = 32 * 1024 * 1024;
const MAX_WIDTH = 1280;
const MAX_HEIGHT = 720;
const CLIP_FRAMES = 81;
const FLASH_WINDOW_MS = 1000;
// A flash takes two opposing transitions. WCAG allows three flashes in a
// second. Eight transitions are therefore enough to refuse a window.
const TRANSITIONS_TO_REFUSE = 8;
const LUMINANCE_CHANGE = 0.1;
const DARKER_LUMINANCE_LIMIT = 0.8;
const RED_SATURATION = 0.8;
const RED_CHROMATICITY_DISTANCE_SQUARED = 0.2 ** 2;
const CHECKER = "wcag-2.3.1-decoded/v1";

const SRGB_LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const channel = i / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
});

export interface ClipPhotosensitivityCheck {
  passed: boolean;
  checker: typeof CHECKER;
  modelRef: null;
  modelDigest: null;
  reasonCodes: Array<"flash_threshold_exceeded" | "photosensitivity_unavailable">;
  frameCount: number;
  generalFlashExceeded: boolean;
  redFlashExceeded: boolean;
}

export interface ClipPhotosensitivityOptions {
  ffmpegPath?: string;
  ffprobePath?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

class TransitionHistory {
  private readonly indices: Uint8Array;
  private readonly counts: Uint8Array;

  constructor(pixelCount: number, private readonly timestamps: readonly number[]) {
    this.indices = new Uint8Array(pixelCount * TRANSITIONS_TO_REFUSE);
    this.counts = new Uint8Array(pixelCount);
  }

  record(pixel: number, index: number): boolean {
    const cursor = this.counts[pixel]!;
    const at = pixel * TRANSITIONS_TO_REFUSE;
    this.indices[at + (cursor % TRANSITIONS_TO_REFUSE)] = index;
    const count = cursor + 1;
    this.counts[pixel] = count;
    if (count < TRANSITIONS_TO_REFUSE) return false;
    const oldest = this.indices[at + (count % TRANSITIONS_TO_REFUSE)]!;
    return this.timestamps[index]! - this.timestamps[oldest]! <= FLASH_WINDOW_MS;
  }
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function saturatedRed(r: number, g: number, b: number): boolean {
  const sum = r + g + b;
  return sum > 0 && r >= RED_SATURATION * sum;
}

function chromaticity(r: number, g: number, b: number): [number, number] {
  const x = 0.4124 * r + 0.3576 * g + 0.1805 * b;
  const y = luminance(r, g, b);
  const z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
  const denominator = x + 15 * y + 3 * z;
  return denominator > 0 ? [4 * x / denominator, 9 * y / denominator] : [0, 0];
}

/** The WCAG 2.2 saturated-red criterion, without the spatial-area exemption. */
function redTransition(pr: number, pg: number, pb: number, r: number, g: number, b: number): boolean {
  const priorRed = saturatedRed(pr, pg, pb);
  const nextRed = saturatedRed(r, g, b);
  if (!priorRed && !nextRed) return false;
  // Conservatively count crossing the saturation boundary, including gradients
  // whose chromaticity change accumulates across more than one decoded frame.
  if (priorRed !== nextRed) return true;
  const [pu, pv] = chromaticity(pr, pg, pb);
  const [u, v] = chromaticity(r, g, b);
  return (u - pu) ** 2 + (v - pv) ** 2 > RED_CHROMATICITY_DISTANCE_SQUARED;
}

class DecodedFlashScreen {
  private readonly direction: Int8Array;
  private readonly low: Float64Array;
  private readonly high: Float64Array;
  private readonly redReference: Buffer;
  private readonly generalHistory: TransitionHistory;
  private readonly redHistory: TransitionHistory;
  generalExceeded = false;
  redExceeded = false;

  constructor(pixelCount: number, timestamps: readonly number[]) {
    this.direction = new Int8Array(pixelCount);
    this.low = new Float64Array(pixelCount);
    this.high = new Float64Array(pixelCount);
    this.redReference = Buffer.alloc(pixelCount * 3);
    this.generalHistory = new TransitionHistory(pixelCount, timestamps);
    this.redHistory = new TransitionHistory(pixelCount, timestamps);
  }

  scan(rgb: Buffer, index: number): void {
    if (this.generalExceeded && this.redExceeded) return;
    for (let offset = 0; offset < rgb.length; offset += 3) {
      const pixel = offset / 3;
      const r = SRGB_LINEAR[rgb[offset]!]!;
      const g = SRGB_LINEAR[rgb[offset + 1]!]!;
      const b = SRGB_LINEAR[rgb[offset + 2]!]!;
      const current = luminance(r, g, b);
      if (index === 0) {
        this.low[pixel] = current;
        this.high[pixel] = current;
        continue;
      }

      if (!this.generalExceeded) {
        const low = this.low[pixel]!;
        const high = this.high[pixel]!;
        const direction = this.direction[pixel]!;
        const rises = direction <= 0 && current - low >= LUMINANCE_CHANGE && low < DARKER_LUMINANCE_LIMIT;
        const falls = direction >= 0 && high - current >= LUMINANCE_CHANGE && current < DARKER_LUMINANCE_LIMIT;
        if (rises || falls) {
          this.direction[pixel] = rises ? 1 : -1;
          this.low[pixel] = this.high[pixel] = current;
          this.generalExceeded = this.generalHistory.record(pixel, index);
        } else {
          this.low[pixel] = Math.min(low, current);
          this.high[pixel] = Math.max(high, current);
        }
      }

      if (!this.redExceeded && (
        this.redReference[offset] !== rgb[offset]
        || this.redReference[offset + 1] !== rgb[offset + 1]
        || this.redReference[offset + 2] !== rgb[offset + 2]
      )) {
        const threshold = redTransition(
          SRGB_LINEAR[this.redReference[offset]!]!,
          SRGB_LINEAR[this.redReference[offset + 1]!]!,
          SRGB_LINEAR[this.redReference[offset + 2]!]!,
          r, g, b,
        );
        if (threshold) {
          // For red, eight significant transitions suffice even when their
          // direction is ambiguous. That makes the screen fail conservatively.
          this.redExceeded = this.redHistory.record(pixel, index);
          this.redReference[offset] = rgb[offset]!;
          this.redReference[offset + 1] = rgb[offset + 1]!;
          this.redReference[offset + 2] = rgb[offset + 2]!;
        }
      }
    }
    if (index === 0) rgb.copy(this.redReference);
  }
}

interface ClipProbe {
  width: number;
  height: number;
  timestamps: number[];
}

async function probeClip(file: string, options: ClipPhotosensitivityOptions): Promise<ClipProbe> {
  const result = await runProcess(options.ffprobePath ?? "ffprobe", [
    "-v", "error", "-protocol_whitelist", "file,pipe", "-f", "mov", "-select_streams", "v:0",
    "-read_intervals", `%+#${CLIP_FRAMES + 1}`, "-show_frames", "-show_streams",
    "-show_entries", "stream=width,height,color_transfer:frame=best_effort_timestamp_time",
    "-of", "json", file,
  ], { timeoutMs: options.timeoutMs ?? 20_000, signal: options.signal, maxStdoutBytes: 100_000 });
  const probe = JSON.parse(result.stdout) as {
    streams?: Array<{ width?: number; height?: number; color_transfer?: string }>;
    frames?: Array<{ best_effort_timestamp_time?: string }>;
  };
  const video = probe.streams?.[0];
  const width = video?.width ?? 0;
  const height = video?.height ?? 0;
  const transfer = video?.color_transfer;
  if (
    !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || width > MAX_WIDTH || height > MAX_HEIGHT
    || (transfer && !["unknown", "bt709", "iec61966-2-1", "smpte170m"].includes(transfer))
  ) throw new Error("unsupported clip pixel dimensions or transfer");
  const timestamps = (probe.frames ?? []).map((frame) => Number.parseFloat(frame.best_effort_timestamp_time ?? "") * 1000);
  if (
    timestamps.length !== CLIP_FRAMES
    || timestamps.some((time, i) => !Number.isFinite(time) || (i > 0 && time <= timestamps[i - 1]!))
    || timestamps.at(-1)! - timestamps[0]! > 10_000
  ) throw new Error("invalid clip frame count or timestamps");
  return { width, height, timestamps };
}

/**
 * Screen every decoded frame in a clip before it can enter a lesson. The
 * time comparison uses presentation timestamps and counts transitions at
 * individual pixels. The spatial exemption is intentionally unavailable:
 * the renderer does not control display size or viewing distance.
 * https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
 */
export async function checkClipPhotosensitivity(videoPath: string, options: ClipPhotosensitivityOptions = {}): Promise<ClipPhotosensitivityCheck> {
  const file = resolve(videoPath);
  let frameCount = 0;
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size < 1 || info.size > MAX_CLIP_BYTES) throw new Error("clip file outside allowed bounds");
    const { width, height, timestamps } = await probeClip(file, options);
    const screen = new DecodedFlashScreen(width * height, timestamps);
    const frame = Buffer.alloc(width * height * 3);
    let filled = 0;
    await runProcess(options.ffmpegPath ?? "ffmpeg", [
      "-v", "error", "-protocol_whitelist", "file,pipe", "-f", "mov", "-i", file,
      "-map", "0:v:0", "-an", "-sn", "-dn", "-frames:v", String(CLIP_FRAMES + 1),
      "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ], {
      timeoutMs: options.timeoutMs ?? 20_000,
      signal: options.signal,
      onStdoutChunk(chunk) {
        let consumed = 0;
        while (consumed < chunk.length) {
          if (frameCount >= timestamps.length) throw new Error("multiple or oversized decoded frames");
          const copied = Math.min(frame.length - filled, chunk.length - consumed);
          chunk.copy(frame, filled, consumed, consumed + copied);
          filled += copied;
          consumed += copied;
          if (filled === frame.length) {
            screen.scan(frame, frameCount++);
            filled = 0;
          }
        }
      },
    });
    if (filled !== 0 || frameCount !== timestamps.length) throw new Error("incomplete decoded frames");
    const passed = !screen.generalExceeded && !screen.redExceeded;
    return {
      passed, checker: CHECKER, modelRef: null, modelDigest: null, frameCount,
      reasonCodes: passed ? [] : ["flash_threshold_exceeded"],
      generalFlashExceeded: screen.generalExceeded, redFlashExceeded: screen.redExceeded,
    };
  } catch {
    return {
      passed: false, checker: CHECKER, modelRef: null, modelDigest: null, frameCount,
      reasonCodes: ["photosensitivity_unavailable"], generalFlashExceeded: false, redFlashExceeded: false,
    };
  }
}
