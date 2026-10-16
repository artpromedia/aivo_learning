/**
 * F4 — measurement protocols: pre-declared, versioned, amendment-only
 * after activation (docs/product-success/feature-contracts.md#f4).
 *
 *   * create is idempotent on `protocolKey` (replays the original row);
 *   * activation freezes a sha256 digest over the pre-declared fields;
 *   * a `research_study` cannot activate without `governanceRefs.consentPurpose
 *     === "research_participation"` AND `governanceRefs.ethicsApprovalRef`;
 *   * after activation every change is an amendment row (version +1,
 *     status `amended`) — protocol fields are never edited in place;
 *   * every mutation carries `expectedVersion` (mismatch ⇒ STALE_VERSION).
 *
 * Nothing here computes or implies efficacy: a protocol is a declaration
 * of what will be measured and how it will be reported.
 */
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  MEASUREMENT_PROTOCOL_PURPOSES,
  measurementProtocolAmendments,
  measurementProtocols,
} from "@aivo/db";
import { canonicalize } from "@aivo/security";
import { KEY_RE, MEASURE_ID_RE, MeasurementConflict, invalid, notFound } from "./errors.js";

export type ProtocolRow = typeof measurementProtocols.$inferSelect;
export type AmendmentRow = typeof measurementProtocolAmendments.$inferSelect;

export const MEASURE_KINDS = ["outcome_probe", "delayed_check", "external_measure"] as const;
export type MeasureKind = (typeof MEASURE_KINDS)[number];

export interface ProtocolMeasure {
  measureId: string;
  name: string;
  kind: MeasureKind;
  assessmentVersion: string;
  instrumentRef: string;
}

/** The pre-declared content the activation digest freezes. */
export const PREDECLARED_FIELDS = [
  "title",
  "purpose",
  "objectives",
  "population",
  "measures",
  "assessmentVersions",
  "baselineWindow",
  "followUpWindows",
  "exposureDefinition",
  "missingDataRules",
  "analysisPlan",
  "governanceRefs",
  "invitationDenominatorKnown",
] as const;
export type PredeclaredField = (typeof PREDECLARED_FIELDS)[number];

export interface ProtocolActor {
  actorId: string;
  actorRole: string;
}

export interface CreateProtocolInput {
  protocolKey: string;
  title: string;
  purpose: string;
  tenantId?: string | null;
  objectives?: unknown[];
  population?: Record<string, unknown>;
  measures?: ProtocolMeasure[];
  assessmentVersions?: unknown[];
  baselineWindow?: Record<string, unknown>;
  followUpWindows?: unknown[];
  exposureDefinition?: Record<string, unknown>;
  missingDataRules?: Record<string, unknown>;
  analysisPlan?: Record<string, unknown>;
  governanceRefs?: Record<string, unknown>;
  invitationDenominatorKnown?: boolean;
}

