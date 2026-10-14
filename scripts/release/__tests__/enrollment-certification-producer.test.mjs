import { test } from "node:test";
import assert from "node:assert/strict";
import { issueEnrollmentCertification } from "../issue-enrollment-certification.mjs";
import { certificationDigest, certificationPermitProblems } from "../enrollment-certification-permit.mjs";
import { loadEnrollmentCertificationRun } from "../production-certificate.mjs";
import { certificationProducerWorld, fixtureZip } from "./enrollment-certification-api.fixture.mjs";

test("protected issuer reads independently approved exact plan and genuine digest-verified P01/P11 HOLD archives, never publishes tokens", async () => {
  const { f, args, calls } = certificationProducerWorld();
  const result = await issueEnrollmentCertification(args), permit = result.permits.billing;
  assert.deepEqual(certificationPermitProblems(permit, { ...f.context, certificationKey: f.keys.billing, service: "billing", maxSourceAgeHours: 168, now: args.now }), []);
  assert.equal(permit.authorizationClass, "CERTIFICATION_ONLY"); assert.equal(f.assessment.outcome, "HOLD");
  assert.match(permit.issuer.p01.archiveSha256, /^[a-f0-9]{64}$/); assert.match(permit.issuer.assessment.fileSha256, /^[a-f0-9]{64}$/);
  assert.ok(calls.includes("archive:410")); assert.ok(calls.includes("archive:420"));
  const json = JSON.stringify(result);
  for (const secret of [...Object.values(f.keys), f.request.token]) assert.equal(json.includes(secret), false);
});

for (const [name, mutate] of [
  ["operator-only execution", (w) => { w.args.env.GITHUB_ACTIONS = "false"; }],
  ["unfrozen checkout", (w) => { w.args.treeSha = "f".repeat(40); }],
  ["plan changed after approval", (w) => { w.args.env.AIVO_CERTIFICATION_FIXTURE_PLAN_SHA256 = "f".repeat(64); }],
  ["unprotected main", (w) => { w.world.protected = false; }],
  ["no independent review protection", (w) => { w.world.environment.protection_rules = []; }],
  ["self review allowed", (w) => { w.world.environment.protection_rules[0].prevent_self_review = false; }],
  ["missing actual reviewer", (w) => { w.world.reviews = []; }],
  ["unbound approval comment", (w) => { w.world.reviews[0].comment = "Ship it"; }],
  ["wrong approved plan", (w) => { w.world.reviews[0].comment = `CERTIFICATION_ONLY ${"f".repeat(64)}`; }],
  ["self-reviewed issuance", (w) => { w.world.reviews[0].user.login = "fixture-dispatcher"; }],
  ["bot approval", (w) => { w.world.reviews[0].user.type = "Bot"; }],
  ["wrong environment approval", (w) => { w.world.reviews[0].environments[0].name = "staging"; }],
  ["rerun without fresh independent approval", (w) => { w.args.env.GITHUB_RUN_ATTEMPT = "2"; w.world.runs[43].run_attempt = 2; }],
  ["wrong workflow ID", (w) => { w.world.runs[43].workflow_id = 99; }],
  ["fork issuer", (w) => { w.world.runs[43].head_repository.full_name = "fork/repo"; }],
  ["wrong issuer title candidate", (w) => { w.world.runs[43].display_title = "operator supplied candidate"; }],
  ["P01 rerun stale published verdict", (w) => { w.world.runs[41].run_attempt = 2; }],
  ["P11 rerun stale assessment", (w) => { w.world.runs[42].run_attempt = 2; }],
  ["wrong P01 producer", (w) => { w.world.runs[41].workflow_id = 99; }],
  ["failed production P01 run", (w) => { w.world.runs[41].conclusion = "failure"; }],
  ["wrong P11 producer", (w) => { w.world.runs[42].path = ".github/workflows/ci.yml"; }],
  ["absent P01 artifact", (w) => { w.world.artifacts[41] = []; }],
  ["expired assessment artifact", (w) => { w.world.artifacts[42][0].expired = true; }],
  ["missing P01 archive digest", (w) => { delete w.world.artifacts[41][0].digest; }],
  ["missing P11 archive digest", (w) => { delete w.world.artifacts[42][0].digest; }],
  ["tampered P01 archive", (w) => { w.world.zips[410] = fixtureZip({ "candidate-evidence.json": "{}" }); }],
  ["tampered P11 archive", (w) => { w.world.zips[420] = fixtureZip({ "certificate.json": "{}" }); }],
  ["partial API observations", (w) => { w.world.complete = false; }],
  ["stale source authority", (w) => { w.args.now += 168 * 3_600_000 + 1; }],
]) test(`${name} cannot publish a signed fixture permit`, async () => {
  const w = certificationProducerWorld(); mutate(w);
  await assert.rejects(issueEnrollmentCertification(w.args));
});

