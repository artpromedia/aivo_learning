/**
 * Connector outbound-URL guard (G-017). Every tenant-supplied instance URL
 * (Canvas, PowerSchool) is checked before a credential is sent to it: https
 * only, no userinfo, not a cluster-internal name, and every resolved address
 * public. See @aivo/security/outbound-url.
 */
import {
  assertSafeOutboundUrl,
  UnsafeOutboundUrlError,
  type OutboundLookup,
} from "@aivo/security/outbound-url";

let lookupOverride: OutboundLookup | undefined;

/** Tests only: replace DNS resolution (the vitest setup installs a fake resolver). */
export function setConnectorLookupForTests(lookup: OutboundLookup | undefined): void {
  lookupOverride = lookup;
}

export async function assertSafeConnectorUrl(url: string): Promise<URL> {
  return assertSafeOutboundUrl(url, { requireHttps: true, lookup: lookupOverride });
}

/** Resolves to null when safe, else the rejection code. */
export async function connectorUrlRejection(url: string): Promise<string | null> {
  try {
    await assertSafeConnectorUrl(url);
    return null;
  } catch (err) {
    return err instanceof UnsafeOutboundUrlError ? err.code : "invalid_url";
  }
}
