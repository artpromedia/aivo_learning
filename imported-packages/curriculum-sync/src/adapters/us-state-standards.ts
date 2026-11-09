/**
 * United States — a STATE education agency's own published standards
 * (BX10 phase 1, decision D-30).
 *
 * One parameterized connector per state agency (sourceId `us-<st>-<agency>`,
 * e.g. `us-tx-tea`). It ingests ONLY the documents a human pinned on the
 * descriptor (`pinnedPublications`, exactly like the pdf_publication
 * adapters), each pinned to the SHA-256 of the exact bytes a reviewer read
 * (`pinnedDigests` below — a fetched or bundled part whose digest differs is
 * refused, never parsed), and carries every statement's official text
 * VERBATIM together with the state's own code, grade and published order.
 *
 * The terms gate (D-30): state standards are ingested only under that
 * state's RECORDED terms of use — a source card in the CC-23 registry
 * (docs/aivo-model-program/evidence/cc-23/source-card-registry.json) whose
 * registry state is `decided`, whose classification permits serving
 * (REFERENCE_OR_RAG_ONLY / TRAINING_CANDIDATE) and whose licence permits
 * commercial use AND redistribution. Every other case is REFUSED with a
 * typed `ConnectorBlockedError("source_terms_not_cleared", …)` at discover,
 * parse AND normalize, so no stage can be driven past it. The Python twin is
 * services/curriculum-svc/src/curriculum_svc/state_standards.py
 * (`terms_verdict`) — the snapshot compiler applies the same rules, so an
 * unrecorded state can never reach a served catalogue either way.
 *
 * Texas (`US_TX_TEA`) is registered: its card `us-tx-tea-standards-portal`
 * is `awaiting_review` (HOLD_RIGHTS_UNCLEAR, no decision), so every run is a
 * visible `blocked` receipt. No TEKS text, layout or code pattern is pinned
 * here — none has been read under recorded terms. The synthetic US-ZZ state
 * (`US_ZZ_FIXTURE`) is test-only: a synthetic card is refused unless the
 * connector is constructed with `allowSynthetic: true`, which only tests do,
 * and the production registry holds no US-ZZ card.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ConnectorBlockedError,
  type CanonicalCurriculumDraft,
  type ConnectorContext,
  type CurriculumSourceConnector,
  type DiscoveredArtifact,
  type ImmutableRawArtifact,
  type ParsedAuthorityDocument,
  type ParsedStatement,
  type RawArtifactPart,
} from "../types.js";
import { normalizeParsedDocument } from "../normalize/normalizer.js";
import { extractPdfText } from "./pdf-publication.js";

export const STATE_STANDARDS_PARSER_VERSION = "us-state-standards-parser/1";

/* ----------------------------- Source config ----------------------------- */

/** How one state's published document is laid out (pinned in code). */
export interface StateStandardsLayout {
  /** Official statement code at the start of a statement line. */
  statementCode: RegExp;
}

export interface StateStandardsSource {
  /** Connector sourceId, `us-<st>-<agency>`. */
  sourceId: string;
  /** Two-letter state code ("TX"). */
  stateCode: string;
  /** curriculum_authorities.json authority id ("us-tx-tea"). */
  authorityId: string;
  /** CC-23 source-card id recording this state's terms of use. */
  sourceCardId: string;
  /** True only for the US-ZZ test fixture. */
  synthetic: boolean;
  /** partKey → SHA-256 (hex) of the exact pinned document bytes a human read. */
  pinnedDigests: Readonly<Record<string, string>>;
  /** null = no layout has been read under recorded terms; parsing is blocked. */
  layout: StateStandardsLayout | null;
  /** state code → CCSS-anchored catalogue skill ids (where one exists). */
  crosswalk?: Readonly<Record<string, readonly string[]>>;
  crosswalkBasis?: string;
}

