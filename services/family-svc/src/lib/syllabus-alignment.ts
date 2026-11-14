/**
 * Deterministic syllabus → tutor-subject alignment.
 *
 * Runs inline at upload time (POST /api/family/teacher/syllabus): the
 * syllabus text is scanned for subject keywords and matched against the AIVO
 * tutor team. No ML, no network — a keyword heuristic, and the UI only claims
 * exactly that ("AIVO matches your syllabus to tutor subjects").
 *
 * The subject → tutor registry below is a hardcoded mirror of the canonical
 * web registry in apps/web/src/lib/tutors.ts (TUTORS). If a tutor/subject is
 * added there, add it here too — `subject` and `tutorId` (the web `slug`)
 * must match the web values so alignment chips render consistently.
 *
 * Extraction pipeline (extractSyllabusText, in decision order):
 *  - PDFs: uncompressed or Flate-compressed text streams are read directly
 *    (node:zlib, dependency-free). PDFs whose embedded text layer yields
 *    nothing (scanned/image-only PDFs) are OCR'd — see OCR below.
 *  - Plain text / JSON / CSV / XML: read as UTF-8.
 *  - DOCX: real text-layer extraction, dependency-free — a .docx is a ZIP, so
 *    word/document.xml is located by walking the central directory (falling
 *    back to scanning "PK\x03\x04" local file headers), inflated with
 *    node:zlib (method 8 → inflateRawSync, method 0 → raw slice, XML capped
 *    at 10 MB), and the <w:t> runs are concatenated with paragraph/tab
 *    breaks and XML entities decoded. A malformed ZIP falls back to
 *    filename-only — extraction never throws.
 *  - OCR (image/* uploads + scanned PDFs): feature-detected EXTERNAL CLIs, no
 *    npm deps. `tesseract <file> stdout -l eng --psm 3` OCRs images;
 *    `pdftoppm -png -r 150` rasterises the first 3 pages of a text-less PDF
 *    for tesseract. Detection runs ONCE per process (`--version`/`-v` probe,
 *    cached promise); each invocation has a hard ~20 s timeout, temp files
 *    live under fs.mkdtemp(os.tmpdir()) and are removed in finally, and OCR
 *    output is capped at ~200 KB. When the tools are absent on the host — or
 *    SYLLABUS_DISABLE_OCR=1 is set — behavior remains the previous honest
 *    filename-only fallback (status 'stored'): documented here, not silent.
 *  - Everything else (unknown binaries): filename keywords only. The
 *    filename is ALWAYS part of the legacy matching corpus (`text`)
 *    regardless of body extraction.
 *
 * Body versus filename (syllabus → classroom alignment, SG01/SG02): the
 * result also carries `bodyText` — the document's own text, never the
 * filename — with a measured `status` (full | partial | unreadable |
 * unknown), `origin` (text | ocr | none), `coverage` and the `omitted`
 * regions (pages outside the OCR bound, pages with no text layer, failed
 * pages, unsupported formats). Curriculum parsing, weekly plans and lessons
 * read `bodyText` only; the filename corpus is for the subject matcher.
 * PDF pages are separated by a form feed on its own line (PAGE_BREAK), so a
 * character offset in `bodyText` maps back to its page.
 *
 * Honest limits:
 *  - Matching is keyword-based; a syllabus that never uses a subject's
 *    vocabulary will honestly end up "stored" (no match), not fabricated.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inflateSync, gunzipSync, inflateRawSync } from "node:zlib";

export interface SyllabusAlignmentEntry {
  subject: string;
  /** The tutor slug from apps/web/src/lib/tutors.ts (e.g. "nova"). */
  tutorId: string;
  tutorName: string;
  /** 0..1, deterministic function of distinct matched terms + occurrences. */
  confidence: number;
  matchedTerms: string[];
}

