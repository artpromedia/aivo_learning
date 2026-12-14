import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluationPage, type RegistryBinding } from "../src/lib/intel-evaluation.js";

const actor = {sub:"operator",role:"ENGINEERING",permissions:["ai:read","platform:read"]};
const query = {section:"suites" as const,limit:25};
function owner(extra:Record<string,unknown> = {}):RegistryBinding {
  return {
    environment:"test", secret:Buffer.alloc(32,1),
    allowedStates:{suites:new Set(["released"]),holdouts:new Set(),checks:new Set()},
    read:async () => ({snapshot:"r1",response:{section:"suites",result:{
      state:"ok",source:"registry",readAt:"2026-01-01T00:00:00Z",sourceAsOf:null,reasonCode:null,missingSources:[],
      data:{items:[{ref:"suite1",version:"v1",state:"released",signed:false,checkedAt:null,...extra}],nextCursor:"suite1"},
    }}}),
  };
}
test("absent owner cannot imply an empty registry or accept a cursor",async () => {
  assert.equal((await evaluationPage(query,actor))?.result.state,"not_configured");
  assert.equal(await evaluationPage({...query,cursor:"fake"},actor),null);
});
test("redacted keys, versioned states and nullable signatures",async () => {
  for (const signed of [true,false,null]) {
    const page=await evaluationPage(query,actor,owner({signed}));
    assert.equal(page?.result.data?.items[0].signed,signed);
  }
  for (const bad of [{fingerprint:"private"},{reviewer:"private"},{state:"arbitrary"},{ref:"invalid code"}]) {
    const page=await evaluationPage(query,actor,owner(bad));
    assert.equal(page?.result.state,"unavailable");
    assert.equal(page?.result.data,null);
  }
});
test("signed positions cannot replay across actors, grants, sections or environments",async () => {
  const source=owner();
  const cursor=(await evaluationPage(query,actor,source))!.result.data!.nextCursor!;
  const q={...query,cursor};
  assert.equal(await evaluationPage({...q,section:"checks"},actor,source),null);
  assert.equal(await evaluationPage(q,{...actor,sub:"other"},source),null);
  assert.equal(await evaluationPage(q,{...actor,permissions:[]},source),null);
  assert.equal(await evaluationPage(q,actor,{...source,environment:"prod"}),null);
  assert.equal(await evaluationPage({...q,cursor:cursor+"X"},actor,source),null);
  assert.equal((await evaluationPage(q,actor,source))?.result.state,"unavailable");
});
