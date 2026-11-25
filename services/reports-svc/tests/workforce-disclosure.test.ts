// This suite runs under the package's vitest runner ("test": "vitest run");
// a node:test import registers nothing with vitest and the file fails
// collection with "No test suite found in file".
import {test} from "vitest";
import assert from "node:assert/strict";
import {projectCells} from "../src/workforce/disclosure.js";
import {reportMetrics,progressMetrics} from "../src/workforce/metric-catalog.js";
import {mrrByPlan,tenantGrowth,activeUsers} from "../src/registry/platform.reports.js";
import {seatUtilization} from "../src/registry/district.reports.js";
import {SeedDataSource,seedDataAllowed} from "../src/registry/data-source.js";
test("publication masks small subjects, small numerator and residual without raw fields; preserves real zero and unknown",()=>{
 const base={metricId:"M14",complete:true,protectedSubjects:35,numeratorSubjects:15,complementSubjects:20,eligibleUnits:35,value:15,unit:"count",learnerId:"never-release"};
 const project=(edit:Record<string,unknown>)=>projectCells([{...base,...edit}],["M14"],10)[0];
 assert.deepEqual(project({}),{metricId:"M14",status:"released",value:15,unit:"count"});
 for(const edit of [{protectedSubjects:9,numeratorSubjects:5,complementSubjects:4},{numeratorSubjects:9},{complementSubjects:1}]){
   assert.deepEqual(project(edit),{metricId:"M14",status:"suppressed"});
 }
 assert.equal(project({complete:false}).status,"unavailable");
 assert.equal(project({eligibleUnits:0}).status,"no_eligible_observations");
 assert.deepEqual(project({value:0,numeratorSubjects:0,complementSubjects:35}),{metricId:"M14",status:"released",value:0,unit:"count"});
 assert.throws(()=>projectCells([base],["M14"],9));
});
test("catalog and progress masks use separate role ceilings",()=>{
 assert.deepEqual(reportMetrics("sales","FINANCE"),[]);
 assert.deepEqual(reportMetrics("marketing","LEARN"),[]);
 assert.deepEqual(progressMetrics("finance"),["M11"]);
 assert.ok(reportMetrics("support","SUPPORT").includes("M14"));
});
test("fixture switch cannot enable production sources, unset or unknown environment remains real",()=>{
 const prev={env:process.env.NODE_ENV,deploy:process.env.AIVO_DEPLOYMENT_ENV,flag:process.env.REPORTS_ALLOW_SEED_DATA};
 try {
  process.env.REPORTS_ALLOW_SEED_DATA="1";
  for(const env of ["production","mystery"]){process.env.NODE_ENV=env;assert.equal(seedDataAllowed(),false);}
  delete process.env.NODE_ENV;assert.equal(seedDataAllowed(),false);
  process.env.NODE_ENV="test";process.env.AIVO_DEPLOYMENT_ENV="production";assert.equal(seedDataAllowed(),false);
  delete process.env.AIVO_DEPLOYMENT_ENV;assert.equal(seedDataAllowed(),true);
 } finally {
  for(const [k,v] of [["NODE_ENV",prev.env],["AIVO_DEPLOYMENT_ENV",prev.deploy],["REPORTS_ALLOW_SEED_DATA",prev.flag]]){
   if(v===undefined) delete process.env[k!];else process.env[k!]=v;
  }
 }
});
test("two schools share one tenant subscription and seat pool; same-plan second tenant still counts",async()=>{
 const [fixture]=await new SeedDataSource().tenants();
 const base={...fixture,tenantName:"District A",tenantCreatedAt:"2025-01-01T00:00:00.000Z",mrrUsd:100,plan:"paid",seatsLicensed:50,seatsActive:25};
 const campus={...base,schoolId:"second-campus",name:"Campus B",createdAt:"2026-02-01T00:00:00Z"};
 let facts=[base,campus,{...base,tenantId:"other",tenantName:"District B",mrrUsd:80}];
 const ctx={callerScope:"platform" as const,allowedTenantIds:[base.tenantId],params:{sinceDays:20000,tenantId:base.tenantId},
   dataSource:{tenants:async()=>facts,incidents:async()=>[]}};
 assert.deepEqual((await mrrByPlan.resolve(ctx)).rows,[{plan:"paid",tenants:2,mrrUsd:180}]);
 assert.deepEqual((await seatUtilization.resolve(ctx)).rows,[{name:"District A",seatsLicensed:50,seatsActive:25,utilization:0.5}]);
 assert.equal((await tenantGrowth.resolve(ctx)).rows.length,2);
 assert.equal((await activeUsers.resolve(ctx)).rows.length,2);
 facts=[base,{...campus,mrrUsd:101}];await assert.rejects(async()=>mrrByPlan.resolve(ctx));
});
