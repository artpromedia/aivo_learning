import { describe, expect, it, vi } from "vitest";
import { commandModel } from "../command";
import type { BuildInput } from "../registry";
import type { SourceBag } from "../types";
import { chartModel } from "@/lib/charts/command";
import { svcJsonMeta } from "@/lib/platform-api/server";
import { commandReaders } from "../command-read";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/platform-api/server", () => ({ svcJsonMeta: vi.fn() }));

const readAt = "2026-10-18T12:00:00.000Z";
const model = (role: BuildInput["role"],bag:SourceBag) => commandModel({
  role,bag,operator:{email:"op@example.org",operatorId:"op"},readAt,period:"30d",
},"en",key => key,key => key);

describe("control plane command model",() => {
  it("keeps currency subtotals, stable account IDs, missing coverage and unknown statuses distinct",async () => {
    const row = { tenantName:null,plan:null,seats:null,mrrCents:1225,currency:"USD",status:"active" };
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({ok:true,body:{sourceAsOf:readAt,missingSources:[],accounts:[
      {...row,id:"a",tenantId:"alpha"},{...row,id:"b",tenantId:"beta",currency:"EUR",status:"past_due"},
      {...row,id:"c",tenantId:"gamma",currency:null,status:null},
    ]}});
    const vm = model("finance",{billing:await commandReaders.billing()});
    const mrr = vm.kpis.find(k => k.id === "mrr");
    expect(mrr?.value).toMatch(/USD.*12.25.*EUR.*12.25/);
    expect(mrr?.state).toBe("partial");
    expect(vm.queue?.rows[0].id).toBe("b");
    expect(vm.queue?.rows[0].cells[2].text).toContain("EUR");
    expect(vm.panels[0]).toMatchObject({kind:"donut",slices:expect.arrayContaining([{label:"unknown",value:1}])});
  });
  it("rejects a missing count and a denied read without outputting a zero",async () => {
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({ok:true,body:{days:1,sourceAsOf:readAt,points:[{day:"2026-10-18",newLearners:1}]}})
      .mockResolvedValueOnce({ok:false,reason:"forbidden"});
    expect((await commandReaders.trends("24h")).state).toBe("unavailable");
    const vm = model("care",{support:await commandReaders.support()});
    expect(vm.allClear).toBe(false);
    expect(vm.kpis.every(k => k.value === null && k.state === "permission_limited")).toBe(true);
    expect(vm.panels.map(panel => chartModel(panel,"en"))).toEqual([null,null]);
  });
  it("ranks unassigned urgent cases first and partitions active cases without exposing sessions",() => {
    const row = { subject:"Issue",tenant:"t",tenantId:"t",priority:"urgent",updatedAt:readAt,status:"in_progress" } as const;
    const vm = model("care",{support:{source:"cases",readAt,state:"ok",data:[
      {...row,id:"a",assigneeId:"operator"},{...row,id:"b",assigneeId:null},{...row,id:"c",assigneeId:null,status:"closed"},
    ]}});
    expect(vm.queue?.rows[0].id).toBe("b");
    expect(vm.quickActions).toEqual([]);
    const [status,assignment] = vm.panels.map(p => chartModel(p,"en"));
    expect(status).toMatchObject({total:"3"});
    expect(assignment).toMatchObject({total:"2"});
  });
  it("keeps post-mortem incidents out of the unresolved queue", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({ok:true,body:{incidents:[
      {id:"old",title:"Closed",severity:"sev1",status:"post_mortem",detectedAt:readAt},
    ]}});
    expect(model("security",{security:await commandReaders.security()}).queue?.rows).toEqual([]);
  });
  it("does not classify unmatched trial rows as zero usage",() => {
    const vm=model("sales",{
      tenants:{source:"tenants",state:"ok",readAt,data:[{id:"missing",name:"District",mono:"D",color:"",type:"district",status:"trial",seats:0,created:readAt}]},
      seats:{source:"seats",state:"ok",readAt,data:{rows:[],totals:null,truncated:true}},
    });
    expect(vm.attention.some(a => a.id === "trials-stalling")).toBe(false);
  });
  it("precomputes exact day values and stable one-bucket geometry",async () => {
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({ok:true,body:{days:1,sourceAsOf:readAt,
      points:[{day:"2026-10-18",newUsers:0,newLearners:4}]}});
    const vm = model("engineering",{trends:await commandReaders.trends("24h")});
    const chart = chartModel(vm.panels[0],"en");
    expect(chart).toMatchObject({kind:"trend",end:0,rows:[{x:282,values:[{value:"4"},{value:"0"}]}]});
    expect(vm.readOnly).toBe(true);
  });
});