/** Mirror of apps/web/src/lib/tutors.ts TUTORS (slug/name/subject) + keywords. */
const SUBJECT_TUTORS: { subject: string; tutorId: string; tutorName: string; keywords: string[] }[] = [
  { subject: "Mathematics", tutorId: "nova", tutorName: "Nova", keywords: ["math", "maths", "mathematics", "algebra", "geometry", "arithmetic", "fraction", "fractions", "decimals", "calculus", "trigonometry", "numeracy", "number sense", "multiplication", "division", "place value", "equations"] },
  { subject: "English & Reading", tutorId: "sage", tutorName: "Sage", keywords: ["english", "reading", "ela", "literacy", "phonics", "writing", "grammar", "vocabulary", "comprehension", "literature", "spelling", "language arts", "essay"] },
  { subject: "Science", tutorId: "spark", tutorName: "Spark", keywords: ["science", "biology", "chemistry", "physics", "ecosystem", "ecosystems", "experiment", "experiments", "photosynthesis", "earth science", "life science", "physical science", "astronomy", "lab safety"] },
  { subject: "History", tutorId: "chrono", tutorName: "Chrono", keywords: ["history", "civics", "social studies", "ancient", "revolution", "timeline", "timelines", "government", "historical"] },
  { subject: "Coding", tutorId: "pixel", tutorName: "Pixel", keywords: ["coding", "programming", "computer science", "python", "scratch", "javascript", "robotics", "algorithm", "algorithms", "debugging"] },
  { subject: "Speech", tutorId: "echo", tutorName: "Echo", keywords: ["speech", "articulation", "phonology", "stuttering", "speech therapy"] },
  { subject: "Social-Emotional", tutorId: "harmony", tutorName: "Harmony", keywords: ["social emotional", "social-emotional", "sel", "self-regulation", "empathy", "coping", "emotions", "feelings"] },
  { subject: "Geography", tutorId: "atlas", tutorName: "Atlas", keywords: ["geography", "continents", "landforms", "map skills", "cartography"] },
  { subject: "Music", tutorId: "cadence", tutorName: "Cadence", keywords: ["music", "rhythm", "melody", "choir", "instrument", "instruments", "band", "orchestra", "singing"] },
  { subject: "PE & Health", tutorId: "vigor", tutorName: "Vigor", keywords: ["physical education", "pe", "fitness", "exercise", "nutrition", "wellness", "health class", "sports"] },
  { subject: "Languages", tutorId: "lingua", tutorName: "Lingua", keywords: ["spanish", "french", "german", "mandarin", "japanese", "latin", "world language", "world languages", "foreign language", "esl", "bilingual"] },
  { subject: "STEM", tutorId: "forge", tutorName: "Forge", keywords: ["stem", "engineering", "design thinking", "design challenge", "maker", "makerspace", "invention"] },
  { subject: "Life Skills", tutorId: "compass", tutorName: "Compass", keywords: ["life skills", "executive function", "organization", "planning", "independent living", "daily living", "time management"] },
  // Bare "arts" is deliberately absent (it would misfire on "language arts").
  { subject: "Creative Arts", tutorId: "muse", tutorName: "Muse", keywords: ["art", "drawing", "painting", "sculpture", "visual arts", "creative arts", "crafts", "theater", "theatre", "drama"] },
];

/** Bound regex work on pathological inputs. */
const MAX_CORPUS_CHARS = 200_000;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Count occurrences of a keyword: word-boundary for single tokens, substring for phrases. */
function countOccurrences(corpus: string, keyword: string): number {
  const re = keyword.includes(" ")
    ? new RegExp(escapeRegExp(keyword), "g")
    : new RegExp(`\\b${escapeRegExp(keyword)}\\b`, "g");
  return (corpus.match(re) ?? []).length;
}

/** Unescape a PDF literal string body: \( \) \\ \n \r \t and octal escapes. */
function unescapePdfString(s: string): string {
  return s
    .replace(/\\([0-7]{1,3})/g, (_, oct: string) => String.fromCharCode(parseInt(oct, 8)))
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\([()\\])/g, "$1");
}

/** Pull the text shown by Tj / TJ operators out of decoded PDF content. */
function extractPdfTextOperators(content: string): string {
  const out: string[] = [];
  // (string) Tj  /  (string) '  — single-string show operators
  for (const m of content.matchAll(/\(((?:\\.|[^\\()])*)\)\s*(?:Tj|')/g)) {
    out.push(unescapePdfString(m[1]));
  }
  // [ (a) -120 (b) ] TJ — array show operator
  for (const m of content.matchAll(/\[((?:\\.|[^\]])*)\]\s*TJ/g)) {
    for (const s of m[1].matchAll(/\(((?:\\.|[^\\()])*)\)/g)) out.push(unescapePdfString(s[1]));
  }
  return out.join(" ");
}

/**
 * Light, dependency-free PDF text pass: raw bytes plus every stream block we
 * can inflate with node:zlib (FlateDecode is by far the most common filter).
 * Compressed non-Flate streams and image-only pages honestly yield nothing.
 * Exported for tests: `extractPdfText(pdf) === ""` is exactly the needs-OCR
 * predicate that sends a PDF down the pdftoppm+tesseract branch.
 */
export function extractPdfText(body: Buffer): string {
  const raw = body.toString("latin1");
  const segments: string[] = [raw];
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    const bytes = Buffer.from(m[1], "latin1");
    try {
      segments.push(inflateSync(bytes).toString("latin1"));
    } catch {
      try {
        segments.push(gunzipSync(bytes).toString("latin1"));
      } catch {
        /* not a zlib/gzip stream — skip */
      }
    }
  }
  return segments.map(extractPdfTextOperators).join(" ").trim();
}

/** Heuristic: does this buffer look like plain text (mostly printable bytes)? */
function looksTextual(body: Buffer): boolean {
  const sample = body.subarray(0, 4096);
  if (sample.length === 0) return false;
  let printable = 0;
  for (const b of sample) {
    if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 128) printable += 1;
  }
  return printable / sample.length > 0.9 && !sample.includes(0);
}

// ---------------------------------------------------------------------------
// DOCX: dependency-free ZIP walk → word/document.xml → <w:t> text runs.
// ---------------------------------------------------------------------------

const ZIP_LFH_SIG = 0x04034b50; // "PK\x03\x04" little-endian
const ZIP_CDFH_SIG = 0x02014b50; // "PK\x01\x02"
const ZIP_EOCD_SIG = 0x06054b50; // "PK\x05\x06"
/** Cap the decompressed word/document.xml (upload body is already ≤30 MB upstream). */
const MAX_DOCX_XML_BYTES = 10 * 1024 * 1024;

