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
  | { ok: true; text: string }
  | { ok: false; reason: "not_configured" | "invalid_url" | "unavailable" };

/** 30s bound on the provider round-trip. OCR_TIMEOUT_MS can only LOWER it
 * (test seam + latency-sensitive deploys) — never extend past 30s. */
function ocrTimeoutMs(): number {
  const raw = Number.parseInt(process.env.OCR_TIMEOUT_MS ?? "", 10);
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 30_000) : 30_000;
}

/** Validate the configured OCR endpoint against the allowlist. */
export function ocrEndpoint(): { ok: true; url: string } | { ok: false; reason: "not_configured" | "invalid_url" } {
  const raw = process.env.OCR_SVC_URL;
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

/** OCR the given bytes through the allowlisted provider. Never throws. */
export async function ocrExtractText(
  bytes: Buffer,
  mimeType: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OcrResult> {
  const endpoint = ocrEndpoint();
  if (!endpoint.ok) return { ok: false, reason: endpoint.reason };
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ocrTimeoutMs());
  try {
    const res = await fetchImpl(endpoint.url, {
      method: "POST",
      headers: {
        "content-type": mimeType || "application/octet-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: new Uint8Array(bytes),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const out = (await res.json()) as { text?: unknown };
    const text = typeof out.text === "string" ? out.text : "";
    return text.trim() ? { ok: true, text } : { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}
