import {test} from "node:test";
import assert from "node:assert/strict";
import {ensureDeviceInvitationIssuer} from "../ops/device-invitation-issuer.mts";

const primary = {userId:"parent", tenantId:"family"};
const recipient = {userId:"recipient", tenantId:"e2e"};
const issuer = {userId:"issuer", tenantId:"e2e"};
const input = {primary, recipient, collaborationLearnerId:"shared-learner", parentEmail:"parent@example.test",
  parentPassword:"synthetic-parent-password", recipientEmail:"caregiver@example.test", allowCreate:true};
const row = {source:"family", role:"parent", active:true, verifiedParent:true, membershipId:"membership",
  learnerId:"device-learner", learnerName:"E2E Device Invitation Learner"};
const holder = {userId:issuer.userId, tenantId:issuer.tenantId, role:"CAREGIVER", deactivated:false};

function fixture({holders = [holder], contexts = [], ready = "new", ended = false} = {}) {
  const calls = [];
  const io = {
    holders:async () => { calls.push("lookup"); return holders; },
    seedAccount:async (body) => { calls.push("seed"); assert.equal(body.verifyEmail,true); assert.equal(body.role,"CAREGIVER"); return {userId:issuer.userId}; },
    tokenSession:async () => { calls.push("sign-in"); return issuer; },
    verifiedProfile:async () => true,
    journey:async (session, method, path, body) => {
      calls.push(method+" "+path);
      if (path === "/contexts") return {principalId:session.userId,contexts,hasEndedRelationships:ended};
      assert.equal(path,"/onboarding");
      if (method === "GET") return {state:ready};
      assert.deepEqual(body,{learnerName:row.learnerName,declared:true});
      assert.equal(session.userId,issuer.userId);
      contexts = [row];
      return {state:"ready", source:"family", learnerId:row.learnerId, membershipId:row.membershipId};
    },
  };
  return {calls,io};
}

test("uses the primary only with matching live family authority in the recipient's tenant", async () => {
  const shared = {...primary,tenantId:recipient.tenantId};
  const {io,calls} = fixture({contexts:[{...row,learnerId:input.collaborationLearnerId}]});
  const result = await ensureDeviceInvitationIssuer({...input,primary:shared},io);
  assert.equal(result.session,shared);
  assert.equal(result.learnerId,input.collaborationLearnerId);
  assert.deepEqual(calls,["GET /contexts"]);
});

test("provisions an absent, distinct issuer and re-reads actual source membership after onboarding",async () => {
  const {io,calls} = fixture({holders:[]});
  const result = await ensureDeviceInvitationIssuer(input,io);
  assert.deepEqual(result,{session:issuer,source:"family",learnerId:"device-learner",membershipId:"membership"});
  assert.deepEqual(calls,["lookup","seed","sign-in","GET /contexts","GET /onboarding","POST /onboarding","GET /contexts"]);
});

test("reuses the dedicated actor without reseeding or creating a learner",async () => {
  const {io,calls} = fixture({contexts:[row]});
  assert.equal((await ensureDeviceInvitationIssuer({...input,allowCreate:false},io)).session,issuer);
  assert.deepEqual(calls,["lookup","sign-in","GET /contexts"]);
});

test("district or inactive authority cannot substitute for verified family authority",async () => {
  for (const variant of [{source:"district"},{active:false},{verifiedParent:false},{role:"caregiver"}]) {
    const {io,calls} = fixture({contexts:[{...row,...variant}]});
    await assert.rejects(ensureDeviceInvitationIssuer(input,io),/journey history/);
    assert.ok(!calls.includes("POST /onboarding"));
  }
});

test("does not seed or modify existing bad, ambiguous or other-tenant identities",async () => {
  for (const holders of [[{...holder,tenantId:"wrong"}],[{...holder,deactivated:true}],[{...holder,role:"PARENT"}],[holder,holder]]) {
    const {io,calls} = fixture({holders});
    await assert.rejects(ensureDeviceInvitationIssuer(input,io));
    assert.deepEqual(calls,["lookup"]);
  }
  const {io,calls} = fixture();
  io.tokenSession=async()=>{throw new Error("credential rejected")};
  await assert.rejects(ensureDeviceInvitationIssuer(input,io),/credential rejected/);
  assert.deepEqual(calls,["lookup"]);
});

test("verification, recipient/issuer identity, lease and returned context are required",async () => {
  {
    const {io,calls}=fixture({holders:[]});
    await assert.rejects(ensureDeviceInvitationIssuer({...input,allowCreate:false},io));
    assert.deepEqual(calls,["lookup"]);
  }
  for(const session of [{...issuer,tenantId:"other"},{...issuer,userId:recipient.userId}]) {
    const {io,calls}=fixture();
    io.tokenSession=async()=>session;
    await assert.rejects(ensureDeviceInvitationIssuer(input,io));
    assert.ok(!calls.includes("GET /contexts"));
  }
  {
    const {io}=fixture();
    io.verifiedProfile=async()=>false;
    await assert.rejects(ensureDeviceInvitationIssuer(input,io),/verified address/);
  }
  {
    const {io}=fixture();
    io.journey=async()=>({principalId:"someone-else",contexts:[row],hasEndedRelationships:false});
    await assert.rejects(ensureDeviceInvitationIssuer(input,io),/signed-in principal/);
  }
});

test("does not replace a removed membership or a ready learner with a new one", async () => {
  for (const shape of [{ended:true},{ready:"ready"}]) {
    const {io,calls}=fixture(shape);
    await assert.rejects(ensureDeviceInvitationIssuer(input,io),/journey history/);
    assert.ok(!calls.includes("POST /onboarding"));
  }
});

test("requires the source-scoped membership to appear on the issuer after onboarding", async () => {
  const {io} = fixture();
  const send = io.journey;
  let onboarded = false;
  io.journey = async (session, method, path, body) => {
    const result = await send(session, method, path, body);
    if (method === "POST") onboarded = true;
    if (onboarded && path === "/contexts") {
      return {principalId:session.userId, contexts:[{...row,membershipId:"another-membership"}], hasEndedRelationships:false};
    }
    return result;
  };
  await assert.rejects(ensureDeviceInvitationIssuer(input,io),/did not establish/);
});
