/**
 * SSRF-hardened authority fetcher — the ONLY network capability connectors
 * receive. Everything is default-deny:
 *
 *   * HTTPS only (plain HTTP exists solely behind an explicit test override
 *     that refuses to construct in production/staging);
 *   * exact hostname allowlist per source (no wildcards);
 *   * every DNS answer is policy-checked (loopback, link-local incl. cloud
 *     metadata, RFC1918, CGNAT, reserved, multicast, v4-mapped/NAT64
 *     embeddings — see ip-policy.ts) and a single blocked answer fails the
 *     whole fetch;
 *   * DNS rebinding is structurally prevented: the socket connects to the
 *     exact validated address (pinned via the socket-level `lookup` seam)
 *     while TLS SNI + Host stay on the hostname;
 *   * every redirect target is re-validated from scratch (scheme, host
 *     allowlist, DNS policy) with a bounded redirect count;
 *   * connect + total-response timeouts, streamed size caps on BOTH the
 *     wire bytes and the decompressed bytes (gzip/deflate only — anything
 *     else is rejected, never passed through);
 *   * media-type validation against the descriptor's expected list;
 *   * credentials never ride in URLs (contract + runtime check), auth
 *     headers are injected by NAME from the environment and never appear
 *     in errors or logs — every failure leaves as a typed, redacted
 *     SafeFetchError.
 */
import { createHash } from "node:crypto";
import { lookup as dnsLookup } from "node:dns";
import https from "node:https";
import http from "node:http";
import { createGunzip, createInflate } from "node:zlib";
import { checkAddress } from "./ip-policy.js";

export const SAFE_FETCH_ERROR_CODES = [
  "url_unparseable",
  "insecure_scheme",
  "credentials_in_url",
  "host_not_allowlisted",
  "dns_resolution_failed",
  "private_address_blocked",
  "connect_timeout",
  "response_timeout",
  "too_many_redirects",
  "redirect_invalid",
  "http_status",
  "media_type_mismatch",
  "body_too_large",
  "decompressed_too_large",
  "unsupported_content_encoding",
  "connection_error",
] as const;
export type SafeFetchErrorCode = (typeof SAFE_FETCH_ERROR_CODES)[number];

/** Typed, redacted fetch failure. `meta` NEVER contains header values. */
export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;
  readonly meta: Record<string, string | number>;
  constructor(code: SafeFetchErrorCode, meta: Record<string, string | number> = {}) {
    super(`safe-fetch:${code}`);
    this.name = "SafeFetchError";
    this.code = code;
    this.meta = meta;
  }
}

type LookupFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: 4 | 6 }>>;

const defaultLookup: LookupFn = (hostname) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (err, addrs) => {
      if (err) reject(err);
      else resolve(addrs as Array<{ address: string; family: 4 | 6 }>);
    });
  });

/**
 * Test seams. Constructing a policy with overrides while NODE_ENV is
 * production or staging THROWS — the relaxed posture cannot exist there.
 */
export interface SafeFetchTestOverrides {
  allowInsecureHttp?: boolean;
  allowPrivateAddresses?: boolean;
  lookup?: LookupFn;
  /**
   * PEM CA bundle for fixture HTTPS servers. TLS verification stays ON —
   * this only substitutes WHICH authority is trusted, never disables
   * verification. Refused in production/staging like every override.
   */
  trustedCa?: string;
}

export interface SafeFetchPolicy {
  /** Exact lowercase hostnames (optional :port). No wildcards, ever. */
  allowedHosts: readonly string[];
  /** Acceptable response media types (compared on the bare mime type). */
  expectedMediaTypes: readonly string[];
  /** Hard cap on wire AND decompressed bytes. */
  maxBytes: number;
  connectTimeoutMs?: number;
  responseTimeoutMs?: number;
  maxRedirects?: number;
  testOverrides?: SafeFetchTestOverrides;
}

export interface SafeFetchRequest {
  url: string;
  /** Sent as If-None-Match when the source supports ETags. */
  etag?: string | null;
  /** Sent as If-Modified-Since when the source supports it. */
  lastModified?: string | null;
  /** Secret header injected by the caller from the environment; never logged. */
  authHeader?: { name: string; value: string };
}

export type SafeFetchResult =
  | {
      kind: "not_modified";
      status: 304;
      etag?: string;
      lastModified?: string;
    }
  | {
      kind: "ok";
      status: number;
      body: Buffer;
      sha256: string;
      byteSize: number;
      mediaType: string;
      etag?: string;
      lastModified?: string;
      finalUrl: string;
      /** Hosts traversed via redirects (paths stripped — provenance, not secrets). */
      redirectChain: string[];
    };

const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;
const DEFAULT_RESPONSE_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_REDIRECTS = 3;

function isProductionLike(): boolean {
  const env = (process.env.NODE_ENV || process.env.ENV || "").toLowerCase();
  return env === "production" || env === "staging";
}

