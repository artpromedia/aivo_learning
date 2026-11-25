import assert from "node:assert/strict";
import Fastify from "fastify";
import {registerPlatformOverviewDemoRoutes} from "../src/routes/platform-overview-demo.js";
import {retiredStaffAlias} from "../src/lib/legacy-staff-boundary.js";
import {registerFeatureFlagRoutes,auditedFlagInventory} from "../src/routes/feature-flags.js";
import {verifyRouteRegister} from "../src/lib/verify-route-register.js";
import {adminRouteReview} from "../src/lib/legacy-route-register.js";
import test from "node:test";

test("real onRoute captures all legacy overview and flag registrations and Fastify-derived HEAD routes",async()=>{
 const app=Fastify();
 const mounted:any[]=[];
 app.addHook("onRoute", o=>mounted.push(o));
 registerPlatformOverviewDemoRoutes(app);
 registerFeatureFlagRoutes(app,{} as any);
 await app.ready();
 try {
  const expected=Object.fromEntries(Object.entries(adminRouteReview).filter(([k])=>k.includes('/api/admin/overview/')||k.includes('/api/admin-svc/feature-flags')));
  const actual=verifyRouteRegister(mounted,{retired:retiredStaffAlias,flagInventory:auditedFlagInventory},{expected,testMode:false,release:true});
  assert.equal(actual.checked,18);
  assert.deepEqual(actual.errors,[]);
  for (const [key,disposition] of Object.entries(expected)) if(disposition==='retired') {
   const [method, template]=key.split(' ');
   const r=await app.inject({method:method as any,url:template.replace(':key','generatedLessons')});
   assert.equal(r.statusCode,403);
   assert.equal(r.json().code,'governed_workflow_required');
  }
 } finally {await app.close();}
});