/** Decompress one ZIP entry given its local-file-header offset + central-dir metadata. */
function readZipEntryData(zip: Buffer, lfhOffset: number, method: number, compressedSize: number): Buffer | null {
  if (lfhOffset + 30 > zip.length || zip.readUInt32LE(lfhOffset) !== ZIP_LFH_SIG) return null;
  const nameLen = zip.readUInt16LE(lfhOffset + 26);
  const extraLen = zip.readUInt16LE(lfhOffset + 28);
  const dataStart = lfhOffset + 30 + nameLen + extraLen;
  if (compressedSize < 0 || dataStart + compressedSize > zip.length) return null;
  const data = zip.subarray(dataStart, dataStart + compressedSize);
  if (method === 0) return data.length <= MAX_DOCX_XML_BYTES ? Buffer.from(data) : null; // stored
  if (method === 8) return inflateRawSync(data, { maxOutputLength: MAX_DOCX_XML_BYTES }); // deflate
  return null; // other compression methods: not supported, honest fallback
}

/**
 * Locate a named entry in a ZIP buffer: prefer the central directory (found
 * via the end-of-central-directory record), fall back to scanning
 * "PK\x03\x04" local file headers for truncated/odd archives. Returns the
 * decompressed bytes or null; never throws to callers that catch (see
 * extractDocxText).
 */
function findZipEntry(zip: Buffer, wantName: string): Buffer | null {
  // 1) End-of-central-directory record: last 22 bytes + up to 64 KB comment.
  const eocdMin = 22;
  if (zip.length >= eocdMin) {
    const scanFloor = Math.max(0, zip.length - eocdMin - 65535);
    for (let i = zip.length - eocdMin; i >= scanFloor; i--) {
      if (zip.readUInt32LE(i) !== ZIP_EOCD_SIG) continue;
      const count = zip.readUInt16LE(i + 10);
      let off = zip.readUInt32LE(i + 16);
      for (let n = 0; n < count && off + 46 <= zip.length; n++) {
        if (zip.readUInt32LE(off) !== ZIP_CDFH_SIG) break;
        const method = zip.readUInt16LE(off + 10);
        const compressedSize = zip.readUInt32LE(off + 20);
        const nameLen = zip.readUInt16LE(off + 28);
        const extraLen = zip.readUInt16LE(off + 30);
        const commentLen = zip.readUInt16LE(off + 32);
        const lfhOffset = zip.readUInt32LE(off + 42);
        if (off + 46 + nameLen > zip.length) break;
        const name = zip.toString("utf8", off + 46, off + 46 + nameLen);
        if (name === wantName) return readZipEntryData(zip, lfhOffset, method, compressedSize);
        off += 46 + nameLen + extraLen + commentLen;
      }
      break; // one EOCD is enough — if the entry wasn't in the central dir, fall through
    }
  }
  // 2) Fallback: walk local file headers directly (no central directory).
  let i = 0;
  while (i >= 0 && i + 30 <= zip.length) {
    i = zip.indexOf("PK\x03\x04", i, "latin1");
    if (i < 0 || i + 30 > zip.length) break;
    const method = zip.readUInt16LE(i + 8);
    const compressedSize = zip.readUInt32LE(i + 18);
    const nameLen = zip.readUInt16LE(i + 26);
    const extraLen = zip.readUInt16LE(i + 28);
    if (i + 30 + nameLen <= zip.length && zip.toString("utf8", i + 30, i + 30 + nameLen) === wantName) {
      return readZipEntryData(zip, i, method, compressedSize);
    }
    // Skip past this entry's data when sizes are sane, else just past the signature.
    const next = i + 30 + nameLen + extraLen + compressedSize;
    i = next > i + 4 && next <= zip.length ? next : i + 4;
  }
  return null;
}

/** Decode the five XML named entities plus numeric character references. */
function decodeXmlEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|#x[0-9a-fA-F]+|#[0-9]+);/g, (whole, ent: string) => {
    switch (ent) {
      case "amp": return "&";
      case "lt": return "<";
      case "gt": return ">";
      case "quot": return '"';
      case "apos": return "'";
    }
    const code = ent[1] === "x" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
    try {
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    } catch {
      return whole;
    }
  });
}

/**
 * DOCX text layer, dependency-free: unzip word/document.xml (see findZipEntry)
 * and concatenate the <w:t> runs, inserting newlines at </w:p> / <w:br/> and
 * tabs at <w:tab/>. Malformed input → "" (caller falls back to filename-only).
 * Exported for direct unit testing.
 */
export function extractDocxText(body: Buffer): string {
  return readDocx(body).text;
}

/** DOCX body text plus how many embedded pictures it holds (their text is not read). */
function readDocx(body: Buffer): { text: string; images: number } {
  try {
    if (body.length < 4 || body.readUInt32LE(0) !== ZIP_LFH_SIG) return { text: "", images: 0 };
    const xmlBuf = findZipEntry(body, "word/document.xml");
    if (!xmlBuf) return { text: "", images: 0 };
    const xml = xmlBuf.toString("utf8");
    const images = (xml.match(/<(?:w:drawing|w:pict)\b/g) ?? []).length;
    // Turn structural break tags into synthetic text runs so a single <w:t>
    // scan yields correctly separated paragraphs/tabbed cells.
    const withBreaks = xml
      .replace(/<w:tab\b[^>]*\/>/g, "<w:t>\t</w:t>")
      .replace(/<w:br\b[^>]*\/>/g, "<w:t>\n</w:t>")
      .replace(/<\/w:p>/g, "<w:t>\n</w:t>");
    const parts: string[] = [];
    for (const m of withBreaks.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
      parts.push(decodeXmlEntities(m[1]));
    }
    return { text: parts.join("").trim(), images };
  } catch {
    return { text: "", images: 0 }; // malformed ZIP/XML: honest empty result, never a throw
  }
}