/**
 * Texas Education Agency — registered so a us-tx-tea connector row yields a
 * visible refusal receipt. NOTHING about TEKS is pinned: no digests, no
 * layout, no codes (none has been read under recorded terms).
 */
export const US_TX_TEA: StateStandardsSource = Object.freeze({
  sourceId: "us-tx-tea",
  stateCode: "TX",
  authorityId: "us-tx-tea",
  sourceCardId: "us-tx-tea-standards-portal",
  synthetic: false,
  pinnedDigests: Object.freeze({}),
  layout: null,
});

/** SYNTHETIC test-only state (ISO user-assigned US-ZZ). Never registered. */
export const US_ZZ_FIXTURE: StateStandardsSource = Object.freeze({
  sourceId: "us-zz-fixture",
  stateCode: "ZZ",
  authorityId: "us-zz-fixture",
  sourceCardId: "us-zz-fixture-standards",
  synthetic: true,
  pinnedDigests: Object.freeze({
    "mathematics-grades-1-2": "9e15bf28b43046d12590a01e41b16d18682fa1029b2c473274395ec6665a348f",
  }),
  layout: { statementCode: /^ZZ\.M\.\d{1,2}\.\d{1,3}$/ },
  crosswalk: Object.freeze({
    "ZZ.M.1.1": ["ccss.math.1.nbt.a.1"],
    "ZZ.M.1.2": ["ccss.math.1.oa.a.1"],
    "ZZ.M.1.3": ["ccss.math.1.md.a.1"],
    "ZZ.M.2.1": ["ccss.math.2.nbt.a.1"],
    "ZZ.M.2.2": ["ccss.math.2.oa.a.1"],
    "ZZ.M.2.3": ["ccss.math.2.md.a.1"],
  }),
  crosswalkBasis: "synthetic_hand_crosswalk (fixture only)",
});

/* ------------------------------- Terms gate ------------------------------ */

/** The CC-23 registry document (only the fields the gate reads). */
export interface SourceCardRegistryDocument {
  registryVersion?: string;
  revisions: Array<{
    card: {
      sourceId?: string;
      title?: string;
      jurisdictionPath?: string[];
      decisions?: Array<{ kind?: string }>;
      automation?: { suggestedClassification?: string };
      licence?: { identifier?: string; commercialUse?: string; redistribution?: string };
    };
    registry: {
      sourceId?: string;
      state?: string;
      classification?: string | null;
      revision?: number;
    };
  }>;
}

export const TERMS_REFUSAL_REASONS = [
  "registry_unavailable",
  "no_source_card",
  "synthetic_card_refused",
  "card_revoked",
  "terms_pending_review",
  "classification_forbids_serving",
  "licence_not_permitting",
] as const;
export type TermsRefusalReason = (typeof TERMS_REFUSAL_REASONS)[number];

export type TermsVerdict =
  | { cleared: true; sourceCardId: string; classification: string; synthetic: boolean }
  | { cleared: false; sourceCardId: string; reason: TermsRefusalReason; detail: string; synthetic: boolean };

const SERVING_CLASSIFICATIONS = new Set(["REFERENCE_OR_RAG_ONLY", "TRAINING_CANDIDATE"]);
const SYNTHETIC_SUBDIVISIONS = new Set(["US-ZZ"]);

function cardIsSynthetic(card: SourceCardRegistryDocument["revisions"][number]["card"]): boolean {
  return (
    (card.jurisdictionPath ?? []).some((p) => SYNTHETIC_SUBDIVISIONS.has(p)) ||
    String(card.title ?? "").startsWith("SYNTHETIC")
  );
}

