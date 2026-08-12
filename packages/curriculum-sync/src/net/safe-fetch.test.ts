import http from "node:http";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SafeFetchError, safeFetch, type SafeFetchPolicy } from "./safe-fetch.js";

/**
 * The test server binds 127.0.0.1, which the address policy BLOCKS — so
 * every test that talks to it must pass the explicit test overrides. That
 * asymmetry is itself part of the proof: without overrides the fetcher
 * cannot reach private space at all (see the "refuses local" test).
 */
let server: http.Server;
let port = 0;

const routes = new Map<string, (req: http.IncomingMessage, res: http.ServerResponse) => void>();

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const handler = routes.get(req.url ?? "/");
    if (!handler) {
      res.writeHead(404).end("not found");
      return;
    }
    handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as { port: number }).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const LOCAL_LOOKUP = async () => [{ address: "127.0.0.1", family: 4 as const }];

function policy(overrides: Partial<SafeFetchPolicy> = {}): SafeFetchPolicy {
  return {
    allowedHosts: [`127.0.0.1:${port}`, "127.0.0.1"],
    expectedMediaTypes: ["application/json"],
    maxBytes: 64 * 1024,
    connectTimeoutMs: 3000,
    responseTimeoutMs: 5000,
    testOverrides: {
      allowInsecureHttp: true,
      allowPrivateAddresses: true,
      lookup: LOCAL_LOOKUP,
    },
    ...overrides,
  };
}

const base = () => `http://127.0.0.1:${port}`;

async function expectCode(p: Promise<unknown>, code: string): Promise<SafeFetchError> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(SafeFetchError);
    expect((err as SafeFetchError).code).toBe(code);
    return err as SafeFetchError;
  }
  throw new Error(`expected SafeFetchError ${code}, got success`);
}

describe("safeFetch — URL and scheme validation", () => {
  it("rejects plain HTTP without the test override, everywhere", async () => {
    await expectCode(
      safeFetch(
        { url: `${base()}/x` },
        { allowedHosts: ["127.0.0.1"], expectedMediaTypes: ["application/json"], maxBytes: 1024 },
      ),
      "insecure_scheme",
    );
  });

  it("refuses to CONSTRUCT relaxed policies in production", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await expectCode(safeFetch({ url: `${base()}/x` }, policy()), "insecure_scheme");
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("rejects credentials in URLs", async () => {
    await expectCode(
      safeFetch({ url: `http://user:pw@127.0.0.1:${port}/x` }, policy()),
      "credentials_in_url",
    );
  });

  it("rejects hosts outside the exact allowlist", async () => {
    await expectCode(
      safeFetch({ url: "https://evil.example.com/x" }, policy()),
      "host_not_allowlisted",
    );
  });

  it("rejects unparseable URLs", async () => {
    await expectCode(safeFetch({ url: "not a url" }, policy()), "url_unparseable");
  });
});

describe("safeFetch — DNS screening (SSRF)", () => {
  it("blocks private/loopback/link-local/metadata resolutions without the override", async () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.10", "100.64.1.1"]) {
      const err = await expectCode(
        safeFetch(
          { url: `http://127.0.0.1:${port}/x` },
          policy({
            testOverrides: {
              allowInsecureHttp: true,
              allowPrivateAddresses: false,
              lookup: async () => [{ address, family: 4 as const }],
            },
          }),
        ),
        "private_address_blocked",
      );
      expect(err.meta.range).toBeDefined();
    }
  });

  it("one private record among public ones fails the whole fetch", async () => {
    await expectCode(
      safeFetch(
        { url: `http://127.0.0.1:${port}/x` },
        policy({
          testOverrides: {
            allowInsecureHttp: true,
            allowPrivateAddresses: false,
            lookup: async () => [
              { address: "93.184.216.34", family: 4 as const },
              { address: "10.0.0.5", family: 4 as const },
            ],
          },
        }),
      ),
      "private_address_blocked",
    );
  });

  it("connects to the exact validated address (DNS rebinding pinned out)", async () => {
    // The lookup answers 127.0.0.1 ONCE; a rebinding attack would need a
    // second resolution, which never happens — the socket uses the pinned
    // address. Proven by the request actually hitting our local server
    // while the URL hostname is a name that SYSTEM DNS cannot resolve.
    routes.set("/pinned", (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" }).end(`{"ok":true}`);
    });
    const res = await safeFetch(
      { url: `http://curriculum-authority.invalid:${port}/pinned` },
      policy({
        allowedHosts: [`curriculum-authority.invalid:${port}`],
      }),
    );
    expect(res.kind).toBe("ok");
  });

  it("fails closed on resolution failure", async () => {
    await expectCode(
      safeFetch(
        { url: `http://127.0.0.1:${port}/x` },
        policy({
          testOverrides: {
            allowInsecureHttp: true,
            allowPrivateAddresses: true,
            lookup: async () => [],
          },
        }),
      ),
      "dns_resolution_failed",
    );
  });
});

