import zlib from "node:zlib";
import { CERTIFICATION_ENVIRONMENT, issueEnrollmentCertification } from "../issue-enrollment-certification.mjs";
import { CERTIFICATE_WORKFLOW } from "../production-certificate-core.mjs";
import { certificationDigest, CERTIFICATION_WORKFLOW } from "../enrollment-certification-permit.mjs";
import { makeCertificationFixture } from "./enrollment-certification.fixture.mjs";

// Digest-checked synthetic Actions archives, not executed release/issuer evidence.
export function fixtureZip(files) {
  const locals = [], central = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content), comp = zlib.deflateRawSync(data), crc = zlib.crc32(data) >>> 0, filename = Buffer.from(name);
    const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(8, 6); header.writeUInt16LE(8, 8); header.writeUInt16LE(filename.length, 26);
    const descriptor = Buffer.alloc(16); descriptor.writeUInt32LE(0x08074b50, 0); descriptor.writeUInt32LE(crc, 4); descriptor.writeUInt32LE(comp.length, 8); descriptor.writeUInt32LE(data.length, 12);
    locals.push(header, filename, comp, descriptor);
    const record = Buffer.alloc(46); record.writeUInt32LE(0x02014b50, 0); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(8, 8); record.writeUInt16LE(8, 10); record.writeUInt32LE(crc, 16); record.writeUInt32LE(comp.length, 20); record.writeUInt32LE(data.length, 24); record.writeUInt16LE(filename.length, 28); record.writeUInt32LE(offset, 42);
    central.push(record, filename); offset += header.length + filename.length + comp.length + descriptor.length;
  }
  const cd = Buffer.concat(central), tail = Buffer.alloc(22);
  tail.writeUInt32LE(0x06054b50, 0); tail.writeUInt16LE(Object.keys(files).length, 8); tail.writeUInt16LE(Object.keys(files).length, 10); tail.writeUInt32LE(cd.length, 12); tail.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, tail]);
}

