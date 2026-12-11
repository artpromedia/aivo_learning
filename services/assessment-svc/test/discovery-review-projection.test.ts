import assert from "node:assert/strict";
import test from "node:test";
import { applyReportedCorrection, reviewContext } from "../src/services/discovery-review-context.js";
import { buildDiscoveryRows, type ScoredServing } from "../src/services/discovery-result-builder.js";
import type { ReportedProjection } from "../src/services/discovery-player-context.js";
const parent={sub:"p",role:"PARENT",tenantId:"t"};
const teacher={sub:"t1",role:"TEACHER",tenantId:"t"};
const source:ReportedProjection={supports:["aac","breaks"],sourceRefs:["frozen-family"],theme:"trains",fields:[
  {field:"support",value:"aac",source:"iep_official",refs:[]},
  {field:"support",value:"breaks",source:"primary",owner:"p",sponsor:"family",refs:[]},
  {field:"interest",value:"trains",source:"learner_choice",refs:[]},
  {field:"communicationMode",value:"typed",source:"primary",sponsor:"family",owner:"p",refs:["family-private"]},
  {field:"communicationMode",value:"partner",source:"teacher",sponsor:"district",owner:"t1",refs:["school-private"]},
],conflicts:[{field:"communicationMode",values:[{value:"typed",source:"primary"},{value:"partner",source:"teacher"}]}]};
test("a reviewer can change only their own preference contribution",()=>{
  const changed=applyReportedCorrection(source,parent,"parent",{supports:["untimed"],theme:"art"});
  assert.deepEqual(changed.supports,["aac","untimed"]);
  assert.equal(changed.theme,"trains");
  assert.deepEqual(source.supports,["aac","breaks"]);
  const projected=reviewContext(changed,teacher,"teacher",true);
  assert.ok(projected.fields.some(f=>f.field==="support" && f.value==="aac"));
  assert.ok(projected.fields.some(f=>f.value==="partner" && f.source==="Your report"));
  assert.ok(!JSON.stringify(projected).includes("typed"));
  assert.ok(!JSON.stringify(projected).includes("school-private"));
  assert.equal(projected.conflicts.length,0);
  assert.equal(reviewContext(changed,parent,"parent",false).canCorrect,false);
});
function sample(id:string,strand:string,credit:number|null,status:string,independent:boolean):ScoredServing {
  return {issue:{activity:{id,domain:"English language arts",strand,supports:[]},gradeBand:"3",section:"ela.reading",
    evidenceScope:"reviewed",calibrationVersion:"reviewed-1",supportedRetest:false},
    score:{credit,status,independent,eligibleForPlacement:independent}} as ScoredServing;
}
test("all administered strands survive and an authored item grade cannot produce a measured grade",()=>{
  const rows=buildDiscoveryRows([sample("a","Reading",1,"scored",true),sample("b","Reading",1,"scored",true),
    sample("c","Writing",null,"review_required",false),sample("d","Listening",null,"insufficient",false)]);
  assert.deepEqual(rows.map(r=>r.status),["instructional_start","pending","insufficient"]);
  assert.match(rows[0]!.result,/Grade 3 practice/);
  assert.deepEqual(rows[0]!.sourceRefs,["a","b"]);
  assert.deepEqual(rows,buildDiscoveryRows([sample("a","Reading",1,"scored",true),sample("b","Reading",1,"scored",true),
    sample("c","Writing",null,"review_required",false),sample("d","Listening",null,"insufficient",false)]));
});

test("unverified calibration cannot establish an instructional start", () => {
  const attempts = ["a", "b"].map(id => sample(id, "Reading", 1, "scored", true));
  const rows = buildDiscoveryRows(attempts.map(({ issue, score }) => ({
    issue: { ...issue, calibrationVersion: "provisional-1" }, score,
  })));
  assert.equal(rows[0]!.status, "provisional");
  assert.doesNotMatch(rows[0]!.result, /Grade 3 practice/);
});
