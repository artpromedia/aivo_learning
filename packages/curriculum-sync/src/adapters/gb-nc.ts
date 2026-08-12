/**
 * England — the national curriculum programmes of study (html_publication)
 * via the documented GOV.UK Content API
 * (https://content-api.publishing.service.gov.uk/). Crown copyright,
 * Open Government Licence v3.0.
 *
 * Discovery is PINNED, not crawled: the connector fetches the official
 * "National curriculum" document-collection content item ONLY to verify
 * each pinned programme of study is still listed there (a structural
 * guard), then retrieves exactly the pinned html_publication content
 * items. Statement extraction follows the publications' own stable
 * structure (recorded fixtures, 2026-08-11):
 *
 *   h2  "Year 1 programme of study" / "Years 3 and 4 programme of study" /
 *       "Key stage 1 programme of study - years 1 and 2" /
 *       "Lower|Upper key stage 2 programme of study" / "Key stage 3|4"
 *         → the band context (native labels "Year N" / "KS3" / "KS4");
 *   h3  topic headings with stable `id` anchors ("Number - number and
 *       place value") → units;
 *   ul  lists whose lead-in paragraph ends "…taught to:" → the statutory
 *       statements, carried VERBATIM;
 *   div.call-to-action ("Notes and guidance (non-statutory)") → excluded.
 *
 * England's programmes carry no per-statement official codes, so upstream
 * ids are positional anchors (partKey#band#h3-id#ordinal) — an in-place
 * edit therefore diffs as a changed statement at a stable anchor.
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

export const GB_PARSER_VERSION = "govuk-nc-parser/1";

const API_BASE = "https://www.gov.uk/api/content";

/**
 * Pinned programmes of study. `publicationPath` must appear in the official
 * collection's `links.documents`; `contentPath` is that publication's
 * html_publication child item.
 */
export const GB_PINNED_PROGRAMMES: ReadonlyArray<{
  partKey: string;
  subject: "math" | "ela" | "science";
  publicationPath: string;
  contentPath: string;
}> = [
  {
    partKey: "mathematics-programmes-of-study",
    subject: "math",
    publicationPath:
      "/government/publications/national-curriculum-in-england-mathematics-programmes-of-study",
    contentPath:
      "/government/publications/national-curriculum-in-england-mathematics-programmes-of-study/national-curriculum-in-england-mathematics-programmes-of-study",
  },
  {
    partKey: "english-programmes-of-study",
    subject: "ela",
    publicationPath:
      "/government/publications/national-curriculum-in-england-english-programmes-of-study",
    contentPath:
      "/government/publications/national-curriculum-in-england-english-programmes-of-study/national-curriculum-in-england-english-programmes-of-study",
  },
  {
    partKey: "science-programmes-of-study",
    subject: "science",
    publicationPath:
      "/government/publications/national-curriculum-in-england-science-programmes-of-study",
    contentPath:
      "/government/publications/national-curriculum-in-england-science-programmes-of-study/national-curriculum-in-england-science-programmes-of-study",
  },
];

/* ------------------------- HTML mini-extraction ------------------------- */

const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
  "&ndash;": "–",
  "&mdash;": "—",
  "&rsquo;": "’",
  "&lsquo;": "‘",
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&[a-z]+;|&#39;/gi, (m) => ENTITIES[m] ?? m);
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Remove non-statutory call-to-action blocks (depth-aware, no nesting seen). */
export function removeNonStatutoryBlocks(html: string): string {
  let out = "";
  let i = 0;
  for (;;) {
    const start = html.indexOf('<div class="call-to-action">', i);
    if (start === -1) {
      out += html.slice(i);
      return out;
    }
    out += html.slice(i, start);
    // Walk to the matching close div, tolerating nested divs.
    let depth = 0;
    let j = start;
    const tag = /<\/?div\b[^>]*>/g;
    tag.lastIndex = start;
    let m: RegExpExecArray | null;
    let end = html.length;
    while ((m = tag.exec(html)) !== null) {
      depth += m[0].startsWith("</") ? -1 : 1;
      if (depth === 0) {
        end = m.index + m[0].length;
        break;
      }
    }
    j = end;
    i = j;
  }
}

/** Band labels for a section heading; null = the heading is not a band section. */
export function bandsForHeading(headingText: string): string[] | null {
  const t = headingText.replace(/\s+/g, " ").trim();
  let m = /^Years? (\d+)(?: and (\d+))? programme of study$/i.exec(t);
  if (m) {
    return m[2] ? [`Year ${m[1]}`, `Year ${m[2]}`] : [`Year ${m[1]}`];
  }
  m = /programme of study\s*[–—-]+\s*years? (\d+)(?: and (\d+))?$/i.exec(t);
  if (m) {
    return m[2] ? [`Year ${m[1]}`, `Year ${m[2]}`] : [`Year ${m[1]}`];
  }
  if (/^Lower key stage 2 programme of study$/i.test(t)) return ["Year 3", "Year 4"];
  if (/^Upper key stage 2 programme of study$/i.test(t)) return ["Year 5", "Year 6"];
  if (/^Key stage 3$/i.test(t)) return ["KS3"];
  if (/^Key stage 4$/i.test(t)) return ["KS4"];
  m = /years (\d+) to (\d+)/i.exec(t);
  if (m) {
    const from = Number(m[1]);
    const to = Number(m[2]);
    if (to > from && to - from <= 12) {
      return Array.from({ length: to - from + 1 }, (_, k) => `Year ${from + k}`);
    }
  }
  return null;
}

