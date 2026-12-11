import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { stages } from "@/lib/platform-api/intel-access";
import { IntelligencePipeline } from "@/components/intel/Pipeline";
import type { PlatformSessionView } from "@/lib/auth/console";

const state = vi.hoisted(() => ({ locale: "de", malformed: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/control-plane", () => ({ controlPlaneEnabled: () => true }));
vi.mock("@/lib/platform-api/server", () => ({
  svcJsonMeta: async (service: string, path: string) => {
    if (service === "identity" && path === "/api/platform/curriculum-sync/connectors") {
      return { ok: true, body: {
        connectors: [{id: "a", sourceId: "A-1", verificationStatus: "verified", consecutiveFailures: 4}],
      } };
    }
    if (service !== "admin" || path !== "/api/admin-svc/platform/intel/pipeline") {
      throw new Error("Unexpected Intelligence request");
    }
    // The detail page has a single row. The independently authorized aggregate
    // covers 245 records, while the policy owner has no deployment evidence.
    if (state.malformed) return { ok:true, body:{ connectors:[{id:"a"}] } };
    return { ok:true, body:{ stages:stages.map(stage => ({
      stage,
      result:{
        source:"admin-svc.pipeline", readAt:"2026-01-01T12:00:00Z", sourceAsOf:null, missingSources:[],
        state:stage === "sources" ? "ok" : "not_configured",
        data:stage === "sources" ? {count:245,worst:"critical"} : null,
        reasonCode:stage === "sources" ? null : "aggregate_not_configured",
      },
    })) } };
  },
}));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return { getTranslations: async (namespace: string) => createTranslator({
    locale: state.locale, namespace, timeZone: "UTC",
    messages: JSON.parse(readFileSync(`messages/${state.locale}.json`, "utf8")),
    onError(error) { throw error; },
  }) };
});

async function markup(view: PlatformSessionView) {
  const element = await IntelligencePipeline({view,stage:"sources"});
  return new Promise<string>((resolve,reject) => {
    const output = new PassThrough();
    let html = "";
    output.setEncoding("utf8");
    output.on("data", chunk => {html += chunk;});
    output.on("end", () => resolve(html));
    const stream = renderToPipeableStream(element, {
      onAllReady() { stream.pipe(output); },
      onError: reject,
    });
  });
}

describe("Intelligence markup", () => {
  const view: PlatformSessionView = {
    role:"super", wireRole:"PLATFORM_ADMIN", operatorId:"op", permissions:["*"],
    name:"",email:"", mfaVerified:true, stepUpUntil:0,
  };
  it.each(["ar","de","en","es","fr","hi","ja","ko","pt","zh"])("renders %s with genuine row evidence and no fake total", async locale => {
    state.locale=locale;
    const html = await markup(view);
    expect(html).toContain("<bdi>A-1</bdi>");
    expect(html).toContain("sync_failing");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-state="not_configured"');
    expect(html).toContain("<strong>245</strong>");
    expect(html).not.toContain("<strong>1</strong>");
    expect(html).not.toContain("state-gallery");
  });
  it("keeps detail evidence and withholds totals when the aggregate is malformed", async () => {
    state.malformed = true;
    try {
      const html = await markup(view);
      expect(html).toContain("<bdi>A-1</bdi>");
      expect(html).toContain('data-state="unavailable"');
      expect(html).not.toMatch(/<strong>\d+<\/strong>/);
    } finally {
      state.malformed = false;
    }
  });
  it("withholds evidence and console actions after narrowing", async () => {
    const html = await markup({...view,permissions:["platform:read"]});
    expect(html).toContain('data-state="permission_limited"');
    expect(html).not.toContain("A-1");
    expect(html).not.toContain("<strong>245</strong>");
    expect(html).not.toContain('href="/platform/intel/sources"');
  });
});
