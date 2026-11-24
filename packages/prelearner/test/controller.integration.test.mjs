import assert from "node:assert/strict";
import test from "node:test";
import { visibleQuestions } from "../dist/instrument.js";
import { PrelearnerError } from "../dist/types.js";
import {
  TestService,
  storage,
  copy,
  primary,
  second,
  care,
  sameMail,
  teacher,
  therapist,
  support,
} from "./fixtures/journey-service.mjs";
async function fill(client) {
  const prev = client.getSnapshot();
  if (prev.screen === "R2") await client.begin();
  const { task, screen } = client.getSnapshot();
  assert.equal(screen, "R3");
  assert.ok(task);
  for (const item of visibleQuestions(
    task.role,
    task.learnerName,
    task.ageBand,
    {},
  )) {
    if (!item.question.optional) client.edit(item.key, { k: "unsure" });
  }
  client.review();
  await client.submit(true);
  assert.equal(client.getSnapshot().error, null);
  assert.equal(client.getSnapshot().screen, "R5");
}
async function followLink(service, row) {
  const client = service.client(row.respondentId, {
    kind: "link",
    token: row.requestId + "/" + row.linkVersion,
  });
  await client.reload();
  assert.equal(client.getSnapshot().screen, "R0");
  await client.openLink();
  assert.equal(client.getSnapshot().screen, "R1");
  await client.openLink();
  return client;
}
for (const source of ["family", "district"]) {
  test(
    source + " journey from selecting the team to the frozen learner start",
    async () => {
      const s = new TestService(),
        b = s.boards.find((b) => b.learnerId === "Ari" && b.source === source);
      const c = s.client(b.coordinatorId, { kind: "coordinator", scope: b });
      const l = s.client("Ari", { kind: "learner", scope: b });
      await c.reload();
      assert.equal(c.getSnapshot().screen, "CO1");
      await c.choose();
      assert.equal(c.getSnapshot().screen, "CO2");
      const members =
        source === "family" ? [second, care] : [therapist, support];
      await c.send(members.map((p) => p.id));
      assert.equal(c.getSnapshot().board.requests.length, 3);
      await c.own();
      await fill(c);
      await c.home();
      for (const r of b.requests.slice(1)) {
        await l.reload();
        assert.equal(l.getSnapshot().learner?.status, "waiting");
        await c.details(r.requestId);
        await c.manage("remind");
        assert.equal(c.getSnapshot().screen, "CO3");
        await c.home();
        const recv = await followLink(s, r);
        await fill(recv);
        recv.dispose();
      }
      await c.showPlan();
      assert.equal(c.getSnapshot().plan?.reports.length, 3);
      await c.showPlan(b.requests[2].requestId);
      assert.equal(c.getSnapshot().reportId, b.requests[2].requestId);
      await l.reload();
      assert.equal(l.getSnapshot().learner?.status, "ready");
      await l.start();
      assert.equal(l.getSnapshot().screen, "LW2");
      assert.ok(l.getSnapshot().activity);
      await l.answer(l.getSnapshot().activity.options[0].id);
      assert.ok(l.getSnapshot().feedback);
      await c.reload();
      await c.showPlan();
      assert.ok(c.getSnapshot().plan?.frozenAt);
      assert.equal(c.getSnapshot().plan?.manifest.length, 3);
      const frozen = copy(c.getSnapshot().plan.manifest);
      const recv = await followLink(s, b.requests[2]);
      assert.equal(recv.getSnapshot().screen, "R5");
      await recv.followUp("A different support worked today.");
      assert.deepEqual(c.getSnapshot().plan.manifest, frozen);
      assert.equal(s.reportsForNextCycle.length, 1);
      c.dispose();
      l.dispose();
      recv.dispose();
    },
  );
}
test("two different children for the same respondent, a dual-source child, and adults sharing one address stay separate", async () => {
  const s = new TestService(),
    [ar, be, school] = s.boards;
  for (const b of [ar, be]) {
    const c = s.client(primary.id, { kind: "coordinator", scope: b });
    await c.reload();
    await c.send([care.id, sameMail.id]);
    c.dispose();
  }
  const row = ar.requests[1],
    other = be.requests[1];
  const a = await followLink(s, row);
  await fill(a);
  assert.equal(s.task(other, care.id).receipt, null);
  assert.equal(s.boardFor(school).requests.length, 1);
  const wrong = s.client(sameMail.id, {
    kind: "link",
    token: row.requestId + "/1",
  });
  await wrong.reload();
  await wrong.openLink();
  assert.deepEqual(wrong.getSnapshot().link, { status: "wrong_account" });
  assert.equal(wrong.getSnapshot().task, null);
  await wrong.openLink();
  assert.equal(wrong.getSnapshot().screen, "R1");
  assert.equal(wrong.getSnapshot().draft, null);
  const used = await followLink(s, row);
  assert.equal(used.getSnapshot().screen, "R5");
  assert.equal(used.getSnapshot().task.receipt.learnerId, ar.learnerId);
  row.accessLost = true;
  await used.revalidate();
  assert.equal(used.getSnapshot().screen, "EX1");
  assert.equal(used.getSnapshot().task, null);
  a.dispose();
  wrong.dispose();
  used.dispose();
});
test("nonresponse, decline, expiration and replacement remain separate from completion", async () => {
  const s = new TestService(),
    b = s.boards[0],
    c = s.client(primary.id, { kind: "coordinator", scope: b }),
    l = s.client("Ari", { kind: "learner", scope: b });
  await c.reload();
  await c.own();
  await fill(c);
  await c.home();
  await l.reload();
  assert.equal(l.getSnapshot().learner.status, "ready");
  await c.send([second.id, care.id]);
  await l.start();
  assert.equal(l.getSnapshot().learner.status, "waiting");
  const r = b.requests[1];
  r.status = "expired";
  const token = r.requestId + "/1",
    expired = s.client(second.id, { kind: "link", token });
  await expired.reload();
  await expired.openLink();
  assert.equal(expired.getSnapshot().screen, "EX1");
  await c.details(r.requestId);
  await c.manage("resend");
  assert.equal(r.linkVersion, 2);
  await expired.openLink();
  assert.equal(expired.getSnapshot().link.status, "replaced");
  const respondent = await followLink(s, r);
  await respondent.decline();
  assert.equal(respondent.getSnapshot().screen, "EX1");
  await l.reload();
  assert.equal(l.getSnapshot().learner.status, "waiting");
  await c.home();
  await c.details(r.requestId);
  await c.manage("withdraw");
  await l.reload();
  assert.equal(l.getSnapshot().learner.status, "waiting");
  await c.home();
  await c.details(b.requests[2].requestId);
  await c.manage("withdraw");
  await l.reload();
  assert.equal(l.getSnapshot().learner.status, "ready");
  for (const ctrl of [l, c, expired, respondent]) ctrl.dispose();
});
test("revision requires fresh attestation and a fresh canonical receipt", async () => {
  const s = new TestService(),
    b = s.boards[0],
    c = s.client(primary.id, { kind: "coordinator", scope: b }),
    l = s.client("Ari", { kind: "learner", scope: b });
  await c.reload();
  await c.own();
  await fill(c);
  const before = c.getSnapshot().task.receipt;
  await c.correct();
  assert.equal(c.getSnapshot().screen, "R3");
  assert.equal(c.getSnapshot().task.revision, 2);
  await l.reload();
  assert.equal(l.getSnapshot().learner.status, "waiting");
  c.review();
  await c.submit(false);
  assert.ok(c.getSnapshot().error);
  await c.submit(true);
  const after = c.getSnapshot().task.receipt;
  assert.notEqual(after.submissionId, before.submissionId);
  await l.reload();
  assert.equal(l.getSnapshot().learner.status, "ready");
  l.dispose();
  c.dispose();
});
test("cursor and saved edits survive new controller, device transition and independent accounts", async () => {
  const s = new TestService(),
    b = s.boards[0],
    r = b.requests[0],
    a = s.client(primary.id, { kind: "respondent", request: r });
  await a.reload();
  await a.begin();
  const [q1, q2] = visibleQuestions(r.role, b.learnerName, b.ageBand, {});
  a.edit(q1.key, { k: "unsure" });
  a.jump(q2.key);
  await a.saveExit();
  assert.equal(a.getSnapshot().screen, "R2");
  a.dispose();
  const phone = s.client(
    primary.id,
    { kind: "respondent", request: r },
    storage(),
  );
  await phone.reload();
  await phone.enter();
  assert.equal(phone.getSnapshot().draft.cursor, q2.key);
  assert.equal(phone.getSnapshot().draft.answers[q1.key].k, "unsure");
  phone.dispose();
});
test("a stale or unauthorized response never replaces the active view", async () => {
  const s = new TestService(),
    b = s.boards[0],
    api = s.api(primary.id);
  let release;
  api.board = async () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const c = s.client(
    primary.id,
    { kind: "coordinator", scope: b },
    storage(),
    api,
  );
  const pending = c.reload();
  c.dispose();
  release(copy(b));
  await pending;
  assert.equal(c.getSnapshot().board, null);
  const wrong = s.api(primary.id);
  wrong.board = async () => copy(s.boards[1]);
  const guarded = s.client(
    primary.id,
    { kind: "coordinator", scope: b },
    storage(),
    wrong,
  );
  await guarded.reload();
  assert.equal(guarded.getSnapshot().screen, "EX1");
  assert.equal(guarded.getSnapshot().board, null);
  guarded.dispose();
});

