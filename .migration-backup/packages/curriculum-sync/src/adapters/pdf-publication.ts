/**
 * pdf_publication adapters — Nigeria (NERDC) and the UAE (MoE).
 *
 * Both authorities distribute curriculum as official PDF publications with
 * no retrieval API. The connectors therefore run ONLY off human-pinned
 * publication descriptors (`descriptor.pinnedPublications`): a source with
 * nothing pinned is BLOCKED with the exact external requirement — never a
 * silent no-op, never a crawl. Until a rights agreement exists both launch
 * descriptors additionally carry `rights-not-established` + paused, so the
 * license gates block the pipeline before discovery regardless.
 *
 * Extraction rules are source-specific and pinned in code (parser-
 * versioned):
 *   * NERDC publications follow the THEME / TOPIC / PERFORMANCE OBJECTIVES
 *     layout; numbered objective lines under a PERFORMANCE OBJECTIVES
 *     heading are the statements.
 *   * UAE MoE learning-outcome documents list coded outcomes
 *     ("MATH.3.2.1 <outcome text>") under Learning Outcomes headings.
 *
 * The native grade band comes from the pinned publication's partKey suffix
 * (…-primary-3, …-jss-1, …-grade-7, …-cycle-2) — a documented rule the
 * pinning human follows, validated here, never guessed from content.
 */
import {
  ConnectorBlockedError,
  type ConnectorContext,
  type CurriculumSourceConnector,
  type DiscoveredArtifact,
  type ImmutableRawArtifact,
  type ParsedAuthorityDocument,
  type ParsedStatement,
  type RawArtifactPart,
} from "../types.js";
import { normalizeParsedDocument } from "../normalize/normalizer.js";

export const NERDC_PARSER_VERSION = "nerdc-pdf-parser/1";
export const AE_MOE_PARSER_VERSION = "uae-moe-pdf-parser/1";

/** partKey suffix → native band label, e.g. "-primary-3" → "Primary 3". */
export function bandFromPartKey(
  partKey: string,
  scheme: "NG-BASIC" | "AE-CYCLE",
): string | null {
  if (scheme === "NG-BASIC") {
    let m = /-primary-(\d{1,2})$/.exec(partKey);
    if (m) return `Primary ${Number(m[1])}`;
    m = /-jss-(\d)$/.exec(partKey);
    if (m) return `JSS ${Number(m[1])}`;
    m = /-sss-(\d)$/.exec(partKey);
    if (m) return `SSS ${Number(m[1])}`;
    m = /-basic-(\d)$/.exec(partKey);
    if (m) return `Basic ${Number(m[1])}`;
    return null;
  }
  let m = /-grade-(\d{1,2})$/.exec(partKey);
  if (m) return `Grade ${Number(m[1])}`;
  m = /-cycle-(\d)$/.exec(partKey);
  if (m) return `Cycle ${Number(m[1])}`;
  m = /-kg-(\d)$/.exec(partKey);
  if (m) return `KG${Number(m[1])}`;
  return null;
}

/** Subject slug from the pinned partKey prefix ("mathematics-primary-3"). */
export function subjectFromPartKey(partKey: string): string | null {
  const m = /^([a-z][a-z-]*?)-(?:primary|jss|sss|basic|grade|cycle|kg)-\d{1,2}$/.exec(partKey);
  if (!m) return null;
  const raw = m[1]!.replace(/-/g, " ");
  const map: Record<string, string> = {
    mathematics: "math",
    math: "math",
    "english studies": "ela",
    english: "ela",
    "basic science": "science",
    science: "science",
  };
  return map[raw] ?? null;
}

/* --------------------- Source-specific text extraction ------------------- */

export interface ExtractedPdfStatement {
  unitCode: string;
  unitTitle: string;
  ordinal: number;
  text: string;
  code?: string;
}

/**
 * NERDC layout: THEME headings open a unit, TOPIC refines it, numbered
 * lines under a PERFORMANCE OBJECTIVES heading are the statements.
 */
