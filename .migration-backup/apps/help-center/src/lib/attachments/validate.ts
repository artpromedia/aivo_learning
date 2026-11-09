/**
 * Attachment content validation (Finding B / F7): extension allowlist, MIME ↔
 * extension agreement, MAGIC-BYTE verification of the actual bytes, size and
 * count limits, executable-extension guard. The copy here is the CANONICAL
 * validation copy — the client mirrors these exact strings (component spec §7)
 * and the i18n catalogs localize them.
 *
 * Modeled on services/family-svc/src/lib/curriculum-storage.ts (the repo's
 * richest upload validation surface).
 */

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ATTACHMENT_COUNT = 3;

export type AttachmentRejectCode =
  | "empty_file"
  | "too_large"
  | "unsupported_type"
  | "mime_mismatch"
  | "magic_mismatch"
  | "executable_ext"
  | "too_many_files";

export const ATTACHMENT_REJECT_COPY: Record<AttachmentRejectCode, string> = {
  empty_file: "That file is empty.",
  too_large: "Attachment is too large (max 10 MB).",
  unsupported_type: "Unsupported file type. Use PNG, JPG, GIF, WEBP, PDF, or TXT.",
  mime_mismatch: "Unsupported file type. Use PNG, JPG, GIF, WEBP, PDF, or TXT.",
  magic_mismatch: "This file's contents don't match its type. Re-save it and try again.",
  executable_ext: "That file type isn't allowed.",
  too_many_files: "You can attach up to 3 files.",
};

/** ext → acceptable MIME types (browsers vary; empty string tolerated when magic passes). */
const ALLOWED: Record<string, string[]> = {
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  pdf: ["application/pdf"],
  txt: ["text/plain"],
};

/** ext → magic-byte signatures (any match accepts). txt is checked separately. */
const MAGIC: Record<string, Buffer[]> = {
  png: [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  jpg: [Buffer.from([0xff, 0xd8, 0xff])],
  jpeg: [Buffer.from([0xff, 0xd8, 0xff])],
  gif: [Buffer.from("GIF87a"), Buffer.from("GIF89a")],
  webp: [Buffer.from("RIFF")],
  pdf: [Buffer.from("%PDF")],
};

const EXECUTABLE_EXT_RE = /\.(exe|js|mjs|cjs|sh|bash|bat|cmd|com|scr|msi|dll|jar|app|php|py|pl|rb|ps1|vbs|wsf|apk|deb|rpm|bin|elf|so|dylib)$/i;

export interface AttachmentValidation {
  ok: boolean;
  code?: AttachmentRejectCode;
  error?: string;
  /** Normalized lowercase extension when ok. */
  ext?: string;
}

function reject(code: AttachmentRejectCode): AttachmentValidation {
  return { ok: false, code, error: ATTACHMENT_REJECT_COPY[code] };
}

/** Full validation of one file's name + declared MIME + ACTUAL bytes. */
export function validateAttachmentContent(name: string, contentType: string, body: Buffer): AttachmentValidation {
  if (body.length === 0) return reject("empty_file");
  if (body.length > MAX_ATTACHMENT_BYTES) return reject("too_large");
  if (EXECUTABLE_EXT_RE.test(name)) return reject("executable_ext");
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const mimes = ALLOWED[ext];
  if (!mimes) return reject("unsupported_type");
  // Browsers occasionally send empty/octet-stream; the magic sniff below is
  // the real gate, so tolerate those two but reject a MISMATCHED claim.
  if (contentType && contentType !== "application/octet-stream" && !mimes.includes(contentType)) {
    return reject("mime_mismatch");
  }
  if (ext === "txt") {
    // Text files have no signature: reject NUL bytes in the first 8 KB (a
    // binary payload renamed .txt).
    const head = body.subarray(0, 8192);
    if (head.includes(0)) return reject("magic_mismatch");
  } else {
    const sigs = MAGIC[ext] ?? [];
    if (!sigs.some((sig) => body.subarray(0, sig.length).equals(sig))) return reject("magic_mismatch");
  }
  return { ok: true, ext };
}

/** Server-side per-request count guard (the client mirrors this pre-upload). */
export function validateAttachmentCount(count: number): AttachmentValidation {
  if (count > MAX_ATTACHMENT_COUNT) return reject("too_many_files");
  return { ok: true };
}
