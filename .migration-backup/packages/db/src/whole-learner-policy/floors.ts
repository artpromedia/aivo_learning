/**
 * Legal floors for whole-learner topics — the pure, layered resolver.
 *
 * Mirrors the IEP compliance overlay (`services/iep-svc/src/domain/compliance/
 * overlay.ts`) in spirit: packs are layered least → most specific
 * (`federal_baseline` → `state_required`) and a higher layer may only
 * TIGHTEN. The effective floor for a topic is the strictest reading of every
 * active layer (design §3):
 *
 *   allowed                     AND
 *   consentMode                 strictest (notice_opt_out < written < separate < not_permitted)
 *   gradeBands                  intersection
 *   noticeLeadDays              max
 *   annualNotice / parentInspection / crisisProtocol / dpia   OR
 *   rightsTransferAge / digitalConsentAge                     most specific layer
 *   shareRecipients             intersection
 *   retentionMaxDays            min
 *   citations                   union
 *
 * D1: a topic absent from EVERY layer is not allowed (fail closed); a present
 * rule with no consentMode means written opt-in. No I/O, no clock.
 */
import {
  WHOLE_LEARNER_DEFAULT_CONSENT_MODE,
  WHOLE_LEARNER_PACK_LAYERS,
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  WHOLE_LEARNER_TOPICS,
  atLeastAsStrict,
  isWholeLearnerConsentMode,
  isWholeLearnerGradeBand,
  isWholeLearnerPackLayer,
  isWholeLearnerShareRecipient,
  isWholeLearnerTopic,
  strictestConsentMode,
  type WholeLearnerCitation,
  type WholeLearnerConsentMode,
  type WholeLearnerGradeBand,
  type WholeLearnerPackLayer,
  type WholeLearnerShareRecipient,
  type WholeLearnerTopic,
  type WholeLearnerTopicFloor,
  type WholeLearnerTopicRule,
} from "./vocab.js";

/** One active pack layer as the resolver consumes it. */
export interface WholeLearnerPackLayerInput {
  layer: WholeLearnerPackLayer;
  /** "US", "US-CA" … */
  jurisdiction: string;
  /** The pack row id, when the layer came from the database (audit trail). */
  packId?: string | null;
  rules: readonly WholeLearnerTopicRule[];
}

/** Which rule in which layer set a resolved field — the citation an error or an audit export shows. */
export interface WholeLearnerRuleProvenance {
  ruleId: string;
  layer: WholeLearnerPackLayer;
  jurisdiction: string;
  packId: string | null;
  citations: WholeLearnerCitation[];
}

export type WholeLearnerFloorField =
  | "allowed"
  | "consentMode"
  | "gradeBands"
  | "noticeLeadDays"
  | "annualNoticeRequired"
  | "parentInspectionRequired"
  | "crisisProtocolRequired"
  | "dpiaRequired"
  | "rightsTransferAge"
  | "digitalConsentAge"
  | "shareRecipients"
  | "retentionMaxDays"
  | "analyticsAllowed";

/** The fully merged rule for one topic (every §3 field) plus where each field came from. */
export interface ResolvedWholeLearnerRule {
  topic: WholeLearnerTopic;
  /** False when no layer names the topic — D1's fail-closed default. */
  present: boolean;
  allowed: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
  annualNoticeRequired: boolean;
  parentInspectionRequired: boolean;
  rightsTransferAge: number | null;
  digitalConsentAge: number | null;
  shareRecipients: WholeLearnerShareRecipient[];
  crisisProtocolRequired: boolean;
  dpiaRequired: boolean;
  retentionMaxDays: number | null;
  analyticsAllowed: false;
  citations: WholeLearnerCitation[];
  severity: "blocking";
  /** Every rule that contributed, in application order. */
  sources: WholeLearnerRuleProvenance[];
  /** The rule that set each field's effective value (absent for the silent-topic default). */
  provenance: Partial<Record<WholeLearnerFloorField, WholeLearnerRuleProvenance>>;
}

