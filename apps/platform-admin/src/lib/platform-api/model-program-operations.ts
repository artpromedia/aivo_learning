import { createHash } from "node:crypto";
import {
  decidePlatformCapability,
  type PlatformActorClaims,
  type PlatformCapability,
  type PlatformDecision,
} from "@aivo/security/platform";

/**
 * C02 — the model-serving governance ALLOWLIST the platform-admin BFF
 * enforces before anything is proxied.
 *
 * Only the paths/methods below reach model-serving-svc through
 * `/api/bff/model-serving/**`. Every other model-serving path or verb —
 * deployment registration / promotion, rollback, the kill switch, the
 * runner protocol (claim / heartbeat / suspend / complete / fail), invoke,
 * PUT/PATCH/DELETE anywhere — is answered 404 `OPERATION_NOT_ALLOWED` and
 * never forwarded, so the console's projected `program.govern` token can
 * never be broadened into a promotion or kill-switch credential by a
 * hand-crafted request.
 *
 * Each allowed mutation names ONE operation id and ONE capability from the
 * canonical `@aivo/security` policy (PLATFORM_CAPABILITIES) and whether it
 * is a step-up-gated human decision (HIGH_RISK_OPERATIONS). The BFF decides
 * the capability with `decidePlatformCapability` over the VALIDATED session
 * (userId, role, permission bag) and mints the human delegation assertion
 * (`mintHumanDelegation`) for exactly that operation; model-serving-svc
 * (`human_delegation.py`) verifies the assertion and re-checks the role
 * against the same matrix. `tests/test_bff_governance_separation.py` in
 * the service pins this table against the Python OPERATIONS catalogue.
 *
 * Path patterns are matched on the segments AFTER `model-serving/` in the
 * BFF path (an optional leading `api/model-serving` is tolerated so both
 * console conventions resolve the same way). `*` matches exactly one
 * segment (an id); `**` matches one or more (dataset release ids contain
 * slashes: `family/dataset/version`).
 */

/** The per-request human delegation assertion travels in this header (minted
 *  by lib/auth/mint.ts `mintHumanDelegation`; verified by human_delegation.py). */
export const HUMAN_DELEGATION_HEADER = "x-aivo-human-delegation";

export type ModelProgramCapability =
  | "model_program.read"
  | "model_program.author"
  | "model_program.approve"
  | "model_program.qualify"
  | "model_program.operate"
  | "model_program.revoke";

export interface ModelProgramOperation {
  readonly operationId: string;
  readonly capability: ModelProgramCapability;
  /** A dated human decision: a fresh `x-step-up-token` (scope config:update)
   *  must be presented and is bound into the delegation (`sut`). */
  readonly stepUp: boolean;
}

interface MutationRule extends ModelProgramOperation {
  readonly method: "POST";
  readonly pattern: string;
}

/** Sentinel operation id for the campaign transition rule: the concrete
 *  operation is `model_program.campaign.transition.<toStatus>` decided from
 *  the request body (TRANSITION_OPERATIONS). */
export const CAMPAIGN_TRANSITION_PATTERN = "internal/model-program/campaigns/*/transition";