function assertOverridesAllowed(overrides: SafeFetchTestOverrides | undefined): void {
  if (!overrides) return;
  if (
    (overrides.allowInsecureHttp || overrides.allowPrivateAddresses || overrides.trustedCa) &&
    isProductionLike()
  ) {
    throw new SafeFetchError("insecure_scheme", {
      reason: "test-overrides-forbidden-in-production",
    });
  }
}

function hostOf(u: URL): string {
  return u.port ? `${u.hostname}:${u.port}` : u.hostname;
}

function validateUrl(raw: string, policy: SafeFetchPolicy): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new SafeFetchError("url_unparseable");
  }
  const httpAllowed = policy.testOverrides?.allowInsecureHttp === true;
  if (u.protocol !== "https:" && !(httpAllowed && u.protocol === "http:")) {
    throw new SafeFetchError("insecure_scheme", { scheme: u.protocol });
  }
  if (u.username !== "" || u.password !== "") {
    throw new SafeFetchError("credentials_in_url");
  }
  const host = hostOf(u);
  const allowed = policy.allowedHosts.some((h) => h === host || h === u.hostname);
  if (!allowed) {
    throw new SafeFetchError("host_not_allowlisted", { host });
  }
  return u;
}

async function resolveAndScreen(
  hostname: string,
  policy: SafeFetchPolicy,
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  const lookup = policy.testOverrides?.lookup ?? defaultLookup;
  let addrs: Array<{ address: string; family: 4 | 6 }>;
  try {
    addrs = await lookup(hostname);
  } catch {
    throw new SafeFetchError("dns_resolution_failed", { host: hostname });
  }
  if (!addrs || addrs.length === 0) {
    throw new SafeFetchError("dns_resolution_failed", { host: hostname });
  }
  if (policy.testOverrides?.allowPrivateAddresses !== true) {
    // ONE blocked answer fails the whole fetch — a hostname with a public
    // and a private record is treated as hostile, not partially usable.
    for (const a of addrs) {
      const verdict = checkAddress(a.address);
      if (verdict.blocked) {
        throw new SafeFetchError("private_address_blocked", {
          host: hostname,
          range: verdict.range,
        });
      }
    }
  }
  return addrs;
}

interface WireResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer | null;
}

function requestOnce(
  u: URL,
  pinned: { address: string; family: 4 | 6 },
  req: SafeFetchRequest,
  policy: SafeFetchPolicy,
  wantBody: boolean,
): Promise<WireResponse> {
  const connectTimeout = policy.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
  const responseTimeout = policy.responseTimeoutMs ?? DEFAULT_RESPONSE_TIMEOUT_MS;

  return new Promise<WireResponse>((resolve, reject) => {
    const headers: Record<string, string> = {
      accept: "*/*",
      "accept-encoding": "gzip, deflate, identity",
      "user-agent": "aivo-curriculum-sync/1 (+https://aivolearning.com)",
    };
    if (req.etag) headers["if-none-match"] = req.etag;
    if (req.lastModified) headers["if-modified-since"] = req.lastModified;
    if (req.authHeader) headers[req.authHeader.name.toLowerCase()] = req.authHeader.value;

    const mod = u.protocol === "https:" ? https : http;
    const request = mod.request(
      {
        protocol: u.protocol,
        host: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: `${u.pathname}${u.search}`,
        method: "GET",
        headers,
        servername: u.protocol === "https:" ? u.hostname : undefined,
        ca: policy.testOverrides?.trustedCa,
        // DNS-rebinding defense: connect to the EXACT validated address.
        // Node may call the lookup in `all` mode (array result) or classic
        // mode (address, family) — honor both; either way the answer is the
        // pinned, pre-screened address, never a second resolution.
        lookup: ((
          _hostname: string,
          opts: { all?: boolean },
          cb: (
            err: NodeJS.ErrnoException | null,
            address: string | Array<{ address: string; family: number }>,
            family?: number,
          ) => void,
        ) => {
          if (opts && opts.all) {
            cb(null, [{ address: pinned.address, family: pinned.family }]);
          } else {
            cb(null, pinned.address, pinned.family);
          }
        }) as never,
      } as https.RequestOptions,
      (res) => {
        clearTimeout(connectTimer);
        const status = res.statusCode ?? 0;
        if (!wantBody || status === 304 || (status >= 300 && status < 400)) {
          res.resume();
          resolve({ status, headers: res.headers, body: null });
          return;
        }

        // Reject an announced oversize before reading a byte.
        const announced = Number(res.headers["content-length"] ?? "0");
        if (Number.isFinite(announced) && announced > policy.maxBytes) {
          res.destroy();
          reject(new SafeFetchError("body_too_large", { announced }));
          return;
        }

        const encoding = String(res.headers["content-encoding"] ?? "identity").toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (encoding === "gzip" || encoding === "x-gzip") {
          const gunzip = createGunzip();
          res.pipe(gunzip);
          stream = gunzip;
        } else if (encoding === "deflate") {
          const inflate = createInflate();
          res.pipe(inflate);
          stream = inflate;
        } else if (encoding !== "identity" && encoding !== "") {
          res.destroy();
          reject(new SafeFetchError("unsupported_content_encoding", { encoding }));
          return;
        }

        // Wire-bytes cap (compressed) — a tiny gzip bomb cannot hide behind
        // a small content-length; count what actually arrives.
        let wireBytes = 0;
        res.on("data", (chunk: Buffer) => {
          wireBytes += chunk.length;
          if (wireBytes > policy.maxBytes) {
            res.destroy();
            reject(new SafeFetchError("body_too_large", { wireBytes }));
          }
        });

        // Decompressed-bytes cap — the decompression-bomb control.
        const chunks: Buffer[] = [];
        let outBytes = 0;
        stream.on("data", (chunk: Buffer) => {
          outBytes += chunk.length;
          if (outBytes > policy.maxBytes) {
            res.destroy();
            reject(new SafeFetchError("decompressed_too_large", { outBytes }));
            return;
          }
          chunks.push(chunk);
        });
        stream.on("error", (e) => {
          reject(
            e instanceof SafeFetchError
              ? e
              : new SafeFetchError("connection_error", { reason: "stream" }),
          );
        });
        stream.on("end", () => {
          resolve({ status, headers: res.headers, body: Buffer.concat(chunks) });
        });
      },
    );

    const connectTimer = setTimeout(() => {
      request.destroy(new SafeFetchError("connect_timeout", { ms: connectTimeout }));
    }, connectTimeout);
    const totalTimer = setTimeout(() => {
      request.destroy(new SafeFetchError("response_timeout", { ms: responseTimeout }));
    }, responseTimeout);
    // Timers must not hold the process open.
    connectTimer.unref?.();
    totalTimer.unref?.();

    request.on("socket", (socket) => {
      // A reused keep-alive socket is already connected — clear immediately
      // instead of stacking 'connect' listeners that never fire.
      if (socket.connecting) {
        const onConnect = () => clearTimeout(connectTimer);
        socket.once("connect", onConnect);
        request.once("close", () => socket.removeListener("connect", onConnect));
      } else {
        clearTimeout(connectTimer);
      }
    });
    request.on("error", (err) => {
      clearTimeout(connectTimer);
      clearTimeout(totalTimer);
      if (err instanceof SafeFetchError) reject(err);
      else reject(new SafeFetchError("connection_error", { reason: (err as NodeJS.ErrnoException).code ?? "unknown" }));
    });
    request.on("close", () => {
      clearTimeout(connectTimer);
      clearTimeout(totalTimer);
    });
    request.end();
  });
}

