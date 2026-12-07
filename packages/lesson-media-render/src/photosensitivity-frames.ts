/**
 * CX10 (HM1): no generated clip reaches a learner until it passes a flash
 * check on every one of its frames.
 *
 * Two checks share this method family. `checkDecodedFramesPhotosensitivity`
 * (this file) runs on frames a hook decodes and applies the 25% field rule;
 * gate 5 of `evaluateGeneratedClipGates` uses it. `checkClipPhotosensitivity`
 * in ./photosensitivity.ts (lesson video CC12) reads the clip file itself and
 * counts transitions per pixel with no area exemption; learning-svc's
 * overview clip pipeline uses it. Either result must read `passed: true` on
 * the clip's receipt before the clip is inserted into a scene.
 *
 * Method: WCAG 2.2 Success Criterion 2.3.1, "Three Flashes or Below
 * Threshold", and its definition "general flash and red flash thresholds"
 * (https://www.w3.org/TR/WCAG22/#dfn-general-flash-and-red-flash-thresholds;
 * W3C source file guidelines/terms/20/general-flash-and-red-flash-thresholds.html
 * in github.com/w3c/wcag), with relative luminance as WCAG defines it
 * (https://www.w3.org/TR/WCAG22/#dfn-relative-luminance). Content fails when
 * more than three general flashes, or more than three red flashes, happen in
 * any one-second period over more than 25% of any 10 degree visual field.
 * - A general flash is a pair of opposing changes in relative luminance of 0.1
 *   (10% of the maximum) or more, where the darker state is below 0.80.
 * - A red flash is a pair of opposing transitions involving a saturated red.
 *   WCAG 2.2 takes the working test from ISO 9241-391: one state has
 *   R/(R+G+B) >= 0.8, and the two states differ by more than 0.2 in the
 *   CIE 1976 UCS (u', v') chromaticity diagram.
 * - A transition is the change between adjacent peaks and valleys of
 *   luminance (or colour) over time; a flash is two opposing transitions.
 *
 * How it is applied to a clip:
 * - Every decoded frame is analysed, never a sample: a flash between two
 *   samples is still a flash. Frames that skip more than half a frame period,
 *   stop short of the clip's end, or come below 10 frames a second fail closed.
 * - The clip is taken to fill the width of WCAG's 1024 x 768 reference screen,
 *   where a 341 x 256 px rectangle estimates a 10 degree field; WCAG says this
 *   lower resolution is the conservative one. Frames are averaged in cells of
 *   0.1 degree (3.41 reference px). WCAG exempts fine, balanced patterns below
 *   that size, and its note on dithered colours averages R, G and B.
 * - Each cell finds its peaks and valleys with a 0.1 hysteresis: a transition
 *   is recorded once the cell has moved 0.1 away from its last extreme in the
 *   opposite direction, and a general one counts only if its darker state is
 *   below 0.80. Red transitions are recorded the same way on chromaticity.
 * - A 10 degree field records a transition when more than 25% of its cells
 *   record one in the same direction, within one frame of each other. Fields
 *   are tested every quarter field across the frame.
 * - More than six transitions (three flashes) in any one-second period, in
 *   any field, fails.
 * A failed clip is never served; the slideshow frame is (see
 * `evaluateGeneratedClipGates` and `isClipEligibleForSceneInsertion`).
 */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GeneratedClipPhotosensitivity } from "@aivo/lesson-media";
import { runProcess } from "./process.js";

export const FLASH_CHECK_METHOD = "wcag22-sc2.3.1-general-and-red-flash-thresholds" as const;
export const FLASH_CHECK_METHOD_VERSION = 1;

const MAX_FLASHES_PER_SECOND = 3;
const GENERAL_DELTA = 0.1;
const DARKER_BELOW = 0.8;
const RED_RATIO = 0.8;
const RED_CHROMA_DELTA = 0.2;
const FIELD_AREA_LIMIT = 0.25;
const REFERENCE_WIDTH = 1024;
const FIELD_WIDTH = 341;
const FIELD_HEIGHT = 256;
/** 0.1 degree, in reference pixels: a tenth of a degree of a 10 degree, 341 px field. */
const CELL_REFERENCE_PX = FIELD_WIDTH / 100;
const MIN_FRAME_RATE_HZ = 10;
/** D65 white point in CIE 1976 u'v': the chromaticity given to black, which has none. */
const WHITE_U = 0.1978;
const WHITE_V = 0.4683;