/** Twin of curriculum_svc.state_standards.terms_verdict — identical rules. */
export function stateTermsVerdict(
  registry: SourceCardRegistryDocument | null,
  sourceCardId: string,
  opts: { allowSynthetic?: boolean } = {},
): TermsVerdict {
  const refuse = (reason: TermsRefusalReason, detail: string, synthetic = false): TermsVerdict => ({
    cleared: false,
    sourceCardId,
    reason,
    detail,
    synthetic,
  });
  if (!registry || !Array.isArray(registry.revisions)) {
    return refuse("registry_unavailable", "the CC-23 source-card registry is absent");
  }
  const rows = registry.revisions.filter(
    (r) => r.registry?.sourceId === sourceCardId && r.registry?.state !== "superseded",
  );
  if (rows.length === 0) return refuse("no_source_card", "no source card records this state's terms");
  const row = rows.reduce((a, b) => ((b.registry?.revision ?? 0) > (a.registry?.revision ?? 0) ? b : a));
  const card = row.card ?? {};
  const reg = row.registry ?? {};
  const synthetic = cardIsSynthetic(card);
  if (synthetic && !opts.allowSynthetic) {
    return refuse(
      "synthetic_card_refused",
      "a synthetic fixture card is test-only and never clears a served catalogue",
      true,
    );
  }
  const state = String(reg.state ?? "");
  if (state === "revoked" || (card.decisions ?? []).some((d) => d?.kind === "revoke")) {
    return refuse("card_revoked", "the card was revoked", synthetic);
  }
  if (state !== "decided") {
    const suggested = card.automation?.suggestedClassification ?? "none";
    return refuse(
      "terms_pending_review",
      `registry state '${state || "missing"}' (suggested ${suggested}); no human rights decision is recorded`,
      synthetic,
    );
  }
  const classification = reg.classification ?? null;
  if (classification === null || !SERVING_CLASSIFICATIONS.has(classification)) {
    return refuse(
      "classification_forbids_serving",
      `classification ${JSON.stringify(classification)} does not permit serving standards text`,
      synthetic,
    );
  }
  const licence = card.licence ?? {};
  if (
    !licence.identifier ||
    licence.identifier === "rights-not-established" ||
    licence.commercialUse !== "permitted" ||
    licence.redistribution !== "permitted"
  ) {
    return refuse(
      "licence_not_permitting",
      `licence ${JSON.stringify(licence.identifier)}: commercialUse=${String(licence.commercialUse)}, redistribution=${String(licence.redistribution)} — both must be 'permitted'`,
      synthetic,
    );
  }
  return { cleared: true, sourceCardId, classification, synthetic };
}

const REGISTRY_RELATIVE = path.join("docs", "aivo-model-program", "evidence", "cc-23", "source-card-registry.json");

/**
 * Load the CC-23 registry by walking ancestors of this module (source
 * checkout). Absent (a deployed image) → null → every state is refused.
 */
