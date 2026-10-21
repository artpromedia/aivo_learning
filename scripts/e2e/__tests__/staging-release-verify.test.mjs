import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../staging-release-verify.mjs", import.meta.url));
const SHA = "a".repeat(40);
const OTHER_SHA = "b".repeat(40);

/** Local mock server: serves the five health endpoints AND the actions API.
 *  `state` is mutable between requests so a case can flip "still rolling out"
 *  to "rolled out" after N polls. Every request is recorded. */
async function withServer(state, fn) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.url.includes("/actions/workflows/") && req.url.includes("/runs")) {
      if (state.runsStatus && state.runsStatus !== 200) return send(state.runsStatus, {});
      const runs = (state.runs || []).map((r) => ({ id: r.id, status: r.status, head_sha: r.headSha }));
      return send(200, { workflow_runs: runs });
    }
    const jobsMatch = req.url.match(/\/actions\/runs\/(\d+)\/jobs/);
    if (jobsMatch) {
      const run = (state.runs || []).find((r) => r.id === Number(jobsMatch[1]));
      const jobs = typeof run?.jobs === "function" ? run.jobs() : run?.jobs || [];
      return send(200, { jobs });
    }
    // Health endpoints: sha() may flip on each read.
    const sha = typeof state.sha === "function" ? state.sha() : state.sha;
    return send(200, { sha });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    await fn({ base: `http://127.0.0.1:${server.address().port}`, requests });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

function run(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT], {
      env: {
        PATH: process.env.PATH,
        MODE: "strict",
        EXPECTED_SHA: SHA,
        RETRIES: "1",
        RETRY_DELAY_S: "0",
        DEPLOY_POLL_S: "0.05",
        GITHUB_TOKEN: "test-token",
        GITHUB_REPOSITORY: "o/r",
        ...env,
      },
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("exit", (code) => resolve({ code, out }));
  });
}

const apiRequests = (reqs) => reqs.filter((u) => u.includes("/actions/"));
const jobRequests = (reqs) => reqs.filter((u) => /\/actions\/runs\/\d+\/jobs/.test(u));

const RUN = (over = {}) => ({ id: 42, status: "in_progress", headSha: SHA, ...over });
const JOB = (name, status) => ({ name, status });

test("1. all surfaces match on the first read → exit 0, zero actions-API requests", async () => {
  await withServer({ sha: SHA }, async ({ base, requests }) => {
    const r = await run({ BASE: base, GITHUB_API_URL: base });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(apiRequests(requests), []);
  });
});

test("2. mismatch + pending rollout that completes → waits, re-verifies, exit 0 naming the run id", async () => {
  let jobReads = 0;
  await withServer(
    {
      // Health flips with the rollout, not a wall clock: node startup on a
      // slow runner must never make the first read already match.
      sha: () => (jobReads > 2 ? SHA : OTHER_SHA),
      runs: [
        RUN({
          jobs: () => {
            jobReads++;
            return [JOB("deploy-backend / deploy", jobReads <= 2 ? "in_progress" : "completed")];
          },
        }),
      ],
    },
    async ({ base, requests }) => {
      const r = await run({ BASE: base, GITHUB_API_URL: base });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /waiting for Deploy — Staging run 42/);
      assert.match(r.out, /re-verifying/);
      assert.ok(jobRequests(requests).length >= 2);
    },
  );
});

test("3. self-dispatch run (rollout jobs all completed, only dispatcher running) is NOT pending → exit 1 without waiting", async () => {
  await withServer(
    {
      sha: OTHER_SHA,
      runs: [
        RUN({
          jobs: [
            JOB("deploy / deploy", "completed"),
            JOB("deploy-backend / deploy", "completed"),
            JOB("smoke-backend / smoke", "completed"),
            JOB("dispatch-mobile-e2e", "in_progress"),
          ],
        }),
      ],
    },
    async ({ base, requests }) => {
      const r = await run({ BASE: base, GITHUB_API_URL: base });
      assert.equal(r.code, 1, r.out);
      assert.doesNotMatch(r.out, /waiting for Deploy/);
      assert.ok(jobRequests(requests).length < 3, `job-list reads: ${jobRequests(requests).length}`);
    },
  );
});

test("4. mismatch + no non-completed runs → exit 1, no jobs requests", async () => {
  await withServer(
    { sha: OTHER_SHA, runs: [RUN({ status: "completed" })] },
    async ({ base, requests }) => {
      const r = await run({ BASE: base, GITHUB_API_URL: base });
      assert.equal(r.code, 1, r.out);
      assert.deepEqual(jobRequests(requests), []);
    },
  );
});

test("5. rollout still pending at DEPLOY_WAIT_MAX_S → exit 1 'was still rolling out'", async () => {
  await withServer(
    { sha: OTHER_SHA, runs: [RUN({ jobs: [JOB("deploy-backend / deploy", "in_progress")] })] },
    async ({ base }) => {
      const r = await run({ BASE: base, GITHUB_API_URL: base, DEPLOY_WAIT_MAX_S: "0.3" });
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /was still rolling out/);
    },
  );
});

test("6. no GITHUB_TOKEN/GH_TOKEN → exit 1 'Deploy wait unavailable'", async () => {
  await withServer({ sha: OTHER_SHA }, async ({ base }) => {
    const r = await run({ BASE: base, GITHUB_API_URL: base, GITHUB_TOKEN: "", GH_TOKEN: "" });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Deploy wait unavailable/);
  });
});

test("7. runs API answers 500 → exit 1 'Deploy wait unavailable'", async () => {
  await withServer({ sha: OTHER_SHA, runsStatus: 500 }, async ({ base }) => {
    const r = await run({ BASE: base, GITHUB_API_URL: base });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Deploy wait unavailable/);
  });
});

test("8. pending run with no rollout jobs listed yet, then done → treated as pending, exit 0", async () => {
  let jobReads = 0;
  await withServer(
    {
      sha: () => (jobReads > 2 ? SHA : OTHER_SHA),
      runs: [
        RUN({
          jobs: () => {
            jobReads++;
            if (jobReads <= 2) return [JOB("some-gate", "in_progress")]; // no rollout job yet
            return [JOB("deploy-backend / deploy", "completed")];
          },
        }),
      ],
    },
    async ({ base }) => {
      const r = await run({ BASE: base, GITHUB_API_URL: base });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /waiting for Deploy — Staging run 42/);
      assert.match(r.out, /re-verifying/);
    },
  );
});