interface ExtractedStatement {
  bands: string[];
  unitId: string;
  unitTitle: string;
  ordinal: number;
  text: string;
}

/**
 * Depth-aware extraction of one <ul>…</ul> starting at `openIndex`.
 * Returns the TOP-LEVEL <li> texts (a nested sub-list stays inside its
 * parent bullet's text — GOV.UK sub-bullets elaborate the parent
 * statement) and the index just past the matching close tag.
 */
function extractTopLevelListItems(
  body: string,
  openIndex: number,
): { items: string[]; end: number } {
  const tag = /<\/?(ul|li)\b[^>]*>/g;
  tag.lastIndex = openIndex;
  let ulDepth = 0;
  let liStart = -1;
  let liDepth = 0;
  const items: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = tag.exec(body)) !== null) {
    const closing = m[0].startsWith("</");
    const name = m[1]!.toLowerCase();
    if (name === "ul") {
      ulDepth += closing ? -1 : 1;
      if (ulDepth === 0) {
        // End of the outer list; flush a dangling top-level li.
        if (liStart !== -1) {
          const text = stripTags(body.slice(liStart, m.index));
          if (text) items.push(text);
        }
        return { items, end: m.index + m[0].length };
      }
      continue;
    }
    // li tags — only track TOP-LEVEL items (ulDepth === 1).
    if (ulDepth !== 1) continue;
    if (!closing) {
      if (liDepth === 0) {
        if (liStart !== -1) {
          const text = stripTags(body.slice(liStart, m.index));
          if (text) items.push(text);
        }
        liStart = m.index + m[0].length;
      }
      liDepth += 1;
    } else {
      liDepth = Math.max(0, liDepth - 1);
      if (liDepth === 0 && liStart !== -1) {
        const text = stripTags(body.slice(liStart, m.index));
        if (text) items.push(text);
        liStart = -1;
      }
    }
  }
  return { items, end: body.length };
}

/**
 * Extract statutory statements from one publication body. Deterministic
 * token walk over headings, paragraphs and lists in document order.
 *
 * Arming rule (pinned anchor, verified against the recorded fixtures): a
 * paragraph ENDING WITH ":" arms list collection — the statutory lead-ins
 * take many forms ("Pupils should be taught to:", "Pupils/Students should
 * be taught about:", "…including through:", "…programme of study
 * content:"), and the earlier taught-to:-only rule silently dropped most
 * KS3 and all KS4 science plus the KS3/KS4 English "through:" sections.
 * Collection is still double-gated on a band section + a unit heading, so
 * aims/purpose/appendix prose (outside band sections) never collects, and
 * non-statutory notes are removed before the walk. An h4 sub-heading does
 * NOT disarm (statutory sections subdivide with h4 between lists); a
 * non-lead-in paragraph does.
 */
export function extractStatements(htmlBody: string): ExtractedStatement[] {
  const body = removeNonStatutoryBlocks(htmlBody);
  const out: ExtractedStatement[] = [];

  const token = /<h2[^>]*>([\s\S]*?)<\/h2>|<h3([^>]*)>([\s\S]*?)<\/h3>|<h4[^>]*>[\s\S]*?<\/h4>|<p[^>]*>([\s\S]*?)<\/p>|<ul[^>]*>/g;
  let bands: string[] | null = null;
  let unitId = "";
  let unitTitle = "";
  let armed = false;
  let m: RegExpExecArray | null;
  const ordinals = new Map<string, number>();

  while ((m = token.exec(body)) !== null) {
    if (m[1] !== undefined) {
      // h2 — band section boundary.
      bands = bandsForHeading(stripTags(m[1]));
      unitId = "";
      unitTitle = "";
      armed = false;
      continue;
    }
    if (m[3] !== undefined) {
      // h3 — unit boundary. Anchor id comes from the heading's own id attr.
      const attrs = m[2] ?? "";
      const idMatch = /id="([^"]+)"/.exec(attrs);
      unitTitle = stripTags(m[3]);
      unitId = idMatch?.[1] ?? unitTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      armed = false;
      continue;
    }
    if (m[4] !== undefined) {
      // p — a colon-terminated paragraph arms; anything else disarms.
      armed = /:\s*$/.test(stripTags(m[4]));
      continue;
    }
    if (m[0].startsWith("<h4")) {
      continue; // h4 subdivides a statutory section — arming persists
    }
    // ul-open — extract depth-aware, then continue the walk past it.
    const { items, end } = extractTopLevelListItems(body, m.index);
    token.lastIndex = end;
    if (!armed || bands === null || unitId === "") continue;
    for (const text of items) {
      const scope = `${bands.join("+")}#${unitId}`;
      const next = (ordinals.get(scope) ?? 0) + 1;
      ordinals.set(scope, next);
      out.push({ bands: [...bands], unitId, unitTitle, ordinal: next, text });
    }
  }
  return out;
}