export interface ResolvedWholeLearnerFloors {
  /** The wire floors for the six sensitive topics, in client order. */
  floors: WholeLearnerTopicFloor[];
  /** Every topic (the six plus `nutrition_general`) with its full merged rule. */
  full: Map<WholeLearnerTopic, ResolvedWholeLearnerRule>;
  /** The layers actually applied, in application order. */
  appliedLayers: { layer: WholeLearnerPackLayer; jurisdiction: string; packId: string | null }[];
}

const LAYER_ORDER: readonly string[] = WHOLE_LEARNER_PACK_LAYERS;

function sortLayers(layers: readonly WholeLearnerPackLayerInput[]): WholeLearnerPackLayerInput[] {
  return [...layers].sort((a, b) => LAYER_ORDER.indexOf(a.layer) - LAYER_ORDER.indexOf(b.layer));
}

function citationKey(c: WholeLearnerCitation): string {
  return `${c.authority}\u0000${c.citation}`;
}

function unionCitations(into: WholeLearnerCitation[], from: readonly WholeLearnerCitation[]): void {
  const seen = new Set(into.map(citationKey));
  for (const c of from) {
    const key = citationKey(c);
    if (seen.has(key)) continue;
    seen.add(key);
    into.push({ authority: c.authority, citation: c.citation, ...(c.url != null ? { url: c.url } : {}) });
  }
}

function intersect<T>(a: readonly T[], b: readonly T[]): T[] {
  return a.filter((x) => b.includes(x));
}

/** D1: the floor for a topic no layer names. Nothing is served; every requirement reads as required. */
function silentRule(topic: WholeLearnerTopic): ResolvedWholeLearnerRule {
  return {
    topic,
    present: false,
    allowed: false,
    gradeBands: [],
    consentMode: "not_permitted",
    noticeLeadDays: 0,
    annualNoticeRequired: true,
    parentInspectionRequired: true,
    rightsTransferAge: null,
    digitalConsentAge: null,
    shareRecipients: [],
    crisisProtocolRequired: true,
    dpiaRequired: true,
    retentionMaxDays: null,
    analyticsAllowed: false,
    citations: [],
    severity: "blocking",
    sources: [],
    provenance: {},
  };
}

function ruleProvenance(rule: WholeLearnerTopicRule, layer: WholeLearnerPackLayerInput): WholeLearnerRuleProvenance {
  return {
    ruleId: rule.ruleId,
    layer: layer.layer,
    jurisdiction: layer.jurisdiction,
    packId: layer.packId ?? null,
    citations: rule.citations.map((c) => ({ ...c })),
  };
}

/** The effective consent mode of one rule (D1 default applied). */
export function ruleConsentMode(rule: Pick<WholeLearnerTopicRule, "consentMode">): WholeLearnerConsentMode {
  return rule.consentMode ?? WHOLE_LEARNER_DEFAULT_CONSENT_MODE;
}

