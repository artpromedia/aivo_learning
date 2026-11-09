import { afterEach, describe, expect, it, vi } from "vitest";
import {
  governanceSubscribers,
  httpGovernanceFetch,
  INTERNAL_KEY,
  type GovernanceFetch,
  type Subscriber,
} from "../orchestrator/subscribers.js";
import { runErasureFanout } from "../orchestrator/erasure.js";
import { runExportFanout, validateArt20Bundle } from "../orchestrator/export.js";
import { getDataClass } from "../services/catalog-store.js";

/**
 * Speech Buddy transcripts (ai-svc, S3+KMS) as a governed data category:
 * the catalog entry, the ai-svc subscriber registration with its internal
 * DSAR endpoint overrides, and the fan-out calling those endpoints with
 * the internal service key.
 */

describe("speech-transcript data category", () => {
  it("is registered in the data-class catalog and owned by ai-svc", () => {
    const cls = getDataClass("speech_transcripts");
    expect(cls).toBeDefined();
    expect(cls!.owningService).toBe("ai-svc");
    expect(cls!.sensitivity).toBe("restricted");
    expect(cls!.erasable).toBe(true);
  });

  it("registers ai-svc as a subscriber with the internal transcript routes", () => {
    const aiSvc = governanceSubscribers().find((s) => s.name === "ai-svc");
    expect(aiSvc).toBeDefined();
    expect(aiSvc!.paths).toEqual({
      "/__governance/export": "/internal/speech-buddy/transcripts/export",
      "/__governance/erase": "/internal/speech-buddy/transcripts/delete",
    });
  });
});

describe("httpGovernanceFetch endpoint mapping", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const aiSvc: Subscriber = {
    name: "ai-svc",
    baseUrl: "http://ai-svc:3004",
    paths: {
      "/__governance/export": "/internal/speech-buddy/transcripts/export",
      "/__governance/erase": "/internal/speech-buddy/transcripts/delete",
    },
  };

  it("maps export to the ai-svc export endpoint with the internal key", async () => {
    // The receipt shape speech_buddy_dsar.py now returns: explicit ok,
    // receiptVersion, and the subject/tenant echo the orchestrator binds on.
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            receiptVersion: 1,
            service: "ai-svc",
            operation: "export",
            ok: true,
            subjectId: "learner-1",
            subjectType: "learner",
            tenantId: "tenant-A",
            dsarId: null,
            counts: { speech_transcripts: 2 },
            bundle: { transcripts: [{ sessionId: "s1" }, { sessionId: "s2" }] },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await httpGovernanceFetch(aiSvc, "/__governance/export", {
      subjectId: "learner-1",
      tenantId: "tenant-A",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://ai-svc:3004/internal/speech-buddy/transcripts/export");
    expect((init.headers as Record<string, string>)["x-internal-key"]).toBe(INTERNAL_KEY);
    expect(JSON.parse(init.body as string)).toMatchObject({
      subjectId: "learner-1",
      tenantId: "tenant-A",
    });
    expect(result.ok).toBe(true);
    expect(result.counts).toEqual({ speech_transcripts: 2 });
    expect(result.bundle).toEqual({ transcripts: [{ sessionId: "s1" }, { sessionId: "s2" }] });
  });

  it("maps erase to the ai-svc delete endpoint", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            receiptVersion: 1,
            service: "ai-svc",
            operation: "erase",
            ok: true,
            subjectId: "learner-1",
            subjectType: "learner",
            tenantId: "tenant-A",
            dsarId: null,
            counts: { speech_transcripts: 3 },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await httpGovernanceFetch(aiSvc, "/__governance/erase", {
      subjectId: "learner-1",
      tenantId: "tenant-A",
    });

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://ai-svc:3004/internal/speech-buddy/transcripts/delete");
    expect(result).toMatchObject({ ok: true, counts: { speech_transcripts: 3 } });
  });

  it("keeps the canonical /__governance paths for subscribers without overrides", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            receiptVersion: 1,
            service: "learning-svc",
            operation: "erase",
            ok: true,
            subjectId: "learner-1",
            subjectType: "learner",
            tenantId: null,
            dsarId: null,
            counts: {},
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await httpGovernanceFetch(
      { name: "learning-svc", baseUrl: "http://learning:3012" },
      "/__governance/erase",
      { subjectId: "learner-1" },
    );
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      "http://learning:3012/__governance/erase",
    );
  });

  it("degrades an unverified ai-svc delete (HTTP 500) to ok:false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: "unverified" }), { status: 500 })),
    );
    const result = await httpGovernanceFetch(aiSvc, "/__governance/erase", {
      subjectId: "learner-1",
      tenantId: "tenant-A",
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe("HTTP 500");
  });
});

describe("DSAR fan-out includes speech transcripts", () => {
  const subscribers: Subscriber[] = [
    { name: "learning-svc", baseUrl: "http://learning" },
    {
      name: "ai-svc",
      baseUrl: "http://ai-svc",
      paths: {
        "/__governance/export": "/internal/speech-buddy/transcripts/export",
        "/__governance/erase": "/internal/speech-buddy/transcripts/delete",
      },
    },
  ];

  // Emulates each service's response shape; the ai-svc branch mirrors
  // routes/speech_buddy_dsar.py responses.
  const fetchImpl: GovernanceFetch = async (sub, path) => {
    if (sub.name === "ai-svc") {
      return path === "/__governance/export"
        ? {
            service: sub.name,
            ok: true,
            counts: { speech_transcripts: 2 },
            bundle: {
              tenantId: "tenant-A",
              transcripts: [
                { sessionId: "s1", sha256: "aa", transcript: { tenant_id: "tenant-A" } },
                { sessionId: "s2", sha256: "bb", transcript: { tenant_id: "tenant-A" } },
              ],
            },
          }
        : { service: sub.name, ok: true, counts: { speech_transcripts: 2 } };
    }
    return { service: sub.name, ok: true, counts: { chat_logs: 1 }, bundle: { chatLogs: [] } };
  };

  it("export bundles ai-svc transcripts into the Art. 20 manifest", async () => {
    const bundle = await runExportFanout(
      { subjectId: "learner-1", tenantId: "tenant-A" },
      { subscribers, fetchImpl, requiredServices: ["learning-svc", "ai-svc"] },
    );
    expect(bundle.manifest.complete).toBe(true);
    expect(bundle.manifest.services).toContain("ai-svc");
    expect(bundle.manifest.recordCounts["ai-svc"]).toBe(2);
    expect((bundle.data["ai-svc"] as { transcripts: unknown[] }).transcripts).toHaveLength(2);
    expect(validateArt20Bundle(bundle).valid).toBe(true);
  });

  it("erasure counts verified transcript deletions", async () => {
    const outcome = await runErasureFanout(
      { subjectId: "learner-1", tenantId: "tenant-A" },
      // requiredServices narrows the completeness manifest to the two
      // owners this test actually stands up; without it the fan-out is
      // correctly judged incomplete against the full GOVERNANCE_OWNERS map.
      { subscribers, fetchImpl, requiredServices: ["learning-svc", "ai-svc"] },
    );
    expect(outcome.allConfirmed).toBe(true);
    expect(outcome.missingServices).toEqual([]);
    expect(outcome.totalErased).toBe(3); // 1 chat log + 2 speech transcripts
    const aiResult = outcome.results.find((r) => r.service === "ai-svc")!;
    expect(aiResult.counts).toEqual({ speech_transcripts: 2 });
  });
});