// ---------------------------------------------------------------------------
// PDF pages: best-effort page tree walk so text is attributed to its page.
// ---------------------------------------------------------------------------

interface PdfObject {
  dict: string;
  /** Decoded stream content (latin1), or null when absent / not decodable. */
  stream: string | null;
}

function decodePdfStream(dict: string, bytes: Buffer): string | null {
  if (!/\/Filter\b/.test(dict)) return bytes.toString("latin1");
  if (!/\/FlateDecode\b/.test(dict)) return null;
  try {
    return inflateSync(bytes).toString("latin1");
  } catch {
    try {
      return gunzipSync(bytes).toString("latin1");
    } catch {
      return null;
    }
  }
}

/** Every indirect object of the file, including those inside object streams. */
function parsePdfObjects(raw: string): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const objRe = /(\d+)\s+\d+\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = objRe.exec(raw)) !== null) {
    const num = Number(m[1]);
    const bodyStart = objRe.lastIndex;
    const endObj = raw.indexOf("endobj", bodyStart);
    // The `stream` keyword precedes the data, so it is always found before
    // the object's first "endobj" (even one that occurs inside the data).
    const sm = /stream\r?\n/.exec(raw.slice(bodyStart, endObj === -1 ? raw.length : endObj));
    if (sm) {
      const streamAt = bodyStart + sm.index;
      const dataStart = streamAt + sm[0].length;
      const dataEnd = raw.indexOf("endstream", dataStart);
      if (dataEnd === -1) break;
      const dict = raw.slice(bodyStart, streamAt);
      objects.set(num, { dict, stream: decodePdfStream(dict, Buffer.from(raw.slice(dataStart, dataEnd), "latin1")) });
      objRe.lastIndex = dataEnd + "endstream".length;
    } else {
      if (endObj === -1) break;
      objects.set(num, { dict: raw.slice(bodyStart, endObj), stream: null });
      objRe.lastIndex = endObj + "endobj".length;
    }
  }
  // PDF 1.5 object streams hold page / pages dictionaries of most modern files.
  for (const obj of [...objects.values()]) {
    if (!obj.stream || !/\/Type\s*\/ObjStm\b/.test(obj.dict)) continue;
    const n = Number(/\/N\s+(\d+)/.exec(obj.dict)?.[1] ?? 0);
    const first = Number(/\/First\s+(\d+)/.exec(obj.dict)?.[1] ?? 0);
    if (!n || !first || first > obj.stream.length) continue;
    const header = obj.stream.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n && 2 * i + 1 < header.length; i++) {
      const num = header[2 * i]!;
      const off = header[2 * i + 1]!;
      const next = 2 * i + 3 < header.length && i + 1 < n ? header[2 * i + 3]! : obj.stream.length - first;
      if (!Number.isFinite(num) || !Number.isFinite(off) || objects.has(num)) continue;
      objects.set(num, { dict: obj.stream.slice(first + off, first + next), stream: null });
    }
  }
  return objects;
}

const PDF_REF_RE = /(\d+)\s+\d+\s+R/g;

/** Page object numbers in reading order (page tree walk), or [] when the tree is not readable. */
function pdfPageOrder(objects: Map<number, PdfObject>): number[] {
  const isPages = (o: PdfObject) => /\/Type\s*\/Pages\b/.test(o.dict) && /\/Kids\b/.test(o.dict);
  const isPage = (o: PdfObject) => /\/Type\s*\/Page(?![A-Za-z])/.test(o.dict);
  const roots = [...objects.entries()].filter(([, o]) => isPages(o) && !/\/Parent\b/.test(o.dict));
  const order: number[] = [];
  const seen = new Set<number>();
  const walk = (num: number, depth: number) => {
    if (seen.has(num) || depth > 64) return;
    seen.add(num);
    const o = objects.get(num);
    if (!o) return;
    if (isPages(o)) {
      const kids = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict)?.[1] ?? "";
      for (const k of kids.matchAll(PDF_REF_RE)) walk(Number(k[1]), depth + 1);
    } else if (isPage(o)) {
      order.push(num);
    }
  };
  if (roots.length === 1) walk(roots[0]![0], 0);
  return order;
}

/**
 * Text shown by one decoded content stream, with line breaks where the
 * stream moves to a new line (T*, ', a Td/TD/Tm that changes the baseline,
 * ET). Inside a TJ array the pieces are one run; only a wide gap is a space.
 */
