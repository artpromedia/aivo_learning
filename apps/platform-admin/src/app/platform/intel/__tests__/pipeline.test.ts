import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  platformEvaluationResponseSchema, platformPipelineResponseSchema, platformPolicyResponseSchema,
} from "@aivo/admin-contracts";
import type { PlatformSessionView } from "@/lib/auth/console";
import { intelAccess, stageFromQuery, stages } from "@/lib/platform-api/intel-access";
import {
  alertEvidence, evaluationGap, evidence, pipelineSummary, policyGap, readStage, withheld,
} from "@/lib/platform-api/intel-pipeline";
import { getIntelDatasets, getIntelSourceCards } from "@/lib/platform-api/intel";
import { getDatasetReleases } from "../datasets/release-families-read";

const mocks = vi.hoisted(() => ({ read: vi.fn(), enabled: vi.fn(), base: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/control-plane", () => ({ controlPlaneEnabled: mocks.enabled }));
vi.mock("@/lib/platform-api/server", () => ({ svcJsonMeta: mocks.read }));
vi.mock("@/lib/platform-api/service-registry", () => ({ serviceBaseUrl: mocks.base }));

function actor(role: PlatformSessionView["role"], permissions: string[] = ["*"]): PlatformSessionView {
  const wireRole = role === "super" ? "PLATFORM_ADMIN" : role === "care" ? "CUSTOMER_CARE" : role.toUpperCase();
  return { role, wireRole, permissions, operatorId: "actor", name: "", email: "", mfaVerified: true, stepUpUntil: 0 };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({ ok: false, reason: "forbidden" });
  mocks.enabled.mockReturnValue(true);
  mocks.base.mockReturnValue("https://model.example");
});

describe("Intelligence source boundaries", () => {
  it.each(["finance", "sales", "marketing", "support", "care"] as const)("omits the entire pipeline for %s", async role => {
    const view = actor(role);
    expect(intelAccess(view).stages).toEqual([]);
    for (const stage of stages) expect((await readStage(view, stage)).state).toBe("permission_limited");
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it.each(["security", "engineering", "devops"] as const)("checks identity and model rights separately for %s", async role => {
    const view = actor(role, ["platform:read", "ai:read"]);
    expect(intelAccess(view).curriculum).toBe(false);
    expect((await readStage(view, "sync")).state).toBe("permission_limited");
    expect(mocks.read).not.toHaveBeenCalled();
    await readStage(view, "sources");
    expect(mocks.read).toHaveBeenCalledWith("model-serving", "/api/model-serving/model-program/source-cards");
  });
  it("does not restore a narrowed or empty grant", async () => {
    for (const permissions of [[], ["platform:read"]]) {
      for (const stage of stages) await readStage(actor("super", permissions), stage);
    }
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("pins all pending summaries to typed nulls, independently of full detail pages", async () => {
    const view = actor("super");
    mocks.read.mockResolvedValue({ok:true,body:{runs:Array.from({length:200},(_,i)=>({id:String(i),status:"running"}))}});
    expect((await readStage(view,"sync")).rows).toHaveLength(200);
    const result = platformPipelineResponseSchema.parse(pipelineSummary(intelAccess(view)));
    expect(result.stages.map(s=>s.stage)).toEqual(stages);
    expect(result.stages.every(s=>s.result.data === null && s.result.state === "not_configured")).toBe(true);
    expect(platformPolicyResponseSchema.parse(policyGap()).planner.state).toBe("not_configured");
    expect(evaluationGap().every(e=>platformEvaluationResponseSchema.parse(e).result.state === "not_configured")).toBe(true);
  });
  it("keeps a failing alert sibling visible and never substitutes an empty audit", async () => {
    mocks.read.mockResolvedValueOnce({ok:true,body:{stale:[],healthy:[]}})
      .mockResolvedValueOnce({ok:false,reason:"timeout"}).mockResolvedValueOnce({ok:true,body:{runs:[]}});
    const read = await alertEvidence();
    expect(read.state).toBe("partial");
    expect(read.missingSources).toHaveLength(1);
    expect(evidence(withheld(),["a","b","c"],()=>{throw new Error("denied");}).rows).toEqual([]);
  });
  it("treats invalid collections as failed, and keeps source time distinct from read time", async () => {
    mocks.read.mockResolvedValueOnce({ok:true,body:{}})
      .mockResolvedValueOnce({ok:true,body:{manifests:[],asOf:"2026-01-12T00:00:00Z"}});
    expect(await getIntelDatasets()).toMatchObject({state:"unavailable",data:null,reasonCode:"adapter_error"});
    expect(await getIntelDatasets()).toMatchObject({state:"empty",data:[],sourceAsOf:"2026-01-12T00:00:00Z"});
  });
  it("rejects ambiguous and untrusted stage selection", () => {
    expect(stageFromQuery("../../billing")).toBe("sources");
    expect(stageFromQuery(["review","policy"])).toBe("sources");
    expect(stageFromQuery("policy")).toBe("policy");
  });
  it.each(["https://model.example", "https://model.example/api/model-serving"])("uses a single model-serving prefix at %s", async base => {
    mocks.base.mockReturnValue(base);
    const reads = await Promise.all([getIntelSourceCards(), getIntelDatasets(), getDatasetReleases()]);
    expect(reads.every(r=>r.state === "permission_limited" && r.data === null)).toBe(true);
    expect(mocks.read.mock.calls.map(([,path])=>base+path)).toEqual(
      ["source-cards","manifests","dataset-releases"].map(name=>"https://model.example/api/model-serving/model-program/"+name));
  });
  it("keeps the legacy adapter path when rollout is disabled", async () => {
    mocks.enabled.mockReturnValue(false);
    await getIntelDatasets();
    expect(mocks.read).toHaveBeenCalledWith("model-serving","/model-program/manifests");
  });
});
