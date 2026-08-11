/**
 * United States — Common Core State Standards via the Common Standards
 * Project API (json_api).
 *
 * This is the SAME source the repository's vendored CCSS artifacts were
 * fetched from (packages/content-pack/data/sources/ccss/*.json, CC BY 3.0
 * US, ADR 0041), turned from a one-off manual vendoring into a scheduled,
 * change-detecting connector. The 18 standard-set ids below are PINNED from
 * those vendored artifacts' own `data.id` fields — they are the documented
 * K-8 Math + ELA sets, not discovered links. The API serves no
 * ETag/Last-Modified (verified 2026-08-11), so change detection is
 * content-hash based on the bundled artifact.
 *
 * Statement selection mirrors scripts/import_ccss.py exactly (skip
 * practice standards, CCRA anchors, RH/RST/WHST strands); official text is
 * carried VERBATIM. Prerequisites here are ONLY what the authority itself
 * declares (a sub-standard's parent via `ancestorIds`) — the richer
 * intra-domain ordering remains the deterministic importer's concern.
 */
import { ConnectorBlockedError, type ConnectorContext, type CurriculumSourceConnector, type DiscoveredArtifact, type ImmutableRawArtifact, type ParsedAuthorityDocument, type ParsedStatement, type RawArtifactPart } from "../types.js";
import { normalizeParsedDocument } from "../normalize/normalizer.js";

export const CCSS_PARSER_VERSION = "ccss-csp-parser/1";

/**
 * Pinned standard sets — jurisdiction 67810E9EF6944F9383DCC602A3484C23
 * ("Common Core State Standards"), documents D10003FB (Math) / D10003FC
 * (ELA), grades K-8. Provenance: packages/content-pack/data/sources/ccss.
 */
const CCSS_JURISDICTION_ID = "67810E9EF6944F9383DCC602A3484C23";
const GRADE_TOKENS = ["k", "01", "02", "03", "04", "05", "06", "07", "08"] as const;
export const CCSS_PINNED_SETS: ReadonlyArray<{ partKey: string; setId: string; subject: "math" | "ela"; gradeBand: string }> = [
  ...GRADE_TOKENS.map((g) => ({
    partKey: `math-grade-${g}`,
    setId: `${CCSS_JURISDICTION_ID}_D10003FB_grade-${g}`,
    subject: "math" as const,
    gradeBand: g === "k" ? "Kindergarten" : `Grade ${Number(g)}`,
  })),
  ...GRADE_TOKENS.map((g) => ({
    partKey: `ela-grade-${g}`,
    setId: `${CCSS_JURISDICTION_ID}_D10003FC_grade-${g}`,
    subject: "ela" as const,
    gradeBand: g === "k" ? "Kindergarten" : `Grade ${Number(g)}`,
  })),
];

const MATH_PREFIX = "ccss.math.content.";
const ELA_PREFIX = "ccss.ela-literacy.";
/** ELA strands excluded exactly as in import_ccss.py. */
const ELA_SKIPPED = ["ccra.", "rh.", "rst.", "whst."];

interface CspStandard {
  id?: string;
  asnIdentifier?: string;
  statementNotation?: string;
  description?: string;
  position?: number;
  ancestorIds?: string[];
}

interface CspStandardSet {
  data: {
    id: string;
    title?: string;
    subject?: string;
    educationLevels?: string[];
    license?: { title?: string; URL?: string; rightsHolder?: string };
    standards: Record<string, CspStandard>;
  };
}

function inScope(notation: string, subject: "math" | "ela"): boolean {
  const low = notation.trim().toLowerCase();
  if (subject === "math") return low.startsWith(MATH_PREFIX);
  if (!low.startsWith(ELA_PREFIX)) return false;
  const tail = low.slice(ELA_PREFIX.length);
  return !ELA_SKIPPED.some((s) => tail.startsWith(s));
}

export class CcssConnector implements CurriculumSourceConnector {
  readonly kind = "json_api" as const;
  readonly sourceId = "us-ccss-csp";

  async discover(context: ConnectorContext): Promise<DiscoveredArtifact[]> {
    const base = new URL(context.descriptor.sourceUrl);
    if (CCSS_PINNED_SETS.length === 0) {
      throw new ConnectorBlockedError("descriptor_incomplete", "no pinned standard sets");
    }
    return CCSS_PINNED_SETS.map((s) => ({
      partKey: s.partKey,
      url: new URL(`${base.pathname.replace(/\/$/, "")}/${s.setId}`, base).toString(),
    }));
  }