/** sha256 over the canonical pre-declared content (key-order independent). */
export function protocolDigest(p: Pick<ProtocolRow, PredeclaredField>): string {
  const content: Record<string, unknown> = {};
  for (const f of PREDECLARED_FIELDS) content[f] = p[f];
  return createHash("sha256").update(canonicalize(content)).digest("hex");
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function validateMeasures(measures: unknown): string[] {
  const fields: string[] = [];
  if (!Array.isArray(measures)) return ["measures"];
  const seen = new Set<string>();
  measures.forEach((m, i) => {
    if (!isPlainObject(m)) return void fields.push(`measures[${i}]`);
    if (typeof m.measureId !== "string" || !MEASURE_ID_RE.test(m.measureId)) fields.push(`measures[${i}].measureId`);
    else if (seen.has(m.measureId)) fields.push(`measures[${i}].measureId`);
    else seen.add(m.measureId);
    if (typeof m.name !== "string" || !m.name) fields.push(`measures[${i}].name`);
    if (!MEASURE_KINDS.includes(m.kind as MeasureKind)) fields.push(`measures[${i}].kind`);
    if (typeof m.assessmentVersion !== "string" || !m.assessmentVersion) fields.push(`measures[${i}].assessmentVersion`);
    if (typeof m.instrumentRef !== "string" || !m.instrumentRef) fields.push(`measures[${i}].instrumentRef`);
  });
  return fields;
}

export function validateCreateInput(input: CreateProtocolInput): string[] {
  const fields: string[] = [];
  if (typeof input.protocolKey !== "string" || !KEY_RE.test(input.protocolKey)) fields.push("protocolKey");
  if (typeof input.title !== "string" || !input.title.trim()) fields.push("title");
  if (!MEASUREMENT_PROTOCOL_PURPOSES.includes(input.purpose as (typeof MEASUREMENT_PROTOCOL_PURPOSES)[number])) fields.push("purpose");
  if (input.objectives !== undefined && !Array.isArray(input.objectives)) fields.push("objectives");
  if (input.population !== undefined && !isPlainObject(input.population)) fields.push("population");
  fields.push(...validateMeasures(input.measures ?? []));
  if (input.assessmentVersions !== undefined && !Array.isArray(input.assessmentVersions)) fields.push("assessmentVersions");
  if (input.baselineWindow !== undefined && !isPlainObject(input.baselineWindow)) fields.push("baselineWindow");
  if (input.followUpWindows !== undefined && !Array.isArray(input.followUpWindows)) fields.push("followUpWindows");
  if (input.exposureDefinition !== undefined && !isPlainObject(input.exposureDefinition)) fields.push("exposureDefinition");
  if (input.missingDataRules !== undefined && !isPlainObject(input.missingDataRules)) fields.push("missingDataRules");
  if (input.analysisPlan !== undefined && !isPlainObject(input.analysisPlan)) fields.push("analysisPlan");
  if (input.governanceRefs !== undefined && !isPlainObject(input.governanceRefs)) fields.push("governanceRefs");
  if (input.invitationDenominatorKnown !== undefined && typeof input.invitationDenominatorKnown !== "boolean") {
    fields.push("invitationDenominatorKnown");
  }
  return fields;
}

/** Governance refs a research study must name before activation. */
export function governanceRefsIssues(p: Pick<ProtocolRow, "purpose" | "governanceRefs">): string[] {
  if (p.purpose !== "research_study") return [];
  const refs = isPlainObject(p.governanceRefs) ? p.governanceRefs : {};
  const issues: string[] = [];
  if (refs.consentPurpose !== "research_participation") issues.push("governanceRefs.consentPurpose");
  if (typeof refs.ethicsApprovalRef !== "string" || !refs.ethicsApprovalRef.trim()) issues.push("governanceRefs.ethicsApprovalRef");
  return issues;
}

export async function getProtocol(db: any, id: string): Promise<ProtocolRow | null> {
  const [row] = await db.select().from(measurementProtocols).where(eq(measurementProtocols.id, id)).limit(1);
  return row ?? null;
}

export async function findProtocolByKey(db: any, protocolKey: string): Promise<ProtocolRow | null> {
  const [row] = await db
    .select()
    .from(measurementProtocols)
    .where(eq(measurementProtocols.protocolKey, protocolKey))
    .limit(1);
  return row ?? null;
}

/** Idempotent on protocolKey: the original row replays with `replayed: true`. */
export async function createProtocol(
  db: any,
  input: CreateProtocolInput,
  actor: ProtocolActor,
): Promise<{ protocol: ProtocolRow; replayed: boolean }> {
  const fields = validateCreateInput(input);
  if (fields.length) throw invalid("protocol input is invalid", fields);
  const existing = await findProtocolByKey(db, input.protocolKey);
  if (existing) return { protocol: existing, replayed: true };
  const values = {
    protocolKey: input.protocolKey,
    tenantId: input.tenantId ?? null,
    title: input.title.trim(),
    purpose: input.purpose,
    status: "draft",
    version: 1,
    objectives: input.objectives ?? [],
    population: input.population ?? {},
    measures: input.measures ?? [],
    assessmentVersions: input.assessmentVersions ?? [],
    baselineWindow: input.baselineWindow ?? {},
    followUpWindows: input.followUpWindows ?? [],
    exposureDefinition: input.exposureDefinition ?? {},
    missingDataRules: input.missingDataRules ?? {},
    analysisPlan: input.analysisPlan ?? {},
    governanceRefs: input.governanceRefs ?? {},
    invitationDenominatorKnown: input.invitationDenominatorKnown ?? false,
    createdBy: actor.actorId,
  };
  const inserted = await db
    .insert(measurementProtocols)
    .values(values)
    .onConflictDoNothing({ target: measurementProtocols.protocolKey })
    .returning();
  if (inserted[0]) return { protocol: inserted[0], replayed: false };
  // Concurrent create with the same key: replay the winner.
  const winner = await findProtocolByKey(db, input.protocolKey);
  if (!winner) throw new MeasurementConflict("STALE_VERSION", "protocol changed concurrently");
  return { protocol: winner, replayed: true };
}

function assertVersion(current: ProtocolRow, expectedVersion: unknown) {
  if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion)) {
    throw invalid("expectedVersion is required", ["expectedVersion"]);
  }
  if (current.version !== expectedVersion) {
    throw new MeasurementConflict(
      "STALE_VERSION",
      `expected version ${expectedVersion}, protocol is at ${current.version}`,
    );
  }
}

