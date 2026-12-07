/**
 * Pure WebVTT parser and explainer rendition pickers for mobile native video
 * playback (AG2 / EX6).
 *
 * Kept React-Native-free so it runs directly under Node's test runner
 * (`apps/mobile` `npm test`) as well as Jest component tests and Metro.
 */
import type { ExplainerRendition } from "@aivo/lesson-media";

export interface WebVttCue {
  startMs: number;
  endMs: number;
  text: string;
}

const TIMESTAMP_RE =
  /^(?:(\d{1,2}):)?(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/;

function parseTimestampMs(raw: string): number | null {
  const m = TIMESTAMP_RE.exec(raw.trim());
  if (!m) return null;
  const hours = m[1] ? Number(m[1]) : 0;
  const minutes = Number(m[2]);
  const seconds = Number(m[3]);
  const millisRaw = m[4] ?? "0";
  const millis = Number(millisRaw.padEnd(3, "0").slice(0, 3));
  if (![hours, minutes, seconds, millis].every(Number.isFinite)) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

function cleanCueText(lines: string[]): string {
  return lines
    .join(" ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parse a WebVTT document into ordered millisecond cues. Malformed blocks,
 * `NOTE` comments, and `STYLE`/`REGION` headers are skipped fail-safe.
 */
export function parseWebVtt(vtt: string): WebVttCue[] {
  const normalized = vtt.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: WebVttCue[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;
    const head = lines[0];
    if (head.startsWith("WEBVTT") || head.startsWith("NOTE") || head.startsWith("STYLE") || head.startsWith("REGION")) {
      continue;
    }

    let timingIndex = 0;
    if (!lines[0].includes("-->")) {
      if (lines.length < 2 || !lines[1].includes("-->")) continue;
      timingIndex = 1;
    }

    const timingLine = lines[timingIndex];
    const arrowIdx = timingLine.indexOf("-->");
    if (arrowIdx < 0) continue;
    const startRaw = timingLine.slice(0, arrowIdx).trim();
    const endPart = timingLine.slice(arrowIdx + 3).trim().split(/\s+/)[0] ?? "";
    const startMs = parseTimestampMs(startRaw);
    const endMs = parseTimestampMs(endPart);
    if (startMs === null || endMs === null || endMs <= startMs) continue;

    const text = cleanCueText(lines.slice(timingIndex + 1));
    if (!text) continue;
    cues.push({ startMs, endMs, text });
  }

  cues.sort((a, b) => a.startMs - b.startMs);
  return cues;
}

/**
 * Active WebVTT cue at `positionMs`. Matches ADR 0017's caption-linger rule:
 * between cues, the last spoken cue remains visible rather than flashing off.
 */
export function vttCueAt(cues: readonly WebVttCue[], positionMs: number): WebVttCue | null {
  let current: WebVttCue | null = null;
  for (const cue of cues) {
    if (positionMs >= cue.startMs && positionMs < cue.endMs) return cue;
    if (positionMs >= cue.startMs) current = cue;
  }
  return current;
}

/**
 * Authorized server-issued explainer media endpoint shape, matching
 * `explainerMediaHref` in `apps/web/src/lib/api/profile-visibility.ts`.
 */
export function isAuthorizedExplainerMediaEndpoint(endpoint: string | undefined): endpoint is string {
  return Boolean(
    endpoint && /^\/api\/learning\/lesson-shell\/[A-Za-z0-9-]+\/explainer\/media\/[A-Za-z0-9-]+$/.test(endpoint),
  );
}

/** Pick the best ready MP4 rendition (`mp4` preferred over `low_data_mp4`). */
export function pickPlayableVideoRendition(
  media: readonly ExplainerRendition[] | undefined,
): ExplainerRendition | null {
  const playable = (media ?? []).filter(
    (m) => (m.kind === "mp4" || m.kind === "low_data_mp4") && isAuthorizedExplainerMediaEndpoint(m.endpoint),
  );
  return playable.find((m) => m.kind === "mp4") ?? playable[0] ?? null;
}

/** Pick the WebVTT captions rendition paired with a ready video. */
export function pickCaptionsRendition(
  media: readonly ExplainerRendition[] | undefined,
): ExplainerRendition | null {
  return (
    (media ?? []).find((m) => m.kind === "captions" && isAuthorizedExplainerMediaEndpoint(m.endpoint)) ?? null
  );
}

const MIN_FALLBACK_CUE_MS = 1200;
const SOFT_FLOOR_CUE_MS = 400;

function splitTextIntoCaptionChunks(raw: string, maxChars: number): string[] {
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  // Prefer natural sentence boundaries first, then clause/word boundaries so
  // each cue stays readable (1–2 caption lines) without hiding narration.
  const sentences = normalized.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];

  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      chunks.push(sentence);
      continue;
    }
    const clauses = sentence.split(/(?<=[,;:])\s+|\s+[—–-]\s+/).filter(Boolean);
    for (const clause of clauses) {
      if (clause.length <= maxChars) {
        chunks.push(clause);
        continue;
      }
      const words = clause.split(/\s+/).filter(Boolean);
      let current = "";
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxChars || !current) {
          current = candidate;
        } else {
          chunks.push(current);
          current = word;
        }
      }
      if (current) chunks.push(current);
    }
  }

  // Merge adjacent very short fragments when they still fit comfortably in one cue.
  const merged: string[] = [];
  for (const chunk of chunks) {
    const prev = merged[merged.length - 1];
    if (prev && prev.length + 1 + chunk.length <= maxChars && (prev.length < 16 || chunk.length < 16)) {
      merged[merged.length - 1] = `${prev} ${chunk}`;
    } else {
      merged.push(chunk);
    }
  }
  return merged;
}

