// Isolated PostgreSQL semantics, fictional participants, invented calibrations.
// Run after workspace build. PGLITE_MODULE can point to a separately installed PGlite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { drizzle } from "drizzle-orm/pglite";
import { computeScaleArtifactDigest } from "@aivo/scoring";
import { applyReviewedReportingScales,buildDiscoveryAcademicPlacements } from "../dist/services/discovery-reporting-scales.js";
import { buildDiscoveryRows } from "../dist/services/discovery-result-builder.js";
const require=createRequire(import.meta.url);
const {PGlite}=require(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const migration=(name)=>readFile(new URL("../../../packages/db/drizzle/"+name,import.meta.url),"utf8");
const uid=(n)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [tenant,child,session,artifactId,releaseId]=[1,2,3,4,5].map(uid);
const digest=(v)=>createHash("sha256").update(v).digest("hex");
const bankHash="sha256:"+digest("synthetic bank");
const sampleHistory=Array.from({length:12},(_,i)=>({
  issue:{activity:{id:uid(i+100),domain:"English language arts",strand:"Reading",supports:[]},section:"ela.reading",
    bankItemId:"fictional-"+i,bankSkillId:"comprehension-"+i%3,bankVersion:"v1",bankContentHash:bankHash,
    bankHash:"snapshot-1",cursor:{bankRef:{bankId:"fictional-bank",bankVersion:"v1",itemPoolSnapshotHash:"snapshot-1"}},
    calibrationVersion:"study-items-v1",contentLanguage:"en",gradeBand:"5",difficulty:0,discrimination:2.3,guessing:0,
    supportedRetest:false,evidenceScope:"reviewed",provenance:{source:"reviewed_bank"}},
  score:{status:"scored",independent:true,eligibleForPlacement:true,barrier:false,credit:i%2}
}));
const document={format:"measurement-scale-artifact/1",artifactId:"fictional-artifact",key:"fictional-reading",version:"1",
  scope:"production",subjectKey:"reading",unit:"grade_equivalent",meaning:"Fictional test scale for comprehension.",
  resolution:1,conversion:[{theta:-2,value:1},{theta:0,value:3},{theta:2,value:5}],
  claimRules:{maxStandardError:0.35,minIndependentItems:6,intervalZ:1.96},
  applicability:{bankId:"fictional-bank",bankVersion:"v1",bankContentHash:bankHash,kernelVersions:["aivo-irt-kernel/1.0.0"],
    estimatorVersions:["aivo-posterior/1.0.0"],enrolledGrades:{min:"3",max:"5"},contentLanguages:["en"]},
  method:{kind:"synthetic-grade-link",sampleSize:123,studyRefs:["fictional-research-for-code-test"]},
  validFrom:"2020-01-01T00:00:00.000Z",validTo:null,
  approval:{approvedBy:"Fictional Reviewer",approvedAt:"2021-01-01T00:00:00.000Z",approvalRefs:["fictional-approval"]}};
async function ledger(pg,history) {
  await pg.query("DELETE FROM discovery_player_servings WHERE run_id=$1",[session]);
  for (const [ordinal,{issue,score}] of history.entries()) {
    await pg.query(`INSERT INTO discovery_player_servings(id,run_id,ordinal,private_issue,attempt_id,response,score,submitted_at,actor_id,capability)
    VALUES ($1,$2,$3,$4,$5,'{}',$6,now(),$7,'learner_self')`,[issue.activity.id,session,ordinal,JSON.stringify(issue),"a"+ordinal,JSON.stringify(score),child]);
  }
}
async function addRelease(pg,d,scaleId=artifactId,edition=releaseId) {
  const hash=computeScaleArtifactDigest(d,digest);
  await pg.query(`INSERT INTO measurement_scale_artifacts(id,artifact_id,artifact_key,version,digest,scope,subject_key,unit,
    method,applicability,conversion,resolution,validity_from,approved_by,approved_at,approval_refs,document)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [scaleId,d.artifactId,d.key,d.version,hash,d.scope,d.subjectKey,d.unit,JSON.stringify(d.method),JSON.stringify(d.applicability),JSON.stringify(d.conversion),
     d.resolution,d.validFrom,d.approval.approvedBy,d.approval.approvedAt,JSON.stringify(d.approval.approvalRefs),JSON.stringify(d)]);
  await pg.query(`INSERT INTO discovery_reporting_releases(id,tenant_id,scale_id,section,content_language,construct_label,items,
    min_independent,min_distinct_skills,item_review_ref,item_reviewed_by,item_reviewed_at,release_ref,released_by,released_at)
    VALUES ($1,$2,$3,'ela.reading','en','Reading comprehension',$4,6,2,'fictional-item-review','Review A',now(),'fictional-release','Review B',now())`,
    [edition,tenant,scaleId,JSON.stringify(sampleHistory.map(({issue})=>({itemId:issue.bankItemId,skill:issue.bankSkillId,calibration:issue.calibrationVersion})))]);
  return d.key+"@"+d.version+"#"+hash;
}
test("released review, source ledger, consent, scale precision, exclusions and SQL immutability",async(t)=>{
  const pg=new PGlite();
  const db=drizzle(pg);
  const originalPins=process.env.AIVO_SCALE_ARTIFACT_PINS;
  try {
    await pg.exec(`CREATE TABLE tenants(id uuid PRIMARY KEY); CREATE TABLE learners(id uuid PRIMARY KEY,tenant_id uuid,user_id uuid);
    CREATE TABLE learner_profiles(id uuid PRIMARY KEY); CREATE TABLE adaptive_baseline_sessions(id uuid PRIMARY KEY,learner_id uuid,status text);
    CREATE TABLE consents(id uuid PRIMARY KEY,subject_id uuid,consent_type text,granted boolean,revoked_at timestamptz,
      effective_from timestamptz,effective_until timestamptz,created_at timestamptz);`);
    await pg.exec(await migration("0298_p02_measurement_scale_artifacts.sql"));
    await pg.exec(await migration("0432_discovery_player.sql"));
    const brain=await migration("0433_discovery_brain_release.sql");
    const consent=brain.split("--> statement-breakpoint").find(s=>s.includes("CREATE FUNCTION discovery_has_consent("));
    assert.ok(consent,"actual migration consent function must exist");
    await pg.exec(consent);
    await pg.exec(await migration("0434_discovery_reporting_scales.sql"));
    await pg.query("INSERT INTO tenants VALUES ($1)",[tenant]);
    await pg.query("INSERT INTO learners VALUES ($1,$2,NULL)",[child,tenant]);
    await pg.query("INSERT INTO consents(id,subject_id,consent_type,granted,created_at) VALUES($1,$2,'child_data_collection',true,now())",[uid(6),child]);
    await pg.query("INSERT INTO discovery_player_runs(id,tenant_id,learner_id,enrolled_grade,reported,engine_context,phase) VALUES($1,$2,$3,'4','{}','{}','finalizing')",[session,tenant,child]);
    await ledger(pg,sampleHistory);
    let history=sampleHistory;
    const apply=async(overrides={})=>db.transaction(tx=>applyReviewedReportingScales(tx,{
      tenantId:tenant,learnerId:child,sessionId:session,history,rows:buildDiscoveryRows(history),...overrides}));
    const states=async()=> (await apply()).map(s=>s.status);
    delete process.env.AIVO_SCALE_ARTIFACT_PINS;
    await t.test("bank authored Grade 5 never becomes a measurement without an approved release",async()=>{
      assert.deepEqual(await states(),["instructional_start"]);
    });
    const pin=await addRelease(pg,document);
    process.env.AIVO_SCALE_ARTIFACT_PINS=pin;
    await t.test("Grade 4 enrollee gets reviewed Grade 3 reading, structured for the first lesson",async()=>{
      const [row]=await apply();
      assert.equal(row.result,"Reading comprehension: Grade 3.");
      assert.equal(row.measurement.gradeLow,3); assert.equal(row.measurement.gradeHigh,3);
      assert.equal(row.measurement.releaseId,releaseId); assert.equal(row.sourceRefs.length,12);
      const placements=buildDiscoveryAcademicPlacements([row],"4","2026-06-01T12:00:00Z");
      assert.equal(placements.reading.currentInstructionalLevel,"3");
      assert.equal(placements.reading.targetGrade,"4"); assert.equal(placements.reading.scaleDigest,row.measurement.scaleDigest);
      assert.equal(placements.writing,undefined); assert.deepEqual(await apply(),[row]);
    });
    await t.test("wrong pin or grade population yields the unchanged instructional row",async()=>{
      process.env.AIVO_SCALE_ARTIFACT_PINS=pin+"x"; assert.deepEqual(await states(),["instructional_start"]);
      process.env.AIVO_SCALE_ARTIFACT_PINS=pin;
      await pg.exec("UPDATE discovery_player_runs SET enrolled_grade='11'"); assert.deepEqual(await states(),["instructional_start"]);
      await pg.exec("UPDATE discovery_player_runs SET enrolled_grade='4'");
    });
    await t.test("scope, withdrawn consent and forged out-of-run history cannot return a scoped result",async()=>{
      await assert.rejects(()=>apply({learnerId:uid(404)})); await assert.rejects(()=>apply({tenantId:uid(405)}));
      await assert.rejects(()=>apply({history:[]}));
      await pg.exec("UPDATE consents SET revoked_at=now()"); await assert.rejects(()=>apply());
      await pg.exec("UPDATE consents SET revoked_at=NULL");
    });
    await t.test("wrong bank, language, item review, calibration, presentation or duplicated anchor fails closed",async()=>{
      for(const patch of [{bankContentHash:"wrong"},{bankVersion:"wrong"},{bankSkillId:"spelling"},{contentLanguage:"es"},
          {bankItemId:"unreviewed"},{bankItemId:sampleHistory[1].issue.bankItemId,bankSkillId:sampleHistory[1].issue.bankSkillId},
          {calibrationVersion:"unstudied"},{provenance:{source:"model_frame",promptVersion:"unreleased"}}]) {
        history=structuredClone(sampleHistory); Object.assign(history[0].issue,patch); await ledger(pg,history);
        assert.equal((await apply())[0].measurement,undefined);
      }
      history=sampleHistory;
    });
    await t.test("short, supplemental, accommodated reading, supported retest and all-correct samples keep their scope",async()=>{
      for(const sample of [sampleHistory.slice(0,4),...["probe","read","supported","ceiling"].map(mode=>sampleHistory.map(s=>{
        const item=structuredClone(s);
        if(mode==="probe") {item.issue.evidenceScope="supplemental";item.score.eligibleForPlacement=false;}
        if(mode==="read") item.issue.activity.supports=["readPassage"];
        if(mode==="supported") item.issue.supportedRetest=true;
        if(mode==="ceiling") item.score.credit=1;
        return item;
      }))]) {history=sample;await ledger(pg,history);assert.equal((await apply())[0].measurement,undefined);}
      history=sampleHistory;await ledger(pg,history);
    });
    await t.test("an authorized interval is retained when stricter release precision precludes a point",async()=>{
      await pg.exec("UPDATE discovery_reporting_releases SET withdrawn_at=now(),withdrawal_reason='fictional supersession'");
      await assert.rejects(()=>pg.exec("UPDATE discovery_reporting_releases SET construct_label='Spelling'"));
      await assert.rejects(()=>pg.exec("DELETE FROM discovery_reporting_releases"));
      await assert.rejects(()=>pg.exec("TRUNCATE discovery_reporting_releases"));
      assert.deepEqual(await states(),["instructional_start"]);
      const strict={...document,artifactId:"fictional-strict",version:"2",
        claimRules:{...document.claimRules,maxStandardError:0.05}};
      process.env.AIVO_SCALE_ARTIFACT_PINS=await addRelease(pg,strict,uid(401),uid(402));
      const [range]=await apply(); assert.equal(range.status,"measured_range");
      assert.ok(range.measurement.gradeHigh>range.measurement.gradeLow);
      const placement=buildDiscoveryAcademicPlacements([range],"4","2026-06-01T12:00:00Z").reading;
      assert.equal(placement.exactGradeEquivalent,null); assert.equal(placement.currentIndependentLevel,null);
      assert.equal(placement.gradeLow,range.measurement.gradeLow);
      await pg.exec("UPDATE measurement_scale_artifacts SET withdrawn_at=now(),withdrawn_reason='fictional withdrawal' WHERE version='2'");
      assert.equal((await apply())[0].measurement,undefined);
    });
  } finally {
    if(originalPins===undefined) delete process.env.AIVO_SCALE_ARTIFACT_PINS; else process.env.AIVO_SCALE_ARTIFACT_PINS=originalPins;
    await pg.close();
  }
});