test("retrying the same failed request retains its idempotency key and a fresh action gets a new key", async () => {
  const s = new TestService(),
    b = s.boards[0],
    api = s.api(primary.id);
  const base = api.request,
    keys = [];
  api.request = async (...args) => {
    keys.push(args[3]);
    if (keys.length === 1)
      throw new PrelearnerError("offline", "Connection interrupted.");
    return base(...args);
  };
  const c = s.client(
    primary.id,
    { kind: "coordinator", scope: b },
    storage(),
    api,
  );
  await c.reload();
  await c.choose();
  await c.send([care.id]);
  assert.match(c.getSnapshot().error, /interrupt/);
  assert.equal(c.getSnapshot().board.requests.length, 1);
  await c.send([care.id]);
  await c.send([second.id]);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2]);
  assert.equal(c.getSnapshot().board.requests.length, 3);
  c.dispose();
});

test("withdrawn collection authority removes a coordinator's selected report and respondent draft", async () => {
  const s = new TestService(),
    b = s.boards[0],
    coord = s.client(primary.id, { kind: "coordinator", scope: b });
  await coord.reload();
  await coord.send([care.id]);
  await coord.own();
  await fill(coord);
  await coord.home();
  await coord.showPlan(b.requests[0].requestId);
  assert.ok(coord.getSnapshot().plan.reports[0].answers);
  const adult = await followLink(s, b.requests[1]);
  await adult.begin();
  assert.ok(adult.getSnapshot().draft);
  b.collectionAuthorized = false;
  await coord.revalidate();
  await adult.revalidate();
  assert.equal(coord.getSnapshot().plan, null);
  assert.equal(adult.getSnapshot().task, null);
  assert.equal(adult.getSnapshot().draft, null);
  assert.equal(adult.getSnapshot().screen, "EX1");
  coord.dispose();
  adult.dispose();
});
