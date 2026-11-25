/**
 * Kindergarten photo capture (R15 / R6 owner decision B).
 *
 * A kindergarten photo is unscored work exactly like a drawing: saved, an
 * adult can look at it, nothing assesses it. This module holds the parts
 * that are not routing:
 *
 *   - the consent gate: the guardian's `k_photo_capture` decision in the
 *     canonical consent ledger (`consents`, written by data-governance-svc's
 *     guardian-authorized consent routes), read the way every purpose check
 *     reads it: the LATEST row for the learner in the learner's tenant must
 *     be granted, unrevoked, inside its effective window, and recorded by a
 *     guardian. Fail closed;
 *   - the image gate: the bytes must be a JPEG or a PNG (sniffed, and equal
 *     to the declared type), within the size cap, with sane dimensions;
 *   - metadata stripping: every EXIF / XMP / IPTC / ICC / comment block of
 *     a JPEG (APP1–APP13, APP15, COM) and every text, time and EXIF chunk
 *     of a PNG is removed before the bytes are stored. Pixel data is copied
 *     unchanged; nothing is decoded or analysed;
 *   - the retention period (K_PHOTO_RETENTION_DAYS, default 90) and the
 *     size cap (K_PHOTO_MAX_BYTES, default 5 MiB).
 *
 * Nothing here sends a photo to a model, a recognizer or any third party,
 * and nothing looks for faces or anything else in the picture.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { consents, K_PHOTO_CAPTURE_CONSENT_TYPE } from "@aivo/db";

type Env = Record<string, string | undefined>;

export const K_PHOTO_CONTENT_TYPES = ["image/jpeg", "image/png"] as const;
export type KPhotoContentType = (typeof K_PHOTO_CONTENT_TYPES)[number];

export const K_PHOTO_DEFAULT_RETENTION_DAYS = 90;
export const K_PHOTO_DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
/** The largest side a stored photo may have (a phone camera is well inside it). */
export const K_PHOTO_MAX_DIMENSION = 12_000;

/** K_PHOTO_RETENTION_DAYS: whole days from capture to deletion (1–365), default 90. */
export function kPhotoRetentionDays(env: Env = process.env): number {
  const raw = Number((env.K_PHOTO_RETENTION_DAYS ?? "").trim());
  return Number.isInteger(raw) && raw >= 1 && raw <= 365 ? raw : K_PHOTO_DEFAULT_RETENTION_DAYS;
}

/** K_PHOTO_MAX_BYTES: the largest photo accepted (64 KiB–20 MiB), default 5 MiB. */
export function kPhotoMaxBytes(env: Env = process.env): number {
  const raw = Number((env.K_PHOTO_MAX_BYTES ?? "").trim());
  return Number.isInteger(raw) && raw >= 64 * 1024 && raw <= 20 * 1024 * 1024 ? raw : K_PHOTO_DEFAULT_MAX_BYTES;
}

export function kPhotoExpiry(capturedAt: Date, env: Env = process.env): Date {
  return new Date(capturedAt.getTime() + kPhotoRetentionDays(env) * 24 * 60 * 60 * 1000);
}

/* ------------------------------- Consent -------------------------------- */

export type KPhotoConsentRefusal = "no_record" | "withdrawn" | "revoked" | "expired" | "not_yet_effective" | "not_recorded_by_guardian";

export type KPhotoConsentDecision = { granted: true; consentRecordId: string } | { granted: false; reason: KPhotoConsentRefusal };

/** The roles a guardian's decision is recorded under (data-governance-svc writes `parent`). */
const GUARDIAN_ACTOR_ROLES = new Set(["parent", "guardian"]);

const asDate = (v: unknown): Date | null => (v == null ? null : new Date(v as string | Date));

/**
 * The learner's current `k_photo_capture` decision. `subjects` are the
 * learner row id and the learner's own user id (the ledger writes the
 * learner id; a decision recorded against the learner's account is the
 * same child). Throws only on a store error, which the route answers 503.
 */
