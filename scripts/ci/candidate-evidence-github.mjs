// =============================================================================
// candidate-evidence-github.mjs — P01 evidence COLLECTION (fetch layer).
// -----------------------------------------------------------------------------
// Observes the Actions REST API with the job's GITHUB_TOKEN (actions:read,
// contents:read) and produces the SNAPSHOT that candidate-evidence-core.mjs
// judges. It only ever issues GET requests: it cannot re-run, dispatch,
// approve, cancel or otherwise change anything — and it never enables model
// traffic or touches a cluster.
//
// Per required evidence it lists the trusted workflow's runs (by numeric
// workflow id) — for the exact head SHA, and for artifact-bound evidence the
// recent runs of its events — then for each run: the LATEST execution of every job
// (jobs?filter=latest — a re-run supersedes the older attempt) and the
// artifact inventory. A completed run whose latest attempt is a cancelled
// (inconclusive) RE-RUN also gets its earlier attempts read (/attempts/{n}
// and jobs?filter=all): cancelling a re-run must not hide a failed attempt.
// Artifacts whose CONTENT the policy binds are
// downloaded (the API redirect's pre-signed blob URL is fetched WITHOUT the
// token), checked against the API-reported sha256 digest of the zip, and the
// named JSON file is extracted with a small, strict zip reader (stored and
// deflate only; zip64/encrypted/duplicate entries refused).
//
// Any API failure is recorded as an observation error -> HOLD
// (evidence-unobservable). Nothing here decides; nothing here is trusted
// beyond what the core re-checks.
// =============================================================================

import { createHash } from "node:crypto";
import zlib from "node:zlib";
import { CONTENT_SUBJECT_PATH, SNAPSHOT_SCHEMA, executedAtMs, getPath, globMatch, isInconclusiveConclusion, isNegativeConclusion, negativeEvidenceTitleRe, requiredEvidence } from "./candidate-evidence-core.mjs";

export const MAX_ARTIFACT_BYTES = 25 * 1024 * 1024;
const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");

// ---------------------------------------------------------------------------
// zip
// ---------------------------------------------------------------------------

let CRC_TABLE = null;
function crc32(buf) {
  if (typeof zlib.crc32 === "function") return zlib.crc32(buf) >>> 0;
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Parse a zip archive (central directory authoritative). Returns Map(name -> Buffer). */
export function readZipEntries(buf, { maxEntryBytes = MAX_ARTIFACT_BYTES } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error("zip: archive too small");
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip: end of central directory not found");
  const total = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw new Error("zip: zip64 archives are not supported");
  if (cdOffset + cdSize > eocd) throw new Error("zip: central directory out of range");
  const entries = new Map();
  let p = cdOffset;
  for (let n = 0; n < total; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip: corrupt central directory");
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const compSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    if (flags & 0x1) throw new Error(`zip: ${name} is encrypted`);
    if (size > maxEntryBytes || compSize > maxEntryBytes) throw new Error(`zip: ${name} exceeds ${maxEntryBytes} bytes`);
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`zip: bad local header for ${name}`);
    const start = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
    if (start + compSize > buf.length) throw new Error(`zip: ${name} data out of range`);
    const raw = buf.subarray(start, start + compSize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = zlib.inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) });
    else throw new Error(`zip: ${name} uses unsupported compression method ${method}`);
    if (data.length !== size) throw new Error(`zip: ${name} size mismatch`);
    if (crc32(data) !== crc) throw new Error(`zip: ${name} CRC mismatch`);
    if (entries.has(name)) throw new Error(`zip: duplicate entry ${name}`);
    entries.set(name, data);
  }
  return entries;
}

/** The named file: exact path, else the unique entry with that basename. */
export function pickZipEntry(entries, file) {
  if (entries.has(file)) return entries.get(file);
  const matches = [...entries.keys()].filter((k) => k.split("/").pop() === file);
  if (matches.length === 1) return entries.get(matches[0]);
  throw new Error(matches.length ? `zip: ${file} is ambiguous (${matches.length} entries)` : `zip: ${file} not in the artifact`);
}