function applyRule(current: ResolvedWholeLearnerRule, rule: WholeLearnerTopicRule, layer: WholeLearnerPackLayerInput): ResolvedWholeLearnerRule {
  const source = ruleProvenance(rule, layer);
  const mode = ruleConsentMode(rule);
  const p = { ...current.provenance };
  const first = !current.present;

  const next: ResolvedWholeLearnerRule = {
    ...current,
    present: true,
    sources: [...current.sources, source],
    citations: [...current.citations],
    analyticsAllowed: false,
    severity: "blocking",
  };

  // allowed: AND — the first layer that forbids is the citation.
  if (first) {
    next.allowed = rule.allowed === true;
    p.allowed = source;
  } else if (next.allowed && rule.allowed !== true) {
    next.allowed = false;
    p.allowed = source;
  }

  // consentMode: strictest; the rule that set the current strictest value is cited.
  if (first) {
    next.consentMode = mode;
    p.consentMode = source;
  } else {
    const strictest = strictestConsentMode(next.consentMode, mode);
    if (strictest !== next.consentMode) {
      next.consentMode = strictest;
      p.consentMode = source;
    }
  }

  // gradeBands: intersection — the layer that narrowed the set is cited.
  const bands = rule.gradeBands.filter(isWholeLearnerGradeBand);
  if (first) {
    next.gradeBands = [...new Set(bands)];
    p.gradeBands = source;
  } else {
    const narrowed = intersect(next.gradeBands, bands);
    if (narrowed.length !== next.gradeBands.length) p.gradeBands = source;
    next.gradeBands = narrowed;
  }

  // noticeLeadDays: max.
  const lead = Number.isFinite(rule.noticeLeadDays) && rule.noticeLeadDays > 0 ? Math.floor(rule.noticeLeadDays) : 0;
  if (first || lead > next.noticeLeadDays) {
    next.noticeLeadDays = lead;
    p.noticeLeadDays = source;
  }

  // Required flags: OR — the first layer requiring it is cited.
  for (const field of ["annualNoticeRequired", "parentInspectionRequired", "crisisProtocolRequired", "dpiaRequired"] as const) {
    const required = rule[field] === true;
    if (first) {
      next[field] = required;
      p[field] = source;
    } else if (!next[field] && required) {
      next[field] = true;
      p[field] = source;
    }
  }

  // Ages: the most specific layer that defines one wins.
  if (Number.isFinite(rule.rightsTransferAge)) {
    next.rightsTransferAge = rule.rightsTransferAge;
    p.rightsTransferAge = source;
  } else if (first) {
    next.rightsTransferAge = null;
  }
  if (rule.digitalConsentAge != null && Number.isFinite(rule.digitalConsentAge)) {
    next.digitalConsentAge = rule.digitalConsentAge;
    p.digitalConsentAge = source;
  } else if (first) {
    next.digitalConsentAge = null;
  }

  // shareRecipients: intersection.
  const recipients = (rule.shareRecipients ?? []).filter(isWholeLearnerShareRecipient);
  if (first) {
    next.shareRecipients = [...new Set(recipients)];
    p.shareRecipients = source;
  } else {
    const narrowed = intersect(next.shareRecipients, recipients);
    if (narrowed.length !== next.shareRecipients.length) p.shareRecipients = source;
    next.shareRecipients = narrowed;
  }

  // retentionMaxDays: min.
  const retention = Number.isFinite(rule.retentionMaxDays) && rule.retentionMaxDays >= 0 ? Math.floor(rule.retentionMaxDays) : null;
  if (retention != null && (next.retentionMaxDays == null || retention < next.retentionMaxDays)) {
    next.retentionMaxDays = retention;
    p.retentionMaxDays = source;
  } else if (first) {
    next.retentionMaxDays = retention;
    if (retention != null) p.retentionMaxDays = source;
  }

  if (first) p.analyticsAllowed = source;

  unionCitations(next.citations, rule.citations ?? []);
  next.provenance = p;
  return next;
}

/** The wire floor for one resolved rule. */
export function toWireFloor(rule: ResolvedWholeLearnerRule): WholeLearnerTopicFloor {
  if (!(WHOLE_LEARNER_SENSITIVE_TOPICS as readonly string[]).includes(rule.topic)) {
    throw new Error(`whole-learner floor: ${rule.topic} is not a sensitive topic and has no wire floor`);
  }
  return {
    topic: rule.topic as WholeLearnerTopicFloor["topic"],
    allowed: rule.allowed,
    gradeBands: [...rule.gradeBands],
    consentMode: rule.consentMode,
    noticeLeadDays: rule.noticeLeadDays,
    parentInspectionRequired: rule.parentInspectionRequired,
    crisisProtocolRequired: rule.crisisProtocolRequired,
    citations: rule.citations.map((c) => ({ ...c })),
  };
}

/**
 * Merge the active layers into the effective floor per topic. Layers may be
 * passed in any order; rules naming an unknown topic are ignored (they can
 * match no lesson step). A looser higher layer never loosens the result —
 * the strictest reading always wins — use `checkTightenOnly` at import time
 * to refuse such a pack outright.
 */
export function resolveWholeLearnerFloors(layers: readonly WholeLearnerPackLayerInput[]): ResolvedWholeLearnerFloors {
  const full = new Map<WholeLearnerTopic, ResolvedWholeLearnerRule>();
  for (const topic of WHOLE_LEARNER_TOPICS) full.set(topic, silentRule(topic));
  const appliedLayers: ResolvedWholeLearnerFloors["appliedLayers"] = [];

  for (const layer of sortLayers(layers)) {
    appliedLayers.push({ layer: layer.layer, jurisdiction: layer.jurisdiction, packId: layer.packId ?? null });
    for (const rule of layer.rules) {
      if (!isWholeLearnerTopic(rule.topic)) continue;
      full.set(rule.topic, applyRule(full.get(rule.topic)!, rule, layer));
    }
  }

  const floors = WHOLE_LEARNER_SENSITIVE_TOPICS.map((topic) => toWireFloor(full.get(topic)!));
  return { floors, full, appliedLayers };
}

