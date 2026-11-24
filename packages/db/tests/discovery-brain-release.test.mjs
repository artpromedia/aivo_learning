import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

// Default: ephemeral PostgreSQL container using the package's declared dependencies.
// CI without Docker may select an installed PGlite module via its file URL.
async function connect() {
  if (process.env.DISCOVERY_PGLITE_MODULE) {
    const { PGlite } = await import(process.env.DISCOVERY_PGLITE_MODULE);
    const pg = new PGlite();
    return { exec:s => pg.exec(s), query:async(s, bindings=[]) => (await pg.query(s,bindings)).rows, close:() => pg.close() };
  }
  const { PostgreSqlContainer } = await import("@testcontainers/postgresql");
  const postgres = (await import("postgres")).default;
  const container = await new PostgreSqlContainer("postgres:16-alpine").start();
  const sql = postgres(container.getConnectionUri(), {max:1});
  return {exec:s => sql.unsafe(s),query:(s,bindings=[]) => sql.unsafe(s,bindings),
    close:async() => { await sql.end(); await container.stop(); }};
}
const fixture = `
CREATE TABLE tenants (id uuid primary key);
CREATE TABLE learners (id uuid primary key,tenant_id uuid not null,user_id uuid,functioning_level text);
CREATE TABLE consents (id uuid primary key default gen_random_uuid(),subject_id uuid,consent_type text,actor_id uuid,
  granted boolean,effective_from timestamptz,effective_until timestamptz,created_at timestamptz default now(),revoked_at timestamptz);
CREATE TABLE learner_adaptive_profiles(id uuid primary key,tenant_id uuid,learner_id uuid,profile_version int,enrolled_grade text,
  target_curriculum_grade text,academic_placements jsonb,access_profile jsonb,accommodations jsonb,field_provenance jsonb,synthesis_profile jsonb,
  revision_reason text,review_status text,guardian_review_status text default 'pending',reviewed_by uuid,reviewed_at timestamptz,
  effective_at timestamptz,assessed_at timestamptz,synthesis_version text,assessment_method text,unique(learner_id,profile_version));
CREATE TABLE brain_seed_templates(id uuid primary key default gen_random_uuid(),functioning_level text,version int,template jsonb,kt_priors jsonb);
CREATE TABLE brain_states(id uuid primary key,tenant_id uuid,learner_id uuid,learning_profile_revision_id uuid,learning_profile_version int,
    approval_status text,mastery_levels jsonb,active_accommodations jsonb,active_tutors jsonb,functional_curriculum jsonb,
    functioning_level_profile jsonb,episodic_memory jsonb default '[]',version int default 1,state_seq integer default 0,updated_at timestamptz);
CREATE TABLE brain_state_snapshots(brain_state_id uuid references brain_states(id),learner_id uuid);
CREATE TABLE lesson_sessions(id uuid primary key default gen_random_uuid(), tenant_id uuid,learner_id uuid,brain_state_id text,profile_revision_id uuid,
  status text,content_type text,session_data jsonb);
CREATE TABLE adaptive_baseline_sessions(id uuid,learner_id uuid,status text);
`;