// ---------------------------------------------------------------------------
// REST client (GET only)
// ---------------------------------------------------------------------------

export class GitHubApiError extends Error {
  constructor(status, what) {
    super(`GitHub API ${status} for ${what}`);
    this.status = status;
  }
}

/** Reduce an error to one line without URLs (pre-signed blob URLs carry signatures). */
export function sanitizeError(err) {
  return String(err?.message ?? err ?? "error")
    .split("\n", 1)[0]
    .replace(/https?:\/\/\S+/g, "<url>")
    .slice(0, 300);
}

export function createGitHubClient({
  token,
  apiUrl = "https://api.github.com",
  fetchImpl = globalThis.fetch,
  maxAttempts = 3,
  retryDelayMs = 2000,
  timeoutMs = 30_000,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  if (!token) throw new Error("a GitHub token (GITHUB_TOKEN with actions:read) is required to observe workflow evidence");
  const base = String(apiUrl).replace(/\/+$/, "");
  const apiHeaders = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "aivo-candidate-evidence-verifier",
  };
  const requests = [];

  async function send(url, { headers = {}, redirect = "follow" } = {}) {
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        requests.push({ method: "GET", url });
        const res = await fetchImpl(url, { method: "GET", headers, redirect, signal: AbortSignal.timeout(timeoutMs) });
        if ((res.status >= 500 || res.status === 429) && attempt < maxAttempts) {
          await sleep(retryDelayMs * attempt);
          continue;
        }
        return res;
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) await sleep(retryDelayMs * attempt);
      }
    }
    throw new Error(`request failed after ${maxAttempts} attempts: ${sanitizeError(lastErr)}`);
  }

  async function getJson(path) {
    const res = await send(`${base}${path}`, { headers: apiHeaders });
    if (res.status !== 200) throw new GitHubApiError(res.status, path.split("?")[0]);
    return res.json();
  }

  /**
   * Paginate a list endpoint; `complete` is false when the page cap cut it
   * short. `key` null: the endpoint returns a bare array (e.g. commits/{sha}/pulls).
   */
  async function listAll(path, key, { maxPages = 5 } = {}) {
    const items = [];
    let total = null;
    for (let page = 1; page <= maxPages; page++) {
      const sep = path.includes("?") ? "&" : "?";
      const data = await getJson(`${path}${sep}per_page=100&page=${page}`);
      const batch = key === null ? (Array.isArray(data) ? data : []) : Array.isArray(data?.[key]) ? data[key] : [];
      if (Number.isInteger(data?.total_count)) total = data.total_count;
      items.push(...batch);
      if (batch.length < 100) return { items, complete: total === null || items.length >= total };
    }
    return { items, complete: total !== null && items.length >= total };
  }

  async function downloadArtifactZip(repository, artifactId, { maxBytes = MAX_ARTIFACT_BYTES } = {}) {
    const path = `/repos/${repository}/actions/artifacts/${artifactId}/zip`;
    const res = await send(`${base}${path}`, { headers: apiHeaders, redirect: "manual" });
    let body = res;
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location || !location.startsWith("https://")) throw new Error(`artifact ${artifactId}: redirect without an https location`);
      // The location is pre-signed: the repository token is NEVER sent to it.
      body = await send(location, { headers: { "User-Agent": apiHeaders["User-Agent"] } });
    }
    if (body.status !== 200) throw new GitHubApiError(body.status, `artifact ${artifactId} download`);
    const declared = Number(body.headers.get("content-length") ?? "0");
    if (declared > maxBytes) throw new Error(`artifact ${artifactId} is ${declared} bytes (cap ${maxBytes})`);
    const buf = Buffer.from(await body.arrayBuffer());
    if (buf.length > maxBytes) throw new Error(`artifact ${artifactId} exceeds ${maxBytes} bytes`);
    return buf;
  }

  return { getJson, listAll, downloadArtifactZip, requests };
}

// ---------------------------------------------------------------------------
// normalization
// ---------------------------------------------------------------------------

