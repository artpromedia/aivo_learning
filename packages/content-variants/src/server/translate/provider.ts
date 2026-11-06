/**
 * The translation provider interface (K-T2 step 2). Two implementations:
 * the ai-svc gateway (gateway-provider.ts) and a deterministic fake
 * (fake-provider.ts) used by tests and by the default dry run.
 */
import type { BackTranslateRequest, DraftRequest } from "./request.js";

export interface ProviderUsage {
  promptTokens: number;
  completionTokens: number;
  costCents: number;
}

export interface ProviderResult {
  /** Field path → text. A path the provider did not answer is absent. */
  texts: Record<string, string>;
  /** Recorded on the variant: `ai-svc:<route>` or `fake`. */
  provider: string;
  /** Recorded on the variant: an AIVO model family, the gateway's opaque `hosted`, or the fake's id. */
  model: string;
  route: "self-hosted" | "hosted-fallback" | "fake";
  /** The gateway's central routing receipt (null for the fake). */
  receiptId: string | null;
  usage: ProviderUsage;
}

export interface TranslationProvider {
  /** `fake` or `ai-svc-gateway`. */
  readonly id: string;
  /** True only for a provider that reaches a real model. */
  readonly live: boolean;
  draft(request: DraftRequest): Promise<ProviderResult>;
  backTranslate(request: BackTranslateRequest): Promise<ProviderResult>;
}

/**
 * The provider could not produce an answer (nothing to save; the fields
 * fail). `stopRun` marks a refusal every later call would meet too (a
 * budget refusal, bad credentials, a contract mismatch): the run stops
 * instead of repeating it.
 */
export class ProviderUnavailable extends Error {
  constructor(
    readonly reason: "provider_unavailable" | "route_not_allowed",
    detail: string,
    readonly usage: ProviderUsage = { promptTokens: 0, completionTokens: 0, costCents: 0 },
    readonly receiptId: string | null = null,
    readonly stopRun = false,
  ) {
    super(detail);
    this.name = "ProviderUnavailable";
  }
}

export const ZERO_USAGE: ProviderUsage = Object.freeze({ promptTokens: 0, completionTokens: 0, costCents: 0 });
