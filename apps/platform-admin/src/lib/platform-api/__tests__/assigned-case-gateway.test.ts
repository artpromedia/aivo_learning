import { afterEach, expect, it, vi } from "vitest";
import { DECLARED_STAFF_ROUTES } from "@aivo/admin-contracts";
import { proxyStaffRequest } from "../staff-gateway";

const id = "11111111-1111-4111-8111-111111111111";
const segments = ["support","cases",id,"learners","22222222-2222-4222-8222-222222222222","context"];
const request = new Request("https://staff.example/api/staff/v1/"+segments.join("/"));
const readAt = new Date().toISOString();
const row = {caseRef:id,priority:"normal",status:"open",updatedAt:readAt};
const response = (item:object) => Response.json({state:"ok",source:"identity-svc",readAt,sourceAsOf:readAt,
  reasonCode:null,missingSources:[],data:{items:[item],nextCursor:null}});
const tools = {
  contracts: DECLARED_STAFF_ROUTES,resolveSession:async()=>({userId:id,bearer:"staff"}),
  verifyBearer:async()=>({staffId:id}),resolveOwner:()=>"https://identity.example",
  fetchOwner:vi.fn(async()=>response(row)),
};
afterEach(()=>{vi.unstubAllEnvs();tools.fetchOwner.mockClear();});

it("disables the owner when the rollout is off",async()=>{
  vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2","false");
  expect((await proxyStaffRequest(request,segments,tools)).status).toBe(404);
  expect(tools.fetchOwner).not.toHaveBeenCalled();
});
it("validates the case reference and rejects extra fields and upstream error details",async()=>{
  vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2","true");
  const valid = await proxyStaffRequest(request,segments,tools);
  expect(valid.status).toBe(200);
  expect(valid.headers.get("cache-control")).toContain("no-store");
  for(const upstream of [response({...row,title:"private"}),response({...row,caseRef:segments[4]}),
      Response.json({error:"private"},{status:403})]){
    tools.fetchOwner.mockResolvedValueOnce(upstream);
    const result=await proxyStaffRequest(request,segments,tools);
    expect(result.ok).toBe(false);
    expect(await result.text()).not.toContain("private");
  }
});
