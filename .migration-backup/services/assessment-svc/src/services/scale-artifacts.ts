/**
 * Pinned calibration (scale) artifacts — the ONLY way a baseline measurement
 * may back a reporting-scale claim (implementation contract §1.4, §5.8).
 *
 * An operator pins artifacts by env, never by "whatever is newest in the
 * table":
 *
 *   AIVO_SCALE_ARTIFACT_PINS="<key>@<version>#sha256:<hex64>[,<key>@<version>#sha256:<hex64>…]"
 *
 * For each pin the loader reads the immutable `measurement_scale_artifacts`
 * row, rebuilds the artifact from its stored `document`, RECOMPUTES the
 * digest (never trusts the stored one) and requires it to equal both the
 * stored digest and the pin, then validates it with @aivo/scoring
 * `validateScaleArtifact`. Production / staging (NODE_ENV) refuse a
 * `test_only`, unapproved, withdrawn, expired or mismatched artifact.
 *
 * FAIL CLOSED, never crash: a malformed pin, a missing row, a refused
 * artifact, two pins for one subject, or an unreadable table leaves that
 * subject WITHOUT an artifact — its claims degrade to the policy band
 * (`no_artifact`) and the baseline finalizes as it always has. Refusals are
 * reported by pin and reason code only (configuration, never learner data).
 *
 * Cached per process, keyed by the pin string and the environment class: a
 * pin change or a withdrawal takes effect on the next deploy / restart (the
 * same lifecycle as the env pin itself). EXPIRY is not frozen by the cache:
 * every claim re-checks the artifact's validity window against the
 * finalize's own clock (@aivo/scoring `isArtifactApplicable`), so an artifact
 * that expires while the process runs stops backing claims at that instant.
 * ACTIVATION is not frozen either: a pin refused only because its artifact's
 * `validFrom` is still ahead (`not_yet_valid`) is cached only until that
 * instant — the first load at or after it re-reads and re-validates the pin,
 * so a pin deployed ahead of its window starts backing claims when the window
 * opens, without a restart. A load that could not read the table is NOT
 * cached, so a transient database error at boot does not disable calibration
 * for the life of the process.
 */
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { measurementScaleArtifacts } from "@aivo/db";
import { validateScaleArtifact, type ValidatedScaleArtifact } from "@aivo/scoring";

export const SCALE_ARTIFACT_PINS_ENV = "AIVO_SCALE_ARTIFACT_PINS";

