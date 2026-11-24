import test from "node:test";
import assert from "node:assert/strict";
import {
  canStart,
  countCompleted,
  receiptMatches,
  sectionsFor,
  visibleQuestions,
  validateAnswers,
  submissionAnswers,
  formatAnswer,
  buildPlan,
  activityFor,
  evaluateOption,
  questionAnswered,
  instrumentVersionFor,
} from "../dist/domain.js";
import {
  createPrelearnerApi,
  unavailablePrelearnerApi,
} from "../dist/index.js";

const scope = {
  tenantId: "family-a",
  source: "family",
  cycleId: "cycle-1",
  learnerId: "child-1",
};
function request(role, personId, self = false, use = scope) {
  return {
    ...use,
    requestId: "req-" + personId,
    respondentId: personId,
    role,
    revision: 1,
    person: { id: personId, name: role, role },
    self,
    linkVersion: 1,
    status: "requested",
    accessLost: false,
    receipt: null,
    events: [],
  };
}
function receipt(row, cells = {}) {
  const {
    tenantId,
    source,
    cycleId,
    learnerId,
    requestId,
    respondentId,
    role,
    revision,
  } = row;
  return {
    tenantId,
    source,
    cycleId,
    learnerId,
    requestId,
    respondentId,
    role,
    revision,
    submissionId: requestId + "-submission-" + revision,
    submittedAt: "2026-10-02T10:00:00Z",
    consentedAt: "2026-10-02T09:00:00Z",
    canonical: "committed",
    instrumentVersion: instrumentVersionFor(role),
    respondentName: row.person.name,
    answers: cells,
  };
}
const done = (r) => ({ ...r, status: "submitted", receipt: receipt(r) });
const board = (use, requests) => ({
  ...use,
  requests,
  coordinatorId: "owner",
  eligible: [],
  collectionAuthorized: true,
  started: false,
  version: 1,
  ageBand: "elementary",
  learnerName: "Sample learner",
  sourceName: "Sample family",
});
test("a strict family start requires the coordinator and every named respondent", () => {
  const a = done(request("primary", "owner", true)),
    b = request("second", "other");
  assert.equal(countCompleted(board(scope, [a, b])), 1);
  assert.equal(canStart(board(scope, [a, b])), false);
  assert.equal(canStart(board(scope, [a, done(b)])), true);
  assert.equal(
    canStart(
      board(scope, [a, { ...b, status: "submitted", receipt: a.receipt }]),
    ),
    false,
  );
  assert.equal(
    canStart(
      board(scope, [
        a,
        { ...b, respondentId: "", status: "submitted", receipt: a.receipt },
      ]),
    ),
    false,
  );
  assert.equal(canStart(board(scope, [a, { ...b, status: "expired" }])), false);
  assert.equal(
    canStart(board(scope, [a, { ...b, status: "declined" }])),
    false,
  );
  assert.equal(canStart(board(scope, [a, { ...b, status: "revoked" }])), true);
  assert.equal(canStart(board(scope, [{ ...a, status: "revoked" }])), false);
  assert.equal(
    canStart({ ...board(scope, [a]), collectionAuthorized: false }),
    false,
  );
});
test("request binding includes tenant, child, sponsor, collection, person, role and current revision", () => {
  const a = request("caregiver", "same-person"),
    x = receipt(a);
  for (const [key, val] of Object.entries({
    tenantId: "other",
    source: "district",
    cycleId: "later",
    learnerId: "sibling",
    requestId: "new",
    respondentId: "different",
    role: "therapist",
    revision: 2,
  })) {
    assert.equal(receiptMatches({ ...a, [key]: val }, x), false, key);
  }
  for (const override of [
    { canonical: "queued" },
    { submissionId: "" },
    { instrumentVersion: "" },
    { consentedAt: "bad" },
    { submittedAt: "2026-09-01" },
  ])
    assert.equal(receiptMatches(a, { ...x, ...override }), false);
});
test("school-start authority is scoped to the assigned classroom teacher and child's support team", () => {
  const use = { ...scope, source: "district", tenantId: "school-a" };
  const a = done(request("teacher", "owner", true, use)),
    b = done(request("support", "support", false, use)),
    c = done(request("therapist", "therapist", false, use));
  assert.equal(canStart(board(use, [a, b, c])), true);
  assert.equal(
    canStart(
      board(use, [a, b, { ...c, receipt: { ...c.receipt, source: "family" } }]),
    ),
    false,
  );
  assert.equal(
    canStart(
      board(use, [a, b, done(request("caregiver", "caregiver", false, use))]),
    ),
    false,
  );
  assert.equal(canStart(board(use, [a, { ...b, self: true }])), false);
  assert.equal(canStart(board(scope, [a, b, c])), false);
});
test("amending changes the required revision and resets readiness until reattestation", () => {
  const a = done(request("primary", "owner", true)),
    b = done(request("second", "other"));
  const revise = { ...b, status: "draft", revision: 2 };
  assert.equal(canStart(board(scope, [a, revise])), false);
  assert.equal(
    canStart(board(scope, [a, { ...revise, status: "submitted" }])),
    false,
  );
  assert.equal(canStart(board(scope, [a, done(revise)])), true);
});
test("all adult role instruments admit knowledge responses, retain transition modules and preserve support role", () => {
  for (const role of [
    "primary",
    "second",
    "caregiver",
    "teacher",
    "therapist",
    "support",
  ])
    for (const age of ["early_childhood", "elementary", "middle", "high"]) {
      const entries = visibleQuestions(role, "Ari", age, {});
      const cells = Object.fromEntries(
        entries
          .filter((e) => !e.question.optional)
          .map((e) => [e.key, { k: "not_observed" }]),
      );
      assert.equal(validateAnswers(role, "Ari", age, cells).valid, true);
      delete cells[Object.keys(cells)[0]];
      assert.equal(validateAnswers(role, "Ari", age, cells).valid, false);
      assert.equal(
        entries.some((e) => e.question.id === "TRAN-01"),
        role !== "support" && ["middle", "high"].includes(age),
      );
    }
  assert.deepEqual(
    sectionsFor("support", "Ari", "elementary").map((x) => x.key),
    ["strengths", "communication", "attention"],
  );
});
test("conditionally hidden private school details and stale AAC followups are excluded", () => {
  const cells = {
    "educationContext.EDU-MODE": { v: "homeschool" },
    "educationContext.EDU-SCHOOL": {
      v: '{"externalSchool":{"name":"Private school"}}',
    },
    "educationContext.EDU-SUBJECTS": {
      v: '[{"subject":"math","source":"home"}]',
    },
    "communication.COM-AAC-01": { v: "prior private adjustment" },
  };
  const out = submissionAnswers("primary", "Ari", "high", cells);
  assert.deepEqual(out["educationContext.EDU-SCHOOL"], { k: "not_applicable" });
  assert.deepEqual(out["educationContext.EDU-SUBJECTS"], {
    k: "not_applicable",
  });
  assert.equal(out["communication.COM-AAC-01"], undefined);
  const items = visibleQuestions("primary", "Ari", "high", {
    ...cells,
    "educationContext.EDU-MODE": { v: "hybrid" },
  });
  const subject = items.find((i) => i.question.id === "EDU-SUBJECTS").question;
  assert.equal(formatAnswer(subject, { v: "not JSON" }), "");
  assert.equal(
    questionAnswered(subject, {
      v: '[{"subject":"invalid","source":"unknown"}]',
    }),
    false,
  );
  assert.equal(
    questionAnswered(subject, { k: "unsure", v: "contradictory" }),
    false,
  );
});
test("all sample opening activities are selected from submitted observations and do not reveal their keys", () => {
  const row = request("primary", "owner", true);
  const variations = [
    ["Building and making", "Build a pattern with blocks", "square"],
    ["Patterns", "Spot the repeating pattern", "circle"],
    ["Reading stories", "Find the story pattern", "up"],
    ["Other", "Explore a short pattern", "square"],
  ];
  for (const [value, title, correct] of variations) {
    const reports = [
      receipt(row, {
        "strengths.STR-01": { v: [value] },
        "attention.REG-01": { v: ["Visual schedules", "Movement breaks"] },
      }),
    ];
    const a = activityFor(reports);
    assert.equal(a.title, title);
    assert.equal("correct" in a, false);
    assert.equal(a.supports.length, 2);
    assert.equal(
      evaluateOption(reports, correct),
      "You spotted the pattern. This sample ends here.",
    );
    assert.throws(() => evaluateOption(reports, "invalid"), {
      code: "invalid",
    });
  }
});
test("plan freeze keeps sources, times and conflicting observations; inputs cannot mutate a frozen plan", () => {
  const a = receipt(request("primary", "owner", true), {
    "attention.EF-01": { v: "often", settings: ["Home"] },
  });
  const b = receipt(request("caregiver", "care"), {
    "attention.EF-01": { v: "rarely", settings: ["Community"] },
  });
  const p = buildPlan(scope, [a, b], "2026-10-03T10:00:00Z");
  assert.equal(p.disagreements[0].key, "attention.EF-01");
  assert.deepEqual(
    p.disagreements[0].observations.map((x) => x.answer.settings),
    [["Home"], ["Community"]],
  );
  a.answers["attention.EF-01"].v = "sometimes";
  assert.equal(p.reports[0].answers["attention.EF-01"].v, "often");
  assert.equal(p.manifest.length, 2);
  assert.equal("answers" in p.manifest[0], false);
  assert.throws(
    () => buildPlan({ ...scope, learnerId: "sibling" }, [b], null),
    { code: "conflict" },
  );
});
test("HTTP adapter sends the real scoped contract and rejects stale/wrong child payloads", async () => {
  const observed = [];
  const api = createPrelearnerApi(async (path, init) => {
    observed.push([path, JSON.parse(init.body)]);
    return Response.json({ ...scope, learnerId: "sibling" });
  });
  await assert.rejects(api.findScope(scope.learnerId, "family"), {
    code: "unavailable",
  });
  assert.deepEqual(observed[0], [
    "/api/prelearner/command",
    { op: "findScope", args: [scope.learnerId, "family"] },
  ]);
});
test("learner readiness contains only status, unavailable service cannot fabricate observations", async () => {
  const api = createPrelearnerApi(async () =>
    Response.json({ status: "waiting", otherPerson: "private" }),
  );
  assert.deepEqual(await api.learner(scope), { status: "waiting" });
  const failure = createPrelearnerApi(async () =>
    Response.json({ message: "Service unavailable" }, { status: 501 }),
  );
  await assert.rejects(failure.start(scope, "retry-id"), {
    code: "unavailable",
  });
  await assert.rejects(unavailablePrelearnerApi().plan(scope), {
    code: "unavailable",
  });
  const stale = createPrelearnerApi(async () =>
    Response.json({ status: "expired", request: request("second", "other") }),
  );
  await assert.rejects(stale.inspectLink("old-link"), { code: "unavailable" });
});
test("passing a loaded board or receipt sends only scope or request keys to the service", async () => {
  const messages = [];
  const api = createPrelearnerApi(async (path, init) => {
    messages.push(JSON.parse(init.body));
    return new Response(null, { status: 204 });
  });
  const a = done(request("primary", "owner", true));
  await assert.rejects(api.board(board(scope, [a])), { code: "unavailable" });
  assert.deepEqual(messages[0].args[0], scope);
  await api.followUp(
    { ...receipt(a), history: ["old and sensitive"] },
    "corrected answer",
    "retry",
  );
  assert.deepEqual(messages[1].args[0], {
    ...scope,
    requestId: a.requestId,
    respondentId: "owner",
    role: "primary",
    revision: 1,
  });
});
test("an authenticated learner account alias resolves to a canonical child scope only when the service matches the requested selector", async () => {
  const query = "learner-account";
  const reply = (requestedLearnerId, source = "family") =>
    createPrelearnerApi(async () =>
      Response.json({ ...scope, source, requestedLearnerId }),
    );
  assert.deepEqual(await reply(query).findScope(query, "family"), {
    ...scope,
    requestedLearnerId: query,
  });
  assert.deepEqual(
    await reply("spurious-extra").findScope(scope.learnerId, "family"),
    scope,
  );
  await assert.rejects(reply("other-account").findScope(query, "family"), {
    code: "unavailable",
  });
  await assert.rejects(reply(query, "district").findScope(query, "family"), {
    code: "unavailable",
  });
});
