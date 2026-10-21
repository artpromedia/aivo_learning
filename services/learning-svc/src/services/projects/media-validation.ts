/**
 * E2 media validation: declared limits (PROJECT_MEDIA_LIMITS), byte size,
 * sha256 against the intent, and magic bytes against the declared type —
 * the claimed MIME type alone is never trusted.
 *
 * Malware scanning follows the IEP upload posture (assessment-svc
 * lib/av-scan.ts): with CLAMAV_HOST configured the bytes are streamed to
 * clamd (INSTREAM); a FOUND verdict rejects. In production with no scanner
 * (or a scanner error) the upload FAILS CLOSED: the media stays
 * `pending_validation` with reason `scanner_unavailable` and can never be
 * attached, shared or served until scanned. Outside production an absent
 * scanner is skipped (structural checks still run).
 */
import net from "node:net";
import { PROJECT_MEDIA_LIMITS, type MediaKind } from "@aivo/aivo-intelligence-contracts";

export type MediaIntentCheck = { ok: true } | { ok: false; code: "media_type_not_allowed" | "media_too_large" | "invalid_media_intent" };

export function checkMediaIntent(kind: unknown, mime: unknown, bytes: unknown, sha256: unknown): MediaIntentCheck {
  if (typeof kind !== "string" || !(kind in PROJECT_MEDIA_LIMITS)) return { ok: false, code: "media_type_not_allowed" };
  const limits = PROJECT_MEDIA_LIMITS[kind as MediaKind];
  if (typeof mime !== "string" || !limits.mimes.includes(mime)) return { ok: false, code: "media_type_not_allowed" };
  if (!Number.isInteger(bytes) || (bytes as number) <= 0) return { ok: false, code: "invalid_media_intent" };
  if ((bytes as number) > limits.maxBytes) return { ok: false, code: "media_too_large" };
  if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return { ok: false, code: "invalid_media_intent" };
  return { ok: true };
}

const startsWith = (b: Buffer, bytes: number[], offset = 0) => bytes.every((v, i) => b[offset + i] === v);
const ascii = (b: Buffer, start: number, end: number) => b.subarray(start, end).toString("latin1");

/** Detected MIME type from content, or null when the bytes match nothing allowed. */
export function sniffMime(body: Buffer): string | null {
  if (body.length < 4) return null;
  if (startsWith(body, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(body, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(body, 0, 4) === "RIFF" && ascii(body, 8, 12) === "WEBP") return "image/webp";
  if (ascii(body, 0, 4) === "RIFF" && ascii(body, 8, 12) === "WAVE") return "audio/wav";
  if (ascii(body, 0, 5) === "%PDF-") return "application/pdf";
  if (ascii(body, 4, 8) === "ftyp") return "audio/mp4";
  if (ascii(body, 0, 3) === "ID3" || (body[0] === 0xff && (body[1]! & 0xe0) === 0xe0)) return "audio/mpeg";
  if (startsWith(body, [0x1a, 0x45, 0xdf, 0xa3])) return "audio/webm";
  if (ascii(body, 0, 4) === "OggS") return "audio/ogg";
  const head = body.subarray(0, Math.min(body.length, 2048)).toString("utf8").replace(/^﻿/, "").trimStart();
  if (head.startsWith("{") || head.startsWith("[")) {
    try {
      JSON.parse(body.toString("utf8"));
      return "application/json";
    } catch {
      return null;
    }
  }
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) {
    // Scripts and event handlers never belong in a child's drawing.
    const text = body.toString("utf8");
    if (/<script|on[a-z]+\s*=|javascript:|<foreignObject/i.test(text)) return null;
    return "image/svg+xml";
  }
  return null;
}

export type ScanVerdict = { status: "clean" } | { status: "infected"; signature: string } | { status: "unavailable"; reason: string } | { status: "skipped" };

export interface MediaScanner {
  scan(body: Buffer): Promise<ScanVerdict>;
}

function clamdScanner(host: string, port: number, timeoutMs: number): MediaScanner {
  return {
    scan(body) {
      return new Promise((resolve) => {
        let settled = false;
        let reply = "";
        const done = (v: ScanVerdict) => {
          if (!settled) {
            settled = true;
            socket.destroy();
            resolve(v);
          }
        };
        const socket = net.connect(port, host, () => {
          socket.write(Buffer.from("zINSTREAM\0"));
          for (let i = 0; i < body.length; i += 64 * 1024) {
            const chunk = body.subarray(i, i + 64 * 1024);
            const len = Buffer.alloc(4);
            len.writeUInt32BE(chunk.length);
            socket.write(len);
            socket.write(chunk);
          }
          socket.end(Buffer.alloc(4));
        });
        socket.setTimeout(timeoutMs, () => done({ status: "unavailable", reason: "scanner_timeout" }));
        socket.on("data", (d) => (reply += d.toString("utf8")));
        socket.on("error", () => done({ status: "unavailable", reason: "scanner_error" }));
        socket.on("close", () => {
          const line = reply.replace(/\0/g, "").trim();
          if (/OK$/.test(line)) done({ status: "clean" });
          else if (/FOUND$/.test(line)) done({ status: "infected", signature: line.replace(/^stream:\s*/, "").replace(/\s*FOUND$/, "") });
          else done({ status: "unavailable", reason: "scanner_error" });
        });
      });
    },
  };
}

/** Deployment scanner: clamd when configured, else fail-closed in production / skipped elsewhere. */
export function defaultMediaScanner(): MediaScanner {
  const host = process.env.CLAMAV_HOST;
  if (host) return clamdScanner(host, Number(process.env.CLAMAV_PORT || 3310), Number(process.env.CLAMAV_TIMEOUT_MS || 15_000));
  if (process.env.NODE_ENV === "production") return { scan: async () => ({ status: "unavailable", reason: "scanner_unavailable" }) };
  return { scan: async () => ({ status: "skipped" }) };
}