export function certificationProducerWorld({ service = "billing", runId = 43, keys = null } = {}) {
  const f = makeCertificationFixture({ now: Date.parse("2026-10-14T00:00:00Z"), keys, request: { routeId: service === "web" ? "web-checkout" : "billing-checkout" } });
  f.keys.web = f.keys.certification;
  f.keys.billing = `${f.keys.certification}-billing`;
  const sourceFixture = f.plan.fixtures[0];
  const counterpart = { ...sourceFixture, routeId: service === "web" ? "billing-checkout" : "web-checkout", operation: "checkout" };
  f.plan = { ...f.plan, services: ["web", "billing"], fixtures: [sourceFixture, counterpart] };
  for (const field of ["p01RunId", "p01VerdictSha256", "assessmentRunId", "assessmentSha256"]) delete f.plan[field];
  f.planBytes = Buffer.from(JSON.stringify(f.plan));
  const repo = f.context.repository, base = `/repos/${repo}`, iso = (ms) => new Date(f.now + ms).toISOString();
  const common = { repository: { full_name: repo }, head_repository: { full_name: repo }, head_branch: "main", head_sha: f.context.candidateSha, run_attempt: 1, created_at: iso(-1000), run_started_at: iso(0), updated_at: iso(3000) };
  const runs = {
    41: { ...common, id: 41, workflow_id: 41, path: ".github/workflows/deploy-production.yml", event: "workflow_dispatch", status: "completed", conclusion: "success" },
    42: { ...common, id: 42, workflow_id: 42, path: CERTIFICATE_WORKFLOW.path, event: "workflow_dispatch", status: "completed", conclusion: "success", display_title: `Production certificate candidate ${f.context.candidateSha}` },
    [runId]: { ...common, id: runId, workflow_id: 43, path: CERTIFICATION_WORKFLOW, event: "workflow_dispatch", status: "in_progress", conclusion: null, display_title: `Enrollment certification production candidate ${f.context.candidateSha}`, actor: { login: "fixture-dispatcher" }, triggering_actor: { login: "fixture-dispatcher" } },
  };
  const jobs = {
    41: [{ id: 410, name: "prepare", status: "completed", conclusion: "success", run_attempt: 1, started_at: iso(0), completed_at: iso(3000) }],
    42: [{ id: 420, name: "certificate", status: "completed", conclusion: "failure", run_attempt: 1, started_at: iso(0), completed_at: iso(3000), steps: [{ name: CERTIFICATE_WORKFLOW.steps.evaluate, status: "completed", conclusion: "failure" }, ...[CERTIFICATE_WORKFLOW.steps.verify, CERTIFICATE_WORKFLOW.steps.upload].map((name) => ({ name, status: "completed", conclusion: "success" }))] }],
  };
  const zips = { 410: fixtureZip({ "candidate-evidence.json": JSON.stringify(f.p01Verdict) }), 420: fixtureZip({ "certificate.json": JSON.stringify(f.assessment) }) };
  const artifacts = Object.fromEntries([[41, 410, "candidate-pre-mutation"], [42, 420, `production-certificate-${f.context.candidateSha}`]].map(([runId, id, name]) => [runId, [{ id, name, expired: false, created_at: iso(1000), digest: `sha256:${certificationDigest(zips[id])}`, workflow_run: { id: runId, head_sha: common.head_sha } }]]));
  const environment = { id: 43, name: CERTIFICATION_ENVIRONMENT, protection_rules: [{ type: "required_reviewers", prevent_self_review: true, reviewers: [{ type: "User", reviewer: { login: "fixture-human" } }] }], deployment_branch_policy: { protected_branches: true } };
  const reviews = [{ state: "approved", user: { type: "User", login: "fixture-human" }, environments: [{ id: 43, name: CERTIFICATION_ENVIRONMENT }], comment: `CERTIFICATION_ONLY ${certificationDigest(f.planBytes)}` }];
  const world = { runs, jobs, artifacts, zips, environment, reviews, protected: true, complete: true };
  const calls = [];
  const client = {
    async getJson(path) {
      calls.push(path);
      if (path.includes("/actions/workflows/") && !path.includes("/runs")) {
        if (path.endsWith("deploy-production.yml")) return { id: 41, path: ".github/workflows/deploy-production.yml" };
        if (path.endsWith("production-certificate.yml")) return { id: 42, path: CERTIFICATE_WORKFLOW.path };
        if (path.endsWith("enrollment-certification-permit.yml")) return { id: 43, path: CERTIFICATION_WORKFLOW };
      }
      if (path === `${base}/environments/${CERTIFICATION_ENVIRONMENT}`) return world.environment;
      if (path === `${base}/branches/main`) return { protected: world.protected };
      if (path === `${base}/actions/runs/${runId}/approvals`) return world.reviews;
      const id = /\/actions\/runs\/(\d+)$/.exec(path)?.[1];
      if (!world.runs[id]) throw new Error("API observation failed"); return world.runs[id];
    },
    async listAll(path) {
      const workflowRuns = /\/actions\/workflows\/(\d+)\/runs/.exec(path);
      if (workflowRuns) {
        const workflowId = Number(workflowRuns[1]);
        return { items: Object.values(world.runs).filter((run) => run.workflow_id === workflowId), complete: world.complete };
      }
      const match = /\/actions\/runs\/(\d+)\/(jobs|artifacts)/.exec(path); calls.push(path);
      return { items: (match?.[2] === "jobs" ? world.jobs : world.artifacts)[match?.[1]] ?? [], complete: world.complete };
    },
    async downloadArtifactZip(_repo, id) { calls.push(`archive:${id}`); if (!world.zips[id]) throw new Error("archive missing"); return world.zips[id]; },
  };
  const args = { ...f, client, now: f.now + 10_000, treeSha: f.context.candidateSha, env: { GITHUB_ACTIONS: "true", GITHUB_REF: "refs/heads/main", GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: String(runId), GITHUB_RUN_ATTEMPT: "1", CANDIDATE_SHA: f.context.candidateSha, AIVO_CERTIFICATION_FIXTURE_PLAN_SHA256: certificationDigest(f.planBytes), AIVO_OFFER_BINDINGS_HMAC_KEY: f.keys.catalog, AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY: f.keys.web, AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY: f.keys.billing, CANDIDATE_EVIDENCE_HMAC_KEY: f.keys.p01, PRODUCTION_CERTIFICATE_HMAC_KEY: f.keys.p11 } };
  return { f, world, args, calls };
}

export async function publishedCertificationWorld(options) {
  const w = certificationProducerWorld(options), id = Number(w.args.env.GITHUB_RUN_ID), permit = await issueEnrollmentCertification(w.args);
  w.world.runs[id].status = "completed"; w.world.runs[id].conclusion = "success";
  w.world.runs[id].updated_at = new Date(w.f.now + 14_000).toISOString();
  w.world.jobs[id] = [{ id: id * 10, name: "issue", status: "completed", conclusion: "success", started_at: new Date(w.f.now + 9000).toISOString(), completed_at: new Date(w.f.now + 13_000).toISOString(), run_attempt: 1 }];
  w.world.zips[id * 10] = fixtureZip({ "web-permit.json": JSON.stringify(permit.permits.web), "billing-permit.json": JSON.stringify(permit.permits.billing) });
  w.world.artifacts[id] = [{ id: id * 10, name: "enrollment-certification-permit", expired: false, created_at: new Date(w.f.now + 12_000).toISOString(), digest: `sha256:${certificationDigest(w.world.zips[id * 10])}`, workflow_run: { id, head_sha: w.world.runs[id].head_sha } }];
  return { ...w, permit: permit.permits[options?.service ?? "billing"], permits: permit.permits };
}