export function normalizeRun(r) {
  return {
    id: r.id,
    workflowId: r.workflow_id,
    path: r.path,
    name: r.name ?? null,
    displayTitle: r.display_title ?? null,
    repository: r.repository?.full_name ?? null,
    headRepository: r.head_repository?.full_name ?? null,
    event: r.event,
    headBranch: r.head_branch ?? null,
    headSha: r.head_sha,
    runAttempt: r.run_attempt ?? 1,
    status: r.status,
    conclusion: r.conclusion ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    runStartedAt: r.run_started_at ?? null,
    htmlUrl: r.html_url ?? null,
  };
}

export function normalizeJob(j) {
  return {
    id: j.id,
    name: j.name,
    status: j.status,
    conclusion: j.conclusion ?? null,
    startedAt: j.started_at ?? null,
    completedAt: j.completed_at ?? null,
    runAttempt: j.run_attempt ?? null,
  };
}

export function normalizeArtifact(a) {
  return {
    id: a.id,
    name: a.name,
    digest: a.digest ?? null,
    sizeInBytes: a.size_in_bytes ?? null,
    expired: a.expired === true,
    createdAt: a.created_at,
    expiresAt: a.expires_at ?? null,
    workflowRunId: a.workflow_run?.id ?? null,
    workflowRunHeadSha: a.workflow_run?.head_sha ?? null,
  };
}

// ---------------------------------------------------------------------------
// collection
// ---------------------------------------------------------------------------

function contentSpecs(def) {
  return (def.artifacts ?? []).filter((a) => a.content);
}

async function observeArtifactContent({ client, repository, artifact, spec, cache }) {
  const key = `${artifact.id}:${artifact.digest ?? ""}:${spec.file}`;
  if (cache.has(key)) return cache.get(key);
  let out;
  try {
    const zip = await client.downloadArtifactZip(repository, artifact.id);
    const zipDigest = `sha256:${sha256Hex(zip)}`;
    if (artifact.digest && artifact.digest !== zipDigest) throw new Error(`downloaded archive digest ${zipDigest} != API digest ${artifact.digest}`);
    const bytes = pickZipEntry(readZipEntries(zip), spec.file);
    const text = bytes.toString("utf8");
    out = { content: spec.format === "text" ? text.trim() : JSON.parse(text), contentSha256: sha256Hex(bytes), contentError: null };
  } catch (err) {
    out = { content: null, contentSha256: null, contentError: sanitizeError(err) };
  }
  cache.set(key, out);
  return out;
}

async function observeRun({ client, repository, raw, def, cache }) {
  const run = normalizeRun(raw);
  const jobs = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/jobs?filter=latest`, "jobs", { maxPages: 5 });
  run.jobs = jobs.items.map(normalizeJob);
  run.jobsComplete = jobs.complete;
  const artifacts = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/artifacts`, "artifacts", { maxPages: 3 });
  run.artifacts = artifacts.items.map(normalizeArtifact);
  run.artifactsComplete = artifacts.complete;
  if (run.status === "completed" && isInconclusiveConclusion(run.conclusion) && Number.isInteger(run.runAttempt) && run.runAttempt > 1) {
    await observeEarlierAttempts({ client, repository, run });
  }
  for (const spec of contentSpecs(def)) {
    const name = spec.name.replaceAll("{runId}", String(run.id));
    for (const a of run.artifacts) {
      if (a.name !== name || a.expired || a.workflowRunId !== run.id) continue;
      Object.assign(a, await observeArtifactContent({ client, repository, artifact: a, spec, cache }));
    }
  }
  return run;
}

/**
 * The earlier attempts of a run whose latest attempt is an inconclusive
 * (e.g. cancelled) re-run: each attempt's run object (/attempts/{n}: its
 * conclusion and start) and the jobs that executed IN it (jobs?filter=all,
 * grouped by run_attempt). A read failure is recorded — the core then treats
 * the earlier attempts as unobserved (newer-run-inconclusive), never as fine.
 */