export interface FlashFrame {
  timestampMs: number;
  width: number;
  height: number;
  /** 8-bit sRGB, 4 bytes a pixel (RGBA), row by row; alpha is ignored. */
  rgba: Uint8Array | Uint8ClampedArray;
}

export interface FlashCheckInput {
  /** The clip's own frame rate: the frames are every frame it has, not a sample. */
  frameRateHz: number;
  durationMs: number;
  frames: readonly FlashFrame[];
}

export type PhotosensitivityFailure =
  | "general_flash"
  | "red_flash"
  | "frames_unavailable"
  | "frames_inconsistent"
  | "frames_incomplete"
  | "frame_rate_too_low";

export interface PhotosensitivityResult extends GeneratedClipPhotosensitivity {
  method: typeof FLASH_CHECK_METHOD;
  frameRateHz: number;
  maxGeneralFlashesPerSecond: number;
  maxRedFlashesPerSecond: number;
  failures: PhotosensitivityFailure[];
}

function result(
  input: FlashCheckInput,
  failures: PhotosensitivityFailure[],
  general = 0,
  red = 0,
): PhotosensitivityResult {
  return {
    passed: failures.length === 0,
    method: FLASH_CHECK_METHOD,
    methodVersion: FLASH_CHECK_METHOD_VERSION,
    analyzedFrameCount: input.frames?.length ?? 0,
    frameRateHz: Number.isFinite(input.frameRateHz) ? input.frameRateHz : 0,
    maxGeneralFlashesPerSecond: general,
    maxRedFlashesPerSecond: red,
    failures,
  };
}

/** Frames that can't show every flash fail closed. */
function frameProblems(input: FlashCheckInput): PhotosensitivityFailure[] {
  const frames = input.frames;
  if (!frames || frames.length === 0) return ["frames_unavailable"];
  if (!Number.isFinite(input.frameRateHz) || input.frameRateHz <= 0 || !Number.isFinite(input.durationMs) || input.durationMs <= 0) {
    return ["frames_inconsistent"];
  }
  const { width, height } = frames[0]!;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return ["frames_inconsistent"];
  let previous = -Infinity;
  for (const f of frames) {
    if (f.width !== width || f.height !== height || f.rgba.length !== width * height * 4) return ["frames_inconsistent"];
    if (!Number.isFinite(f.timestampMs) || f.timestampMs <= previous) return ["frames_inconsistent"];
    previous = f.timestampMs;
  }
  if (input.frameRateHz < MIN_FRAME_RATE_HZ) return ["frame_rate_too_low"];
  const allowedGap = 1.5 * (1000 / input.frameRateHz);
  if (frames[0]!.timestampMs > allowedGap) return ["frames_incomplete"];
  if (input.durationMs - frames[frames.length - 1]!.timestampMs > allowedGap) return ["frames_incomplete"];
  for (let i = 1; i < frames.length; i++) {
    if (frames[i]!.timestampMs - frames[i - 1]!.timestampMs > allowedGap) return ["frames_incomplete"];
  }
  return [];
}

