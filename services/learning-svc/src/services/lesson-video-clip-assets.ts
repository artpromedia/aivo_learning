import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { OverviewShotListWire } from "@aivo/aivo-intelligence-contracts";
import type { ExplainerScene } from "@aivo/lesson-media";
import { runProcess } from "@aivo/lesson-media-render";

const MAX_PNG_BYTES = 4 * 1024 * 1024;
const MAX_MP4_BYTES = 16 * 1024 * 1024;
const MAX_FRAME_BYTES = 180_000;
const BARE_HASH = /^[a-f0-9]{64}$/;
const BUCKET = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const SAMPLE_INDICES = [0, 27, 54, 80] as const;
export const WAN_FRAME_RATE = 16;

export const clipHash = (bytes: string | Buffer): string => createHash("sha256").update(bytes).digest("hex");

export interface ClipObjects {
  putKeyframe(png: Buffer, digest: string, signal: AbortSignal): Promise<void>;
  readQuarantine(digest: string, signal: AbortSignal): Promise<Buffer>;
  putApproved(mp4: Buffer, digest: string, signal: AbortSignal): Promise<void>;
  readApproved(digest: string, signal: AbortSignal): Promise<Buffer>;
}

type BucketKeyPrefix = "keyframes" | "quarantine" | "approved";
export function clipObjectKey(prefix: BucketKeyPrefix, digest: string): string {
  if (!BARE_HASH.test(digest)) throw new Error("clip_object_digest_invalid");
  return `lesson-video/${prefix}/${digest}.${prefix === "keyframes" ? "png" : "mp4"}`;
}

export function clipObjectUri(bucket: string, prefix: BucketKeyPrefix, digest: string): string {
  if (!BUCKET.test(bucket)) throw new Error("clip_bucket_invalid");
  return `s3://${bucket}/${clipObjectKey(prefix, digest)}`;
}

export function privateClipObjects(bucket: string, env: Record<string, string | undefined>): ClipObjects {
  if (!BUCKET.test(bucket)) throw new Error("clip_bucket_invalid");
  const client = new S3Client({ region: env.AWS_REGION ?? env.AWS_DEFAULT_REGION, maxAttempts: 1 });
  const put = async (prefix: "keyframes" | "approved", body: Buffer, digest: string, signal: AbortSignal) => {
    const isPng = prefix === "keyframes";
    if (body.length <= 0 || body.length > (isPng ? MAX_PNG_BYTES : MAX_MP4_BYTES) || clipHash(body) !== digest) {
      throw new Error("clip_object_integrity_failed");
    }
    await client.send(new PutObjectCommand({
      Bucket: bucket, Key: clipObjectKey(prefix, digest), Body: body,
      ContentType: isPng ? "image/png" : "video/mp4",
      ServerSideEncryption: "AES256", CacheControl: "private, no-store",
    }), { abortSignal: signal });
  };
  const get = async (prefix: "quarantine" | "approved", digest: string, signal: AbortSignal) => {
    const object = await client.send(new GetObjectCommand({
      Bucket: bucket, Key: clipObjectKey(prefix, digest),
    }), { abortSignal: signal });
    if (!object.Body || !object.ContentLength || object.ContentLength > MAX_MP4_BYTES) {
      if (object.Body && "destroy" in object.Body && typeof object.Body.destroy === "function") {
        object.Body.destroy();
      }
      throw new Error("clip_object_size_invalid");
    }
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of object.Body as AsyncIterable<Uint8Array>) {
      total += chunk.byteLength;
      if (total > MAX_MP4_BYTES || signal.aborted) throw new Error("clip_object_read_refused");
      chunks.push(Buffer.from(chunk));
    }
    if (total !== object.ContentLength) throw new Error("clip_object_truncated");
    return Buffer.concat(chunks, total);
  };
  return {
    putKeyframe: (body, digest, signal) => put("keyframes", body, digest, signal),
    readQuarantine: (digest, signal) => get("quarantine", digest, signal),
    putApproved: (body, digest, signal) => put("approved", body, digest, signal),
    readApproved: (digest, signal) => get("approved", digest, signal),
  };
}

export function verifyMp4(buffer: Buffer, digest: string): void {
  if (buffer.length < 12 || buffer.length > MAX_MP4_BYTES || buffer.toString("ascii", 4, 8) !== "ftyp"
    || clipHash(buffer) !== digest) {
    throw new Error("clip_mp4_integrity_failed");
  }
}

type Shot = OverviewShotListWire["shots"][number];
interface LessonVideoIllustration {
  cueTerms: RegExp[];
  template: Shot["template"];
  motion: Shot["motion"];
  subjects: Shot["subjects"];
  /** Code-authored geometry only. User or lesson strings never become SVG. */
  drawing: string;
}