test("candidate, approval and lifecycle use one learner-scoped brain",async t => {
  const db = await connect(); t.after(()=>db.close());
  await db.exec(fixture);
  for(const filename of ["0432_discovery_player.sql","0433_discovery_brain_release.sql"]) {
    const sql = await readFile(new URL("../drizzle/"+filename,import.meta.url),"utf8");
    for(const step of sql.split("--> statement-breakpoint")) if(step.trim()) await db.exec(step);
  }
  const [tenant,otherTenant,child,otherChild,user,actor,session,report,revision] = Array.from({length:9},randomUUID);
  const q = db.query;
  const call = async (name,...args) => (await q("SELECT * FROM "+name+"("+args.map((_,i)=>"$"+(i+1)).join(",")+")",args))[0];
  await q("INSERT INTO tenants VALUES ($1),($2)",[tenant,otherTenant]);
  await q("INSERT INTO learners VALUES ($1,$2,$3,'NON_VERBAL'),($4,$5,NULL,'STANDARD')",[child,tenant,user,otherChild,otherTenant]);
  await q("INSERT INTO consents(subject_id,consent_type,granted) VALUES($1,'child_data_collection',true)",[user]);
  const reserve=()=>call("reserve_discovery_brain",tenant,child);
  const gate=()=>call("discovery_brain_gate",tenant,child);
  const {reserve_discovery_brain:bid}=await reserve();
  assert.equal((await reserve()).reserve_discovery_brain,bid);
  assert.equal((await gate()).active_revision_id,null);
  assert.equal((await q("SELECT * FROM brain_states")).length,0);
  await assert.rejects(call("reserve_discovery_brain",otherTenant,child));
  await q("INSERT INTO discovery_player_runs(id,tenant_id,learner_id,enrolled_grade,reported,engine_context,phase) VALUES($1,$2,$3,'4','{}','{}','finalizing')",[session,tenant,child]);
  const measurement={subjectKey:"reading",gradeLow:3,gradeHigh:3,scaleDigest:"a".repeat(64)};
  const row={key:"reading",domain:"ELA",strand:"Reading comprehension",status:"measured_point",result:"Grade 3",
      confidence:"moderate",evidence:"Independent reviewed items",nextStep:"Recheck comprehension",sourceRefs:["i1","i2"],measurement};
  const h={schemaVersion:"aivo.discovery.results/1",id:report,learnerId:child,sessionId:session,profileVersion:1,
    enrolledGrade:"4",completedAt:"2026-04-14T12:00:00Z",rows:[row],supports:["AAC"]};
  const doc={schemaVersion:"aivo.discovery.profile/1",learnerId:child,enrolledGrade:"4",observed:[row],
    reported:{supports:["aac"],theme:"trains",sourceRefs:["teacher/meeting1"],fields:[{field:"support",value:"aac",source:"iep",refs:["plan-a"]}]},
    report:h,academicPlacements:{reading:{...measurement,currentIndependentLevel:"2-3"}},conflicts:[]};
  const stage=(d=doc)=>call("stage_discovery_brain",tenant,child,session,report,revision,1,JSON.stringify(d));
  await assert.rejects(stage(),/master seed unavailable/);
  assert.equal((await q("SELECT * FROM learner_adaptive_profiles")).length,0);
  const seed = version=>q("INSERT INTO brain_seed_templates(functioning_level,version,template,kt_priors) VALUES('NON_VERBAL',$1,$2,'{}')",
     [version,JSON.stringify({mastery_levels:{focus:0.2},active_accommodations:["visual"],active_tutors:["reading"],functional_curriculum:{}})]);
  await seed(1);
  const wrong=structuredClone(doc); wrong.academicPlacements.reading.gradeLow=4;
  await assert.rejects(stage(wrong),/lacks scoped measurement/);
  const other=structuredClone(doc); other.report.learnerId=otherChild;
  await assert.rejects(stage(other),/mismatched discovery/);
  await stage(); await stage();
  assert.equal((await gate()).active_revision_id,null);
  assert.equal((await q("SELECT * FROM discovery_brain_versions")).length,1);
  await assert.rejects(q("UPDATE learner_adaptive_profiles SET review_status='approved' WHERE id=$1",[revision]));
  await q("UPDATE discovery_player_runs SET phase='review',report_id=$2,profile_version=1,profile_revision=$3,report=$4 WHERE id=$1",[session,report,revision,JSON.stringify(h)]);
  const launch=(id)=>q("INSERT INTO lesson_sessions(tenant_id,learner_id,brain_state_id,profile_revision_id,status,content_type,session_data) VALUES($1,$2,$3,$4,'IN_PROGRESS','LESSON',$5)",
    [tenant,child,bid,id,JSON.stringify({lessonShell:{governingProfileRevisionId:id}})]);
  await assert.rejects(launch(revision),/no longer matches/);
  const approve=(r,p,n,role)=>call("approve_discovery_brain",tenant,child,session,r,p,n,actor,role);
  await assert.rejects(approve(report,revision,1,"caregiver"));
  await approve(report,revision,1,"teacher"); await approve(report,revision,1,"parent");
  assert.equal((await gate()).active_revision_id,revision);
  assert.equal((await q("SELECT * FROM discovery_brain_events WHERE action='approved'")).length,1);
  assert.equal((await q("SELECT academic_placements FROM learner_adaptive_profiles WHERE id=$1",[revision]))[0].academic_placements.reading.gradeLow,3);
  await q("UPDATE brain_states SET episodic_memory='[\"prior lesson\"]',mastery_levels='{\"focus\":0.9}' WHERE id=$1",[bid]);
  await assert.rejects(q("UPDATE brain_states SET active_tutors='[]' WHERE id=$1",[bid]));
  const revise=(p,op,change)=>call("revise_discovery_brain",tenant,child,p,op,JSON.stringify(change),actor,"parent");
  const version=async()=> (await q("SELECT profile_revision AS p,report_id AS r,profile_version AS n,report FROM discovery_player_runs WHERE id=$1",[session]))[0];
  await assert.rejects(revise(revision,"correction",{supports:[]}),/protected support/);
  await revise(revision,"correction",{theme:"blocks"});
  const second=await version(); assert.equal(second.n,2); assert.equal((await gate()).active_revision_id,revision);
  const original = (await q("SELECT report FROM discovery_player_report_history WHERE run_id=$1 AND report_id=$2",[session,report]))[0].report;
  assert.deepEqual(original,h);
  const [firstVersion] = await q("SELECT profile,approved_at FROM discovery_brain_versions WHERE session_id=$1 AND report_id=$2 AND learner_id=$3",[session,report,child]);
  assert.equal(firstVersion.profile.reported.theme,"trains"); assert.ok(firstVersion.approved_at);
  const [secondVersion] = await q("SELECT profile,approved_at FROM discovery_brain_versions WHERE session_id=$1 AND report_id=$2 AND learner_id=$3",[session,second.r,child]);
  assert.equal(secondVersion.profile.reported.theme,"blocks"); assert.equal(secondVersion.approved_at,null);
  assert.deepEqual(second.report.rows,[row]); await assert.rejects(approve(report,revision,1,"parent"));
  await approve(second.r,second.p,2,"parent");
  await launch(second.p); await assert.rejects(launch(revision),/no longer matches/);
  await seed(2); await revise(second.p,"master_update",{});
  const third=await version(); await approve(third.r,third.p,3,"parent");
  const [brain]=await q("SELECT * FROM brain_states WHERE id=$1",[bid]);
  assert.deepEqual(brain.episodic_memory,["prior lesson"]); assert.equal(brain.mastery_levels.focus,0.9);
  assert.equal(brain.functioning_level_profile.master_brain_version,2);
  await revise(third.p,"rollback",{targetRevisionId:revision});
  const fourth=await version(); await approve(fourth.r,fourth.p,4,"teacher");
  const [restored]=await q("SELECT * FROM brain_states WHERE id=$1",[bid]);
  assert.equal(restored.functioning_level_profile.master_brain_version,1); assert.deepEqual(restored.episodic_memory,["prior lesson"]);
  assert.equal((await q("SELECT count(*)::int AS n FROM brain_states"))[0].n,1);
  assert.equal((await call("discovery_brain_gate",otherTenant,otherChild)).active_revision_id,null);
  await db.exec("CREATE TABLE retained_snapshot (id uuid REFERENCES brain_states(id))");
  await q("INSERT INTO retained_snapshot VALUES($1)",[bid]);
  await q("UPDATE consents SET granted=false,revoked_at=now() WHERE subject_id=$1",[user]);
  assert.equal((await gate()).active_revision_id,null);
  assert.equal((await q("SELECT * FROM discovery_brain_erasures")).length,1);
  assert.equal((await call("drain_discovery_erasures",1)).drain_discovery_erasures,0);
  await db.exec("DROP TABLE retained_snapshot; UPDATE discovery_brain_erasures SET retry_at=now()");
  assert.equal((await call("drain_discovery_erasures",1)).drain_discovery_erasures,1);
  for(const table of ["brain_states","discovery_brain_versions","learner_adaptive_profiles","discovery_player_runs","discovery_player_report_history"])
    assert.equal((await q("SELECT * FROM "+table)).length,0,table);
  assert.equal((await q("SELECT * FROM discovery_brain_events WHERE learner_id IS NOT NULL")).length,0);
  await q("INSERT INTO consents(subject_id,consent_type,granted,created_at) VALUES($1,'child_data_collection',true,now()+interval '1 second')",[user]);
  assert.notEqual((await reserve()).reserve_discovery_brain,bid);
  assert.equal((await gate()).active_revision_id,null);
  await stage();
  await q("DELETE FROM learners WHERE id=$1",[child]);
  // Entering managed discovery must not take a genuinely authorized legacy child offline.
  const oldBrain=randomUUID(),oldRevision=randomUUID(),newRevision=randomUUID(),nextReport=randomUUID(),nextRun=randomUUID();
  await q("INSERT INTO consents(subject_id,consent_type,granted) VALUES($1,'child_data_collection',true)",[otherChild]);
  await q("INSERT INTO learner_adaptive_profiles(id,tenant_id,learner_id,profile_version,review_status,academic_placements) VALUES($1,$2,$3,7,'approved','{}')",[oldRevision,otherTenant,otherChild]);
  await q("INSERT INTO brain_states(id,tenant_id,learner_id,learning_profile_version,learning_profile_revision_id,approval_status,episodic_memory) VALUES($1,$2,$3,7,$4,'approved','[1,2]')",[oldBrain,otherTenant,otherChild,oldRevision]);
  await q("INSERT INTO brain_seed_templates(functioning_level,version,template) VALUES('STANDARD',1,'{}')");
  await call("reserve_discovery_brain",otherTenant,otherChild);
  assert.equal((await call("discovery_brain_gate",otherTenant,otherChild)).active_revision_id,oldRevision);
  assert.equal((await call("next_discovery_profile_version",otherTenant,otherChild)).next_discovery_profile_version,8);
  const updated=structuredClone(doc); updated.learnerId=otherChild;
  Object.assign(updated.report,{learnerId:otherChild,sessionId:nextRun,id:nextReport,profileVersion:8});
  await call("stage_discovery_brain",otherTenant,otherChild,nextRun,nextReport,newRevision,8,JSON.stringify(updated));
  assert.equal((await call("discovery_brain_gate",otherTenant,otherChild)).active_revision_id,oldRevision);
  await call("approve_discovery_brain",otherTenant,otherChild,nextRun,nextReport,newRevision,8,actor,"parent");
  const cutover=await call("discovery_brain_gate",otherTenant,otherChild);
  assert.equal(cutover.active_revision_id,newRevision); assert.equal(cutover.brain_id,oldBrain);
  assert.deepEqual((await q("SELECT episodic_memory FROM brain_states WHERE id=$1",[oldBrain]))[0].episodic_memory,[1,2]);
  assert.equal((await q("SELECT * FROM discovery_brain_registry WHERE learner_id=$1",[child])).length,0);
  assert.equal((await q("SELECT * FROM learner_adaptive_profiles WHERE learner_id=$1",[child])).length,0);
});
