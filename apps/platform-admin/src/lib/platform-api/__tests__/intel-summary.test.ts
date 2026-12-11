import { it,expect,vi } from "vitest";
import { readPipeline } from "../intel-counts";
import { intelAccess,stages } from "../intel-access";
import { readPolicy } from "../intel-policy";
import type { PlatformSessionView } from "@/lib/auth/console";

const read = vi.hoisted(()=>vi.fn());
vi.mock("server-only",()=>({}));
vi.mock("../server",()=>({svcJsonMeta:read}));

it("validates complete stage order, rechecks effective grants and never forwards inaccessible counts",async()=>{
  const view: PlatformSessionView = {
    role:"security",wireRole:"SECURITY",operatorId:"op",permissions:["platform:read","ai:read"],
    name:"",email:"",mfaVerified:true,stepUpUntil:0,
  };
  const access = intelAccess(view);
  const items=stages.map(stage=>({stage,result:{state:"ok",source:"owner",readAt:"2026-01-01T00:00:00Z",sourceAsOf:null,reasonCode:null,missingSources:[],data:{count:10,worst:"critical"}}}));
  read.mockResolvedValueOnce({ok:true,body:{stages:items}});
  const response=await readPipeline(access);
  expect(response[0].result).toMatchObject({state:"permission_limited",data:null});
  expect(response[5].result.data?.count).toBe(10);
  read.mockResolvedValueOnce({ok:true,body:{stages:items.reverse()}});
  expect((await readPipeline(access)).every(row=>row.result.data===null)).toBe(true);
});
it("does not trust a lone policy attestation or a refused request",async()=>{
  read.mockResolvedValueOnce({ok:false,reason:"forbidden"});
  expect((await readPolicy()).planner.state).toBe("permission_limited");
  read.mockResolvedValueOnce({ok:true,body:{planner:{data:{revision:"unverified"}}}});
  expect((await readPolicy()).planner.data).toBeNull();
});
