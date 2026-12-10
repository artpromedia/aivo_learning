import { beforeEach, describe, expect, it, vi } from "vitest";
import { orgAdminContext } from "./org-admin-v2";
import { orgSections, workspaceHref } from "@/components/admin/v2/sections";
import { resolveCustomerAdmin } from "@/lib/admin-dashboard/scope";

const f = vi.hoisted(() => ({
  session: vi.fn(), flags: vi.fn(), read: vi.fn(), district: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSession: f.session }));
vi.mock("@/lib/admin-dashboard/sources/server", () => ({ readService: f.read }));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: f.flags }));
vi.mock("@aivo/feature-flags", () => ({ districtEnterpriseModeEnabled: f.district }));
vi.mock("react", async (load) => ({ ...await load<object>(), cache: (fn: unknown) => fn }));

const session = { role: "district_admin", userId: "operator", tenantId: "district" } as const;
const membership = { tenantId: "district", type: "B2B_DISTRICT", tenantName: "Example", current: true };
const reply = (...workspaces: unknown[]) => ({kind:"ok",body:{workspaces}});
beforeEach(() => {
  vi.resetAllMocks();
  f.session.mockResolvedValue(session);
  f.flags.mockResolvedValue({ orgAdminV2: true });
  f.district.mockReturnValue(true);
  f.read.mockResolvedValue(reply(membership));
});

describe("organization workspace server admission", () => {
  it.each([null, {...session, tenantId:null}, {...session,role:"teacher"},
    {...session,role:"parent"}, {...session,role:"platform_admin"}])("rejects non-customer context %j", async input => {
    f.session.mockResolvedValue(input);
    expect(await orgAdminContext()).toBeNull();
    expect(f.read).not.toHaveBeenCalled();
  });
  it("respects both tenant rollout and the district deployment gate before a read", async () => {
    f.flags.mockResolvedValueOnce({ orgAdminV2: false });
    expect(await orgAdminContext()).toBeNull();
    expect(f.flags).toHaveBeenCalledWith("district");
    f.district.mockReturnValue(false);
    expect(await orgAdminContext()).toBeNull();
    expect(f.read).not.toHaveBeenCalled();
  });
  it.each([{}, { orgAdminV2: "true" }, { orgAdminV2: null }])("requires explicit tenant enablement %j", async flags => {
    f.flags.mockResolvedValue(flags);
    expect(await orgAdminContext()).toBeNull();
    expect(f.read).not.toHaveBeenCalled();
  });
  it.each([{kind:"failed"},reply(),reply(null),reply(membership,membership),
    ...["B2B_FOUNDATION","B2B_NONPROFIT","B2C_FAMILY","",null].map(type=>reply({...membership,type})),
    reply({...membership,tenantName:" "}),reply({...membership,tenantId:"elsewhere"}),
    reply({...membership,current:false})])("rejects unverified, ambiguous or sponsor identity %j",async result=>{
    f.read.mockResolvedValue(result);
    expect(await orgAdminContext()).toBeNull();
  });
  it.each(["district_admin","school_admin","sped_lead"])("matches the verified tenant for %s",async role=>{
    f.session.mockResolvedValue({...session,role});
    expect((await orgAdminContext())?.identity.name).toBe("Example");
  });
});

describe("per-screen workspace reachability", () => {
  const expected: Record<string,string[]> = {
    district_admin:["home","setup","people","learning","special-education","safety"],
    school_admin:["home","setup","people","learning","special-education","safety"],
    sped_lead:["home","special-education"], parent:[], learner:[], teacher:[], platform_admin:[],
  };
  for(const [role,allowed] of Object.entries(expected)){
    for(const screen of expected.district_admin) {
      it(`${role} on ${screen}`,()=>{
        const entry = orgSections(role,"en").find(i=>i.id===screen);
        expect(!!entry).toBe(allowed.includes(screen));
        for(const {href} of entry?.items ?? []){
          expect(href).not.toMatch(/\[|\/sponsor|whole-learner-content/);
          if (role === "sped_lead") expect(href).toMatch(/^\/admin\/school\/sped(\/|$)/);
          if (role === "school_admin") expect(href).toMatch(/^\/admin\/school\//);
          if (role === "district_admin") expect(href).not.toMatch(/^\/admin\/school\//);
        }
      });
    }
  }
  it("keeps a verified selection on campus links and rejects an unassigned campus",()=>{
    const selected=resolveCustomerAdmin({...session,role:"school_admin",schoolId:"a",availableSchoolIds:["a","b"]},{requestedSchoolId:"other"});
    expect(selected?.campusDenial).toBeTruthy();
    expect(selected?.scope.schoolId).toBeFalsy();
    expect(workspaceHref("/admin/school/classes","a&b")).toBe("/admin/school/classes?school=a%26b");
    expect(workspaceHref("/admin/district/schools","a")).toBe("/admin/district/schools");
  });
  it.each(["en","es","de","fr","zh","hi","ar","ja","ko","pt"])("preserves routes in %s",locale=>{
    const destinations=(lang:string)=>orgSections("district_admin",lang).flatMap(s=>s.items.map(i=>i.href));
    expect(destinations(locale)).toEqual(destinations("en"));
  });
});