export function extractNerdcStatements(text: string): ExtractedPdfStatement[] {
  const out: ExtractedPdfStatement[] = [];
  let theme = "";
  let topic = "";
  let collecting = false;
  let ordinal = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;
    let m = /^THEME(?:\s+\d+)?\s*[:.-]\s*(.+)$/i.exec(line);
    if (m) {
      theme = m[1]!.trim();
      topic = "";
      collecting = false;
      ordinal = 0;
      continue;
    }
    m = /^TOPIC\s*[:.-]\s*(.+)$/i.exec(line);
    if (m) {
      topic = m[1]!.trim();
      collecting = false;
      ordinal = 0;
      continue;
    }
    if (/^PERFORMANCE\s+OBJECTIVES?\b/i.test(line)) {
      collecting = theme !== "";
      continue;
    }
    if (/^(CONTENT|ACTIVITIES|TEACHING|EVALUATION|MATERIALS)\b/i.test(line)) {
      collecting = false;
      continue;
    }
    if (!collecting) continue;
    m = /^(?:\d{1,2}[.)]|[ivx]{1,4}[.)]|[a-z][.)])\s+(.+)$/i.exec(line);
    if (m) {
      ordinal += 1;
      const unitTitle = topic ? `${theme} — ${topic}` : theme;
      out.push({
        unitCode: unitTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        unitTitle,
        ordinal,
        text: m[1]!.trim(),
      });
    }
  }
  return out;
}

/**
 * UAE MoE layout: coded learning outcomes ("MATH.3.2.1 <text>") under a
 * Learning Outcomes heading; the code prefix groups outcomes into units.
 */
export function extractAeMoeStatements(text: string): ExtractedPdfStatement[] {
  const out: ExtractedPdfStatement[] = [];
  let collecting = false;
  const ordinals = new Map<string, number>();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (/^learning outcomes\b/i.test(line) || /نواتج التعلم/.test(line)) {
      collecting = true;
      continue;
    }
    if (/^(assessment|pedagog|resources|glossary)\b/i.test(line)) {
      collecting = false;
      continue;
    }
    if (!collecting) continue;
    const m = /^([A-Z]{2,8}(?:\.\d{1,3}){2,4})\s+(.+)$/.exec(line);
    if (m) {
      const code = m[1]!;
      const unitCode = code.split(".").slice(0, 2).join(".");
      const n = (ordinals.get(unitCode) ?? 0) + 1;
      ordinals.set(unitCode, n);
      out.push({
        unitCode: unitCode.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        unitTitle: `Outcome strand ${unitCode}`,
        ordinal: n,
        text: m[2]!.trim(),
        code,
      });
    }
  }
  return out;
}

/* ------------------------------ PDF text --------------------------------- */

/** Extract the text layer of a PDF part. Malformed PDFs throw a typed error. */
export async function extractPdfText(part: RawArtifactPart): Promise<string> {
  const pdfParseMod = (await import("pdf-parse/lib/pdf-parse.js")) as {
    default: (buf: Uint8Array) => Promise<{ text: string }>;
  };
  const buf = Buffer.from(part.body, "base64");
  try {
    // A plain Uint8Array copy, NOT the Buffer itself: Node Buffers are
    // views into a pooled slab with a nonzero byteOffset, which pdf.js
    // misreads as garbage xref offsets ("bad XRef entry").
    const parsed = await pdfParseMod.default(new Uint8Array(buf));
    return parsed.text ?? "";
  } catch {
    throw new Error(`pdf-parse: part '${part.partKey}' is not a readable PDF`);
  }
}

/* ------------------------------ Connectors ------------------------------- */

type PdfSourceConfig = {
  sourceId: string;
  scheme: "NG-BASIC" | "AE-CYCLE";
  parserVersion: string;
  extract: (text: string) => ExtractedPdfStatement[];
  requirement: string;
};

class PdfPublicationConnector implements CurriculumSourceConnector {
  readonly kind = "pdf_publication" as const;
  readonly sourceId: string;
  private readonly cfg: PdfSourceConfig;

  constructor(cfg: PdfSourceConfig) {
    this.cfg = cfg;
    this.sourceId = cfg.sourceId;
  }

  async discover(context: ConnectorContext): Promise<DiscoveredArtifact[]> {
    const pinned = context.descriptor.pinnedPublications ?? [];
    if (pinned.length === 0) {
      throw new ConnectorBlockedError("no_pinned_publications", this.cfg.requirement);
    }
    for (const p of pinned) {
      if (bandFromPartKey(p.partKey, this.cfg.scheme) === null) {
        throw new ConnectorBlockedError(
          "descriptor_incomplete",
          `pinned publication '${p.partKey}' does not carry a recognizable ${this.cfg.scheme} band suffix (…-primary-3 / …-jss-1 / …-grade-7)`,
        );
      }
      if (subjectFromPartKey(p.partKey) === null) {
        throw new ConnectorBlockedError(
          "descriptor_incomplete",
          `pinned publication '${p.partKey}' does not carry a recognizable subject prefix`,
        );
      }
    }
    return pinned.map((p) => ({
      partKey: p.partKey,
      url: p.url,
      upstreamVersion: p.upstreamVersion,
    }));
  }

