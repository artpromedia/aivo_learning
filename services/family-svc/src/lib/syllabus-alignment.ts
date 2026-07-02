/**
 * Deterministic syllabus → tutor-subject alignment.
 *
 * Runs synchronously at upload time (POST /api/family/teacher/syllabus): the
 * syllabus text is scanned for subject keywords and matched against the AIVO
 * tutor team. No ML, no network — a keyword heuristic, and the UI only claims
 * exactly that ("AIVO matches your syllabus to tutor subjects").
 *
 * The subject → tutor registry below is a hardcoded mirror of the canonical
 * web registry in apps/web/src/lib/tutors.ts (TUTORS). If a tutor/subject is
 * added there, add it here too — `subject` and `tutorId` (the web `slug`)
 * must match the web values so alignment chips render consistently.
 *
 * Honest limits:
 *  - PDFs: only uncompressed or Flate-compressed text streams are read (via
 *    node:zlib, dependency-free). Scanned/image PDFs yield no text, so those
 *    fall back to filename keywords only.
 *  - DOCX/images/other binaries: filename keywords only.
 *  - Matching is keyword-based; a syllabus that never uses a subject's
 *    vocabulary will honestly end up "stored" (no match), not fabricated.
 */
import { inflateSync, gunzipSync } from "node:zlib";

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
 */
function extractPdfText(body: Buffer): string {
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

export interface ExtractedSyllabusText {
  text: string;
  /** What the corpus really came from — kept honest for logging/tests. */
  source: "pdf" | "text" | "filename";
}

/**
 * Extract matchable text from an uploaded syllabus. The filename (with
 * separators normalised to spaces) is ALWAYS part of the corpus, so a
 * "grade5-math-syllabus.docx" still aligns even when the body is opaque.
 */
export function extractSyllabusText(body: Buffer, contentType: string, filename: string): ExtractedSyllabusText {
  const filenameText = filename.replace(/\.[A-Za-z0-9]+$/, "").replace(/[_\-.+]/g, " ");
  const ct = (contentType || "").toLowerCase();
  const isPdf = ct.includes("pdf") || body.subarray(0, 5).toString("latin1") === "%PDF-";
  if (isPdf) {
    const pdfText = extractPdfText(body);
    return { text: `${filenameText} ${pdfText}`.trim(), source: pdfText ? "pdf" : "filename" };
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
  // DOCX / images / other binaries: no dependency-free text layer — be honest
  // and match on the filename only.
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