function pdfContentToLines(content: string): string {
  const tokenRe =
    /\(((?:\\.|[^\\()])*)\)\s*(Tj|')|\[((?:\\.|[^\]\\])*)\]\s*TJ|(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+T[dD]\b|(?:-?\d*\.?\d+\s+){5}(-?\d*\.?\d+)\s+Tm\b|\bT\*|\bET\b/g;
  let out = "";
  let lastTmY: number | null = null;
  const newline = () => {
    if (out && !out.endsWith("\n")) out += "\n";
  };
  const show = (s: string) => {
    if (out && !out.endsWith("\n") && !out.endsWith(" ")) out += " ";
    out += s;
  };
  for (const m of content.matchAll(tokenRe)) {
    if (m[2] !== undefined) {
      if (m[2] === "'") newline();
      show(unescapePdfString(m[1] ?? ""));
    } else if (m[3] !== undefined) {
      let run = "";
      for (const part of m[3].matchAll(/\(((?:\\.|[^\\()])*)\)|(-?\d*\.?\d+)/g)) {
        if (part[1] !== undefined) run += unescapePdfString(part[1]);
        else if (Number(part[2]) < -200 && run && !run.endsWith(" ")) run += " ";
      }
      show(run);
    } else if (m[5] !== undefined) {
      if (Number(m[5]) !== 0) newline();
    } else if (m[6] !== undefined) {
      const y = Number(m[6]);
      if (lastTmY !== null && y !== lastTmY) newline();
      lastTmY = y;
    } else {
      newline();
    }
  }
  return out.trim();
}

/**
 * The text layer of each page, in reading order; null when the page tree
 * could not be walked (the caller then cannot attribute text to pages).
 * Exported for tests.
 */
export function extractPdfPages(body: Buffer): string[] | null {
  try {
    const objects = parsePdfObjects(body.toString("latin1"));
    const order = pdfPageOrder(objects);
    if (order.length === 0) return null;
    return order.map((num) => {
      const dict = objects.get(num)!.dict;
      const contents = /\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/.exec(dict)?.[1] ?? "";
      const parts: string[] = [];
      for (const ref of contents.matchAll(PDF_REF_RE)) {
        const stream = objects.get(Number(ref[1]))?.stream;
        if (stream) parts.push(pdfContentToLines(stream));
      }
      return parts.filter(Boolean).join("\n");
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// OCR: feature-detected external CLIs (tesseract, pdftoppm) — no npm deps.
// ---------------------------------------------------------------------------

/** Hard per-invocation timeout for external OCR tools. */
const OCR_TIMEOUT_MS = 20_000;
/** Cap total OCR output so a pathological scan can't bloat the corpus. */
const OCR_MAX_CHARS = 200_000;
/**
 * Pages of a scanned PDF OCR'd by default (the legacy inline upload). The
 * canonical parse worker passes a larger bound; every page outside the
 * bound is reported in `omitted`, never silently dropped.
 */
const OCR_MAX_PDF_PAGES = 3;

/**
 * Environment for the OCR child processes. tesseract parallelises with
 * OpenMP, whose idle threads spin-wait: under concurrent uploads (or a busy
 * CI runner) the spinning threads starve each other until the 20 s timeout
 * fires and the upload silently degrades to the "no text" fallback. One
 * thread per invocation keeps each OCR bounded; an operator-set
 * OMP_THREAD_LIMIT still wins.
 */
export function ocrChildEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return { ...env, OMP_THREAD_LIMIT: env.OMP_THREAD_LIMIT || "1" };
}

function runCli(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: OCR_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, env: ocrChildEnv() }, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout);
    });
  });
}

let ocrToolProbe: Promise<{ tesseract: boolean; pdftoppm: boolean }> | undefined;

/**
 * Feature-detect the OCR CLIs ONCE per process (the probe promise is cached).
 * SYLLABUS_DISABLE_OCR=1 is the escape hatch: it reports both tools absent
 * (checked per call, ahead of the cache, so tests/ops can toggle it live) and
 * extraction keeps the honest filename-only behavior for images/scans.
 */
function detectOcrTools(): Promise<{ tesseract: boolean; pdftoppm: boolean }> {
  if (process.env.SYLLABUS_DISABLE_OCR === "1") {
    return Promise.resolve({ tesseract: false, pdftoppm: false });
  }
  ocrToolProbe ??= Promise.all([
    runCli("tesseract", ["--version"]).then(() => true, () => false),
    runCli("pdftoppm", ["-v"]).then(() => true, () => false),
  ]).then(([tesseract, pdftoppm]) => ({ tesseract, pdftoppm }));
  return ocrToolProbe;
}

/** tesseract language pack(s), e.g. "eng" or "eng+fra". Unset = English only. */
function ocrLanguages(): string {
  const langs = (process.env.SYLLABUS_OCR_LANGS || "").trim();
  return /^[A-Za-z_]+(\+[A-Za-z_]+)*$/.test(langs) ? langs : "eng";
}

/**
 * The OCR boundary. `null` text = the tool failed (retryable); "" = the tool
 * ran and found nothing. Tests inject a driver; production uses the CLIs.
 */
export interface OcrDriver {
  available(): Promise<{ tesseract: boolean; pdftoppm: boolean }>;
  image(body: Buffer): Promise<string | null>;
  openPdf(body: Buffer): Promise<OcrPdfSession>;
}
export interface OcrPdfSession {
  /** OCR one 1-based page; `undefined` = the PDF has no such page. */
  page(page: number): Promise<string | null | undefined>;
  close(): Promise<void>;
}