  async fetch(artifact: DiscoveredArtifact, context: ConnectorContext): Promise<RawArtifactPart> {
    const res = await context.safeFetch({ url: artifact.url });
    if (res.kind === "not_modified") {
      // The API sends no validators, so a 304 here would be a protocol
      // surprise — treat it as an error rather than inventing content.
      throw new ConnectorBlockedError("descriptor_incomplete", "unexpected 304 from a source without validators");
    }
    return {
      partKey: artifact.partKey,
      url: artifact.url,
      sha256: res.sha256,
      byteSize: res.byteSize,
      mediaType: res.mediaType,
      encoding: "utf8",
      body: res.body.toString("utf8"),
      etag: res.etag,
      lastModified: res.lastModified,
    };
  }

  async parse(rawArtifact: ImmutableRawArtifact, context: ConnectorContext): Promise<ParsedAuthorityDocument> {
    const statements: ParsedStatement[] = [];
    for (const part of rawArtifact.parts) {
      const pinned = CCSS_PINNED_SETS.find((s) => s.partKey === part.partKey);
      if (!pinned) {
        throw new Error(`ccss-parse: unknown part '${part.partKey}'`);
      }
      const parsed = JSON.parse(part.body) as CspStandardSet;
      const data = parsed.data;
      if (!data || typeof data.standards !== "object") {
        throw new Error(`ccss-parse: part '${part.partKey}' has no standards map`);
      }
      // Index by internal id for authority-declared parent resolution.
      const byInternalId = new Map<string, CspStandard>(
        Object.values(data.standards)
          .filter((s): s is CspStandard & { id: string } => typeof s.id === "string")
          .map((s) => [s.id, s]),
      );
      const ordered = Object.values(data.standards).sort(
        (a, b) => (a.position ?? 0) - (b.position ?? 0),
      );
      for (const std of ordered) {
        const notation = std.statementNotation;
        if (!notation || !inScope(notation, pinned.subject)) continue;
        const description = (std.description ?? "").replace(/\s+/g, " ").trim();
        if (!description) continue;

        // Authority-declared hierarchy only: the nearest ancestor that is
        // itself an in-scope content standard becomes the prerequisite.
        const prereqs: string[] = [];
        for (const ancestorId of [...(std.ancestorIds ?? [])]) {
          const anc = byInternalId.get(ancestorId);
          if (anc?.statementNotation && inScope(anc.statementNotation, pinned.subject)) {
            prereqs.push(anc.statementNotation);
            break;
          }
        }

        statements.push({
          upstreamId: notation,
          officialCode: notation,
          officialText: description,
          nativeGradeBands: [pinned.gradeBand],
          nativeSubject: pinned.subject,
          prerequisiteUpstreamIds: prereqs,
          sourceAnchor: {
            partKey: part.partKey,
            anchor: `standards/${std.id ?? notation}`,
          },
          grouping: groupingFor(notation, pinned.subject),
        });
      }
    }
    if (statements.length === 0) {
      throw new Error("ccss-parse: zero in-scope statements — refusing an empty authority document");
    }
    return {
      schemaVersion: 1,
      sourceId: this.sourceId,
      parserVersion: CCSS_PARSER_VERSION,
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

/** Domain/strand grouping derived from the official notation itself. */
function groupingFor(notation: string, subject: "math" | "ela"): { code: string; title: string } {
  const low = notation.trim().toLowerCase();
  if (subject === "math") {
    // ccss.math.content.<grade>.<domain>... → "<grade>.<domain>"
    const tail = low.slice(MATH_PREFIX.length);
    const parts = tail.split(".");
    const code = parts.slice(0, 2).join(".").toUpperCase();
    return { code, title: `Mathematics domain ${code}` };
  }
  // ccss.ela-literacy.<strand>.<grade>... → "<strand>.<grade>"
  const tail = low.slice(ELA_PREFIX.length);
  const parts = tail.split(".");
  const code = parts.slice(0, 2).join(".").toUpperCase();
  return { code, title: `ELA strand ${code}` };
}
