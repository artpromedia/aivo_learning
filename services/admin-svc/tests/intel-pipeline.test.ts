import { test } from "node:test";
import assert from "node:assert/strict";
import { pipelineRead } from "../src/lib/intel-pipeline.js";
import type { IntelActor } from "../src/lib/intel-read.js";

const superUser={sub:"operator",tenantId:null,role:"PLATFORM_ADMIN",permissions:["*"],has:()=>true} as IntelActor;
const complete={sources:{count:5,worst:"clear"},sync:{count:354,worst:"critical"},licenses:{count:0,worst:null},
  review:{count:104,worst:"info"},alerts:{count:3,worst:"critical"}};
test("full aggregates exceed console caps and retain explicit zero",async () => {
  const {stages}=await pipelineRead(superUser,async()=>({metrics:complete}));
  assert.equal(stages[1].result.data?.count,354);
  assert.equal(stages[2].result.data?.count,104);
  assert.equal(stages[3].result.state,"empty");
  assert.equal(stages[8].result.state,"not_configured");
  assert.equal(stages[9].result.data?.count,3);
});
test("no identity request without effective wildcard and platform-admin role",async () => {
  for(const role of ["SECURITY","ENGINEERING","DEVOPS","PLATFORM_ADMIN"]){
    let reads=0;
    const {stages}=await pipelineRead({...superUser,role,permissions:["ai:read","platform:read"]},async()=>{
      reads++;return {metrics:complete};
    });
    assert.equal(reads,0);
    assert.equal(stages[0].result.state,"permission_limited");
    assert.equal(stages[3].result.data,null);
  }
});
test("incomplete owners suppress dependent alerts, preserve independent reads",async () => {
  for (const sync of [{count:0,worst:"clear"},{count:7,worst:"info",descriptor:"private"},null]) {
    const {stages}=await pipelineRead(superUser,async()=>({metrics:{...complete,sync}}));
    assert.equal(stages[1].result.data,null);
    assert.equal(stages[9].result.data,null);
    assert.equal(stages[2].result.data?.count,104);
    assert.doesNotMatch(JSON.stringify(stages),/private/);
  }
});