test("issuer denies a null registered workflow ID even when Actions reports its own ID", async () => {
  const w = certificationProducerWorld();
  const requirements = JSON.parse(w.args.requirementsBytes);
  requirements.conditions[0].certificationProducer.workflowId = null;
  w.args.requirementsBytes = Buffer.from(JSON.stringify(requirements));
  const plan = JSON.parse(w.args.planBytes);
  plan.requirementsSha256 = certificationDigest(w.args.requirementsBytes);
  w.args.planBytes = Buffer.from(JSON.stringify(plan));
  w.args.env.AIVO_CERTIFICATION_FIXTURE_PLAN_SHA256 = certificationDigest(w.args.planBytes);
  w.world.reviews[0].comment = `CERTIFICATION_ONLY ${w.args.env.AIVO_CERTIFICATION_FIXTURE_PLAN_SHA256}`;
  await assert.rejects(
    issueEnrollmentCertification(w.args),
    /registered numeric certification issuer workflow id required/,
  );
});

async function importedIssuer() {
  const w = certificationProducerWorld(), result = await issueEnrollmentCertification(w.args), permit = result.permits.billing;
  w.world.runs[43].status = "completed"; w.world.runs[43].conclusion = "success";
  w.world.runs[43].updated_at = new Date(w.f.now + 14_000).toISOString();
  w.world.jobs[43] = [{ id: 430, name: "issue", status: "completed", conclusion: "success", started_at: new Date(w.f.now + 9000).toISOString(), completed_at: new Date(w.f.now + 13_000).toISOString(), run_attempt: 1 }];
  w.world.zips[430] = fixtureZip({ "web-permit.json": JSON.stringify(result.permits.web), "billing-permit.json": JSON.stringify(result.permits.billing) });
  w.world.artifacts[43] = [{ id: 430, name: "enrollment-certification-permit", expired: false, created_at: new Date(w.f.now + 12_000).toISOString(), digest: `sha256:${certificationDigest(w.world.zips[430])}`, workflow_run: { id: 43, head_sha: w.world.runs[43].head_sha } }];
  const fetch = () => loadEnrollmentCertificationRun(43, { client: w.args.client, repository: w.f.context.repository, requirements: JSON.parse(w.f.requirementsBytes), policy: w.f.policy, service: "billing" });
  return { ...w, permit, permits: result.permits, fetch };
}

test("P11 importer re-reads signed permit and genuine current P01/P11 source documents from three independently digest-checked API artifacts", async () => {
  const w = await importedIssuer();
  const rec = await w.fetch();
  assert.deepEqual(rec.doc, w.permit, rec.loadError);
  assert.equal(rec.governance.verified, true);
  assert.equal(rec.provenance.verified, true);
  assert.deepEqual(rec.authorities.p01Verdict, w.f.p01Verdict);
  assert.deepEqual(rec.authorities.assessment, w.f.assessment);
  assert.ok(w.calls.includes("archive:430"));
});

test("P11 importer rejects a permit's self-asserted workflow ID when registration is null", async () => {
  const w = await importedIssuer();
  const requirements = JSON.parse(w.f.requirementsBytes);
  requirements.conditions[0].certificationProducer.workflowId = null;
  w.f.requirementsBytes = Buffer.from(JSON.stringify(requirements));
  const record = await w.fetch();
  assert.equal(record.provenance.verified, false);
  assert.match(record.loadError, /registered numeric issuer workflow ID required/);
});

for (const [name, mutate] of [
  ["missing actual environment approval", (w) => { w.world.reviews = []; }],
  ["old attempt after issuer rerun", (w) => { w.world.runs[43].run_attempt = 2; }],
  ["old P01 authority after rerun", (w) => { w.world.runs[41].run_attempt = 2; }],
  ["old P11 assessment after rerun", (w) => { w.world.runs[42].run_attempt = 2; }],
  ["issuer archive bytes altered", (w) => { w.world.zips[430] = fixtureZip({ "billing-permit.json": "{}" }); }],
  ["issuer archive API digest absent", (w) => { delete w.world.artifacts[43][0].digest; }],
  ["issuer archive late job", (w) => { w.world.artifacts[43][0].created_at = new Date(w.f.now - 300_000).toISOString(); }],
  ["P01 authority archive bytes changed", (w) => { w.world.zips[410] = fixtureZip({ "candidate-evidence.json": "{}" }); }],
  ["P11 assessment archive bytes changed", (w) => { w.world.zips[420] = fixtureZip({ "certificate.json": "{}" }); }],
  ["plan-specific independent approval changed", (w) => { w.world.reviews[0].comment = "Ship it"; }],
]) test(`${name} cannot establish P11 certification source provenance`, async () => {
  const w = await importedIssuer(); mutate(w);
  const rec = await w.fetch();
  assert.equal(rec.governance?.verified, undefined);
  assert.equal(rec.provenance.verified, false);
  assert.equal(rec.authorities, undefined);
});