const LINEAR = new Float64Array(4096);
for (let i = 0; i < LINEAR.length; i++) {
  const c = i / (LINEAR.length - 1);
  LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
/** sRGB channel average (0-255) to linear, per WCAG's relative luminance definition. */
function linear(average8bit: number): number {
  return LINEAR[Math.round((average8bit / 255) * (LINEAR.length - 1))]!;
}

interface Grid {
  cols: number;
  rows: number;
  /** Cell index for each pixel column and row. */
  colOf: Int32Array;
  rowOf: Int32Array;
  fieldCols: number;
  fieldRows: number;
  /** Top-left cell of each 10 degree field tested. */
  fields: Array<[number, number]>;
}

function grid(width: number, height: number): Grid {
  const cellPx = Math.max(1, (CELL_REFERENCE_PX * width) / REFERENCE_WIDTH);
  const cols = Math.max(1, Math.floor(width / cellPx));
  const rows = Math.max(1, Math.floor(height / cellPx));
  const colOf = new Int32Array(width);
  for (let x = 0; x < width; x++) colOf[x] = Math.min(cols - 1, Math.floor(x / cellPx));
  const rowOf = new Int32Array(height);
  for (let y = 0; y < height; y++) rowOf[y] = Math.min(rows - 1, Math.floor(y / cellPx));
  const fieldCols = Math.max(1, Math.min(cols, Math.round((FIELD_WIDTH * width) / REFERENCE_WIDTH / cellPx)));
  const fieldRows = Math.max(1, Math.min(rows, Math.round((FIELD_HEIGHT * width) / REFERENCE_WIDTH / cellPx)));
  const starts = (size: number, field: number) => {
    const step = Math.max(1, Math.floor(field / 4));
    const out: number[] = [];
    for (let s = 0; s + field <= size; s += step) out.push(s);
    if (out[out.length - 1] !== size - field) out.push(size - field);
    return out;
  };
  const fields: Array<[number, number]> = [];
  for (const r of starts(rows, fieldRows)) for (const c of starts(cols, fieldCols)) fields.push([c, r]);
  return { cols, rows, colOf, rowOf, fieldCols, fieldRows, fields };
}

/** Per-cell state for one kind of transition, found with a hysteresis on peaks and valleys. */
interface CellTracker {
  /** +1 up or -1 down for each cell that recorded a counted transition on this frame, else 0. */
  events: Int8Array;
  update(cell: number, frame: CellValues): void;
}

interface CellValues {
  luminance: Float64Array;
  redRatio: Float64Array;
  u: Float64Array;
  v: Float64Array;
}

function luminanceTracker(cells: number, first: CellValues): CellTracker {
  const direction = new Int8Array(cells);
  const extreme = Float64Array.from(first.luminance);
  const low = Float64Array.from(first.luminance);
  const high = Float64Array.from(first.luminance);
  /** A fall that was confirmed while still at or above 0.80: counted once it goes below. */
  const pendingDark = new Uint8Array(cells);
  const events = new Int8Array(cells);
  return {
    events,
    update(cell, frame) {
      const l = frame.luminance[cell]!;
      events[cell] = 0;
      const d = direction[cell]!;
      if (d === 0) {
        low[cell] = Math.min(low[cell]!, l);
        high[cell] = Math.max(high[cell]!, l);
        if (l - low[cell]! >= GENERAL_DELTA) {
          direction[cell] = 1;
          extreme[cell] = l;
          if (low[cell]! < DARKER_BELOW) events[cell] = 1;
        } else if (high[cell]! - l >= GENERAL_DELTA) {
          direction[cell] = -1;
          extreme[cell] = l;
          if (l < DARKER_BELOW) events[cell] = -1;
          else pendingDark[cell] = 1;
        }
      } else if (d === 1) {
        if (l > extreme[cell]!) extreme[cell] = l;
        else if (extreme[cell]! - l >= GENERAL_DELTA) {
          direction[cell] = -1;
          extreme[cell] = l;
          if (l < DARKER_BELOW) events[cell] = -1;
          else pendingDark[cell] = 1;
        }
      } else {
        if (l < extreme[cell]!) extreme[cell] = l;
        if (pendingDark[cell] && l < DARKER_BELOW) {
          events[cell] = -1;
          pendingDark[cell] = 0;
        }
        if (l - extreme[cell]! >= GENERAL_DELTA) {
          direction[cell] = 1;
          if (extreme[cell]! < DARKER_BELOW) events[cell] = 1;
          pendingDark[cell] = 0;
          extreme[cell] = l;
        }
      }
    },
  };
}

function redTracker(cells: number, first: CellValues): CellTracker {
  const anchorU = Float64Array.from(first.u);
  const anchorV = Float64Array.from(first.v);
  const anchorRed = Float64Array.from(first.redRatio);
  const events = new Int8Array(cells);
  return {
    events,
    update(cell, frame) {
      events[cell] = 0;
      const red = frame.redRatio[cell]!;
      if (anchorRed[cell]! < RED_RATIO && red < RED_RATIO) {
        // Neither state is a saturated red: no red transition, but follow the colour.
        if (Math.hypot(frame.u[cell]! - anchorU[cell]!, frame.v[cell]! - anchorV[cell]!) > RED_CHROMA_DELTA) {
          anchorU[cell] = frame.u[cell]!;
          anchorV[cell] = frame.v[cell]!;
          anchorRed[cell] = red;
        }
        return;
      }
      if (Math.hypot(frame.u[cell]! - anchorU[cell]!, frame.v[cell]! - anchorV[cell]!) > RED_CHROMA_DELTA) {
        events[cell] = red > anchorRed[cell]! ? 1 : -1;
        anchorU[cell] = frame.u[cell]!;
        anchorV[cell] = frame.v[cell]!;
        anchorRed[cell] = red;
      }
    },
  };
}

/** Transitions recorded per 10 degree field, with the most found in one second. */
class FieldCounter {
  private readonly last: Int8Array;
  private readonly times: number[][];
  private readonly up: Int32Array;
  private readonly down: Int32Array;
  private readonly previous: Int8Array;

  constructor(private readonly g: Grid) {
    this.last = new Int8Array(g.fields.length);
    this.times = g.fields.map(() => []);
    this.up = new Int32Array((g.cols + 1) * (g.rows + 1));
    this.down = new Int32Array((g.cols + 1) * (g.rows + 1));
    this.previous = new Int8Array(g.cols * g.rows);
  }

  /** One frame's cell events; a cell's event also counts on the next frame ("within one frame"). */
  add(events: Int8Array, timestampMs: number) {
    const { cols, rows } = this.g;
    const w = cols + 1;
    for (let r = 0; r < rows; r++) {
      let rowUp = 0;
      let rowDown = 0;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const e = events[i]!;
        const p = this.previous[i]!;
        if (e === 1 || p === 1) rowUp++;
        if (e === -1 || p === -1) rowDown++;
        this.up[(r + 1) * w + c + 1] = this.up[r * w + c + 1]! + rowUp;
        this.down[(r + 1) * w + c + 1] = this.down[r * w + c + 1]! + rowDown;
      }
    }
    this.previous.set(events);
    const area = this.g.fieldCols * this.g.fieldRows;
    const sum = (t: Int32Array, c: number, r: number) => {
      const c2 = c + this.g.fieldCols;
      const r2 = r + this.g.fieldRows;
      return t[r2 * w + c2]! - t[r * w + c2]! - t[r2 * w + c]! + t[r * w + c]!;
    };
    this.g.fields.forEach(([c, r], k) => {
      for (const [direction, table] of [[1, this.up], [-1, this.down]] as const) {
        if (sum(table, c, r) > FIELD_AREA_LIMIT * area && this.last[k] !== direction) {
          this.last[k] = direction;
          this.times[k]!.push(timestampMs);
        }
      }
    });
  }

  /** Most transitions in any one-second period [t, t + 1000 ms) in any one field. */
  maxTransitionsPerSecond(): number {
    let best = 0;
    for (const t of this.times) {
      let j = 0;
      for (let i = 0; i < t.length; i++) {
        if (j < i) j = i;
        while (j + 1 < t.length && t[j + 1]! - t[i]! < 1000 - 1e-6) j++;
        best = Math.max(best, j - i + 1);
      }
    }
    return best;
  }
}

