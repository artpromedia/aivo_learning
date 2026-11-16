"use client";

/**
 * D01/CC-01 — browser-side client for integration-svc's provider registry
 * (via the platform BFF, PLATFORM_ADMIN enforced server-side). No fixtures:
 * a registry read that fails renders the failure, never an invented
 * catalog.
 */
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import type { Result } from "@/lib/platform-api/types";
import { withMutationReceipt } from "@/lib/platform-api/mutation-receipt";

export type ProviderLifecycle =
  | "DRAFT"
  | "NEEDS_CONFIGURATION"
  | "TEST_FAILED"
  | "VALIDATED"
  | "PUBLISHED"
  | "PAUSED"
  | "RETIRED";

export interface ProviderActiveSnapshot {
  version: number;
  publishedAt?: string | null;
  displayName?: string;
  capabilities: string[];
  requiredScopes: string[];
  approvedOrigins: string[];
  availability?: { mode: "all" | "selected"; tenantIds: string[] };
}

export interface ProviderVersionSummary {
  id: string;
  version: number;
  publishedBy?: string | null;
  publishedAt: string;
  capabilities: string[];
  requiredScopes: string[];
  approvedOrigins: string[];
}

export interface ProviderPreflight {
  providerId: string;
  canonicalId: string;
  lifecycle: ProviderLifecycle;
  currentVersion: number;
  publishedVersion: number | null;
  draftValidated: boolean;
  affectedConnections: number;
  connectionStatuses: Record<string, number>;
  pendingSyncJobs: number;
  scopeDelta: { added: string[]; removed: string[] };
  capabilityDelta: { added: string[]; removed: string[] };
  originsDelta: { added: string[]; removed: string[] };
  reauthorizationRequired: boolean;
}

export interface ProviderRow {
  id: string;
  canonicalId: string;
  displayName: string;
  adapterFamily: string;
  adapterVersion: string | null;
  authType: "oauth2" | "api_token" | "none";
  configSchema: Array<{ key: string; label?: string; kind: string; required?: boolean }>;
  capabilities: string[];
  requiredScopes: string[];
  approvedOrigins: string[];
  secretRefs: string[];
  secretRefsPresent?: boolean;
  secretRefsCount?: number;
  secretRefKeys?: string[];
  publishedVersion?: number | null;
  activeSnapshot?: ProviderActiveSnapshot | null;
  draftValidated?: boolean;
  draftHasUnpublishedChanges?: boolean;
  availability: { mode: "all" | "selected"; tenantIds: string[] };
  lifecycle: ProviderLifecycle;
  version: number;
  builtin: boolean;
  updatedAt: string;
}

export interface TestReceipt {
  id: string;
  version: number;
  outcome: "passed" | "failed";
  checks: Array<{ key: string; ok: boolean; detail: string }>;
  correlationId: string;
  ranAt: string;
}

function adaptProviderRow(provider: any): ProviderRow {
  const secretRefsPresent =
    typeof provider.secretRefsPresent === "boolean"
      ? provider.secretRefsPresent
      : Array.isArray(provider.secretRefs) && provider.secretRefs.length > 0;
  const secretRefsCount =
    typeof provider.secretRefsCount === "number"
      ? provider.secretRefsCount
      : Array.isArray(provider.secretRefs)
        ? provider.secretRefs.length
        : secretRefsPresent
          ? 1
          : 0;
  return {
    ...provider,
    secretRefsPresent,
    secretRefsCount,
    secretRefKeys: Array.isArray(provider.secretRefKeys) ? provider.secretRefKeys.map(String) : [],
    secretRefs: [],
  };
}

export const listProviders = (): Promise<Result<ProviderRow[]>> =>
  bffGet<ProviderRow[]>(
    "integration/api/platform/providers",
    () => null,
    (w: any) => (w?.providers ?? []).map(adaptProviderRow),
  );

export const getProvider = (
  id: string,
): Promise<Result<{ provider: ProviderRow; receipts: TestReceipt[]; versions?: ProviderVersionSummary[] }>> =>
  bffGet(
    `integration/api/platform/providers/${encodeURIComponent(id)}`,
    () => ({ provider: null as never, receipts: [], versions: [] }),
    (w: any) => ({
      provider: w?.provider ? adaptProviderRow(w.provider) : (null as never),
      receipts: w?.receipts ?? [],
      versions: Array.isArray(w?.versions) ? w.versions : [],
    }),
  );

export const preflightProvider = (id: string): Promise<Result<ProviderPreflight>> =>
  bffGet<ProviderPreflight>(
    `integration/api/platform/providers/${encodeURIComponent(id)}/preflight`,
    () => null,
  );

export const createProvider = async (input: {
  canonicalId: string;
  displayName: string;
  adapterFamily: string;
  authType?: string;
  reason?: string;
  reference?: string;
}, stepUpToken?: string, idempotencyKey?: string) =>
  withMutationReceipt(await bffMutate<{ provider: ProviderRow; receipt?: unknown }>("POST", "integration/api/platform/providers", input, stepUpToken, { idempotencyKey }));

export const patchProvider = (id: string, patch: Record<string, unknown> & { version: number }) =>
  bffMutate<{ provider: ProviderRow; currentVersion?: number }>("PATCH", `integration/api/platform/providers/${encodeURIComponent(id)}`, patch);

export const testProvider = (id: string) =>
  bffMutate<{ receipt: TestReceipt; lifecycle: ProviderLifecycle; mode?: string; connectivityProbed?: boolean }>(
    "POST",
    `integration/api/platform/providers/${encodeURIComponent(id)}/test`,
  );

export const publishProvider = async (id: string, stepUpToken?: string, idempotencyKey?: string, input?: { reason?: string; reference?: string }) =>
  withMutationReceipt(await bffMutate<{ provider: ProviderRow; receipt?: unknown; affectedConnections: number; scopeDelta: { added: string[]; removed: string[] } }>(
    "POST",
    `integration/api/platform/providers/${encodeURIComponent(id)}/publish`,
    input,
    stepUpToken,
    { idempotencyKey },
  ));

export const rollbackProvider = async (
  id: string,
  input: { targetVersion: number; reason?: string; reference?: string },
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  withMutationReceipt(
    await bffMutate<{ provider: ProviderRow; receipt?: unknown; rolledBackToVersion: number; affectedConnections: number }>(
      "POST",
      `integration/api/platform/providers/${encodeURIComponent(id)}/rollback`,
      input,
      stepUpToken,
      { idempotencyKey },
    ),
  );

export const transitionProvider = (id: string, action: "pause" | "resume" | "retire") =>
  bffMutate<{ provider: ProviderRow; affectedConnections: number }>(
    "POST",
    `integration/api/platform/providers/${encodeURIComponent(id)}/${action}`,
  );

export const LIFECYCLE_META: Record<ProviderLifecycle, { label: string; tone: "ok" | "neutral" | "danger" }> = {
  DRAFT: { label: "draft", tone: "neutral" },
  NEEDS_CONFIGURATION: { label: "needsConfiguration", tone: "neutral" },
  TEST_FAILED: { label: "testFailed", tone: "danger" },
  VALIDATED: { label: "validated", tone: "ok" },
  PUBLISHED: { label: "published", tone: "ok" },
  PAUSED: { label: "paused", tone: "neutral" },
  RETIRED: { label: "retired", tone: "neutral" },
};