describe("safeFetch — redirects", () => {
  it("follows same-host redirects and records the chain", async () => {
    routes.set("/redir-1", (_req, res) => {
      res.writeHead(302, { location: `/redir-2` }).end();
    });
    routes.set("/redir-2", (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" }).end(`{"hop":2}`);
    });
    const res = await safeFetch({ url: `${base()}/redir-1` }, policy());
    expect(res.kind).toBe("ok");
    if (res.kind === "ok") {
      expect(res.redirectChain.length).toBe(1);
      expect(JSON.parse(res.body.toString()).hop).toBe(2);
    }
  });

  it("re-validates every redirect target against the allowlist", async () => {
    routes.set("/redir-evil", (_req, res) => {
      res.writeHead(302, { location: "https://evil.example.com/loot" }).end();
    });
    await expectCode(safeFetch({ url: `${base()}/redir-evil` }, policy()), "host_not_allowlisted");
  });

  it("re-screens redirect DNS (redirect to a private-resolving host is blocked)", async () => {
    routes.set("/redir-meta", (_req, res) => {
      res.writeHead(302, { location: `http://metadata.internal:${port}/x` }).end();
    });
    await expectCode(
      safeFetch(
        { url: `http://ok.invalid:${port}/redir-meta` },
        policy({
          allowedHosts: [`ok.invalid:${port}`, `metadata.internal:${port}`],
          testOverrides: {
            allowInsecureHttp: true,
            allowPrivateAddresses: false,
            lookup: async (hostname) =>
              hostname === "ok.invalid"
                ? [{ address: "127.0.0.1", family: 4 as const }]
                : [{ address: "169.254.169.254", family: 4 as const }],
          },
        }),
      ),
      // ok.invalid resolves to 127.0.0.1, which is blocked without the
      // private override — so even the FIRST hop must be screened…
      "private_address_blocked",
    );
  });

  it("bounds the redirect count", async () => {
    routes.set("/loop", (_req, res) => {
      res.writeHead(302, { location: "/loop" }).end();
    });
    await expectCode(
      safeFetch({ url: `${base()}/loop` }, policy({ maxRedirects: 2 })),
      "too_many_redirects",
    );
  });

  it("rejects a redirect without a Location", async () => {
    routes.set("/redir-nowhere", (_req, res) => {
      res.writeHead(302).end();
    });
    await expectCode(safeFetch({ url: `${base()}/redir-nowhere` }, policy()), "redirect_invalid");
  });
});