const ILLUSTRATIONS: LessonVideoIllustration[] = [
  {
    cueTerms: [/\bball\b/i, /\bramp\b/i, /\b(roll|rolls|rolling|gravity)\b/i],
    template: "object_motion", motion: "roll_downhill", subjects: ["ball", "ramp"],
    drawing: '<path d="M155 162L678 405H155Z" fill="#9c7048"/><circle cx="187" cy="130" r="32" fill="#3366a5"/>',
  },
  {
    cueTerms: [/\bseed\b/i, /\bplant\b/i, /\b(grow|grows|growing|growth)\b/i],
    template: "growth_timelapse", motion: "grow", subjects: ["seed", "plant"],
    drawing: '<path d="M105 290H727V390H105Z" fill="#92714e"/><ellipse cx="416" cy="326" rx="21" ry="14" fill="#d5a760"/><path d="M416 313Q406 267 429 218" fill="none" stroke="#41834c" stroke-width="9"/><path d="M427 229Q440 196 472 203Q455 230 427 229Z" fill="#55a259"/>',
  },
  {
    cueTerms: [/\bmoon\b/i, /\bearth\b/i, /\b(orbit|orbits|orbiting)\b/i],
    template: "process_cycle", motion: "orbit", subjects: ["moon", "earth"],
    drawing: '<ellipse cx="416" cy="239" rx="242" ry="133" stroke="#a1aeb8" stroke-width="3" fill="none"/><circle cx="416" cy="239" r="72" fill="#3d80a3"/><circle cx="658" cy="239" r="30" fill="#8293a4"/>',
  },
];

const ILLUSTRATED_KINDS = new Set(["concept", "diagram", "static_illustration", "optional_generated_clip"]);
export interface EligibleClipScene {
  scene: ExplainerScene;
  svg: string;
  options: {
    scene_id: string;
    keyframe_ref: string;
    templates: Shot["template"][];
    subjects: Shot["subjects"];
    motions: Shot["motion"][];
  };
}

/** Only audited concept illustrations have a text-free deterministic keyframe. */
export function clipScenes(scenes: ExplainerScene[]): EligibleClipScene[] {
  return scenes.flatMap((scene) => {
    if (!ILLUSTRATED_KINDS.has(scene.kind) || scene.motionLevel === "none" || scene.durationMs < 10_000
      || scene.onScreenText.length || (scene.visual && scene.visual.type !== "scene")
      || !scene.lessonFactRefs.length) return [];
    const narration = scene.cues.map((cue) => cue.text).join(" ");
    const illustration = ILLUSTRATIONS.find(({ cueTerms }) => cueTerms.every((term) => term.test(narration)));
    if (!illustration) return [];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="832" height="480"><rect width="832" height="480" fill="#e5ecef"/>${illustration.drawing}</svg>`;
    return [{
      scene, svg,
      options: {
        scene_id: scene.id,
        keyframe_ref: `sha256:${clipHash(svg)}`,
        templates: [illustration.template],
        subjects: illustration.subjects,
        motions: [illustration.motion],
      },
    }];
  }).slice(0, 32);
}

export async function renderClipKeyframe(svg: string, work: string, index: number, signal: AbortSignal): Promise<Buffer> {
  const input = join(work, `keyframe-${index}.svg`);
  const output = join(work, `keyframe-${index}.png`);
  await writeFile(input, svg);
  await runProcess("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-frames:v", "1", output], {
    timeoutMs: 15_000, signal,
  });
  const png = await readFile(output);
  if (png.length === 0 || png.length > MAX_PNG_BYTES) throw new Error("keyframe_size_invalid");
  return png;
}

export interface GateFrame {
  frame_index: number;
  timestamp_ms: number;
  frame_digest: string;
  image_base64: string;
}

export async function sampleClipFrames(video: string, work: string, index: number, signal: AbortSignal): Promise<GateFrame[]> {
  const output = join(work, `sample-${index}-%d.jpg`);
  // Everything in the filter is a fixed sampling policy, never lesson text.
  const select = SAMPLE_INDICES.map((sample) => `eq(n\\,${sample})`).join("+");
  await runProcess("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-protocol_whitelist", "file,pipe",
    "-f", "mov", "-enable_drefs", "0", "-i", video,
    "-vf", `select=${select},scale=640:-2`, "-fps_mode", "vfr", "-frames:v", "4",
    "-q:v", "5", output,
  ], { timeoutMs: 25_000, signal });
  return Promise.all(SAMPLE_INDICES.map(async (sample, ordinal) => {
    const raw = await readFile(join(work, `sample-${index}-${ordinal + 1}.jpg`));
    if (!raw.length || raw.length > MAX_FRAME_BYTES) throw new Error("clip_sample_size_invalid");
    return {
      frame_index: sample,
      timestamp_ms: Math.round(1000 * sample / WAN_FRAME_RATE),
      frame_digest: `sha256:${clipHash(raw)}`,
      image_base64: raw.toString("base64"),
    };
  }));
}