/* ------------------------------ Connector -------------------------------- */

interface GovukContentItem {
  schema_name?: string;
  public_updated_at?: string;
  details?: { body?: string };
  links?: { documents?: Array<{ base_path?: string }> };
}

export class GbNationalCurriculumConnector implements CurriculumSourceConnector {
  readonly kind = "html_publication" as const;
  readonly sourceId = "gb-national-curriculum";

  async discover(context: ConnectorContext): Promise<DiscoveredArtifact[]> {
    // Structural guard: the pinned programmes must still be members of the
    // official collection. A vanished membership is a source change a human
    // must look at — refuse rather than fetch a possibly-superseded page.
    const res = await context.safeFetch({ url: context.descriptor.sourceUrl });
    if (res.kind === "not_modified") {
      return GB_PINNED_PROGRAMMES.map((p) => ({
        partKey: p.partKey,
        url: `${API_BASE}${p.contentPath}`,
      }));
    }
    const collection = JSON.parse(res.body.toString("utf8")) as GovukContentItem;
    const listed = new Set(
      (collection.links?.documents ?? [])
        .map((d) => d.base_path)
        .filter((p): p is string => typeof p === "string"),
    );
    for (const p of GB_PINNED_PROGRAMMES) {
      if (!listed.has(p.publicationPath)) {
        throw new ConnectorBlockedError(
          "descriptor_incomplete",
          `pinned publication ${p.publicationPath} is no longer listed in the official national-curriculum collection — human re-verification required`,
        );
      }
    }
    return GB_PINNED_PROGRAMMES.map((p) => ({
      partKey: p.partKey,
      url: `${API_BASE}${p.contentPath}`,
    }));
  }

  async fetch(artifact: DiscoveredArtifact, context: ConnectorContext): Promise<RawArtifactPart> {
    // No conditional headers: the engine owns 304 semantics (its fast path
    // sends them only when an unchanged receipt would be correct).
    const res = await context.safeFetch({ url: artifact.url });
    if (res.kind === "not_modified") {
      throw new Error("unexpected 304: no conditional headers were sent");
    }
    const body = res.body.toString("utf8");
    let upstreamVersion: string | undefined;
    try {
      const item = JSON.parse(body) as GovukContentItem;
      upstreamVersion = item.public_updated_at;
    } catch {
      upstreamVersion = undefined;
    }
    return {
      partKey: artifact.partKey,
      url: artifact.url,
      sha256: res.sha256,
      byteSize: res.byteSize,
      mediaType: res.mediaType,
      encoding: "utf8",
      body,
      etag: res.etag,
      lastModified: res.lastModified,
      upstreamVersion,
    };
  }

  async parse(rawArtifact: ImmutableRawArtifact, context: ConnectorContext): Promise<ParsedAuthorityDocument> {
    const statements: ParsedStatement[] = [];
    for (const part of rawArtifact.parts) {
      const pinned = GB_PINNED_PROGRAMMES.find((p) => p.partKey === part.partKey);
      if (!pinned) throw new Error(`govuk-parse: unknown part '${part.partKey}'`);
      const item = JSON.parse(part.body) as GovukContentItem;
      if (item.schema_name !== "html_publication") {
        throw new Error(
          `govuk-parse: part '${part.partKey}' is schema '${String(item.schema_name)}', expected html_publication`,
        );
      }
      const html = item.details?.body;
      if (!html) throw new Error(`govuk-parse: part '${part.partKey}' has no body`);
      const extracted = extractStatements(html);
      if (extracted.length === 0) {
        throw new Error(`govuk-parse: part '${part.partKey}' yielded zero statutory statements`);
      }
      for (const st of extracted) {
        const bandKey = st.bands.join("+").toLowerCase().replace(/[^a-z0-9+]+/g, "-");
        statements.push({
          upstreamId: `${part.partKey}#${bandKey}#${st.unitId}#${st.ordinal}`,
          officialText: st.text,
          nativeGradeBands: st.bands,
          nativeSubject: pinned.subject,
          prerequisiteUpstreamIds: [],
          sourceAnchor: { partKey: part.partKey, anchor: `${bandKey}/${st.unitId}/${st.ordinal}` },
          grouping: { code: st.unitId, title: st.unitTitle },
        });
      }
    }
    return {
      schemaVersion: 1,
      sourceId: this.sourceId,
      parserVersion: GB_PARSER_VERSION,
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