async function observeEarlierAttempts({ client, repository, run }) {
  try {
    const all = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/jobs?filter=all`, "jobs", { maxPages: 5 });
    if (!all.complete) throw new Error(`run ${run.id}: the all-attempts job list is truncated`);
    const jobs = all.items.map(normalizeJob);
    const previous = [];
    for (let n = 1; n < run.runAttempt; n++) {
      const a = await client.getJson(`/repos/${repository}/actions/runs/${run.id}/attempts/${n}`);
      if (a?.id !== run.id || (a.run_attempt ?? n) !== n) throw new Error(`run ${run.id}: /attempts/${n} returned another run or attempt`);
      previous.push({
        attempt: n,
        status: a.status ?? null,
        conclusion: a.conclusion ?? null,
        createdAt: a.created_at ?? null,
        runStartedAt: a.run_started_at ?? null,
        jobs: jobs.filter((j) => (j.runAttempt ?? 1) === n),
      });
    }
    run.previousAttempts = previous;
  } catch (err) {
    run.previousAttemptsError = sanitizeError(err);
  }
}

async function listRuns({ client, repository, def, candidateSha, currentRun, maxRuns: defaultMaxRuns }) {
  const maxRuns = def.maxRuns ?? defaultMaxRuns;
  const wf = `/repos/${repository}/actions/workflows/${def.workflowId}/runs`;
  const byId = new Map();
  const take = (items) => {
    for (const r of items) if (!byId.has(r.id)) byId.set(r.id, r);
  };
  if (def.shaBinding === "current-run") {
    if (!currentRun?.id) throw new Error("post-rollout evidence needs the evaluating run id (GITHUB_RUN_ID)");
    take([await client.getJson(`/repos/${repository}/actions/runs/${currentRun.id}`)]);
    return [...byId.values()];
  }
  if (def.shaBinding === "head_sha" || def.shaBinding === "head_sha_or_artifact") {
    const { items, complete } = await client.listAll(`${wf}?head_sha=${candidateSha}&exclude_pull_requests=true`, "workflow_runs", { maxPages: 2 });
    if (!complete) throw new Error(`${def.workflowPath}: run list for ${candidateSha} truncated`);
    take(items);
  }
  const recentEvents = def.shaBinding === "head_sha_or_artifact" ? ["workflow_dispatch"] : def.shaBinding === "none" || def.shaBinding === "artifact" ? def.events : [];
  // Runs cut off below can still be NEGATIVE, INCONCLUSIVE or PENDING evidence about the
  // candidate: the core measures "newer" against when the accepted run's
  // EVIDENCE began, which a partial re-run can leave far behind its latest
  // attempt. Such runs (for the candidate by head SHA or by the policy's
  // negative-evidence title, case-insensitively: the title carries the raw
  // dispatch input) are kept — never silently truncated.
  const titleRe = negativeEvidenceTitleRe(def, candidateSha);
  const forCandidate = (r) => r.head_sha === candidateSha || (titleRe !== null && titleRe.test(String(r.display_title ?? "")));
  const mayContradict = (r) =>
    forCandidate(r) &&
    !["pull_request", "pull_request_target", "merge_group"].includes(r.event) &&
    // failed, or inconclusive (cancelled: a job may have failed before the
    // cancellation, or a cancelled re-run may hide a failed attempt), or
    // still running.
    ((r.status === "completed" && (isNegativeConclusion(r.conclusion) || isInconclusiveConclusion(r.conclusion))) || (r.status !== "completed" && def.events.includes(r.event)));
  const tail = new Map();
  for (const event of recentEvents) {
    const { items } = await client.listAll(`${wf}?event=${encodeURIComponent(event)}&exclude_pull_requests=true`, "workflow_runs", { maxPages: 1 });
    const sorted = items.sort(byExecutionDescRaw);
    take(sorted.slice(0, maxRuns));
    for (const r of sorted.slice(maxRuns)) if (mayContradict(r)) tail.set(r.id, r);
  }
  // Newest EXECUTION first (run_started_at resets on a re-run): a recently
  // re-run older run is never cut off behind runs created after it.
  const ordered = [...byId.values()].sort(byExecutionDescRaw);
  const kept = ordered.slice(0, maxRuns * 2);
  for (const r of ordered.slice(maxRuns * 2)) if (mayContradict(r)) tail.set(r.id, r);
  for (const r of kept) tail.delete(r.id);
  if (tail.size > maxRuns * 2) {
    throw new Error(`${def.workflowPath}: ${tail.size} failed, cancelled or unfinished runs for ${candidateSha} beyond the newest ${maxRuns * 2} — negative evidence would be truncated`);
  }
  return [...kept, ...[...tail.values()].sort(byExecutionDescRaw)];
}

/** A pull request as GET commits/{sha}/pulls reports it (what the core binds). */
export function normalizePull(p) {
  return {
    number: p.number,
    state: p.state ?? null,
    mergedAt: p.merged_at ?? null,
    mergeCommitSha: typeof p.merge_commit_sha === "string" ? p.merge_commit_sha.toLowerCase() : null,
    headSha: p.head?.sha ?? null,
    headRepository: p.head?.repo?.full_name ?? null,
    baseRef: p.base?.ref ?? null,
    baseRepository: p.base?.repo?.full_name ?? null,
  };
}

const carrySpec = (a) => ({ name: a.name, file: a.file, format: /\.json$/i.test(a.file) ? "json" : "text" });

/**
 * The run carry.json points at, observed as evidence: latest-attempt jobs,
 * artifacts, EVERY earlier attempt when it is a re-run (a failure turned
 * green by a re-run is never carried), and the content of the evidence's
 * bound artifacts plus its tested-tree and plan artifacts.
 */
async function observeSourceRun({ client, repository, runId, def, cf, cache }) {
  const run = normalizeRun(await client.getJson(`/repos/${repository}/actions/runs/${runId}`));
  const jobs = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/jobs?filter=latest`, "jobs", { maxPages: 5 });
  run.jobs = jobs.items.map(normalizeJob);
  run.jobsComplete = jobs.complete;
  const artifacts = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/artifacts`, "artifacts", { maxPages: 3 });
  run.artifacts = artifacts.items.map(normalizeArtifact);
  run.artifactsComplete = artifacts.complete;
  if (Number.isInteger(run.runAttempt) && run.runAttempt > 1) await observeEarlierAttempts({ client, repository, run });
  const specs = [...contentSpecs(def).map((sp) => ({ ...sp, name: sp.name.replaceAll("{runId}", String(run.id)) })), carrySpec(cf.testedTreeArtifact), carrySpec(cf.planArtifact)];
  for (const spec of specs) {
    for (const a of run.artifacts) {
      if (a.name !== spec.name || a.expired || a.workflowRunId !== run.id) continue;
      Object.assign(a, await observeArtifactContent({ client, repository, artifact: a, spec, cache }));
    }
  }
  return run;
}

/**
 * Carried-evidence observation (policy carryForward) for one evidence id:
 * only when the newest identity-matching run for the candidate has the
 * carry-forward marker job. Reads carry.json, tree(C) (git/commits), the PRs
 * GitHub associates with C (commits/{C}/pulls), the runs of the SAME
 * workflow id for each merged PR's head (the verifier's own resolution of
 * the source run), the run carry.json names, and the trees of the commits
 * its attestations name. Nothing here decides; any read failure is recorded
 * (the core HOLDs on it). Returns null when there is no carrier.
 */
async function collectCarry({ client, repository, policy, def, runs, candidateSha, cache }) {
  const cf = policy.carryForward;
  const carrier = runs
    .filter(
      (r) =>
        r.headSha === candidateSha &&
        r.repository === repository &&
        r.path === def.workflowPath &&
        r.workflowId === def.workflowId &&
        def.events.includes(r.event) &&
        def.branches.some((b) => globMatch(b, String(r.headBranch ?? ""))) &&
        !(r.status === "completed" && r.conclusion === "skipped"),
    )
    .sort((a, b) => {
      const ea = executedAtMs(a);
      const eb = executedAtMs(b);
      if (ea !== eb) return eb > ea ? 1 : -1;
      return (b.id ?? 0) - (a.id ?? 0);
    })[0];
  if (!carrier || !(carrier.jobs ?? []).some((j) => j.name === cf.markerJob)) return null;
  const carry = { carrierRunId: carrier.id, candidateTree: null, pulls: [], resolvedRuns: [], sourceRun: null, commitTrees: {}, errors: [] };
  try {
    const pointerSpec = carrySpec(cf.carryArtifact);
    for (const a of carrier.artifacts ?? []) {
      if (a.name !== pointerSpec.name || a.expired || a.workflowRunId !== carrier.id) continue;
      Object.assign(a, await observeArtifactContent({ client, repository, artifact: a, spec: pointerSpec, cache }));
    }
    const commit = await client.getJson(`/repos/${repository}/git/commits/${candidateSha}`);
    carry.candidateTree = typeof commit?.tree?.sha === "string" ? commit.tree.sha.toLowerCase() : null;
    const pulls = await client.listAll(`/repos/${repository}/commits/${candidateSha}/pulls`, null, { maxPages: 1 });
    if (!pulls.complete) throw new Error(`commits/${candidateSha}/pulls is truncated`);
    carry.pulls = pulls.items.map(normalizePull);
    const seen = new Set();
    for (const pr of carry.pulls.filter((p) => p.mergedAt && p.mergeCommitSha === candidateSha && /^[0-9a-f]{40}$/.test(String(p.headSha)))) {
      for (const event of cf.sourceEvents) {
        const { items, complete } = await client.listAll(`/repos/${repository}/actions/workflows/${def.workflowId}/runs?head_sha=${pr.headSha}&event=${encodeURIComponent(event)}`, "workflow_runs", { maxPages: 2 });
        if (!complete) throw new Error(`${def.workflowPath}: ${event} run list for PR #${pr.number} head ${pr.headSha} truncated`);
        for (const r of items) {
          if (seen.has(r.id)) continue;
          seen.add(r.id);
          carry.resolvedRuns.push(normalizeRun(r));
        }
      }
    }
    const ids = new Set(
      (carrier.artifacts ?? [])
        .filter((a) => a.name === pointerSpec.name && a.content && typeof a.content === "object")
        .map((a) => Number(a.content.sourceRunId))
        .filter((n) => Number.isSafeInteger(n) && n > 0),
    );
    if (ids.size === 1) {
      const [runId] = ids;
      carry.sourceRun = await observeSourceRun({ client, repository, runId, def, cf, cache });
      for (const spec of contentSpecs(def)) {
        const path = CONTENT_SUBJECT_PATH[spec.content];
        if (!path) continue;
        for (const a of carry.sourceRun.artifacts) {
          const sha = String(getPath(a.content, path) ?? "").toLowerCase();
          if (a.name !== spec.name.replaceAll("{runId}", String(carry.sourceRun.id)) || !/^[0-9a-f]{40}$/.test(sha) || carry.commitTrees[sha]) continue;
          const c = await client.getJson(`/repos/${repository}/git/commits/${sha}`);
          if (typeof c?.tree?.sha === "string") carry.commitTrees[sha] = c.tree.sha.toLowerCase();
        }
      }
    }
  } catch (err) {
    carry.errors.push(sanitizeError(err));
  }
  return carry;
}

