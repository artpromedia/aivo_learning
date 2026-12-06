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