export async function resolveKPhotoConsent(
  db: any,
  input: { tenantId: string; subjects: string[] },
  now: Date = new Date(),
): Promise<KPhotoConsentDecision> {
  const subjects = input.subjects.filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  if (subjects.length === 0) return { granted: false, reason: "no_record" };
  const [latest] = await db
    .select()
    .from(consents)
    .where(and(inArray(consents.subjectId, subjects), eq(consents.tenantId, input.tenantId), eq(consents.consentType, K_PHOTO_CAPTURE_CONSENT_TYPE)))
    .orderBy(desc(consents.createdAt), desc(consents.id))
    .limit(1);
  if (!latest) return { granted: false, reason: "no_record" };
  if (latest.granted !== true) return { granted: false, reason: "withdrawn" };
  if (latest.revokedAt) return { granted: false, reason: "revoked" };
  const from = asDate(latest.effectiveFrom);
  const until = asDate(latest.effectiveUntil);
  if (from && from.getTime() > now.getTime()) return { granted: false, reason: "not_yet_effective" };
  if (until && until.getTime() <= now.getTime()) return { granted: false, reason: "expired" };
  // Only a guardian's own decision counts: a support write is not consent.
  if (!GUARDIAN_ACTOR_ROLES.has(String(latest.actorRole ?? "").toLowerCase())) return { granted: false, reason: "not_recorded_by_guardian" };
  return { granted: true, consentRecordId: latest.id };
}

/* -------------------------------- Images -------------------------------- */

export type KPhotoImageRefusal =
  | { status: 413; body: { error: "photo_too_large"; maxBytes: number; retryable: false } }
  | { status: 415; body: { error: "photo_type_unsupported"; contentTypes: readonly string[]; retryable: false } }
  | { status: 422; body: { error: "photo_unreadable"; retryable: false } };

export interface KPreparedPhoto {
  contentType: KPhotoContentType;
  /** The bytes to store: the input with every metadata block removed. */
  body: Buffer;
  sha256: string;
  width: number;
  height: number;
  /** How many metadata blocks were removed. Never their content. */
  strippedBlocks: number;
}

const unreadable = (): KPhotoImageRefusal => ({ status: 422, body: { error: "photo_unreadable", retryable: false } });

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function sniffKPhotoType(bytes: Buffer): KPhotoContentType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return "image/png";
  return null;
}

/** The declared Content-Type, without parameters, lower-cased. */
export function declaredKPhotoType(header: unknown): string {
  return typeof header === "string" ? header.split(";")[0]!.trim().toLowerCase() : "";
}

/* JPEG markers kept before the scan: JFIF (APP0), Adobe colour transform (APP14), and every non-APPn segment. */
const JPEG_KEPT_APP = new Set([0xe0, 0xee]);
const JPEG_SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function stripJpeg(input: Buffer): { body: Buffer; width: number; height: number; stripped: number } | null {
  const out: Buffer[] = [input.subarray(0, 2)];
  let i = 2;
  let stripped = 0;
  let width = 0;
  let height = 0;
  while (i < input.length) {
    if (input[i] !== 0xff) return null;
    // Fill bytes before a marker.
    while (i < input.length && input[i] === 0xff) i++;
    if (i >= input.length) return null;
    const marker = input[i]!;
    const markerStart = i - 1;
    i++;
    if (marker === 0xd9) return null; // EOI before any scan: no image.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (i + 2 > input.length) return null;
    const length = input.readUInt16BE(i);
    if (length < 2 || i + length > input.length) return null;
    const segmentEnd = i + length;
    if (JPEG_SOF.has(marker)) {
      if (length < 7) return null;
      height = input.readUInt16BE(i + 3);
      width = input.readUInt16BE(i + 5);
    }
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if ((isApp && !JPEG_KEPT_APP.has(marker)) || marker === 0xfe) {
      stripped++;
    } else if (marker === 0xe0 && !input.subarray(i + 2, i + 7).equals(Buffer.from("JFIF\0", "latin1"))) {
      // An APP0 that is not the JFIF header (JFXX thumbnails) can carry an embedded picture.
      stripped++;
    } else {
      out.push(input.subarray(markerStart, segmentEnd));
    }
    i = segmentEnd;
    if (marker === 0xda) {
      // Start of scan: the entropy-coded data and everything after it (further
      // scans, restart markers, EOI) is pixel data, copied unchanged. A
      // metadata segment after the first scan is dropped too.
      const rest = stripJpegTail(input.subarray(i));
      if (!rest) return null;
      out.push(rest.body);
      stripped += rest.stripped;
      if (!width || !height) return null;
      return { body: Buffer.concat(out), width, height, stripped };
    }
  }
  return null;
}