const PIN_RE = /^([^@#\s]+)@([^@#\s]+)#(sha256:[0-9a-f]{64})$/;

export interface ScaleArtifactPin {
  /** The pin exactly as configured (config, safe to log). */
  raw: string;
  key: string;
  version: string;
  digest: string;
}

/** Split the env value into well-formed pins and malformed entries. */
export function parseScaleArtifactPins(raw: string | undefined | null): {
  pins: ScaleArtifactPin[];
  malformed: string[];
} {
  const pins: ScaleArtifactPin[] = [];
  const malformed: string[] = [];
  for (const entry of (raw ?? "").split(",")) {
    const trimmed = entry.trim();
    if (trimmed.length === 0) continue;
    const m = PIN_RE.exec(trimmed);
    if (!m) malformed.push(trimmed);
    else pins.push({ raw: trimmed, key: m[1]!, version: m[2]!, digest: m[3]! });
  }
  return { pins, malformed };
}

export interface PinnedScaleArtifacts {
  /** Validated artifacts by canonical subject key — what claims may use. */
  bySubject: ReadonlyMap<string, ValidatedScaleArtifact>;
  /** Pins that loaded (config identifiers only). */
  loaded: Array<{ pin: string; subjectKey: string; scope: string; artifactId: string }>;
  /** Pins refused, with machine reason codes (validator errors included). */
  refused: Array<{ pin: string; reasons: string[] }>;
  /** Production / staging rules applied. */
  production: boolean;
}

type EnvLike = Readonly<Record<string, string | undefined>>;

function isProductionEnv(env: EnvLike): boolean {
  return env.NODE_ENV === "production" || env.NODE_ENV === "staging";
}

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

interface CacheEntry {
  result: Promise<PinnedScaleArtifacts>;
  /**
   * The earliest `validFrom` of a pin refused as `not_yet_valid` — the cached
   * refusal goes stale at that instant. Null: nothing activates later.
   */
  revalidateAt: number | null;
}

const cache = new Map<string, CacheEntry>();

/** Drop the per-process cache (tests that change the pins or the table). */
export function resetPinnedScaleArtifactsCache(): void {
  cache.clear();
}

/**
 * The pinned, validated artifacts for this process (cached — see the module
 * note). Never throws: every failure is a refusal and the subject falls back
 * to band output.
 */
export function loadPinnedScaleArtifacts(
  db: any,
  env: EnvLike = process.env,
  opts: { now?: Date } = {},
): Promise<PinnedScaleArtifacts> {
  const raw = env[SCALE_ARTIFACT_PINS_ENV] ?? "";
  const production = isProductionEnv(env);
  const cacheKey = `${production ? "prod" : "nonprod"}|${raw}`;
  const now = opts.now ?? new Date();
  const hit = cache.get(cacheKey);
  if (hit && (hit.revalidateAt === null || now.getTime() < hit.revalidateAt)) return hit.result;
  const entry = { revalidateAt: null } as CacheEntry;
  entry.result = loadUncached(db, raw, production, now).then(({ result, activatesAt }) => {
    // A table that could not be read is retried on the next call.
    if (result.refused.some((r) => r.reasons.includes("artifact_table_unreadable"))) {
      if (cache.get(cacheKey) === entry) cache.delete(cacheKey);
    }
    entry.revalidateAt = activatesAt;
    return result;
  });
  cache.set(cacheKey, entry);
  return entry.result;
}

async function loadUncached(
  db: any,
  raw: string,
  production: boolean,
  now: Date,
): Promise<{ result: PinnedScaleArtifacts; activatesAt: number | null }> {
  const { pins, malformed } = parseScaleArtifactPins(raw);
  let activatesAt: number | null = null;
  const refused: PinnedScaleArtifacts["refused"] = malformed.map((pin) => ({ pin, reasons: ["malformed_pin"] }));
  const accepted: Array<{ pin: ScaleArtifactPin; artifact: ValidatedScaleArtifact }> = [];

  for (const pin of pins) {
    let row: any;
    try {
      [row] = await db
        .select()
        .from(measurementScaleArtifacts)
        .where(and(eq(measurementScaleArtifacts.artifactKey, pin.key), eq(measurementScaleArtifacts.version, pin.version)))
        .limit(1);
    } catch {
      refused.push({ pin: pin.raw, reasons: ["artifact_table_unreadable"] });
      continue;
    }
    if (!row) {
      refused.push({ pin: pin.raw, reasons: ["artifact_not_found"] });
      continue;
    }
    const document = row.document && typeof row.document === "object" ? (row.document as Record<string, unknown>) : {};
    // The artifact as the validator expects it: the digest-covered document,
    // plus the stored digest and the (mutable) withdrawal facts. The
    // validator recomputes the digest from the document and refuses a
    // mismatch with the stored one; the pin must name that same digest.
    const candidate = {
      ...document,
      digest: String(row.digest ?? "").trim(),
      withdrawnAt: iso(row.withdrawnAt),
      withdrawnReason: row.withdrawnReason ?? null,
    };
    const reasons: string[] = [];
    if (candidate.digest !== pin.digest) reasons.push("pin_digest_mismatch");
    const validation = validateScaleArtifact(candidate, { now, production, sha256Hex });
    if (!validation.ok) reasons.push(...validation.errors);
    if (reasons.includes("not_yet_valid")) {
      const from = Date.parse(String(document.validFrom ?? ""));
      if (Number.isFinite(from)) activatesAt = activatesAt === null ? from : Math.min(activatesAt, from);
    }
    if (reasons.length > 0) {
      refused.push({ pin: pin.raw, reasons });
      continue;
    }
    accepted.push({ pin, artifact: (validation as { ok: true; artifact: ValidatedScaleArtifact }).artifact });
  }

  // One artifact per subject: two pins for the same subject are ambiguous,
  // so neither is used (fail closed rather than pick one).
  const perSubject = new Map<string, number>();
  for (const { artifact } of accepted) perSubject.set(artifact.subjectKey, (perSubject.get(artifact.subjectKey) ?? 0) + 1);
  const bySubject = new Map<string, ValidatedScaleArtifact>();
  const loaded: PinnedScaleArtifacts["loaded"] = [];
  for (const { pin, artifact } of accepted) {
    if ((perSubject.get(artifact.subjectKey) ?? 0) > 1) {
      refused.push({ pin: pin.raw, reasons: ["ambiguous_subject_pin"] });
      continue;
    }
    bySubject.set(artifact.subjectKey, artifact);
    loaded.push({ pin: pin.raw, subjectKey: artifact.subjectKey, scope: artifact.scope, artifactId: artifact.artifactId });
  }
  return { result: { bySubject, loaded, refused, production }, activatesAt };
}

/** One boot log line's payload: pins and reason codes only, never learner data. */
export function scaleArtifactBootSummary(p: PinnedScaleArtifacts): Record<string, unknown> {
  return {
    production: p.production,
    loaded: p.loaded.map((l) => `${l.pin} (${l.subjectKey}, ${l.scope})`),
    refused: p.refused.map((r) => `${r.pin}: ${r.reasons.join(",")}`),
  };
}