/** Raw API runs, newest latest-attempt start first (the core's ordering). */
function byExecutionDescRaw(a, b) {
  const ea = executedAtMs({ createdAt: a.created_at, runStartedAt: a.run_started_at });
  const eb = executedAtMs({ createdAt: b.created_at, runStartedAt: b.run_started_at });
  if (ea !== eb) return eb > ea ? 1 : -1;
  return (b.id ?? 0) - (a.id ?? 0);
}

/**
 * Observation of the production mutator workflows `watch` names (policy
 * postRolloutQuiescence / releaseCurrency): every run that was still active,
 * or changed, at/after `sinceIso` (only such runs can have mutated production
 * after the anchor), with its latest-attempt jobs. The core decides against
 * the anchor. A truncated history is an error (unknown is never quiet).
 */
export async function collectMutators({ client, policy, watch, sinceIso, label = "mutators", log = () => {} }) {
  const obs = { since: sinceIso ?? null, runs: [], errors: [] };
  try {
    const since = Date.parse(String(sinceIso));
    if (!Number.isFinite(since)) throw new Error(`${label}: no anchor time to observe production mutators from`);
    const perPage = Math.min(100, watch.maxRuns ?? 50);
    for (const w of watch.workflows) {
      // Numeric id, or (a watch by file name) the workflow file's name.
      const ref = w.workflowId ?? encodeURIComponent(w.workflowPath.slice(w.workflowPath.lastIndexOf("/") + 1));
      const data = await client.getJson(`/repos/${policy.repository}/actions/workflows/${ref}/runs?per_page=${perPage}&page=1&exclude_pull_requests=true`);
      const items = Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
      const relevant = items.filter((r) => r.status !== "completed" || Date.parse(r.updated_at) >= since);
      // Newest-first listing: if even the oldest listed run is relevant and
      // more exist, runs may be missing — unknown is never quiet.
      if (items.length >= perPage && relevant.length === items.length && (data?.total_count ?? 0) > items.length) {
        throw new Error(`${w.workflowPath}: more than ${perPage} runs since ${sinceIso}; the mutator history is truncated`);
      }
      for (const raw of relevant) {
        const run = normalizeRun(raw);
        const jobs = await client.listAll(`/repos/${policy.repository}/actions/runs/${run.id}/jobs?filter=latest`, "jobs", { maxPages: 3 });
        run.jobs = jobs.items.map(normalizeJob);
        run.jobsComplete = jobs.complete;
        obs.runs.push(run);
      }
      log(`[candidate-evidence] ${label}: ${relevant.length} ${w.workflowPath} run(s) active or updated since ${sinceIso}`);
    }
  } catch (err) {
    obs.errors.push(sanitizeError(err));
    log(`[candidate-evidence] ${label} observation failed — ${sanitizeError(err)}`);
  }
  return obs;
}