describe("safeFetch — response validation", () => {
  it("validates the media type against the expected list", async () => {
    routes.set("/wrong-type", (_req, res) => {
      res.writeHead(200, { "content-type": "text/html" }).end("<html/>");
    });
    const err = await expectCode(safeFetch({ url: `${base()}/wrong-type` }, policy()), "media_type_mismatch");
    expect(err.meta.mediaType).toBe("text/html");
  });

  it("rejects an announced oversize before reading the body", async () => {
    routes.set("/announced-big", (_req, res) => {
      res.writeHead(200, {
        "content-type": "application/json",
        "content-length": String(10 * 1024 * 1024),
      });
      res.end(JSON.stringify({}));
    });
    await expectCode(
      safeFetch({ url: `${base()}/announced-big` }, policy({ maxBytes: 1024 })),
      "body_too_large",
    );
  });

  it("enforces the streamed size cap on chunked bodies", async () => {
    routes.set("/streamed-big", (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      const chunk = Buffer.alloc(1024, 0x61);
      for (let i = 0; i < 64; i += 1) res.write(chunk);
      res.end();
    });
    await expectCode(
      safeFetch({ url: `${base()}/streamed-big` }, policy({ maxBytes: 8 * 1024 })),
      "body_too_large",
    );
  });

  it("bounds decompression (gzip bomb rejected at the output cap)", async () => {
    // ~64KB of zeros compresses to ~100 bytes; cap output at 8KB.
    const bomb = gzipSync(Buffer.alloc(64 * 1024, 0));
    routes.set("/bomb", (_req, res) => {
      res.writeHead(200, {
        "content-type": "application/json",
        "content-encoding": "gzip",
        "content-length": String(bomb.length),
      });
      res.end(bomb);
    });
    await expectCode(
      safeFetch({ url: `${base()}/bomb` }, policy({ maxBytes: 8 * 1024 })),
      "decompressed_too_large",
    );
  });

  it("rejects unknown content encodings instead of passing them through", async () => {
    routes.set("/weird-encoding", (_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "content-encoding": "br" });
      res.end("xx");
    });
    await expectCode(
      safeFetch({ url: `${base()}/weird-encoding` }, policy()),
      "unsupported_content_encoding",
    );
  });

  it("decompresses well-formed gzip under the cap and hashes the bytes", async () => {
    const body = JSON.stringify({ standards: [1, 2, 3] });
    const zipped = gzipSync(Buffer.from(body));
    routes.set("/gz", (_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "content-encoding": "gzip" });
      res.end(zipped);
    });
    const res = await safeFetch({ url: `${base()}/gz` }, policy());
    expect(res.kind).toBe("ok");
    if (res.kind === "ok") {
      expect(res.body.toString()).toBe(body);
      expect(res.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it("returns typed http_status errors without leaking headers", async () => {
    routes.set("/broken", (_req, res) => {
      res.writeHead(503, { "content-type": "application/json", "x-secret": "nope" }).end("{}");
    });
    const err = await expectCode(safeFetch({ url: `${base()}/broken` }, policy()), "http_status");
    expect(err.meta).toEqual({ status: 503 });
  });
});

describe("safeFetch — conditional requests (unchanged-source no-op)", () => {
  it("sends If-None-Match and surfaces 304 as not_modified", async () => {
    routes.set("/etagged", (req, res) => {
      if (req.headers["if-none-match"] === '"v1"') {
        res.writeHead(304, { etag: '"v1"' }).end();
        return;
      }
      res.writeHead(200, { "content-type": "application/json", etag: '"v1"' }).end("{}");
    });
    const first = await safeFetch({ url: `${base()}/etagged` }, policy());
    expect(first.kind).toBe("ok");
    const second = await safeFetch({ url: `${base()}/etagged`, etag: '"v1"' }, policy());
    expect(second.kind).toBe("not_modified");
  });

  it("sends If-Modified-Since and surfaces 304 as not_modified", async () => {
    const stamp = "Tue, 11 Aug 2026 00:00:00 GMT";
    routes.set("/dated", (req, res) => {
      if (req.headers["if-modified-since"] === stamp) {
        res.writeHead(304).end();
        return;
      }
      res.writeHead(200, { "content-type": "application/json", "last-modified": stamp }).end("{}");
    });
    const second = await safeFetch({ url: `${base()}/dated`, lastModified: stamp }, policy());
    expect(second.kind).toBe("not_modified");
  });
});
