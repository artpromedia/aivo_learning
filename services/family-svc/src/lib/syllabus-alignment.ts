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
 *    filename is ALWAYS part of the corpus regardless of body extraction.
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
  try {
    if (body.length < 4 || body.readUInt32LE(0) !== ZIP_LFH_SIG) return "";
    const xmlBuf = findZipEntry(body, "word/document.xml");
    if (!xmlBuf) return "";
    const xml = xmlBuf.toString("utf8");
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
    return parts.join("").trim();
  } catch {
    return ""; // malformed ZIP/XML: honest filename-only fallback, never a throw
  }
}

// ---------------------------------------------------------------------------
// OCR: feature-detected external CLIs (tesseract, pdftoppm) — no npm deps.
// ---------------------------------------------------------------------------

/** Hard per-invocation timeout for external OCR tools. */
const OCR_TIMEOUT_MS = 20_000;
/** Cap total OCR output so a pathological scan can't bloat the corpus. */
const OCR_MAX_CHARS = 200_000;
/** Only the first pages of a scanned PDF are rasterised/OCR'd. */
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

/** OCR a single image upload with tesseract. Any tool failure → "" (honest fallback). */
async function ocrImage(body: Buffer): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aivo-syllabus-ocr-"));
  try {
    const file = path.join(dir, "input.img"); // leptonica sniffs the format from content
    await writeFile(file, body);
    const text = await runCli("tesseract", [file, "stdout", "-l", "eng", "--psm", "3"]);
    return text.slice(0, OCR_MAX_CHARS).trim();
  } catch {
    return "";
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * OCR a scanned PDF: rasterise the first OCR_MAX_PDF_PAGES pages with
 * pdftoppm, then tesseract each page. Any tool failure → "" (honest fallback).
 */
async function ocrPdf(body: Buffer): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aivo-syllabus-ocr-"));
  try {
    const pdfFile = path.join(dir, "input.pdf");
    await writeFile(pdfFile, body);
    await runCli("pdftoppm", ["-png", "-r", "150", "-f", "1", "-l", String(OCR_MAX_PDF_PAGES), pdfFile, path.join(dir, "page")]);
    const pages = (await readdir(dir)).filter((f) => f.startsWith("page") && f.endsWith(".png")).sort().slice(0, OCR_MAX_PDF_PAGES);
    const chunks: string[] = [];
    let total = 0;
    for (const page of pages) {
      if (total >= OCR_MAX_CHARS) break;
      try {
        const text = await runCli("tesseract", [path.join(dir, page), "stdout", "-l", "eng", "--psm", "3"]);
        chunks.push(text);
        total += text.length;
      } catch {
        /* skip unreadable page */
      }
    }
    return chunks.join("\n").slice(0, OCR_MAX_CHARS).trim();
  } catch {
    return "";
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface ExtractedSyllabusText {
  text: string;
  /** What the corpus really came from — kept honest for logging/tests. */
  source: "pdf" | "text" | "docx" | "ocr" | "filename";
}

/**
 * Extract matchable text from an uploaded syllabus. The filename (with
 * separators normalised to spaces) is ALWAYS part of the corpus, so a
 * "grade5-math-syllabus.docx" still aligns even when the body is opaque.
 *
 * Async because OCR shells out to feature-detected CLIs (see module header);
 * every other path is pure computation. Never throws: extraction failures
 * degrade to the honest filename-only corpus.
 */
export async function extractSyllabusText(body: Buffer, contentType: string, filename: string): Promise<ExtractedSyllabusText> {
  const filenameText = filename.replace(/\.[A-Za-z0-9]+$/, "").replace(/[_\-.+]/g, " ");
  const ct = (contentType || "").toLowerCase();
  const isPdf = ct.includes("pdf") || body.subarray(0, 5).toString("latin1") === "%PDF-";
  if (isPdf) {
    const pdfText = extractPdfText(body);
    if (pdfText) return { text: `${filenameText} ${pdfText}`.trim(), source: "pdf" };
    // Empty text layer → likely a scanned PDF: OCR the first pages when both
    // tools are present, else keep the honest filename-only fallback.
    const tools = await detectOcrTools();
    if (tools.tesseract && tools.pdftoppm) {
      const ocrText = await ocrPdf(body);
      if (ocrText) return { text: `${filenameText} ${ocrText}`.trim(), source: "ocr" };
    }
    return { text: filenameText, source: "filename" };
  }
  // NB: match "+xml"/"application/xml" precisely — DOCX's content type contains
  // "openxmlformats", which a naive includes("xml") would misclassify as text.
  const isTextType =
    ct.startsWith("text/") ||
    ct.includes("json") ||
    ct.includes("csv") ||
    ct === "application/xml" ||
    ct.endsWith("+xml");
  if (isTextType || (!ct.includes("officedocument") && !ct.includes("msword") && !ct.startsWith("image/") && looksTextual(body))) {
    return { text: `${filenameText} ${body.toString("utf8")}`.trim(), source: "text" };
  }
  // DOCX (a ZIP starting "PK\x03\x04" that contains word/document.xml):
  // dependency-free text-layer extraction; malformed ZIPs yield "" and fall through.
  if (body.length >= 4 && body.readUInt32LE(0) === ZIP_LFH_SIG) {
    const docxText = extractDocxText(body);
    if (docxText) return { text: `${filenameText} ${docxText}`.trim(), source: "docx" };
  }
  // Images: OCR when tesseract is present (see feature detection above).
  if (ct.startsWith("image/")) {
    const tools = await detectOcrTools();
    if (tools.tesseract) {
      const ocrText = await ocrImage(body);
      if (ocrText) return { text: `${filenameText} ${ocrText}`.trim(), source: "ocr" };
    }
  }
  // Everything else (or failed extraction above): honest filename-only match.
  return { text: filenameText, source: "filename" };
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
