/**
 * IX03 — the lane's egress guard ("nothing may reach a hosted vendor",
 * contract §C.5). Two legs, both recorded, both asserted empty by journey c:
 *
 *   1. In-process (the four TypeScript services share the launcher process):
 *      `installInProcessEgressGuard()` wraps globalThis.fetch — AFTER the
 *      IX04 network seam (installFakeInternet) — and the node:http/https
 *      request entry points. Any target whose host is neither loopback nor a
 *      routed stub host is recorded `{at, host, method}` and rejected with
 *      `TypeError("ix03 egress blocked: <host>")`, exactly as an unreachable
 *      network would fail it.
 *   2. Python children (brain-svc, ai-svc): their HTTP(S)_PROXY env points at
 *      the sentinel below, with NO_PROXY=127.0.0.1,localhost. The sentinel
 *      answers every CONNECT and every absolute-form request with 403 and
 *      records `{at, target}`; nothing is ever forwarded.
 *
 * Neither leg proxies anything anywhere: the lane has no route to the
 * internet by construction, and the record says whether anything tried.
 */
import { createServer, type Server } from "node:http";
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";

export interface InProcessEgressAttempt {
  at: string;
  host: string;
  method: string;
}

export interface SentinelEgressAttempt {
  at: string;
  target: string;
}

export interface EgressSentinel {
  url: string;
  port: number;
  attempts: SentinelEgressAttempt[];
  /** Env for a child process: every proxy variable → the sentinel. */
  proxyEnv(): Record<string, string>;
  close(): Promise<void>;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]", "0.0.0.0"]);

export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return LOOPBACK_HOSTS.has(h) || h.startsWith("127.");
}

export async function startEgressSentinel(): Promise<EgressSentinel> {
  const attempts: SentinelEgressAttempt[] = [];
  const server: Server = createServer((req, res) => {
    const target = String(req.url ?? "");
    if (/^https?:\/\//i.test(target)) {
      // Absolute-form: a client tried to send a plain-HTTP request out.
      attempts.push({ at: new Date().toISOString(), target });
      res.writeHead(403, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "ix03_egress_blocked", target }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "egress_sentinel" }));
  });
  server.on("connect", (req, socket) => {
    // CONNECT host:port — a client tried to open a TLS tunnel out.
    attempts.push({ at: new Date().toISOString(), target: String(req.url ?? "") });
    socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  const url = `http://127.0.0.1:${port}`;
  return {
    url,
    port,
    attempts,
    proxyEnv() {
      return {
        HTTP_PROXY: url,
        HTTPS_PROXY: url,
        ALL_PROXY: url,
        http_proxy: url,
        https_proxy: url,
        all_proxy: url,
        NO_PROXY: "127.0.0.1,localhost",
        no_proxy: "127.0.0.1,localhost",
      };
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

export interface InProcessEgressGuard {
  attempts: InProcessEgressAttempt[];
  /** Hosts the network seam routes to local stubs (allowed). */
  allowHost(host: string): void;
  restore(): void;
}

function hostOfRequestArgs(args: unknown[]): string | null {
  const first = args[0];
  try {
    if (typeof first === "string") return new URL(first).hostname;
    if (first instanceof URL) return first.hostname;
    if (first && typeof first === "object") {
      const o = first as { hostname?: string; host?: string };
      return String(o.hostname ?? o.host ?? "localhost").replace(/:\d+$/, "");
    }
  } catch {
    return null;
  }
  return "localhost";
}

/**
 * Wrap globalThis.fetch and node:http(s) request/get. Install AFTER the IX04
 * fake-internet seam so routed stub hosts keep travelling to their loopback
 * listeners; everything else non-loopback is recorded and refused.
 */
export function installInProcessEgressGuard(): InProcessEgressGuard {
  const attempts: InProcessEgressAttempt[] = [];
  const allowed = new Set<string>();
  const permitted = (host: string) => isLoopbackHost(host) || allowed.has(host.toLowerCase());
  const block = (host: string, method: string): never => {
    attempts.push({ at: new Date().toISOString(), host, method });
    throw new TypeError(`ix03 egress blocked: ${host}`);
  };

  const innerFetch = globalThis.fetch;
  const guardedFetch: typeof fetch = async (input: any, init?: any) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
    let host: string | null = null;
    try {
      host = new URL(String(href)).hostname;
    } catch {
      host = null;
    }
    if (host && !permitted(host)) {
      const method = String(init?.method ?? (typeof input === "object" && input?.method) ?? "GET").toUpperCase();
      block(host, method);
    }
    return innerFetch(input, init);
  };
  globalThis.fetch = guardedFetch;

  const originals = {
    httpRequest: http.request,
    httpGet: http.get,
    httpsRequest: https.request,
    httpsGet: https.get,
  };
  const wrap = <F extends (...a: any[]) => any>(fn: F): F =>
    ((...args: any[]) => {
      const host = hostOfRequestArgs(args);
      if (host && !permitted(host)) {
        const opts = args.find((a) => a && typeof a === "object" && !(a instanceof URL)) as { method?: string } | undefined;
        block(host, String(opts?.method ?? "GET").toUpperCase());
      }
      return fn(...args);
    }) as F;
  http.request = wrap(originals.httpRequest);
  http.get = wrap(originals.httpGet);
  https.request = wrap(originals.httpsRequest);
  https.get = wrap(originals.httpsGet);
  syncBuiltinESMExports();

  return {
    attempts,
    allowHost(host) {
      allowed.add(host.toLowerCase());
    },
    restore() {
      globalThis.fetch = innerFetch;
      http.request = originals.httpRequest;
      http.get = originals.httpGet;
      https.request = originals.httpsRequest;
      https.get = originals.httpsGet;
      syncBuiltinESMExports();
    },
  };
}