/**
 * Derive short, readable timed caption cues from section-level transcript blocks
 * so captions stay legible (≤2 lines) and advance with playback when a WebVTT
 * track is missing, slow, or fails to load.
 */
export function buildTimedFallbackCues(
  transcript: readonly { startMs: number; text?: string | null }[],
  durationMs: number,
  maxChars = 54,
): WebVttCue[] {
  const blocks = transcript
    .filter((b): b is { startMs: number; text: string } => typeof b.text === "string" && b.text.trim().length > 0)
    .map((b, index) => ({ startMs: Math.max(0, Math.round(b.startMs)), text: b.text.trim(), index }))
    .sort((a, b) => a.startMs - b.startMs || a.index - b.index);

  if (blocks.length === 0) return [];

  const safeMaxChars = Math.max(20, Math.floor(maxChars));
  const cues: WebVttCue[] = [];
  let timelineFloor = 0;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const chunks = splitTextIntoCaptionChunks(block.text, safeMaxChars);
    if (chunks.length === 0) continue;

    const blockStart = Math.max(timelineFloor, block.startMs);
    const nextStart = blocks[i + 1]?.startMs;
    const rawEnd =
      nextStart !== undefined && nextStart > blockStart
        ? nextStart
        : Math.max(blockStart + MIN_FALLBACK_CUE_MS, Math.round(durationMs));
    const availableSpan = Math.max(chunks.length * SOFT_FLOOR_CUE_MS, rawEnd - blockStart);

    // Keep ADR 0017's ≥1.2 s cue floor whenever the block window can hold it;
    // otherwise distribute evenly above the soft floor while staying ordered.
    const perCueFloor =
      availableSpan >= chunks.length * MIN_FALLBACK_CUE_MS
        ? MIN_FALLBACK_CUE_MS
        : Math.max(SOFT_FLOOR_CUE_MS, Math.floor(availableSpan / chunks.length));
    const extraSpan = Math.max(0, availableSpan - perCueFloor * chunks.length);
    const totalWeight = chunks.reduce((sum, c) => sum + Math.max(1, c.length), 0);

    let cursor = blockStart;
    for (let j = 0; j < chunks.length; j += 1) {
      const isLast = j === chunks.length - 1;
      const share = isLast
        ? Math.max(perCueFloor, blockStart + availableSpan - cursor)
        : perCueFloor + Math.round((extraSpan * Math.max(1, chunks[j].length)) / totalWeight);
      const endMs = Math.max(cursor + SOFT_FLOOR_CUE_MS, cursor + share);
      cues.push({ startMs: cursor, endMs, text: chunks[j] });
      cursor = endMs;
    }
    timelineFloor = cursor;
  }

  return cues;
}