// ── Tighten-only check (pack import) ───────────────────────────────────────

export interface WholeLearnerTightenOnlyConflict {
  /** The upper-layer rule that loosens. */
  ruleId: string;
  layer: WholeLearnerPackLayer;
  topic: WholeLearnerTopic;
  field: WholeLearnerFloorField;
  reason: string;
  /** The lower-layer citation the rule violates (null when the lower rule cites nothing). */
  citation: WholeLearnerCitation | null;
  /** The lower-layer rule id that set the floor. */
  floorRuleId: string | null;
}

/** Thrown by `assertTightenOnly` when an overlay loosens the layer beneath it (mirrors OverlayTightenOnlyViolation). */
export class WholeLearnerTightenOnlyViolation extends Error {
  readonly violations: WholeLearnerTightenOnlyConflict[];
  constructor(violations: WholeLearnerTightenOnlyConflict[]) {
    super(
      `whole-learner pack rejected — ${violations.length} rule(s) violate the tighten-only constraint: ` +
        violations.map((v) => `${v.ruleId} (${v.layer}/${v.topic}.${v.field}: ${v.reason})`).join("; "),
    );
    this.name = "WholeLearnerTightenOnlyViolation";
    this.violations = violations;
  }
}

/**
 * Every way `upper` loosens `lower`, per rule and field, with the lower
 * layer's citation. Topics `lower` does not name are free for `upper` to
 * define. `analyticsAllowed: true` is always a violation.
 */
export function checkTightenOnly(
  lower: WholeLearnerPackLayerInput,
  upper: WholeLearnerPackLayerInput,
): WholeLearnerTightenOnlyConflict[] {
  const floor = resolveWholeLearnerFloors([lower]).full;
  const out: WholeLearnerTightenOnlyConflict[] = [];

  for (const rule of upper.rules) {
    if (!isWholeLearnerTopic(rule.topic)) continue;
    const base = floor.get(rule.topic)!;
    const push = (field: WholeLearnerFloorField, reason: string) => {
      const prov = base.provenance[field];
      out.push({
        ruleId: rule.ruleId,
        layer: upper.layer,
        topic: rule.topic,
        field,
        reason,
        citation: prov?.citations[0] ?? base.citations[0] ?? null,
        floorRuleId: prov?.ruleId ?? null,
      });
    };

    if ((rule as { analyticsAllowed?: unknown }).analyticsAllowed === true) {
      push("analyticsAllowed", "analytics on sensitive answers is never allowed");
    }
    if (!base.present) continue;

    if (rule.allowed === true && !base.allowed) push("allowed", `"${lower.layer}" does not allow ${rule.topic}`);
    const mode = ruleConsentMode(rule);
    if (!atLeastAsStrict(mode, base.consentMode)) {
      push("consentMode", `consent mode "${mode}" is looser than the floor "${base.consentMode}"`);
    }
    const extraBands = rule.gradeBands.filter((b) => !base.gradeBands.includes(b));
    if (extraBands.length) push("gradeBands", `grade band(s) ${extraBands.join(", ")} are outside the floor's ${base.gradeBands.join(", ") || "(none)"}`);
    if ((rule.noticeLeadDays ?? 0) < base.noticeLeadDays) {
      push("noticeLeadDays", `notice lead time ${rule.noticeLeadDays} day(s) is shorter than the floor's ${base.noticeLeadDays}`);
    }
    for (const field of ["annualNoticeRequired", "parentInspectionRequired", "crisisProtocolRequired", "dpiaRequired"] as const) {
      if (base[field] && rule[field] !== true) push(field, `${field} is required by the floor`);
    }
    const extraRecipients = (rule.shareRecipients ?? []).filter((r) => !base.shareRecipients.includes(r));
    if (extraRecipients.length) push("shareRecipients", `share recipient(s) ${extraRecipients.join(", ")} are outside the floor's ${base.shareRecipients.join(", ") || "(none)"}`);
    if (base.retentionMaxDays != null && Number.isFinite(rule.retentionMaxDays) && rule.retentionMaxDays > base.retentionMaxDays) {
      push("retentionMaxDays", `retention ${rule.retentionMaxDays} day(s) exceeds the floor's ${base.retentionMaxDays}`);
    }
  }
  return out;
}

