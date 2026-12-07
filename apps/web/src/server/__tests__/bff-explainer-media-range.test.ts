/**
 * AG1 / EX7: BFF range-header relay and streaming for explainer media.
 *
 * Pinned here:
 *   1. Every BFF response relays `content-range`, `accept-ranges`, and
 *      `content-length` from the upstream allowlist (206, 200, 416, and
 *      non-media routes alike), while keeping the strict header allowlist
 *      (no cookies, no hop-by-hop headers) and the 429/503 rate-limit relay.
 *   2. `GET /api/bff/learning/api/learning/lesson-shell/:sessionId/explainer/media/:renditionId`
 *      streams `upstream.body` straight through without calling `arrayBuffer()`,
 *      so 3–5 minute MP4s and 206 byte-range slices are never buffered in RAM.
 *   3. Decompressed upstream responses (`content-encoding: gzip`) do not copy
 *      a stale compressed `content-length` onto the uncompressed body.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "1b7e3c1a-5f2d-4c8e-9a1b-3d4e5f6a7b8c";
const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const RENDITION_ID = "11111111-1111-4111-8111-111111111111";

function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "LEARNER", exp: 9_999_999_999 })}.sig`;
}

const MEDIA_SEGMENTS = ["api", "learning", "lesson-shell", SESSION_ID, "explainer", "media", RENDITION_ID];
const mediaCtx = () => ({ params: Promise.resolve({ svc: "learning", path: MEDIA_SEGMENTS }) });
const mediaReq = (range?: string) =>
  new Request(
    `http://localhost/api/bff/learning/api/learning/lesson-shell/${SESSION_ID}/explainer/media/${RENDITION_ID}`,
    range ? { headers: { range } } : undefined,
  );

beforeAll(async () => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: TENANT, accessToken: fakeBearer(LEARNER) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.LEARNING_SVC_URL;
  delete process.env.FAMILY_SVC_URL;
});

describe("BFF proxy — explainer media streaming and range header relay (AG1 / EX7)", () => {
  it("streams 206 Partial Content on the explainer media route without calling upstream.arrayBuffer()", async () => {
    process.env.LEARNING_SVC_URL = "http://learning-svc.internal";

    const chunk1 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const chunk2 = new Uint8Array([0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02, 0x00]);
    let releaseSecondChunk!: () => void;
    const secondChunkGate = new Promise<void>((resolve) => {
      releaseSecondChunk = resolve;
    });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(chunk1);
        await secondChunkGate;
        controller.enqueue(chunk2);
        controller.close();
      },
    });

    const upstreamRes = new Response(stream, {
      status: 206,
      headers: {
        "content-type": "video/mp4",
        "accept-ranges": "bytes",
        "content-range": "bytes 1000-1015/500000",
        "content-length": "16",
        "cache-control": "private, max-age=300",
        etag: '"abc123"',
        "x-request-id": "req-media-1",
        "set-cookie": "should_not_leak=1; HttpOnly",
        connection: "keep-alive",
      },
    });
    const arrayBufferSpy = vi.spyOn(upstreamRes, "arrayBuffer");

    let forwardedRange: string | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        forwardedRange = new Headers(init?.headers).get("range");
        return upstreamRes;
      }),
    );

    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await GET(mediaReq("bytes=1000-1015"), mediaCtx());

    // The handler returned immediately with a live stream BEFORE chunk2 was released,
    // proving the upstream body was never buffered with arrayBuffer().
    expect(arrayBufferSpy).not.toHaveBeenCalled();
    expect(forwardedRange).toBe("bytes=1000-1015");
    expect(res.status).toBe(206);
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(res.headers.get("content-range")).toBe("bytes 1000-1015/500000");
    expect(res.headers.get("content-length")).toBe("16");
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    expect(res.headers.get("etag")).toBe('"abc123"');
    expect(res.headers.get("x-request-id")).toBe("req-media-1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("connection")).toBeNull();

    const reader = res.body!.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    expect(Buffer.from(first.value!).equals(Buffer.from(chunk1))).toBe(true);

    releaseSecondChunk();
    const second = await reader.read();
    expect(second.done).toBe(false);
    expect(Buffer.from(second.value!).equals(Buffer.from(chunk2))).toBe(true);

    const end = await reader.read();
    expect(end.done).toBe(true);
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it("relays content-range on 416 unsatisfiable range responses and preserves rate-limit headers on 429", async () => {
    process.env.LEARNING_SVC_URL = "http://learning-svc.internal";
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(null, {
            status: 416,
            headers: {
              "accept-ranges": "bytes",
              "content-range": "bytes */500000",
            },
          }),
      ),
    );
    const unsatisfiable = await GET(mediaReq("bytes=999999-"), mediaCtx());
    expect(unsatisfiable.status).toBe(416);
    expect(unsatisfiable.headers.get("accept-ranges")).toBe("bytes");
    expect(unsatisfiable.headers.get("content-range")).toBe("bytes */500000");

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "Too Many Requests" }), {
            status: 429,
            headers: {
              "content-type": "application/json",
              "retry-after": "12",
              "x-ratelimit-remaining": "0",
              "content-length": "29",
            },
          }),
      ),
    );
    const limited = await GET(mediaReq("bytes=0-1023"), mediaCtx());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("12");
    expect(limited.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(limited.headers.get("content-length")).toBe("29");
  });

  it("relays content-range, accept-ranges and content-length on non-media responses and omits compressed content-length", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");
    const caseloadCtx = { params: Promise.resolve({ svc: "family", path: ["api", "family", "therapist", "caseload"] }) };
    const caseloadReq = () => new Request("http://localhost/api/bff/family/api/family/therapist/caseload");

    const payload = JSON.stringify([{ id: "l-1" }]);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(payload, {
            status: 200,
            headers: {
              "content-type": "application/json",
              "content-length": String(Buffer.byteLength(payload)),
              "accept-ranges": "bytes",
              "content-range": `bytes 0-${Buffer.byteLength(payload) - 1}/${Buffer.byteLength(payload)}`,
            },
          }),
      ),
    );
    const plain = await GET(caseloadReq(), caseloadCtx);
    expect(plain.status).toBe(200);
    expect(plain.headers.get("content-length")).toBe(String(Buffer.byteLength(payload)));
    expect(plain.headers.get("accept-ranges")).toBe("bytes");
    expect(plain.headers.get("content-range")).toBe(
      `bytes 0-${Buffer.byteLength(payload) - 1}/${Buffer.byteLength(payload)}`,
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(payload, {
            status: 200,
            headers: {
              "content-type": "application/json",
              "content-encoding": "gzip",
              "content-length": "5",
            },
          }),
      ),
    );
    const compressed = await GET(caseloadReq(), caseloadCtx);
    expect(compressed.status).toBe(200);
    expect(compressed.headers.get("content-length")).toBeNull();
    expect(await compressed.json()).toEqual([{ id: "l-1" }]);
  });
});
