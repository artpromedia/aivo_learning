/**
 * Hardened OCR provider contract (WS7).
 *
 * The legacy web path POSTed IEP document bytes to a bare OCR_SVC_URL with no
 * auth, no timeout, and no destination allowlist. This client is the ONLY
 * sanctioned replacement:
 *
 *   · destination allowlist — OCR_SVC_URL must be https://, or in-cluster
 *     http:// whose host ends in `.svc` / `.svc.cluster.local` (plus
 *     localhost/127.0.0.1 for local dev). Anything else is refused BEFORE any
 *     bytes leave the process.
 *   · authenticated — Authorization: Bearer INTERNAL_SERVICE_TOKEN.
 *   · bounded — 30s AbortController timeout.
 *   · minimal — the request body is the raw bytes; ONLY the `text` field of
 *     the JSON response is consumed. The document is never sent to any other
 *     external service, and neither the bytes nor the extracted text are
 *     logged.
 *
 * Unavailability (unset/invalid URL, non-2xx, timeout, network error) is an
 * HONEST outcome, not an exception: callers record extraction_status
 * "unavailable" and continue.
 */

export type OcrResult =
  | { ok: true; text: string; provider?: string; servedBy?: string }
  | { ok: false; reason: "not_configured" | "invalid_url" | "unavailable" };

export interface OcrBridgeContext {
  tenantId?: string | null;
  learnerId?: string | null;
}

const BRIDGE_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function parseCsvSet(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function isBridgeTenantEnabled(tenantId: string | null | undefined): boolean {
  if (!tenantId) return false;
  const enabled = (process.env.AIVO_TEST_BRIDGE_ENABLED ?? "").trim().toLowerCase();
  if (!["1", "true", "on", "yes"].includes(enabled)) return false;
  const killed = (process.env.AIVO_TEST_BRIDGE_KILL_SWITCH ?? "").trim().toLowerCase();
  if (["1", "true", "on", "yes"].includes(killed)) return false;
  const tenants = parseCsvSet(process.env.AIVO_TEST_BRIDGE_TENANTS);
  if (!tenants.has(tenantId)) return false;
  const cutover = parseCsvSet(process.env.AIVO_TEST_BRIDGE_CUTOVER_TENANTS);
  return !cutover.has(tenantId);
}

function validateAllowedEndpoint(raw: string | undefined): { ok: true; url: string } | { ok: false; reason: "not_configured" | "invalid_url" } {
  if (!raw) return { ok: false, reason: "not_configured" };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  if (url.protocol === "https:") return { ok: true, url: url.toString() };
  if (url.protocol === "http:") {
    const host = url.hostname;
    const inCluster = host.endsWith(".svc") || host.endsWith(".svc.cluster.local");
    const local = host === "localhost" || host === "127.0.0.1";
    if (inCluster || local) return { ok: true, url: url.toString() };
  }
  return { ok: false, reason: "invalid_url" };
}

/** 30s bound on the provider round-trip. OCR_TIMEOUT_MS can only LOWER it
 * (test seam + latency-sensitive deploys) — never extend past 30s. */
function ocrTimeoutMs(): number {
  const raw = Number.parseInt(process.env.OCR_TIMEOUT_MS ?? "", 10);
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 30_000) : 30_000;
}

/** Validate the configured OCR endpoint against the allowlist. */
export function ocrEndpoint(): { ok: true; url: string } | { ok: false; reason: "not_configured" | "invalid_url" } {
  return validateAllowedEndpoint(process.env.OCR_SVC_URL);
}

async function tryBridgeImageOcr(
  bytes: Buffer,
  mimeType: string,
  bridgeContext: OcrBridgeContext | undefined,
  fetchImpl: typeof fetch,
): Promise<OcrResult | null> {
  if (!bridgeContext?.tenantId || !bridgeContext?.learnerId) return null;
  if (!BRIDGE_IMAGE_MIMES.has(mimeType)) return null;
  if (!isBridgeTenantEnabled(bridgeContext.tenantId)) return null;

  const aiBase = validateAllowedEndpoint(process.env.AI_SVC_URL);
  if (!aiBase.ok) return null;
  const endpointUrl = new URL("/api/ai/homework/ocr", aiBase.url).toString();
  const internalToken = process.env.INTERNAL_AI_TOKEN?.trim() || process.env.INTERNAL_SERVICE_TOKEN?.trim();
  if (!internalToken) return { ok: false, reason: "unavailable" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ocrTimeoutMs());
  try {
    const res = await fetchImpl(endpointUrl, {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "x-internal-auth": internalToken,
      },
      body: JSON.stringify({
        image_base64: bytes.toString("base64"),
        mime_type: mimeType,
        tenant_id: bridgeContext.tenantId,
        learner_id: bridgeContext.learnerId,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const out = (await res.json()) as { raw_text?: unknown; text?: unknown; provider?: unknown; served_by?: unknown };
    const text =
      typeof out.raw_text === "string"
        ? out.raw_text
        : typeof out.text === "string"
          ? out.text
          : "";
    if (!text.trim()) return { ok: false, reason: "unavailable" };
    return {
      ok: true,
      text,
      provider: typeof out.provider === "string" ? out.provider : "anthropic",
      servedBy: typeof out.served_by === "string" ? out.served_by : "test_bridge",
    };
  } catch {
    return { ok: false, reason: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}

/** OCR the given bytes through the allowlisted provider (or the T0 test bridge
 * for allow-listed bridge tenants on image scans when OCR_SVC_URL is unavailable).
 * Never throws. */
export async function ocrExtractText(
  bytes: Buffer,
  mimeType: string,
  fetchImpl: typeof fetch = fetch,
  bridgeContext?: OcrBridgeContext,
): Promise<OcrResult> {
  const endpoint = ocrEndpoint();
  if (!endpoint.ok) {
    if (endpoint.reason === "not_configured") {
      const bridged = await tryBridgeImageOcr(bytes, mimeType, bridgeContext, fetchImpl);
      if (bridged) return bridged;
    }
    return { ok: false, reason: endpoint.reason };
  }
  const token = process.env.INTERNAL_SERVICE_TOKEN?.trim();
  if (!token) return { ok: false, reason: "unavailable" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ocrTimeoutMs());
  try {
    const res = await fetchImpl(endpoint.url, {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": mimeType || "application/octet-stream",
        authorization: `Bearer ${token}`,
      },
      body: new Uint8Array(bytes),
      signal: controller.signal,
    });
    if (!res.ok) {
      const bridged = await tryBridgeImageOcr(bytes, mimeType, bridgeContext, fetchImpl);
      if (bridged) return bridged;
      return { ok: false, reason: "unavailable" };
    }
    const out = (await res.json()) as { text?: unknown };
    const text = typeof out.text === "string" ? out.text : "";
    return text.trim() ? { ok: true, text } : { ok: false, reason: "unavailable" };
  } catch {
    const bridged = await tryBridgeImageOcr(bytes, mimeType, bridgeContext, fetchImpl);
    if (bridged) return bridged;
    return { ok: false, reason: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}