/** `checkTightenOnly`, throwing `WholeLearnerTightenOnlyViolation` on any conflict (pack import). */
export function assertTightenOnly(lower: WholeLearnerPackLayerInput, upper: WholeLearnerPackLayerInput): void {
  const violations = checkTightenOnly(lower, upper);
  if (violations.length) throw new WholeLearnerTightenOnlyViolation(violations);
}

// ── Rule shape validation (pack import) ────────────────────────────────────

/** Structural problems with one rule as imported data; empty when it is a well-formed §3 rule. */
export function wholeLearnerRuleIssues(value: unknown, expectedLayer?: WholeLearnerPackLayer): string[] {
  const issues: string[] = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) return ["rule must be an object"];
  const r = value as Record<string, unknown>;
  const where = typeof r.ruleId === "string" && r.ruleId ? r.ruleId : "<rule>";
  if (typeof r.ruleId !== "string" || !r.ruleId.trim()) issues.push(`${where}: ruleId is required`);
  if (!isWholeLearnerPackLayer(r.layer)) issues.push(`${where}: layer must be one of ${WHOLE_LEARNER_PACK_LAYERS.join(", ")}`);
  else if (expectedLayer && r.layer !== expectedLayer) issues.push(`${where}: layer "${r.layer}" does not match the pack layer "${expectedLayer}"`);
  if (!isWholeLearnerTopic(r.topic)) issues.push(`${where}: topic must be one of ${WHOLE_LEARNER_TOPICS.join(", ")}`);
  if (typeof r.allowed !== "boolean") issues.push(`${where}: allowed must be boolean`);
  if (!Array.isArray(r.gradeBands) || !r.gradeBands.every(isWholeLearnerGradeBand)) issues.push(`${where}: gradeBands must list grade bands`);
  if (r.consentMode !== undefined && !isWholeLearnerConsentMode(r.consentMode)) issues.push(`${where}: consentMode is not a consent mode`);
  if (!Number.isInteger(r.noticeLeadDays) || (r.noticeLeadDays as number) < 0) issues.push(`${where}: noticeLeadDays must be a non-negative integer`);
  for (const f of ["annualNoticeRequired", "parentInspectionRequired", "crisisProtocolRequired", "dpiaRequired"]) {
    if (typeof r[f] !== "boolean") issues.push(`${where}: ${f} must be boolean`);
  }
  if (!Number.isInteger(r.rightsTransferAge) || (r.rightsTransferAge as number) <= 0) issues.push(`${where}: rightsTransferAge must be a positive integer`);
  if (r.digitalConsentAge !== undefined && (!Number.isInteger(r.digitalConsentAge) || (r.digitalConsentAge as number) <= 0)) {
    issues.push(`${where}: digitalConsentAge must be a positive integer when present`);
  }
  if (!Array.isArray(r.shareRecipients) || !r.shareRecipients.every(isWholeLearnerShareRecipient)) issues.push(`${where}: shareRecipients must list share recipients`);
  if (!Number.isInteger(r.retentionMaxDays) || (r.retentionMaxDays as number) < 0) issues.push(`${where}: retentionMaxDays must be a non-negative integer`);
  if (r.analyticsAllowed !== false) issues.push(`${where}: analyticsAllowed must be false`);
  if (r.severity !== "blocking") issues.push(`${where}: severity must be "blocking"`);
  if (
    !Array.isArray(r.citations) ||
    r.citations.length === 0 ||
    !r.citations.every((c) => c && typeof c === "object" && typeof (c as WholeLearnerCitation).authority === "string" && typeof (c as WholeLearnerCitation).citation === "string")
  ) {
    issues.push(`${where}: at least one {authority, citation} is required`);
  }
  return issues;
}