export function loadSourceCardRegistry(start?: string): SourceCardRegistryDocument | null {
  let dir = start ?? path.dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const candidate = path.join(dir, REGISTRY_RELATIVE);
    if (existsSync(candidate)) {
      return JSON.parse(readFileSync(candidate, "utf8")) as SourceCardRegistryDocument;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/* ------------------------------ Extraction ------------------------------- */

export interface ExtractedStateStatement {
  code: string;
  /** Verbatim statement text (the line after its code, untouched but trimmed). */
  text: string;
  nativeGradeBand: string;
  subject: string;
  /** 1-based position in the state's published document order. */
  order: number;
}

const SUBJECTS: Readonly<Record<string, string>> = {
  mathematics: "math",
  math: "math",
  "english language arts": "ela",
  "english language arts and reading": "ela",
  science: "science",
};

/**
 * us-state-standards-parser/1 layout: `Grade <K|n> - <Subject>` headings
 * open a section; lines `<CODE> <text>` (CODE matching the state's pinned
 * pattern) inside a section are statements, in document order. Anything else
 * (introductions, glossaries) is ignored.
 */
export function extractStateStatements(text: string, layout: StateStandardsLayout): ExtractedStateStatement[] {
  const out: ExtractedStateStatement[] = [];
  let band: string | null = null;
  let subject: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^(Kindergarten|Grade\s+(K|\d{1,2}))\s+[-–—]\s+(.+)$/i.exec(line);
    if (heading) {
      const g = heading[2];
      band = heading[1]!.toLowerCase() === "kindergarten" || g?.toUpperCase() === "K" ? "Kindergarten" : `Grade ${Number(g)}`;
      subject = SUBJECTS[heading[3]!.trim().toLowerCase()] ?? null;
      continue;
    }
    if (/^(introduction|glossary|appendix|resources)\b/i.test(line)) {
      band = null;
      subject = null;
      continue;
    }
    if (band === null || subject === null) continue;
    const space = line.indexOf(" ");
    if (space <= 0) continue;
    const code = line.slice(0, space);
    if (!layout.statementCode.test(code)) continue;
    const statement = line.slice(space + 1).trim();
    if (!statement) continue;
    out.push({ code, text: statement, nativeGradeBand: band, subject, order: out.length + 1 });
  }
  return out;
}

/* ------------------------------- Connector ------------------------------- */

export interface StateStandardsConnectorOptions {
  /** Registry provider; default loads the repo's CC-23 registry lazily. */
  registry?: () => SourceCardRegistryDocument | null;
  /** Tests only: let a SYNTHETIC card clear the gate. */
  allowSynthetic?: boolean;
}

function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export class StateStandardsConnector implements CurriculumSourceConnector {
  readonly kind = "pdf_publication" as const;
  readonly sourceId: string;
  readonly source: StateStandardsSource;
  private readonly registryProvider: () => SourceCardRegistryDocument | null;
  private readonly allowSynthetic: boolean;

  constructor(source: StateStandardsSource, opts: StateStandardsConnectorOptions = {}) {
    this.source = source;
    this.sourceId = source.sourceId;
    this.registryProvider = opts.registry ?? (() => loadSourceCardRegistry());
    this.allowSynthetic = opts.allowSynthetic === true;
  }

  /** The current terms verdict (read fresh — a revocation applies at once). */
  termsVerdict(): TermsVerdict {
    return stateTermsVerdict(this.registryProvider(), this.source.sourceCardId, {
      allowSynthetic: this.allowSynthetic,
    });
  }

  private requireTerms(stage: string): void {
    const verdict = this.termsVerdict();
    if (!verdict.cleared) {
      throw new ConnectorBlockedError(
        "source_terms_not_cleared",
        `${stage}: ${this.source.stateCode} standards are refused — source card '${verdict.sourceCardId}' ${verdict.reason}: ${verdict.detail}. External requirement: that state's terms of use recorded as cleared in the CC-23 source-card registry (D-30).`,
      );
    }
  }

  private requireLayout(): StateStandardsLayout {
    if (this.source.layout === null) {
      throw new ConnectorBlockedError(
        "descriptor_incomplete",
        `no ${this.source.stateCode} document layout is pinned: the state's published text has not been read under recorded terms`,
      );
    }
    return this.source.layout;
  }

  private requireStateDescriptor(context: ConnectorContext): void {
    const d = context.descriptor;
    if (d.jurisdiction !== "US" || (d.region ?? "").toUpperCase() !== this.source.stateCode) {
      throw new ConnectorBlockedError(
        "descriptor_incomplete",
        `descriptor must be jurisdiction US, region ${this.source.stateCode} (got ${d.jurisdiction}/${d.region ?? "none"})`,
      );
    }
  }

  async discover(context: ConnectorContext): Promise<DiscoveredArtifact[]> {
    this.requireTerms("discover");
    this.requireStateDescriptor(context);
    this.requireLayout();
    const pinned = context.descriptor.pinnedPublications ?? [];
    if (pinned.length === 0) {
      throw new ConnectorBlockedError(
        "no_pinned_publications",
        `External requirement: officially published ${this.source.stateCode} standards documents pinned by a platform operator (pinnedPublications).`,
      );
    }
    for (const p of pinned) {
      if (!this.source.pinnedDigests[p.partKey]) {
        throw new ConnectorBlockedError(
          "descriptor_incomplete",
          `pinned publication '${p.partKey}' has no reviewed SHA-256 digest pin — unread text is never ingested`,
        );
      }
    }
    return pinned.map((p) => ({ partKey: p.partKey, url: p.url, upstreamVersion: p.upstreamVersion }));
  }

  async fetch(artifact: DiscoveredArtifact, context: ConnectorContext): Promise<RawArtifactPart> {
    this.requireTerms("fetch");
    const res = await context.safeFetch({ url: artifact.url });
    if (res.kind === "not_modified") {
      throw new Error("unexpected 304: no conditional headers were sent");
    }
    const pin = this.source.pinnedDigests[artifact.partKey];
    if (!pin || res.sha256 !== pin) {
      throw new Error(
        `state-standards: digest mismatch for '${artifact.partKey}' (got ${res.sha256}, pinned ${pin ?? "none"}) — the published text changed; re-review before re-pinning`,
      );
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
    this.requireTerms("parse");
    this.requireStateDescriptor(context);
    const layout = this.requireLayout();
    const statements: ParsedStatement[] = [];
    let order = 0;
    for (const part of [...rawArtifact.parts].sort((a, b) => (a.partKey < b.partKey ? -1 : a.partKey > b.partKey ? 1 : 0))) {
      const pin = this.source.pinnedDigests[part.partKey];
      const bytes = Buffer.from(part.body, part.encoding === "base64" ? "base64" : "utf8");
      const actual = sha256Hex(bytes);
      if (!pin || part.sha256 !== pin || actual !== pin) {
        throw new Error(
          `state-standards: part '${part.partKey}' digest ${actual} (declared ${part.sha256}) does not match the pinned ${pin ?? "none"}`,
        );
      }
      const text = part.mediaType === "application/pdf" ? await extractPdfText(part) : bytes.toString("utf8");
      const extracted = extractStateStatements(text, layout);
      if (extracted.length === 0) {
        throw new Error(`state-standards: part '${part.partKey}' yielded zero statements under ${STATE_STANDARDS_PARSER_VERSION}`);
      }
      for (const st of extracted) {
        order += 1;
        const crosswalk = this.source.crosswalk?.[st.code];
        statements.push({
          upstreamId: st.code,
          officialCode: st.code,
          officialText: st.text,
          nativeGradeBands: [st.nativeGradeBand],
          nativeSubject: st.subject,
          // A state's published ORDER is carried as stateOrder; prerequisites
          // stay limited to what the authority itself declares (none here).
          prerequisiteUpstreamIds: [],
          sourceAnchor: { partKey: part.partKey, anchor: `statements/${st.code}` },
          grouping: { code: `${st.nativeGradeBand}-${st.subject}`, title: `${st.nativeGradeBand} ${st.subject}` },
          stateCode: this.source.stateCode,
          stateOrder: order,
          ...(crosswalk ? { crosswalk: [...crosswalk] } : {}),
        });
      }
    }
    return {
      schemaVersion: 1,
      sourceId: this.sourceId,
      parserVersion: STATE_STANDARDS_PARSER_VERSION,
      frameworkCode: context.descriptor.frameworkCode,
      jurisdiction: context.descriptor.jurisdiction,
      locale: context.descriptor.locale,
      upstreamVersion: rawArtifact.upstreamVersion,
      retrievedAt: rawArtifact.retrievedAt,
      statements,
    };
  }

  async normalize(parsedDocument: ParsedAuthorityDocument, context: ConnectorContext): Promise<CanonicalCurriculumDraft> {
    this.requireTerms("normalize");
    return normalizeParsedDocument(parsedDocument, context.descriptor);
  }
}