function bareMediaType(contentType: string | undefined): string {
  return (contentType ?? "").split(";")[0]!.trim().toLowerCase();
}

/**
 * Fetch one artifact under the policy. Follows up to `maxRedirects`
 * redirects, re-validating EVERY target exactly like the original URL.
 * Returns `not_modified` on a 304 (the unchanged-source no-op path).
 */
export async function safeFetch(
  req: SafeFetchRequest,
  policy: SafeFetchPolicy,
): Promise<SafeFetchResult> {
  assertOverridesAllowed(policy.testOverrides);
  const maxRedirects = policy.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const redirectChain: string[] = [];

  let currentUrl = req.url;
  for (let hop = 0; ; hop += 1) {
    const u = validateUrl(currentUrl, policy);
    const addrs = await resolveAndScreen(u.hostname, policy);
    const pinned = addrs[0]!;
    const res = await requestOnce(u, pinned, req, policy, true);

    if (res.status === 304) {
      return {
        kind: "not_modified",
        status: 304,
        etag: res.headers.etag as string | undefined,
        lastModified: res.headers["last-modified"] as string | undefined,
      };
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.location;
      if (!location || typeof location !== "string") {
        throw new SafeFetchError("redirect_invalid", { status: res.status });
      }
      if (hop >= maxRedirects) {
        throw new SafeFetchError("too_many_redirects", { max: maxRedirects });
      }
      let next: URL;
      try {
        next = new URL(location, u);
      } catch {
        throw new SafeFetchError("redirect_invalid", { status: res.status });
      }
      redirectChain.push(hostOf(u));
      currentUrl = next.toString();
      continue;
    }

    if (res.status !== 200 || res.body === null) {
      throw new SafeFetchError("http_status", { status: res.status });
    }

    const mediaType = bareMediaType(res.headers["content-type"] as string | undefined);
    if (!policy.expectedMediaTypes.map((m) => m.toLowerCase()).includes(mediaType)) {
      throw new SafeFetchError("media_type_mismatch", { mediaType });
    }

    const sha256 = createHash("sha256").update(res.body).digest("hex");
    return {
      kind: "ok",
      status: res.status,
      body: res.body,
      sha256,
      byteSize: res.body.length,
      mediaType,
      etag: res.headers.etag as string | undefined,
      lastModified: res.headers["last-modified"] as string | undefined,
      finalUrl: currentUrl,
      redirectChain,
    };
  }
}

export type SafeFetchFn = typeof safeFetch;
