const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite"),
  { drizzle } = require("drizzle-orm/pglite"),
  fastify = require("fastify");

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const who = {
  parent: 2,
  second: 3,
  care: 4,
  teacher: 5,
  therapist: 6,
  aid: 7,
  pupil: 8,
};
module.exports = async function run(lib, migration) {
  const pg = new PGlite();
  const db = drizzle(pg);
  const S = fastify(),
    ports = {
      ...lib.preparationPorts,
      schoolTeam: {
        eligible: async () => {
          const active = (
            await pg.query(
              "select 1 from fixture_grants where user_id=$1 and status='ACCEPTED'",
              [id(6)],
            )
          ).rows.length > 0;
          return [
            ...(active
              ? [{ id: id(6), role: "therapist", name: "Therapist" }]
              : []),
            { id: id(7), role: "support", name: "Aide" },
          ];
        },
      },
    };
  S.decorate("db", db);
  lib.registerPrelearnerRoutes(S, ports);
  let count = 0;
  async function res(method, url, as, payload, code = 200) {
    const resp = await S.inject({
      method,
      url,
      headers: as ? { authorization: "Bearer " + as } : {},
      payload,
    });
    assert.equal(
      resp.statusCode,
      code,
      method +
        " " +
        url +
        " as " +
        as +
        " expected " +
        code +
        ": " +
        resp.payload,
    );
    count++;
    return resp.payload ? JSON.parse(resp.payload) : undefined;
  }
  const cmd = (a, op, args, n) =>
    res("POST", "/api/prelearner/command", a, { op, args }, n);
  const keys = (s) => ({
    tenantId: s.tenantId,
    learnerId: s.learnerId,
    source: s.source,
    cycleId: s.cycleId,
    requestId: s.requestId,
    respondentId: s.respondentId,
    role: s.role,
    revision: s.revision,
  });
  const url = (s) => "/api/prelearner/requests/" + s.requestId + "/draft";
  const get = (a, s, n) =>
    res("GET", url(s) + "?" + new URLSearchParams(keys(s)), a, undefined, n);
  const put = (a, s, cells, expectedVersion, cursor, n) =>
    res(
      "PUT",
      url(s),
      a,
      { scope: keys(s), expectedVersion, cells, cursor },
      n,
    );
  try {
    await pg.exec(
      "CREATE TABLE fixture_events(cycle_id uuid,mutation_key text); CREATE TABLE tenants(id uuid PRIMARY KEY); CREATE TABLE users(id uuid PRIMARY KEY, name text, email text, deactivated_at text, email_verified boolean DEFAULT true); CREATE TABLE learners(id uuid PRIMARY KEY,tenant_id uuid,parent_id uuid,user_id uuid,grade text,name text,consent boolean); CREATE TABLE fixture_grants(user_id uuid,learner_id uuid,relationship text,status text); CREATE TABLE parent_in_app_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),parent_id uuid, learner_id uuid, category text,template text,title text,body text,link text,params jsonb);",
    );
    for (const role of ["parents", "caregivers", "teachers", "therapists"])
      await pg.exec(
        "CREATE TABLE learner_" +
          role +
          "(learner_id uuid,user_id uuid,status text)",
      );
    await pg.query("insert into tenants values ($1)", [id(1)]);
    for (const [actor, num] of Object.entries(who)) {
      await pg.query("insert into users(id,name,email) values($1,$2,$3)", [
        id(num),
        actor,
        (["care", "second"].includes(actor) ? "shared" : actor) +
          "@example.test",
      ]);
      lib.tokens.set(actor, {
        sub: id(num),
        tenantId: id(1),
        role: { pupil: "LEARNER", teacher: "TEACHER" }[actor] || "PARENT",
      });
    }
    for (const n of [20, 21])
      await pg.query("insert into learners values($1,$2,$3,$4,$5,$6,true)", [
        id(n),
        id(1),
        id(2),
        n === 20 ? id(8) : null,
        "3",
        "Fictional " + n,
      ]);
    for (const [table, num, k] of [
      ["parents", 3],
      ["caregivers", 4, "caregiver"],
      ["teachers", 5, "district_teacher"],
      ["therapists", 6, "district_therapist"],
    ]) {
      await pg.query(
        "insert into learner_" + table + " values($1,$2,'ACCEPTED')",
        [id(20), id(num)],
      );
      if (k)
        await pg.query(
          "insert into fixture_grants values($1,$2,$3,'ACCEPTED')",
          [id(num), id(20), k],
        );
    }
    const migrationSQL = fs.readFileSync(path.resolve(migration), "utf8");
    // The optional school-seat view references tables supplied by the separate
    // school-team bundle. Its own integration suite validates that view.
    await pg.exec(
      migrationSQL.split("-- Companion for 0427_school_support_team.")[0],
    );
    const fam = await cmd("parent", "findScope", [id(20), "family"]),
      school = await cmd("teacher", "findScope", [id(20), "district"]);
    const alias = await cmd("pupil", "findScope", [id(8), "family"]);
    assert.equal(alias.requestedLearnerId, id(8));
    assert.equal(alias.learnerId, id(20));
    await cmd("teacher", "board", [fam], 403);
    await cmd("second", "findScope", [id(21), "family"], 403);
    const self = async (c, a) =>
      (await cmd(a, "board", [c])).requests.find((r) => r.self);
    const parent = await self(fam, "parent");
    const teacher = await self(school, "teacher");
    const siblings = await cmd("parent", "findScope", [id(21), "family"]);
    let fb = await cmd("parent", "request", [
      fam,
      [id(3), id(4)],
      0,
      "family-send",
    ]);
    const sb = await cmd("teacher", "request", [
      school,
      [id(6), id(7)],
      0,
      "district-send",
    ]);
    assert.equal(fb.requests.length, 3);
    assert.equal(sb.requests.length, 3);
    assert.equal(
      (await cmd("parent", "request", [fam, [id(3), id(4)], 0, "family-send"]))
        .requests.length,
      3,
    );
    const second = fb.requests.find((v) => v.role === "second"),
      care = fb.requests.find((v) => v.role === "caregiver");
    const pending = await pg.query(
      "select * from parent_in_app_notifications where parent_id=$1",
      [id(3)],
    );
    assert.equal(pending.rows.length, 1);
    const token = pending.rows[0].link.split("/").pop();
    assert.equal((await cmd(null, "inspectLink", [token])).status, "sign_in");
    assert.equal(
      (await cmd("care", "inspectLink", [token])).status,
      "wrong_account",
    );
    assert.equal(
      (await cmd("second", "inspectLink", [token])).status,
      "verified",
    );
    // Resend changes the token generation. A reminder preserves the request and
    // the recipient's started draft. An expired token never opens the details.
    const refreshed = await cmd("parent", "modify", [
      keys(second),
      "resend",
      fb.version,
      "replace-link",
    ]);
    assert.equal(
      (await cmd("second", "inspectLink", [token])).status,
      "replaced",
    );
    const allLetters = await pg.query(
      "SELECT link FROM parent_in_app_notifications WHERE parent_id=$1 ORDER BY id",
      [id(3)],
    );
    const replacement = allLetters.rows
      .map((x) => x.link.split("/").pop())
      .find((t) => t !== token);
    assert.equal(
      (await cmd("second", "inspectLink", [replacement])).status,
      "verified",
    );
    await pg.query(
      "UPDATE prelearner_links SET expires_at=now()-interval '1 second' WHERE link_version=2 AND request_id=$1",
      [second.requestId],
    );
    assert.equal(
      (await cmd("second", "inspectLink", [replacement])).status,
      "expired",
    );
    await pg.query(
      "UPDATE prelearner_requests SET expires_at=now()-interval '1 second' WHERE id=$1",
      [second.requestId],
    );
    await cmd("second", "task", [keys(second)], 403);
    const readyForResend = await cmd("parent", "board", [fam]);
    assert.equal(
      readyForResend.requests.find((r) => r.role === "second").status,
      "expired",
    );
    await cmd("parent", "modify", [
      keys(second),
      "resend",
      readyForResend.version,
      "resend-expired",
    ]);
    async function submit(a, r, extra = {}) {
      await cmd(a, "consent", [
        keys(r),
        r.requestId + "-consent-" + r.revision,
      ]);
      let cells = {};
      for (const q of lib.visibleQuestions(
        r.role,
        "Fictional",
        "elementary",
        cells,
      ))
        cells[q.key] = { k: "unsure" };
      Object.assign(cells, extra);
      const before = await get(a, r);
      const d = await put(a, r, cells, before.version, "attention.EF-01");
      const committed = await cmd(a, "submit", [
        keys(r),
        d.version,
        true,
        r.requestId + "-send-" + r.revision,
      ]);
      assert.equal(committed.respondentId, r.respondentId);
      return committed;
    }
    await cmd("pupil", "start", [fam, "no-early"], 409);
    await submit("parent", parent);
    assert.deepEqual(await cmd("pupil", "learner", [fam]), {
      status: "waiting",
    });
    await cmd("second", "consent", [keys(second), "prec"]);
    let draft = await put(
      "second",
      second,
      { "attention.EF-01": { k: "unsure" } },
      0,
      "attention.EF-01",
    );
    assert.equal((await get("second", second)).cursor, "attention.EF-01");
    await get("care", second, 403);
    await get("second", { ...second, learnerId: siblings.learnerId }, 403);
    const conflict = await put("second", second, {}, 0, null, 409);
    assert.equal(conflict.current.version, draft.version);
    const stamps = await Promise.all([
      put(
        "second",
        second,
        { "strengths.STR-01": { k: "unsure" } },
        1,
        null,
        200,
      ),
      put("second", second, {}, 1, null, 409),
    ]);
    assert.equal(stamps[1].current.version, 2);
    await submit("second", second);
    await cmd("care", "decline", [keys(care), "decline"], 204);
    await cmd("pupil", "start", [fam, "still-pending"], 409);
    fb = await cmd("parent", "board", [fam]);
    await cmd("parent", "modify", [
      keys(care),
      "withdraw",
      fb.version,
      "withdraw",
    ]);
    await get("care", care, 403);
    assert.equal((await cmd("pupil", "learner", [fam])).status, "ready");
    const corrected = await cmd("second", "reopen", [keys(second), "amend"]);
    assert.equal(corrected.revision, 2);
    await cmd("pupil", "start", [fam, "amending"], 409);
    await submit("second", corrected);
    const activity = await cmd("pupil", "start", [fam, "start"]);
    assert.equal(typeof activity.title, "string");
    const initial = (await cmd("parent", "plan", [fam])).manifest;
    await cmd(
      "second",
      "followUp",
      [keys(corrected), "A later correction", "future"],
      204,
    );
    const plan = await cmd("parent", "plan", [fam]);
    assert.deepEqual(plan.manifest, initial);
    assert.equal(
      plan.histories.find((r) => r.requestId === second.requestId).followUps
        .length,
      1,
    );
    await cmd("second", "reopen", [keys(corrected), "too-late"], 409);
    await cmd("pupil", "start", [school, "school-waits"], 409);
    await submit("teacher", teacher);
    await submit(
      "therapist",
      sb.requests.find((v) => v.role === "therapist"),
    );
    await submit(
      "aid",
      sb.requests.find((v) => v.role === "support"),
    );
    assert.equal((await cmd("pupil", "learner", [school])).status, "ready");
    await cmd("pupil", "start", [school, "school-frozen"]);
    await assert.rejects(
      pg.query(
        "UPDATE prelearner_receipts SET receipt='{}'::jsonb WHERE id=$1",
        [initial[0].submissionId],
      ),
      /new assessment revision/,
    );
    await assert.rejects(
      pg.query(
        "UPDATE prelearner_cycles SET manifest='[]'::jsonb WHERE id=$1",
        [fam.cycleId],
      ),
      /cannot be rewritten/,
    );
    assert.equal(initial.length, 2);
    assert.equal((await cmd("teacher", "plan", [school])).manifest.length, 3);
    await pg.query(
      "update fixture_grants set status='REVOKED' where user_id=$1",
      [id(6)],
    );
    await cmd(
      "therapist",
      "task",
      [keys(sb.requests.find((v) => v.role === "therapist"))],
      403,
    );
    await pg.query("update users set deactivated_at='2026-01-01' where id=$1", [
      id(3),
    ]);
    await cmd("second", "task", [keys(corrected)], 403);
    await pg.query("update learners set consent=false where id=$1", [id(20)]);
    await cmd("parent", "plan", [fam], 403);
    await cmd("second", "task", [keys(corrected)], 403);
    assert.equal((await cmd("pupil", "learner", [fam])).status, "waiting");
    console.log(
      "PASS " +
        count +
        " Fastify request/response checks against a fresh PGlite PostgreSQL database; real preparation route, migration, eligibility, readiness, drafts, in-app notices and transactions. Identity, external roster and child consent authorities are test adapters.",
    );
  } finally {
    await S.close();
    await pg.close();
  }
};