/** WCAG 2.3.1 general and red flash check over every frame of a clip. */
export function checkDecodedFramesPhotosensitivity(input: FlashCheckInput): PhotosensitivityResult {
  const problems = frameProblems(input);
  if (problems.length) return result(input, problems);
  const { width, height } = input.frames[0]!;
  const g = grid(width, height);
  const cells = g.cols * g.rows;
  const pixelsPerCell = new Float64Array(cells);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = g.rowOf[y]! * g.cols + g.colOf[x]!;
      pixelsPerCell[k] = pixelsPerCell[k]! + 1;
    }
  }
  const sums = new Float64Array(cells * 3);
  const values: CellValues = {
    luminance: new Float64Array(cells),
    redRatio: new Float64Array(cells),
    u: new Float64Array(cells),
    v: new Float64Array(cells),
  };
  const measure = (frame: FlashFrame) => {
    sums.fill(0);
    const px = frame.rgba;
    for (let y = 0; y < height; y++) {
      const rowBase = g.rowOf[y]! * g.cols;
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        const k = (rowBase + g.colOf[x]!) * 3;
        sums[k] = sums[k]! + px[o]!;
        sums[k + 1] = sums[k + 1]! + px[o + 1]!;
        sums[k + 2] = sums[k + 2]! + px[o + 2]!;
      }
    }
    for (let i = 0; i < cells; i++) {
      const n = pixelsPerCell[i]!;
      const r = linear(sums[i * 3]! / n);
      const gr = linear(sums[i * 3 + 1]! / n);
      const b = linear(sums[i * 3 + 2]! / n);
      values.luminance[i] = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      const total = r + gr + b;
      values.redRatio[i] = total > 0 ? r / total : 0;
      // Linear sRGB (D65) to CIE XYZ, then CIE 1976 u'v'.
      const X = 0.4124 * r + 0.3576 * gr + 0.1805 * b;
      const Y = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      const Z = 0.0193 * r + 0.1192 * gr + 0.9505 * b;
      const denominator = X + 15 * Y + 3 * Z;
      values.u[i] = denominator > 1e-9 ? (4 * X) / denominator : WHITE_U;
      values.v[i] = denominator > 1e-9 ? (9 * Y) / denominator : WHITE_V;
    }
  };

  measure(input.frames[0]!);
  const general = luminanceTracker(cells, values);
  const red = redTracker(cells, values);
  const generalFields = new FieldCounter(g);
  const redFields = new FieldCounter(g);
  for (let f = 1; f < input.frames.length; f++) {
    const frame = input.frames[f]!;
    measure(frame);
    for (let i = 0; i < cells; i++) {
      general.update(i, values);
      red.update(i, values);
    }
    generalFields.add(general.events, frame.timestampMs);
    redFields.add(red.events, frame.timestampMs);
  }
  const generalFlashes = generalFields.maxTransitionsPerSecond() / 2;
  const redFlashes = redFields.maxTransitionsPerSecond() / 2;
  const failures: PhotosensitivityFailure[] = [];
  if (generalFlashes > MAX_FLASHES_PER_SECOND) failures.push("general_flash");
  if (redFlashes > MAX_FLASHES_PER_SECOND) failures.push("red_flash");
  return result(input, failures, generalFlashes, redFlashes);
}