/**
 * Post-rollout quiescence observation: every production mutator run active,
 * or changed, since the evaluating run was created.
 */
export async function collectQuiescence({ client, policy, currentRun, log = () => {} }) {
  try {
    if (!currentRun?.id) throw new Error("post-rollout quiescence needs the evaluating run id (GITHUB_RUN_ID)");
    const self = normalizeRun(await client.getJson(`/repos/${policy.repository}/actions/runs/${currentRun.id}`));
    if (!Number.isFinite(Date.parse(self.createdAt))) throw new Error(`run ${currentRun.id} has no creation time`);
    return await collectMutators({ client, policy, watch: policy.postRolloutQuiescence, sinceIso: self.createdAt, label: "quiescence", log });
  } catch (err) {
    log(`[candidate-evidence] quiescence observation failed — ${sanitizeError(err)}`);
    return { since: null, runs: [], errors: [sanitizeError(err)] };
  }
}

/**
 * Release-currency observation (mobile-ota): every production mutator run
 * active, or changed, since the OLDEST observed run of the anchor evidence
 * whose bound artifact names the candidate was created (the core anchors on
 * the accepted release run's backend rollout, which completed after that).
 */
export async function collectReleaseCurrency({ client, policy, snapshot, candidateSha, log = () => {} }) {
  const rc = policy.releaseCurrency;
  const def = policy.evidence.find((e) => e.id === rc.anchor.evidence);
  const releaseRuns = (snapshot.evidence?.[rc.anchor.evidence]?.runs ?? []).filter((r) =>
    (r.artifacts ?? []).some((a) => a.name === def?.shaArtifact?.name && a.workflowRunId === r.id && String(getPath(a.content, def?.shaArtifact?.field) ?? "").toLowerCase() === candidateSha),
  );
  const created = releaseRuns.map((r) => Date.parse(r.createdAt)).filter(Number.isFinite);
  if (created.length === 0) {
    // Nothing to anchor: the core HOLDs (no release, no anchor) — never "current".
    return { since: null, runs: [], errors: [], note: `no ${rc.anchor.evidence} run naming ${candidateSha} was observed` };
  }
  return collectMutators({ client, policy, watch: rc, sinceIso: new Date(Math.min(...created)).toISOString(), label: "release currency", log });
}