const cliOcrDriver: OcrDriver = {
  available: detectOcrTools,
  async image(body) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "aivo-syllabus-ocr-"));
    try {
      const file = path.join(dir, "input.img"); // leptonica sniffs the format from content
      await writeFile(file, body);
      return await runCli("tesseract", [file, "stdout", "-l", ocrLanguages(), "--psm", "3"]);
    } catch {
      return null;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
  async openPdf(body) {
    let dir: string | null = null;
    try {
      dir = await mkdtemp(path.join(os.tmpdir(), "aivo-syllabus-ocr-"));
      await writeFile(path.join(dir, "input.pdf"), body);
    } catch {
      /* every page then reports a tool failure */
    }
    return {
      async page(page) {
        if (!dir) return null;
        const prefix = path.join(dir, `page-${page}`);
        try {
          await runCli("pdftoppm", ["-png", "-r", "150", "-f", String(page), "-l", String(page), "-singlefile", path.join(dir, "input.pdf"), prefix]);
        } catch {
          // pdftoppm errors on a first page beyond the last one.
          return page > 1 ? undefined : null;
        }
        try {
          if (!(await readdir(dir)).includes(`page-${page}.png`)) return undefined;
          return await runCli("tesseract", [`${prefix}.png`, "stdout", "-l", ocrLanguages(), "--psm", "3"]);
        } catch {
          return null;
        } finally {
          await rm(`${prefix}.png`, { force: true });
        }
      },
      async close() {
        if (dir) await rm(dir, { recursive: true, force: true });
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Extraction result: what was read, from where, and what was not.
// ---------------------------------------------------------------------------

/** Bump when the extraction output for the same bytes can change. */
export const SYLLABUS_EXTRACTOR_VERSION = "syllabus-extract/2026-11-10.1";

export type ExtractionStatus = "full" | "partial" | "unreadable" | "unknown";
export type ExtractionOrigin = "text" | "ocr" | "none";
export interface ExtractionCoverage {
  unitsRead: number | null;
  unitsTotal: number | null;
  unit: "page" | "sheet" | "char";
}
/** `reason` is a stable machine code; `label` names the region ("Page 4"). */
export interface OmittedRegion {
  label: string;
  reason: string;
}

export interface ExtractedSyllabusText {
  /**
   * LEGACY keyword-matching corpus: the filename hint followed by the body.
   * It exists for the deterministic subject matcher only and is NOT syllabus
   * text — anything that teaches, parses or stores curriculum reads `bodyText`.
   */
  text: string;
  /** What the legacy corpus really came from — kept honest for logging/tests. */
  source: "pdf" | "text" | "docx" | "ocr" | "filename";
  /** The document's own text. Never contains the filename; "" when unreadable. */
  bodyText: string;
  /** The filename with separators normalised — a hint, never source text. */
  filenameHint: string;
  /** 'unknown' = text was read but its coverage could not be measured. */
  status: ExtractionStatus;
  origin: ExtractionOrigin;
  coverage: ExtractionCoverage | null;
  omitted: OmittedRegion[];
  extractorVersion: string;
  /** A later attempt could read more (an OCR tool failed or ran out of time). */
  retryable: boolean;
}

export interface ExtractSyllabusOptions {
  /** Pages of a PDF that may be OCR'd in this call (default 3). */
  maxOcrPages?: number;
  /** Wall-clock budget for OCR in this call; pages not reached are omitted. */
  ocrBudgetMs?: number;
  /**
   * OCR the pages of a PDF that have no text layer while other pages do
   * (default false: such pages are reported as omitted instead).
   */
  ocrTextlessPages?: boolean;
  ocr?: OcrDriver;
}

/** Page separator inside `bodyText`: a form feed on a line of its own. */
export const PAGE_BREAK = "\n\f\n";
const MAX_OMITTED = 40;

/** Enough real text to be a document body (not OCR specks or a stray glyph). */
function isReadableBody(text: string): boolean {
  const t = text.trim();
  return t.length >= 20 && (t.match(/\p{L}/gu)?.length ?? 0) >= 8;
}

/** Line endings normalised; NUL / control bytes (Postgres rejects NUL) removed. */
function cleanBodyText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/^[\n ]+|[\n\f ]+$/g, "");
}

function letterCount(text: string): number {
  return text.match(/\p{L}/gu)?.length ?? 0;
}

/** "Page 4" / "Pages 4–9" entries for the given 1-based pages, in order. */
function pageRegions(pages: Array<{ page: number; reason: string }>): OmittedRegion[] {
  const out: OmittedRegion[] = [];
  let i = 0;
  while (i < pages.length) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1]!.reason === pages[i]!.reason && pages[j + 1]!.page === pages[j]!.page + 1) j++;
    const from = pages[i]!.page;
    const to = pages[j]!.page;
    out.push({ label: from === to ? `Page ${from}` : `Pages ${from}–${to}`, reason: pages[i]!.reason });
    i = j + 1;
  }
  return out;
}

interface BodyExtraction {
  legacyBody: string;
  legacySource: ExtractedSyllabusText["source"] | null;
  bodyText: string;
  origin: ExtractionOrigin;
  coverage: ExtractionCoverage | null;
  omitted: OmittedRegion[];
  /** false = text was read but coverage could not be measured. */
  measured: boolean;
  retryable: boolean;
}

const UNREADABLE = (label: string, reason: string, retryable = false): BodyExtraction => ({
  legacyBody: "",
  legacySource: null,
  bodyText: "",
  origin: "none",
  coverage: null,
  omitted: [{ label, reason }],
  measured: true,
  retryable,
});