/* ------------------------------ Decoding ------------------------------ */

/** 300 px across: one pixel is 0.1 degree when the clip fills the 1024 px reference width. */
const ANALYSIS_WIDTH = 300;

function frameRate(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const [n, d] = value.split("/").map(Number);
  const rate = d === undefined ? n! : n! / d;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * Every frame of a clip, decoded by FFmpeg and averaged down to 0.1 degree
 * cells (area scaling), for `checkDecodedFramesPhotosensitivity`. Frames keep their
 * own timing (`-fps_mode passthrough`): none is dropped or duplicated.
 */
export async function decodeClipFramesForFlashCheck(
  videoPath: string,
  opts: { ffmpegPath?: string; ffprobePath?: string; timeoutMs?: number } = {},
): Promise<FlashCheckInput> {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const probe = await runProcess(opts.ffprobePath ?? "ffprobe", [
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height,avg_frame_rate,r_frame_rate,duration:format=duration",
    "-of", "json", videoPath,
  ], { timeoutMs });
  const info = JSON.parse(probe.stdout) as {
    streams?: Array<{ width?: number; height?: number; avg_frame_rate?: string; r_frame_rate?: string; duration?: string }>;
    format?: { duration?: string };
  };
  const stream = info.streams?.[0];
  const rate = frameRate(stream?.avg_frame_rate) ?? frameRate(stream?.r_frame_rate);
  const durationMs = Number(stream?.duration ?? info.format?.duration) * 1000;
  if (!stream?.width || !stream.height || !rate || !Number.isFinite(durationMs) || durationMs <= 0) {
    throw new Error("flash check: the clip's frame rate, size or duration could not be read");
  }
  const height = Math.max(2, 2 * Math.round((ANALYSIS_WIDTH * stream.height) / stream.width / 2));
  const dir = await mkdtemp(join(tmpdir(), "aivo-flash-check-"));
  try {
    const out = join(dir, "frames.rgba");
    await runProcess(opts.ffmpegPath ?? "ffmpeg", [
      "-v", "error", "-nostdin", "-i", videoPath, "-map", "0:v:0", "-fps_mode", "passthrough",
      "-vf", `scale=${ANALYSIS_WIDTH}:${height}:flags=area,format=rgba`, "-f", "rawvideo", out,
    ], { timeoutMs });
    const bytes = await readFile(out);
    const frameBytes = ANALYSIS_WIDTH * height * 4;
    const frames: FlashFrame[] = [];
    for (let i = 0; (i + 1) * frameBytes <= bytes.length; i++) {
      frames.push({
        timestampMs: (i * 1000) / rate,
        width: ANALYSIS_WIDTH,
        height,
        rgba: new Uint8Array(bytes.buffer, bytes.byteOffset + i * frameBytes, frameBytes),
      });
    }
    return { frameRateHz: rate, durationMs, frames };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
