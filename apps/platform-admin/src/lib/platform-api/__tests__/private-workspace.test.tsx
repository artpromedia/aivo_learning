import {beforeEach,afterEach,expect,it,vi} from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Permission } from "@aivo/security/permissions";
import { TenantViews } from "@/components/private-workspace/TenantViews";
import {changePrivateView,privateViews,safeChoice,viewBody} from "../private-workspace";

const {session,enabled,request}=vi.hoisted(()=>({session:vi.fn(),enabled:vi.fn(),request:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/control-plane",()=>({controlPlaneEnabled:enabled}));
vi.mock("@/lib/auth/session",()=>({readPlatformSession:session}));
vi.mock("@/lib/auth/console",()=>({requireConsole:async()=>({operatorId:"actor",wireRole:"SALES",permissions:[Permission.PlatformRead]})}));
vi.mock("../service-registry",()=>({serviceBaseUrl:()=>"https://admin.test"}));
vi.mock("../bff-allowlist",()=>({isAllowed:()=>true}));
vi.mock("next-intl/server",()=>({getTranslations:async()=> (key:string)=>key}));

const base={userId:"actor",role:"SALES",accessToken:"private-token",mfa:true};
const id="00000000-0000-4000-8000-000000000001";
const option={label:"oldest" as const,size:50 as const};
const stored={...viewBody(option),id,revision:1};
const list={state:"ok",source:"admin-svc.workspace.views",readAt:"2025-01-01T00:00:00.000Z",
  sourceAsOf:null,missingSources:[],reasonCode:null,data:{items:[stored],nextCursor:null}};
beforeEach(()=>{
  vi.stubGlobal("fetch",request);
  enabled.mockReturnValue(true);
  session.mockResolvedValue(base);
});
afterEach(()=>{vi.unstubAllGlobals();vi.resetAllMocks();});

it("does not bridge a workforce login, tenant pin or impersonator",async()=>{
  for(const extra of [{credentialFamily:"workforce.v1"},{tenantId:id},{impersonator:{}},{mfa:false}]) {
    session.mockResolvedValueOnce({...base,...extra});
    expect((await privateViews()).state).toBe("not_configured");
  }
  expect(request).not.toHaveBeenCalled();
});
it("issues no reads or controls with the flag off",async()=>{
  enabled.mockReturnValue(false);
  const html=renderToStaticMarkup(await TenantViews());
  expect(html).not.toContain("<form");
  expect(request).not.toHaveBeenCalled();
});
it("keeps missing dual authority unconfigured without a write affordance",async()=>{
  request.mockResolvedValueOnce(Response.json({error:"workspace_unconfigured"},{status:503}));
  const html=renderToStaticMarkup(await TenantViews());
  expect(html).toContain("not_configured");
  expect(html).not.toContain("<button");
});
it("returns an owned, reusable directory view without leaking a credential or write",async()=>{
  request.mockResolvedValueOnce(Response.json(list));
  const html=renderToStaticMarkup(await TenantViews());
  expect(html).toContain("order=oldest&amp;size=50");
  expect(html).not.toMatch(/private-token|<button|<form/);
  expect(safeChoice({...stored,label:"private information"})).toBeNull();
});
it("suppresses replayed actions after operator change or mismatched receipt",async()=>{
  expect(await changePrivateView("someone-else",{choice:option},id)).toBeNull();
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(Response.json({receipt:{actor:{id:"someone-else"}}}));
  expect(await changePrivateView("actor",{choice:option},id)).toBeNull();
});