/** Freeze the digest and move draft → active. */
export async function activateProtocol(
  db: any,
  id: string,
  expectedVersion: unknown,
  actor: ProtocolActor,
): Promise<ProtocolRow> {
  const current = await getProtocol(db, id);
  if (!current) throw notFound("PROTOCOL_NOT_FOUND", "protocol not found");
  assertVersion(current, expectedVersion);
  if (current.status !== "draft") {
    throw new MeasurementConflict("ILLEGAL_TRANSITION", `cannot activate a protocol in status ${current.status}`);
  }
  const issues = governanceRefsIssues(current);
  if (issues.length) {
    throw new MeasurementConflict(
      "GOVERNANCE_REFS_REQUIRED",
      "a research_study needs governanceRefs.consentPurpose = research_participation and an ethicsApprovalRef before activation",
      409,
      issues,
    );
  }
  const now = new Date();
  const [updated] = await db
    .update(measurementProtocols)
    .set({
      status: "active",
      version: current.version + 1,
      activatedDigest: protocolDigest(current),
      activatedAt: now,
      activatedBy: actor.actorId,
      updatedAt: now,
    })
    .where(and(eq(measurementProtocols.id, id), eq(measurementProtocols.version, current.version)))
    .returning();
  if (!updated) throw new MeasurementConflict("STALE_VERSION", "protocol changed concurrently");
  return updated;
}

export interface AmendmentChange {
  path: string;
  after: unknown;
}

const AMENDABLE_ROOTS = new Set<string>(PREDECLARED_FIELDS);

function getPath(root: unknown, segments: string[]): unknown {
  let cur: any = root;
  for (const s of segments) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[s];
  }
  return cur;
}

function setPath(root: any, segments: string[], value: unknown): any {
  if (segments.length === 0) return value;
  const [head, ...rest] = segments;
  const isIndex = /^\d+$/.test(head);
  const base = Array.isArray(root) ? [...root] : isPlainObject(root) ? { ...root } : isIndex ? [] : {};
  (base as any)[isIndex ? Number(head) : head] = setPath((base as any)[isIndex ? Number(head) : head], rest, value);
  return base;
}

/**
 * Apply a change list to the pre-declared content, returning the new
 * content and the auditable `[{ path, before, after }]` list.
 */
