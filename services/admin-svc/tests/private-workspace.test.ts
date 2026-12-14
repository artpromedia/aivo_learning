import {test} from "node:test";
import assert from "node:assert/strict";
import {Permission, STAFF_POLICY_VERSION, type WorkforceContext} from "@aivo/security";
import {platformWorkspaceEditSchema,platformWorkspaceQuerySchema} from "@aivo/admin-contracts";
import {mayUseViews, mayEditWorkspace, tenantView, storedView, binding, authorize, type Owner} from "../src/lib/private-workspace.js";
import {privateHeaders} from "../src/routes/private-workspace.js";

const staffId="00000000-0000-4000-8000-000000000001";
const id="00000000-0000-4000-8000-000000000002";
const now=Date.now();
function actor():Owner {
  const scopeKeys=["staff:"+staffId];
  const context:WorkforceContext={
    scopeKeys,
    principal:{staffId,sessionId:staffId,realm:"workforce",epoch:2,assignmentId:id,policyVersion:STAFF_POLICY_VERSION,
      active:true,phishingResistant:true,authenticatedAtMs:now-500,lastActiveAtMs:now-100,
      expiresAtMs:now+60_000,mfaAtMs:now-250},
    assignment:{staffId,id,scopeKeys,role:"sales",currentEpoch:2,policyVersion:STAFF_POLICY_VERSION,active:true,
      kind:"permanent",startsAtMs:now-1000,expiresAtMs:null,permissions:["savedViews.view","savedViews.create"]},
  };
  return {env:"test",context,actor:{sub:staffId,role:"SALES",tenantId:null,permissions:null,
    has:(p:Permission)=>p===Permission.PlatformRead || p===Permission.TenantRead}};
}

const view={surface:"tenants",visibility:"private",label:"oldest",columns:["name","id","status"],
  query:{sort:{columnKey:"created",dir:"asc"},pageSize:25,search:"",filters:[],tab:""}};

test("B3 requires individual scope, a matching live assignment and exact tenant destination",()=>{
  const owner=actor();
  assert.ok(mayUseViews(owner,"savedViews.view",now));
  assert.ok(mayUseViews(owner,"savedViews.create",now));
  assert.equal(mayUseViews(owner,"savedViews.edit",now),false);
  assert.equal(mayEditWorkspace(owner),false);
  for(const role of ["SALES","MARKETING","SUPPORT","CUSTOMER_CARE","FINANCE","PLATFORM_ADMIN","SECURITY","ENGINEERING","DEVOPS"]) {
    const state={...owner,actor:{...owner.actor,role}};
    assert.equal(mayUseViews(state,"savedViews.view",now),!["SECURITY","ENGINEERING","DEVOPS"].includes(role));
  }
  assert.throws(()=>authorize({...owner,actor:{...owner.actor,has:()=>false}}));
  assert.throws(()=>authorize({...owner,actor:{...owner.actor,sub:id}}));
  assert.throws(()=>authorize({...owner,actor:{...owner.actor,tenantId:id}}));
  assert.equal(mayUseViews(owner,"savedViews.view",now+60000),false);
  owner.context.assignment.role="audit";
  assert.equal(mayUseViews(owner,"savedViews.create",now),false);
  owner.context.assignment.currentEpoch++;
  assert.equal(mayUseViews(owner,"savedViews.view",now),false);
});

test("B3 refuses personal labels, team distribution, query text, unknown columns and operators",()=>{
  assert.deepEqual(tenantView(view),view);
  for (const extra of [{owner:staffId},{label:"Person Name"},{label:"newest"},{visibility:"team"},
    {columns:["private"]},{query:{...view.query,search:"secret"}},
    {query:{...view.query,filters:[{field:"name",op:"eq",value:"secret"}]}}]) {
    assert.throws(()=>tenantView({...view,...extra}));
  }
  assert.equal(storedView({id,label:"oldest",direction:"asc",page_size:25,revision:1}).revision,1);
  assert.throws(()=>storedView({id,label:"oldest",direction:"desc",page_size:25,revision:1}));
  assert.equal(platformWorkspaceEditSchema.safeParse({action:"pin",target:{kind:"learner",ref:id},pinned:true}).success,false);
  assert.equal(platformWorkspaceQuerySchema.safeParse({cursor:"token"}).success,false);
});

test("B3 invalidates a cursor on revocation, scope, assignment, epoch or environment change",()=>{
  const owner=actor();
  const first=binding(owner);
  assert.notEqual(binding({...owner,env:"staging"}),first);
  for(const mutate of [
    (x:Owner)=>{x.context.assignment.permissions=[];},(x:Owner)=>{x.context.scopeKeys=[];},
    (x:Owner)=>{x.context.assignment.id=staffId;},(x:Owner)=>{x.context.principal.epoch++;},
  ]) {
    const x=actor();mutate(x);assert.notEqual(first,binding(x));assert.throws(()=>authorize(x));
  }
});

test("B3 rejects missing keys, wildcard or missing revisions and reauthorization on delete",()=>{
  const header={"idempotency-key":"unique-00000000001"};
  const remove={action:"workspace.view.remove" as const,viewId:id};
  assert.throws(()=>privateHeaders(remove,{}));
  assert.throws(()=>privateHeaders(remove,header));
  assert.throws(()=>privateHeaders(remove,{...header,"if-match":"*"}));
  assert.equal(privateHeaders(remove,{...header,"if-match":'"2"'}).revision,2);
  assert.throws(()=>authorize(actor(),remove));
});