async function extractPdfBody(body: Buffer, opts: ExtractSyllabusOptions): Promise<BodyExtraction> {
  const ocr = opts.ocr ?? cliOcrDriver;
  const maxOcrPages = Math.min(500, Math.max(0, opts.maxOcrPages ?? OCR_MAX_PDF_PAGES));
  const deadline = opts.ocrBudgetMs ? Date.now() + opts.ocrBudgetMs : null;
  const crude = extractPdfText(body);
  const mapped = extractPdfPages(body);
  const mappedHasText = !!mapped && mapped.some((p) => letterCount(p) > 0);

  // A text layer the page walk could not attribute (text in form XObjects,
  // an unreadable page tree): keep the whole-file pass and say the coverage
  // was not measured rather than claim every page was read.
  if (crude && (!mappedHasText || letterCount(mapped!.join(" ")) < 0.9 * letterCount(crude))) {
    return {
      legacyBody: crude,
      legacySource: "pdf",
      bodyText: crude,
      origin: "text",
      coverage: { unitsRead: null, unitsTotal: mapped ? mapped.length : null, unit: "page" },
      omitted: [],
      measured: false,
      retryable: false,
    };
  }

  const total = mapped ? mapped.length : null;
  const pages: string[] = mapped ? mapped.map((p) => (letterCount(p) > 0 ? p : "")) : [];
  const skipped: Array<{ page: number; reason: string }> = [];
  const ocrPages: string[] = [];
  let usedOcr = false;
  let retryable = false;
  let reachedEnd = total !== null;
  let ocrChars = 0;
  let ocrCalls = 0;
  const tools = await ocr.available();
  const canOcr = tools.tesseract && tools.pdftoppm && (!mappedHasText || opts.ocrTextlessPages === true);
  const session = canOcr ? await ocr.openPdf(body) : null;
  try {
    // Pages with no text layer (all of them for a scan) go through OCR, in
    // order, inside the page / time / size bounds. With an unreadable page
    // tree the page count is unknown: OCR walks pages until the PDF ends.
    for (let page = 1; total === null ? page <= 500 : page <= total; page++) {
      if (total !== null && pages[page - 1]) continue;
      let reason: string | null = null;
      if (!session) reason = mappedHasText ? "no_text_layer" : "ocr_unavailable";
      else if (ocrCalls >= maxOcrPages) reason = "page_limit";
      else if (ocrChars >= OCR_MAX_CHARS) reason = "char_limit";
      else if (deadline !== null && Date.now() > deadline) reason = "time_limit";
      if (reason) {
        if (reason === "time_limit") retryable = true;
        skipped.push({ page, reason });
        if (total === null) break; // unknown length: nothing past here was looked at
        continue;
      }
      ocrCalls++;
      const text = await session!.page(page);
      if (text === undefined) {
        reachedEnd = true;
        break;
      }
      pages[page - 1] = "";
      if (text === null) {
        skipped.push({ page, reason: "ocr_failed" });
        retryable = true;
        continue;
      }
      ocrChars += text.length;
      ocrPages.push(text);
      if (letterCount(text) === 0) {
        skipped.push({ page, reason: "no_text_found" });
        continue;
      }
      usedOcr = true;
      pages[page - 1] = text.trim();
    }
  } finally {
    await session?.close();
  }

  const read = pages.filter((p) => p).length;
  const omitted = pageRegions(skipped);
  if (!reachedEnd && omitted.length > 0) {
    omitted[omitted.length - 1] = {
      label: `Page ${skipped[skipped.length - 1]!.page} onward`,
      reason: skipped[skipped.length - 1]!.reason,
    };
  }
  const legacyOcr = ocrPages.join("\n").slice(0, OCR_MAX_CHARS).trim();
  return {
    legacyBody: crude || legacyOcr,
    legacySource: crude ? "pdf" : legacyOcr ? "ocr" : null,
    bodyText: read > 0 ? pages.join(PAGE_BREAK) : "",
    origin: read === 0 ? "none" : usedOcr ? "ocr" : "text",
    coverage: { unitsRead: read, unitsTotal: reachedEnd ? pages.length : null, unit: "page" },
    omitted,
    measured: true,
    retryable,
  };
}