/** After the first scan: copy entropy data; drop APPn / COM segments between later scans. */
function stripJpegTail(tail: Buffer): { body: Buffer; stripped: number } | null {
  const out: Buffer[] = [];
  let stripped = 0;
  let copyFrom = 0;
  let i = 0;
  while (i < tail.length - 1) {
    if (tail[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = tail[i + 1]!;
    if (marker === 0x00 || marker === 0xff || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += marker === 0xff ? 1 : 2;
      continue;
    }
    if (marker === 0xd9) {
      out.push(tail.subarray(copyFrom, i + 2));
      return { body: Buffer.concat(out), stripped };
    }
    if (i + 4 > tail.length) return null;
    const length = tail.readUInt16BE(i + 2);
    if (length < 2 || i + 2 + length > tail.length) return null;
    const isMeta = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    if (isMeta) {
      out.push(tail.subarray(copyFrom, i));
      stripped++;
      i += 2 + length;
      copyFrom = i;
      continue;
    }
    i += 2 + length;
  }
  // No EOI: a truncated file is not stored.
  return null;
}

/* PNG chunks kept: the critical ones and the colour/transparency/density ancillaries. */
const PNG_KEPT = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD", "pHYs"]);

function stripPng(input: Buffer): { body: Buffer; width: number; height: number; stripped: number } | null {
  const out: Buffer[] = [PNG_SIGNATURE];
  let i = 8;
  let stripped = 0;
  let width = 0;
  let height = 0;
  let sawIdat = false;
  let first = true;
  while (i + 12 <= input.length) {
    const length = input.readUInt32BE(i);
    const type = input.subarray(i + 4, i + 8).toString("latin1");
    if (!/^[A-Za-z]{4}$/.test(type)) return null;
    const end = i + 12 + length;
    if (end > input.length) return null;
    if (first) {
      if (type !== "IHDR" || length !== 13) return null;
      width = input.readUInt32BE(i + 8);
      height = input.readUInt32BE(i + 12);
      first = false;
    }
    if (type === "IDAT") sawIdat = true;
    if (PNG_KEPT.has(type)) out.push(input.subarray(i, end));
    else stripped++;
    i = end;
    if (type === "IEND") {
      if (!sawIdat || !width || !height) return null;
      return { body: Buffer.concat(out), width, height, stripped };
    }
  }
  return null;
}

/**
 * Validate and strip one uploaded photo. The declared type must be one of
 * the two allowed types AND match the bytes; the size cap applies to what
 * was sent. Returns the bytes to store, or a typed refusal.
 */
export function prepareKPhoto(input: { declaredType: string; bytes: Buffer; maxBytes: number }): KPreparedPhoto | KPhotoImageRefusal {
  if (input.bytes.length > input.maxBytes) {
    return { status: 413, body: { error: "photo_too_large", maxBytes: input.maxBytes, retryable: false } };
  }
  const unsupported: KPhotoImageRefusal = { status: 415, body: { error: "photo_type_unsupported", contentTypes: K_PHOTO_CONTENT_TYPES, retryable: false } };
  if (!(K_PHOTO_CONTENT_TYPES as readonly string[]).includes(input.declaredType)) return unsupported;
  const sniffed = sniffKPhotoType(input.bytes);
  if (!sniffed) return input.bytes.length === 0 ? unreadable() : unsupported;
  if (sniffed !== input.declaredType) return unsupported;
  const result = sniffed === "image/jpeg" ? stripJpeg(input.bytes) : stripPng(input.bytes);
  if (!result) return unreadable();
  if (result.width < 1 || result.height < 1 || result.width > K_PHOTO_MAX_DIMENSION || result.height > K_PHOTO_MAX_DIMENSION) return unreadable();
  return {
    contentType: sniffed,
    body: result.body,
    sha256: createHash("sha256").update(result.body).digest("hex"),
    width: result.width,
    height: result.height,
    strippedBlocks: result.stripped,
  };
}

export const __testing = { stripJpeg, stripPng };