  async fetch(artifact: DiscoveredArtifact, context: ConnectorContext): Promise<RawArtifactPart> {
    // No conditional headers here: the ENGINE owns 304 semantics (it sends
    // them only when a fast-path unchanged receipt would be correct — e.g.
    // never when the parser version changed and the content must be
    // reprocessed). An adapter-level conditional would wrongly 304 those
    // reprocess runs.
    const res = await context.safeFetch({ url: artifact.url });
    if (res.kind === "not_modified") {
      throw new Error("unexpected 304: no conditional headers were sent");
    }
    return {
      partKey: artifact.partKey,
      url: artifact.url,
      sha256: res.sha256,
      byteSize: res.byteSize,
      mediaType: res.mediaType,
      encoding: "base64",
      body: res.body.toString("base64"),
      etag: res.etag,
      lastModified: res.lastModified,
      upstreamVersion: artifact.upstreamVersion,
    };
  }

  async parse(rawArtifact: ImmutableRawArtifact, context: ConnectorContext): Promise<ParsedAuthorityDocument> {
    const statements: ParsedStatement[] = [];
    for (const part of rawArtifact.parts) {
      const band = bandFromPartKey(part.partKey, this.cfg.scheme);
      const subject = subjectFromPartKey(part.partKey);
      if (band === null || subject === null) {
        throw new Error(`pdf-parse: part '${part.partKey}' lost its band/subject identity`);
      }
      const text =
        part.mediaType === "application/pdf"
          ? await extractPdfText(part)
          : Buffer.from(part.body, part.encoding === "base64" ? "base64" : "utf8").toString("utf8");
      const extracted = this.cfg.extract(text);
      if (extracted.length === 0) {
        throw new Error(
          `pdf-parse: part '${part.partKey}' yielded zero statements under the pinned ${this.cfg.parserVersion} rules`,
        );
      }
      for (const st of extracted) {
        statements.push({
          upstreamId: st.code ?? `${part.partKey}#${st.unitCode}#${st.ordinal}`,
          officialCode: st.code,
          officialText: st.text,
          nativeGradeBands: [band],
          nativeSubject: subject,
          prerequisiteUpstreamIds: [],
          sourceAnchor: { partKey: part.partKey, anchor: `${st.unitCode}/${st.ordinal}` },
          grouping: { code: st.unitCode, title: st.unitTitle },
        });
      }
    }
    return {
      schemaVersion: 1,
      sourceId: this.sourceId,
      parserVersion: this.cfg.parserVersion,
      frameworkCode: context.descriptor.frameworkCode,
      jurisdiction: context.descriptor.jurisdiction,
      locale: context.descriptor.locale,
      upstreamVersion: rawArtifact.upstreamVersion,
      retrievedAt: rawArtifact.retrievedAt,
      statements,
    };
  }

  async normalize(parsedDocument: ParsedAuthorityDocument, context: ConnectorContext) {
    return normalizeParsedDocument(parsedDocument, context.descriptor);
  }
}

export class NgNerdcConnector extends PdfPublicationConnector {
  constructor() {
    super({
      sourceId: "ng-nerdc",
      scheme: "NG-BASIC",
      parserVersion: NERDC_PARSER_VERSION,
      extract: extractNerdcStatements,
      requirement:
        "External requirement: a written NERDC rights agreement recorded on the source's licensing, and officially obtained NERDC curriculum publications pinned by a platform operator (pinnedPublications).",
    });
  }
}

export class AeMoeConnector extends PdfPublicationConnector {
  constructor() {
    super({
      sourceId: "ae-moe",
      scheme: "AE-CYCLE",
      parserVersion: AE_MOE_PARSER_VERSION,
      extract: extractAeMoeStatements,
      requirement:
        "External requirement: a written UAE MoE rights agreement recorded on the source's licensing, and officially obtained MoE curriculum publications pinned by a platform operator (pinnedPublications).",
    });
  }
}