async function extractBody(body: Buffer, contentType: string, opts: ExtractSyllabusOptions): Promise<BodyExtraction> {
  const ocr = opts.ocr ?? cliOcrDriver;
  const ct = (contentType || "").toLowerCase();
  const isPdf = ct.includes("pdf") || body.subarray(0, 5).toString("latin1") === "%PDF-";
  if (isPdf) return extractPdfBody(body, opts);
  // NB: match "+xml"/"application/xml" precisely — DOCX's content type contains
  // "openxmlformats", which a naive includes("xml") would misclassify as text.
  const isTextType =
    ct.startsWith("text/") ||
    ct.includes("json") ||
    ct.includes("csv") ||
    ct === "application/xml" ||
    ct.endsWith("+xml");
  if (isTextType || (!ct.includes("officedocument") && !ct.includes("msword") && !ct.startsWith("image/") && looksTextual(body))) {
    const text = body.toString("utf8");
    return {
      legacyBody: text,
      legacySource: "text",
      bodyText: text,
      origin: text.trim() ? "text" : "none",
      coverage: { unitsRead: text.length, unitsTotal: text.length, unit: "char" },
      omitted: text.trim() ? [] : [{ label: "Document body", reason: "no_text_found" }],
      measured: true,
      retryable: false,
    };
  }
  // DOCX (a ZIP starting "PK\x03\x04" that contains word/document.xml):
  // dependency-free text-layer extraction; malformed ZIPs yield "" and fall through.
  if (body.length >= 4 && body.readUInt32LE(0) === ZIP_LFH_SIG) {
    const docx = readDocx(body);
    if (docx.text) {
      return {
        legacyBody: docx.text,
        legacySource: "docx",
        bodyText: docx.text,
        origin: "text",
        coverage: { unitsRead: docx.text.length, unitsTotal: docx.text.length, unit: "char" },
        // Text inside pictures of a DOCX is not read (no OCR of embedded media).
        omitted: docx.images > 0 ? [{ label: `Embedded images (${docx.images})`, reason: "images_not_read" }] : [],
        measured: true,
        retryable: false,
      };
    }
    if (!ct.startsWith("image/")) return UNREADABLE("Document body", "unreadable_file");
  }
  // Images: OCR when tesseract is present (see feature detection above).
  if (ct.startsWith("image/")) {
    const tools = await ocr.available();
    if (!tools.tesseract) return UNREADABLE("Image", "ocr_unavailable");
    const raw = await ocr.image(body);
    if (raw === null) return UNREADABLE("Image", "ocr_failed", true);
    const text = raw.slice(0, OCR_MAX_CHARS).trim();
    if (!text) return UNREADABLE("Image", "no_text_found");
    return {
      legacyBody: text,
      legacySource: "ocr",
      bodyText: text,
      origin: "ocr",
      coverage: { unitsRead: 1, unitsTotal: 1, unit: "page" },
      omitted: raw.length > OCR_MAX_CHARS ? [{ label: "Image", reason: "char_limit" }] : [],
      measured: true,
      retryable: false,
    };
  }
  // Everything else (legacy .doc, unknown binaries): no extractor.
  return UNREADABLE("Document body", "unsupported_format");
}

/**
 * Extract an uploaded syllabus.
 *
 * `bodyText` is the document's own text with its measured `status`,
 * `origin`, `coverage` and `omitted` regions — the only field a curriculum
 * parser, a weekly plan or a lesson may read. `text` / `source` are the
 * legacy keyword-matching corpus (filename hint + body) for the
 * deterministic subject matcher: a "grade5-math-syllabus.docx" still gets a
 * subject chip when the body is opaque, but that filename is never syllabus
 * text.
 *
 * Async because OCR shells out to feature-detected CLIs (see module header);
 * every other path is pure computation. Never throws: a body that cannot be
 * read is `status: "unreadable"` with the reason in `omitted`.
 */
export async function extractSyllabusText(
  body: Buffer,
  contentType: string,
  filename: string,
  opts: ExtractSyllabusOptions = {},
): Promise<ExtractedSyllabusText> {
  const filenameHint = filename.replace(/\.[A-Za-z0-9]+$/, "").replace(/[_\-.+]/g, " ");
  let b: BodyExtraction;
  try {
    b = await extractBody(body, contentType, opts);
  } catch {
    b = UNREADABLE("Document body", "unreadable_file", true);
  }
  const bodyText = cleanBodyText(b.bodyText);
  const readable = isReadableBody(bodyText);
  const omitted = b.omitted.slice(0, MAX_OMITTED);
  if (b.omitted.length > MAX_OMITTED) {
    omitted.push({ label: `${b.omitted.length - MAX_OMITTED} more regions`, reason: "omitted_list_truncated" });
  }
  if (!readable && omitted.length === 0) omitted.push({ label: "Document body", reason: "no_text_found" });
  return {
    text: b.legacySource ? `${filenameHint} ${b.legacyBody}`.trim() : filenameHint,
    source: b.legacySource ?? "filename",
    bodyText: readable ? bodyText : "",
    filenameHint,
    status: !readable ? "unreadable" : !b.measured ? "unknown" : omitted.length > 0 ? "partial" : "full",
    origin: readable ? b.origin : "none",
    coverage: readable ? b.coverage : b.coverage ? { ...b.coverage, unitsRead: 0 } : null,
    omitted,
    extractorVersion: SYLLABUS_EXTRACTOR_VERSION,
    retryable: b.retryable,
  };
}

/**
 * Deterministic keyword alignment. Confidence is a fixed function of the
 * match evidence — 0.5 for one distinct term, +0.15 per extra distinct term,
 * +0.01 per repeat occurrence (max +0.10), capped at 0.95 (never 1.0: a
 * keyword scan is evidence, not certainty). Sorted by confidence desc, then
 * subject asc, so output order is stable.
 */
export function alignSyllabus(text: string): SyllabusAlignmentEntry[] {
  const corpus = text.toLowerCase().slice(0, MAX_CORPUS_CHARS);
  const out: SyllabusAlignmentEntry[] = [];
  for (const { subject, tutorId, tutorName, keywords } of SUBJECT_TUTORS) {
    const matchedTerms: string[] = [];
    let occurrences = 0;
    for (const keyword of keywords) {
      const n = countOccurrences(corpus, keyword);
      if (n > 0) {
        matchedTerms.push(keyword);
        occurrences += n;
      }
    }
    if (matchedTerms.length === 0) continue;
    const distinct = matchedTerms.length;
    const repeatBoost = Math.min(0.1, 0.01 * (occurrences - distinct));
    const confidence = Math.round(Math.min(0.95, 0.5 + 0.15 * (distinct - 1) + repeatBoost) * 100) / 100;
    out.push({ subject, tutorId, tutorName, confidence, matchedTerms });
  }
  out.sort((a, b) => b.confidence - a.confidence || a.subject.localeCompare(b.subject));
  return out;
}
