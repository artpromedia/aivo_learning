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

export const listProviders = (): Promise<Result<ProviderRow[]>> =>
  bffGet<ProviderRow[]>(
    "integration/api/platform/providers",
    () => [],
    (w: any) => w?.providers ?? [],
  );

export const getProvider = (id: string): Promise<Result<{ provider: ProviderRow; receipts: TestReceipt[] }>> =>
  bffGet(
    `integration/api/platform/providers/${encodeURIComponent(id)}`,
    () => ({ provider: null as never, receipts: [] }),
    (w: any) => ({ provider: w?.provider, receipts: w?.receipts ?? [] }),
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
  bffMutate<{ provider: ProviderRow }>("PATCH", `integration/api/platform/providers/${encodeURIComponent(id)}`, patch);

export const testProvider = (id: string) =>
  bffMutate<{ receipt: TestReceipt; lifecycle: ProviderLifecycle }>(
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

export const transitionProvider = (id: string, action: "pause" | "resume" | "retire") =>
  bffMutate<{ provider: ProviderRow; affectedConnections: number }>(
    "POST",
    `integration/api/platform/providers/${encodeURIComponent(id)}/${action}`,
  );

export const LIFECYCLE_META: Record<ProviderLifecycle, { glyph: string; label: string; tone: "ok" | "neutral" | "danger" }> = {
  DRAFT: { glyph: "○", label: "Draft", tone: "neutral" },
  NEEDS_CONFIGURATION: { glyph: "◐", label: "Needs configuration", tone: "neutral" },
  TEST_FAILED: { glyph: "⚠", label: "Test failed", tone: "danger" },
  VALIDATED: { glyph: "●", label: "Validated", tone: "ok" },
  PUBLISHED: { glyph: "✓", label: "Published", tone: "ok" },
  PAUSED: { glyph: "◐", label: "Paused", tone: "neutral" },
  RETIRED: { glyph: "○", label: "Retired", tone: "neutral" },
};
