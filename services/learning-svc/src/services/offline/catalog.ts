/**
 * E4 package catalog (offline-package/v1): validation, asset digests,
 * readiness and immutable versions.
 *
 * A package is an immutable (packageKey, version): its SERVER stage plan
 * keeps the answer keys the existing completion validator re-grades against;
 * the DEVICE receives the redacted plan as the `lesson` asset (canonical JSON
 * bytes, so its sha256 is stable). The content version is the same cv1 digest
 * over the served beats that F1 recall/quarantine uses.
 */
import { createHash } from "node:crypto";
import {
  DEFAULT_OFFLINE_VALIDITY_POLICY,
  OFFLINE_ASSET_KINDS,
  OFFLINE_SUPPORTED_INTERACTIONS,
  evaluatePackageReadiness,
  type OfflineAsset,
} from "@aivo/aivo-intelligence-contracts";
import { auditLearnerVisibleStrings, expandedExplainerScriptSchema, explainerScriptSchema } from "@aivo/lesson-media";
import { redactStagePlanForClient } from "../stageplan-builder.js";
import { servedContentVersion } from "../mastery-observation-contract.js";
import { canonicalJson } from "./signing.js";

export const MAX_ASSET_BYTES = 5 * 1024 * 1024;
export const LESSON_ASSET_ID = "lesson";

export interface PackageInputAsset {
  assetId: string;
  kind: string;
  mime: string;
  required: boolean;
  servesAccessModes: string[];
  language: string | null;
  content: Buffer;
}

export interface NormalizedPackageInput {
  tenantId: string | null;
  packageKey: string;
  version: number;
  title: string;
  subjectKey: string;
  objectiveRefs: Array<{ ref: string; label: string }>;
  languages: string[];
  accessModes: string[];
  supportedInteractions: string[];
  localFeedback: "practice_only" | "none";
  stagePlan: { beats: Array<Record<string, unknown> & { id: string }>; [k: string]: unknown };
  assets: PackageInputAsset[];
  validDays: number;
  maxOfflineHours: number;
  reviewStatus: "reviewed" | "draft_pending_review";
}

