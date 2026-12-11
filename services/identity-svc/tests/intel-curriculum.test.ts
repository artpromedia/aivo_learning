import assert from "node:assert/strict";
import { test } from "node:test";
import { curriculumMetrics } from "../src/lib/intel-curriculum.js";

test("pipeline aggregate counts disjoint conditions, not pages",async()=>{
  const rows=[{n:250,critical:4,alerts:7,failing:2,invalid:0},{n:351,dead:10,failed:5},{n:101},{n:4,expired:2,invalid:0}];
  const report=await curriculumMetrics(async()=>[rows.shift()],true);
  assert.deepEqual(report.alerts,{count:21,worst:"critical"});
  assert.deepEqual(report.review,{count:101,worst:"info"});
  assert.deepEqual(report.sync,{count:351,worst:"critical"});
});
test("no licensing read without compliance, no alert count on failure",async()=>{
  let reads=0;
  const result=await curriculumMetrics(async()=>{reads++;throw new Error("down");},false);
  assert.equal(reads,3);
  assert.equal(result.alerts,null);
  assert.equal(result.licenses,null);
});
