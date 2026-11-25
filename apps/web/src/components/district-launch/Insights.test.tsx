// @vitest-environment jsdom
import * as React from "react";
import { createRoot } from "react-dom/client";
import { it } from "vitest";
import assert from "node:assert/strict";
import { Insights } from "./Insights";
import { readProtectedInsights, type InsightsBridgeDeps } from "./InsightsBridge";
import { defaultFilters, parseSnapshot, pendingInsights, readJob, type InsightFilters, type InsightScope, type InsightsAdapter } from "./InsightsContract";

const district: InsightScope = {kind:"district",id:"district-1"};
const campus: InsightScope = {kind:"school",id:"campus-1"};
const disclosure = {released:true,complementarySuppression:true,minimumContributors:10,version:"test-policy"};
function fixture(scope = district, filters = defaultFilters) {
  return {
    contract:"district-insights.v1",issuer:"reports-svc",tenantId:district.id,disclosure,snapshotId:"snapshot-01",
    scope:{...scope,label:scope.kind === "district" ? "Test District" : "Test School"},filters,
    period:{usage:"Last four completed weeks",comparison:"Spring to fall",timezone:"America/Chicago"},
    options:{school:[{id:"campus-1",label:"West School"}],grade:[{id:"4",label:"Grade 4"}],subject:[],window:[]},
    dataAsOf:"2026-11-15T01:00:00Z",definitionVersion:"test-1",status:"partial",boardExportAllowed:true,
    rows:[
      {dimension:"summary",groupId:"",groupLabel:"",metricId:"learners",status:"measured",value:40,denominator:70},
      {dimension:"school",groupId:"campus-1",groupLabel:"West School",metricId:"learners",status:"measured",value:36,denominator:58},
      {dimension:"subject",groupId:"reading",groupLabel:"Reading",metricId:"change",status:"suppressed",value:99777,denominator:88777},
    ],
  };
}
function setupBridge(role = "district_admin") {
  const calls: string[] = [];
  const user = {role,tenantId:district.id,userId:"admin"};
  const deps: InsightsBridgeDeps<typeof user> = {
    getSession:async () => user,
    resolveCampus:async selected => ({schoolId:selected === campus.id ? campus.id : null,tenantId:user.tenantId,session:user}),
    read:async path => { calls.push(path); return {kind:"ok",body:fixture(role === "school_admin" ? campus : district)}; },
    boardTransportReady:() => false,
  };
  const handle = (params: string) => readProtectedInsights(new Request("https://example.test/api/district-launch/insights?" + params), deps);
  return {deps,calls,handle};
}
it("binds district reporting to a verified grant and sends only the published representation", async () => {
  const {calls,handle} = setupBridge();
  const result = await handle("view=district");
  assert.equal(result.status,200); assert.equal(result.headers.get("cache-control"),"private, no-store");
  const raw = await result.text(); assert.doesNotMatch(raw,/99777|88777|issuer|complementarySuppression/);
  assert.equal(JSON.parse(raw).boardExportAllowed,false);
  assert.equal(calls[0],"/api/reports/districts/district-1/insights?");
});
it("refuses another campus, another role, and requests supplying their own tenant or duplicate filters", async () => {
  const {calls,handle} = setupBridge("school_admin");
  assert.equal((await handle("view=school&campus=other")).status,403);
  assert.equal((await handle("view=district")).status,403);
  assert.equal((await handle("view=school&tenantId=forged")).status,400);
  assert.equal((await handle("view=school&campus=campus-1&grade=3&grade=4")).status,400);
  assert.equal(calls.length,0);
  const response = await handle("view=school&campus=campus-1");
  assert.equal(response.status,200); assert.deepEqual((await response.json()).options.school,[]);
});
it("withholds legacy, unsuppressed, mis-scoped and stale frozen snapshots", async () => {
  const {handle,deps} = setupBridge();
  for (const changes of [
    {contract:"old"}, {issuer:"legacy"}, {tenantId:"other"},
    {scope:{...district,id:"wrong"}}, {disclosure:{...disclosure,minimumContributors:4}},
    {disclosure:{...disclosure,complementarySuppression:false}}, {snapshotId:"another"},
  ]) {
    deps.read=async()=>({kind:"ok",body:{...fixture(),...changes}});
    assert.equal((await handle("view=district&snapshotId=snapshot-01")).status,503);
  }
});
it("accepts a job only for the requested aggregate snapshot, format and job id", () => {
  const job={id:"j",snapshotId:"snap",format:"csv",status:"ready"};
  assert.equal(readJob(job,"snap","csv","j").status,"ready");
  assert.throws(()=>readJob(job,"foreign","csv")); assert.throws(()=>readJob(job,"snap","pdf"));
  assert.throws(()=>readJob(job,"snap","csv","other-job"));
});
async function render(scope: InsightScope, screen: "DA6"|"SA4"|"DA8", adapter: InsightsAdapter) {
  const el=document.createElement("div");document.body.append(el);
  const root=createRoot(el);
  await React.act(async()=>{ root.render(<Insights scopeId={scope.id} screen={screen} adapter={adapter}/>); });
  return {el,clean:async()=>{await React.act(async()=>root.unmount());el.remove();}};
}
it("renders an aggregate district dashboard, drills by campus, and preserves the frozen board link", async () => {
  const filtersSeen: InsightFilters[]=[];
  const adapter: InsightsAdapter={...pendingInsights,read:async (scope,filters) => {
    filtersSeen.push(filters);return parseSnapshot(fixture(scope,filters),scope,filters,null);
  }};
  const {el,clean}=await render(district,"DA6",adapter);
  try {
    assert.match(el.textContent || "",/40 \/ 70/);assert.match(el.textContent || "",/Group too small/);
    assert.doesNotMatch(el.textContent || "",/99777|88777/);assert.match(el.textContent || "",/delayed or incomplete/);
    const link=el.querySelector<HTMLAnchorElement>('a[href*="snapshot="]');assert.match(link?.href || "",/snapshot=snapshot-01/);
    await React.act(async()=>{ Array.from(el.querySelectorAll("button")).find(b=>b.textContent==="View West School")!.click(); });
    assert.equal(filtersSeen.at(-1)?.school,campus.id);assert.match(el.textContent || "",/Grade detail/);
  } finally { await clean(); }
});
it("locks school scope and distinguishes empty from suppressed cohorts", async () => {
  for (const [status,word] of [["empty","No reportable activity"],["suppressed","No publishable cohort"]]) {
    const adapter:InsightsAdapter={...pendingInsights,read:async (scope,filters) => parseSnapshot({...fixture(scope,filters),status},scope,filters,null)};
    const {el,clean}=await render(campus,"SA4",adapter);
    try { assert.match(el.textContent || "",new RegExp(word));assert.equal(el.querySelectorAll("select").length,3);
      assert.equal(el.querySelector('a[href*="da8"]'),null);assert.doesNotMatch(el.textContent || "",/40 \/ 70/); }
    finally { await clean(); }
  }
});
it("binds a board export to its current snapshot and disables a withheld snapshot", async () => {
  let started=0;
  const adapter:InsightsAdapter={...pendingInsights,
    read:async (scope,filters)=>parseSnapshot(fixture(scope,filters),scope,filters,null),
    startExport:async (_scope,snapshot,format,key)=>{started++;assert.equal(snapshot.snapshotId,"snapshot-01");assert.ok(key);
      return {id:"job",snapshotId:snapshot.snapshotId,format,status:"queued"}; }
  };
  const {el,clean}=await render(district,"DA8",adapter);
  try {await React.act(async()=>{Array.from(el.querySelectorAll("button")).find(b=>b.textContent==="Prepare export")!.click();});
    assert.equal(started,1);assert.match(el.textContent || "",/Export status: queued/);
    assert.equal(Array.from(el.querySelectorAll("button")).filter(b=>b.textContent==="Download PDF").length,0);
  } finally {await clean();}
  adapter.read=async(scope,filters)=>parseSnapshot({...fixture(scope,filters),boardExportAllowed:false},scope,filters,null);
  const second=await render(district,"DA8",adapter);
  try { assert.match(second.el.textContent || "", /Board exports are unavailable/);assert.equal(second.el.querySelector("button"),null); }
  finally {await second.clean();}
});
it("keeps upstream permission, expiry and an uninstalled contract separate",async()=>{
  const {handle,deps}=setupBridge();
  for(const [state,status,expected] of [["permission_limited",403,403],["unavailable",410,410],["not_configured",404,503]] as const) {
    deps.read=async()=>({kind:"failed",state,status});assert.equal((await handle("view=district")).status,expected);
  }
  deps.getSession=async()=>null;assert.equal((await handle("view=district")).status,401);
});
it("loads a frozen board snapshot and retries a transport failure without changing the export operation key",async()=>{
  const seen:(string|null)[]=[];const keys:string[]=[];
  const adapter: InsightsAdapter={...pendingInsights,
    read:async(scope,filters,id)=>{seen.push(id);return parseSnapshot(fixture(scope,filters),scope,filters,id);},
    startExport:async(_s,ss,format,key)=>{keys.push(key);if(keys.length===1)throw Error("Offline");
      return {id:"job",snapshotId:ss.snapshotId,format,status:"expired"};}
  };
  const div=document.createElement("div");document.body.append(div);const root=createRoot(div);
  try {
    await React.act(async()=>root.render(<Insights screen="DA8" scopeId={district.id} snapshotId="snapshot-01" adapter={adapter}/>));
    const request=()=> Array.from(div.querySelectorAll("button")).find(b=>b.textContent==="Prepare export")!.click();
    await React.act(async()=>request());assert.ok(div.querySelector('[role="alert"]'));
    await React.act(async()=>request());assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
    assert.match(div.textContent||"",/Export status: expired/);assert.deepEqual(seen,["snapshot-01"]);
  } finally {await React.act(async()=>root.unmount());div.remove();}
});
it("drops a previous district's pending response when the authenticated scope changes",async()=>{
  let release=()=>{};const wait=new Promise<void>(r=>{release=r;});
  const adapter: InsightsAdapter={...pendingInsights,
    read:async(scope,filters)=>{if(scope.id==="old-district")await wait;
      return parseSnapshot({...fixture(scope,filters),scope:{...scope,label:scope.id}},scope,filters,null);}
  };
  const div=document.createElement("div");const root=createRoot(div);
  try {
    await React.act(async()=>root.render(<Insights screen="DA6" scopeId="old-district" adapter={adapter}/>));assert.match(div.textContent||"",/Loading insights/);
    await React.act(async()=>root.render(<Insights screen="DA6" scopeId="current-district" adapter={adapter}/>));assert.match(div.textContent||"",/current-district/);
    await React.act(async()=>release());assert.doesNotMatch(div.textContent||"",/old-district/);
  } finally {await React.act(async()=>root.unmount());}
});

it("requires a board-audience release for the same frozen snapshot before previewing any board values",async()=>{
  const {handle,deps,calls}=setupBridge();
  const query="view=district&audience=board&snapshotId=snapshot-01";
  assert.equal((await handle(query)).status,403);
  assert.match(calls.at(-1) || "",/audience=board/);
  deps.read=async()=>({kind:"ok",body:{...fixture(),disclosure:{...disclosure,boardReleased:true,boardSnapshotId:"earlier"}}});
  assert.equal((await handle(query)).status,403);
  deps.read=async()=>({kind:"ok",body:{...fixture(),disclosure:{...disclosure,boardReleased:true,boardSnapshotId:"snapshot-01"}}});
  assert.equal((await handle(query)).status,200);
  const campusCheck=setupBridge("school_admin");
  assert.equal((await campusCheck.handle("view=school&campus=campus-1&audience=board")).status,400);
  assert.equal(campusCheck.calls.length,0);
});