const KEY_RE = /^[a-z0-9][a-z0-9._-]{2,80}$/;
const ASSET_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const MODE_RE = /^[a-z][a-z0-9_]{1,39}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function strings(value: unknown, re: RegExp, max: number): string[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string" || !re.test(v)) return null;
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

/** An offline storyboard is optional and must never expose an item the offline player would grade. */
function offlineStoryboardLanguage(content: Buffer): string | null {
  let payload: unknown;
  try {
    payload = JSON.parse(content.toString("utf8"));
  } catch {
    return null;
  }
  const quick = explainerScriptSchema.safeParse(payload);
  const expanded = quick.success ? null : expandedExplainerScriptSchema.safeParse(payload);
  const script = quick.success ? quick.data : expanded?.success ? expanded.data : null;
  if (!script || script.scenes.some((scene) => scene.narratedStepId) ||
      (expanded?.success && expanded.data.narratedStepIds.length > 0)) return null;
  const { scenes, transcript, keyIdeas, vocabulary, lessonTitle, objective } = script;
  return auditLearnerVisibleStrings({ scenes, transcript, keyIdeas, vocabulary, lessonTitle, objective }).length === 0
    ? script.locale
    : null;
}

/** Strict validation; returns field errors instead of guessing. */
export function normalizePackageInput(body: unknown): { ok: true; value: NormalizedPackageInput } | { ok: false; fields: string[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  const fields: string[] = [];
  const tenantId = b.tenantId === undefined || b.tenantId === null ? null : typeof b.tenantId === "string" && UUID_RE.test(b.tenantId) ? b.tenantId : (fields.push("tenantId"), null);
  if (typeof b.packageKey !== "string" || !KEY_RE.test(b.packageKey)) fields.push("packageKey");
  if (!Number.isInteger(b.version) || (b.version as number) < 1 || (b.version as number) > 100_000) fields.push("version");
  if (typeof b.title !== "string" || !b.title.trim() || b.title.length > 160) fields.push("title");
  if (typeof b.subjectKey !== "string" || !/^[a-z][a-z0-9_-]{1,40}$/.test(b.subjectKey)) fields.push("subjectKey");
  const objectiveRefs: Array<{ ref: string; label: string }> = [];
  if (!Array.isArray(b.objectiveRefs) || b.objectiveRefs.length > 20) fields.push("objectiveRefs");
  else
    for (const o of b.objectiveRefs as unknown[]) {
      const r = o as { ref?: unknown; label?: unknown };
      if (typeof r?.ref !== "string" || !r.ref || r.ref.length > 128 || typeof r.label !== "string" || !r.label || r.label.length > 200) {
        fields.push("objectiveRefs");
        break;
      }
      objectiveRefs.push({ ref: r.ref, label: r.label });
    }
  const languages = strings(b.languages, LANG_RE, 10);
  if (!languages) fields.push("languages");
  const accessModes = strings(b.accessModes, MODE_RE, 12);
  if (!accessModes) fields.push("accessModes");
  const supported = strings(b.supportedInteractions, MODE_RE, OFFLINE_SUPPORTED_INTERACTIONS.length);
  if (!supported || supported.some((s) => !(OFFLINE_SUPPORTED_INTERACTIONS as readonly string[]).includes(s))) fields.push("supportedInteractions");
  if (b.localFeedback !== "practice_only" && b.localFeedback !== "none") fields.push("localFeedback");
  const plan = b.stagePlan as { beats?: unknown } | undefined;
  const beats = Array.isArray(plan?.beats) ? (plan!.beats as unknown[]) : null;
  if (!plan || typeof plan !== "object" || !beats || beats.length === 0 || beats.length > 100) fields.push("stagePlan");
  else {
    const ids = new Set<string>();
    for (const beat of beats) {
      const id = (beat as { id?: unknown })?.id;
      if (typeof id !== "string" || !id || id.length > 80 || ids.has(id)) {
        fields.push("stagePlan.beats");
        break;
      }
      ids.add(id);
    }
  }
  const assets: PackageInputAsset[] = [];
  if (!Array.isArray(b.assets) || b.assets.length > 40) fields.push("assets");
  else
    for (const raw of b.assets as unknown[]) {
      const a = raw as Record<string, unknown>;
      const kind = a?.kind;
      if (
        typeof a?.assetId !== "string" ||
        !ASSET_ID_RE.test(a.assetId) ||
        a.assetId === LESSON_ASSET_ID ||
        assets.some((x) => x.assetId === a.assetId) ||
        typeof kind !== "string" ||
        kind === "lesson_json" ||
        !(OFFLINE_ASSET_KINDS as readonly string[]).includes(kind) ||
        typeof a.mime !== "string" ||
        !/^[a-z]+\/[a-z0-9.+-]+$/.test(a.mime) ||
        typeof a.required !== "boolean" ||
        typeof a.contentBase64 !== "string"
      ) {
        fields.push("assets");
        break;
      }
      const modes = strings(a.servesAccessModes ?? [], MODE_RE, 12);
      let language = a.language === undefined || a.language === null ? null : typeof a.language === "string" && LANG_RE.test(a.language) ? a.language : undefined;
      const content = Buffer.from(a.contentBase64, "base64");
      if (!modes || language === undefined || content.length === 0 || content.length > MAX_ASSET_BYTES) {
        fields.push(content.length > MAX_ASSET_BYTES ? "assets.size" : "assets");
        break;
      }
      if (kind === "explainer") {
        const narrationLanguage = offlineStoryboardLanguage(content);
        if (!narrationLanguage || a.mime !== "application/json" || a.required || modes.length > 0 ||
            (language && language.toLowerCase() !== narrationLanguage.toLowerCase())) {
          fields.push("assets.explainer");
          break;
        }
        language = narrationLanguage;
      }
      assets.push({ assetId: a.assetId, kind, mime: a.mime, required: a.required, servesAccessModes: modes, language, content });
    }
  const validDays = b.validDays ?? DEFAULT_OFFLINE_VALIDITY_POLICY.validDays;
  const maxOfflineHours = b.maxOfflineHours ?? DEFAULT_OFFLINE_VALIDITY_POLICY.maxOfflineHours;
  if (!Number.isInteger(validDays) || (validDays as number) < 1 || (validDays as number) > 60) fields.push("validDays");
  if (!Number.isInteger(maxOfflineHours) || (maxOfflineHours as number) < 1 || (maxOfflineHours as number) > 336) fields.push("maxOfflineHours");
  if (b.reviewStatus !== "reviewed" && b.reviewStatus !== "draft_pending_review") fields.push("reviewStatus");
  if (fields.length) return { ok: false, fields: [...new Set(fields)] };
  return {
    ok: true,
    value: {
      tenantId,
      packageKey: b.packageKey as string,
      version: b.version as number,
      title: (b.title as string).trim(),
      subjectKey: b.subjectKey as string,
      objectiveRefs,
      languages: languages!,
      accessModes: accessModes!,
      supportedInteractions: supported!,
      localFeedback: b.localFeedback as "practice_only" | "none",
      stagePlan: plan as NormalizedPackageInput["stagePlan"],
      assets,
      validDays: validDays as number,
      maxOfflineHours: maxOfflineHours as number,
      reviewStatus: b.reviewStatus as "reviewed" | "draft_pending_review",
    },
  };
}

export function sha256(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

export interface BuiltPackage {
  clientStagePlan: Record<string, unknown>;
  contentVersion: string;
  assets: Array<OfflineAsset & { content: Buffer }>;
  totalBytes: number;
  readiness: { ready: boolean; missing: string[] };
  /** Digest of every immutable field: a re-POST with a different body is refused. */
  bodyDigest: string;
}

export function buildPackage(input: NormalizedPackageInput): BuiltPackage {
  const clientStagePlan = redactStagePlanForClient(input.stagePlan) as Record<string, unknown>;
  const contentVersion = servedContentVersion(input.stagePlan.beats as unknown[]);
  const lessonBytes = Buffer.from(canonicalJson(clientStagePlan), "utf8");
  const assets: Array<OfflineAsset & { content: Buffer }> = [
    {
      assetId: LESSON_ASSET_ID,
      kind: "lesson_json",
      mime: "application/json",
      bytes: lessonBytes.length,
      sha256: sha256(lessonBytes),
      required: true,
      servesAccessModes: ["standard"],
      language: null,
      content: lessonBytes,
    },
    ...input.assets.map((a) => ({
      assetId: a.assetId,
      kind: a.kind as OfflineAsset["kind"],
      mime: a.mime,
      bytes: a.content.length,
      sha256: sha256(a.content),
      required: a.required,
      servesAccessModes: a.servesAccessModes,
      language: a.language,
      content: a.content,
    })),
  ];
  const readiness = evaluatePackageReadiness({
    accessModes: input.accessModes,
    languages: input.languages,
    assets,
    contentVersion,
    objectives: input.objectiveRefs,
  });
  return {
    clientStagePlan,
    contentVersion,
    assets,
    totalBytes: assets.reduce((n, a) => n + a.bytes, 0),
    readiness,
    bodyDigest: immutableDigest({
      tenantId: input.tenantId,
      title: input.title,
      subjectKey: input.subjectKey,
      objectiveRefs: input.objectiveRefs,
      languages: input.languages,
      accessModes: input.accessModes,
      supportedInteractions: input.supportedInteractions,
      localFeedback: input.localFeedback,
      serverStagePlan: input.stagePlan,
      assets: [...assets].sort(assetOrder).map(({ content: _c, ...meta }) => meta),
      validDays: input.validDays,
      maxOfflineHours: input.maxOfflineHours,
      reviewStatus: input.reviewStatus,
    }),
  };
}

/** Lesson first, then by asset id — the one order digests and manifests use. */
export function assetOrder(a: { assetId: string }, b: { assetId: string }): number {
  if (a.assetId === LESSON_ASSET_ID) return -1;
  if (b.assetId === LESSON_ASSET_ID) return 1;
  return a.assetId < b.assetId ? -1 : a.assetId > b.assetId ? 1 : 0;
}

export function immutableDigest(fields: Record<string, unknown>): string {
  return sha256(canonicalJson(fields));
}

/** The same digest recomputed from a stored package + its asset rows. */
export function storedPackageDigest(pkg: any, assetRows: any[]): string {
  const assets = [...assetRows]
    .sort(assetOrder)
    .map((a) => ({
      assetId: a.assetId,
      kind: a.kind,
      mime: a.mime,
      bytes: a.byteSize,
      sha256: a.sha256,
      required: a.required,
      servesAccessModes: a.servesAccessModes ?? [],
      language: a.language ?? null,
    }));
  return immutableDigest({
    tenantId: pkg.tenantId ?? null,
    title: pkg.title,
    subjectKey: pkg.subjectKey,
    objectiveRefs: pkg.objectiveRefs,
    languages: pkg.languages,
    accessModes: pkg.accessModes,
    supportedInteractions: pkg.supportedInteractions,
    localFeedback: pkg.localFeedback,
    serverStagePlan: pkg.serverStagePlan,
    assets,
    validDays: pkg.validDays,
    maxOfflineHours: pkg.maxOfflineHours,
    reviewStatus: pkg.reviewStatus,
  });
}

/** Manifest asset list from stored rows (assetOrder). */
export function manifestAssets(assetRows: any[]): OfflineAsset[] {
  return [...assetRows]
    .sort(assetOrder)
    .map((a) => ({
      assetId: a.assetId,
      kind: a.kind,
      mime: a.mime,
      bytes: a.byteSize,
      sha256: a.sha256,
      required: a.required,
      servesAccessModes: a.servesAccessModes ?? [],
      language: a.language ?? null,
    }));
}