/**
 * Key-less provenance read (verify --run / surfaces): the evaluating run of
 * `phase`, its latest-attempt jobs, and the phase's verdict artifact with the
 * verdict file extracted (zip bytes checked against the API digest). The
 * core (checkVerdictRunProvenance) judges it; nothing here is trusted.
 */
export async function fetchRunVerdict({ client, policy, runId, phase }) {
  const va = policy.phases?.[phase]?.verdictArtifact;
  if (!va) throw new Error(`phase ${phase} has no verdict artifact in the policy`);
  if (!/^[1-9]\d*$/.test(String(runId))) throw new Error("--run must be a numeric workflow run id");
  const run = normalizeRun(await client.getJson(`/repos/${policy.repository}/actions/runs/${runId}`));
  const jobs = await client.listAll(`/repos/${policy.repository}/actions/runs/${run.id}/jobs?filter=latest`, "jobs", { maxPages: 5 });
  run.jobs = jobs.items.map(normalizeJob);
  run.jobsComplete = jobs.complete;
  const artifacts = await client.listAll(`/repos/${policy.repository}/actions/runs/${run.id}/artifacts`, "artifacts", { maxPages: 3 });
  run.artifacts = artifacts.items.map(normalizeArtifact);
  run.artifactsComplete = artifacts.complete;
  for (const a of run.artifacts) {
    if (a.name !== va.name || a.expired || a.workflowRunId !== run.id) continue;
    Object.assign(a, await observeArtifactContent({ client, repository: policy.repository, artifact: a, spec: { file: va.file }, cache: new Map() }));
  }
  return run;
}