export function applyChanges(
  current: ProtocolRow,
  changes: AmendmentChange[],
): { next: Pick<ProtocolRow, PredeclaredField>; audit: Array<{ path: string; before: unknown; after: unknown }> } {
  const next: Record<string, unknown> = {};
  for (const f of PREDECLARED_FIELDS) next[f] = current[f];
  const audit: Array<{ path: string; before: unknown; after: unknown }> = [];
  const fields: string[] = [];
  changes.forEach((c, i) => {
    if (!isPlainObject(c) || typeof c.path !== "string" || !c.path) return void fields.push(`changes[${i}].path`);
    const segments = c.path.split(".").filter(Boolean);
    const root = segments[0];
    if (!root || !AMENDABLE_ROOTS.has(root) || segments.some((s) => s === "__proto__" || s === "constructor" || s === "prototype")) {
      return void fields.push(`changes[${i}].path`);
    }
    if (!("after" in c)) return void fields.push(`changes[${i}].after`);
    const before = getPath(next, segments);
    next[root] = setPath(next[root], segments.slice(1), c.after);
    audit.push({ path: c.path, before: before === undefined ? null : before, after: c.after });
  });
  if (fields.length) throw invalid("amendment changes are invalid", fields);
  const typed = next as Pick<ProtocolRow, PredeclaredField>;
  const post: string[] = [];
  if (typeof typed.title !== "string" || !typed.title.trim()) post.push("title");
  if (!MEASUREMENT_PROTOCOL_PURPOSES.includes(typed.purpose as (typeof MEASUREMENT_PROTOCOL_PURPOSES)[number])) post.push("purpose");
  post.push(...validateMeasures(typed.measures));
  if (typeof typed.invitationDenominatorKnown !== "boolean") post.push("invitationDenominatorKnown");
  if (post.length) throw invalid("amended protocol content is invalid", post);
  return { next: typed, audit };
}

/**
 * Post-activation change = amendment row + version bump + status `amended`.
 * A draft may also be amended (stays draft) so its content is never edited
 * in place either; a closed protocol refuses.
 */
export async function amendProtocol(
  db: any,
  id: string,
  input: { expectedVersion: unknown; changes: AmendmentChange[]; reason: string },
  actor: ProtocolActor,
): Promise<{ protocol: ProtocolRow; amendment: AmendmentRow }> {
  const current = await getProtocol(db, id);
  if (!current) throw notFound("PROTOCOL_NOT_FOUND", "protocol not found");
  assertVersion(current, input.expectedVersion);
  if (current.status === "closed") {
    throw new MeasurementConflict("ILLEGAL_TRANSITION", "a closed protocol cannot be amended");
  }
  if (!Array.isArray(input.changes) || input.changes.length === 0) throw invalid("changes[] is required", ["changes"]);
  if (typeof input.reason !== "string" || !input.reason.trim()) throw invalid("reason is required", ["reason"]);
  const { next, audit } = applyChanges(current, input.changes);
  const digestBefore = protocolDigest(current);
  const digestAfter = protocolDigest(next);
  const activated = current.status !== "draft";
  if (activated) {
    const issues = governanceRefsIssues(next);
    if (issues.length) {
      throw new MeasurementConflict(
        "GOVERNANCE_REFS_REQUIRED",
        "an active research_study must keep its governance refs",
        409,
        issues,
      );
    }
  }
  const now = new Date();
  return db.transaction(async (tx: any) => {
    const [updated] = await tx
      .update(measurementProtocols)
      .set({
        ...next,
        version: current.version + 1,
        status: activated ? "amended" : current.status,
        updatedAt: now,
      })
      .where(and(eq(measurementProtocols.id, id), eq(measurementProtocols.version, current.version)))
      .returning();
    if (!updated) throw new MeasurementConflict("STALE_VERSION", "protocol changed concurrently");
    const [amendment] = await tx
      .insert(measurementProtocolAmendments)
      .values({
        protocolId: id,
        fromVersion: current.version,
        toVersion: current.version + 1,
        changes: audit,
        reason: input.reason.trim(),
        actorId: actor.actorId,
        actorRole: actor.actorRole,
        digestBefore,
        digestAfter,
      })
      .returning();
    return { protocol: updated, amendment };
  });
}

export async function listAmendments(db: any, protocolId: string): Promise<AmendmentRow[]> {
  return db
    .select()
    .from(measurementProtocolAmendments)
    .where(eq(measurementProtocolAmendments.protocolId, protocolId))
    .orderBy(measurementProtocolAmendments.toVersion);
}

export function protocolMeasures(p: Pick<ProtocolRow, "measures">): ProtocolMeasure[] {
  return Array.isArray(p.measures) ? (p.measures as ProtocolMeasure[]) : [];
}
