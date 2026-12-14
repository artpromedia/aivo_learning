import { afterEach, expect, it, vi } from "vitest";
import { DECLARED_STAFF_ROUTES } from "@aivo/admin-contracts";
import { proxyStaffRequest, staffGatewayOwner } from "../staff-gateway";
const id="11111111-1111-4111-8111-111111111111";
afterEach(()=>vi.unstubAllEnvs());

it("does not register start, stop or unverified case receipts with the workforce facade",()=>{
  for (const [method,path] of [["POST","cases/"+id+"/view-sessions"],["DELETE","view-sessions/"+id],["GET","cases/"+id+"/view-receipts"]]) {
    expect(staffGatewayOwner(method,["support",...path.split("/")],DECLARED_STAFF_ROUTES)).toBeUndefined();
  }
});
it("allows an active status and rejects a token or expired projection",async()=>{
  vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2","true");
  const segments=["support","view-sessions",id,"projection"];
  const readAt=new Date().toISOString();
  const snapshot={caseRef:id,expiresAt:new Date(Date.now()+60000).toISOString(),mode:"read_only",state:"active"};
  const request=new Request("https://staff.example/api/staff/v1/"+segments.join("/"));
  const read=async(data:object)=>proxyStaffRequest(request,segments,{
    contracts:DECLARED_STAFF_ROUTES,resolveSession:async()=>({userId:id,bearer:"staff"}),
    verifyBearer:async()=>({staffId:id}),resolveOwner:()=>"https://identity.example",
    fetchOwner:async()=>Response.json({state:"ok",source:"identity-svc",readAt,sourceAsOf:readAt,
      reasonCode:null,missingSources:[],data}),
  });
  expect((await read(snapshot)).status).toBe(200);
  expect((await read({...snapshot,token:"private"})).status).toBe(502);
  expect((await read({...snapshot,expiresAt:readAt})).status).toBe(502);
});