/**
 * Collect the evidence snapshot for one candidate/phase.
 * @param {object} p
 * @param {ReturnType<typeof createGitHubClient>} p.client
 * @param {object} p.policy
 * @param {string} p.phase
 * @param {string} p.candidateSha
 * @param {{id: number, attempt: number}} [p.currentRun]
 * @param {Set<string>} [p.skipComponents]  justified not-applicable components (not observed)
 */
export async function collectSnapshot({ client, policy, phase, candidateSha, currentRun = null, skipComponents = new Set(), now = Date.now(), cache = new Map(), log = () => {} }) {
  const repository = policy.repository;
  const maxRuns = policy.defaults?.maxRunsPerEvidence ?? 10;
  const carryIds = new Set(Array.isArray(policy.carryForward?.evidence) ? policy.carryForward.evidence : []);
  const snapshot = { schema: SNAPSHOT_SCHEMA, repository, candidateSha, phase, collectedAt: new Date(now).toISOString(), evidence: {} };
  for (const def of requiredEvidence(policy, phase)) {
    if (skipComponents.has(def.component) && policy.components?.[def.component]?.waivable) continue;
    const obs = { runs: [], errors: [] };
    snapshot.evidence[def.id] = obs;
    try {
      const raws = await listRuns({ client, repository, def, candidateSha, currentRun, maxRuns });
      for (const raw of raws) obs.runs.push(await observeRun({ client, repository, raw, def, cache }));
      log(`[candidate-evidence] ${def.id}: observed ${obs.runs.length} run(s) of ${def.workflowPath}`);
      if (carryIds.has(def.id)) {
        const carry = await collectCarry({ client, repository, policy, def, runs: obs.runs, candidateSha, cache });
        if (carry) {
          obs.carry = carry;
          log(`[candidate-evidence] ${def.id}: run ${carry.carrierRunId} carries evidence${carry.sourceRun ? ` from run ${carry.sourceRun.id}` : ""}${carry.errors.length ? ` (observation failed — ${carry.errors[0]})` : ""}`);
        }
      }
    } catch (err) {
      obs.errors.push(sanitizeError(err));
      log(`[candidate-evidence] ${def.id}: observation failed — ${sanitizeError(err)}`);
    }
  }
  if (phase === "post-rollout" && policy.postRolloutQuiescence) snapshot.quiescence = await collectQuiescence({ client, policy, currentRun, log });
  if (policy.releaseCurrency?.phases?.includes(phase)) snapshot.releaseCurrency = await collectReleaseCurrency({ client, policy, snapshot, candidateSha, log });
  return snapshot;
}
