/**
 * OCR upload input checks (G-017). The service OCRs only bytes uploaded
 * through it: no caller URL is ever fetched (that was an SSRF path into the
 * cluster and the cloud metadata endpoint). Uploaded bytes are capped at
 * 10 MiB and must be an image or PDF whose magic bytes match the declared
 * mimeType.
 */

export const OCR_MAX_BYTES = 10 * 1024 * 1024;
/** Route bodyLimit: base64 of OCR_MAX_BYTES (~13.4 MiB) plus JSON overhead. */
export const OCR_BODY_LIMIT = 15 * 1024 * 1024;
export const OCR_TEXT_MAX_CHARS = 200_000;

type OcrKind = "png" | "jpeg" | "gif" | "webp" | "tiff" | "heic" | "pdf";

const MIME_KIND: Record<string, OcrKind> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/pjpeg": "jpeg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/tiff": "tiff",
  "image/heic": "heic",
  "image/heif": "heic",
  "application/pdf": "pdf",
};

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  return sig.every((b, i) => bytes[offset + i] === b);
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** Identify an image/PDF container from its leading bytes. */
export function sniffOcrKind(bytes: Uint8Array): OcrKind | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a"))) return "gif";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "webp";
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) return "tiff";
  if (startsWith(bytes, ascii("%PDF-"))) return "pdf";
  if (startsWith(bytes, ascii("ftyp"), 4)) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heim", "heis"].includes(brand)) return "heic";
  }
  return null;
}

export type OcrInputCheck =
  | { ok: true; bytes?: Uint8Array }
  | { ok: false; status: 400 | 413 | 415; error: string; message: string };

function stripDataUrl(value: string): string {
  const comma = value.indexOf(",");
  return value.startsWith("data:") && comma >= 0 ? value.slice(comma + 1) : value;
}

/** Decoded size of a base64 payload, computed without decoding it. */
function base64DecodedLength(b64: string): number {
  const clean = b64.replace(/[\r\n\s]/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

export function checkOcrInput(body: Record<string, unknown>): OcrInputCheck {
  if ("fileUrl" in body) {
    return {
      ok: false,
      status: 400,
      error: "file_url_not_supported",
      message: "fileUrl is not accepted; upload the image bytes as base64",
    };
  }
  const base64 = typeof body.base64 === "string" ? stripDataUrl(body.base64) : "";
  if (!base64) return { ok: true };

  if (base64DecodedLength(base64) > OCR_MAX_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "file_too_large",
      message: `uploaded file exceeds ${OCR_MAX_BYTES} bytes`,
    };
  }
  const declared = MIME_KIND[String(body.mimeType ?? "").toLowerCase().split(";")[0].trim()];
  if (!declared) {
    return {
      ok: false,
      status: 415,
      error: "unsupported_media_type",
      message: "uploads must be PNG, JPEG, GIF, WebP, TIFF, HEIC or PDF",
    };
  }
  const bytes = Uint8Array.from(Buffer.from(base64, "base64"));
  if (bytes.length > OCR_MAX_BYTES) {
    return { ok: false, status: 413, error: "file_too_large", message: `uploaded file exceeds ${OCR_MAX_BYTES} bytes` };
  }
  if (sniffOcrKind(bytes) !== declared) {
    return {
      ok: false,
      status: 415,
      error: "unsupported_media_type",
      message: "file content does not match the declared mimeType",
    };
  }
  return { ok: true, bytes };
}