// prettier-ignore
export const MODEL_PROGRAM_MUTATIONS: readonly MutationRule[] = [
  { method: "POST", pattern: "internal/model-program/sources", operationId: "model_program.source.register", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/sources/*/grants", operationId: "model_program.source.grant", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/sources/*/revoke", operationId: "model_program.source.revoke", capability: "model_program.revoke", stepUp: true },
  { method: "POST", pattern: "internal/model-program/manifests", operationId: "model_program.manifest.create", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/manifests/*/build", operationId: "model_program.manifest.build", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/manifests/*/reports", operationId: "model_program.manifest.report", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/manifests/*/decision", operationId: "model_program.manifest.decide", capability: "model_program.approve", stepUp: true },
  { method: "POST", pattern: "internal/model-program/base-models", operationId: "model_program.base_model.register", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/base-models/*/evaluation", operationId: "model_program.base_model.evaluate", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/base-models/*/decision", operationId: "model_program.base_model.decide", capability: "model_program.approve", stepUp: true },
  { method: "POST", pattern: "internal/model-program/campaigns", operationId: "model_program.campaign.create", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/source-cards/import", operationId: "model_program.source_card.import", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/source-cards/refresh", operationId: "model_program.source_card.refresh", capability: "model_program.operate", stepUp: false },
  { method: "POST", pattern: "internal/model-program/source-cards/*/decide", operationId: "model_program.source_card.decide", capability: "model_program.approve", stepUp: true },
  { method: "POST", pattern: "internal/model-program/source-cards/*/revoke", operationId: "model_program.source_card.revoke", capability: "model_program.revoke", stepUp: true },
  { method: "POST", pattern: "internal/model-program/dataset-releases", operationId: "model_program.dataset_release.seed", capability: "model_program.author", stepUp: false },
  { method: "POST", pattern: "internal/model-program/dataset-releases/tombstone-source", operationId: "model_program.dataset_release.tombstone_source", capability: "model_program.revoke", stepUp: true },
  { method: "POST", pattern: "internal/model-program/dataset-releases/deletions", operationId: "model_program.dataset_release.deletions", capability: "model_program.revoke", stepUp: true },
  { method: "POST", pattern: "internal/model-program/dataset-releases/**/approvals", operationId: "model_program.dataset_release.approve", capability: "model_program.approve", stepUp: true },
  { method: "POST", pattern: "internal/model-program/dataset-releases/**/activate", operationId: "model_program.dataset_release.activate", capability: "model_program.operate", stepUp: false },
  { method: "POST", pattern: "internal/model-program/dataset-releases/**/rollback", operationId: "model_program.dataset_release.rollback", capability: "model_program.operate", stepUp: false },
  { method: "POST", pattern: "internal/model-program/dataset-releases/**/consumers", operationId: "model_program.dataset_release.consumer", capability: "model_program.author", stepUp: false },
];

/**
 * Campaign transitions the CONSOLE may request, by `body.toStatus`. Every
 * other target — the runner edges, and the ladder promotions registered /
 * shadow / production, which stay with the release process — is refused
 * here (the service catalogue knows them; the console is not allowlisted
 * for them). `staging` / `canary` cover the demotions canary → staging and
 * production → canary (and the binding-gated moves into those stages);
 * the service enforces the edge legality and the reason requirement.
 */
// prettier-ignore
export const TRANSITION_OPERATIONS: Readonly<Record<string, { capability: ModelProgramCapability; stepUp: boolean }>> = {
  approved: { capability: "model_program.approve", stepUp: true },
  qualified: { capability: "model_program.qualify", stepUp: true },
  rejected: { capability: "model_program.qualify", stepUp: true },
  queued: { capability: "model_program.operate", stepUp: false },
  cancelled: { capability: "model_program.operate", stepUp: false },
  staging: { capability: "model_program.operate", stepUp: false },
  canary: { capability: "model_program.operate", stepUp: false },
};

/** Read paths the console consumes (server.ts / intel.ts / readers.ts). */
export const MODEL_PROGRAM_READ_PREFIXES: readonly string[] = [
  "model-program",
  "deployments",
  "readiness",
  "capability-registry",
];

export type ResolvedModelServingOperation =
  | { kind: "read"; capability: "model_program.read"; segments: string[] }
  | { kind: "mutation"; operation: ModelProgramOperation; segments: string[] }
  | { kind: "denied"; reason: "OPERATION_NOT_ALLOWED"; detail?: string };

const API_PREFIX = ["api", "model-serving"];

/** Strip an optional leading `api/model-serving` and empty/dot segments. */
export function normalizeModelServingSegments(segments: readonly string[]): string[] {
  const clean = segments.filter((s) => s && s !== "." && s !== "..");
  if (clean.length >= 2 && clean[0] === API_PREFIX[0] && clean[1] === API_PREFIX[1]) {
    return clean.slice(2);
  }
  return clean;
}

/** `*` = exactly one segment; `**` = one or more segments. */
export function matchPattern(pattern: string, segments: readonly string[]): boolean {
  const parts = pattern.split("/");
  const walk = (pi: number, si: number): boolean => {
    if (pi === parts.length) return si === segments.length;
    const part = parts[pi];
    if (part === "**") {
      for (let take = 1; si + take <= segments.length; take += 1) {
        if (walk(pi + 1, si + take)) return true;
      }
      return false;
    }
    if (si >= segments.length) return false;
    if (part === "*" || part === segments[si]) return walk(pi + 1, si + 1);
    return false;
  };
  return walk(0, 0);
}

function readAllowed(segments: readonly string[]): boolean {
  return segments.length > 0 && MODEL_PROGRAM_READ_PREFIXES.includes(segments[0]);
}

/**
 * THE allowlist decision. `body` is the parsed JSON body (already read by
 * the route) — only the campaign transition rule consults it.
 */
export function resolveModelServingOperation(
  method: string,
  rawSegments: readonly string[],
  body: unknown,
): ResolvedModelServingOperation {
  const m = method.toUpperCase();
  const segments = normalizeModelServingSegments(rawSegments);
  if (m === "GET" || m === "HEAD") {
    if (readAllowed(segments)) return { kind: "read", capability: "model_program.read", segments };
    return { kind: "denied", reason: "OPERATION_NOT_ALLOWED" };
  }
  if (m !== "POST") return { kind: "denied", reason: "OPERATION_NOT_ALLOWED" };
  if (matchPattern(CAMPAIGN_TRANSITION_PATTERN, segments)) {
    const toStatus =
      body && typeof body === "object" && typeof (body as { toStatus?: unknown }).toStatus === "string"
        ? (body as { toStatus: string }).toStatus
        : null;
    const rule = toStatus ? TRANSITION_OPERATIONS[toStatus] : undefined;
    if (!toStatus || !rule) {
      return {
        kind: "denied",
        reason: "OPERATION_NOT_ALLOWED",
        detail: `campaign transition to ${JSON.stringify(toStatus)} is not a console operation`,
      };
    }
    return {
      kind: "mutation",
      segments,
      operation: {
        operationId: `model_program.campaign.transition.${toStatus}`,
        capability: rule.capability,
        stepUp: rule.stepUp,
      },
    };
  }
  for (const rule of MODEL_PROGRAM_MUTATIONS) {
    if (matchPattern(rule.pattern, segments)) {
      return {
        kind: "mutation",
        segments,
        operation: { operationId: rule.operationId, capability: rule.capability, stepUp: rule.stepUp },
      };
    }
  }
  return { kind: "denied", reason: "OPERATION_NOT_ALLOWED" };
}

/** The capability decision over the validated session — the canonical function. */
export function decideModelProgramOperation(
  claims: PlatformActorClaims,
  capability: PlatformCapability | ModelProgramCapability,
): PlatformDecision {
  return decidePlatformCapability(claims, capability);
}

/**
 * Canonical JSON — sorted object keys (by UTF-16 code unit, recursively),
 * compact separators, no whitespace. The BFF FORWARDS these exact bytes
 * upstream and hashes them into the delegation's `bh`; the service hashes
 * the raw bytes it receives, so both sides bind the same body without
 * re-serialising across languages.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeysDeep(v);
    }
    return out;
  }
  return value;
}

/** `sha256:<hex>` over bytes (or the UTF-8 encoding of a string). */
export function sha256Digest(input: Uint8Array | string): string {
  return `sha256:${createHash("sha256").update(input).digest("hex")}`;
}

/** `sha256:e3b0…` — the digest of an empty body. */
export const EMPTY_BODY_DIGEST = sha256Digest(new Uint8Array());
